/**
 * 설문지.md → 구글 폼 자동 입력 (content script)
 * 구글 폼 "편집" 화면(docs.google.com/forms/d/.../edit)에서 동작합니다.
 */
(function () {
  if (window.__surveyMdFiller) return;
  window.__surveyMdFiller = true;

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  // 화면 언어별 aria-label (한국어/영어)
  const LABEL = {
    addQuestion: ['질문 추가', 'Add question'],
    optionValue: ['옵션 값', 'Option value'],
    addOption: ['옵션 추가', 'Add option'],
    type: ['질문 유형', 'Question type'],
    required: ['필수', 'Required']
  };
  const TYPE_TEXT = {
    checkbox: ['체크박스', 'Checkboxes'],
    paragraph: ['장문형', 'Paragraph'],
    short: ['단답형', 'Short answer'],
    radio: ['객관식 질문', 'Multiple choice']
  };

  /* ---------------- 마크다운 파서 ---------------- */
  function parseSurvey(md) {
    const lines = String(md).replace(/\r/g, '').split('\n');
    let title = '';
    const desc = [];
    const questions = [];
    let cur = null;

    for (const raw of lines) {
      const line = raw.trim();
      if (!line || line === '---') continue;

      if (/^#\s+/.test(line)) { title = line.replace(/^#\s+/, '').trim(); continue; }
      if (/^#{2,}\s+/.test(line)) { cur = null; continue; } // 섹션 제목은 무시

      let m = line.match(/^\*\*\s*((?:Q\s*)?\d+\s*[.)]\s*.+?)\s*\*\*$/i);
      if (m) { cur = { title: m[1].trim(), options: [] }; questions.push(cur); continue; }

      m = line.match(/^[-*]\s*\[[ xX]?\]\s*(.+)$/);
      if (m && cur) { cur.options.push(m[1].trim()); continue; }

      if (!questions.length && !cur) desc.push(line); // 첫 문항 앞의 소개 문장
    }

    questions.forEach((q) => {
      if (!q.options.length) q.type = 'paragraph';
      else if (/최대\s*\d+\s*개|복수\s*선택|중복\s*선택/.test(q.title)) q.type = 'checkbox';
      else q.type = 'radio';
    });

    return { title, description: desc.join(' '), questions };
  }

  /* ---------------- DOM 도우미 ---------------- */
  const visible = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
  const byLabel = (root, sel, labels) =>
    [...root.querySelectorAll(sel)].filter((e) => labels.includes(e.getAttribute('aria-label')));

  async function waitFor(fn, timeout = 5000) {
    const start = Date.now();
    while (Date.now() - start < timeout) {
      const v = fn();
      if (v) return v;
      await sleep(80);
    }
    return null;
  }

  function realClick(el) {
    const r = el.getBoundingClientRect();
    const o = { bubbles: true, cancelable: true, view: window, button: 0, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 };
    ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click'].forEach((t) => {
      const Ev = t.startsWith('pointer') ? PointerEvent : MouseEvent;
      el.dispatchEvent(new Ev(t, o));
    });
  }

  const readText = (el) => ('value' in el ? el.value : el.textContent).trim();

  // 입력칸을 클릭해 활성화한 뒤 글자를 넣고, 반영되지 않았으면 몇 번 더 시도합니다.
  // verify=false: "옵션 추가" 칸처럼 입력 즉시 내용이 비워지는 칸은 한 번만 입력합니다.
  async function setText(el, text, verify = true) {
    for (let attempt = 0; attempt < (verify ? 4 : 1); attempt++) {
      realClick(el);
      el.focus();
      if (document.activeElement !== el) { await sleep(150); continue; } // 포커스가 안 옮겨졌으면 다른 칸을 덮어쓰지 않도록 재시도
      document.execCommand('selectAll', false, null);
      const ok = document.execCommand('insertText', false, text);
      if (!ok) {
        if ('value' in el) el.value = text; else el.textContent = text;
        el.dispatchEvent(new Event('input', { bubbles: true }));
      }
      // 구글 폼은 키 입력 이벤트가 있어야 제목 값을 확정하는 경우가 있어 함께 보냅니다.
      const k = { key: text.slice(-1), bubbles: true, cancelable: true };
      el.dispatchEvent(new KeyboardEvent('keydown', k));
      el.dispatchEvent(new KeyboardEvent('keyup', k));
      await sleep(120);
      if (!verify || readText(el) === text) return true;
    }
    return false;
  }

  const questionItems = () =>
    [...document.querySelectorAll('[data-item-id]')].filter((e) => e.getAttribute('data-item-id') !== '-1');
  const getItem = (id) => document.querySelector(`[data-item-id="${id}"]`);
  const itemTitleBox = (item) => item.querySelector('[role=textbox]');
  const optionInputs = (item) => byLabel(item, 'input', LABEL.optionValue);

  /* ---------------- 진행 상황 표시 ---------------- */
  let toast;
  function showToast(text, done) {
    if (!toast) {
      toast = document.createElement('div');
      toast.style.cssText =
        'position:fixed;right:16px;bottom:16px;z-index:2147483647;background:#0f6e8c;color:#fff;' +
        'padding:12px 16px;border-radius:12px;font:600 14px/1.4 sans-serif;box-shadow:0 4px 14px rgba(0,0,0,.3);max-width:320px';
      document.body.appendChild(toast);
    }
    toast.textContent = text;
    toast.style.background = done === 'error' ? '#c0392b' : done ? '#2e8b57' : '#0f6e8c';
    if (done) setTimeout(() => toast && toast.remove() && (toast = null), 6000);
  }

  /* ---------------- 입력 로직 ---------------- */
  async function addQuestion() {
    const before = new Set(questionItems().map((e) => e.getAttribute('data-item-id')));
    const items = questionItems();
    // 새 질문은 "선택된 카드 바로 아래"에 생기므로, 맨 끝 카드를 먼저 선택해 항상 끝에 추가되게 합니다.
    if (items.length) {
      const tb = itemTitleBox(items[items.length - 1]);
      if (tb) { realClick(tb); tb.focus(); await sleep(200); }
    }
    const btn = byLabel(document, '[role=button]', LABEL.addQuestion).find(visible);
    if (!btn) throw new Error('"질문 추가" 버튼을 찾지 못했습니다. 편집 화면인지 확인하세요.');
    realClick(btn);
    // 새 카드는 id가 새로 생기지만, 저장 직후 기존 카드의 id가 바뀔 수 있어 개수 증가도 함께 확인합니다.
    const item = await waitFor(() => {
      const cur = questionItems();
      return cur.find((e) => !before.has(e.getAttribute('data-item-id'))) ||
        (cur.length > before.size ? cur[cur.length - 1] : null);
    }, 8000);
    if (!item) throw new Error('새 질문 카드가 만들어지지 않았습니다.');
    await sleep(200);
    return item.getAttribute('data-item-id');
  }

  async function chooseType(id, type) {
    if (type === 'radio') return;
    const listbox = byLabel(getItem(id), '[role=listbox]', LABEL.type)[0];
    if (!listbox) throw new Error('질문 유형 선택 상자를 찾지 못했습니다.');
    const names = TYPE_TEXT[type];
    const findOpt = () =>
      [...document.querySelectorAll('[role=option]')].find((o) => visible(o) && names.includes(o.textContent.trim()));
    // 마우스 이벤트만으로는 목록이 안 열리는 경우가 있어 키보드(아래 화살표)로도 엽니다.
    realClick(listbox);
    // 목록이 열리는 데 시간이 걸리므로 넉넉히 기다립니다 (너무 일찍 키를 누르면 열린 목록이 닫힙니다).
    let opt = await waitFor(findOpt, 2500);
    if (!opt) {
      listbox.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', code: 'ArrowDown', keyCode: 40, which: 40, bubbles: true, cancelable: true }));
      listbox.dispatchEvent(new KeyboardEvent('keyup', { key: 'ArrowDown', code: 'ArrowDown', keyCode: 40, which: 40, bubbles: true }));
      opt = await waitFor(findOpt, 2500);
    }
    if (!opt) throw new Error('질문 유형 목록을 찾지 못했습니다: ' + names[0]);
    realClick(opt);
    await sleep(300);
  }

  function pressEnter(el) {
    ['keydown', 'keypress', 'keyup'].forEach((t) =>
      el.dispatchEvent(new KeyboardEvent(t, { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true })));
  }

  // 첫 옵션을 입력하고, Enter로 다음 옵션 칸을 만들어 차례로 채웁니다 (손으로 입력하는 방식과 동일).
  async function fillOptions(id, options) {
    let cur = await waitFor(() => optionInputs(getItem(id))[0]);
    if (!cur) throw new Error('옵션 입력칸을 찾지 못했습니다.');
    if (!(await setText(cur, options[0]))) throw new Error('첫 옵션을 입력하지 못했습니다: ' + options[0]);
    for (let i = 1; i < options.length; i++) {
      // 새 칸이 안 생기면 Enter를 다시 누르며 재시도 (Forms가 다시 그리는 동안 키 입력이 무시될 수 있음)
      cur = null;
      for (let tryNo = 0; tryNo < 3 && !cur; tryNo++) {
        const prev = optionInputs(getItem(id))[i - 1] || null;
        if (prev) { prev.focus(); }
        pressEnter(prev || optionInputs(getItem(id)).at(-1));
        cur = await waitFor(() => {
          const inputs = optionInputs(getItem(id));
          return inputs.length >= i + 1 && inputs[i];
        }, 2500);
      }
      if (!cur) throw new Error(`옵션 ${i + 1}번 칸을 만들지 못했습니다: ${options[i]}`);
      await sleep(250); // 새 칸이 안정될 때까지 대기
      // 입력 후 값이 다시 기본값으로 돌아가는 경우가 있어 재검증
      let ok = false;
      for (let tryNo = 0; tryNo < 3 && !ok; tryNo++) {
        const inp = optionInputs(getItem(id))[i];
        if (!inp) break;
        if (!(await setText(inp, options[i]))) continue;
        await sleep(300);
        const again = optionInputs(getItem(id))[i];
        ok = !!again && again.value.trim() === options[i];
      }
      if (!ok) throw new Error(`옵션 ${i + 1}번을 입력하지 못했습니다: ${options[i]}`);
    }
  }

  function setRequired(id) {
    const cb = byLabel(getItem(id), '[role=checkbox]', LABEL.required)[0];
    if (cb && cb.getAttribute('aria-checked') !== 'true') realClick(cb);
  }

  async function fillForm(survey, opts) {
    const total = survey.questions.length;
    const header = [...document.querySelectorAll('[role=textbox]')].filter((e) => !e.closest('[data-item-id]'));
    if (opts.setHeader && header[0] && survey.title) await setText(header[0], survey.title);
    if (opts.setHeader && header[1] && survey.description) await setText(header[1], survey.description);

    for (let i = 0; i < total; i++) {
      const q = survey.questions[i];
      showToast(`입력 중… ${i + 1} / ${total}`);

      // 새 양식의 비어 있는 기본 질문은 재사용
      let id;
      const items = questionItems();
      // 새 폼의 기본 질문(제목이 비었거나 '제목 없는 질문')은 새로 추가하지 않고 재사용
      const firstTitle = items.length ? itemTitleBox(items[0]).textContent.trim() : '';
      const blank = items.length === 1 && i === 0 && (!firstTitle || firstTitle === '제목 없는 질문' || firstTitle === 'Untitled Question');
      id = blank ? items[0].getAttribute('data-item-id') : await addQuestion();

      const hasOptions = q.type === 'radio' || q.type === 'checkbox';
      await chooseType(id, q.type);
      if (hasOptions) await fillOptions(id, q.options);
      // 엑셀은 문항마다 필수 여부(q.required)가 있고, md 파일은 팝업의 전체 설정을 따릅니다.
      const wantRequired = q.required !== undefined ? q.required : opts.required && hasOptions;
      if (wantRequired) { setRequired(id); await sleep(250); }
      // 제목은 마지막에 입력하고 포커스를 빼서(blur) 구글 폼이 값을 확정하게 합니다.
      // (포커스를 빼지 않으면 다른 버튼을 누를 때 제목이 비워지는 경우가 있습니다.)
      for (let t = 0; t < 3; t++) {
        const box = itemTitleBox(getItem(id));
        if (!(await setText(box, q.title))) throw new Error('질문 제목을 입력하지 못했습니다: ' + q.title);
        box.blur();
        await sleep(400);
        if (readText(itemTitleBox(getItem(id))) === q.title) break;
        if (t === 2) throw new Error('질문 제목이 유지되지 않았습니다: ' + q.title);
      }
      await sleep(150);
    }
    showToast(`완료! ${total}개 문항을 입력했습니다.`, true);
  }

  /* ---------------- 팝업과 통신 ---------------- */
  let running = false;
  chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (msg.type === 'ping') { sendResponse({ ok: true, editPage: /\/edit/.test(location.pathname) }); return; }
    if (msg.type === 'parse') { sendResponse({ ok: true, survey: parseSurvey(msg.md) }); return; }
    if (msg.type === 'fill') {
      if (running) { sendResponse({ ok: false, error: '이미 입력 중입니다.' }); return; }
      // 엑셀은 팝업에서 해석한 survey 객체를, md 는 원문(md)을 받습니다.
      const survey = msg.survey || parseSurvey(msg.md);
      if (!survey.questions.length) { sendResponse({ ok: false, error: '문항을 찾지 못했습니다. 파일 형식을 확인하세요.' }); return; }
      running = true;
      sendResponse({ ok: true, count: survey.questions.length });
      fillForm(survey, { required: !!msg.required, setHeader: !!msg.setHeader })
        .catch((e) => { console.error(e); showToast('오류: ' + e.message, 'error'); })
        .finally(() => { running = false; });
      return;
    }
  });

  window.__surveyMdFiller = { parseSurvey, fillForm };
})();
