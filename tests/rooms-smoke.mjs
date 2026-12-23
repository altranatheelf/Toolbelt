// End-to-end for Rooms: the first frame, play, a pop recording, a file that is not audio, a sweep
// recording, a chosen sound, the sweep player, both microphone paths (Chromium's fake device),
// save, a refused microphone, the phone layout, and the card on the launcher.
// Run: npm run smoke:rooms   (Playwright + Chromium, or the installed Chrome; SHOT_DIR=... saves screenshots)
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { loadPlaywright } from './lib/core.mjs';
import { loadRooms, HTML_PATH, popRecording, sweepRecording } from './lib/rooms.mjs';

const D = loadRooms();
const { chromium, devices } = await loadPlaywright();
const shots = process.env.SHOT_DIR;
const sr = 48000;
const dir = mkdtempSync(join(tmpdir(), 'rooms-smoke-'));
const URL_ROOMS = pathToFileURL(HTML_PATH).href;
const URL_LAUNCHER = pathToFileURL(fileURLToPath(new URL('../index.html', import.meta.url))).href;

// a 2.4 s computed room hidden in a mono pop recording and in a stereo sweep recording
const hidden = D.testRoom(sr, 2.4, 21);
const POP = join(dir, 'pop in the stairwell.wav'), SWEEP = join(dir, 'sweep in the hall.wav'), BAD = join(dir, 'not audio.wav');
writeFileSync(POP, D.wav24([popRecording(D, sr, hidden[0], { tail: 3, noiseDb: -52 }).rec], sr));
{
  const L = sweepRecording(D, sr, hidden[0], { lead: 1.3, tail: 3, level: 0.6, noiseDb: -50, seed: 6 }).rec;
  const R = sweepRecording(D, sr, hidden[1], { lead: 1.3, tail: 3, level: 0.6, noiseDb: -50, seed: 7 }).rec;
  const n = Math.min(L.length, R.length);
  writeFileSync(SWEEP, D.wav24([L.subarray(0, n), R.subarray(0, n)], sr));
}
writeFileSync(BAD, 'this is not audio at all');

