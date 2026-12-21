// 발랄한 시연 배경음을 직접 합성해요(외부 음원 없음, 저작권 걱정 없는 창작곡).
// 도-솔-라-파 코드 진행, 마림바 같은 멜로디, 통통 튀는 반주, 가벼운 리듬. 약 62초, 124BPM.
const fs = require('fs');
const path = require('path');
const SR = 44100, BPM = 124, BEAT = 60 / BPM, EIGHTH = BEAT / 2, BAR = BEAT * 4;
const BARS = 32;
const N = Math.ceil(BARS * BAR * SR) + SR;
const L = new Float32Array(N), R = new Float32Array(N);
let seed = 7; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296) * 2 - 1;

const add = (t0, dur, fn, gain, pan) => {
  const s0 = Math.floor(t0 * SR), n = Math.floor(dur * SR);
  const gl = gain * (pan <= 0 ? 1 : 1 - pan), gr = gain * (pan >= 0 ? 1 : 1 + pan);
  for (let i = 0; i < n && s0 + i < N; i++) { const v = fn(i / SR); L[s0 + i] += v * gl; R[s0 + i] += v * gr; }
};
const TAU = Math.PI * 2;
const mallet = (f) => (t) => (Math.sin(TAU * f * t) * Math.exp(-t * 7) + 0.35 * Math.sin(TAU * f * 4 * t) * Math.exp(-t * 20) + 0.12 * Math.sin(TAU * f * 2 * t) * Math.exp(-t * 10)) * Math.min(1, t * 400);
const pluck = (f) => (t) => (Math.sin(TAU * f * t) + 0.5 * Math.sin(TAU * f * 2 * t) + 0.25 * Math.sin(TAU * f * 3 * t)) * Math.exp(-t * 11) * Math.min(1, t * 500);
const bass = (f) => (t) => (Math.sin(TAU * f * t) + 0.3 * Math.sin(TAU * f * 2 * t)) * Math.exp(-t * 4.5) * Math.min(1, t * 300);
const kick = () => (t) => Math.sin(TAU * (48 + 90 * Math.exp(-t * 28)) * t) * Math.exp(-t * 11);
const shaker = () => { let p = 0; return (t) => { const x = rnd(); const y = x - p; p = x; return y * Math.exp(-t * 55); }; };

// 코드(도-솔-라-파): 반주 음, 베이스 음
const CH = [
  { notes: [261.63, 329.63, 392.0], root: 65.41 },
  { notes: [196.0, 246.94, 293.66], root: 98.0 },
  { notes: [220.0, 261.63, 329.63], root: 110.0 },
  { notes: [174.61, 220.0, 261.63], root: 87.31 },
];
const SC = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5]; // 도 레 미 솔 라 도(높은)
const PA = [[2, -1, 3, 2, 0, -1, 1, -1], [1, -1, 2, 3, 2, -1, 1, -1], [4, -1, 3, 2, 3, -1, 2, -1], [3, -1, 4, 5, 4, -1, 3, -1]];
const PB = [[5, -1, 4, 3, 4, -1, 3, 2], [2, -1, 3, 2, 1, -1, 2, -1], [0, -1, 1, 2, 3, -1, 2, 1], [0, -1, 2, 1, 0, -1, -1, -1]];

for (let bar = 0; bar < BARS; bar++) {
  const c = CH[bar % 4], t0 = bar * BAR;
  const phrase = Math.floor(bar / 4), pat = (phrase % 2 === 0 ? PA : PB)[bar % 4];
  // 멜로디(왼쪽 살짝)
  pat.forEach((d, i) => { if (d >= 0) add(t0 + i * EIGHTH, 0.5, mallet(SC[d]), 0.30, -0.25); });
  // 통통 튀는 반주(오른쪽 살짝): 뒷박에 짧게
  for (let i = 1; i < 8; i += 2) c.notes.forEach((f, k) => add(t0 + i * EIGHTH + k * 0.006, 0.25, pluck(f * 2), 0.07, 0.3));
  // 베이스: 1박, 3박, 그리고 4박 뒷박
  add(t0, 0.5, bass(c.root), 0.5, 0); add(t0 + 2 * BEAT, 0.5, bass(c.root), 0.45, 0); add(t0 + 3.5 * BEAT, 0.3, bass(c.root * 1.5), 0.3, 0);
  // 가벼운 리듬: 부드러운 킥 + 셰이커
  add(t0, 0.3, kick(), 0.45, 0); add(t0 + 2 * BEAT, 0.3, kick(), 0.38, 0);
  for (let i = 0; i < 8; i++) add(t0 + i * EIGHTH, 0.12, shaker(), i % 2 ? 0.20 : 0.11, 0.1);
}
// 아주 작은 울림(스테레오 에코)
const D1 = Math.floor(EIGHTH * 1.5 * SR), D2 = Math.floor(EIGHTH * 2.2 * SR);
for (let i = N - 1; i >= 0; i--) { if (i >= D1) L[i] += R[i - D1] * 0.18; if (i >= D2) R[i] += L[i - D2] * 0.14; }
let peak = 0; for (let i = 0; i < N; i++) peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
const g = 0.8 / peak, len = Math.floor(BARS * BAR * SR) + Math.floor(SR * 0.6);
const buf = Buffer.alloc(44 + len * 4);
buf.write('RIFF', 0); buf.writeUInt32LE(36 + len * 4, 4); buf.write('WAVEfmt ', 8); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22);
buf.writeUInt32LE(SR, 24); buf.writeUInt32LE(SR * 4, 28); buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34); buf.write('data', 36); buf.writeUInt32LE(len * 4, 40);
for (let i = 0; i < len; i++) { buf.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(L[i] * g * 32767))), 44 + i * 4); buf.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(R[i] * g * 32767))), 46 + i * 4); }
const out = path.join(__dirname, 'assets', '시연배경음_발랄.wav');
fs.writeFileSync(out, buf);
console.log('완료:', out, (len / SR).toFixed(1) + '초');
