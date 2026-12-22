// 기능 시연 영상에 귀여운 설명 목소리(Windows Heami)를 입혀요. → out/시연영상_기능_목소리.mp4
// 화면은 그대로 복사하고, 목소리가 나올 때는 배경음을 낮춰요. 외부로 보내는 것은 없어요.
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const root = __dirname, build = path.join(root, 'build'), out = path.join(root, 'out');
const src = path.join(out, '시연영상_기능.mp4'); // record-features.js 가 만든 목소리 없는 원본
const run = (cmd, args) => {
  const r = spawnSync(cmd, args, { cwd: build, encoding: 'utf8', maxBuffer: 1 << 26 });
  if (r.status !== 0) throw new Error(cmd + ' 실패:\n' + (r.stderr || r.stdout));
  return r.stdout;
};
const dur = (f) => parseFloat(run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f]));

// [장면 시작, 장면 끝, 읽을 말] — record-features.js 의 장면 길이에 맞췄어요
const LINES = [
  [0.0, 2.4, '환상의 섬, 제주!'],
  [2.4, 5.0, '탐험대원을 골라요.'],
  [5.0, 7.0, '마을 친구들이에요.'],
  [7.0, 12.6, '할망에게 물으면, 오늘 갈 오름을 골라 줘요!'],
  [12.6, 17.8, '진짜 오름을 다녀오면, 짠! 오름이 깨어나요.'],
  [17.8, 19.8, '발자국도 남겨요.'],
  [19.8, 23.1, '계절도 바뀌어요.'],
  [23.1, 27.9, '밤에는 노루랑 고라니가 날아와요!'],
  [27.9, 29.6, '놀러 오세요!'],
];

fs.mkdirSync(build, { recursive: true }); fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(build, 'vclips.json'), JSON.stringify(LINES.map(([, , text], i) => ({ id: 'f' + i, text, voice: 'cute' }))), 'utf8');
run('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(root, 'tts.ps1'), 'vclips.json']);

const trim = 'silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse';
let graph = '';
LINES.forEach(([a, b, text], i) => {
  run('ffmpeg', ['-y', '-loglevel', 'error', '-i', `raw_f${i}.wav`, '-af', `${trim},rubberband=pitch=1.34:tempo=0.98,equalizer=f=3200:t=q:w=1.2:g=2,highshelf=f=6000:g=-3,volume=1.45`, '-ar', '48000', '-ac', '2', `say_f${i}.wav`]);
  const room = b - a - 0.2, len = dur(`say_f${i}.wav`);
  const speed = Math.max(1, len / room); // 장면보다 길면 조금 빠르게
  console.log((speed > 1.25 ? '! ' : '  ') + `${a}s ${len.toFixed(1)}s/${room.toFixed(1)}s x${speed.toFixed(2)} ${text}`);
  const ms = Math.round((a + 0.1) * 1000);
  graph += `[${i + 1}:a]atempo=${speed.toFixed(3)},adelay=${ms}|${ms}[v${i}];`;
});
graph += LINES.map((_, i) => `[v${i}]`).join('') + `amix=inputs=${LINES.length}:normalize=0:duration=longest,apad,asplit=2[va][vb];`;
graph += '[0:a]volume=0.55[bg];[bg][va]sidechaincompress=threshold=0.02:ratio=8:attack=20:release=350[duck];';
graph += '[duck][vb]amix=inputs=2:normalize=0:duration=first,loudnorm=I=-16:TP=-1.5:LRA=11[a]';

const final = path.join(out, '시연영상_기능_목소리.mp4');
run('ffmpeg', ['-y', '-loglevel', 'error', '-i', src, ...LINES.flatMap((_, i) => ['-i', `say_f${i}.wav`]),
  '-filter_complex', graph, '-map', '0:v', '-map', '[a]', '-c:v', 'copy', '-c:a', 'aac', '-ar', '48000', '-b:a', '192k', '-shortest', '-movflags', '+faststart', final]);
console.log(`완료: ${final} (${dur(final).toFixed(1)}초)`);