const args = ['--autoplay-policy=no-user-gesture-required', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'];
if (process.getuid && process.getuid() === 0) args.push('--no-sandbox');
let browser;
try { browser = await chromium.launch({ args }); } catch { browser = await chromium.launch({ channel: 'chrome', args }); }

const IDS = ['rt', 'rt-cap', 'plot-cap', 'room-name', 'st-len', 'st-range', 'st-fmt', 'room-msg', 'sound-name', 'sound-msg', 'play-msg', 'state'];
const read = (page) => page.evaluate((ids) => Object.fromEntries(ids.map((i) => [i, document.getElementById(i).textContent])), IDS);
const text = (page, id) => page.textContent('#' + id);
async function open(opts) {
  const ctx = await browser.newContext(opts);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(URL_ROOMS);
  return { page, errors };
}

try {
  const { page, errors } = await open({ acceptDownloads: true, viewport: { width: 1280, height: 900 } });

  // first frame: a labelled test room and test sound, numbers filled in, nothing to tap first
  let s = await read(page);
  assert.ok(s['room-name'].startsWith('Test room') && s['sound-name'].startsWith('Test sound') && s.state === 'test room');
  assert.ok(parseFloat(s.rt) > 1 && parseFloat(s.rt) < 2 && s['st-fmt'] === '48k stereo', JSON.stringify(s));
  assert.ok(await page.isVisible('#keep'), 'Keep it is offered outside the claude.ai viewer');
  if (shots) await page.screenshot({ path: join(shots, 'rooms-1-first-frame.png'), fullPage: true });

  // play and stop
  await page.click('#play');
  assert.equal(await text(page, 'play'), 'Stop');
  await page.fill('#mix', '100'); await page.dispatchEvent('#mix', 'input');
  await page.click('#play');
  assert.equal(await text(page, 'play'), 'Play');

  // a pop recording becomes the room
  await page.setInputFiles('#room-file', POP);
  await page.waitForFunction(() => document.getElementById('room-name').textContent.includes('stairwell'));
  s = await read(page);
  assert.ok(parseFloat(s.rt) > 1.7 && parseFloat(s.rt) < 2.9 && s['st-fmt'] === '48k mono' && s.state === 'your recording', JSON.stringify(s));
  assert.match(s['room-msg'], /dB above the noise/);
  await page.click('#play'); assert.equal(await text(page, 'play'), 'Stop'); await page.click('#play');
  if (shots) await page.screenshot({ path: join(shots, 'rooms-2-pop.png'), fullPage: true });

  // a file that is not audio says so and leaves the room alone
  await page.setInputFiles('#room-file', BAD);
  await page.waitForFunction(() => document.getElementById('room-msg').textContent.includes('would not open'));
  assert.equal(await text(page, 'room-name'), 'pop in the stairwell.wav');

  // a stereo sweep recording becomes the room
  await page.click('summary');
  await page.setInputFiles('#sweep-file', SWEEP);
  await page.waitForFunction(() => document.getElementById('room-name').textContent.includes('hall'), null, { timeout: 60000 });
  s = await read(page);
  assert.ok(parseFloat(s.rt) > 1.7 && parseFloat(s.rt) < 2.9 && s['st-fmt'] === '48k stereo', JSON.stringify(s));

  // the pop recording handed in as a sweep: the recording is shorter than the sweep, so it is refused
  await page.setInputFiles('#sweep-file', POP);
  await page.waitForFunction(() => document.getElementById('room-msg').textContent.includes('stops too soon'));
  assert.equal(await text(page, 'room-name'), 'sweep in the hall.wav');

  // a chosen sound plays; the sweep player starts and stops
  await page.setInputFiles('#sound-file', POP);
  await page.waitForFunction(() => document.getElementById('sound-name').textContent.includes('stairwell'));
  await page.click('#play'); assert.equal(await text(page, 'play'), 'Stop'); await page.click('#play');
  await page.click('#sweep-play'); assert.equal(await text(page, 'sweep-play'), 'Stop the sweep');
  await page.click('#sweep-play'); assert.match(await text(page, 'sweep-play'), /^Play the sweep/);

  // save: a 24-bit stereo WAV named after the recording
  const [download] = await Promise.all([page.waitForEvent('download'), page.click('#save')]);
  assert.equal(download.suggestedFilename(), 'sweep in the hall room.wav');
  const saved = readFileSync(await download.path());
  assert.equal(saved.subarray(0, 4).toString(), 'RIFF');
  assert.deepEqual([saved.readUInt16LE(22), saved.readUInt32LE(24), saved.readUInt16LE(34)], [2, sr, 24]);
  assert.ok(saved.length > 44 + sr * 6, 'more than a second of room');

  // microphone paths, on Chromium's fake device
  assert.ok(await page.isVisible('#mic') && await page.isVisible('#room-rec'));
  await page.click('#mic');
  await page.waitForFunction(() => document.getElementById('mic').textContent.startsWith('Stop'));
  assert.match(await text(page, 'sound-msg'), /headphones/);
  await page.click('#mic');
  assert.equal(await text(page, 'mic'), 'Use the microphone');
  await page.click('#room-rec');
  await page.waitForFunction(() => document.getElementById('room-rec').textContent === 'Recording');
  await page.waitForFunction(() => document.getElementById('room-rec').textContent === 'Record it here', null, { timeout: 20000 });
  s = await read(page);
  assert.ok(s['room-name'] === 'Recorded here' || /silent|too short/.test(s['room-msg']), JSON.stringify(s));

  // back to the test room
  await page.click('#room-test');
  s = await read(page);
  assert.ok(s['room-name'].startsWith('Test room') && s.state === 'test room');
  assert.deepEqual(errors, [], 'no page errors');

  // a refused microphone hides both buttons and says why
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const p = await ctx.newPage();
    await p.addInitScript(() => { navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('no', 'NotAllowedError')); });
    await p.goto(URL_ROOMS);
    await p.click('#mic');
    await p.waitForFunction(() => document.getElementById('sound-msg').textContent.includes('not available'));
    assert.ok(!(await p.isVisible('#mic')) && !(await p.isVisible('#room-rec')));
  }

  // phone layout: nothing wider than the screen, the iPhone hint is shown, both colour schemes draw
  for (const scheme of ['light', 'dark']) {
    const ph = await open({ ...devices['iPhone 13'], colorScheme: scheme });
    assert.ok(await ph.page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'no sideways scroll');
    assert.ok(await ph.page.isVisible('#ios-hint'));
    await ph.page.setInputFiles('#room-file', POP);
    await ph.page.waitForFunction(() => document.getElementById('room-name').textContent.includes('stairwell'));
    const inked = await ph.page.evaluate(() => { const c = document.getElementById('plot'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i]) n++; return n / (d.length / 4); });
    assert.ok(inked > 0.15, 'the tail is drawn');
    if (shots) { await ph.page.waitForTimeout(1800); await ph.page.screenshot({ path: join(shots, `rooms-3-phone-${scheme}.png`), fullPage: true }); }
    assert.deepEqual(ph.errors, [], 'no page errors on the phone');
  }

  // the launcher lists Rooms, the card opens it, and the module's link comes back
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const p = await ctx.newPage();
    await p.goto(URL_LAUNCHER);
    await p.click('a.mod[href="modules/rooms.html"]');
    await p.waitForFunction(() => document.title === 'Rooms');
    await p.click('header a');
    await p.waitForFunction(() => document.title === 'Toolbelt');
  }

  console.log('rooms smoke ok: first frame, play, pop, bad file, sweep, refused sweep, sound, save, microphone, refused microphone, phone, launcher');
} finally {
  await browser.close();
  rmSync(dir, { recursive: true, force: true });
}
