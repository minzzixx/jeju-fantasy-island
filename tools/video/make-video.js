// 발표 슬라이드 + 대본으로 영상(mp4)을 만들어요.
//  1) beats.json 의 문장을 Windows 한국어 음성(Heami)으로 읽혀서 음성 파일을 만들고
//  2) Playwright(Chrome)로 슬라이드를 대본 순서대로 넘기며 화면을 찍고
//  3) ffmpeg 로 화면(부드럽게 전환) + 음성 + 시연 배경음을 합쳐요.
// 외부로 보내는 것은 없어요(슬라이드의 Jua 글꼴만 Google Fonts에서 불러와요).
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { pathToFileURL } = require('url');
const { chromium } = require('playwright');

const root = __dirname;
const repo = path.resolve(root, '..', '..');
const build = path.join(root, 'build');
const outDir = path.join(root, 'out');
fs.mkdirSync(build, { recursive: true });
fs.mkdirSync(outDir, { recursive: true });

const FADE = 0.35;          // 화면 전환(초)
const LEAD = 0.2;           // 화면이 바뀐 뒤 목소리가 시작하기까지(초)
const BEAT_GAP = 0.1;       // 문장 사이 쉬는 시간(초)
const SETTLE_MS = 1500;     // 움직임이 끝나길 기다리는 시간(밀리초)

const run = (cmd, args, opts = {}) => {
  const r = spawnSync(cmd, args, { encoding: 'utf8', maxBuffer: 1 << 28, ...opts });
  if (r.status !== 0) throw new Error(`${cmd} 실패:\n${(r.stderr || r.stdout || '').split('\n').slice(-15).join('\n')}`);
  return r.stdout;
};
const dur = (f) => parseFloat(run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f]));

