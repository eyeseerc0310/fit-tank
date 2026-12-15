/* WORKOUT tab: area switch, My workouts, ready-made plans and the exercise
   library, plus the sheets for a workout, a plan, an exercise and Quick build. */
import { GROUP_LABEL } from '../data/exercises';
import { PLANS } from '../data/plans';
import { html, type Html } from '../lib/html';
import { icon } from '../lib/icons';
import { DAYS, fmtDur, plural, uid, weekday } from '../lib/util';
import { estimate, findExercises, makeItem, newWorkout, FOCUS_LABEL, fromTemplate, getEx, groupsFor, itemText, planById, quickBuild, type Focus } from '../library';
import { deleteWorkout, saveWorkout, state } from '../store';
import { AREAS, AREA_LABEL, EQUIP_LABEL, type Area, type Exercise, type Workout } from '../types';
import { actions, ask, closeSheet, inputs, openScreen, openSheet, pageHead, registerSheet, registerTab, render, renderSheet, renderTab, toast, ui, type Layer, $ } from '../ui/app';
import { openBuilder } from './builder';
import { startWorkout } from './player';

/* ---------- Tab ---------- */
const lib = { q: '', group: 'all', equipOnly: true };

export const levelDots = (n: number): Html =>
  html`<span class="dots" aria-label="Difficulty ${n} of 3">${[1, 2, 3].map(i => html`<i class="${i <= n ? 'on' : ''}"></i>`)}</span>`;

export function workoutRow(w: Workout): Html {
  const today = weekday();
  return html`<li class="wrow">
    <button class="wrow-main" data-act="workout-sheet" data-id="${w.id}">
      <b>${w.favourite ? icon('star', 'fav') : ''}${w.name}</b>
      <small>${plural(w.items.length, 'exercise')} · ${fmtDur(estimate(w))}${w.days.length ? html` · <em class="${w.days.includes(today) ? 'today' : ''}">${w.days.map(d => DAYS[d]).join(' ')}</em>` : ''}</small>
    </button>
    <button class="play" data-act="start" data-id="${w.id}" aria-label="Start ${w.name}">${icon('play')}</button>
  </li>`;
}

registerTab('workout', () => {
  const a = ui.area;
  const mine = state.workouts.filter(w => w.area === a).sort((x, y) => Number(y.favourite) - Number(x.favourite));
  const plans = PLANS.filter(p => p.area === a);
  return html`
    ${pageHead('Workout', undefined, html`<button class="icon-btn" data-act="open-history" aria-label="History">${icon('calendar')}</button>`)}
    <div class="seg area-seg" role="tablist">${AREAS.map(x => html`<button role="tab" aria-selected="${a === x}" class="${a === x ? 'on' : ''}" data-act="area" data-area="${x}">${AREA_LABEL[x]}</button>`)}</div>
    ${a === 'boulder' ? html`<button class="btn primary lg block" data-act="climb-now">${icon('play')} Start climbing</button>` : ''}
    <div class="btn-row quick-row">
      <button class="btn plain" data-act="new-workout">${icon('plus')} New workout</button>
      <button class="btn plain" data-act="quick-open">${icon('bolt')} Quick build</button>
    </div>

    ${a === 'boulder' ? projectsBlock() : ''}
    <h2 class="label">My workouts</h2>
    ${mine.length ? html`<ul class="wlist">${mine.map(workoutRow)}</ul>` : html`<p class="empty-line">Nothing saved yet. Build one, or save a plan below.</p>`}

    <h2 class="label">${a === 'boulder' ? 'Training plans' : 'Ready-made plans'}</h2>
    <div class="plans">${plans.map(p => html`<button class="plan-card" data-act="plan-sheet" data-id="${p.id}">
      <span class="tag accent">${p.level}</span><b>${p.name}</b><small>${p.blurb}</small>
      <em>${p.weeks ? `${p.weeks} weeks · ${p.workouts.length / p.weeks} days a week` : plural(p.workouts.length, 'workout')}</em></button>`)}</div>

    <h2 class="label">Exercise library</h2>
    <label class="search">${icon('search')}<input type="search" placeholder="Search exercises or muscles" value="${lib.q}" data-input="lib-q" data-enter-blur aria-label="Search exercises" enterkeyhint="search"></label>
    <div class="chips lib-chips">
      <button class="chip ${lib.group === 'all' ? 'on' : ''}" data-act="lib-group" data-g="all">All</button>
      ${groupsFor(a).map(g => html`<button class="chip ${lib.group === g ? 'on' : ''}" data-act="lib-group" data-g="${g}">${GROUP_LABEL[g]}</button>`)}
    </div>
    ${a === 'home' ? html`<div class="equip-line"><button class="chip ${lib.equipOnly ? 'on' : ''}" data-act="lib-equip" aria-pressed="${lib.equipOnly}">${lib.equipOnly ? icon('check') : ''}My equipment only</button>
      <button class="link-btn" data-act="open-settings">${state.settings.equipment.length ? state.settings.equipment.map(e => EQUIP_LABEL[e]).join(', ') : 'No equipment'}</button></div>` : ''}
    <div class="js-lib">${libList(findExercises({ area: a, q: lib.q, group: lib.group, equipOnly: lib.equipOnly }), a)}</div>`;
});

