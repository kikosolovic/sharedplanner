// Shrinking videos, in the Chrome that is installed on this computer, because the test browsers have no H.264. Needs npm run serve.
import test from 'node:test';
import assert from 'node:assert/strict';
import { chromium, devices } from 'playwright';
test('videos', async t => {
  const b = await chromium.launch({ channel: 'chrome' }); t.after(() => b.close()); const p = await (await b.newContext(devices['Pixel 7'])).newPage(), errors = []; p.on('pageerror', e => errors.push(e.stack)); p.on('console', m => m.type() === 'error' && !m.text().includes('loaded twice') && errors.push(m.text())); p.setDefaultTimeout(40000);
  await p.goto((process.env.APP || 'http://localhost:8123') + '/?demo&today=2027-06-05#goal-g1'); await p.waitForSelector('#amg1');
  await p.evaluate(() => {
    HTMLInputElement.prototype.click = function () { if (this.id === 'pick') { this.files = window.pic; this.dispatchEvent(new Event('change', { bubbles: true })); } };
    window.film = async (w, h, secs, fps, mbit) => { // a made-up film with a tone
      const B = await import('./node_modules/mediabunny/dist/bundles/mediabunny.min.mjs'), c = new OffscreenCanvas(w, h), x = c.getContext('2d'), out = new B.Output({ format: new B.Mp4OutputFormat(), target: new B.BufferTarget() }), v = new B.CanvasSource(c, { codec: 'avc', bitrate: mbit * 1e6 }), a = new B.AudioBufferSource({ codec: 'aac', bitrate: 96000 });
      out.addVideoTrack(v, { frameRate: fps }); out.addAudioTrack(a); out.setMetadataTags({ title: 'Secret place' }); await out.start(); const s = new AudioBuffer({ length: 48000 * secs, sampleRate: 48000, numberOfChannels: 1 }), d = s.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.sin(i / 20) * .2; const sound = a.add(s);
      for (let i = 0; i < secs * fps; i++) { x.fillStyle = `hsl(${i * 3} 80% 50%)`; x.fillRect(0, 0, w, h); x.fillStyle = '#fff'; x.fillRect((i * 9) % w, 50, 120, 120); await v.add(i / fps, 1 / fps); } await sound; await out.finalize(); const t = new DataTransfer(); t.items.add(new File([out.target.buffer], 'a.mp4', { type: 'video/mp4' })); window.pic = t.files; return out.target.buffer.byteLength; };
    window.read = async i => { const s = await import('./js/store.js'), B = await import('./vendor/mediabunny.js'), l = await s.mediaOf('shared', 'g1'), m = l[i], f = await s.loadFile(m), n = new B.Input({ source: new B.BlobSource(f), formats: B.ALL_FORMATS }), v = await n.getPrimaryVideoTrack(), a = await n.getPrimaryAudioTrack();
      return { size: f.size, w: await v.getDisplayWidth(), h: await v.getDisplayHeight(), codec: await v.getCodec(), audio: await a?.getCodec(), rate: Math.round((await v.computePacketStats()).averagePacketRate), secs: Math.round(await n.computeDuration()), said: m.secs, thumb: m.thumb?.length, title: (await n.getMetadataTags()).title }; };
  });
  const add = async n => { await p.tap('#amg1'); await p.waitForFunction(n => document.querySelectorAll('#v-goal .strip img').length === n, n); };
  await t.test('a large one becomes 1280 wide, 30 frames a second, with its sound', async () => {
    const before = await p.evaluate(() => film(1920, 1080, 5, 60, 12)); await add(1); const m = await p.evaluate(() => read(0)); t.diagnostic(`${before} bytes became ${JSON.stringify(m)}`);
    assert.deepEqual([m.w, m.h, m.codec, m.audio, m.rate, m.secs, m.title], [1280, 720, 'avc', 'aac', 30, 5, undefined]); assert.ok(m.size < before / 2 && m.thumb < 40001);
  });
  await t.test('a small one is never enlarged', async () => { await p.evaluate(() => film(480, 640, 3, 24, 1)); await add(2); const m = await p.evaluate(() => read(1)); assert.deepEqual([m.w, m.h, m.rate, m.audio], [480, 640, 24, 'aac']); });
  await t.test('one over 60 seconds is cut after asking', async () => { await p.evaluate(() => film(320, 240, 66, 10, .3)); await p.tap('#amg1'); await p.tap('text=Keep the first 60 seconds'); await p.waitForFunction(() => document.querySelectorAll('#v-goal .strip img').length === 3); const m = await p.evaluate(() => read(2)); assert.deepEqual([m.secs, m.said], [60, 60]); });
  await t.test('it plays', async () => { await p.locator('#v-goal .strip button').first().tap(); await p.waitForSelector('#vw-p video'); assert.ok(await p.locator('video').evaluate(async v => { v.muted = true; await v.play(); await new Promise(r => setTimeout(r, 600)); return v.currentTime > .2 && v.videoWidth === 1280; })); await p.tap('[data-do=unview]'); });
  await t.test('a broken file says so', async () => { await p.evaluate(() => { const d = new DataTransfer(); d.items.add(new File(['nothing'], 'a.mp4', { type: 'video/mp4' })); window.pic = d.files; }); await p.tap('#amg1'); await p.waitForSelector('text=This phone can’t shrink that video'); });
  assert.deepEqual(errors, []);
});
