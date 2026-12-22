// 게임의 주요 기능을 30초로 보여 주는 시연 영상을 만들어요. → out/시연영상_기능.mp4
// 게임의 시계를 가짜 시계로 멈춰 두고 1/30초씩 넘기며 한 장씩 찍어서, 컴퓨터가 느려도 끊기지 않아요.
// 로그인 없이 가짜 이름 "하늘"만 써요. 기록은 이 임시 브라우저에만 남아요.
//   node record-features.js          전체 녹화
//   node record-features.js --preview  장면마다 몇 장만 찍어 빠르게 확인(build/preview_*.jpg)
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { chromium } = require('playwright');

const URL = 'https://jeju-fantasy-island.vercel.app/prototype/village3d.html';
const build = path.join(__dirname, 'build'), frames = path.join(build, 'frames_feat'), out = path.join(__dirname, 'out');
const PREVIEW = process.argv.includes('--preview');
const FPS = 30;

(async () => {
  fs.rmSync(frames, { recursive: true, force: true }); fs.mkdirSync(frames, { recursive: true }); fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch({ channel: 'chrome', args: ['--ignore-gpu-blocklist', '--enable-gpu-rasterization', '--force-device-scale-factor=1.5'] });
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1.5 });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.clock.install();
  await page.goto(URL, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__gameReady === true, null, { polling: 200, timeout: 60000 });
  await page.clock.pauseAt(new Date(Date.now() + 3000));
  const cdp = await ctx.newCDPSession(page);
  const ev = (fn, arg) => page.evaluate(fn, arg);

  // 자막·제목 화면을 얹을 층
  const qr = 'data:image/png;base64,' + fs.readFileSync(path.resolve(__dirname, '..', '..', 'docs', 'qr-poster.png')).toString('base64');
  await ev(() => {
    const st = document.createElement('style');
    st.textContent = `
      #cap{position:fixed;left:50%;top:84px;transform:translateX(-50%);z-index:9999;padding:12px 30px;border-radius:999px;background:rgba(36,82,60,.93);color:#fff;font:800 30px 'Malgun Gothic',sans-serif;white-space:nowrap;box-shadow:0 8px 24px rgba(0,0,0,.25);pointer-events:none}
      #title{position:fixed;inset:0;z-index:9998;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;color:#fff;text-shadow:0 4px 18px rgba(0,40,60,.7);font-family:'Malgun Gothic',sans-serif;pointer-events:none}
      #title{background:radial-gradient(ellipse at center,rgba(10,50,60,.55),rgba(10,50,60,0) 65%)}#title b{font-size:76px}#title span{font-size:30px;font-weight:700}
      #endcard{position:fixed;inset:0;z-index:10000;display:none;align-items:center;justify-content:center;gap:56px;background:#f4efe0;color:#24523c;font-family:'Malgun Gothic',sans-serif}
      #endcard img{height:640px;border-radius:18px;box-shadow:0 14px 40px rgba(0,0,0,.2)}
      #endcard b{display:block;font-size:54px;line-height:1.25}#endcard span{display:block;margin-top:22px;font-size:27px;font-weight:700}`;
    document.head.appendChild(st);
    for (const id of ['cap', 'title', 'endcard']) { const d = document.createElement('div'); d.id = id; document.body.appendChild(d); }
    document.getElementById('cap').style.display = 'none';
    document.getElementById('title').style.display = 'none';
  });
  const cap = (t) => ev((t) => { const c = document.getElementById('cap'); c.textContent = t; c.style.display = t ? 'block' : 'none'; }, t);
  const hud = (on) => ev((on) => document.querySelectorAll('.hud').forEach((e) => { if (e.id !== 'toasts') e.style.visibility = on ? '' : 'hidden'; }), on);
  const tags = (on) => ev((on) => { let st = document.getElementById('hideTags'); if (!st) { st = document.createElement('style'); st.id = 'hideTags'; document.head.appendChild(st); } st.textContent = on ? '' : '.tag,.bubble{opacity:0 !important}'; }, on);
  const toasts = (on) => ev((on) => { document.getElementById('toasts').style.visibility = on ? 'visible' : 'hidden'; }, on);
  const click = async (sel, re) => {
    const ok = await ev(([sel, re]) => {
      const el = [...document.querySelectorAll(sel)].find((x) => !re || new RegExp(re).test(x.textContent.trim()));
      if (!el) return false; el.scrollIntoView({ block: 'nearest' }); el.click(); return true;
    }, [sel, re || null]);
    if (!ok) console.log('  ! 못 찾음:', sel, re || '');
    return ok;
  };

  // 게임 시간을 1/30초 넘기고 한 장 찍기
  let n = 0, clockMs = 0;
  const tick = async () => {
    const next = Math.round((n + 1) * 1000 / FPS);
    await page.clock.runFor(next - clockMs); clockMs = next;
  };
  const shoot = async () => {
    const { data } = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 93 });
    fs.writeFileSync(path.join(frames, 'f' + String(n).padStart(5, '0') + '.jpg'), Buffer.from(data, 'base64'));
  };
  // 장면: sec초 동안 찍어요. at = { 초: 할 일 }, each(k) = 매 장마다 (k: 0~1)
  const scene = async (name, sec, at = {}, each = null) => {
    const N = Math.round(sec * FPS);
    const acts = Object.entries(at).map(([t, f]) => [Math.round(+t * FPS), f]);
    console.log('장면:', name);
    for (let i = 0; i < N; i++) {
      for (const [k, f] of acts) if (k === i) await f();
      if (each) await each(i / (N - 1));
      await tick();
      if (!PREVIEW) await shoot();
      else if (i === Math.floor(N * 0.35) || i === N - 2) { await shoot(); fs.copyFileSync(path.join(frames, 'f' + String(n).padStart(5, '0') + '.jpg'), path.join(build, `preview_${name}_${i < N - 2 ? 'a' : 'b'}.jpg`)); }
      n++;
    }
  };
  const skipTime = async (sec) => { for (let i = 0; i < sec * 10; i++) await page.clock.runFor(100); };
  const ease = (k) => k * k * (3 - 2 * k);
  const lerp3 = (a, b, k) => a.map((v, i) => v + (b[i] - v) * ease(k));
  const cam = (p, l) => ev(([p, l]) => { window.__game.cam = { pos: p, look: l }; }, [p, l]);
  const camOff = () => ev(() => { window.__game.cam = null; });
  const place = (x, z) => ev(([x, z]) => { const p = window.__game.player; p.obj.position.set(x, 0, z); p.target = null; }, [x, z]);
  const setEnv = (season, hour, weather) => ev(([season, hour, weather]) => {
    const g = window.__game; Object.assign(g.env, { season, hour, autoTime: false, autoWeather: false });
    g.setWeather(weather, false); g.env.snowCover = weather === 'snow' ? 0.9 : season === 'winter' ? 0.35 : 0; g.applySeason();
  }, [season, hour, weather]);

  // 1) 여는 장면: 섬을 돌아보며 제목
  await setEnv('spring', 11, 'clear');
  await ev(() => document.querySelectorAll('.hud').forEach((e) => { if (e.id !== 'toasts') e.style.visibility = 'hidden'; }));
  await ev(() => {
    document.getElementById('start').style.visibility = 'hidden';
    const t = document.getElementById('title'); t.style.display = 'flex';
    t.innerHTML = '<b>환상의 섬, 제주</b><span>진짜 오름을 다녀오면 깨어나는 3D 힐링 게임</span>';
  });
  await toasts(false);
  await skipTime(1);
  await scene('1_title', 2.4, {}, (k) => cam(lerp3([-48, 34, 62], [8, 26, 66], k), [0, 2, 0]));

  // 마을에 들어가기(촬영 전 준비)
  await ev(() => { document.getElementById('title').style.display = 'none'; document.getElementById('start').style.visibility = 'visible'; const i = document.querySelector('input[placeholder="예) 하늘"]'); i.value = '하늘'; i.dispatchEvent(new Event('input', { bubbles: true })); });
  await camOff();
  await click('button', '노루$');
  await click('button', '섬에 들어가기');
  await skipTime(0.6);
  await click('button', '건너뛰기');
  await skipTime(2.5);

  // 2) 캐릭터: 사람·노루·고라니와 옷을 한 줄로 세워 보여 줌
  await ev(() => {
    const looks = [
      { outfit: 'hanbok', hair: '#f4a6b8', style: 'halfup', face: 1, shirt: '#f4c430', ribbon: '#fff3b8' },
      { outfit: 'haenyeo', hair: '#1f1a17', style: 'short', face: 2, shirt: '#2f7fa3', hat: '#ffffff', band: '#2f7fa3' },
      { species: 'noru', antlers: true, outfit: 'galot', shirt: '#b8774a', collar: '#efdcbc', belt: '#9a5a34', shoe: '#a8743a', bag: 'pouch' },
      { species: 'noru', tusks: true, outfit: 'knit', shirt: '#d9a43a', bag: 'acorn' },
      { outfit: 'hiking', hair: '#3b2a20', style: 'short', face: 0, shirt: '#e9785b', hat: '#f4c430', band: '#e9785b' },
    ];
    window.__line = looks.map((o, i) => {
      const g = window.__dev.makeAvatar({ pants: '#3f5566', hat: '', band: '#ffffff', umbrella: '#f4c430', shoe: '#2f7fa3', ...o });
      g.position.set((i - 2) * 1.6, 0, 26.6); window.__dev.scene.add(g); return g;
    });
    window.__game.player.obj.visible = false;
    document.getElementById('tags') && (document.getElementById('tags').style.visibility = 'hidden');
  });
  await hud(false); await tags(false);
  await cap('사람 · 노루 · 고라니, 옷도 골라 입는 탐험대원');
  await scene('2_chars', 2.6, {}, async (k) => {
    await ev((k) => window.__line.forEach((g, i) => { g.rotation.y = Math.sin(k * 6 + i) * 0.35; g.position.y = Math.max(0, Math.sin(k * 14 - i * 0.9)) * 0.25; }), k);
    await cam(lerp3([-1.5, 4.2, 35.2], [1.5, 4.2, 35.2], k), [0, 1.2, 26.6]);
  });
  await ev(() => { window.__line.forEach((g) => window.__dev.scene.remove(g)); window.__game.player.obj.visible = true; });
  await tags(true);

  // 3) 섬 마을
  await cap('이웃 탐험대원 · 제주마 · 흑돼지가 사는 마을');
  await scene('3_village', 2.0, {}, (k) => cam(lerp3([-16, 17, 46], [15, 13, 44], k), lerp3([-6, 1, 25], [5, 1, 24], k)));
  await camOff();
  await hud(true);
  await skipTime(1);

  // 4) 할망에게 코스 묻기
  await cap('설문대할망이 오늘 갈 오름을 골라 줘요');
  await scene('4_chat', 5.6, {
    0.1: () => click('#shelfBtn'),
    0.5: () => click('#shelfWrap *', '^\\W*코스 묻기$'),
    1.1: () => click('button', '^7살$'),
    2.0: () => click('button', '보통이에요'),
    2.9: () => click('button', '^제주시$'),
    3.8: () => click('button', '비 올 것 같아요'),
  });
  await click('[aria-label="닫기"]');

  // 5) 오름 깨우기 (이웃은 잠깐 숨겨야 방명록 버튼이 바로 떠요)
  await ev(() => window.__game.chars.forEach((c) => { if (!c.isPlayer) { c.obj.visible = false; c.tag.style.display = 'none'; if (c.bubble) c.bubble.style.display = 'none'; c.bubbleT = 0; } }));
  await place(-9, -23.8);
  await skipTime(2);
  const P0 = [-4, 9.5, -12], L0 = [-9, 1.5, -28];
  await cam(P0, L0);
  await skipTime(0.3);
  await cap('진짜 오름을 다녀오면…');
  await scene('5_wake', 5.2, {
    0.9: async () => { await camOff(); await skipTime(0.1); console.log('  prompt:', await ev(() => document.getElementById('prompt').textContent)); await click('#prompt', '도두봉'); },
    1.9: async () => { await click('#panelBody button', '도착했어요'); await cap('게임 속 오름이 깨어나요!'); },
    3.0: () => click('#panelClose'),
  }, async (k) => { if (k >= 3.0 / 5.2) await cam(lerp3([-2, 15, -10], [-16, 13, -14], (k - 3.0 / 5.2) / (1 - 3.0 / 5.2)), L0); });

  // 6) 방명록
  await camOff();
  await skipTime(0.5);
  await cap('방명록에 스티커 발자국 (자유 채팅 없음)');
  await scene('6_guestbook', 2.0, {
    0.1: () => click('#prompt', '도두봉'),
    1.0: () => click('#panelBody button', '꽃이 예뻐요'),
  });
  await click('#panelClose');

  await ev(() => window.__game.chars.forEach((c) => { c.obj.visible = true; c.tag.style.display = ''; }));
  // 7) 계절과 날씨
  await hud(false);
  await place(0, 24);
  const P1 = [-20, 24, 40], P2 = [20, 22, 40], LH = [0, 3, -4];
  const seasons = [['spring', 'clear', '봄'], ['autumn', 'clear', '가을'], ['winter', 'snow', '눈 오는 겨울']];
  for (let i = 0; i < seasons.length; i++) {
    const [s, w, name] = seasons[i];
    await setEnv(s, 12, w);
    await cam(lerp3(P1, P2, i / 3), LH);
    await skipTime(1.5);
    await cap('계절과 날씨가 바뀌는 섬 · ' + name);
    await scene('7_season' + i, 1.1, {}, (k) => cam(lerp3(P1, P2, (i + k) / 3), LH));
  }

  // 8) 밤: 한라산 노루·고라니
  await camOff();
  await setEnv('winter', 21, 'clear');
  await ev(() => { window.__game.env.snowCover = 0.35; });
  await skipTime(5);
  await ev(() => { document.getElementById('toasts').innerHTML = ''; });
  await toasts(false); await hud(false); await tags(false);
  await ev(() => {
    if (window.__dev.deer) window.__dev.deer.dist = 999;
  });
  await skipTime(0.2);
  await ev(() => {
    const rnd = Math.random; let i = 0; Math.random = () => (i++ === 0 ? 0.1 : i === 2 ? 0.8 : rnd()); // 두 마리, 왼쪽→오른쪽
    window.__spawnDeer(); Math.random = rnd;
    const d = window.__dev.deer; d.dist = d.len * 0.13;
  });
  await cap('밤에는 한라산에서 노루·고라니가!');
  await scene('8_night', 4.8, {}, (k) => cam(lerp3([-3, 4.2, 39], [3, 4.2, 37], k), [0, 5.2, 12]));

  // 9) 끝 화면
  await tags(true);
  await cap('');
  await ev((qr) => {
    const e = document.getElementById('endcard'); e.style.display = 'flex';
    e.innerHTML = `<img src="${qr}"><div><b>환상의 섬, 제주<br>오름 탐험대</b><span>QR을 찍고 놀러 오세요!</span></div>`;
  }, qr);
  await scene('9_end', 1.7);

  await browser.close();
  if (errors.length) console.log('페이지 오류:', errors.join(' | '));
  if (PREVIEW) return console.log('미리보기 완료: build/preview_*.jpg');

  const total = n / FPS, final = path.join(out, '시연영상_기능.mp4');
  const r = spawnSync('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', '-framerate', String(FPS), '-i', path.join(frames, 'f%05d.jpg'),
    '-i', path.join(__dirname, 'assets', '시연배경음_발랄.wav'),
    '-af', `afade=t=in:st=0:d=0.5,afade=t=out:st=${(total - 2).toFixed(2)}:d=2,volume=0.8`, '-t', total.toFixed(3),
    '-c:v', 'libx264', '-crf', '19', '-preset', 'slow', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-ar', '48000', '-b:a', '160k', '-movflags', '+faststart', final], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error('ffmpeg: ' + r.stderr);
  console.log(`완료: ${final} (${total.toFixed(1)}초)`);
})().catch((e) => { console.error('실패:', e.message); process.exit(1); });
