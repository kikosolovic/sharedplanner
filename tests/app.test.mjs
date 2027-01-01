// The whole app in the demo, as an iPhone 15 (WebKit) and a Pixel 7 (Chromium). Needs npm run serve in another window.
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
    p.go = h => p.evaluate(h => new Promise(r => { if (location.hash === '#' + h) return r(); addEventListener('hashchange', () => setTimeout(r), { once: true }); location.hash = h; }), h);   // until the screen is drawn
    p.end = async () => { assert.deepEqual(p.errors, []); await c.close(); }; return p;
  };
  const sub = (name, f) => t.test(name, f), close = p => p.tap('#sheet [data-do=close]'), text = (p, s) => p.locator(s).innerText();

  await Promise.all([
    sub('ticking, logging, adding, changing and deleting can all be taken back', async () => {
      const p = await open(), was = await p.shape();
      await p.tap('#n-tasks'); await p.locator('#t-list [data-tick=t2]').evaluate(e => e.click()); assert.equal(await p.look(`S => S.items.get('t2').doneOn`), '2027-06-05');
      await p.tap('#tct8'); await p.fill('#add', '1,250.5'); await p.tap('#sh-ok'); assert.equal(await p.look(`S => S.items.get('t8').value`), 1750.5);
      await p.tap('#tct8'); await p.tap('text=All that’s left'); assert.deepEqual(await p.look(`S => [S.items.get('t8').value, S.items.get('t8').doneOn]`), [3000, '2027-06-05']);
      await p.tap('#n-add'); await p.fill('#title', 'Čaj & <b>ž</b> ø'); await p.fill('#due', '2027-06-07'); await p.tap('#sh-ok'); assert.match(await text(p, '#t-list'), /Čaj & <b>ž<\/b> ø/);
      await p.tap('#n-add'); await p.tap('text="Goal"'); await p.tap('#sh-ok'); assert.match(await text(p, '#e-title'), /Give it a name/); await p.fill('#title', 'Fish'); await p.fill('#area', 'Norway'); await p.selectOption('#end-y', '2026'); await p.tap('#sh-ok'); assert.match(await text(p, '#e-end-m'), /before the start/); await p.selectOption('#end-y', '2028'); await p.tap('#sh-ok');
      await p.waitForSelector('#v-goal >> text=Fish'); assert.match(await text(p, '#v-goal'), /Add tasks to start tracking/);
      await p.go('goal-g1'); await p.tap('#g-edit'); await p.selectOption('#start-m', '03'); assert.equal(await p.inputValue('#end-m'), '09'); await p.tap('#sh-ok');
      assert.deepEqual(await p.look(`S => [S.items.get('s1').start, S.items.get('t3').due, S.items.get('t1').due]`), ['2027-03', '2027-08-10', '2027-02-28']);
      await p.tap('#g-edit'); await p.tap('text=Delete this goal'); assert.equal(await p.look('S => S.T.goals.length'), 2);
      assert.equal(await p.look('(S, R, t) => t.length'), 7); await p.go('more'); while (await p.locator('#u-do').count()) await p.tap('#u-do');
      assert.equal(await p.shape(), was); await p.end();
    }),
    sub('two restored plans live apart, and copy, move, archive and trash work', async () => {
      const p = await open(), restore = async name => { await p.go('plans'); await p.tap('#rs'); await p.setInputFiles('#file', sample); await p.fill('#title', name); await p.tap('#sh-ok'); await p.waitForFunction(n => document.querySelector('#p-name').innerText.includes(n), name); };
      await restore('One'); await restore('Two');
      await p.tap('.goal'); await p.locator('#v-goal [data-tick]').nth(1).evaluate(e => e.click());
      assert.deepEqual(await p.look('(S, R) => [...S.trees.values()].map(T => R.P(T.p))'), ['46%', '46%', '57%']);
      await p.go('plans'); assert.match(await text(p, '#v-page'), /Two[\s\S]*57%[\s\S]*Shared/);
      await p.locator('#v-page >> text=Edit').nth(2).tap(); await p.tap('text=Copy this plan'); await p.tap('#sheet >> text=Only me'); await p.tap('#sh-ok');
      assert.deepEqual(await p.look('(S, R) => { const T = S.T; return [R.P(T.p), S.plans.get(S.plan).space === S.uid, R.im(T.goals[0].a), Object.keys(T.task).length]; }'), ['0%', true, '2027-06', 8]);
      // a goal goes to another plan of the same space, with everything in it, and comes back
      await p.go('goal-g2'); await p.tap('#g-edit'); await p.selectOption('#plan', { label: 'One' }); await p.tap('#sh-ok'); assert.deepEqual(await p.look(`S => ['g2', 's3', 't7', 't8'].map(i => S.plans.get(S.items.get(i).plan).title)`), ['One', 'One', 'One', 'One']);
      await p.go('more'); await p.tap('#u-do'); assert.equal(await p.look(`S => S.items.get('t8').plan`), 'demo');
      // delete a plan and a goal, and put them back
      await p.go('plans'); await p.locator('#v-page >> text=Edit').nth(1).tap(); await p.tap('text=Delete this plan'); assert.equal(await p.look('S => S.trees.size'), 3);
      await p.go('goal-g1'); await p.locator('#v-goal [data-kind=sub][data-id=s1]').tap(); await p.tap('text=Delete this sub-goal'); await p.tap('#g-edit'); await p.tap('text=Delete this goal');
      await p.go('trash'); assert.equal(await p.locator('#v-page [data-do=putback]').count(), 3); await p.tap('#rs1'); assert.deepEqual(await p.look(`S => ['g1', 's1', 't1', 't5'].map(i => S.items.get(i).gone > 0)`), [false, false, false, true]);
      while (await p.locator('#v-page [data-do=putback]').count()) await p.locator('#v-page [data-do=putback]').first().tap(); assert.equal(await p.look('S => S.trees.size'), 4); assert.equal(await p.look('S => Object.keys(S.all.task).length'), 32);
      await p.go('plans'); await p.locator('#v-page >> text=Edit').nth(0).tap(); await p.tap('text=Move down'); assert.equal(await p.look(`S => [...S.plans.values()].sort((a, b) => a.order - b.order)[0].title`), 'One');
      await p.locator('#v-page >> text=Edit').nth(0).tap(); await p.tap('text=Archive this plan'); assert.match(await text(p, '#v-page'), /Archived/); await p.end();
    }),
    sub('photos and links, and sharing a plan with them', async () => {
      const p = await open(); await p.go('goal-g1');
      await p.evaluate(async () => { const c = document.createElement('canvas'); c.width = 3000; c.height = 2000; const x = c.getContext('2d'); for (let i = 0; i < 3000; i++) { x.fillStyle = `hsl(${Math.random() * 360} 80% 50%)`; x.fillRect(Math.random() * 3000, Math.random() * 2000, 60, 60); } const b = await new Promise(r => c.toBlob(r, 'image/png')), d = new DataTransfer(); d.items.add(new File([b], 'a.png', {type: 'image/png'})); window.pic = d.files; });
      await p.evaluate(() => { HTMLInputElement.prototype.click = function () { if (this.id === 'pick') { this.files = window.pic; this.dispatchEvent(new Event('change', {bubbles: true})); } }; });
      await p.tap('#amg1'); await p.waitForSelector('#v-goal .strip img');
      await p.tap('#alg1'); await p.fill('#f-url', 'javascript:alert(1)'); await p.tap('#sh-ok'); assert.match(await text(p, '#e-f-url'), /Enter a web address/); await p.fill('#f-url', 'youtu.be/abc'); await p.fill('#f-cap', 'The boat'); await p.tap('#sh-ok'); await p.waitForSelector('#v-goal .strip >> text=The boat');
      assert.equal(await p.look(`S => S.items.get('g1').pics`), 2);
      await p.locator('#v-goal .strip button').first().tap(); await p.waitForSelector('#vw-p img[src^=blob]'); const size = await p.locator('#vw-p img').evaluate(async e => { await e.decode(); return [e.naturalWidth, e.naturalHeight]; }); assert.deepEqual(size, [1600, 1067]);
      await p.fill('#vw-c', 'Rain'); await p.tap('[data-do=unview]'); await p.go('photos'); await p.waitForSelector('#v-page .strip button >> nth=1');
      const next = await p.evaluate(async () => { const s = await import('./js/store.js'); return s.movePlan('demo', false); });
      assert.deepEqual(await p.look(`(S, R) => [S.plans.size, S.plans.get('${next}').space === S.uid, R.P(S.T.p), S.items.size]`), [1, true, '46%', 14]);
      const g = await p.look('S => S.T.goals[0].id'); await p.go('goal-' + g); await p.waitForSelector('#v-goal .strip img'); await p.locator('#v-goal .strip button').first().tap(); await p.waitForSelector('#vw-p img[src^=blob]'); assert.equal(await p.inputValue('#vw-c'), 'Rain');
      await p.tap('[data-do=dropphoto]'); await p.waitForFunction(() => document.querySelectorAll('#v-goal .strip button').length === 1); await p.go('trash'); await p.tap('[data-do=putphoto]'); assert.equal(await p.look('S => S.T.goals[0].pics'), 2); await p.end();
    }),
    sub('for two people: who, mine, notes, repeating and search', async () => {
      const p = await open('?demo&today=2027-01-31'); await p.tap('#n-add'); await p.fill('#title', 'Pay the rent'); await p.selectOption('#repeat', 'month'); await p.tap('#sh-ok'); assert.match(await text(p, '#e-due'), /needs a due date/);
      await p.fill('#due', '2027-01-31'); await p.tap('#sheet >> text=Aitanka'); await p.fill('#note', 'See https://bank.example/a?b=1&c=2, or Žofia'); await p.tap('#sh-ok'); await p.tap('#n-tasks');
      const tick = () => p.locator('#t-list .task', { hasText: 'Pay the rent' }).locator('input').evaluate(e => e.click()), due = () => p.look(`S => [...S.items.values()].find(d => d.title === 'Pay the rent')`).then(d => [d.due, d.times, d.doneOn]);
      await tick(); assert.deepEqual(await due(), ['2027-02-28', 1, '2027-01-31']); await tick(); assert.deepEqual(await due(), ['2027-03-31', 2, '2027-01-31']);
      assert.match(await text(p, '#t-list'), /every month, Thesis software, Aitanka/); assert.match(await text(p, '#t-top'), /3 of 8 done/);
      await p.tap('#v-onlymine'); assert.doesNotMatch(await text(p, '#t-list'), /Pay the rent/); await p.tap('#v-every'); await p.tap('#v-anyone'); assert.match(await text(p, '#t-list'), /My life/);
      await p.fill('#find', 'zofia'); assert.match(await text(p, '#t-list'), /Pay the rent/); await p.tap('#t-list a'); await p.waitForSelector('#v-goal .note a'); assert.equal(await p.locator('#v-goal .note a').getAttribute('href'), 'https://bank.example/a?b=1&c=2'); await p.end();
    }),
    sub('the timeline follows the plan, and the map unfolds, adds and folds', async () => {
      const p = await open('?demo=empty&today=2027-06-05'); assert.match(await text(p, '#head'), /Your plan starts here/); await p.tap('#rows .btn'); await p.fill('#title', 'Short'); await p.tap('#sh-ok');
      await p.tap('#rows .btn'); await p.fill('#title', 'Paint the house'); await p.selectOption('#end-m', '07'); await p.selectOption('#end-y', '2027'); await p.tap('#sh-ok'); await p.tap('#n-plan');
      assert.deepEqual(await p.evaluate(() => [0, 1, 2, 3].map(i => !document.getElementById('z' + i).hidden)), [true, false, true, true]);
      const w = await p.evaluate(() => { const b = document.querySelector('.sub').getBoundingClientRect(), t = document.getElementById('tl'); return [b.left, b.width / (t.clientWidth - 40), t.scrollWidth - t.clientWidth]; }); assert.ok(w[0] >= 19 && w[1] > .63 && w[2] <= 1, w.join());
      await p.tap('#n-map'); await p.tap('.goal2 .nb'); await p.tap('#dock .btn'); for (const s of ['Walls', 'Doors']) { await p.fill('#q', s); await p.press('#q', 'Enter'); } await p.tap('#madd .ico'); await p.waitForTimeout(400);
      await p.tap('.sub2 .nb >> text=Walls'); await p.tap('#dock .btn'); await p.fill('#q', 'Buy paint'); await p.tap('#madd .btn'); await p.tap('#madd .ico'); await p.waitForTimeout(400); await p.tap('.task2 .nb'); await p.tap('text=Mark as done'); assert.equal(await p.look('(S, R) => R.P(S.T.p)'), '50%');
      await p.tap('#b-all'); assert.equal(await p.locator('.task2').count(), 0); await p.end();
    }),
    sub('the chat asks OpenRouter with the key and settings of this phone', async () => {
      const p = await open(), sent = [], sse = (...l) => ({ status: 200, contentType: 'text/event-stream', headers: { 'access-control-allow-origin': '*' }, body: ': OPENROUTER PROCESSING\n\n' + l.map(d => `data: ${typeof d === 'string' ? d : JSON.stringify(d)}\n\n`).join('') });
      const word = (content, finish_reason = null) => ({ choices: [{ delta: { content }, finish_reason }] }), replies = [
        sse(word('## Hello\n**Bold** <img src=x onerror=alert(1)> '), word('č `a<b`\n- one https://example.com/a\n```js\nlet x = "<b>";\n```\nDone', 'stop'), { choices: [], usage: { cost: 0.0012 } }, '[DONE]'),
        { status: 402, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{"error":{"code":402,"message":"Insufficient credits"}}' }, sse(word('Half'), { error: { code: 502, message: 'Provider gone' }, choices: [] }), sse(word('Whole', 'length'), '[DONE]')];
      await p.route('https://openrouter.ai/**', r => { const q = r.request(), cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }; if (q.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors });
        if (q.url().endsWith('/key')) return r.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: '{"data":{"limit_remaining":4.5}}' }); sent.push({ auth: q.headers().authorization, ...q.postDataJSON() }); return r.fulfill(replies.shift()); });
      await p.tap('#n-chat'); await p.waitForSelector('#c-key'); assert.match(await text(p, '#c-list'), /openrouter\.ai\/settings\/keys/); assert.equal(await p.locator('#c-form').isVisible(), false);
      await p.tap('#c-key'); await p.fill('#c-k', 'sk-or-test'); await p.tap('text=Check this key'); await p.waitForSelector('text=$4.50 left on it'); await p.fill('#c-m', 'nonsense'); await p.tap('#sh-ok'); assert.match(await text(p, '#e-c-m'), /maker\/model/); await p.tap('#sheet >> text=Venice Uncensored'); await p.tap('text=Exact'); await p.tap('#sh-ok');
      await p.fill('#c-text', 'Hi <i>there</i>'); await p.tap('#c-go'); await p.waitForSelector('#cc1'); const a = sent[0];
      assert.deepEqual([a.auth, a.model, a.temperature, a.max_tokens, a.stream, a.provider], ['Bearer sk-or-test', 'cognitivecomputations/dolphin-mistral-24b-venice-edition', .2, 1500, true, { data_collection: 'deny', zdr: true }]); assert.equal(a.messages.length, 2); assert.doesNotMatch(a.messages[0].content, /Finish the bachelor/);
      assert.match(await text(p, '#c-list'), /Hi <i>there<\/i>[\s\S]*Hello[\s\S]*Bold <img src=x[\s\S]*č a<b[\s\S]*• one[\s\S]*let x = "<b>";[\s\S]*Done/); assert.equal(await p.locator('#c-list img').count(), 0); assert.equal(await p.locator('#c-list li b').count(), 2); assert.match(await text(p, '#c-top'), /\$0\.0012 so far/);
      // the plan goes along only when that is switched on; an error and a broken answer can be tried again
      await p.tap('#c-set'); await p.tap('text=Let it read the open plan'); await p.tap('text=Only hosts that keep nothing'); await p.tap('#sh-ok'); await p.fill('#c-text', 'Next?'); await p.tap('#c-go'); await p.waitForSelector('text=enough credit'); p.errors.length = 0;   // the browser itself reports the 402
      assert.match(sent[1].messages[0].content, /GOAL Finish the bachelor[\s\S]*\[ \] Hold position in wind: Overdue/); assert.equal(sent[1].provider, undefined); assert.equal(sent[1].messages.length, 4);
      await p.tap('#c-again'); await p.waitForSelector('text=Provider gone'); assert.match(await text(p, '#c-list'), /Half/); await p.tap('#c-again'); await p.waitForSelector('text=longer than allowed'); assert.doesNotMatch(await text(p, '#c-list'), /Half/); assert.equal(sent[3].messages.at(-1).content, 'Next?');
      // kept on this phone, and never in a backup
      await p.reload(); await p.waitForSelector('#cc3'); assert.doesNotMatch(await p.look('(S, R) => R.writeBackup([...S.plans.values()], S.items.values(), S.today)'), /sk-or|Whole/);
      await p.tap('#c-new'); await p.tap('text=Start a new chat'); await p.waitForSelector('text=Ask anything'); await p.tap('#c-set'); await p.tap('text=Remove it'); await p.tap('#sh-ok'); await p.waitForSelector('#c-key'); await p.end();
    }),
    sub('a backup of everything comes back', async () => {
      const p = await open(), text0 = await p.look('(S, R) => R.writeBackup([...S.plans.values()], S.items.values(), S.today)');
      await p.tap('#n-more'); await p.tap('#m-rest'); await p.fill('#paste', 'nonsense'); await p.tap('text=Check this backup'); assert.match(await text(p, '#found'), /isn’t a backup/); await p.fill('#paste', text0); await p.tap('text=Check this backup'); await p.tap('#sh-ok');
      assert.deepEqual(await p.look('(S, R) => [...S.trees.values()].map(T => R.P(T.p))'), ['46%', '46%']); await p.end();
    })
  ]);
});
