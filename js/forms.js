// The forms: goals, sub-goals, tasks, parts of life, plans, logging progress and restoring.
import { MON, pad, mi, im, dim, addDays, addMonths, soonest, day, span, amt, many, tp, clean, newId, build, inside, remap, fresh, readBackup, ticked, link, REPEATS } from './rules.js';
import { S, commit, erase, locate, itemsOf, livePlans, openPlan, spaceOf, movePlan, people, keep, quiet } from './store.js';
import { $, esc, isOpen, unfold, drawGoal, at, shared, linked, urls } from './screens.js';
import { strip, mediaWords, say } from './media.js';

const sheet = $('sheet'), NAME = {goal: 'goal', sub: 'sub-goal', task: 'task'};
let F = null;                     // the open form: {kind, id, old, T}
export const fld = (id, label, ctl, hint = '') => `<div class="fld"><label for="${id}">${label}</label>${ctl}${hint ? `<small>${hint}</small>` : ''}<p class="er" id="e-${id}" aria-live="polite"></p></div>`;
export const inp = (id, v, more = '') => `<input id="${id}" value="${esc(v)}" aria-describedby="e-${id}" autocomplete="off" ${more}>`;
export const area = (id, v, max) => `<textarea id="${id}" maxlength="${max}" rows="2">${esc(v)}</textarea>`;
const opts = (list, v) => list.map(([a, b]) => `<option value="${esc(a)}"${String(a) === String(v) ? ' selected' : ''}>${esc(b)}</option>`).join('');
export const seg = (name, list, v) => `<div class="seg">${list.map(([a, b]) => `<label><input type="radio" name="${name}" value="${esc(a)}"${String(a) === String(v) ? ' checked' : ''}><span>${esc(b)}</span></label>`).join('')}</div>`;
export const group = (label, inner, hint = '') => `<fieldset class="fld"><legend>${label}</legend>${inner}${hint ? `<small>${hint}</small>` : ''}</fieldset>`;
const word = (d, t, cls = '', id = '') => `<button class="w${cls}" data-do="${d}"${id ? ` data-id="${esc(id)}"` : ''}>${t}</button>`;
function month(id, label, v) {
  const y0 = Math.min(+v.slice(0, 4), +S.today.slice(0, 4) - 1), years = Array.from({length: Math.max(+v.slice(0, 4) - y0, 16) + 1}, (_, i) => [y0 + i, y0 + i]);
  return `<fieldset class="fld"><legend>${label}</legend><div class="two"><select id="${id}-m" aria-label="${label} month">${opts(MON.map((m, i) => [pad(i + 1), m]), v.slice(5))}</select><select id="${id}-y" aria-label="${label} year">${opts(years, v.slice(0, 4))}</select></div><p class="er" id="e-${id}-m" aria-live="polite"></p></fieldset>`;
}
const getMonth = id => $(id + '-y').value + '-' + $(id + '-m').value;
const setMonth = (id, v) => { $(id + '-m').value = v.slice(5); $(id + '-y').value = v.slice(0, 4); };
const pick = name => sheet.querySelector(`input[name=${name}]:checked`)?.value;
const max = (a, b) => a > b ? a : b;
const inGoal = v => (F.T.goal[v.startsWith('new:') ? v.slice(4) : F.T.sub[v]?.goal] || {title: ''}).title;
export function settle(T, name) {  // writes down every part of life with its old colour number, which old backups need
  const p = openPlan(), used = new Set(T.areas.map(a => a.hue)), put = (title, hue, made) => ({id: newId('area'), space: p.space, set: clean({kind: 'area', plan: p.id, title, hue, made}, S.today)});
  return [...T.areas.filter(a => !a.doc).map(a => put(a.name, a.hue, a.made)), ...(name && !T.area[name] ? [put(name, [0, 1, 2, 3, 4, 5, 6, 7].find(h => !used.has(h)) ?? 0, Date.now())] : [])];
}
function show(title, ok, html) {
  $('sh-t').textContent = title; $('sh-ok').textContent = ok; $('sh-ok').hidden = !ok; $('sh-b').innerHTML = html;
  if (!sheet.open) sheet.showModal(); sheet.scrollTop = 0; drawSheet(); (sheet.querySelector('[autofocus]') || $('sh-t')).focus();
}
export function drawSheet() {     // the photos in an open form follow what happens outside it
  const b = F?.id && $('sh-m'), d = b && S.items.get(F.id); if (!d) return;
  const h = strip(d) + `<div class="r">${mediaWords(d)}</div>`; if (b.dataset.h !== h) { b.dataset.h = h; b.innerHTML = h; }
}

