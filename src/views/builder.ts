/* Workout builder: name, exercises with sets/reps/time/weight, drag to
   reorder, swipe to remove, supersets and circuits, and the exercise picker. */
import { GROUP_LABEL } from '../data/exercises';
import { html, type Html } from '../lib/html';
import { icon } from '../lib/icons';
import { vibrate } from '../lib/feedback';
import { clamp, dayKey, dayLabel, fmtDur, fmtSecs, plural, uid } from '../lib/util';
import { blocks, estimate, findExercises, getEx, groupsFor, itemKind, itemText, makeItem, newWorkout, quickBuild, tidyGroups, type Focus } from '../library';
import { saveCustomExercise, saveWorkout, state } from '../store';
import { AREAS, AREA_LABEL, type Area, type Exercise, type ExType, type Item, type Workout } from '../types';
import { actions, ask, closeScreen, closeSheet, forms, inputs, openScreen, openSheet, registerScreen, registerSheet, renderScreen, renderSheet, stepper, toast, ui, type Layer, $ } from '../ui/app';
import { libList, pickerOf } from './workout';
import { startWorkout } from './player';

interface Builder extends Layer {
  w: Workout;
  isNew: boolean;
  open: string | null;
  dirty: boolean;
  quick?: { minutes: number; area: Area; focus: Focus };
}
const B = (): Builder => ui.screen as Builder;

export function openBuilder(o: { area?: Area; workout?: Workout; isNew?: boolean; quick?: Builder['quick'] }): void {
  const w = o.workout ? structuredClone(o.workout) : newWorkout(o.area ?? ui.area);
  const isNew = o.isNew ?? !o.workout;
  openScreen({ name: 'builder', w, isNew, open: null, dirty: !!o.quick, quick: o.quick });
  if (isNew && !w.items.length) openPicker();
}

/** One group spanning every item = "circuit mode" */
const isCircuit = (w: Workout): boolean => w.items.length > 1 && !!w.items[0].group && w.items.every(i => i.group === w.items[0].group);

/* ---------- Screen ---------- */
registerScreen('builder', l => {
  const b = l as Builder, w = b.w;
  const bl = blocks(w.items);
  const circuit = isCircuit(w);
  return html`<div data-screen-class="scr-builder">
    <div class="bar">
      <button class="bar-btn" data-act="close-screen">Cancel</button>
      <span class="bar-title">${b.isNew ? 'New workout' : 'Edit workout'}</span>
      <button class="bar-btn strong" data-act="b-save">Save</button>
    </div>
    <div class="scr-body">
      <input class="name-in" placeholder="Name this workout" value="${w.name}" data-input="b-name" data-enter-blur aria-label="Workout name" maxlength="60" autocomplete="off">
      <div class="seg seg-sm b-area">${AREAS.map(a => html`<button class="${w.area === a ? 'on' : ''}" data-act="b-area" data-area="${a}">${AREA_LABEL[a]}</button>`)}</div>

      ${w.items.length ? html`<p class="b-sum muted">${plural(w.items.length, 'exercise')} · about ${fmtDur(estimate(w))}
        ${b.quick ? html`<button class="link-btn" data-act="b-shuffle">${icon('swap')} Shuffle</button>` : ''}</p>` : ''}
      <ul class="bitems">${w.items.map((it, i) => itemRow(it, i, bl[i], b, circuit))}</ul>
      <button class="btn plain block add-btn" data-act="b-add">${icon('plus')} Add exercises</button>
      ${w.items.length > 1 ? html`<p class="hint">Drag ${icon('grip')} to reorder · swipe left to remove</p>` : ''}

      ${w.items.length ? html`<h2 class="label">Workout settings</h2>
      <div class="row"><span>Rest between sets<small class="muted">${circuit ? 'Between rounds' : 'Unless an exercise has its own'}</small></span>${stepper(fmtSecs(w.rest), 'rest', 'b-rest')}</div>
      ${w.items.length > 1 ? html`<div class="row"><span>Circuit<small class="muted">Do every exercise back to back, then rest</small></span>
        <button class="switch ${circuit ? 'on' : ''}" role="switch" aria-checked="${circuit}" data-act="b-circuit" aria-label="Circuit"><i></i></button></div>` : ''}
      ${circuit ? html`<div class="row"><span>Rounds</span>${stepper(w.items[0].sets, 'rounds', 'b-rounds')}</div>` : ''}` : ''}
    </div>
    <div class="foot">
      <button class="btn primary lg" data-act="b-save" data-start="1" ${w.items.length ? '' : 'disabled'}>${icon('play')} Save &amp; start</button>
    </div>
  </div>`;
}, () => confirmLeave());

