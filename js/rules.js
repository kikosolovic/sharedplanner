// Dates, numbers, clean(), progress and what a goal says. No DOM and no Firebase in here, and today is always passed in.

/* ---------- Dates. Months are 'YYYY-MM', days are 'YYYY-MM-DD', always local ---------- */
export const MON = ['January','February','March','April','May','June','July','August','September','October','November','December'];
export const M3 = MON.map(m => m.slice(0, 3));
export const pad = n => String(n).padStart(2, '0');
export const iso = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
export const mi = s => +s.slice(0, 4) * 12 + +s.slice(5, 7) - 1;                 // month number, counted from year 0
export const im = n => String(Math.floor(n / 12)).padStart(4, '0') + '-' + pad(n % 12 + 1);
export const dim = n => new Date(Math.floor(n / 12), n % 12 + 1, 0).getDate();   // days in that month
export const at = s => mi(s) + (+s.slice(8) - 1) / dim(mi(s));                   // a day, in months
export const addDays = (s, k) => iso(new Date(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8) + k));
export const addMonths = (s, k) => { const n = mi(s) + k; return im(n) + (s.length > 7 ? '-' + pad(Math.min(+s.slice(8), dim(n))) : ''); };
export const soonest = today => addMonths(today.slice(0, 7), +today.slice(8) > 24 ? 1 : 0);   // late in a month, new things start next month
export const day = (s, today) => s === today ? 'today' : s === addDays(today, 1) ? 'tomorrow' : +s.slice(8) + ' ' + MON[mi(s) % 12] + (Math.abs(mi(s) - mi(today)) > 10 ? ' ' + s.slice(0, 4) : '');
export const brief = (s, today) => day(s, today).replace(/[A-Z]\w+/, m => m.slice(0, 3)).replace(' ', '\u00a0');
export const span = (a, b, S = MON) => {
  const x = mi(a) % 12, y = mi(b) % 12, p = a.slice(0, 4), q = b.slice(0, 4);
  if (!x && y === 11) return p === q ? p : `${p} to ${q}`;
  if (a === b) return `${S[x]} ${p}`;
  return p === q ? `${S[x]} to ${S[y]} ${p}` : `${S[x]} ${p} to ${S[y]} ${q}`;
};

/* ---------- Numbers ---------- */
export const P = x => (x > 0 && x < .01 ? 1 : x < 1 && x > .99 ? 99 : Math.round(x * 100)) + '%';
export const amt = (v, u) => { const n = (Math.round(v * 100) / 100).toLocaleString('en-GB'); return /^[€$£¥]$/.test(u) ? u + n : u ? n + ' ' + u : n; };
export const many = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');
export const R3 = n => Math.round(n * 1000) / 1000;

/* ---------- Anything read from Firestore or a backup is put into a known shape first ---------- */
export const okM = s => /^\d{4}-(0[1-9]|1[0-2])$/.test(s);
export const okD = s => /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(s) && +s.slice(8) <= dim(mi(s));
export const num = (v, lo, hi, or) => v !== '' && v != null && Number.isFinite(+v) ? Math.min(hi, Math.max(lo, +v)) : or;
const word = (v, n) => String(v ?? '').trim().slice(0, n);
export const REPEATS = ['day', 'week', 'month', 'year'], DID = ['added', 'changed', 'ticked', 'logged', 'deleted'];