export function form(kind, id, pre = {}) {
  const old = id ? S.items.get(id) : null; if (id && (!old || old.gone)) return;
  if (!id && !openPlan()) return planForm();
  const T = S.trees.get(old?.plan || S.plan), plan = S.plans.get(old?.plan || S.plan);
  if (!id && kind !== 'goal' && !T.goals.length) kind = 'goal';
  const now = soonest(S.today), g = T.goal[pre.goal] || T.goal[at.cur] || T.goals[0];
  const v = {title: '', area: '', why: '', note: '', start: now, end: addMonths(now, 11), weight: 1, type: 'once', target: '', unit: '', value: 0, due: '', who: '', repeat: '',
    ...(kind === 'sub' && g ? {goal: g.id, start: g.end > now ? max(im(g.a), now) : im(g.a), end: im(g.b - 1)} : {}), ...(kind === 'task' ? {sub: pre.sub || g?.subs.find(s => isOpen(g.id, s.id))?.id || g?.subs[0]?.id || 'new:' + g?.id} : {}), ...old, ...pre};
  F = {kind, id, old, T, plan};
  const title = fld('title', 'Name', inp('title', v.title, `maxlength="160" enterkeyhint="done" ${id ? '' : 'autofocus'}`)), kinds = id || !T.goals.length ? '' : seg('kind', [['task', 'Task'], ['sub', 'Sub-goal'], ['goal', 'Goal']], kind);
  const kids = id && (kind === 'goal' ? T.goal[id].subs.length : kind === 'sub' ? T.sub[id].tasks.length : 0);
  const move = kids ? `<label class="chk" id="mv" hidden><input type="checkbox" id="shift" checked><span>Move everything inside it by the same amount</span></label>` : '';
  const links = [...new Set(urls(v.note || v.why))], tail = id ? (links.length ? `<div class="links">${links.map(u => `<a class="w" style="font-weight:500" href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(u.replace(/^https?:\/\/(www\.)?/, '').slice(0, 60))}</a>`).join('')}</div>` : '') + `<div class="fld"><span class="lg">Photos and videos</span><div id="sh-m"></div></div>` + `<div>${word('remove', `Delete this ${NAME[kind]}`, ' dim')}</div>` : '';
  const areas = [...new Set([...T.areas.map(a => a.name), 'Study', 'Work', 'Money', 'Health', 'Home'])], plans = livePlans().filter(p => p.space === plan.space && (!p.archived || p.id === plan.id));
  show((id ? 'Edit ' : 'New ') + NAME[kind], id ? 'Save' : 'Add', kinds + (kind === 'goal'
    ? title + fld('area', 'Part of life', inp('area', v.area, 'list="areas" maxlength="40"') + `<datalist id="areas">${areas.map(a => `<option value="${esc(a)}">`).join('')}</datalist>`) + month('start', 'Start', v.start) + month('end', 'End', v.end) + move + fld('why', 'Why it matters', area('why', v.why, 1000), 'Optional. Shown on the goal’s screen.')
      + (id && plans.length > 1 ? fld('plan', 'Plan', `<select id="plan">${opts(plans.map(p => [p.id, p.title]), plan.id)}</select>`) : '')
    : kind === 'sub'
    ? title + fld('goal-of', 'Goal', `<select id="goal-of">${opts(T.goals.map(g => [g.id, g.title]), v.goal)}</select>`) + month('start', 'Start', v.start) + month('end', 'End', v.end) + move + group('Weight', seg('weight', [1, 2, 3, 4, 5].map(n => [n, n]), v.weight), 'A sub-goal with weight 2 counts twice as much as one with weight 1.') + fld('note', 'Notes', area('note', v.note, 2000))
    : title + fld('sub-of', 'Sub-goal', `<select id="sub-of">${T.goals.map(g => `<optgroup label="${esc(g.title)}">${opts(g.subs.length ? g.subs.map(s => [s.id, s.title]) : [['new:' + g.id, 'New sub-goal: General']], v.sub)}</optgroup>`).join('')}</select>`, `Part of <span id="in-goal">${esc(inGoal(v.sub))}</span>`)
      + group('How to track it', seg('type', [['once', 'Tick it off'], ['number', 'Reach a number']], v.type)) + `<div id="numf"${v.type === 'number' ? '' : ' hidden'} class="db" style="padding:0"><div class="two">${fld('target', 'Target', inp('target', v.target, 'type="number" inputmode="decimal" step="any" min="0"'))}${fld('unit', 'Unit', inp('unit', v.unit, 'maxlength="12" placeholder="€, km, pages"'))}</div>${id ? fld('value', 'Reached so far', inp('value', v.value, 'type="number" inputmode="decimal" step="any"')) : ''}</div>`
      + fld('due', 'Due date', inp('due', v.due, 'type="date"')) + `<div class="chips"><button data-do="due" data-n="1">Tomorrow</button><button data-do="due" data-n="7">In a week</button><button data-do="due" data-n="m">End of month</button><button data-do="due" data-n="0">No date</button></div>`
      + `<div id="repf"${v.type === 'number' ? ' hidden' : ''}>${fld('repeat', 'Repeat', `<select id="repeat">${opts([['', 'Never'], ...REPEATS.map(r => [r, 'Every ' + r])], v.repeat)}</select>`, 'A repeating task is a routine. It doesn’t count towards progress.')}</div>`
      + (shared(plan.id) ? group('Who does it', seg('who', [...Object.entries(people), ['', 'Both']], v.who)) : '') + fld('note', 'Notes', area('note', v.note, 2000))
      + (id && old.due ? `<div class="fld"><span class="lg">Reminder</span><a class="w" target="_blank" rel="noopener" href="${esc(calLink(id))}">Add to Google Calendar</a><small>Opens a filled-in event for 9:00, ${day(old.due, S.today)}.</small></div>` : '')) + tail);
}
export function areaForm(id) {
  const a = S.T.areas.find(a => a.id === id); if (!a) return;
  F = {kind: 'area', id, area: a, T: S.T, plan: openPlan()};
  show('Edit part of life', 'Save', fld('title', 'Name', inp('title', a.name, 'maxlength="40"')) + (a.goals.length ? `<p class="sm">To delete it, first move or delete its ${many(a.goals.length, 'goal')}.</p>` : `<div>${word('remove', 'Delete this part of life', ' dim')}</div>`));
}
const KIND = v => group('Who can see it', seg('space', [['shared', 'Shared'], ['mine', 'Only me']], v));
export function planForm(id) {
  const p = id && S.plans.get(id); F = {kind: 'plan', id, old: p};
  if (!p) return show('New plan', 'Add', fld('title', 'Name', inp('title', '', 'maxlength="80" enterkeyhint="done" autofocus')) + KIND('shared'));
  const l = livePlans().filter(x => x.archived === p.archived), i = l.indexOf(p);
  show('Edit plan', 'Save', fld('title', 'Name', inp('title', p.title, 'maxlength="80"')) + `<div>${l.length > 1 ? `<div class="r">${i > 0 ? word('planup', 'Move up') : ''}${i < l.length - 1 ? word('plandown', 'Move down') : ''}</div>` : ''}<div>${word('copyplan', 'Copy this plan')}</div><div>${word('moveplan', p.space === 'shared' ? 'Make it only mine' : 'Share this plan')}</div><div>${word('archive', p.archived ? 'Take it out of the archive' : 'Archive this plan')}</div><div>${word('remove', 'Delete this plan', ' dim')}</div></div>`);
}
const shut = () => { F = null; if (sheet.open) sheet.close(); };
sheet.addEventListener('close', () => { if (F?.done) F.done(null); F = null; });
sheet.addEventListener('click', e => { if (e.target === sheet) shut(); });
sheet.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('input') && F && !$('sh-ok').hidden) { e.preventDefault(); save(); } });
sheet.addEventListener('input', e => { const m = $('e-' + e.target.id); if (m) m.textContent = ''; });
sheet.addEventListener('change', e => {
  const i = e.target;
  if (i.id === 'file') { const f = i.files[0]; if (f) f.text().then(checkBackup, () => checkBackup('')); return; }
  if (i.name === 'kind') return form(i.value, null, {title: $('title').value});
  if (i.name === 'type') { $('numf').hidden = i.value !== 'number'; $('repf').hidden = i.value === 'number'; }
  if (i.id === 'sub-of') $('in-goal').textContent = inGoal(i.value);
  if (/^end-/.test(i.id)) F.end = 1;
  if (/^start-/.test(i.id) && F.old) {
    const k = mi(getMonth('start')) - mi(F.old.start);
    if (!F.end) setMonth('end', addMonths(F.old.end, k));
    if ($('mv')) $('mv').hidden = !k;
  }
  if (/^(start|end)-/.test(i.id)) $('e-end-m').textContent = '';
});
function fail(id, msg) { $('e-' + id).textContent = msg; $(id).focus(); return true; }
const SKIP = new Set(['by', 'at', 'did', 'made', 'gone', 'pics', 'plan', 'space', 'id']);
const diff = (old, d) => Object.fromEntries(Object.entries(d).filter(([k, v]) => !SKIP.has(k) && old[k] !== v));   // only what changed is written

