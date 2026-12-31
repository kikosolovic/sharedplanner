// Two people on two phones, against the Auth and Firestore emulators with made-up passwords. Needs npm run serve and npm run emulators.
import test from 'node:test';
import assert from 'node:assert/strict';
import { chromium, webkit, devices } from 'playwright';
import { people } from '../config.js';

const APP = process.env.APP || 'http://localhost:8123', [ONE, TWO] = Object.keys(people), owner = { headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' } };
const eventually = async (f, want, ms = 15000) => { let v; for (const end = Date.now() + ms; Date.now() < end; await new Promise(r => setTimeout(r, 150))) { v = await f(); try { assert.deepEqual(v, want); return; } catch {} } assert.deepEqual(v, want); };

test('two phones', async t => {
  await fetch('http://127.0.0.1:8080/emulator/v1/projects/demo-planner/databases/(default)/documents', { method: 'DELETE' }); await fetch('http://127.0.0.1:9099/emulator/v1/projects/demo-planner/accounts', { method: 'DELETE', ...owner });
  for (const [localId, n] of [[ONE, 'one'], [TWO, 'two'], ['stranger', 'three']]) { const r = await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/projects/demo-planner/accounts', { method: 'POST', ...owner, body: JSON.stringify({ localId, email: n + '@example.com', password: 'made-up-pass' }) }); assert.ok(r.ok, await r.text()); }
  const up = await Promise.all([webkit.launch(), chromium.launch()]), errors = [];
  t.after(() => Promise.all(up.map(b => b.close())));
  const open = async (b, device, q = '?emulator') => { const c = await b.newContext(devices[device]), p = await c.newPage(); p.setDefaultTimeout(10000); p.on('pageerror', e => errors.push(e.stack)); p.c = c;
    p.look = (f, a) => p.evaluate(`(async () => { const {S} = await import('./js/store.js'); const R = await import('./js/rules.js'); return (${f})(S, R, ${JSON.stringify(a)}); })()`); p.go = h => p.evaluate(h => { location.hash = h; }, h); await p.goto(`${APP}/${q}`); return p; };
  const sign = async (p, n, pw = 'made-up-pass') => { await p.fill('#em', n + '@example.com'); await p.fill('#pw', pw); await p.tap('#gate-ok'); };
  const [a, b, x] = await Promise.all([open(up[0], 'iPhone 15'), open(up[1], 'Pixel 7', '?emulator&sw'), open(up[1], 'Pixel 7')]), ready = p => p.waitForFunction(() => document.body.dataset.phase === 'ready');

  await t.test('only the two people get in', async () => {
    await sign(a, 'one', 'wrong-one'); await a.waitForSelector('text=The email or password isn’t right'); await sign(x, 'three'); await x.waitForSelector('text=isn’t one of the two'); await x.c.close();
    await Promise.all([sign(a, 'one'), sign(b, 'two')]); await Promise.all([ready(a), ready(b)]);
  });
  await t.test('a restored plan arrives on the other phone, with a mark beside More', async () => {
    await a.tap('#rows [data-do=restore]'); await a.setInputFiles('#file', 'tests/sample-backup.json'); await a.fill('#title', 'Ours'); await a.tap('#sh-ok');
    await eventually(() => b.look('(S, R) => [S.T.goals.length, R.P(S.T.p)]'), [2, '46%']); await eventually(() => b.locator('#n-new').innerText(), '1');
    await b.go('changes'); await b.waitForSelector('text=/New. Kiko added|Kiko added “Finish the bachelor” and 13 others/'); await b.go('plan'); await eventually(() => b.locator('#n-new').isHidden(), true);
  });
  await t.test('a plan for only me stays with me', async () => {
    await a.go('plans'); await a.tap('#np'); await a.fill('#title', 'Surprise party'); await a.tap('#sheet >> text=Only me'); await a.tap('#sh-ok'); await a.waitForSelector('#p-name >> text=Surprise party');
    await a.waitForTimeout(700); assert.deepEqual(await b.look('S => [...S.plans.values()].map(p => p.title)'), ['Ours']); await a.go('plans'); await a.tap('#v-page >> text=Ours');
  });
  await t.test('two edits of one task at the same time both stay', async () => {
    const id = await a.look(`S => [...S.items.values()].find(d => d.title === 'Thesis defence').id`), send = (p, up) => p.evaluate(async ([id, up]) => { const s = await import('./js/store.js'); await s.commit([{ id, up }], 'x'); }, [id, up]);
    await Promise.all([send(a, { note: 'Bring the slides' }), send(b, { due: '2027-06-25' })]); for (const p of [a, b]) await eventually(() => p.look('(S, R, i) => [S.items.get(i).note, S.items.get(i).due]', id), ['Bring the slides', '2027-06-25']);
  });
  const boat = `S => [...S.items.values()].find(d => d.title === 'April to June')`;
  await t.test('100 and 200, logged on two phones without a connection, both count', async () => {
    await Promise.all([a, b].map(p => p.c.setOffline(true)));
    for (const [p, n] of [[a, '100'], [b, '200']]) { await p.go('tasks'); const { id } = await p.look(boat); await p.locator('#tc' + id).evaluate(e => e.click()); await p.fill('#add', n); await p.tap('#sh-ok'); await p.go('plan'); await p.waitForSelector('.hd .off:not([hidden])'); }
    assert.deepEqual([(await a.look(boat)).value, (await b.look(boat)).value], [600, 700]); await Promise.all([a, b].map(p => p.c.setOffline(false)));
    for (const p of [a, b]) { await eventually(() => p.look(boat).then(d => d.value), 800, 40000); await eventually(() => p.locator('.hd .off').isHidden(), true); }
  });
  await t.test('a photo added without a connection arrives later', async () => {
    const goal = await b.look('S => S.T.goals[0].id'); await b.go('goal-' + goal); await b.c.setOffline(true);
    await b.evaluate(async id => { const s = await import('./js/store.js'), c = document.createElement('canvas'); c.width = 900; c.height = 600; const x = c.getContext('2d'), n = x.createImageData(900, 600); for (let i = 0; i < n.data.length; i++) n.data[i] = i % 4 === 3 ? 255 : Math.random() * 255; x.putImageData(n, 0, 0); const j = q => new Promise(r => c.toBlob(async b => r(new Uint8Array(await b.arrayBuffer())), 'image/jpeg', q)); const data = await j(1), full = new Uint8Array(data.length * 3); full.set(data); window.len = full.length; s.quiet(s.addMedia(id, { type: 'photo', thumb: data.slice(0, 30000) }, full)); }, goal);
    await b.waitForSelector('#v-goal .strip button'); assert.equal(await a.look('(S, R, i) => S.items.get(i).pics', goal), 0); await b.c.setOffline(false);
    await eventually(() => a.look('(S, R, i) => S.items.get(i).pics', goal), 1, 40000); await a.go('goal-' + goal); await a.waitForSelector('#v-goal .strip button');
    const got = await a.evaluate(async i => { const s = await import('./js/store.js'), g = s.S.items.get(i), [m] = await s.mediaOf(g.space, i); return [(await s.loadFile(m)).size, m.n]; }, goal), len = await b.evaluate(() => window.len); assert.deepEqual(got, [len, Math.ceil(len / 900000)]); assert.ok(got[1] > 1);
    await a.go('photos'); await a.waitForSelector('#v-page .strip button'); await a.go('more'); await a.waitForSelector('text=/Photos and videos take [\\d.]+ MB of/');
  });
  await t.test('the app opens and shows the plan in flight mode', async () => {
    await b.go('plan'); await b.waitForFunction(() => navigator.serviceWorker.controller); await b.c.setOffline(true); await b.reload(); await ready(b); await eventually(() => b.look('S => S.T.goals.length'), 2); await b.c.setOffline(false);
  });
  await t.test('made only mine, a plan leaves the other phone with its photos, and comes back when shared', async () => {
    const id = await a.look('S => S.plan'), move = (id, s) => a.evaluate(async ([id, s]) => (await import('./js/store.js')).movePlan(id, s), [id, s]), next = await move(id, false);
    await eventually(() => b.look('S => [S.plans.size, S.items.size]'), [0, 0]); assert.equal(await a.look('(S, R) => R.P(S.trees.get(S.plan).p)'), await a.look('(S, R) => R.P(S.T.p)'));
    const left = async s => { const r = await fetch(`http://127.0.0.1:8080/v1/projects/demo-planner/databases/(default)/documents/spaces/${s}/chunks?mask.fieldPaths=x`, owner); return ((await r.json()).documents || []).length; };
    assert.equal(await left('shared'), 0); assert.ok(await left(ONE) > 1); await move(next, true); await eventually(() => b.look('S => S.T.goals.length'), 2); assert.equal(await left(ONE), 0);
    const g = await b.look('S => S.T.goals[0].id'); await b.go('goal-' + g); await b.waitForSelector('#v-goal .strip button');
  });
  await t.test('signing out', async () => { await a.go('more'); await a.tap('#m-out'); await a.waitForSelector('#signin'); });
  assert.deepEqual(errors, []);
});