function itemRow(it: Item, i: number, bl: ReturnType<typeof blocks>[number], b: Builder, circuit: boolean): Html {
  const e = getEx(it.exId), open = b.open === it.id;
  const linked = !!it.group && b.w.items[i + 1]?.group === it.group;
  const cls = [bl.label ? 'grp' : '', bl.label && bl.start ? 'g-start' : '', bl.label && bl.end ? 'g-end' : '', open ? 'open' : ''].join(' ');
  return html`<li class="bitem ${cls}" data-id="${it.id}">
    ${bl.label && bl.start ? html`<p class="g-label">${circuit ? `Circuit · ${it.sets} rounds` : bl.label}</p>` : ''}
    <div class="bitem-card">
      <div class="bitem-top">
        <span class="grip" data-drag aria-hidden="true">${icon('grip')}</span>
        <button class="bitem-main" data-act="b-open" data-id="${it.id}" aria-expanded="${open}">
          <b>${e.name}</b><small>${itemText(it)}${it.rest !== null && !it.group ? ` · rest ${fmtSecs(it.rest)}` : ''}</small>
        </button>
        <span class="chev">${icon(open ? 'up' : 'down')}</span>
      </div>
      ${open ? editor(it, e, b, linked, circuit) : ''}
    </div>
    <div class="swipe-bg" aria-hidden="true">${icon('trash')}</div>
  </li>`;
}

function editor(it: Item, e: Exercise, b: Builder, linked: boolean, circuit: boolean): Html {
  const k = itemKind(it), d = { id: it.id };
  const s = (f: string, v: string | number, label: string): Html => stepper(v, label, 'b-step', { ...d, f });
  const last = b.w.items[b.w.items.length - 1].id === it.id;
  return html`<div class="editor">
    ${e.type === 'reps' || e.type === 'weight' ? html`<div class="seg seg-sm"><button class="${!it.timed ? 'on' : ''}" data-act="b-timed" data-id="${it.id}" data-v="0">Reps</button><button class="${it.timed ? 'on' : ''}" data-act="b-timed" data-id="${it.id}" data-v="1">Timed</button></div>` : ''}
    <div class="steppers">
      ${k === 'climb' ? html`<p class="muted">You’ll log each climb as you go.</p>` : html`
        ${circuit ? '' : s('sets', it.sets, 'sets')}
        ${k === 'reps' || k === 'weight' ? s('reps', it.reps, e.unilateral ? 'reps/side' : 'reps') : ''}
        ${k === 'time' ? s('secs', fmtSecs(it.secs), e.unilateral ? 'per side' : 'time') : ''}
        ${k === 'interval' ? html`${s('reps', it.reps, 'hangs')}${s('work', `${it.work}s`, 'hang')}${s('off', `${it.off}s`, 'rest')}` : ''}
        ${k === 'weight' ? s('weight', it.weight || '–', state.settings.units) : ''}
        ${!it.group || circuit ? s('rest', it.rest === null ? 'auto' : fmtSecs(it.rest), circuit ? 'rest after' : 'rest') : ''}`}
    </div>
    <div class="ed-actions">
      ${!last && !circuit ? html`<button class="${linked ? 'on' : ''}" data-act="b-link" data-id="${it.id}" aria-pressed="${linked}">${icon('link')}<span>${linked ? 'Linked' : 'Superset with next'}</span></button>` : ''}
      <button data-act="ex-sheet" data-id="${it.exId}">${icon('info')}<span>How to</span></button>
      <button class="danger" data-act="b-remove" data-id="${it.id}">${icon('trash')}<span>Remove</span></button>
    </div>
  </div>`;
}