function save() {
  if (!F) return;
  const {kind, id, old, T, plan} = F, now = Date.now();
  if (kind === 'own') { const bad = F.take(pick); return bad ? fail(...bad) : shut(); } if (kind === 'log') return saveLog(); if (kind === 'ask') return answer('ok'); if (kind === 'plan') return savePlan(); if (kind === 'copy') return saveCopy(); if (kind === 'restore') return saveRestore();
  const title = $('title').value.trim(), what = `${id ? 'changed' : 'added'} “${title}”`, ops = [];
  const put = (nid, d) => { const c = clean({...old, ...d, plan: plan.id, made: old?.made || now, gone: 0}, S.today); if (!old) ops.push({id: nid, space: plan.space, set: c}); else { const up = diff(old, c); if (Object.keys(up).length) ops.push({id, up}); } };
  if (kind === 'area') {
    if (!title) return fail('title', 'Give it a name');
    const a = F.area, other = T.area[title]; shut(); if (title === a.name) return;
    for (const g of a.goals) ops.push({id: g.id, up: {area: title}});
    if (a.doc) ops.push(other ? {id: a.id, up: {gone: now}} : {id: a.id, up: {title}}); else if (!other) ops.push({id: newId('area'), space: plan.space, set: clean({kind: 'area', plan: plan.id, title, hue: a.hue, made: a.made}, S.today)});
    return quiet(commit(ops, what, 'changed'));
  }
  let bad = false; const nid = id || newId(kind);
  if (kind === 'task') {
    const isNum = pick('type') === 'number', target = +$('target').value, due = $('due').value, repeat = isNum ? '' : $('repeat').value;
    if (repeat && !due) bad = fail('due', 'A repeating task needs a due date');
    if (isNum && !(target > 0)) bad = fail('target', 'Enter a number above 0');
    if (!title) bad = fail('title', 'Give it a name');
    if (bad) return;
    let sub = $('sub-of').value;
    if (sub.startsWith('new:')) { const g = T.goal[sub.slice(4)]; sub = newId('sub'); ops.push({id: sub, space: plan.space, set: clean({kind: 'sub', plan: plan.id, goal: g.id, title: 'General', start: g.start, end: g.end, weight: 1, made: now}, S.today)}); }
    const d = {kind, sub, title, type: isNum ? 'number' : 'once', due, repeat, note: $('note').value, who: pick('who') ?? old?.who ?? '', ...(isNum && {target, unit: $('unit').value, value: $('value') ? $('value').value || 0 : 0})};
    d.from = repeat ? (old?.repeat === repeat && old.due === due ? old.from : due) : '';
    const p = tp(clean({...old, ...d}, S.today)); d.doneOn = repeat ? old?.doneOn || '' : p >= 1 ? old?.doneOn || S.today : '';
    put(nid, d); shut(); quiet(commit(ops, what)); unfold(sub); return drawGoal();
  }
  const start = getMonth('start'), end = getMonth('end');
  if (end < start) bad = fail('end-m', 'The end is before the start');
  if (!title) bad = fail('title', 'Give it a name');
  if (bad) return;
  const goal = kind === 'sub' ? $('goal-of').value : '', name = kind === 'goal' ? $('area').value.trim() : '', to = $('plan')?.value;
  if (name && !(to && to !== plan.id)) ops.push(...(plan.id === S.plan ? settle(T, name) : []));
  put(nid, kind === 'goal' ? {kind, title, area: name, why: $('why').value, start, end} : {kind, goal, title, start, end, weight: pick('weight'), note: $('note').value});
  const k = old ? mi(start) - mi(old.start) : 0;
  if (k && $('shift')?.checked) {
    if (kind === 'goal') for (const s of T.goal[id].subs) ops.push({id: s.id, up: {start: addMonths(s.start, k), end: addMonths(s.end, k)}});
    for (const t of (kind === 'goal' ? T.goal[id] : T.sub[id]).tasks) if (t.due && tp(t) < 1) ops.push({id: t.id, up: {due: addMonths(t.due, k), ...(t.repeat && {from: addMonths(t.from, k)})}});
  }
  if (to && to !== plan.id) for (const x of [id, ...inside(id, S.items.values()).map(d => d.id)]) { const o = ops.find(o => o.id === x); if (o) o.up.plan = to; else ops.push({id: x, up: {plan: to}}); }
  shut(); quiet(commit(ops, what));
  if (to && to !== plan.id && at.cur === id) formDo.openplan({id: to}, true);
  if (kind === 'sub') unfold(nid);
  if (!id) location.hash = 'goal-' + (goal || nid);
  drawGoal();
}
function remove() {
  const {kind, id, area: a} = F;
  if (kind === 'area') { shut(); if (a.doc) quiet(commit(erase([id]), `deleted “${a.name}”`)); return; }
  const {title} = locate(id).d, ops = erase([id]); shut();
  if (kind === 'goal' && at.cur === id) location.hash = at.last;
  quiet(commit(ops, `deleted “${title}”` + (ops.length > 1 ? ` and ${many(ops.length - 1, 'item')} inside it` : '')));
}
export function log(id) {
  const t = S.items.get(id); if (!t) return;
  const left = Math.round((t.target - t.value) * 100) / 100; F = {kind: 'log', id, old: t};
  show('Log progress', 'Add', `<div><p class="big"><b>${esc(t.title)}</b></p><p class="dim">${esc(amt(t.value, t.unit))} of ${esc(amt(t.target, t.unit))} so far</p></div>` + fld('add', 'Amount to add' + (t.unit ? ` (${esc(t.unit)})` : ''), inp('add', '', 'type="text" inputmode="decimal" autofocus'), 'Use a minus to take some off again.') + (left > 0 ? `<div class="chips"><button data-do="fill" data-n="${left}">All that’s left: ${esc(amt(left, t.unit))}</button><button data-do="minus">Plus or minus</button></div>` : '<div class="chips"><button data-do="minus">Plus or minus</button></div>'));
  $('add').focus();
}
function saveLog() {
  const {id} = F, t = S.items.get(id), s = $('add').value.trim().replace(/\s/g, '').replace(/^\+/, '').replace(/,(\d{3})(?!\d)/g, '$1').replace(',', '.'), n = s === '' ? NaN : Math.round(+s * 100) / 100;
  if (!Number.isFinite(n) || !n) return fail('add', 'Enter an amount, such as 250');
  const done = t.value + n >= t.target - 1e-6 ? t.doneOn || S.today : ''; shut();   // the amount is added on the server, so that two at once both count
  quiet(commit([{id, inc: {value: n}, ...(done !== t.doneOn && {up: {doneOn: done}})}], `logged ${amt(n, t.unit)} on “${t.title}”`, 'logged'));
}
export function tick(id, done) { const t = S.items.get(id); if (t) quiet(commit([{id, ...ticked(t, done, S.today)}], `${done ? 'ticked' : 'unticked'} “${t.title}”`, done ? 'ticked' : 'changed')); }

