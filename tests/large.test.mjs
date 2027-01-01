// A plan with 8 parts of life, 30 goals and 300 tasks, and the largest text. Run it on its own, because it measures time.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium, webkit, devices } from 'playwright';

const APP = process.env.APP || 'http://localhost:8123', sample = 'tests/sample-backup.json';
const kinds = [[webkit, 'iPhone 15'], [chromium, 'Pixel 7']], up = await Promise.all(kinds.map(([t]) => t.launch()));
after(() => Promise.all(up.map(b => b.close())));

for (const [i, [, device]] of kinds.entries()) test(device, { concurrency: 4 }, async t => {
  const open = async (q = '?demo&today=2027-06-05', more = {}) => {
    const c = await up[i].newContext({ ...devices[device], ...more }), p = await c.newPage(); p.errors = []; p.setDefaultTimeout(8000);
    p.on('pageerror', e => p.errors.push(e.stack)); p.on('console', m => m.type() === 'error' && p.errors.push(m.text()));
    await p.goto(`${APP}/${q}`); await p.waitForFunction(() => document.body.dataset.phase === 'ready');
    p.look = f => p.evaluate(`(async () => { const {S, trail} = await import('./js/store.js'); const R = await import('./js/rules.js'); return (${f})(S, R, trail); })()`);
    p.shape = () => p.look(`S => JSON.stringify([...S.items.values()].filter(d => !d.gone).map(({at, by, did, made, ...d}) => d).sort((a, b) => a.id < b.id ? -1 : 1))`);
    p.end = async () => { assert.deepEqual(p.errors, []); await c.close(); }; return p;
  };
  await t.test('a large plan stays quick, names never cover each other, and large text fits', async () => {
      const p = await open(); await p.evaluate(async () => {
        const {commit} = await import('./js/store.js'), ops = [], set = d => ({made: ops.length, gone: 0, pics: 0, plan: 'big', ...d}); ops.push({id: 'big', col: 'plans', space: 'shared', set: {title: 'Everything', order: 5, archived: false, made: 1, gone: 0}});
        const A = ['Study', 'Work', 'Money', 'Health', 'Home', 'Travel', 'Family', 'Fun'], pad = n => String(n).padStart(2, '0'), ym = m => `${2027 + Math.floor(m / 12)}-${pad(m % 12 + 1)}`;
        A.forEach((t, i) => ops.push({id: 'ba' + i, space: 'shared', set: set({kind: 'area', title: t, hue: i})}));
        for (let g = 0; g < 30; g++) { ops.push({id: 'bg' + g, space: 'shared', set: set({kind: 'goal', title: `Goal ${g} with a longer name`, area: A[g % 8], why: '', start: ym(g), end: ym(g + 9)})});
          for (let s = 0; s < 3; s++) { ops.push({id: `bs${g}x${s}`, space: 'shared', set: set({kind: 'sub', goal: 'bg' + g, title: `Part ${s} of goal ${g}`, start: ym(g + s * 3), end: ym(g + s * 3 + 3), weight: 1, note: ''})});
            for (let k = 0; k < (s ? 3 : 4); k++) ops.push({id: `bt${g}x${s}x${k}`, space: 'shared', set: set({kind: 'task', sub: `bs${g}x${s}`, title: `Task ${k} in part ${s}`, type: 'once', done: k === 0, due: ym(g + s * 3 + k) + '-15', doneOn: '', who: '', note: '', repeat: '', from: '', times: 0})}); } }
        const {formDo} = await import('./js/forms.js'); commit(ops, 'x'); formDo.openplan({id: 'big'}); });
      await p.tap('#n-map'); await p.waitForTimeout(500);
      const cover = () => p.evaluate(() => { const l = [...document.querySelectorAll('.n')].map(e => { const r = (e.classList.contains('root') ? e : e).getBoundingClientRect(); return [r.left + 1, r.top + 1, r.right - 1, r.bottom - 1, e.innerText]; }), bad = []; l.forEach((a, i) => l.slice(i + 1).forEach(b => { if (a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3]) bad.push(a[4] + ' / ' + b[4]); })); return [l.length, bad]; });
      assert.deepEqual(await cover(), [39, []]); await p.tap('#b-all'); await p.waitForTimeout(500); assert.deepEqual(await cover(), [429, []]);
      const ms = await p.evaluate(async () => { const {S} = await import('./js/store.js'), t = performance.now(); for (let i = 0; i < 5; i++) S.refresh(); return (performance.now() - t) / 5; }); t.diagnostic(`redrawing with everything unfolded: ${Math.round(ms)} ms`); assert.ok(ms < 150, ms + ' ms');
      const pan = await p.evaluate(async () => { const m = document.getElementById('mp'), ev = (k, x) => m.dispatchEvent(new PointerEvent(k, {pointerId: 1, pointerType: 'touch', clientX: x, clientY: 300, bubbles: true})); m.setPointerCapture = () => {}; ev('pointerdown', 50); const t = performance.now(); for (let i = 0; i < 60; i++) { ev('pointermove', 60 + i * 2); await new Promise(requestAnimationFrame); } ev('pointerup', 180); return (performance.now() - t) / 60; }); t.diagnostic(`a frame while dragging the map: ${Math.round(pan)} ms`); assert.ok(pan < 40, pan + ' ms');
      await p.tap('#n-plan'); await p.waitForTimeout(200); await p.screenshot({ path: `shots/big-${device.split(' ')[0]}.png` });
      await p.evaluate(() => { document.documentElement.style.fontSize = '200%'; dispatchEvent(new Event('pageshow')); });
      for (const h of ['plan', 'tasks', 'chat', 'goal-g1', 'more', 'plans']) { await p.evaluate(h => { document.documentElement.style.fontSize = '200%'; location.hash = h; }, h); await p.waitForTimeout(150); await p.screenshot({ path: `shots/large-${device.split(' ')[0]}-${h}.png` });
        const wide = await p.evaluate(() => [...document.querySelectorAll('main>section, nav')].filter(e => getComputedStyle(e).visibility === 'visible' && e.scrollWidth > e.clientWidth + 1 && e.id !== 'v-map').map(e => e.id || 'nav')); assert.deepEqual(wide, [], h);
        const over = await p.evaluate(() => { const bad = []; for (const l of [[...document.querySelectorAll('nav>*')], ...[...document.querySelectorAll('.lab .s')].slice(0, 5).map(e => [e.previousElementSibling, ...e.children])]) { const q = l.map(e => { const r = document.createRange(); r.selectNodeContents(e); return r.getBoundingClientRect(); }); q.forEach((a, i) => { const b = q[i + 1]; if (b && a.right > b.left + 1 && a.width && b.width) bad.push(l[i].textContent + ' / ' + l[i + 1].textContent); }); } return bad; }); assert.deepEqual(over, [], h); }
      await p.end();
  });
});