/* ---------- Picker ---------- */
interface Picker extends Layer { area: Area; q: string; group: string; sel: string[]; equipOnly: boolean }
function openPicker(): void {
  openSheet({ name: 'picker', area: B().w.area, q: '', group: 'all', sel: [], equipOnly: B().w.area === 'home' });
}
const pickerList = (p: Picker): Html => html`${libList(findExercises({ area: p.area, q: p.q, group: p.group, equipOnly: p.equipOnly }), p.area, p.sel)}
  <button class="btn ghost block" data-act="custom-open">${icon('plus')} Make your own exercise</button>`;

registerSheet('picker', l => {
  const p = l as Picker;
  return html`<div class="sheet-head picker-head">
      <h2 class="sheet-title">Add exercises</h2>
      <button class="btn primary sm" data-act="pick-done">${p.sel.length ? `Add ${p.sel.length}` : 'Done'}</button>
    </div>
    <label class="search">${icon('search')}<input type="search" placeholder="Search" value="${p.q}" data-input="pick-q" data-enter-blur aria-label="Search exercises" enterkeyhint="search"></label>
    <div class="chips pick-chips">
      <button class="chip ${p.group === 'all' ? 'on' : ''}" data-act="pick-group" data-g="all">All</button>
      ${groupsFor(p.area).map(g => html`<button class="chip ${p.group === g ? 'on' : ''}" data-act="pick-group" data-g="${g}">${GROUP_LABEL[g]}</button>`)}
      ${p.area === 'home' ? html`<button class="chip ${p.equipOnly ? 'on' : ''}" data-act="pick-equip" aria-pressed="${p.equipOnly}">My equipment</button>` : ''}
    </div>
    <div class="js-pick">${pickerList(p)}</div>`;
});

/* ---------- Custom exercise ---------- */
const TYPES: [ExType, string][] = [['reps', 'Reps'], ['weight', 'Weight × reps'], ['time', 'Timed']];
registerSheet('custom', l => html`<button class="back-link" data-act="sheet-back">${icon('left')} Back</button>
  <h2 class="sheet-title">Your own exercise</h2>
  <form data-form="custom" autocomplete="off">
    <label class="field"><small>Name</small><input class="in" name="name" required maxlength="50" placeholder="e.g. Backpack rows"></label>
    <p class="label">Muscle group</p>
    <div class="chips wrap">${groupsFor(l.area as Area).map((g, i) => html`<label class="chip radio"><input type="radio" name="group" value="${g}" ${i === 0 ? 'checked' : ''}>${GROUP_LABEL[g]}</label>`)}</div>
    <p class="label">Count it by</p>
    <div class="chips wrap">${TYPES.map(([t, lab], i) => html`<label class="chip radio"><input type="radio" name="type" value="${t}" ${i === (l.area === 'gym' ? 1 : 0) ? 'checked' : ''}>${lab}</label>`)}</div>
    <label class="field"><small>Tips (optional, one per line)</small><textarea class="in" name="tips" rows="3"></textarea></label>
    <button class="btn primary block lg">Save &amp; add</button>
  </form>`);

/* ---------- Pointer gestures: drag to reorder, swipe to remove ---------- */
let gesture: { kind: 'drag' | 'swipe' | 'maybe'; li: HTMLElement; id: string; x0: number; y0: number; dy: number; dx: number; pid: number; tops: number[]; h: number; from: number } | null = null;
let swallowClick = false;