/* ---------- Plans ---------- */
const plan0 = (title, k = 0) => ({title, order: Math.max(-1, ...livePlans().map(p => p.order)) + 1 + k, archived: false, made: Date.now() + k, gone: 0});
function savePlan() {
  const {id, old} = F, title = $('title').value.trim(); if (!title) return fail('title', 'Give it a name');
  if (id) { shut(); return title === old.title ? 0 : quiet(commit([{id, up: {title}}], `renamed “${old.title}”`)); }
  const nid = newId('plan'), space = spaceOf(pick('space') === 'shared'); shut(); go(nid);
  quiet(commit([{id: nid, col: 'plans', space, set: plan0(title)}], `added the plan “${title}”`));
}
const go = id => { S.plan = id; keep.set('plan', id); location.hash = 'plan'; };
function copyForm(id) { const p = S.plans.get(id); F = {kind: 'copy', id, old: p}; show('Copy this plan', 'Copy', `<p class="dim">The same goals, sub-goals and tasks with nothing ticked, moved to start this month. Photos aren’t copied.</p>` + fld('title', 'Name', inp('title', p.title.slice(0, 73) + ' (copy)', 'maxlength="80"')) + KIND(p.space === 'shared' ? 'shared' : 'mine')); }
function saveCopy() {
  const title = $('title').value.trim(), space = spaceOf(pick('space') === 'shared'), nid = newId('plan'), {id, old} = F; if (!title) return fail('title', 'Give it a name');
  const list = remap(fresh(itemsOf(id), S.today), nid); shut(); go(nid);
  quiet(commit([{id: nid, col: 'plans', space, set: plan0(title)}, ...list.map(x => ({id: x.id, space, set: x.set}))], `copied “${old.title}”`));
}
function reorder(by) { const {id, old} = F, l = livePlans(), same = l.filter(p => p.archived === old.archived), i = same.findIndex(p => p.id === id), o = same[i + by]; shut(); if (!o) return; const a = l.indexOf(same[i]), b = l.indexOf(o); [l[a], l[b]] = [l[b], l[a]]; quiet(commit(l.map((p, k) => ({id: p.id, up: {order: k}})).filter(x => S.plans.get(x.id).order !== x.up.order), `moved “${old.title}”`)); }
async function moveSpace() {
  const {id, old} = F, to = old.space !== 'shared', a = await ask(to ? 'Share this plan' : 'Make it only mine', to ? `Both people then see “${esc(old.title)}” and can change it.` : `“${esc(old.title)}” then disappears for the other person, with its photos.`, [['yes', to ? 'Share it' : 'Make it only mine']]);
  if (a !== 'yes') return;
  try { say('Copying the plan'); await movePlan(id, to, say); location.hash = 'plans'; } catch (e) { console.error(e); S.warn(e.code ? 'The connection failed, so nothing was moved.' : e.message); } finally { say(''); }
}

