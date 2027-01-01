// Drawing helpers, and the screens that are lists: tasks, a goal, plans, more, latest changes, photos and trash.
import { MON, M3, mi, im, day, span, P, amt, many, R3, addDays, tp, isLate, byDue, says, count, counted, status, changes, trash, link } from './rules.js';
import { S, trail, livePlans, openPlan, nameOf, other, people, unsent, keep, demo } from './store.js';
import { strip, mediaWords, gallery, goneMedia, storage } from './media.js';

export function $(id) { return document.getElementById(id); }
export function esc(s) { return String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c])); }
export function ic(n) { return `<svg class="ic" aria-hidden="true"><use href="#i-${n}"/></svg>`; }
export const still = matchMedia('(prefers-reduced-motion:reduce)');
export const unit = () => parseFloat(getComputedStyle(document.documentElement).fontSize) / 16;   // how much larger than usual the phone shows text
export const blank = () => S.phase !== 'ready';

const drawn = new WeakMap(), sizes = {};
export function paint(el, html) { // redraws only what changed, and keeps the keyboard where it was
  if (drawn.get(el) === html) return false;
  const id = el.contains(document.activeElement) ? document.activeElement.id : '';
  el.innerHTML = html; drawn.set(el, html);
  if (id) $(id)?.focus({preventScroll: true});
  for (const f of el.querySelectorAll('[data-k]')) {
    const k = el.id + f.dataset.k, v = +f.dataset.v;
    if (k in sizes && sizes[k] !== v) { f.style.width = sizes[k] * 100 + '%'; f.offsetWidth; }
    f.style.width = v * 100 + '%'; sizes[k] = v;
  }
  return true;
}
export const bar = (k, v) => `<span class="b"><span class="f" data-k="${esc(k)}" data-v="${R3(v)}"></span></span>`;
export function dot(t, size) {    // a circle is always a task: a ring if it is open, an orange disc if it is done, light if it is overdue
  const p = tp(t), late = isLate(t, S.today), small = size < 20, r = size / 2 - (late && !small ? 1.5 : 1), c = size / 2, ring = `<circle cx="${c}" cy="${c}" r="${r}"`, arc = t.type === 'number' && p > 0 ? `${ring} pathLength="1" stroke="#ff8c00" stroke-width="${late && !small ? 3 : 2}" stroke-dasharray="${R3(p)} 2" transform="rotate(-90 ${c} ${c})"/>` : '';
  const svg = inner => `<svg class="c" viewBox="0 0 ${size} ${size}" style="width:${size}px;height:${size}px" aria-hidden="true">${inner}</svg>`;
  if (p >= 1) return svg(`<circle class="fill" cx="${c}" cy="${c}" r="${c}" fill="#ff8c00"/>` + (small ? '' : '<path d="M7.5 13.5l3.8 3.8 7.2-7.6" stroke="#000" stroke-width="2.4"/>'));
  if (small && late) return svg(`<circle class="fill" cx="${c}" cy="${c}" r="${c}" fill="#ededed"/>`);
  return svg(`${ring} stroke="${late ? '#ededed' : '#757575'}" stroke-width="${late && !small ? 3 : 2}"/>${arc}${!small && t.type === 'number' ? `<path d="M13 8.5v9M8.5 13h9" stroke="${late ? '#ededed' : '#a8a8a8'}" stroke-width="2"/>` : ''}`);
}
export const planName = () => { const p = openPlan(); return p ? `<button class="pn" id="${document.body.dataset.v}-pn" data-do="plans" aria-label="${esc(p.title)}. All plans"><b>${esc(p.title)}</b><span>Plans</span></button>` : ''; };
export function linked(text) {    // web addresses in a note can be tapped
  return esc(text).replace(/\b(?:https?:\/\/|www\.)[^\s<]+[^\s<.,;:!?)]/gi, m => { const u = link(m.replace(/&amp;/g, '&').replace(/&#39;/g, "'")); return u ? `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${m}</a>` : m; });
}
export const urls = text => [...String(text || '').matchAll(/\b(?:https?:\/\/|www\.)[^\s<]+[^\s<.,;:!?)]/gi)].map(m => link(m[0])).filter(Boolean);

/* ---------- Tasks ---------- */
const V = {later: false, showDone: false, all: keep.get('all') === '1', mine: keep.get('mine') === '1', just: ''};
export const shared = id => S.plans.get(id)?.space === 'shared';
const isMine = t => !shared(t.plan) || !t.who || t.who === S.uid;
export function check(t, w) {     // the round box of a task: tick it, or add to its number
  const id = w + 'c' + t.id;
  return t.type === 'number' ? `<button class="ring" id="${id}" data-do="log" data-id="${t.id}" aria-label="Log progress on ${esc(t.title)}">${dot(t, 26)}</button>`
    : `<label class="tick"><input type="checkbox" id="${id}" data-tick="${t.id}"${t.done ? ' checked' : ''} aria-label="${esc(t.title)}">${dot(t, 26)}</label>`;
}
const pics = d => d.pics > 0 ? `, ${many(d.pics, 'photo')}` : '';
function taskRow(t, w, where) {
  const s = S.all.sub[t.sub], more = [where && s.title, where && V.all && S.plans.get(t.plan).title, t.who && shared(t.plan) && nameOf(t.who)].filter(Boolean).join(', ');
  return `<li class="task${tp(t) >= 1 ? ' done' : ''}${isLate(t, S.today) ? ' late' : ''}">${check(t, w)}<div><button class="tt" id="${w}e${t.id}" data-do="edit" data-kind="task" data-id="${t.id}"><span>${esc(t.title)}</span><small>${esc(status(t, S.today) + (more ? ', ' + more : '') + pics(t))}</small></button>${!where && t.note ? `<p class="note">${linked(t.note)}</p>` : ''}</div></li>`;
}
const seg = (label, list) => `<div class="seg" role="group" aria-label="${label}">${list.map(([a, d, on]) => `<button data-do="${d}" id="v-${d}" aria-pressed="${on}">${a}</button>`).join('')}</div>`;
const plain = s => String(s || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
export function drawTasks() {
  const top = $('t-top'), box = $('t-list'), t = S.today;
  if (blank()) return paint(top, '<div class="pg"><h1>Tasks</h1></div>');
  const find = plain($('find').value.trim());
  const both = V.all ? livePlans().some(p => p.space === 'shared' && !p.archived) : shared(S.plan);
  let all = V.all ? livePlans().filter(p => !p.archived).flatMap(p => Object.values(S.trees.get(p.id).task)) : Object.values(S.T.task); if (both && V.mine) all = all.filter(isMine); all.sort(byDue);
  const todo = all.filter(t => tp(t) < 1), done = all.filter(t => tp(t) >= 1).sort((a, b) => a.doneOn < b.doneOn ? 1 : -1), n = counted(all).length;
  paint(top, `<div class="pg"><h1>Tasks</h1><p>${n ? `${done.length} of ${n} done` : 'Tasks from every goal show up here, soonest first.'}</p></div><div class="r">${seg('Which plans', [['This plan', 'one', !V.all], ['All plans', 'every', V.all]])}${both ? seg('Whose tasks', [['Everyone', 'anyone', !V.mine], ['Mine', 'onlymine', V.mine]]) : ''}</div>`);
  if (find) return paint(box, found(find));
  const week = addDays(t, 7), far = mi(t) + 6, G = [], put = (h, t) => { const g = G.at(-1); g?.h === h ? g.l.push(t) : G.push({h, l: [t]}); };
  const dated = todo.filter(t => t.due), near = dated.filter(t => mi(t.due) <= far || t.due < week), rest = dated.filter(t => !near.includes(t));
  for (const k of near) put(isLate(k, t) ? 'Overdue' : k.due < week ? 'This week' : MON[mi(k.due) % 12] + (k.due.slice(0, 4) !== t.slice(0, 4) ? ' ' + k.due.slice(0, 4) : ''), k);
  if (V.later) for (const k of rest) put(k.due.slice(0, 4) + (k.due.slice(0, 4) === near.at(-1)?.due.slice(0, 4) ? ', later' : ''), k);
  for (const k of todo.filter(t => !t.due)) put('No date', k);
  if (V.showDone) for (const k of done) put('Done', k);
  paint(box, G.map(g => `<div class="tg"><h3>${g.h}</h3><ul>${g.l.map(t => taskRow(t, 't', true)).join('')}</ul></div>`).join('')
    + (all.length && !todo.length ? '<p class="none">Everything is done.</p>' : '') + `<div class="r more">${rest.length ? `<button class="w dim" id="t-later" data-do="later">${V.later ? 'Hide' : 'Show'} ${many(rest.length, 'later task')}</button>` : ''}${done.length ? `<button class="w dim" id="t-done" data-do="done">${V.showDone ? 'Hide' : 'Show'} ${many(done.length, 'finished task')}</button>` : ''}</div>`);
}
function found(find) {
  const hit = d => plain(d.title).includes(find) || plain(d.note || d.why).includes(find), l = ['goal', 'sub', 'task'].flatMap(k => Object.values(S.all[k]).filter(hit));
  return l.length ? `<ul>${l.slice(0, 60).map(d => { const s = d.kind === 'task' ? S.all.sub[d.sub] : d.kind === 'sub' ? d : null, g = s ? S.all.goal[s.goal] : d, path = [S.plans.get(d.plan).title, d !== g && g.title, d.kind === 'task' && s.title].filter(Boolean).join(', ');
    return `<li><a class="row" href="#goal-${g.id}"${s ? ` data-s="${s.id}"` : ''}><span>${esc(d.title)}</span><small>${esc({goal: 'Goal', sub: 'Sub-goal', task: status(d, S.today)}[d.kind] + ', ' + path)}</small></a></li>`; }).join('')}</ul>${l.length > 60 ? '<p class="none">Only the first 60 are shown.</p>' : ''}` : '<p class="none">Nothing found in any plan.</p>';
}

/* ---------- One goal ---------- */
const unfolded = new Map();       // goal id -> which of its sub-goals are unfolded
export const isOpen = (g, s) => !!unfolded.get(g)?.has(s);
export function unfold(id) { const s = S.all.sub[id]; if (!s) return; if (!unfolded.has(s.goal)) unfolded.set(s.goal, new Set()); unfolded.get(s.goal).add(id); }
export const at = {cur: '', last: 'plan', page: ''};   // the open goal, the page before it, and the open page
const back = (to, rest = '') => `<div class="gt"><a class="ico" href="#${to}" aria-label="Back">${ic('back')}</a>${rest}</div>`;
export function drawGoal() {
  if (!at.cur) return;
  const g = S.all.goal[at.cur], t = S.today, top = back(at.last, g ? `<button class="w" id="g-edit" data-do="edit" data-kind="goal" data-id="${g.id}" aria-label="Edit this goal">Edit</button>` : '');
  if (!g) return paint($('v-goal'), `${top}<div class="pg"><h1>${blank() ? 'Loading this goal' : 'This goal isn’t in your plans any more'}</h1></div>`);
  if (!unfolded.has(g.id)) { const s = g.subs.find(s => s.tasks.some(t => tp(t) < 1)) || g.subs[0]; unfolded.set(g.id, new Set(s ? [s.id] : [])); }
  const o = unfolded.get(g.id);
  paint($('v-goal'), `${top}<div class="pg"><h1>${esc(g.title)}</h1><p>${esc((g.area ? g.area + ', ' : '') + span(im(g.a), im(g.b - 1)))}</p></div>${g.why ? `<p class="why">${linked(g.why)}</p>` : ''}<div class="pc84">${P(g.p)}</div><p>${says(g, t)}</p><p class="sm">${esc(count(g.tasks))}</p><div class="rail">${bar(g.id, g.p)}${g.x ? `<span class="x" style="left:${R3(g.x * 100)}%"></span>` : ''}</div>${
    strip(g)}<div class="r">${mediaWords(g)}</div>${
    g.subs.map(s => { const on = o.has(s.id); return `<div class="sg"><button class="sh" id="s${s.id}" data-do="fold" data-id="${s.id}" aria-expanded="${on}"><span class="t"><span>${esc(s.title)}</span><span class="num${s.p ? '' : ' zero'}">${P(s.p)}</span></span><small>${span(s.start, s.end)}${s.weight > 1 ? `, weight ${s.weight}` : ''}${pics(s)}</small>${bar(s.id, s.p)}</button>${on ? `<div class="sb">${s.note ? `<p class="note">${linked(s.note)}</p>` : ''}${strip(s)}<ul>${s.tasks.map(t => taskRow(t, 'g')).join('')}</ul><div class="r ind"><button class="w dim" id="a${s.id}" data-do="add" data-kind="task" data-sub="${s.id}">Add a task</button><button class="w dim" id="d${s.id}" data-do="edit" data-kind="sub" data-id="${s.id}" aria-label="Edit ${esc(s.title)}">Edit</button>${mediaWords(s)}</div></div>` : ''}</div>`; }).join('')
    || '<p class="none" style="padding-top:20px">No sub-goals yet. Split this goal into two to five parts, each with its own dates.</p>'}<div class="r" style="padding-top:18px"><button class="w" id="g-sub" data-do="add" data-kind="sub" data-goal="${g.id}">Add a sub-goal</button></div>`);
}

/* ---------- Plans, latest changes, photos and trash ---------- */
const when = ms => { const d = new Date(ms), s = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; return (s === S.today ? 'today' : s === addDays(S.today, -1) ? 'yesterday' : day(s, S.today)) + ` at ${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`; };
const PAGES = {
  plans() {
    const l = livePlans(), row = p => {
      const T = S.trees.get(p.id), n = Object.values(T.task).filter(t => tp(t) < 1).sort(byDue)[0];
      return `<li class="pl"><button class="row" id="o${p.id}" data-do="openplan" data-id="${p.id}"${p.id === S.plan ? ' aria-current="true"' : ''}><span class="t"><span>${esc(p.title)}</span><span class="num${T.p ? '' : ' zero'}">${P(T.p)}</span></span>${bar(p.id, T.p)}<small>${p.space === 'shared' ? 'Shared' : 'Only me'}${n ? `. Next: ${esc(n.title)}${n.due ? ', ' + day(n.due, S.today) : ''}` : T.goals.length ? '. Nothing left to do' : '. No goals yet'}</small></button><button class="w dim" id="x${p.id}" data-do="editplan" data-id="${p.id}" aria-label="Edit ${esc(p.title)}">Edit</button></li>`;
    }, old = l.filter(p => p.archived);
    return back(at.last) + `<div class="pg"><h1>Plans</h1></div><ul>${l.filter(p => !p.archived).map(row).join('')}</ul><div class="r" style="padding-top:12px"><button class="${l.length ? 'w' : 'btn'}" id="np" data-do="newplan">Add a plan</button><button class="w dim" id="rs" data-do="restore">Restore a backup</button></div>${old.length ? `<div class="tg"><h3>Archived</h3><ul>${old.map(row).join('')}</ul></div>` : ''}`;
  },
  changes() {
    const l = changes(S.items.values(), 30);
    return back('more') + `<div class="pg"><h1>Latest changes</h1></div>${l.length ? `<ul>${l.map(c => { const g = c.lead.kind === 'task' ? S.all.sub[c.lead.sub]?.goal : c.lead.kind === 'sub' ? c.lead.goal : c.lead.id, tag = !c.lead.gone && S.all.goal[g] ? `a href="#goal-${g}"${c.lead.kind !== 'goal' ? ` data-s="${c.lead.kind === 'sub' ? c.lead.id : c.lead.sub}"` : ''}` : 'div';
      return `<li><${tag} class="row${c.by !== S.uid && c.at > at.seen ? ' new' : ''}"><b>${esc(nameOf(c.by))} ${c.did} “${esc(c.lead.title)}”${c.more ? ` and ${many(c.more, 'other')}` : ''}</b><small>${when(c.at)}, ${esc(S.plans.get(c.lead.plan)?.title || 'a deleted plan')}</small></${tag[0] === 'a' ? 'a' : 'div'}></li>`; }).join('')}</ul>` : '<p class="none">Nothing has changed yet.</p>'}`;
  },
  photos: () => back('more') + `<div class="pg"><h1>Photos and videos</h1><p>${esc(openPlan()?.title || '')}</p></div>` + gallery(),
  trash() {
    const l = trash(S.plans.values(), S.items.values()), m = goneMedia();
    return back('more') + `<div class="pg"><h1>Trash</h1><p>Things stay here for 30 days.</p></div>${l.length ? `<ul>${l.map(d => `<li class="pl"><div class="row"><b>${esc(d.title)}</b><small>${{area: 'Part of life', goal: 'Goal', sub: 'Sub-goal', task: 'Task'}[d.kind] || 'Plan'}, deleted ${when(d.gone)}</small></div><button class="w" id="r${d.id}" data-do="putback" data-id="${d.id}" aria-label="Put back ${esc(d.title)}">Put back</button></li>`).join('')}</ul>` : ''}${m}${l.length || m ? '<div class="r" style="padding-top:12px"><button class="w dim" data-do="emptytrash">Empty the trash</button></div>' : '<p class="none">The trash is empty.</p>'}`;
  }
};
export function drawPage() { if (at.page && PAGES[at.page]) paint($('v-page'), blank() ? back(at.last) + '<div class="pg"><h1>Loading</h1></div>' : PAGES[at.page]()); }

/* ---------- More ---------- */
export const ahead = () => livePlans().filter(p => !p.archived).flatMap(p => Object.values(S.trees.get(p.id).task)).filter(t => t.due && t.due >= S.today && tp(t) < 1).sort(byDue);
export const news = () => changes([...S.items.values()].filter(d => d.by && d.by !== S.uid && d.at > +keep.get('seen-' + S.uid, 0)), 1e4).length;
export function drawMore() {
  if (blank()) return paint($('v-more'), '<div class="pg"><h1>More</h1></div>');
  const n = ahead().length, u = trail.at(-1), fresh = news(), last = keep.get('backup'), gone = trash(S.plans.values(), S.items.values()).length;
  const part = (title, text, rest) => `<div class="mi"><h3>${title}</h3>${text ? `<p>${text}</p>` : ''}<div class="r">${rest}</div></div>`, word = (id, d, t) => `<button class="w" id="${id}" data-do="${d}">${t}</button>`;
  paint($('v-more'), `<div class="pg"><h1>More</h1></div>${u ? part('Take back a change', `Last change: ${esc(u.what)}.`, word('u-do', 'undo', 'Undo it')) : ''}${
    part('Latest changes', fresh ? `${many(fresh, 'new change')} by ${esc(nameOf(other()))}.` : `Nothing new from ${esc(nameOf(other()))}.`, '<a class="w" href="#changes">Show changes</a>')}${
    part('Photos and videos', 'Everything added to the open plan, newest first.', '<a class="w" href="#photos">Show all</a>')}${
    part('Trash', gone ? `${many(gone, 'thing')} can still be put back.` : 'What you delete stays here for 30 days.', '<a class="w" href="#trash">Open the trash</a>')}${
    part('Reminders', `Your calendar does the reminding. Open any task with a date and choose “Add to Google Calendar”${n ? `, or take ${n === 1 ? 'the dated task' : `all ${n} dated tasks`} at once as a calendar file` : ''}.`, n ? word('m-ics', 'ics', 'Save calendar file') : '')}${
    part('Back up', `One file with every plan you can see, without photos. ${last ? `Last backup: ${day(last, S.today)}.` : 'No backup made on this phone yet.'}`, word('m-file', 'file', 'Save backup file') + word('m-rest', 'restore', 'Restore'))}${
    part('Storage', storage(), '')}${
    part(esc(nameOf(S.uid)), demo ? 'This is the demo. Nothing you change here is kept.' : esc(S.email), demo ? '' : word('m-out', 'signout', 'Sign out'))}`);
}

/* ---------- Signing in ---------- */
export function drawGate() {
  const g = $('gate'), P = {
    out: `<form class="in" id="signin"><h1>Planner</h1><div class="fld"><label for="em">Email</label><input id="em" type="email" autocomplete="username" inputmode="email" autocapitalize="none" required></div><div class="fld"><label for="pw">Password</label><input id="pw" type="password" autocomplete="current-password" required></div><p class="er" id="gate-e" role="alert"></p><div class="r"><button class="btn" id="gate-ok">Sign in</button><button type="button" class="w dim" data-do="forgot">Forgot password?</button></div></form>`,
    stranger: `<div class="in"><h1>Planner</h1><p>This account, ${esc(S.email)}, isn’t one of the two that can use this app.</p><div class="r"><button class="btn" data-do="signout">Sign out</button></div></div>`,
    lost: '<div class="in"><h1>Your plans didn’t load</h1><p>The first time on a phone, the app needs a connection. Check it and try again.</p><div class="r"><button class="btn" data-do="reload">Try again</button><button class="w dim" data-do="signout">Sign out</button></div></div>'
  };
  document.body.dataset.phase = S.phase; paint(g, P[S.phase] || '');
}
export function drawNav() {
  const late = Object.values(S.T.task).filter(t => isLate(t, S.today)).length, n = blank() ? 0 : news();
  $('n-late').hidden = !late; $('n-late').textContent = late; $('n-late').setAttribute('aria-label', `, ${late} overdue`);
  $('n-new').hidden = !n; $('n-new').textContent = n; $('n-new').setAttribute('aria-label', `, ${n} new`);
  const off = !unsent(); for (const e of document.querySelectorAll('.off')) e.hidden = off;
}
export const listDo = {
  later: () => { V.later = !V.later; drawTasks(); }, done: () => { V.showDone = !V.showDone; drawTasks(); },
  one: () => set('all', false), every: () => set('all', true), anyone: () => set('mine', false), onlymine: () => set('mine', true),
  fold: d => { const o = unfolded.get(at.cur); o.has(d.id) ? o.delete(d.id) : o.add(d.id); drawGoal(); }
};
function set(k, v) { V[k] = v; keep.set(k, v ? '1' : ''); drawTasks(); }