function bindGestures(): void {
  document.addEventListener('pointerdown', e => {
    if (ui.screen?.name !== 'builder' || ui.sheet) return;
    const t = e.target as HTMLElement;
    const li = t.closest<HTMLElement>('.bitem');
    if (!li || t.closest('.editor')) return;
    const items = [...document.querySelectorAll<HTMLElement>('#screen .bitem')];
    const base = { li, id: li.dataset.id!, x0: e.clientX, y0: e.clientY, dx: 0, dy: 0, pid: e.pointerId, tops: items.map(x => x.offsetTop), h: li.offsetHeight, from: items.indexOf(li) };
    if (t.closest('[data-drag]')) {
      gesture = { kind: 'drag', ...base };
      li.setPointerCapture(e.pointerId);
      li.classList.add('dragging');
      vibrate(8);
    } else gesture = { kind: 'maybe', ...base };
  });
  document.addEventListener('pointermove', e => {
    const g = gesture;
    if (!g || e.pointerId !== g.pid) return;
    g.dx = e.clientX - g.x0; g.dy = e.clientY - g.y0;
    if (g.kind === 'maybe') {
      if (Math.abs(g.dy) > 10) { gesture = null; return; }
      if (g.dx < -12 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5) { g.kind = 'swipe'; g.li.setPointerCapture(g.pid); g.li.classList.add('swiping'); }
      else return;
    }
    if (g.kind === 'swipe') {
      g.li.style.setProperty('--sx', `${Math.min(0, g.dx)}px`);
      g.li.classList.toggle('will-remove', g.dx < -g.li.offsetWidth * 0.35);
    } else {
      e.preventDefault();
      g.li.style.setProperty('--dy', `${g.dy}px`);
      const to = target(g);
      document.querySelectorAll<HTMLElement>('#screen .bitem').forEach((x, i) => {
        if (x === g.li) return;
        const shift = g.from < to && i > g.from && i <= to ? -g.h : g.from > to && i >= to && i < g.from ? g.h : 0;
        x.style.setProperty('--dy', `${shift}px`);
      });
    }
  }, { passive: false });
  const end = (e: PointerEvent): void => {
    const g = gesture;
    if (!g || e.pointerId !== g.pid) return;
    gesture = null;
    if (g.kind === 'maybe') return;
    swallowClick = true;
    setTimeout(() => { swallowClick = false; }, 0);
    const w = B().w;
    if (g.kind === 'swipe') {
      if (g.dx < -g.li.offsetWidth * 0.35 && e.type === 'pointerup') { removeItem(g.id); return; }
      g.li.classList.remove('swiping', 'will-remove');
      g.li.style.removeProperty('--sx');
      return;
    }
    const to = target(g);
    if (to !== g.from) {
      const [it] = w.items.splice(g.from, 1);
      w.items.splice(to, 0, it);
      // Moving an exercise out of its superset unlinks it; dropping inside one joins it.
      const prev = w.items[to - 1], next = w.items[to + 1];
      it.group = prev?.group && prev.group === next?.group ? prev.group : null;
      tidyGroups(w.items);
      changed();
      vibrate(8);
    }
    renderScreen();
  };
  document.addEventListener('pointerup', end);
  document.addEventListener('pointercancel', end);
  document.addEventListener('click', e => { if (swallowClick) { e.stopPropagation(); e.preventDefault(); } }, true);
}
function target(g: NonNullable<typeof gesture>): number {
  const y = g.tops[g.from] + g.dy + g.h / 2;
  let to = 0;
  for (let i = 0; i < g.tops.length; i++) if (i !== g.from && y > g.tops[i] + g.h / 2) to++;
  return clamp(to, 0, g.tops.length - 1);
}
bindGestures();

/* ---------- Changes ---------- */
function changed(): void { B().dirty = true; }
function update(fn: (w: Workout) => void): void { fn(B().w); changed(); renderScreen(); }
const itemById = (id?: string): Item => B().w.items.find(x => x.id === id)!;