function projectsBlock(): Html {
  const ps = state.projects.filter(p => p.status === 'active');
  const sent = state.projects.filter(p => p.status === 'sent').length;
  return html`<h2 class="label">Projects${sent ? html` <small class="faint">· ${sent} sent</small>` : ''}</h2>
    ${ps.length ? html`<ul class="wlist">${ps.map(p => html`<li class="wrow"><button class="wrow-main" data-act="proj-sheet" data-id="${p.id}"><b><span class="g-pill">${p.grade}</span>${p.name}</b>
      <small>${plural(p.attempts, 'attempt')}${p.notes ? ` · ${p.notes.slice(0, 40)}${p.notes.length > 40 ? '…' : ''}` : ''}</small></button></li>`)}</ul>`
    : html`<p class="empty-line">Climbs you log as “Project” show up here with notes and attempts.</p>`}`;
}

export function libList(list: Exercise[], a: Area, picked?: string[]): Html {
  if (!list.length) return html`<p class="empty-line">No exercises match.</p>`;
  const groups = groupsFor(a).filter(g => list.some(e => e.group === g));
  return html`${groups.map(g => html`<h3 class="lib-h">${GROUP_LABEL[g]}</h3><ul class="exlist">${list.filter(e => e.group === g).map(e => picked
    ? html`<li class="${picked.includes(e.id) ? 'on' : ''}"><button class="exrow" data-act="pick" data-id="${e.id}" aria-pressed="${picked.includes(e.id)}"><i class="tick">${icon('check')}</i><span><b>${e.name}</b><small>${e.muscles.join(', ')}</small></span>${levelDots(e.level)}</button>
      <button class="icon-btn" data-act="ex-sheet" data-id="${e.id}" aria-label="About ${e.name}">${icon('info')}</button></li>`
    : html`<li><button class="exrow" data-act="ex-sheet" data-id="${e.id}"><span><b>${e.name}</b><small>${e.muscles.join(', ')}</small></span>${levelDots(e.level)}</button></li>`)}</ul>`)}`;
}

/* ---------- Workout sheet ---------- */
registerSheet('workout', l => {
  const w = state.workouts.find(x => x.id === l.id);
  if (!w) return html``;
  return html`<span class="tag accent">${AREA_LABEL[w.area]}</span>
    <h2 class="sheet-title">${w.name}</h2>
    <p class="muted">${plural(w.items.length, 'exercise')} · about ${fmtDur(estimate(w))}</p>
    <ol class="mini">${w.items.map(it => html`<li><span>${getEx(it.exId).name}</span><em>${itemText(it)}</em></li>`)}</ol>
    <button class="btn primary lg block" data-act="start" data-id="${w.id}">${icon('play')} Start</button>
    <p class="label">Do it on</p>
    <div class="days">${DAYS.map((d, i) => html`<button class="${w.days.includes(i) ? 'on' : ''}" data-act="toggle-day" data-id="${w.id}" data-day="${i}" aria-pressed="${w.days.includes(i)}">${d.slice(0, 2)}</button>`)}</div>
    <div class="grid4">
      <button data-act="fav" data-id="${w.id}" aria-pressed="${w.favourite}">${icon('star', w.favourite ? 'fav' : '')}<span>Favourite</span></button>
      <button data-act="edit-workout" data-id="${w.id}">${icon('edit')}<span>Edit</span></button>
      <button data-act="dup-workout" data-id="${w.id}">${icon('copy')}<span>Duplicate</span></button>
      <button class="danger" data-act="del-workout" data-id="${w.id}">${icon('trash')}<span>Delete</span></button>
    </div>`;
});