/* ---------- Restoring, and small questions ---------- */
export function restoreForm() { F = {kind: 'restore', found: null}; show('Restore a backup', '', `<p class="dim">It becomes a new plan. The plans you have now stay as they are.</p>` + fld('file', 'Choose a backup file', '<input type="file" id="file" accept=".json,application/json,text/plain">') + fld('paste', 'Or paste a copied backup', '<textarea id="paste" rows="3"></textarea>') + `<div>${word('paste', 'Check this backup')}</div><div id="found" class="db" style="padding:0" aria-live="polite"></div>`); }
export function checkBackup(text) {
  if (F?.kind !== 'restore') return; const l = F.found = readBackup(text, S.today), box = $('found'); $('sh-ok').hidden = !l; $('sh-ok').textContent = 'Restore';
  if (!l) { box.innerHTML = '<p class="er">That isn’t a backup from this app.</p>'; return; }
  const has = p => `${many(p.goals, 'goal')}, ${many(p.subs, 'sub-goal')} and ${many(p.tasks, 'task')}`; F.old2 = l.length === 1 && !l[0].title;
  box.innerHTML = F.old2 ? `<p>This backup has ${has(l[0])}.</p>` + fld('title', 'Name of the new plan', inp('title', 'My life', 'maxlength="80"')) + KIND('shared')
    : `<p>This backup has ${many(l.length, 'plan')}.</p><div>${l.map((p, i) => `<label class="chk"><input type="checkbox" id="pl-${i}" checked><span>${esc(p.title)}<br><small>${p.shared ? 'Shared' : 'Only me'}, ${has(p)}</small></span></label>`).join('')}</div>`;
  box.scrollIntoView({block: 'nearest'});
}
function saveRestore() {
  if (!F.found) return; const list = F.old2 ? [{...F.found[0], title: $('title').value.trim() || 'My life', shared: pick('space') === 'shared'}] : F.found.filter((_, i) => $('pl-' + i).checked); if (!list.length) return;
  const ops = []; let first = '';
  list.forEach((p, k) => { const id = newId('plan'), space = spaceOf(p.shared); first ||= id; ops.push({id, col: 'plans', space, set: {...plan0(p.title, k), archived: p.archived}}, ...remap(p.items, id).map(x => ({id: x.id, space, set: x.set}))); });
  shut(); go(first); quiet(commit(ops, 'restored a backup'));
}
export function own(title, ok, html, take) { F = {kind: 'own', take}; show(title, ok, html); }   // a form of another screen. take() saves it, or returns [field, what is wrong]
export function ask(title, text, buttons, fields = null, check = () => '') {   // resolves to the chosen word, to the fields, or to null
  return new Promise(done => {
    const before = F?.id && F.kind !== 'plan' ? F : null; if (before && !fields) { /* a question about a video replaces the form */ }
    F = {kind: 'ask', done: v => { if (F) F.done = null; done(v); }, fields, check};
    show(title, fields ? buttons[0][1] : '', `<p class="dim">${text}</p>` + (fields ? Object.entries(fields).map(([k, l], i) => fld('f-' + k, l, inp('f-' + k, '', i ? '' : 'inputmode="url" autocapitalize="none" autofocus'))).join('') : `<div class="r">${buttons.map(([v, l], i) => `<button class="${i ? 'w' : 'btn'}" data-do="answer" data-id="${v}">${l}</button>`).join('')}</div>`));
  });
}
function answer(v) {
  const {done, fields, check} = F; let out = v;
  if (fields) { out = Object.fromEntries(Object.keys(fields).map(k => [k, $('f-' + k).value])); const bad = check(out); if (bad) return fail('f-' + Object.keys(fields)[0], bad); }
  F.done = null; shut(); done(out);
}