export function clean(d, today) {
  const title = d && typeof d === 'object' ? word(d.title, 160) : '';
  if (!title) return null;
  const all = {plan: word(d.plan, 60), made: num(d.made, 0, 1e15, 0), gone: num(d.gone, 0, 1e15, 0), by: word(d.by, 128), at: num(d.at, 0, 1e15, 0), did: DID.includes(d.did) ? d.did : 'added'};
  if (d.kind === 'area') return {kind: 'area', title: title.slice(0, 40), hue: Math.round(num(d.hue, 0, 7, 0)), ...all};
  const pics = Math.round(num(d.pics, 0, 1e6, 0));
  if (d.kind === 'goal' || d.kind === 'sub') {
    const start = okM(d.start) ? d.start : today.slice(0, 7), end = okM(d.end) && d.end >= start ? d.end : start;
    return d.kind === 'goal'
      ? {kind: 'goal', title, area: word(d.area, 40), why: word(d.why, 1000), start, end, pics, ...all}
      : {kind: 'sub', goal: String(d.goal), title, start, end, weight: Math.round(num(d.weight, 1, 5, 1)), note: word(d.note, 2000), pics, ...all};
  }
  if (d.kind !== 'task') return null;
  const due = okD(d.due) ? d.due : '';
  const t = {kind: 'task', sub: String(d.sub), title, due, doneOn: okD(d.doneOn) ? d.doneOn : '', who: word(d.who, 128), note: word(d.note, 2000), pics, ...all};
  if (d.type === 'number') return {...t, type: 'number', target: num(d.target, .01, 1e12, 1), value: Math.round(num(d.value, -1e12, 1e12, 0) * 1e4) / 1e4, unit: word(d.unit, 12)};
  const repeat = due && REPEATS.includes(d.repeat) ? d.repeat : '';
  return {...t, type: 'once', done: !repeat && !!d.done, repeat, from: repeat ? (okD(d.from) ? d.from : due) : '', times: Math.round(num(d.times, 0, 1e6, 0))};
}
export const cleanPlan = d => ({title: word(d?.title, 80) || 'Plan', order: num(d?.order, -1e6, 1e6, 0), archived: !!d?.archived, made: num(d?.made, 0, 1e15, 0), gone: num(d?.gone, 0, 1e15, 0)});
export const cleanMedia = d => ({plan: word(d?.plan, 60), item: word(d?.item, 60), type: ['photo', 'video', 'link'].includes(d?.type) ? d.type : 'link', thumb: d?.thumb instanceof Uint8Array ? d.thumb : null,
  size: num(d?.size, 0, 1e12, 0), n: Math.round(num(d?.n, 0, 1000, 0)), secs: num(d?.secs, 0, 1e6, 0), url: link(d?.url), caption: word(d?.caption, 300), made: num(d?.made, 0, 1e15, 0), gone: num(d?.gone, 0, 1e15, 0), by: word(d?.by, 128)});
export function link(s) {        // only web addresses, so that a stored address can never run as code
  s = word(s, 2000); if (!s) return '';
  try { const u = new URL(/^[a-z][a-z\d+.-]*:/i.test(s) ? s : 'https://' + s); return /^https?:$/.test(u.protocol) && /\.|^localhost$/.test(u.hostname) ? u.href : ''; } catch { return ''; }
}
export const newId = k => k[0] + Date.now().toString(36) + Math.random().toString(36).slice(2, 9);

/* ---------- The plan as a tree, with progress rolled up from tasks to goals ---------- */
export const tp = t => t.type === 'number' ? Math.min(1, Math.max(0, t.value / t.target)) : +t.done;    // one task, 0 to 1
export const isLate = (t, today) => !!t.due && t.due < today && tp(t) < 1;
export const total = ts => ts.length && ts.every(t => t.type === 'number' && t.unit === ts[0].unit) ? {have: ts.reduce((a, t) => a + t.value, 0), want: ts.reduce((a, t) => a + t.target, 0), unit: ts[0].unit} : null;
export const counted = ts => ts.filter(t => !t.repeat);   // repeating tasks are routines and never count towards progress
export function share(list, today) {   // p: how much is done. x: how much was due before today
  const ts = counted(list), n = total(ts), sum = f => ts.reduce((a, t) => a + f(t), 0), past = t => t.due && t.due < today;
  if (!ts.length) return {p: 0, x: 0};
  if (n) return {p: Math.min(1, Math.max(0, n.have / n.want)), x: sum(t => past(t) ? t.target : 0) / n.want};
  return {p: sum(tp) / ts.length, x: sum(t => past(t) ? 1 : 0) / ts.length};
}
export const byDue = (a, b) => (a.due || '9') < (b.due || '9') ? -1 : (a.due || '9') > (b.due || '9') ? 1 : a.made - b.made;
export const free = used => [0, 1, 2, 3, 4, 5, 6, 7].find(h => !used.has(h)) ?? 0;
export const mean = l => l.length ? l.reduce((a, g) => a + g.p, 0) / l.length : 0;