function removeItem(id: string): void {
  const w = B().w, i = w.items.findIndex(x => x.id === id);
  if (i < 0) return;
  const before = structuredClone(w.items);
  const [it] = w.items.splice(i, 1);
  tidyGroups(w.items);
  changed();
  renderScreen();
  vibrate(10);
  toast(`Removed ${getEx(it.exId).name}`, () => { if (ui.screen?.name === 'builder') { B().w.items = before; renderScreen(); } });
}

function addItems(ids: string[]): void {
  const w = B().w;
  const circuit = isCircuit(w);
  for (const id of ids) {
    const it = makeItem(id);
    if (circuit) { it.group = w.items[0].group; it.sets = w.items[0].sets; }
    w.items.push(it);
  }
  changed();
}

const STEP: Record<string, number> = { sets: 1, reps: 1, work: 1, off: 1 };
const LIMIT: Record<string, [number, number]> = { sets: [1, 20], reps: [1, 300], secs: [5, 1800], work: [3, 60], off: [1, 120], weight: [0, 999], rest: [0, 600] };

actions({
  'b-open'(el) { const b = B(); b.open = b.open === el.dataset.id ? null : el.dataset.id!; renderScreen(); },
  'b-area'(el) {
    const a = el.dataset.area as Area;
    update(w => { w.area = a; if (!w.items.length || w.rest === state.settings.rest[w.area]) w.rest = state.settings.rest[a]; });
  },
  'b-add'() { openPicker(); },
  'b-step'(el) {
    const it = itemById(el.dataset.id), f = el.dataset.f as keyof typeof LIMIT, d = Number(el.dataset.d);
    const w = B().w;
    let v: number;
    if (f === 'rest') { const cur = it.rest ?? w.rest; v = cur + d * 15; }
    else if (f === 'secs') { const step = it.secs >= 120 || (it.secs === 60 && d > 0) ? 30 : it.secs > 60 || (it.secs === 60 && d < 0) ? 15 : 5; v = it.secs + d * (it.secs > 60 && d < 0 && it.secs <= 120 ? 15 : step); }
    else if (f === 'weight') { const step = state.settings.units === 'lb' ? 5 : 2.5; v = Math.round((it.weight + d * step) / step) * step; }
    else v = ((it as unknown as Record<string, number>)[f]) + d * STEP[f];
    const [lo, hi] = LIMIT[f];
    v = clamp(v, lo, hi);
    update(() => { (it as unknown as Record<string, number>)[f] = v; });
  },
  'b-timed'(el) {
    const it = itemById(el.dataset.id), on = el.dataset.v === '1';
    update(() => { it.timed = on; if (on && it.secs < 20) it.secs = 40; });
  },
  'b-link'(el) {
    update(w => {
      const i = w.items.findIndex(x => x.id === el.dataset.id), it = w.items[i], next = w.items[i + 1];
      if (!next) return;
      if (it.group && it.group === next.group) {
        // unlink: everything after this one in the group gets a new group
        const old = it.group, ng = uid();
        for (let j = i + 1; j < w.items.length && w.items[j].group === old; j++) w.items[j].group = ng;
      } else {
        const g = it.group ?? uid();
        const og = next.group;
        for (let j = i + 1; j < w.items.length && (j === i + 1 || (og && w.items[j].group === og)); j++) w.items[j].group = g;
        it.group = g;
        // sets in a superset are rounds: line them up
        const rounds = Math.max(...w.items.filter(x => x.group === g).map(x => x.sets));
        w.items.filter(x => x.group === g).forEach(x => { x.sets = rounds; });
      }
      tidyGroups(w.items);
    });
  },
  'b-remove'(el) { removeItem(el.dataset.id!); },
  'b-rest'(el) { update(w => { w.rest = clamp(w.rest + Number(el.dataset.d) * 15, 0, 600); }); },
  'b-circuit'() {
    update(w => {
      if (isCircuit(w)) { w.items.forEach(i => { i.group = null; }); return; }
      const g = uid(), rounds = Math.max(...w.items.map(i => i.sets));
      w.items.forEach(i => { i.group = g; i.sets = rounds; });
    });
  },
  'b-rounds'(el) { update(w => { const r = clamp(w.items[0].sets + Number(el.dataset.d), 1, 20); w.items.forEach(i => { i.sets = r; }); }); },
  'b-shuffle'() {
    const b = B();
    if (!b.quick) return;
    const name = b.w.name;
    const nw = quickBuild(b.quick);
    b.w = { ...nw, id: b.w.id, name };
    b.open = null;
    renderScreen();
  },
  'b-save'(el) {
    const b = B(), w = b.w;
    if (!w.items.length) { toast('Add at least one exercise'); return; }
    if (!w.name.trim()) w.name = `${AREA_LABEL[w.area]} · ${dayLabel(dayKey())}`;
    w.name = w.name.trim();
    tidyGroups(w.items);
    saveWorkout(w);
    ui.area = w.area;
    closeScreen(true);
    if (el.dataset.start) startWorkout(w, w.id);
    else toast(`Saved ${w.name}`);
  },
  pick(el) {
    const p = pickerOf(ui.sheet) as Picker;
    const id = el.dataset.id!;
    p.sel = p.sel.includes(id) ? p.sel.filter(x => x !== id) : [...p.sel, id];
    if (el.dataset.fromSheet) { openSheet(p); return; }
    const li = el.closest('li')!;
    li.classList.toggle('on', p.sel.includes(id));
    el.setAttribute('aria-pressed', String(p.sel.includes(id)));
    const btn = $('[data-act="pick-done"]');
    if (btn) btn.textContent = p.sel.length ? `Add ${p.sel.length}` : 'Done';
  },
  'pick-group'(el) { (ui.sheet as Picker).group = el.dataset.g!; renderSheet(true); },
  'pick-equip'() { const p = ui.sheet as Picker; p.equipOnly = !p.equipOnly; renderSheet(true); },
  'pick-done'() {
    const p = ui.sheet as Picker;
    if (p.sel.length) addItems(p.sel);
    closeSheet();
  },
  'custom-open'() { openSheet({ name: 'custom', area: (ui.sheet as Picker).area, back: ui.sheet }); },
});