/* ---------- Plan sheets ---------- */
registerSheet('plan', l => {
  const p = planById(l.id as string)!;
  const weeks = p.weeks ?? 1;
  const per = p.workouts.length / weeks;
  return html`<span class="tag accent">${p.level}</span>
    <h2 class="sheet-title">${p.name}</h2><p class="muted">${p.blurb}</p>
    ${Array.from({ length: weeks }, (_, wk) => html`${p.weeks ? html`<p class="label">Week ${wk + 1}</p>` : ''}
      <ul class="wlist">${p.workouts.slice(wk * per, wk * per + per).map((t, i) => {
        const idx = wk * per + i, w = fromTemplate(t, p.area);
        return html`<li class="wrow"><button class="wrow-main" data-act="plan-preview" data-plan="${p.id}" data-i="${idx}"><b>${t.name}</b><small>${plural(t.lines.length, 'exercise')} · ${fmtDur(estimate(w))}${t.circuit ? ` · ${t.circuit} rounds` : ''}</small></button>
          <button class="play" data-act="plan-start" data-plan="${p.id}" data-i="${idx}" aria-label="Start ${t.name}">${icon('play')}</button></li>`;
      })}</ul>`)}
    <button class="btn primary block lg sheet-cta" data-act="plan-save" data-id="${p.id}">${icon('plus')} Save ${p.workouts.length > 1 ? `all ${p.workouts.length}` : ''} to My workouts</button>`;
});

registerSheet('plan-preview', l => {
  const p = planById(l.plan as string)!, t = p.workouts[Number(l.i)];
  const w = fromTemplate(t, p.area);
  return html`${p.workouts.length > 1 ? html`<button class="back-link" data-act="plan-sheet" data-id="${p.id}">${icon('left')} ${p.name}</button>` : ''}
    <h2 class="sheet-title">${t.name}</h2>
    <p class="muted">About ${fmtDur(estimate(w))} · ${t.circuit ? `${t.circuit} rounds, straight through` : `rest ${w.rest}s between sets`}</p>
    <ol class="mini">${w.items.map(it => html`<li><button data-act="ex-sheet" data-id="${it.exId}">${getEx(it.exId).name}</button><em>${itemText(it)}</em></li>`)}</ol>
    <div class="btn-row"><button class="btn plain" data-act="plan-save-one" data-plan="${p.id}" data-i="${l.i}">Save</button><button class="btn primary" data-act="plan-start" data-plan="${p.id}" data-i="${l.i}">${icon('play')} Start</button></div>`;
});