export function build(items, today) {  // items of one plan, each with its id
  const goal = {}, sub = {}, task = {}, live = [...items].filter(d => !d.gone), by = k => live.filter(d => d.kind === k);
  for (const g of by('goal')) goal[g.id] = {...g, subs: [], tasks: []};
  for (const s of by('sub')) if (goal[s.goal]) goal[s.goal].subs.push(sub[s.id] = {...s, tasks: []});
  for (const t of by('task')) if (sub[t.sub]) { task[t.id] = t; sub[t.sub].tasks.push(t); goal[sub[t.sub].goal].tasks.push(t); }
  for (const s of Object.values(sub)) { s.tasks.sort(byDue); Object.assign(s, share(s.tasks, today)); s.a = mi(s.start); s.b = mi(s.end) + 1; }
  for (const g of Object.values(goal)) {
    g.subs.sort((a, b) => a.a - b.a || a.b - b.b || a.made - b.made); g.tasks.sort(byDue);
    const w = g.subs.reduce((a, s) => a + s.weight, 0) || 1;
    for (const k of ['p', 'x']) g[k] = g.subs.reduce((a, s) => a + s.weight * s[k], 0) / w;
    g.a = Math.min(mi(g.start), ...g.subs.map(s => s.a)); g.b = Math.max(mi(g.end) + 1, ...g.subs.map(s => s.b));   // a goal always covers its parts
  }
  const goals = Object.values(goal).sort((a, b) => a.a - b.a || a.b - b.b || a.made - b.made);
  const area = Object.create(null), of = (name, made) => { const a = area[name] ||= {id: 'area:' + name, name, made, doc: false, hue: -1, goals: []}; a.made = Math.min(a.made, made); return a; };
  for (const d of by('area')) { const a = of(d.title, d.made); if (!a.doc) Object.assign(a, {id: d.id, doc: true, hue: d.hue}); }
  for (const g of goals) if (g.area) of(g.area, g.made).goals.push(g);
  const areas = Object.values(area).sort((a, b) => a.made - b.made), used = new Set(areas.map(a => a.hue));
  for (const a of areas) if (a.hue < 0) used.add(a.hue = free(used));
  return {goal, sub, task, goals, area, areas, p: mean(goals)};
}
export const state = (g, today) => !counted(g.tasks).length ? 'empty' : g.p > .9995 ? 'done' : g.p + 1e-6 < g.x ? 'behind' : g.a > mi(today) && !g.p ? 'later' : g.p > g.x + 1e-6 ? 'ahead' : 'ok';
export const says = (g, today) => ({empty: 'Add tasks to start tracking', done: 'Goal reached', later: 'Starts in ' + MON[g.a % 12] + ' ' + Math.floor(g.a / 12),
  behind: `Behind: ${P(g.x)} was due by today`, ahead: g.x ? `Ahead: ${P(g.x)} was due by today` : 'Ahead: nothing is due yet', ok: g.x ? `On track: ${P(g.x)} was due by today` : 'On track: nothing is due yet'})[state(g, today)];
export const count = list => { const ts = counted(list), n = total(ts); return n ? amt(n.have, n.unit) + ' of ' + amt(n.want, n.unit) : ts.filter(t => tp(t) >= 1).length + ' of ' + many(ts.length, 'task') + ' done'; };
export function status(t, today) {     // what a task says about its date and amount
  const p = tp(t), late = isLate(t, today), when = p >= 1 ? 'done' + (t.doneOn ? ' ' + day(t.doneOn, today) : '') : t.due ? (late ? 'overdue since ' : 'due ') + day(t.due, today) : 'no date';
  const s = t.type === 'number' ? amt(t.value, t.unit) + ' of ' + amt(t.target, t.unit) + ', ' + when : when + (t.repeat ? `, every ${t.repeat}` : '');
  return s[0].toUpperCase() + s.slice(1);
}
export function range(goals, today) {  // the months the timeline covers: the whole plan, today, and at least three months
  const now = mi(today), first = Math.min(now, ...goals.map(g => g.a));
  return {base: first, len: Math.max(now + 1, first + 3, ...goals.map(g => g.b)) - first};
}

/* ---------- Repeating tasks ---------- */
export function nextDue(from, repeat, after) {   // the first date after `after`, counted from `from`, so the 31st comes back after a short month
  if (repeat === 'day') return after < from ? from : addDays(after, 1);
  if (repeat === 'week') { const d = s => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8)) / 864e5; return addDays(from, Math.max(0, Math.floor((d(after) - d(from)) / 7) + 1) * 7); }
  const step = repeat === 'year' ? 12 : 1; let k = Math.max(0, Math.floor((mi(after) - mi(from)) / step));
  while (addMonths(from, k * step) <= after) k++;
  return addMonths(from, k * step);
}
export const ticked = (t, done, today) => t.repeat   // ticking early skips the date it was ticked for
  ? {up: {doneOn: today, due: nextDue(t.from || t.due, t.repeat, t.due > today ? t.due : today)}, inc: {times: 1}}
  : {up: {done, doneOn: done ? today : ''}};

