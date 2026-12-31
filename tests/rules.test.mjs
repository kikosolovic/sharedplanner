import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, access } from 'node:fs/promises';
import * as R from '../js/rules.js';

const text = await readFile(new URL('./sample-backup.json', import.meta.url), 'utf8');
const D1 = '2026-12-30', D2 = '2027-06-05';
const load = today => { const [p] = R.readBackup(text, today); return {p, T: R.build(p.items, today)}; };

for (const [today, a, b, late] of [
  [D1, ['33%', 'Ahead: nothing is due yet'], ['58%', 'Ahead: nothing is due yet'], []],
  [D2, ['33%', 'Behind: 56% was due by today'], ['58%', 'Ahead: 50% was due by today'], ['Hold position in wind']]]) {
  test('the sample on ' + today, () => {
    const {T} = load(today), [g1, g2] = [T.goal.g1, T.goal.g2];
    assert.deepEqual([R.P(g1.p), R.says(g1, today)], a); assert.equal(R.count(g1.tasks), '2 of 6 tasks done');
    assert.deepEqual([R.P(g2.p), R.says(g2, today)], b); assert.equal(R.count(g2.tasks), '€3,500 of €6,000');
    assert.equal(R.P(T.p), '46%');
    assert.deepEqual(Object.values(T.task).filter(t => R.isLate(t, today)).map(t => t.title), late);
  });
}
test('a monthly task on the 31st comes back to the 31st', () => {
  let t = R.clean({kind: 'task', sub: 's', title: 'Rent', type: 'once', due: '2027-01-31', repeat: 'month'}, '2027-01-31');
  assert.equal(t.from, '2027-01-31');
  const go = today => { const c = R.ticked(t, true, today); t = {...t, ...c.up, times: t.times + c.inc.times}; };
  go('2027-01-31'); assert.equal(t.due, '2027-02-28'); go('2027-02-28'); assert.equal(t.due, '2027-03-31'); assert.equal(t.times, 2); assert.equal(t.doneOn, '2027-02-28');
  go('2027-03-10'); assert.equal(t.due, '2027-04-30');                                   // ticked early
  assert.equal(R.nextDue('2027-01-01', 'week', '2027-01-20'), '2027-01-22');
  assert.equal(R.nextDue('2027-01-01', 'week', '2027-01-15'), '2027-01-22');
  assert.equal(R.nextDue('2027-01-01', 'day', '2027-03-28'), '2027-03-29');
  assert.equal(R.nextDue('2028-02-29', 'year', '2028-02-29'), '2029-02-28');
  assert.equal(R.nextDue('2028-02-29', 'year', '2031-05-01'), '2032-02-29');
});
test('repeating tasks never count', () => {
  const {p} = load(D2), t = R.clean({kind: 'task', sub: 's1', title: 'Water the plants', due: '2027-01-01', repeat: 'week', type: 'once', made: 20}, D2);
  const T = R.build([...p.items, {...t, id: 't9'}], D2);
  assert.equal(R.P(T.goal.g1.p), '33%'); assert.equal(R.says(T.goal.g1, D2), 'Behind: 56% was due by today'); assert.equal(R.count(T.goal.g1.tasks), '2 of 6 tasks done');
});
test('restoring gives new IDs and keeps the tree', () => {
  const {p, T} = load(D1), one = R.remap(p.items, 'p1'), two = R.remap(p.items, 'p2');
  assert.equal(new Set([...one, ...two, ...p.items].map(x => x.id)).size, 3 * 14);
  const B = R.build(one.map(x => ({...x.set, id: x.id})), D1);
  assert.equal(B.p, T.p); assert.equal(Object.keys(B.task).length, 8); assert.ok(one.every(x => x.set.plan === 'p1'));
});
test('a backup of several plans comes back the same', () => {
  const {p} = load(D1), plans = [{id: 'p1', title: 'Boat', order: 0, archived: false, made: 1, gone: 0, space: 'shared'}, {id: 'p2', title: 'Mine', order: 1, archived: true, made: 2, gone: 0, space: 'u1'}, {id: 'p3', title: 'Old', gone: 5, space: 'shared'}];
  const items = [...R.remap(p.items, 'p1'), ...R.remap(p.items, 'p2'), ...R.remap(p.items, 'p3')].map(x => ({...x.set, id: x.id, space: 'x'}));
  const back = R.readBackup(R.writeBackup(plans, items, D1), D1);
  assert.deepEqual(back.map(b => [b.title, b.shared, b.archived, b.goals, b.subs, b.tasks]), [['Boat', true, false, 2, 3, 8], ['Mine', false, true, 2, 3, 8]]);
});
test('backups that are damaged', () => {
  for (const s of ['', '{', '[]', 'null', '{"items":{}}', '{"items":{"a":{"kind":"x","title":"y"}}}']) assert.equal(R.readBackup(s, D1), null, s);
  const [p] = R.readBackup('{"items":{"g":{"kind":"goal","title":"G","start":"2027-05","end":"2027-01"},"t":{"kind":"task","title":"lost","sub":"no"},"__proto__":{"kind":"goal","title":"P"}}}', D1);
  assert.equal(p.items.find(i => i.id === 'g').end, '2027-05'); assert.equal(p.tasks, 0);
});
test('a fresh copy starts this month with nothing ticked', () => {
  const {p} = load(D2), T = R.build(R.fresh(p.items, D2), D2);
  assert.equal(T.p, 0); assert.equal(R.im(T.goal.g1.a), '2027-06'); assert.equal(T.goal.g1.end, '2027-12'); assert.equal(T.task.t1.due, '2027-07-28'); assert.equal(T.task.t8.value, 0);
});
test('the timeline covers the plan, today and three months', () => {
  const {T} = load(D1);
  assert.deepEqual(R.range(T.goals, D1), {base: R.mi('2026-12'), len: 13});
  assert.deepEqual(R.range([], D1), {base: R.mi('2026-12'), len: 3});
  assert.deepEqual(R.range([{a: R.mi('2026-11'), b: R.mi('2027-01')}], D1), {base: R.mi('2026-11'), len: 3});
});
test('trash and latest changes group what belongs together', () => {
  const {p} = load(D1), items = p.items.map(i => ({...i, plan: 'p1', by: 'u', at: 100, did: 'added'})), plans = [{id: 'p1', gone: 0}];
  for (const i of items) if (['g1', 's1', 's2', 't1', 't2'].includes(i.id)) { i.gone = 9; i.at = 200; i.did = 'deleted'; }
  assert.deepEqual(R.trash(plans, items).map(i => i.id), ['g1']);
  assert.deepEqual(R.changes(items).map(c => [c.lead.id, c.more, c.did]), [['g1', 4, 'deleted'], ['g2', 8, 'added']]);
  assert.equal(R.inside('g1', items).length, 8); assert.equal(R.inside('p1', items).length, 14);
  assert.deepEqual(R.trash([{id: 'p1', gone: 9}], items.map(i => ({...i, gone: 9}))).map(i => i.id), ['p1']);
});
test('links', () => { assert.equal(R.link('youtube.com/watch?v=1'), 'https://youtube.com/watch?v=1'); for (const s of ['javascript:alert(1)', 'data:text/html,x', 'hello', '']) assert.equal(R.link(s), ''); });
test('dates in words', () => {
  assert.equal(R.day('2027-02-28', D1), '28 February'); assert.equal(R.day('2027-12-31', D1), '31 December 2027'); assert.equal(R.day('2026-12-31', D1), 'tomorrow');
  assert.equal(R.span('2027-01', '2027-07'), 'January to July 2027'); assert.equal(R.span('2027-01', '2029-12'), '2027 to 2029'); assert.equal(R.okD('2027-02-30'), false);
});
test('every file the service worker keeps exists', async () => {
  const sw = await readFile(new URL('../sw.js', import.meta.url), 'utf8'), files = JSON.parse(sw.match(/const FILES = (\[[^\]]*\])/)[1].replace(/'/g, '"'));
  assert.ok(files.length > 15); for (const f of files) await access(new URL('../' + (f === './' ? 'index.html' : f), import.meta.url));
});