/* ---------- Exercise sheet ---------- */
registerSheet('exercise', l => {
  const e = getEx(l.id as string);
  const back = l.back as Layer | undefined;
  const picker = pickerOf(l);
  const picked = picker ? picker.sel.includes(e.id) : null;
  const variation = (id: string | undefined, label: string): Html => id ? html`<button class="var-btn" data-act="ex-sheet" data-id="${id}" data-nav="1"><small>${label}</small><b>${getEx(id).name}</b>${icon('right')}</button>` : html``;
  return html`${back ? html`<button class="back-link" data-act="sheet-back">${icon('left')} Back</button>` : ''}
    <h2 class="sheet-title">${e.name}</h2>
    <div class="tags">
      <span class="tag accent">${GROUP_LABEL[e.group] ?? e.group}</span>
      ${levelDots(e.level)}<span class="tag">${['', 'Beginner', 'Intermediate', 'Advanced'][e.level]}</span>
      ${e.equip.map(q => html`<span class="tag">${EQUIP_LABEL[q]}</span>`)}
      ${e.gear && e.gear !== 'bodyweight' ? html`<span class="tag">${e.gear}</span>` : ''}
      ${e.unilateral ? html`<span class="tag">each side</span>` : ''}
    </div>
    <p class="muscles"><b>Works</b> ${e.muscles.join(', ')}</p>
    ${e.tips.length ? html`<ol class="tips">${e.tips.map(t => html`<li>${t}</li>`)}</ol>` : ''}
    ${e.easier || e.harder ? html`<div class="vars">${variation(e.easier, 'Easier')}${variation(e.harder, 'Harder')}</div>` : ''}
    ${l.swap ? html`<button class="btn primary block sheet-cta" data-act="swap-to" data-id="${e.id}">${icon('swap')} Do this instead</button>` : ''}
    ${picked !== null ? html`<button class="btn ${picked ? 'plain' : 'primary'} block sheet-cta" data-act="pick" data-id="${e.id}" data-from-sheet="1">${picked ? 'Remove from workout' : html`${icon('plus')} Add to workout`}</button>` : ''}`;
});

/** The exercise picker this sheet was opened from, if any (through variation links too) */
export function pickerOf(l: Layer | null | undefined): (Layer & { sel: string[] }) | undefined {
  for (let x = l; x; x = x.back as Layer | undefined) if (x.name === 'picker') return x as Layer & { sel: string[] };
  return undefined;
}

/* ---------- Quick build ---------- */
const MINUTES = [10, 20, 30, 45];
interface QuickLayer extends Layer { minutes: number; area: Area; focus: Focus }
registerSheet('quick', l => {
  const o = l as QuickLayer;
  return html`<h2 class="sheet-title">${icon('bolt')} Quick build</h2>
    <p class="muted">Pick three things, get a balanced workout you can still change.</p>
    <p class="label">Time</p><div class="seg">${MINUTES.map(m => html`<button class="${o.minutes === m ? 'on' : ''}" data-act="quick-set" data-k="minutes" data-v="${m}">${m} min</button>`)}</div>
    <p class="label">Where</p><div class="seg">${AREAS.map(a => html`<button class="${o.area === a ? 'on' : ''}" data-act="quick-set" data-k="area" data-v="${a}">${AREA_LABEL[a]}</button>`)}</div>
    <p class="label">Focus</p><div class="chips wrap">${(Object.keys(FOCUS_LABEL) as Focus[]).map(f => html`<button class="chip ${o.focus === f ? 'on' : ''}" data-act="quick-set" data-k="focus" data-v="${f}">${FOCUS_LABEL[f]}</button>`)}</div>
    <button class="btn primary lg block sheet-cta" data-act="quick-go">Build it</button>`;
});

/* ---------- Actions ---------- */
export function copyWorkout(w: Workout, name = w.name): Workout {
  const ids = new Map<string, string>();
  const gid = (g: string): string => { if (!ids.has(g)) ids.set(g, uid()); return ids.get(g)!; };
  return { ...structuredClone(w), id: uid(), name, favourite: false, days: [], planId: undefined, created: Date.now(), updated: Date.now(),
    items: w.items.map(it => ({ ...it, id: uid(), group: it.group ? gid(it.group) : null })) };
}
const findW = (id?: string): Workout | undefined => state.workouts.find(x => x.id === id);