/* ---------- Calendar ---------- */
export function calLink(id) {
  const t = S.all.task[id], d = t.due.replace(/-/g, ''), s = S.all.sub[t.sub];
  return 'https://calendar.google.com/calendar/render?action=TEMPLATE&text=' + encodeURIComponent(t.title) + `&dates=${d}T090000/${d}T093000&details=` + encodeURIComponent(S.all.goal[s.goal].title + ', ' + s.title) + (t.repeat ? '&recur=' + encodeURIComponent('RRULE:' + rule(t)) : '');
}
const rule = t => t.repeat === 'month' && +t.from.slice(8) > 28 ? 'FREQ=MONTHLY;BYMONTHDAY=28,29,30,31;BYSETPOS=-1' : 'FREQ=' + {day: 'DAILY', week: 'WEEKLY', month: 'MONTHLY', year: 'YEARLY'}[t.repeat];
export function ics(list) {
  const x = s => String(s).replace(/[\\;,]/g, c => '\\' + c).replace(/\r?\n/g, '\\n'), fold = l => l.replace(/(.{30})(?=.)/gu, '$1\r\n '), st = new Date().toISOString().replace(/[-:]|\.\d+/g, '');
  const ev = list.flatMap(t => { const s = S.all.sub[t.sub]; return ['BEGIN:VEVENT', `UID:${t.id}@planner`, 'DTSTAMP:' + st, `DTSTART:${t.due.replace(/-/g, '')}T090000`, `DTEND:${t.due.replace(/-/g, '')}T093000`, ...(t.repeat ? ['RRULE:' + rule(t)] : []), 'SUMMARY:' + x(t.title), 'DESCRIPTION:' + x(S.all.goal[s.goal].title + ', ' + s.title), 'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + x(t.title), 'TRIGGER:-P1D', 'END:VALARM', 'END:VEVENT']; });
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Planner//EN', ...ev, 'END:VCALENDAR'].map(fold).join('\r\n') + '\r\n';
}
export const formDo = {
  save, remove, close: shut, newplan: () => planForm(), editplan: d => planForm(d.id), restore: restoreForm, paste: () => checkBackup($('paste').value), answer: d => answer(d.id),
  openplan: (d, stay) => { S.plan = d.id; keep.set('plan', d.id); if (!stay) location.hash = at.last === 'map' ? 'map' : 'plan'; S.refresh(); },
  copyplan: () => copyForm(F.id), moveplan: moveSpace, planup: () => reorder(-1), plandown: () => reorder(1),
  archive: () => { const {id, old} = F; shut(); quiet(commit([{id, up: {archived: !old.archived}}], `${old.archived ? 'took out of the archive' : 'archived'} “${old.title}”`)); },
  due: d => { $('due').value = d.n === '0' ? '' : d.n === 'm' ? im(mi(S.today)) + '-' + pad(dim(mi(S.today))) : addDays(S.today, +d.n); $('e-due').textContent = ''; },
  fill: d => { $('add').value = d.n; save(); }, minus: () => { const i = $('add'); i.value = i.value.startsWith('-') ? i.value.slice(1) : '-' + i.value; i.focus(); }
};