/* ---------- Copies, moves and backups ---------- */
const local = ({id, space, ...d}) => d;
export function remap(items, plan, idOf = d => newId(d.kind)) {   // the same tree with new IDs, and the references between items updated
  const list = [...items], ids = new Map(list.map(d => [d.id, idOf(d)]));
  return list.map(d => ({id: ids.get(d.id), old: d.id, set: {...local(d), plan, ...(d.kind === 'sub' && {goal: ids.get(d.goal) ?? d.goal}), ...(d.kind === 'task' && {sub: ids.get(d.sub) ?? d.sub})}}));
}
export function fresh(items, today) {  // a plan to use again: nothing ticked, moved to start this month, without photos
  const live = [...items].filter(d => !d.gone), T = build(live, today), k = T.goals.length ? mi(today) - Math.min(...T.goals.map(g => g.a)) : 0, mv = s => s && addMonths(s, k);
  return live.filter(d => d.kind === 'area' || T[d.kind][d.id]).map(d => ({...d, ...(d.kind !== 'area' && {pics: 0}), ...(d.start && {start: mv(d.start), end: mv(d.end)}),
    ...(d.kind === 'task' && {due: mv(d.due), doneOn: '', ...(d.type === 'number' ? {value: 0} : {done: false, times: 0, from: d.repeat ? mv(d.from) : ''})})}));
}
export function writeBackup(plans, items, today) {
  const keep = plans.filter(p => !p.gone), ids = new Set(keep.map(p => p.id));
  return JSON.stringify({app: 'life-plan-tracker', version: 3, saved: today,
    plans: Object.fromEntries(keep.map(p => [p.id, {title: p.title, order: p.order, archived: p.archived, made: p.made, shared: p.space === 'shared'}])),
    items: Object.fromEntries([...items].filter(d => !d.gone && ids.has(d.plan)).map(d => { const {gone, by, at, did, pics, ...x} = local(d); return [d.id, x]; }))}, null, 1);
}
export function readBackup(text, today) {        // [{title, shared, items}], or null if nothing in it is usable
  let b; try { b = JSON.parse(text); } catch { return null; }
  if (!b?.items || typeof b.items !== 'object') return null;
  const ok = Object.entries(b.items).filter(([id]) => /^[\w-]{1,60}$/.test(id)).map(([id, d]) => ({id, d: clean(d, today)})).filter(e => e.d).map(({id, d}) => ({...d, id, gone: 0, ...(d.kind !== 'area' && {pics: 0})}));
  const plans = b.plans && typeof b.plans === 'object' ? Object.entries(b.plans).map(([id, p]) => ({id, ...cleanPlan(p), shared: !!p?.shared})) : [{id: null, title: '', shared: true}];
  const out = plans.map(p => {
    const mine = p.id === null ? ok : ok.filter(d => d.plan === p.id), T = build(mine, today);
    return {title: p.title, shared: p.shared, archived: !!p.archived, items: mine.filter(d => d.kind === 'area' || T[d.kind][d.id]), goals: T.goals.length, subs: Object.keys(T.sub).length, tasks: Object.keys(T.task).length};
  }).filter(p => p.items.length || p.title);
  return out.length ? out : null;
}

/* ---------- What is inside what, and who changed what ---------- */
export const parent = d => d.kind === 'sub' ? d.goal : d.kind === 'task' ? d.sub : d.kind ? d.plan : '';
export function inside(id, items) {    // everything below a plan, goal or sub-goal, whether or not it is in the trash
  const kids = new Map(); for (const d of items) for (const p of new Set([parent(d), d.kind === 'goal' || d.kind === 'area' ? d.plan : ''])) if (p) kids.has(p) ? kids.get(p).push(d) : kids.set(p, [d]);
  const out = new Map(), walk = i => { for (const d of kids.get(i) || []) if (!out.has(d.id)) { out.set(d.id, d); walk(d.id); } }; walk(id); return [...out.values()];
}
const RANK = {goal: 0, sub: 1, task: 2, area: 3};
export function changes(items, n = 30) {         // the newest changes; what was saved together is one line
  const groups = new Map();
  for (const d of items) if (d.at) { const k = d.at + '/' + d.by; groups.has(k) ? groups.get(k).push(d) : groups.set(k, [d]); }
  return [...groups.values()].sort((a, b) => b[0].at - a[0].at).slice(0, n).map(l => { l.sort((a, b) => RANK[a.kind] - RANK[b.kind] || a.made - b.made); return {lead: l[0], more: l.length - 1, by: l[0].by, at: l[0].at, did: l[0].did}; });
}
export function trash(plans, items) {            // one line for everything that was deleted together
  const byId = new Map([...plans, ...items].map(d => [d.id, d])), lead = d => { const up = byId.get(parent(d)), p = byId.get(d.plan); return !(up?.gone === d.gone || p?.gone === d.gone); };
  return [...byId.values()].filter(d => d.gone && lead(d)).sort((a, b) => b.gone - a.gone);
}
