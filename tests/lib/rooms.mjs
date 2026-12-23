// Loads the <script id="core"> block out of modules/rooms.html, so tests exercise exactly
// the code that ships.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const HTML_PATH = fileURLToPath(new URL('../../modules/rooms.html', import.meta.url));
export const html = readFileSync(HTML_PATH, 'utf8');

export function loadRooms() {
  const m = /<script id="core">([\s\S]*?)<\/script>/.exec(html);
  if (!m) throw new Error('no <script id="core"> in modules/rooms.html');
  const mod = {};
  new Function('module', m[1])(mod);
  return mod.exports;
}

// Shared by the core tests and the smoke run: a seeded generator, an FFT convolution built on the
// module's own transform, and recordings with a known room hidden inside them.
export function seeded(seed) {
  let a = seed;
  return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}

export function convolve(D, x, h) {
  const N = D.nextPow2(x.length + h.length);
  const ar = new Float32Array(N), ai = new Float32Array(N), br = new Float32Array(N), bi = new Float32Array(N);
  ar.set(x); br.set(h);
  D.fft(ar, ai, false); D.fft(br, bi, false);
  for (let k = 0; k < N; k++) { const r = ar[k] * br[k] - ai[k] * bi[k], i = ar[k] * bi[k] + ai[k] * br[k]; ar[k] = r; ai[k] = i; }
  D.fft(ar, ai, true);
  return ar.subarray(0, x.length + h.length - 1);
}

// seconds of room noise, then the room's response to one pop, then quiet
export function popRecording(D, sr, room, { lead = 1, tail = 2, level = 0.8, noiseDb = -50, seed = 5 } = {}) {
  const g = seeded(seed), at = Math.round(lead * sr), n = at + room.length + Math.round(tail * sr), rec = new Float32Array(n);
  const amp = level * Math.pow(10, noiseDb / 20);
  for (let i = 0; i < n; i++) rec[i] = (g() * 2 - 1) * amp;
  for (let i = 0; i < room.length; i++) rec[at + i] += level * room[i];
  return { rec, at };
}

// the sweep played into the room, starting `lead` seconds into the recording, with noise under it
export function sweepRecording(D, sr, room, { lead = 0.7, tail = 2, level = 0.5, noiseDb = -45, seed = 9 } = {}) {
  const sw = D.makeSweep(sr), y = convolve(D, sw, room), g = seeded(seed), at = Math.round(lead * sr);
  const n = at + y.length + Math.round(tail * sr), rec = new Float32Array(n);
  let top = 0;
  for (const v of y) top = Math.max(top, Math.abs(v));
  const amp = level * Math.pow(10, noiseDb / 20);
  for (let i = 0; i < n; i++) rec[i] = (g() * 2 - 1) * amp;
  for (let i = 0; i < y.length; i++) rec[at + i] += y[i] * level / top;
  return { rec, at };
}