actions({
  area(el) { ui.area = el.dataset.area as Area; lib.group = 'all'; render(); },
  'lib-group'(el) { lib.group = el.dataset.g!; renderTab(); },
  'lib-equip'() { lib.equipOnly = !lib.equipOnly; renderTab(); },
  'new-workout'() { openBuilder({ area: ui.area }); },
  'workout-sheet'(el) { openSheet({ name: 'workout', id: el.dataset.id }); },
  'plan-sheet'(el) { openSheet({ name: 'plan', id: el.dataset.id }); },
  'plan-preview'(el) { openSheet({ name: 'plan-preview', plan: el.dataset.plan, i: el.dataset.i }); },
  'ex-sheet'(el) {
    const cur = ui.sheet;
    openSheet({ name: 'exercise', id: el.dataset.id, back: cur ?? undefined, swap: el.dataset.swap ? true : el.dataset.nav ? cur?.swap : undefined });
  },
  'sheet-back'() { const b = ui.sheet?.back as Layer | undefined; if (b) openSheet(b); else closeSheet(); },
  'toggle-day'(el) {
    const w = findW(el.dataset.id)!, d = Number(el.dataset.day);
    w.days = w.days.includes(d) ? w.days.filter(x => x !== d) : [...w.days, d].sort();
    saveWorkout(w); renderTab(); renderSheet(true);
  },
  fav(el) { const w = findW(el.dataset.id)!; w.favourite = !w.favourite; saveWorkout(w); renderTab(); renderSheet(true); },
  'edit-workout'(el) { const w = findW(el.dataset.id); if (w) openBuilder({ workout: w }); },
  'dup-workout'(el) {
    const w = findW(el.dataset.id);
    if (!w) return;
    const c = copyWorkout(w, `${w.name} (copy)`);
    saveWorkout(c);
    openSheet({ name: 'workout', id: c.id });
    toast('Duplicated');
  },
  'del-workout'(el) {
    const w = findW(el.dataset.id);
    if (!w) return;
    ask(`Delete ${w.name}?`, 'Workouts you already did stay in your history.', [
      { label: 'Delete', style: 'danger', run: () => { const gone = deleteWorkout(w.id); render(); if (gone) toast(`Deleted ${gone.name}`, () => saveWorkout(gone)); } },
      { label: 'Cancel' },
    ]);
  },
  'plan-save'(el) {
    const p = planById(el.dataset.id!)!;
    const now = Date.now();
    p.workouts.forEach((t, i) => { const w = fromTemplate(t, p.area, p.id); w.created = now + i; saveWorkout(w); });
    closeSheet();
    toast(p.workouts.length > 1 ? `Saved ${p.workouts.length} workouts` : `Saved ${p.workouts[0].name}`);
  },
  'plan-save-one'(el) {
    const p = planById(el.dataset.plan!)!, t = p.workouts[Number(el.dataset.i)];
    saveWorkout(fromTemplate(t, p.area, p.id));
    closeSheet(); toast(`Saved ${t.name}`);
  },
  'plan-start'(el) {
    const p = planById(el.dataset.plan!)!;
    startWorkout(fromTemplate(p.workouts[Number(el.dataset.i)], p.area, p.id), null);
  },
  'climb-now'() {
    const w = newWorkout('boulder', 'Bouldering');
    w.items = [makeItem('climb')];
    startWorkout(w, null);
  },
  start(el) { const w = findW(el.dataset.id); if (w) startWorkout(w, w.id); },
  'quick-open'() { openSheet({ name: 'quick', minutes: 20, area: ui.area, focus: 'full' }); },
  'quick-set'(el) {
    const s = ui.sheet!;
    s[el.dataset.k!] = el.dataset.k === 'minutes' ? Number(el.dataset.v) : el.dataset.v;
    renderSheet(true);
  },
  'quick-go'() {
    const s = ui.sheet as QuickLayer;
    const opts = { minutes: s.minutes, area: s.area, focus: s.focus };
    const w = quickBuild(opts);
    if (w.items.length < 2) { toast('Not enough exercises for that. Add equipment in Settings.'); return; }
    openBuilder({ workout: w, isNew: true, quick: opts });
  },
  'open-history'() { openScreen({ name: 'history' }); },
});
inputs({
  'lib-q'(el) {
    lib.q = (el as HTMLInputElement).value;
    const box = $('.js-lib');
    if (box) box.innerHTML = libList(findExercises({ area: ui.area, q: lib.q, group: lib.group, equipOnly: lib.equipOnly }), ui.area).s;
  },
});
