// Rooms core: a known room is hidden inside synthetic recordings and has to come back out.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as zlib from 'node:zlib';
import { loadRooms, html, seeded, convolve, popRecording, sweepRecording } from './lib/rooms.mjs';

const D = loadRooms();
const sr = 48000;

function corr(a, b, n) {
  let ab = 0, aa = 0, bb = 0;
  for (let i = 0; i < n; i++) { ab += a[i] * b[i]; aa += a[i] * a[i]; bb += b[i] * b[i]; }
  return ab / Math.sqrt(aa * bb);
}
// the hidden room as the sweep can see it: nothing below 30 Hz or above 18 kHz
function bandlimit(h) {
  const N = D.nextPow2(h.length * 2), r = new Float32Array(N), im = new Float32Array(N);
  r.set(h); D.fft(r, im, false);
  for (let k = 0; k < N; k++) { const f = (k <= N / 2 ? k : N - k) * sr / N; if (f < 30 || f > 18000) { r[k] = 0; im[k] = 0; } }
  D.fft(r, im, true);
  return r;
}
const peakAt = (d) => { let p = 0, at = 0; for (let i = 0; i < d.length; i++) { const a = Math.abs(d[i]); if (a > p) { p = a; at = i; } } return at; };

const hidden = D.testRoom(sr, 1.2, 11);
const clean = D.takeRoom([Float32Array.from(hidden[0])], sr);

test('the clean room measures as a room', () => {
  assert.equal(clean.rtBasis, 'T20');
  assert.ok(clean.rt > 0.9 && clean.rt < 1.3, `decay ${clean.rt}`);
  assert.ok(clean.seconds > 1 && clean.seconds < 1.6, `length ${clean.seconds}`);
});

test('pop: the room is cut from its first arrival and measures like the clean room', () => {
  const { rec, at } = popRecording(D, sr, hidden[0]);
  const r = D.takeRoom([rec], sr);
  assert.ok(Math.abs(r.startSample - at) < sr * 0.001, `start ${r.startSample / sr}`);
  assert.ok(Math.abs(r.rt - clean.rt) / clean.rt < 0.15, `decay ${r.rt} vs ${clean.rt}`);
  assert.ok(corr(r.channels[0].subarray(at - r.startSample), hidden[0], Math.round(0.3 * sr)) > 0.99);
  assert.equal(r.clipped, false);
  // 50 dB of noise under the pop: the tail is kept only until it sinks into that
  assert.ok(r.seconds < clean.seconds - 0.2 && r.seconds > 0.4, `kept ${r.seconds}`);
});

test('pop: with two pops in a file the louder one is taken', () => {
  const g = seeded(8), n = 6 * sr, rec = new Float32Array(n);
  for (let i = 0; i < n; i++) rec[i] = (g() * 2 - 1) * 0.0005;
  for (let i = 0; i < hidden[0].length && sr + i < n; i++) rec[sr + i] += 0.5 * hidden[0][i];
  for (let i = 0; i < hidden[0].length && 2 * sr + i < n; i++) rec[2 * sr + i] += 0.9 * hidden[0][i];
  const r = D.takeRoom([rec], sr);
  assert.ok(Math.abs(r.startSample - 2 * sr) < sr * 0.001, `start ${r.startSample / sr}`);
});

test('pop: a clipped peak is flagged', () => {
  const g = seeded(2), rec = new Float32Array(3 * sr);
  for (let i = 0; i < rec.length; i++) rec[i] = (g() * 2 - 1) * 0.001;
  for (let i = 0; i < 60; i++) rec[sr - 60 + i] = 3 * Math.sin(Math.PI * i / 60);   // a pop about a millisecond wide, three times over full scale
  for (let i = 0; i < hidden[0].length; i++) rec[sr + i] += 0.6 * hidden[0][i];
  for (let i = 0; i < rec.length; i++) rec[i] = Math.max(-1, Math.min(1, rec[i]));
  assert.equal(D.takeRoom([rec], sr).clipped, true);
});

test('pop: digital silence around the room does not read as endless range', () => {
  const rec = new Float32Array(4 * sr);
  rec.set(hidden[0], sr);
  const r = D.takeRoom([rec], sr);
  assert.ok(r.range <= 96, `range ${r.range}`);
});

test('pop: silence and scraps are refused', () => {
  assert.equal(D.takeRoom([new Float32Array(sr)], sr).error, 'silent');
  assert.equal(D.takeRoom([Float32Array.from({ length: 2000 }, (_, i) => (i === 500 ? 1 : 0))], sr).error, 'short');
});

test('sweep: the room comes back out of a stereo recording of the sweep', () => {
  const L = sweepRecording(D, sr, hidden[0]), R = sweepRecording(D, sr, hidden[1]);
  const n = Math.min(L.rec.length, R.rec.length);
  const dec = D.deconvolve([L.rec.subarray(0, n), R.rec.subarray(0, n)], D.makeSweep(sr), sr);
  const r = D.takeRoom(dec, sr);
  assert.ok(Math.abs(r.startSample - L.at) < sr * 0.002, `start ${r.startSample / sr}`);
  const ref = bandlimit(hidden[0]), m = Math.round(0.3 * sr), a = peakAt(r.channels[0]), b = peakAt(ref);
  assert.ok(corr(r.channels[0].subarray(a, a + m), ref.subarray(b, b + m), m) > 0.97, 'left matches the hidden room');
  assert.ok(corr(r.channels[1].subarray(a, a + m), ref.subarray(b, b + m), m) < 0.9, 'right is its own channel');
  assert.ok(Math.abs(r.rt - clean.rt) / clean.rt < 0.15, `decay ${r.rt} vs ${clean.rt}`);
  // the cut ends where the tail meets the noise, not where the file ends
  assert.ok(r.seconds > 0.5 && r.seconds < 2, `kept ${r.seconds}`);
});

