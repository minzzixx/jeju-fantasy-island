// 배포된 게임을 로그인 없이(가짜 이름 "하늘") 시연 순서대로 조작하면서 화면을 녹화해요.
// 결과: build/demo_raw.webm + build/demo_marks.json (장면 전환 시각)
// 서버·실제 계정은 건드리지 않아요. 기록은 이 임시 브라우저에만 저장돼요.
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const URL = 'https://jeju-fantasy-island.vercel.app/prototype/village3d.html';
const build = path.join(__dirname, 'build');
fs.mkdirSync(build, { recursive: true });
const VW = 1280, VH = 720;
const SCALE = 1.5; // 화면 배치는 1280×720 그대로, 점 수만 1.5배(1920×1080)

(async () => {
  const browser = await chromium.launch({ channel: 'chrome', args: ['--ignore-gpu-blocklist', '--enable-gpu-rasterization', '--enable-zero-copy', '--force-device-scale-factor=' + SCALE] });
  const ctx = await browser.newContext({
    viewport: { width: VW, height: VH }, deviceScaleFactor: SCALE,
  });
  const page = await ctx.newPage();
  const framesDir = path.join(build, 'frames_demo');
  fs.rmSync(framesDir, { recursive: true, force: true }); fs.mkdirSync(framesDir, { recursive: true });
  const cdp = await ctx.newCDPSession(page);
  const frames = [];
  cdp.on('Page.screencastFrame', async (f) => {
    const name = 'f' + String(frames.length).padStart(6, '0') + '.jpg';
    fs.writeFileSync(path.join(framesDir, name), Buffer.from(f.data, 'base64'));
    frames.push({ name, t: Date.now() });
    cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {});
  });
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: VW * SCALE, maxHeight: VH * SCALE, everyNthFrame: 1 });
  const t0 = Date.now();
  const marks = {};
  const mark = (k) => { marks[k] = (Date.now() - t0) / 1000; console.log(k, marks[k].toFixed(1)); };
  const pause = (ms) => page.waitForTimeout(ms);
  // 패널이 화면보다 길 때: 보이게 스크롤한 뒤 눌러요
  const panelClick = async (re) => {
    await page.waitForFunction((src) => [...document.querySelectorAll('#panelBody button')].some((b) => new RegExp(src).test(b.textContent)), re.source, { timeout: 20000 });
    await page.evaluate((src) => { const b = [...document.querySelectorAll('#panelBody button')].find((x) => new RegExp(src).test(x.textContent)); b.scrollIntoView({ block: 'center', behavior: 'smooth' }); }, re.source);
    await page.waitForTimeout(900);
    await page.evaluate((src) => { [...document.querySelectorAll('#panelBody button')].find((x) => new RegExp(src).test(x.textContent)).click(); }, re.source);
  };
  const clickText = async (re, opt = {}) => { const l = page.getByRole('button', { name: re }).first(); await l.waitFor({ state: 'visible', timeout: opt.timeout || 20000 }); await l.click(); };

  await page.goto(URL, { waitUntil: 'load' });
  await page.getByPlaceholder('예) 하늘').waitFor({ timeout: 30000 });
  await pause(2500);
  mark('step1');                                   // 1) 시작 화면 → 섬 입장
  await page.getByPlaceholder('예) 하늘').fill('하늘');
  await pause(900);
  await page.getByRole('button', { name: /^\W*노루$/ }).first().click();
  await pause(1200);
  await clickText(/섬에 들어가기/);
  await pause(1800);
  const skip = page.getByRole('button', { name: /건너뛰기/ });
  if (await skip.isVisible().catch(() => false)) await skip.click();
  await pause(1500);

  // 낮 시간으로 고정(밤이 되면 화면이 어두워서) — 영상에서는 잘라 내요
  mark('setupStart');
  await page.locator('#islandBtn').click();
  await pause(600);
  await page.locator('#envChip').click();
  await pause(600);
  await page.evaluate(() => {
    const a = document.getElementById('autoTime'); if (a && a.checked) { a.checked = false; a.dispatchEvent(new Event('change')); }
    const h = document.getElementById('hourRange'); if (h) { h.value = '13'; h.dispatchEvent(new Event('input')); }
  });
  await pause(500);
  await page.locator('#dim').click({ position: { x: 4, y: 4 }, force: true }); // 어두운 바깥을 눌러 패널 닫기
  const closeBtn = page.getByRole('button', { name: '닫기' });
  if (await closeBtn.first().isVisible().catch(() => false)) await closeBtn.first().click();
  await pause(400);
  await page.locator('#islandBtn').click().catch(() => {});
  await pause(1200);
  mark('setupEnd');
  await pause(800);

  mark('step2');                                   // 2) 탐험 책장 → 코스 묻기
  await page.locator('#shelfBtn').click();
  await pause(1200);
  await page.getByText('코스 묻기', { exact: true }).first().click();
  await pause(2500);
  await clickText(/^7살$/); await pause(1800);
  await clickText(/보통이에요/); await pause(1800);
  await clickText(/^제주시$/); await pause(1800);
  await clickText(/비 올 것 같아요/); await pause(5500);
  await clickText(/^닫기$/); await pause(1200);
  if (await page.getByText('코스 묻기', { exact: true }).first().isVisible().catch(() => false)) { await page.locator('#shelfBtn').click(); await pause(800); } // 책장이 열려 있으면 접기

  mark('walkStart');                               // 3) 도두봉까지 걸어가기
  const guestBtn = page.getByRole('button', { name: /도두봉 발자국 방명록/ });
  const pos = () => page.evaluate(() => {
    const tags = [...document.querySelectorAll('.tag')];
    const me = tags.find((e) => e.textContent.trim() === '하늘');
    const od = tags.find((e) => /도두봉/.test(e.textContent) && e.classList.contains('oreum'));
    const c = (e) => { const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; };
    return me && od ? { me: c(me), od: c(od) } : null;
  });
  const t1 = Date.now();
  while (!(await guestBtn.isVisible().catch(() => false)) && Date.now() - t1 < 90000) {
    const p = await pos();
    if (!p) { await page.keyboard.down('w'); await pause(400); await page.keyboard.up('w'); continue; }
    const dx = p.od[0] - p.me[0], dy = p.od[1] - p.me[1];
    console.log('walk', Math.round(p.me[0]), Math.round(p.me[1]), '->', Math.round(p.od[0]), Math.round(p.od[1]));
    const sc = 300 / Math.max(Math.abs(dx), Math.abs(dy), 1);
    const tx = Math.min(VW * 0.9, Math.max(VW * 0.1, p.me[0] + dx * sc));
    const ty = Math.min(VH * 0.62, Math.max(VH * 0.22, p.me[1] + dy * sc));
    await page.mouse.click(tx, ty);
    await pause(1300);
  }
  if (!(await guestBtn.isVisible().catch(() => false))) { await page.screenshot({ path: path.join(build, 'walk_fail.png') }); } if (!(await guestBtn.isVisible().catch(() => false))) throw new Error('도두봉까지 가지 못했어요');
  await pause(1500);
  mark('walkEnd');
  await guestBtn.click({ force: true });                          // 3) 시연용 버튼으로 깨우기
  await pause(1800);
  await panelClick(/도착했어요/);
  await pause(3500);
  await page.screenshot({ path: path.join(build, 'demo_check_awake.png') });
  mark('step4');                                   // 4) 방명록 스티커
  const gb2 = page.getByRole('button', { name: /도두봉 발자국 방명록/ });
  await gb2.waitFor({ state: 'visible', timeout: 15000 });
  await gb2.click({ force: true });
  await pause(1800);
  await panelClick(/꽃이 예뻐요/);
  await pause(3000);
  mark('end');

  await cdp.send('Page.stopScreencast').catch(() => {});
  await ctx.close();
  // 받은 화면들을 시간 간격대로 이어 붙여 30프레임 영상으로 만들어요
  const t00 = frames[0].t;
  const lines = [];
  frames.forEach((f, i) => { const d = i < frames.length - 1 ? (frames[i + 1].t - f.t) / 1000 : 0.5; lines.push(`file '${f.name}'`, `duration ${Math.max(d, 0.001).toFixed(3)}`); });
  lines.push(`file '${frames[frames.length - 1].name}'`);
  fs.writeFileSync(path.join(framesDir, 'list.txt'), lines.join('\n'));
  const r = require('child_process').spawnSync('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', 'list.txt', '-vf', 'fps=30,format=yuv420p', '-c:v', 'libx264', '-crf', '17', '../demo_raw.mp4'], { cwd: framesDir, encoding: 'utf8' });
  if (r.status !== 0) throw new Error('ffmpeg: ' + r.stderr);
  // 표시는 영상 0초 기준으로 맞춰요
  const off = (t00 - t0) / 1000;
  for (const k of Object.keys(marks)) marks[k] = marks[k] - off;
  console.log('화면', frames.length, '장');
  fs.writeFileSync(path.join(build, 'demo_marks.json'), JSON.stringify(marks, null, 1));
  await browser.close();
  console.log('녹화 완료');
})().catch((e) => { console.error('실패:', e.message); process.exit(1); });