(async () => {
  const cfg = JSON.parse(fs.readFileSync(path.join(root, 'beats.json'), 'utf8'));

  // ---------- 1) 목소리 ----------
  const clips = [];
  cfg.slides.forEach((s, si) => s.beats.forEach((b, bi) => {
    if (b.text) { b.id = `s${si}b${bi}`; clips.push({ id: b.id, text: b.text, voice: b.voice }); }
  }));
  fs.writeFileSync(path.join(build, 'clips.json'), JSON.stringify(clips), 'utf8');
  console.log(`목소리 ${clips.length}개 만드는 중...`);
  run('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(root, 'tts.ps1'), 'clips.json'], { cwd: build });
  const FILTER = {
    calm: 'silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse,rubberband=pitch=0.98:tempo=1.04,equalizer=f=180:t=q:w=1:g=3,highshelf=f=4500:g=-6,lowpass=f=6500,aecho=0.9:0.25:35:0.15,volume=4.3',
    cute: 'silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse,rubberband=pitch=1.34:tempo=0.98,equalizer=f=3200:t=q:w=1.2:g=2,highshelf=f=6000:g=-3,volume=1.45',
  };
  cfg.slides.forEach((s) => s.beats.forEach((b) => {
    if (!b.id) return;
    run('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', '-i', `raw_${b.id}.wav`, '-af', FILTER[b.voice], '-ar', '44100', '-ac', '1', `voice_${b.id}.wav`], { cwd: build });
    b.dur = dur(path.join(build, `voice_${b.id}.wav`));
  }));

  // ---------- 2) 시간표 ----------
  let t = 0;
  const events = [];   // {t, key}  화면이 바뀌는 순간
  const voices = [];   // {t, file}
  let bgm = null;
  events.push({ t: 0, key: null, label: '처음' });
  cfg.slides.forEach((s, si) => {
    if (si > 0) events.push({ t, key: 'ArrowRight', label: `${s.name} 시작` });
    const ts = t;
    t += s.pre;
    s.beats.forEach((b, bi) => {
      const start = b.at !== undefined ? Math.max(ts + b.at, t) : t;
      b.start = start;
      const offs = b.presses;
      offs.forEach((o, k) => events.push({ t: start + o, key: 'ArrowRight', label: `${s.name} ${bi + 1}-${k + 1}` }));
      let end = start + Math.max(...offs) + 1.0;
      if (b.id) { voices.push({ t: start + LEAD, file: `voice_${b.id}.wav` }); end = Math.max(end, start + LEAD + b.dur + 0.15); }
      t = end + BEAT_GAP;
    });
    if (s.minLength) t = Math.max(t, ts + s.minLength);
    s.tEnd = t;
    if (s.bgm) bgm = { t: ts, len: t - ts + s.post };
    t += s.post;
  });
  const total = t;
  console.log(`전체 길이 약 ${total.toFixed(1)}초`);
  if (process.argv.includes('--dry')) return;

  // ---------- 3) 화면 찍기 ----------
  const browser = await chromium.launch({ channel: 'chrome' });
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
  const rawDemo = path.join(build, 'demo_raw.mp4'), rawMarks = path.join(build, 'demo_marks.json');
  const hasDemo = fs.existsSync(rawDemo) && fs.existsSync(rawMarks) && !process.argv.includes('--no-demo');
  await page.goto(pathToFileURL(path.join(repo, 'docs', '발표슬라이드.html')).href + '?manual' + (hasDemo ? '&nophotos' : ''));
  await page.evaluate(() => document.fonts.ready);
  await page.waitForFunction(() => [...document.images].every((i) => i.complete && i.naturalWidth > 0));
  const jua = await page.evaluate(() => document.fonts.check('20px Jua'));
  if (!jua) throw new Error('Jua 글꼴을 불러오지 못했어요(인터넷 연결 확인). 글꼴이 다르면 글자 배치가 어긋나서 멈췄어요.');
  const states = [];
  for (let i = 0; i < events.length; i++) {
    const e = events[i];
    if (e.key) await page.keyboard.press(e.key);
    await page.waitForTimeout(SETTLE_MS);
    const f = `state_${String(i).padStart(3, '0')}.png`;
    await page.screenshot({ path: path.join(build, f) });
    states.push({ t: e.t, file: f, label: e.label });
  }
  await browser.close();
  console.log(`화면 ${states.length}장 찍음`);

  // ---------- 3-2) 시연 녹화를 설명 길이에 맞춰 자르고 빠르게/느리게 맞추기 ----------
  let demo = null;
  if (hasDemo) {
    const m = JSON.parse(fs.readFileSync(rawMarks, 'utf8'));
    const ds = cfg.slides.find((s) => s.bgm);
    const B = ds.beats.filter((b) => b.id);                 // 설명이 있는 4단계
    const st = B.map((b) => b.start);
    const D = [st[1] - st[0], st[2] - st[1], st[3] - st[2], ds.tEnd - st[3]];
    const segs = [];                                          // {a, b, target}
    const add = (a, b, target) => segs.push({ a, b, target });
    // 1) 입장: 설정(낮 시간 맞추기) 부분은 잘라 내요
    const len1 = (m.setupStart - m.step1) + (m.step2 - m.setupEnd);
    add(m.step1, m.setupStart, D[0] * (m.setupStart - m.step1) / len1);
    add(m.setupEnd, m.step2, D[0] * (m.step2 - m.setupEnd) / len1);
    // 2) 코스 묻기
    add(m.step2, m.walkStart, D[1]);
    // 3) 걸어가기(아주 빠르게) + 깨우기
    const N = m.step4 - m.walkEnd;
    const normalT = Math.min(N, D[2] * 0.7);
    add(m.walkStart, m.walkEnd, D[2] - normalT);
    add(m.walkEnd, m.step4, normalT);
    // 4) 방명록
    add(m.step4, m.end, D[3]);
    let f = '';
    segs.forEach((s, i) => { f += `[0:v]trim=start=${s.a.toFixed(3)}:end=${s.b.toFixed(3)},setpts=(PTS-STARTPTS)*${Math.min(1.2, s.target / (s.b - s.a)).toFixed(5)},fps=30,tpad=stop_mode=clone:stop_duration=${Math.max(0, s.target - (s.b - s.a) * 1.2).toFixed(3)}[g${i}];`; });
    f += segs.map((_, i) => `[g${i}]`).join('') + `concat=n=${segs.length}:v=1:a=0,scale=1920:1080:flags=lanczos,format=yuv420p[o]`;
    fs.writeFileSync(path.join(build, 'demo_filter.txt'), f, 'utf8');
    run('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', '-i', 'demo_raw.mp4', '-/filter_complex', 'demo_filter.txt', '-map', '[o]', '-c:v', 'libx264', '-crf', '17', 'demo.mp4'], { cwd: build });
    demo = { start: st[0], end: ds.tEnd, steps: st, speeds: segs.map((s) => +Math.max(1, (s.b - s.a) / s.target).toFixed(1)) };
    console.log('시연 화면 배속:', demo.speeds.join(' / '));
  }

  // ---------- 4) 영상 ----------
  const inputs = [];
  let vf = '';
  states.forEach((s, i) => {
    const len = i < states.length - 1 ? states[i + 1].t - s.t + FADE : total - s.t;
    inputs.push('-loop', '1', '-framerate', '30', '-t', len.toFixed(3), '-i', s.file);
    vf += `[${i}:v]fps=30,scale=1920:1080,setsar=1,format=yuv420p[p${i}];`;
  });
  let last = 'p0';
  for (let i = 1; i < states.length; i++) {
    vf += `[${last}][p${i}]xfade=transition=fade:duration=${FADE}:offset=${states[i].t.toFixed(3)}[x${i}];`;
    last = `x${i}`;
  }
  const nStates = states.length;
  const demoIdx = nStates + voices.length + (bgm ? 1 : 0);
  if (demo) {
    // 시연 녹화를 영상 전체 화면에 덮고(부드럽게 나타났다 사라짐), 아래쪽에 단계 자막을 달아요
    const S = demo.start.toFixed(3), E = demo.end.toFixed(3), L = (demo.end - demo.start).toFixed(3);
    const caps = ['1 · QR로 접속', '2 · 할망에게 코스 묻기', '3 · 오름 깨우기 (시연용 버튼)', '4 · 방명록에 발자국'];
    caps.forEach((c, i) => fs.writeFileSync(path.join(build, 'cap' + i + '.txt'), c, 'utf8'));
    vf += `[${last}]format=yuv420p[vbase];[${demoIdx}:v]format=yuva420p,fade=t=in:st=0:d=0.4:alpha=1,fade=t=out:st=${(demo.end - demo.start - 0.4).toFixed(3)}:d=0.4:alpha=1,setpts=PTS+${S}/TB[dm];[vbase][dm]overlay=x=0:y=0:eof_action=pass:enable='between(t,${S},${E})'[vov];`;
    let cur = 'vov';
    caps.forEach((_, i) => {
      const a0 = (demo.steps[i] + 0.2).toFixed(3), b0 = (i < 3 ? demo.steps[i + 1] : demo.end - 0.3).toFixed(3);
      const nxt = i === 3 ? 'vout' : 'cp' + i;
      vf += `[${cur}]drawtext=fontfile=C\\\\:/Windows/Fonts/malgunbd.ttf:textfile=cap${i}.txt:x=70:y=h-130:fontsize=52:fontcolor=white:box=1:boxcolor=0x2f5d44@0.88:boxborderw=24:enable='between(t,${a0},${b0})'[${nxt}];`;
      cur = nxt;
    });
  } else vf += `[${last}]format=yuv420p[vout];`;

  fs.copyFileSync(path.join(repo, 'tools', 'video', 'assets', '시연배경음_발랄.wav'), path.join(build, 'bgm.wav'));
  const n = states.length;
  let af = '';
  const mixIn = [];
  voices.forEach((v, i) => {
    inputs.push('-i', v.file);
    const ms = Math.round(v.t * 1000);
    af += `[${n + i}:a]aformat=sample_rates=44100:channel_layouts=stereo,adelay=${ms}|${ms}[v${i}];`;
    mixIn.push(`[v${i}]`);
  });
  if (bgm) {
    inputs.push('-i', 'bgm.wav');
    const bi = n + voices.length;
    const ms = Math.round(bgm.t * 1000);
    const L = Math.min(bgm.len, 60);
    af += `[${bi}:a]atrim=0:${L.toFixed(2)},asetpts=PTS-STARTPTS,aformat=sample_rates=44100:channel_layouts=stereo,afade=t=in:st=0:d=2,afade=t=out:st=${(L - 3).toFixed(2)}:d=3,volume=0.3,adelay=${ms}|${ms}[bg];`;
  }
  if (demo) inputs.push('-i', 'demo.mp4');
  af += `${mixIn.join('')}amix=inputs=${mixIn.length}:normalize=0:duration=longest[vm];`;
  if (bgm) af += '[vm]asplit=2[vm1][vm2];[bg][vm1]sidechaincompress=threshold=0.015:ratio=12:attack=15:release=400:makeup=1[bgd];[vm2][bgd]amix=inputs=2:normalize=0:duration=longest[mx];';
  else af += '[vm]anull[mx];';
  af += `[mx]alimiter=limit=0.9,atrim=0:${total.toFixed(3)}[aout]`;
  fs.writeFileSync(path.join(build, 'filter.txt'), vf + af, 'utf8');

  console.log('ffmpeg로 합치는 중...');
  run('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', ...inputs, '-/filter_complex', 'filter.txt',
    '-map', '[vout]', '-map', '[aout]', '-t', total.toFixed(3), '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-pix_fmt', 'yuv420p',
    '-c:a', 'aac', '-ar', '48000', '-b:a', '192k', '-movflags', '+faststart', 'out.mp4'], { cwd: build });
  let final = path.join(outDir, '발표영상.mp4');
  try { fs.copyFileSync(path.join(build, 'out.mp4'), final); }
  catch (e) { // 다른 프로그램에서 열려 있으면 덮어쓰지 않고 새 이름으로 저장해요
    final = path.join(outDir, '발표영상_최신.mp4'); fs.copyFileSync(path.join(build, 'out.mp4'), final);
    console.log('발표영상.mp4 가 열려 있어서 새 이름으로 저장했어요.');
  }
  fs.writeFileSync(path.join(outDir, '시간표.json'), JSON.stringify({ total, states: states.map(({ t, label }) => ({ t: +t.toFixed(2), label })), voices: voices.map((v) => ({ t: +v.t.toFixed(2), file: v.file })) }, null, 1), 'utf8');
  console.log(`완료: ${final} (${dur(final).toFixed(1)}초)`);
})().catch((e) => { console.error('실패:', e.message); process.exit(1); });
