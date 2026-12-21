/* 환상의 섬, 제주 — Supabase 연결 (로그인 · 기록 저장)
   ⚠️ 이 파일에는 '공개용 키(publishable)'만 넣어요. 관리자용 키(service_role / secret)는 절대 넣지 않아요.
   비밀번호는 Supabase Auth가 bcrypt 해시로 저장하고, 이 코드는 비밀번호를 저장하지 않아요.
   접근 규칙(RLS)이 켜져 있어서 로그인한 사람은 자기 기록만 읽고 고칠 수 있어요. */
(function () {
  const SUPABASE_URL = "https://sxbrflyejcvtpujctvht.supabase.co";
  const PUBLISHABLE_KEY = "sb_publishable_Zxj4cDhUVBW-IfIIilnpVQ_DhKeopnb";
  const EMAIL_DOMAIN = "@oreum-explorers.app"; // 아이디로 가입하기 위한 내부용 주소 (실제 메일이 아님)
  const STAMP_KEY = "halmangCloudStamp";
  const ID_RULE = /^[a-z0-9]{4,12}$/;

  const cloud = window.cloud = { ready: false, user: null, push() {}, addCourse() {}, toggleFavorite() {} };
  if (!window.supabase || !window.supabase.createClient) { console.warn("Supabase 라이브러리를 불러오지 못해 '로그인 없이 쓰기'로 동작해요."); return; }
  const sb = window.supabase.createClient(SUPABASE_URL, PUBLISHABLE_KEY, { auth: { persistSession: true, autoRefreshToken: true } });
  cloud.sb = sb;

  const read = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };
  const KO = (m = "") => /Invalid login/i.test(m) ? "아이디나 비밀번호가 맞지 않아요." : /already registered|already been registered/i.test(m) ? "이미 있는 아이디예요. 다른 아이디를 써 주세요." :
    /Database error saving/i.test(m) ? "이미 있는 아이디일 수 있어요. 다른 아이디를 써 주세요." : /at least 6/i.test(m) ? "비밀번호는 6자 이상이어야 해요." : /rate limit/i.test(m) ? "잠시 뒤에 다시 해 주세요." : "잘 안 됐어요. 잠시 뒤에 다시 해 주세요.";

  /* ---- 저장: 섬·마을 기록을 서버에 (0.8초 모아서) ---- */
  let timer = null;
  async function flush() {
    if (!cloud.user) return;
    const island = read("halmangIsland") || {}, village = read("halmangVillage") || {};
    const row = { user_id: cloud.user.id, awake_count: (island.awake || []).length, score: (village.challenge && village.challenge.count) || 0, island, village, updated_at: new Date().toISOString() };
    const { data, error } = await sb.from("island_progress").upsert(row, { onConflict: "user_id" }).select("updated_at").single();
    if (error) { console.warn("기록 저장 실패", error.message); setStatus("저장이 잘 안 됐어요. 인터넷을 확인해 주세요.", true); return; }
    localStorage.setItem(STAMP_KEY, data.updated_at); setStatus("☁️ 방금 저장했어요");
  }
  cloud.push = function () { if (!cloud.user) return; clearTimeout(timer); timer = setTimeout(flush, 800); };
  cloud.flush = flush;

  /* 서버 기록 가져오기: 서버 것이 더 새로우면 이 기기에 적용하고 한 번 새로고침 */
  async function pull() {
    const { data, error } = await sb.from("island_progress").select("island,village,updated_at").eq("user_id", cloud.user.id).maybeSingle();
    if (error) { setStatus("기록을 가져오지 못했어요.", true); return; }
    if (!data) { await flush(); return; } // 서버에 기록이 없으면 이 기기 기록을 올림
    if (localStorage.getItem(STAMP_KEY) === data.updated_at) { setStatus("☁️ 서버 기록과 같아요"); return; }
    localStorage.setItem("halmangIsland", JSON.stringify(data.island)); localStorage.setItem("halmangVillage", JSON.stringify(data.village));
    localStorage.setItem(STAMP_KEY, data.updated_at); location.reload();
  }

  /* 코스 추천 기록 · 찜 */
  cloud.addCourse = async function (rec) {
    if (!cloud.user) return;
    const { error } = await sb.from("course_history").insert({ user_id: cloud.user.id, age: rec.age, stamina: rec.stamina, start_area: rec.start, weather: rec.weather, picks: rec.picks || [] });
    if (error) console.warn("코스 기록 저장 실패", error.message);
  };
  cloud.toggleFavorite = async function (oreumId) {
    if (!cloud.user) return null;
    const { data } = await sb.from("favorites").select("oreum_id").eq("user_id", cloud.user.id).eq("oreum_id", oreumId).maybeSingle();
    if (data) { await sb.from("favorites").delete().eq("user_id", cloud.user.id).eq("oreum_id", oreumId); return false; }
    await sb.from("favorites").insert({ user_id: cloud.user.id, oreum_id: oreumId }); return true;
  };

  /* ---- 시작 화면 로그인 상자 ---- */
  let box, msgEl;
  function setStatus(t, bad) { if (msgEl) { msgEl.textContent = t; msgEl.style.color = bad ? "#b3362b" : "#5a6b4a"; } }
  function css() {
    const s = document.createElement("style");
    s.textContent = `#cloudBox{margin:0 0 14px;padding:10px 12px;border:2px solid #e3d8bd;border-radius:14px;background:#fffaf0;font-size:13px;text-align:left}
#cloudBox b{font-size:14px} #cloudBox .row{display:flex;gap:6px;flex-wrap:wrap;margin-top:8px}
#cloudBox input{width:100%;box-sizing:border-box;margin:4px 0;padding:8px 10px;border:2px solid #e3d8bd;border-radius:10px;font:inherit;background:#fff}
#cloudBox button{border:0;border-radius:999px;padding:7px 12px;font:inherit;font-weight:800;cursor:pointer;background:#f4c430;color:#3a2f12}
#cloudBox button.sub{background:#fff;border:2px solid #e3d8bd;color:#6b5f3d} #cloudBox small{color:#7a6e4a;display:block;margin-top:6px;line-height:1.5}
#cloudMsg{margin-top:6px;font-weight:700}`;
    document.head.appendChild(s);
  }
  function render() {
    if (!box) return;
    if (cloud.user) {
      const name = (cloud.user.user_metadata && cloud.user.user_metadata.username) || "";
      box.innerHTML = `<b>☁️ ${name} 님, 로그인했어요</b><small>기록이 서버에 저장돼서 다른 기기에서도 이어서 할 수 있어요.</small><div class="row"><button class="sub" id="cloudOut" type="button">로그아웃</button></div><div id="cloudMsg"></div>`;
      box.querySelector("#cloudOut").onclick = async () => { await sb.auth.signOut(); localStorage.removeItem(STAMP_KEY); cloud.user = null; render(); };
    } else {
      box.innerHTML = `<b>💾 로그인 없이 쓰는 중</b><small>기록은 이 기기에만 저장돼요. 로그인하면 다른 기기에서도 이어서 할 수 있어요.</small>
<div class="row"><button id="cloudOpen" type="button">로그인 · 가입하기</button></div>
<div id="cloudForm" hidden><input id="cuId" maxlength="12" placeholder="아이디 (영어 소문자·숫자 4~12자)" autocomplete="username"><input id="cuPw" type="password" maxlength="40" placeholder="비밀번호 (6자 이상)" autocomplete="current-password">
<div class="row"><button id="cloudIn" type="button">로그인</button><button id="cloudUp" type="button">가입하기</button><button class="sub" id="cloudNo" type="button">로그인 없이 쓰기</button></div>
<small>🔒 진짜 이름·전화번호·주소는 쓰지 마세요. 아이디와 비밀번호만 있으면 돼요. 비밀번호는 알아볼 수 없게 암호화되어 저장돼요.</small></div><div id="cloudMsg"></div>`;
      const form = box.querySelector("#cloudForm");
      box.querySelector("#cloudOpen").onclick = () => { form.hidden = false; box.querySelector("#cuId").focus(); };
      box.querySelector("#cloudNo").onclick = () => { form.hidden = true; setStatus("좋아요! 이 기기에만 저장해요."); };
      const go = async (mode) => {
        const id = box.querySelector("#cuId").value.trim().toLowerCase(), pw = box.querySelector("#cuPw").value;
        if (!ID_RULE.test(id)) { setStatus("아이디는 영어 소문자와 숫자 4~12자로 써 주세요.", true); return; }
        if (pw.length < 6) { setStatus("비밀번호는 6자 이상이어야 해요.", true); return; }
        setStatus("잠깐만요…");
        const email = id + EMAIL_DOMAIN;
        let res;
        if (mode === "up") { const nick = (document.getElementById("nameInput") || {}).value || ""; res = await sb.auth.signUp({ email, password: pw, options: { data: { username: id, nickname: nick.slice(0, 6) } } }); }
        else res = await sb.auth.signInWithPassword({ email, password: pw });
        if (res.error) { setStatus(KO(res.error.message), true); return; }
        if (!res.data.session) { setStatus("가입은 됐는데 바로 로그인되지 않았어요. 로그인 버튼을 눌러 주세요."); return; }
        cloud.user = res.data.session.user; render(); await pull();
      };
      box.querySelector("#cloudIn").onclick = () => go("in");
      box.querySelector("#cloudUp").onclick = () => go("up");
      box.querySelector("#cuPw").addEventListener("keydown", (e) => { if (e.key === "Enter") go("in"); });
    }
    msgEl = box.querySelector("#cloudMsg");
  }
  /* 관리자가 서버에서 고친 오름 정보를 게임에 반영 (실패하면 파일 자료를 그대로 씀) */
  async function applyServerOreums() {
    try {
      if (typeof OREUMS === "undefined") return;
      const { data, error } = await sb.from("oreums").select("id,name,minutes,min_age,data");
      if (error || !data) return;
      const str = (v, max) => typeof v === "string" && v.trim() && v.length <= max;
      let n = 0;
      data.forEach((row) => {
        const o = OREUMS.find((x) => x.id === row.id); if (!o) return;
        const d = row.data || {};
        if (str(row.name, 20)) o.name = row.name;
        if (Number.isFinite(row.minutes) && row.minutes >= 5 && row.minutes <= 300) o.minutes = row.minutes;
        if (Number.isFinite(row.min_age) && row.min_age >= 3 && row.min_age <= 15) o.minAge = row.min_age;
        if (str(d.region, 10)) o.region = d.region;
        if (str(d.feature, 80)) o.feature = d.feature;
        if (str(d.source, 120)) o.source = d.source;
        if (d.story && o.story) { if (str(d.story.young, 4000)) o.story.young = d.story.young; if (str(d.story.old, 4000)) o.story.old = d.story.old; }
        n++;
      });
      cloud.oreumsFromServer = n;
    } catch (e) { /* 파일 자료 사용 */ }
  }
  /* 📒 내 기록: 깨운 오름 + (로그인했다면) 지난 코스 기록 */
  function recCss() {
    const s = document.createElement("style");
    s.textContent = `#recOv{position:fixed;inset:0;z-index:99999;background:rgba(40,30,10,.45);display:flex;align-items:center;justify-content:center;padding:12px}
#recOv .rc{background:#fffaf0;border:3px solid #e3d8bd;border-radius:18px;max-width:420px;width:100%;max-height:86vh;overflow:auto;padding:16px;color:#3a2f12;font-size:14px;line-height:1.55}
#recOv h3{margin:0 0 8px;font-size:17px} #recOv h4{margin:14px 0 6px;font-size:14px} #recOv ul{margin:0;padding-left:18px} #recOv li{margin:3px 0}
#recOv .x{float:right;border:0;border-radius:999px;padding:6px 12px;background:#f4c430;font:inherit;font-weight:800;cursor:pointer}
#recOv small{color:#7a6e4a} #recOv .cr{padding:7px 9px;margin:5px 0;border-radius:10px;background:#fff;border:1px solid #eadfc4}`;
    document.head.appendChild(s);
  }
  async function openRecords() {
    document.getElementById("recOv") && document.getElementById("recOv").remove();
    const ov = document.createElement("div"); ov.id = "recOv";
    const rc = document.createElement("div"); rc.className = "rc"; ov.appendChild(rc);
    const esc = (t) => String(t == null ? "" : t).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
    let isl = {}; try { isl = JSON.parse(localStorage.getItem("halmangIsland")) || {}; } catch (e) {}
    const awake = Array.isArray(isl.awake) ? isl.awake : [];
    const O = (typeof OREUMS !== "undefined") ? OREUMS : [];
    const nameOf = (id) => { const o = O.find((x) => x.id === id); return o ? `${o.emoji || ""} ${o.name}` : id; };
    const who = cloud.user ? esc((cloud.user.user_metadata || {}).username) : "";
    let html = `<button class="x" type="button" id="recX">닫기</button><h3>📒 내 기록</h3>
<small>${cloud.user ? "☁️ " + who + " 님 · 서버에 저장된 기록이에요" : "💾 로그인 없이 쓰는 중 · 이 기기에만 저장돼요"}</small>
<h4>⛰️ 깨운 오름 (${awake.length}곳)</h4>${awake.length ? "<ul>" + awake.map((id) => "<li>" + esc(nameOf(id)) + "</li>").join("") + "</ul>" : "<small>아직 깨운 오름이 없어요. 섬을 걸어 오름을 깨워 보세요!</small>"}
<h4>🧭 지난 코스 기록</h4><div id="recCourses"><small>불러오는 중…</small></div>`;
    rc.innerHTML = html; document.body.appendChild(ov);
    const close = () => ov.remove(); rc.querySelector("#recX").onclick = close; ov.addEventListener("click", (e) => { if (e.target === ov) close(); });
    const slot = rc.querySelector("#recCourses");
    if (!cloud.user) { slot.innerHTML = "<small>로그인하면 할망이 짜 준 코스가 여기에 남아요. 시작 화면에서 로그인할 수 있어요.</small>"; return; }
    const r = await sb.from("course_history").select("age,stamina,start_area,weather,picks,created_at").order("created_at", { ascending: false }).limit(10);
    if (r.error) { slot.innerHTML = "<small>기록을 불러오지 못했어요. 잠시 뒤에 다시 열어 주세요.</small>"; return; }
    slot.innerHTML = r.data.length ? r.data.map((c) => `<div class="cr"><b>${esc((c.created_at || "").slice(0, 10))}</b> · ${esc(c.age)}살 · ${esc(c.stamina)} · ${esc(c.weather)}<br>${(c.picks || []).map((id) => esc(nameOf(id))).join(" → ")}</div>`).join("") : "<small>아직 코스 기록이 없어요. '코스 묻기'에서 할망에게 코스를 짜 달라고 해 보세요!</small>";
  }
  function addRecBtn() {
    const menu = document.getElementById("menu"); if (!menu || document.getElementById("recBtn")) return;
    recCss();
    const b = document.createElement("button"); b.type = "button"; b.id = "recBtn"; b.className = "book"; b.style.setProperty("--bk", "#f0c9a0");
    b.innerHTML = '<span class="ico">📒</span><span class="tt">내 기록</span>'; b.onclick = openRecords; menu.appendChild(b);
  }
  /* 관리자가 '게시'한 공지 (로그인 없이도 볼 수 있음) */
  async function showNotice() {
    const card = document.querySelector("#start .card"); if (!card) return;
    const { data } = await sb.from("app_notices").select("title,body").eq("published", true).order("created_at", { ascending: false }).limit(1);
    if (!data || !data.length) return;
    const el = document.createElement("div"); el.id = "cloudNotice";
    el.style.cssText = "margin:0 0 10px;padding:9px 12px;border-radius:12px;background:#e8f3df;color:#2f5a2a;font-size:13px;text-align:left;line-height:1.5";
    const b = document.createElement("b"); b.textContent = "📢 " + data[0].title; el.appendChild(b);
    if (data[0].body) { el.appendChild(document.createElement("br")); el.appendChild(document.createTextNode(data[0].body)); }
    card.insertBefore(el, box || card.firstChild);
  }
  async function init() {
    css();
    const card = document.querySelector("#start .card");
    if (card) { box = document.createElement("div"); box.id = "cloudBox"; const anchor = card.querySelector("label[for=nameInput]"); card.insertBefore(box, anchor || card.firstChild); }
    const { data } = await sb.auth.getSession();
    cloud.user = data.session ? data.session.user : null; cloud.ready = true; render();
    addRecBtn(); showNotice(); applyServerOreums(); if (cloud.user) pull();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