forms({
  custom(_f, d) {
    const back = ui.sheet?.back as Picker;
    const type = d.type as ExType;
    const e: Exercise = {
      id: `c-${uid()}`, name: d.name.trim(), areas: [back.area], group: d.group, muscles: [GROUP_LABEL[d.group].toLowerCase()],
      level: 1, type, equip: [], gear: type === 'weight' ? 'dumbbell' : undefined, sets: 3, reps: 10, secs: 30, work: 7, off: 3,
      tips: d.tips.split('\n').map(s => s.trim()).filter(Boolean), custom: true,
    };
    if (!e.name) return;
    saveCustomExercise(e);
    back.sel = [...back.sel, e.id];
    back.group = 'all'; back.q = '';
    openSheet(back);
    toast(`Made ${e.name}`);
  },
});

inputs({
  'b-name'(el) { B().w.name = (el as HTMLInputElement).value; changed(); },
  'pick-q'(el) {
    const p = ui.sheet as Picker;
    p.q = (el as HTMLInputElement).value;
    const box = $('.js-pick');
    if (box) box.innerHTML = pickerList(p).s;
  },
});

/* Leaving with unsaved changes asks first. */
export function confirmLeave(): boolean {
  const b = B();
  if (!b.dirty) return true;
  ask(b.isNew ? 'Discard this workout?' : 'Discard your changes?', '', [
    { label: 'Discard', style: 'danger', run: () => closeScreen(true) },
    { label: 'Keep editing' },
  ]);
  return false;
}
