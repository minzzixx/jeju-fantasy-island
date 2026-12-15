const $ = (id) => document.getElementById(id);
const KIND = { radio: '객관식', checkbox: '체크박스', paragraph: '장문형', short: '단답형' };
let survey = null;   // 화면에 미리보기한, 입력할 설문
let source = null;   // 'xlsx' | 'md'

$('ver').textContent = 'v' + chrome.runtime.getManifest().version;

function say(text, cls) { const m = $('msg'); m.textContent = text; m.className = cls || ''; }
const esc = (s) => String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));

async function activeTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab;
}

async function send(msg) {
  const tab = await activeTab();
  if (!tab || !/^https:\/\/docs\.google\.com\/forms\//.test(tab.url || '')) {
    throw new Error('구글 폼 편집 화면(docs.google.com/forms/…/edit)을 먼저 열어 주세요.');
  }
  try {
    return await chrome.tabs.sendMessage(tab.id, msg);
  } catch (e) {
    throw new Error('구글 폼 탭을 새로고침(F5)한 뒤 다시 시도해 주세요.');
  }
}

function showIssues(errors, warnings) {
  const box = $('issues');
  if (!errors.length && !warnings.length) { box.style.display = 'none'; return; }
  box.style.display = 'block';
  box.innerHTML =
    errors.map((e) => `<div class="e">⛔ ${esc(e)}</div>`).join('') +
    warnings.map((w) => `<div class="w">⚠ ${esc(w)}</div>`).join('');
}

function showPreview(s) {
  const p = $('preview');
  p.style.display = 'block';
  p.innerHTML =
    (s.title ? `<b>${esc(s.title)}</b><br>` : '') +
    `<b>${s.questions.length}개 문항</b><br>` +
    s.questions.map((q) => `· ${esc(q.title.slice(0, 24))}${q.title.length > 24 ? '…' : ''} <i>(${KIND[q.type]}${q.required ? ', 필수' : ''})</i>`).join('<br>');
}

$('file').addEventListener('change', async (e) => {
  const f = e.target.files[0];
  survey = null; source = null;
  $('run').disabled = true;
  $('preview').style.display = 'none';
  showIssues([], []);
  say('');
  if (!f) return;

  try {
    if (/\.xlsx$/i.test(f.name)) {
      const { survey: s, warnings, errors } = await parseSurveyXlsx(await f.arrayBuffer());
      showIssues(errors, warnings);
      if (s.questions.length) showPreview(s);
      if (errors.length) { say('엑셀의 오류를 고친 뒤 다시 올려 주세요.', 'err'); return; }
      survey = s; source = 'xlsx';
      $('reqRow').style.opacity = 0.4;
    } else {
      const res = await send({ type: 'parse', md: await f.text() });
      if (!res.survey.questions.length) { say('문항을 찾지 못했습니다. 파일 형식을 확인하세요.', 'err'); return; }
      survey = res.survey; source = 'md';
      $('reqRow').style.opacity = 1;
      showPreview(survey);
    }
    $('run').disabled = false;
  } catch (err) { say(err.message, 'err'); }
});

$('run').addEventListener('click', async () => {
  $('run').disabled = true;
  try {
    const res = await send({ type: 'fill', survey, required: $('required').checked, setHeader: $('header').checked });
    if (!res.ok) throw new Error(res.error);
    say(`${res.count}개 문항 입력을 시작했습니다. 폼 화면의 진행 표시를 확인하세요.`, 'ok');
  } catch (err) { say(err.message, 'err'); $('run').disabled = false; }
});
