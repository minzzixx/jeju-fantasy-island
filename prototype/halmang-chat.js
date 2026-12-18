/* =========================================================
   👵 할망에게 물어보기 — 정해진 자료 안에서만 답하는 챗봇
   - 답은 oreum-data.js(OREUMS·WEATHER·maxWalkMinutes)와 아래 FAQ에서만 가져옵니다.
   - 자료에 없는 질문은 지어내지 않고 "모르겠다, 어른에게 물어보렴"이라고 말합니다.
   - 입력한 글은 저장하지도, 어디로 보내지도 않습니다 (브라우저 안에서만 처리).
   - 나중에 Claude API를 붙일 때는 answer(text) 한 곳만 바꾸면 됩니다.
   ========================================================= */
(function () {
  if (typeof OREUMS === "undefined") return;

  /* ---------- 오름 이름 찾기 (별칭 포함) ---------- */
  const ALIAS = {
    dodubong: ["도두봉", "도두"], sarabong: ["사라봉", "사라"], saebyeol: ["새별오름", "새별"],
    geumoreum: ["금오름", "금오"], seongsan: ["성산일출봉", "성산", "일출봉"], ttarabi: ["따라비오름", "따라비"],
    gogeunsan: ["고근산", "고근"], gunsan: ["군산오름", "군산"]
  };
  const findOreums = (t) => OREUMS.filter(o => (ALIAS[o.id] || [o.name]).some(a => t.includes(a)));
  const byId = (id) => OREUMS.find(o => o.id === id);
  let last = null; // 방금 이야기한 오름 ("거기", "이 오름"으로 물어볼 때)

  /* ---------- 자료로 계산하는 답 (직접 쓴 숫자 없음) ---------- */
  const names = (list) => list.map(o => `${o.emoji} ${o.name}`).join(", ");
  const sortedMin = () => OREUMS.slice().sort((a, b) => a.minutes - b.minutes);
  const firstPara = (o) => o.story.young.split(/\n\s*\n/).slice(0, 2).join("\n\n");
  const CHECK = "<small>※ 안내는 바뀔 수 있어요. 가기 전에 보호자와 함께 한 번 더 확인해 주세요.</small>";

  function aboutOreum(o) {
    last = o;
    return {
      html: `<b>${o.emoji} ${o.name}</b> (${o.region})<br>· 왕복 약 <b>${o.minutes}분</b><br>· <b>${o.minAge}살</b>부터 추천<br>· ${o.windy ? "탁 트여서 바람이 센 날엔 쉬어 가요" : "바람이 센 날에도 비교적 괜찮아요"}<br>· ${o.feature}<br>${CHECK}`,
      chips: [`${o.name} 신화 들려줘`, `${o.name} 볼거리`, "다른 오름도 알려줘"]
    };
  }

  const FAQ = [
    { re: /^(안녕|하이|반가|할망아|할망\?)/, f: () => ({ html: "안녕하우꽈~ 반갑수다! 오름 이야기, 걷는 시간, 준비물, 안전… 궁금한 걸 물어보렴.", chips: ["제일 짧은 오름은?", "준비물이 뭐야?", "설문대할망이 누구야?"] }) },
    { re: /(할망|설문대).*(누구|뭐|누가)|누구.*할망/, f: () => ({ html: "설문대할망은 아주아주 키가 큰 <b>거인 할머니</b>란다. 치마폭에 흙을 담아 날라서 <b>한라산</b>을 쌓았고, 치마 구멍으로 톡톡 떨어진 흙이 <b>오름</b>이 되었다고 전해져. <small>(설문대할망 창조 이야기 · 아이용 각색)</small>", chips: ["오름이 뭐야?", "도두봉 신화 들려줘"] }) },
    { re: /(오름).*(뭐|무엇|란|이란)|오름이 뭐/, f: () => ({ html: "오름은 한라산 둘레에 봉긋하게 솟은 <b>작은 산</b>이란다. 제주에는 <b>360개가 넘게</b> 있고, 화산 활동으로 생겼어. 이 탐험대에서는 그중 <b>" + OREUMS.length + "곳</b>을 만나 볼 수 있단다.", chips: ["제일 쉬운 오름은?", "오름 목록 보여줘"] }) },
    { re: /(몇|개수|얼마나 많).*(개|곳)|오름 목록|오름.*(종류|전부|다 알려|목록)|다른 오름/, f: () => ({ html: `이 탐험대에서 만날 수 있는 오름은 <b>${OREUMS.length}곳</b>이야.<br>${OREUMS.map(o => `${o.emoji} ${o.name} (${o.region} · ${o.minutes}분)`).join("<br>")}`, chips: OREUMS.slice(0, 3).map(o => `${o.name} 알려줘`) }) },
    { re: /(제일|가장|젤).*(짧|쉬|가까|빨|작)|(짧|쉬운|쉽).*(오름|곳|데)/, f: () => { const s = sortedMin().slice(0, 3); return { html: `왕복 시간이 짧은 순서는 이렇단다.<br>${s.map((o, i) => `${i + 1}. ${o.emoji} ${o.name} · <b>${o.minutes}분</b> (${o.minAge}살부터)`).join("<br>")}<br>${CHECK}`, chips: [`${s[0].name} 알려줘`, "제일 긴 오름은?"] }; } },
    { re: /(제일|가장|젤).*(길|긴|오래|힘들|어려|높|큰)|(힘든|어려운).*(오름|곳)/, f: () => { const s = sortedMin().slice(-3).reverse(); return { html: `왕복 시간이 긴 순서는 이렇단다.<br>${s.map((o, i) => `${i + 1}. ${o.emoji} ${o.name} · <b>${o.minutes}분</b> (${o.minAge}살부터)`).join("<br>")}<br>힘들면 쉬어 가거나 내려와도 괜찮단다.`, chips: [`${s[0].name} 알려줘`, "제일 짧은 오름은?"] }; } },
    { re: /바람|강풍|태풍/, f: () => { const w = OREUMS.filter(o => o.windy), n = OREUMS.filter(o => !o.windy); return { html: `바람이 센 날엔 탁 트인 오름은 쉬는 게 좋아.<br>· 바람 조심: ${names(w)}<br>· 비교적 괜찮은 곳: ${names(n)}<br>코스 묻기에서 '강풍'을 고르면 할망이 알아서 빼 준단다.`, chips: ["비 오면 어떻게 해?", "안전하게 오르려면?"] }; } },
    { re: /비 오|비오|비가|비 와|우산|날씨|예보/, f: () => { const w = WEATHER["비"]; return { html: `${w.icon} 비 예보가 있으면 오름 하나당 걷는 시간을 <b>20분 줄여서</b> 골라 준단다. 비 온 뒤엔 길이 미끄러우니 천천히! 천둥·번개가 치면 오르지 말고 건물 안으로 가렴.<br>코스 묻기에서 날씨를 고르면 할망이 코스를 바꿔 줘.`, chips: ["준비물이 뭐야?", "코스 짜 줘"] }; } },
    { re: /몇\s*살|나이|어린|아기|유치원|동생|[0-9]+\s*살/, f: (t, o) => {
      const m = t.match(/(\d+)\s*살/);
      if (m) {
        const age = +m[1], max = maxWalkMinutes({ age, stamina: "보통", weather: "맑음" });
        const young = OREUMS.filter(x => x.minAge > age), ok = OREUMS.filter(x => x.minAge <= age && x.minutes <= max), long = OREUMS.filter(x => x.minAge <= age && x.minutes > max);
        return { html: `${age}살이면 체력이 보통일 때 오름 하나당 왕복 <b>${max}분 안쪽</b>이 좋아.<br>· 갈 수 있는 곳: ${ok.length ? names(ok) : "아직 없어요"}${long.length ? `<br>· 나이는 되지만 오늘은 길 수 있는 곳: ${names(long)}` : ""}${young.length ? `<br>· 아직은 어려운 곳: ${names(young)} (계단이 많아요)` : ""}<br>${CHECK}`, chips: ["코스 짜 줘", "준비물이 뭐야?"] };
      }
      if (o) return aboutOreum(o);
      const g = {}; OREUMS.forEach(x => (g[x.minAge] = g[x.minAge] || []).push(x));
      return { html: `오름마다 추천 나이가 달라.<br>${Object.keys(g).map(a => `· <b>${a}살</b>부터: ${names(g[a])}`).join("<br>")}<br>"7살이면 어디 가?"처럼 나이를 말해 주면 더 알려 줄게.`, chips: ["7살이면 어디 가?", "코스 짜 줘"] }; } },
    { re: /(이름|지명).*(뜻|왜|유래|의미)|무슨 뜻/, f: (t, o) => ({ html: `${o ? o.name + "의 " : ""}이름 뜻은 할망 자료에는 없구나. 대신 <b>할망 이야기</b>는 들려줄 수 있단다.`, chips: o ? [`${o.name} 신화 들려줘`] : ["도두봉 신화 들려줘"] }) },
    { re: /시간|걸려|오래|몇 분|얼마나 걸/, f: (t, o) => o ? aboutOreum(o) : { html: `왕복 시간은 이렇단다.<br>${sortedMin().map(x => `${x.emoji} ${x.name} · <b>${x.minutes}분</b>`).join("<br>")}`, chips: ["제일 짧은 오름은?", "7살이면 어디 가?"] } },
    { re: /신화|이야기|동화|유래|전설|옛날/, f: (t, o) => o
      ? (last = o, { html: `<b>📖 ${o.mythTitle}</b><br>${firstPara(o).replace(/\n\n/g, "<br><br>")}<br><br><small>출처: ${o.source}</small>`, chips: [`${o.name} 알려줘`, "다른 오름도 알려줘"] })
      : { html: "어느 오름 이야기가 궁금하니? 하나 골라 보렴.", chips: OREUMS.slice(0, 4).map(x => `${x.name} 신화 들려줘`) } },
    { re: /볼거리|뭐가 보|정상|풍경|구경|미션|특징|유명/, f: (t, o) => o
      ? (last = o, { html: `<b>${o.emoji} ${o.name}</b>에서 찾아볼 것들이야.<br>${o.missions.map(m => `· ${m}`).join("<br>")}<br>· ${o.feature}`, chips: [`${o.name} 신화 들려줘`, "다른 오름도 알려줘"] })
      : { html: "어느 오름이 궁금하니?", chips: OREUMS.slice(0, 4).map(x => `${x.name} 볼거리`) } },
    { re: /어디.*(있|가)|지역|위치|동쪽|서쪽|제주시|서귀포/, f: (t, o) => { if (o) return aboutOreum(o); const g = {}; OREUMS.forEach(x => (g[x.region] = g[x.region] || []).push(x)); return { html: `지역별로 모아 봤어.<br>${Object.keys(g).map(r => `· <b>${r}</b>: ${names(g[r])}`).join("<br>")}`, chips: ["제일 짧은 오름은?", "코스 짜 줘"] }; } },
    { re: /준비물|챙겨|가져|신발|입고|모자|마실 물/, f: () => ({ html: "오름에 갈 땐 이렇게 챙기렴.<br>· 💧 마실 물<br>· 🧢 모자와 선크림<br>· 👟 미끄럽지 않은 운동화<br>· 🧥 바람막이 같은 가벼운 겉옷<br>· 🍪 간식 (쓰레기는 꼭 되가져오기)", chips: ["안전하게 오르려면?", "바람 부는 날은?"] }) },
    { re: /안전|위험|무서|다치|조심|혼자|길 잃/, f: () => ({ html: "안전이 제일 먼저란다.<br>· 👨‍👩‍👧 꼭 <b>어른과 함께</b> 가기<br>· 🚶 정해진 탐방로로만 걷기<br>· ⛈️ 비바람·번개가 치면 오르지 않기<br>· 😮‍💨 힘들면 바로 쉬거나 내려오기<br>· 🌱 풀과 꽃은 그대로 두기", chips: ["준비물이 뭐야?", "비 오면 어떻게 해?"] }) },
    { re: /코스|추천|어디 갈|뭐 하|오늘|일정|여행/, f: () => ({ html: "코스는 할망이 <b>날씨·나이·체력</b>을 보고 짜 준단다. 몇 가지만 알려 주렴!", chips: ["🗺️ 코스 짜러 가기", "제일 짧은 오름은?"], action: "course" }) },
    { re: /퀴즈|ox|문제/, f: () => ({ html: "퀴즈는 오름 이야기를 다 읽고 나면 <b>O/X</b>로 풀 수 있단다. 이야기부터 들어 보렴!", chips: ["도두봉 신화 들려줘"] }) },
    { re: /섬|게임|발자국|배지|깨우|잠든/, f: () => ({ html: "진짜 오름에 다녀와서 도착을 알리면 환상의 섬에서 그 오름이 <b>깨어난단다</b>. 깨어난 오름엔 동물 친구가 이사 오고 방명록에 발자국도 남길 수 있어.", chips: ["코스 짜 줘", "오름이 뭐야?"] }) }
  ];

  const PERSONAL = /(\d{3,})|@|전화|주소|비밀번호/;
  const FALLBACK = { html: "음… 그건 할망 자료에는 없구나. 아는 척하면 안 되지! 아래에서 골라 보거나, <b>어른에게 물어보렴</b>.", chips: ["제일 짧은 오름은?", "준비물이 뭐야?", "안전하게 오르려면?"] };

  function answer(raw) {
    const t = raw.trim().toLowerCase().slice(0, 60);
    if (PERSONAL.test(t) && !/\d+\s*살/.test(t)) return { html: "이름이나 전화번호 같은 <b>개인 정보</b>는 쓰지 않아도 돼. 대신 오름 이야기를 물어보렴!", chips: ["제일 짧은 오름은?", "준비물이 뭐야?"] };
    const found = findOreums(t);
    let o = found[0] || (/거기|이 오름|그 오름|저 오름|여기/.test(t) ? last : null);
    for (const q of FAQ) if (q.re.test(t)) return q.f(t, o);
    if (o) return aboutOreum(o);
    return FALLBACK;
  }

  /* ---------- 화면 ---------- */
  const css = document.createElement("style");
  css.textContent = `
  #hcFab { position: fixed; bottom: 18px; right: max(14px, calc(50% - 210px + 14px)); z-index: 40; border: 0; cursor: pointer; border-radius: 999px; padding: 11px 16px; font: 800 14px inherit; background: linear-gradient(#ffd36e,#f7a43a); color: #3d1f00; box-shadow: 0 4px 0 #c47314, 0 8px 20px rgba(0,0,0,.2); display: flex; gap: 6px; align-items: center; }
  #hcFab:active { transform: translateY(2px); box-shadow: 0 2px 0 #c47314; }
  #hcPanel { position: fixed; z-index: 41; left: 50%; bottom: 0; transform: translate(-50%, 105%); width: min(420px, 100%); height: min(78vh, 640px); background: #fffdf7; border-radius: 22px 22px 0 0; box-shadow: 0 -8px 30px rgba(0,0,0,.25); display: flex; flex-direction: column; transition: transform .25s ease; }
  #hcPanel.open { transform: translate(-50%, 0); }
  #hcPanel header { display: flex; align-items: center; gap: 8px; padding: 12px 14px; background: #5c8a4a; color: #fff; border-radius: 22px 22px 0 0; font-weight: 800; }
  #hcPanel header small { font-weight: 600; opacity: .85; display: block; font-size: 11px; }
  #hcPanel header button { margin-left: auto; border: 0; background: rgba(255,255,255,.22); color: #fff; width: 30px; height: 30px; border-radius: 50%; font-size: 15px; cursor: pointer; }
  #hcLog { flex: 1; overflow-y: auto; padding: 12px; display: flex; flex-direction: column; gap: 8px; background: #f6f3e9; }
  .hcMsg { max-width: 86%; padding: 9px 12px; border-radius: 16px; font-size: 14px; line-height: 1.6; animation: hcIn .25s ease; word-break: keep-all; }
  .hcMsg.bot { align-self: flex-start; background: #fff; border: 2px solid #e7e1d3; border-radius: 4px 16px 16px 16px; }
  .hcMsg.me { align-self: flex-end; background: #f4c430; color: #3d2a00; font-weight: 700; border-radius: 16px 4px 16px 16px; }
  .hcMsg small { color: #6f6a60; }
  @keyframes hcIn { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: none; } }
  #hcChips { display: flex; gap: 6px; overflow-x: auto; padding: 8px 12px 2px; background: #f6f3e9; scrollbar-width: none; }
  #hcChips button { flex: 0 0 auto; border: 2px solid #e7e1d3; background: #fff; border-radius: 999px; padding: 6px 12px; font: 700 12.5px inherit; cursor: pointer; color: #2f3437; }
  #hcChips button:hover { border-color: #5c8a4a; background: #e6efdc; }
  #hcForm { display: flex; gap: 6px; padding: 8px 12px 4px; background: #f6f3e9; }
  #hcInput { flex: 1; border: 2px solid #e7e1d3; border-radius: 999px; padding: 10px 14px; font: 14px inherit; min-width: 0; }
  #hcInput:focus { outline: none; border-color: #5c8a4a; }
  #hcForm button { border: 0; border-radius: 999px; padding: 0 16px; font: 800 14px inherit; background: #5c8a4a; color: #fff; cursor: pointer; }
  #hcNote { padding: 2px 14px 10px; background: #f6f3e9; font-size: 11px; color: #6f6a60; text-align: center; }
  @media (prefers-reduced-motion: reduce) { #hcPanel, .hcMsg { transition: none; animation: none; } }`;
  document.head.appendChild(css);

  document.body.insertAdjacentHTML("beforeend", `
  <button id="hcFab" type="button" aria-label="할망에게 물어보기">💬 할망에게 물어보기</button>
  <section id="hcPanel" role="dialog" aria-label="할망에게 물어보기" aria-hidden="true">
    <header><span style="font-size:26px">👵</span><div>할망에게 물어보기<small>정해진 오름 자료 안에서만 답해요</small></div><button type="button" id="hcClose" aria-label="닫기">✕</button></header>
    <div id="hcLog" aria-live="polite"></div>
    <div id="hcChips"></div>
    <form id="hcForm" autocomplete="off"><input id="hcInput" maxlength="40" placeholder="예) 사라봉은 몇 분 걸려?" aria-label="질문 입력"><button type="submit">보내기</button></form>
    <div id="hcNote">🔒 입력한 글은 저장·전송되지 않아요 · 이름·전화번호는 쓰지 마세요</div>
  </section>`);

  const $h = (id) => document.getElementById(id), log = $h("hcLog"), chips = $h("hcChips"), panel = $h("hcPanel");
  let greeted = false, busy = false;

  function add(cls, html, asText) {
    const d = document.createElement("div"); d.className = "hcMsg " + cls;
    asText ? (d.textContent = html) : (d.innerHTML = html);
    log.appendChild(d); log.scrollTop = log.scrollHeight; return d;
  }
  function setChips(list, action) {
    chips.innerHTML = "";
    (list || []).forEach(c => {
      const b = document.createElement("button"); b.type = "button"; b.textContent = c;
      b.addEventListener("click", () => { if (c.startsWith("🗺️")) goCourse(); else ask(c); });
      chips.appendChild(b);
    });
  }
  function goCourse() {
    close();
    if (typeof show === "function" && document.getElementById("s-input")) show("s-input");
  }
  function ask(text) {
    if (busy || !text.trim()) return;
    busy = true; add("me", text, true); setChips([]);
    const wait = add("bot", "…");
    setTimeout(() => {
      const r = answer(text); wait.innerHTML = r.html; log.scrollTop = log.scrollHeight;
      setChips(r.chips); busy = false;
    }, 420);
  }
  function open() {
    panel.classList.add("open"); panel.setAttribute("aria-hidden", "false"); $h("hcFab").style.display = "none";
    if (!greeted) {
      greeted = true;
      add("bot", "안녕하우꽈~ 나는 설문대할망이여. 오름 이야기, 걷는 시간, 준비물, 안전… <b>궁금한 걸 물어보렴!</b><br><small>할망 자료에 있는 것만 알려 줄 수 있단다.</small>");
      setChips(["제일 짧은 오름은?", "준비물이 뭐야?", "설문대할망이 누구야?", "🗺️ 코스 짜러 가기"]);
    }
    setTimeout(() => $h("hcInput").focus(), 280);
  }
  function close() { panel.classList.remove("open"); panel.setAttribute("aria-hidden", "true"); $h("hcFab").style.display = ""; }

  $h("hcFab").addEventListener("click", open);
  $h("hcClose").addEventListener("click", close);
  $h("hcForm").addEventListener("submit", (e) => { e.preventDefault(); const v = $h("hcInput").value; $h("hcInput").value = ""; ask(v); });
  window.addEventListener("keydown", (e) => { if (e.key === "Escape" && panel.classList.contains("open")) close(); });
  window.halmangChat = { answer, open, close }; // 시험·교체용
})();