test('sweep: only the part of the result the recording can vouch for is returned', () => {
  const sw = D.makeSweep(sr);
  assert.equal(D.deconvolve([sw.slice()], sw, sr), null, 'a recording that ends with the sweep is refused');
  const { rec } = sweepRecording(D, sr, hidden[0], { tail: 1 });
  assert.equal(D.deconvolve([rec], sw, sr)[0].length, rec.length - sw.length);
});

test('sweep: a long recording is cropped around the sweep', () => {
  const sw = D.makeSweep(sr), rec = new Float32Array(70 * sr), at = 41 * sr;
  for (let i = 0; i < sw.length; i++) rec[at + i] = sw[i] * 0.5;
  const c = D.cropAroundLoudest([rec], sr);
  assert.equal(c[0].length, 1 << 21);
  let e = 0;
  for (let i = 0; i < c[0].length; i += 16) e += c[0][i] * c[0][i];
  assert.ok(e > 1000, 'the sweep is inside the crop');
  const short = new Float32Array(20 * sr);
  assert.equal(D.cropAroundLoudest([short], sr)[0], short, 'a short recording is left alone');
});

test('saved file: a 24-bit WAV that reads back, inside a stored zip that reads back', () => {
  const room = D.takeRoom(D.testRoom(sr), sr);
  const wav = D.wav24(room.channels, room.sr), v = new DataView(wav.buffer);
  const tag = (o) => String.fromCharCode(wav[o], wav[o + 1], wav[o + 2], wav[o + 3]);
  assert.deepEqual([tag(0), tag(8), tag(12), tag(36)], ['RIFF', 'WAVE', 'fmt ', 'data']);
  assert.deepEqual([v.getUint16(20, true), v.getUint16(22, true), v.getUint32(24, true), v.getUint16(34, true)], [1, 2, sr, 24]);
  const frames = room.channels[0].length;
  assert.equal(v.getUint32(40, true), frames * 2 * 3);
  assert.equal(wav.length, 44 + frames * 6);
  const s24 = (o) => { const x = wav[o] | (wav[o + 1] << 8) | (wav[o + 2] << 16); return (x & 0x800000 ? x - 0x1000000 : x) / 8388607; };
  for (const i of [0, 24, 100, 5000, frames - 1]) for (const c of [0, 1]) assert.ok(Math.abs(s24(44 + (i * 2 + c) * 3) - room.channels[c][i]) < 2 / 8388607, `frame ${i} ch ${c}`);

  const parts = D.zipStore([{ name: 'test room.wav', data: wav }], new Date(2026, 11, 23, 10, 30, 0));
  const zip = Buffer.concat(parts.map((p) => Buffer.from(p.buffer, p.byteOffset, p.byteLength)));
  assert.equal(zip.readUInt32LE(0), 0x04034b50);
  const nameLen = zip.readUInt16LE(26);
  assert.equal(zip.subarray(30, 30 + nameLen).toString(), 'test room.wav');
  assert.deepEqual([zip.readUInt16LE(8), zip.readUInt32LE(18), zip.readUInt32LE(22)], [0, wav.length, wav.length], 'stored, sizes match');
  assert.ok(zip.subarray(30 + nameLen, 30 + nameLen + wav.length).equals(Buffer.from(wav.buffer)));
  if (typeof zlib.crc32 === 'function') assert.equal(zip.readUInt32LE(14), zlib.crc32(wav));
  const end = zip.length - 22;
  assert.equal(zip.readUInt32LE(end), 0x06054b50);
  assert.equal(zip.readUInt16LE(end + 10), 1);
  assert.equal(zip.readUInt32LE(zip.readUInt32LE(end + 16)), 0x02014b50, 'central directory sits where the end record says');
});

test('the test room and test sound are the same every time and stay under full scale', () => {
  const a = D.testSound(sr), b = D.testSound(sr);
  assert.deepEqual(a.subarray(0, 4000), b.subarray(0, 4000));
  let top = 0;
  for (const s of a) top = Math.max(top, Math.abs(s));
  assert.ok(top > 0.2 && top < 0.99, `peak ${top}`);
  assert.deepEqual(D.testRoom(sr)[0].subarray(0, 4000), D.testRoom(sr)[0].subarray(0, 4000));
});

test('the drawing envelope is in dB below the peak', () => {
  const env = D.envelopeDb(clean.channels, 200);
  assert.ok(Math.max(...env) === 0 && env[199] < -40);
});

test('the module is one self-contained file', () => {
  assert.ok(!/(?:src|href)="https?:/.test(html), 'no script, style, font or image from another host');
  assert.ok(!/\bfetch\(|XMLHttpRequest|WebSocket|sendBeacon/.test(html), 'nothing is sent or fetched');
  assert.ok(/<script id="core">/.test(html));
});
