/* Workout player: one set at a time, rest and hold timers, logging what you
   actually did, the climb log, and the finish screen. The session in progress
   is saved on every change, so a reload or a closed app never loses it. */
import { GROUP_LABEL } from '../data/exercises';
import { beep, cancelTimer, keepAwake, scheduleTimer, vibrate } from '../lib/feedback';
import { html, type Html } from '../lib/html';
import { icon } from '../lib/icons';
import { clamp, fmtClock, fmtDur, fmtInt, fmtSecs, plural, uid } from '../lib/util';
import { findExercises, getEx, itemKind } from '../library';
import { intervalPhase, lastTime, newActive, nextTodo, STYLES, suggestWeight, toSession, totals, V_GRADES } from '../session';
import { deleteProject, saveActive, saveProject, saveSession, state } from '../store';
import type { Active, Climb, ClimbResult, Project, Session, Step, Workout } from '../types';
import { actions, ask, closeScreen, closeSheet, forms, openScreen, openSheet, registerScreen, registerSheet, renderScreen, renderSheet, toast, ui, $ } from '../ui/app';

const A = (): Active => state.active!;
const cur = (): Step | undefined => state.active?.steps[state.active.pos];
const save = (): void => saveActive();

/* ---------- Start / resume ---------- */
export function startWorkout(w: Workout, workoutId: string | null): void {
  if (!w.items.length) { toast('This workout has no exercises yet'); return; }
  if (state.active) {
    ask(`${state.active.name} is still going`, 'Pick up where you left off, or throw it away and start this one.', [
      { label: 'Resume it', style: 'primary', run: () => resume() },
      { label: `Discard it, start ${w.name}`, style: 'danger', run: () => { state.active = null; begin(w, workoutId); } },
      { label: 'Cancel' },
    ]);
    return;
  }
  begin(w, workoutId);
}
function begin(w: Workout, workoutId: string | null): void {
  state.active = newActive(w, workoutId, state.sessions);
  save();
  resume();
}
export function resume(): void {
  if (!state.active) return;
  ui.sheet = null;
  openScreen({ name: 'player' });
  void keepAwake(true);
  rescheduleSounds();
  startTicker();
}

/* ---------- Timers (all derived from timestamps, so they stay right when the screen sleeps) ---------- */
let ticker = 0;
function startTicker(): void { clearInterval(ticker); ticker = window.setInterval(tick, 200); }
function stopTicker(): void { clearInterval(ticker); ticker = 0; }

const elapsed = (a: Active): number => {
  const t = a.timer;
  if (!t) return 0;
  return t.pausedAt !== undefined ? t.pausedAt : (Date.now() - t.start) / 1000;
};
const setText = (sel: string, t: string): void => { const el = $(sel); if (el && el.textContent !== t) el.textContent = t; };
const setRing = (frac: number): void => { const r = $('.js-ring'); if (r) { r.style.strokeDashoffset = String(ringLen * (1 - frac)); r.style.opacity = frac > 0.004 ? '1' : '0'; } };

function tick(): void {
  const a = state.active;
  if (!a || ui.screen?.name !== 'player') return;
  setText('.js-elapsed', fmtClock((Date.now() - a.startedAt) / 1000));
  if (a.restEnd) {
    const left = (a.restEnd - Date.now()) / 1000;
    if (left <= 0) { endRest(true); return; }
    setText('.js-rest', fmtClock(left));
    setRing(1 - left / Math.max(1, a.restTotal));
    return;
  }
  const s = cur();
  if (!s || !a.timer || a.timer.step !== a.pos || a.timer.pausedAt !== undefined) return;
  const e = elapsed(a);
  if (s.kind === 'time') {
    const left = s.target.secs - e;
    if (left <= 0) { s.actual.secs = s.target.secs; complete(); return; }
    setText('.js-count', fmtClock(left));
    setRing(1 - left / s.target.secs);
  } else if (s.kind === 'interval') {
    const p = intervalPhase(e, s.target.reps, s.target.work, s.target.off);
    if (p.done) { complete(); return; }
    if ($('.js-phase')?.dataset.k !== `${p.rep}${p.hang}`) { renderScreen(); return; }
    setText('.js-count', String(Math.ceil(p.left)));
  }
}

/** Sounds are queued on the audio clock so they land on time even when the page is throttled. */
function rescheduleSounds(): void {
  const a = state.active;
  cancelTimer('rest'); cancelTimer('hold');
  for (let i = 0; i < 80; i++) cancelTimer(`iv${i}`);
  if (!a) return;
  if (a.restEnd) { scheduleTimer('rest', a.restEnd); return; }
  const s = cur();
  if (!s || !a.timer || a.timer.pausedAt !== undefined || a.timer.step !== a.pos) return;
  if (s.kind === 'time') scheduleTimer('hold', a.timer.start + s.target.secs * 1000);
  if (s.kind === 'interval') {
    const { reps, work, off } = s.target;
    let t = a.timer.start, k = 0;
    for (let r = 0; r < reps && k < 78; r++) {
      t += work * 1000; scheduleTimer(`iv${k++}`, t, r === reps - 1);
      if (r < reps - 1) { t += off * 1000; scheduleTimer(`iv${k++}`, t, true); }
    }
  }
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && ui.screen?.name === 'player') tick(); });

/* ---------- Moving through the workout ---------- */
function complete(): void {
  const a = A(), s = cur();
  if (!s) return;
  s.status = 'done';
  s.at = Date.now();
  a.timer = null;
  vibrate([30, 40, 30]);
  advance(s.rest);
}
function advance(rest: number): void {
  const a = A();
  const next = nextTodo(a.steps, a.pos);
  if (next < 0) { finish(); return; }
  a.pos = next;
  if (rest > 0) { a.restEnd = Date.now() + rest * 1000; a.restTotal = rest; } else a.restEnd = null;
  save();
  rescheduleSounds();
  renderScreen();
}
function endRest(byTimer: boolean): void {
  A().restEnd = null;
  save();
  if (byTimer) vibrate([60, 60, 60]); else cancelTimer('rest');
  renderScreen();
}

function finish(): void {
  const a = A();
  const s = toSession(a, state.sessions.slice(), state.settings.bodyweight);
  state.active = null;
  save();
  stopTicker();
  rescheduleSounds();
  void keepAwake(false);
  if (!s.steps.some(x => x.status === 'done') && !s.climbs.length) { closeScreen(true); toast('Nothing logged, so nothing saved'); return; }
  saveSession(s);
  beep('done');
  openScreen({ name: 'finish', id: s.id });
}

/* ---------- Player screen ---------- */
const R = 108, ringLen = 2 * Math.PI * R;
const ring = (frac: number, inner: Html): Html => html`<div class="ring-wrap">
  <svg class="ring" viewBox="0 0 240 240" aria-hidden="true"><circle cx="120" cy="120" r="${R}" class="ring-bg"/><circle cx="120" cy="120" r="${R}" class="ring-fg js-ring" style="stroke-dasharray:${ringLen};stroke-dashoffset:${ringLen * (1 - frac)};opacity:${frac > 0.004 ? 1 : 0}"/></svg>
  <div class="ring-in">${inner}</div></div>`;

registerScreen('player', () => {
  const a = state.active;
  if (!a) return html`<div></div>`;
  const s = cur()!;
  const done = a.steps.filter(x => x.status !== 'todo').length;
  const resting = !!a.restEnd;
  return html`<div data-screen-class="scr-player${resting ? ' resting' : ''}">
    <div class="bar">
      <button class="bar-btn" data-act="p-close" aria-label="End workout">${icon('x')}</button>
      <span class="bar-title num js-elapsed">${fmtClock((Date.now() - a.startedAt) / 1000)}</span>
      <button class="bar-btn" data-act="p-overview" aria-label="All exercises">${icon('list')}</button>
    </div>
    <div class="pbar" role="progressbar" aria-label="Sets done" aria-valuemin="0" aria-valuemax="${a.steps.length}" aria-valuenow="${done}"><i style="width:${(done / a.steps.length) * 100}%"></i></div>
    ${resting ? restView(a) : stepView(a, s)}
  </div>`;
}, () => { askEnd(); return false; });

function targetText(s: Step): string {
  const e = getEx(s.exId), u = state.settings.units, side = e.unilateral ? ' each side' : '';
  const set = s.block ? `Round ${s.round}/${s.rounds}` : `Set ${s.set}/${s.sets}`;
  switch (s.kind) {
    case 'reps': return `${set} · ${s.actual.reps} reps${side}`;
    case 'weight': return `${set} · ${s.actual.reps} × ${s.actual.weight || '–'} ${u}`;
    case 'time': return `${set} · ${fmtSecs(s.target.secs)}${side}`;
    case 'interval': return `${set} · ${s.target.reps} × ${s.target.work}s on / ${s.target.off}s off`;
    default: return 'Log your climbs';
  }
}
function upNext(a: Active): Html {
  const i = a.restEnd ? a.pos : nextTodo(a.steps, a.pos);
  if (i < 0 || (!a.restEnd && i === a.pos)) return html`<p class="up-next"><small>Up next</small><b>Finish</b></p>`;
  const n = a.steps[i];
  return html`<p class="up-next"><small>${a.restEnd ? 'Next' : 'Up next'}</small><b>${getEx(n.exId).name}</b><em>${targetText(n)}</em></p>`;
}

function restView(a: Active): Html {
  const left = Math.max(0, (a.restEnd! - Date.now()) / 1000);
  return html`<div class="pbody rest-body">
    <p class="p-eyebrow">Rest</p>
    ${ring(1 - left / Math.max(1, a.restTotal), html`<b class="big-time num js-rest">${fmtClock(left)}</b>`)}
    <div class="rest-btns">
      <button class="btn plain" data-act="p-rest" data-d="-15">−15s</button>
      <button class="btn plain" data-act="p-rest" data-d="15">+15s</button>
    </div>
    ${upNext(a)}
    <div class="pfoot"><button class="btn primary lg block" data-act="p-skip-rest">${icon('skip')} Skip rest</button></div>
  </div>`;
}

function stepView(a: Active, s: Step): Html {
  const e = getEx(s.exId);
  const head = html`<div class="p-head">
    <p class="p-eyebrow">${s.kind === 'climb' ? GROUP_LABEL.climbing : s.block ? `${s.block} · round ${s.round} of ${s.rounds}` : `Set ${s.set} of ${s.sets}`}</p>
    <h1 class="p-name">${e.name}</h1>
    <div class="p-tools">
      <button data-act="ex-sheet" data-id="${e.id}">${icon('info')} How to</button>
      ${s.kind !== 'climb' ? html`<button data-act="p-swap">${icon('swap')} Swap</button>` : ''}
      <button data-act="p-skip">${icon('skip')} Skip</button>
    </div>
  </div>`;
  if (s.kind === 'climb') return html`<div class="pbody">${head}${climbView(a)}</div>`;
  return html`<div class="pbody">${head}
    <div class="p-main">${s.kind === 'reps' ? bigStep(s.actual.reps, e.unilateral ? 'reps each side' : 'reps', 'reps')
      : s.kind === 'weight' ? html`<div class="two-steps">${bigStep(s.actual.weight || 0, state.settings.units, 'weight')}${bigStep(s.actual.reps, 'reps', 'reps')}</div>`
      : s.kind === 'time' ? timeView(a, s) : intervalView(a, s)}</div>
    ${s.kind === 'reps' || s.kind === 'weight' ? lastLine(s) : ''}
    ${upNext(a)}
    <div class="pfoot">${footFor(a, s)}</div>
  </div>`;
}

function lastLine(s: Step): Html {
  const last = lastTime(s.exId, state.sessions);
  if (!last) return html``;
  const u = state.settings.units;
  const t = last.map(x => (s.kind === 'weight' ? `${x.reps}×${x.weight}` : String(x.reps))).join(' · ');
  const sug = s.kind === 'weight' ? suggestWeight(s.exId, state.sessions, state.settings.units) : null;
  return html`<p class="last-time"><small>Last time</small><span>${t}${s.kind === 'weight' ? ` ${u}` : ' reps'}</span>
    ${sug && sug > s.actual.weight ? html`<button class="sug" data-act="p-sug" data-v="${sug}">${icon('up')} Try ${sug} ${u}</button>` : ''}</p>`;
}

const bigStep = (v: string | number, unit: string, f: string): Html => html`<div class="big-step">
  <button data-act="p-adj" data-f="${f}" data-d="-1" aria-label="Less ${unit}">${icon('minus')}</button>
  <span><b class="num">${v}</b><small>${unit}</small></span>
  <button data-act="p-adj" data-f="${f}" data-d="1" aria-label="More ${unit}">${icon('plus')}</button></div>`;

function timeView(a: Active, s: Step): Html {
  const running = a.timer?.step === a.pos;
  const left = running ? Math.max(0, s.target.secs - elapsed(a)) : s.target.secs;
  const paused = running && a.timer?.pausedAt !== undefined;
  return html`${ring(running ? 1 - left / s.target.secs : 0, html`<b class="big-time num js-count">${fmtClock(left)}</b><small>${paused ? 'paused' : getEx(s.exId).unilateral ? 'each side' : 'hold'}</small>`)}
    ${!running ? html`<div class="time-adj"><button class="chip" data-act="p-adj" data-f="secs" data-d="-1">−5s</button><button class="chip" data-act="p-adj" data-f="secs" data-d="1">+5s</button></div>` : ''}`;
}
function intervalView(a: Active, s: Step): Html {
  const running = a.timer?.step === a.pos;
  const p = running ? intervalPhase(elapsed(a), s.target.reps, s.target.work, s.target.off) : { rep: 1, hang: true, left: s.target.work, done: false };
  return html`<div class="phase js-phase ${running ? (p.hang ? 'hang' : 'off') : ''}" data-k="${p.rep}${p.hang}">
    <p class="phase-l">${running ? (p.hang ? 'Hang' : 'Rest') : `${s.target.work}s on · ${s.target.off}s off`}</p>
    <b class="big-time num js-count">${Math.ceil(p.left)}</b>
    <p class="phase-r">Rep ${p.rep} of ${s.target.reps}</p></div>`;
}

function footFor(a: Active, s: Step): Html {
  if (s.kind === 'time' || s.kind === 'interval') {
    if (a.timer?.step !== a.pos) return html`<button class="btn plain" data-act="p-done">${icon('check')} Done</button><button class="btn primary lg" data-act="p-go">${icon('play')} Start</button>`;
    const paused = a.timer.pausedAt !== undefined;
    return html`<button class="btn plain" data-act="p-pause">${icon(paused ? 'play' : 'pause')} ${paused ? 'Resume' : 'Pause'}</button><button class="btn primary lg" data-act="p-done">${icon('check')} Done</button>`;
  }
  return html`<button class="btn primary lg block" data-act="p-done">${icon('check')} Done</button>`;
}

/* ---------- Climbing log ---------- */
const draft = { grade: '', styles: [] as string[], attempts: 1 };
const grades = (): string[] => (state.settings.gradeSystem === 'colour' ? state.settings.colours : V_GRADES);

function climbView(a: Active): Html {
  const gs = grades();
  if (!gs.includes(draft.grade)) draft.grade = gs[Math.min(3, gs.length - 1)];
  const projects = state.projects.filter(p => p.status === 'active');
  const sends = a.climbs.filter(c => c.result !== 'project').length;
  return html`<div class="climb">
    <div class="seg seg-sm"><button class="${a.location === 'gym' ? 'on' : ''}" data-act="c-loc" data-v="gym">Gym</button><button class="${a.location === 'outdoor' ? 'on' : ''}" data-act="c-loc" data-v="outdoor">Outdoor</button></div>
    <p class="label">Grade</p>
    <div class="grades ${gs === V_GRADES ? '' : 'colours'}">${gs.map(g => html`<button class="${draft.grade === g ? 'on' : ''}" data-act="c-grade" data-v="${g}">${g}</button>`)}</div>
    <p class="label">Style</p>
    <div class="chips">${STYLES.map(st => html`<button class="chip ${draft.styles.includes(st) ? 'on' : ''}" data-act="c-style" data-v="${st}">${st}</button>`)}</div>
    <div class="row att"><span>Attempts</span><div class="stepper"><button data-act="c-att" data-d="-1" aria-label="Fewer attempts">${icon('minus')}</button><span class="stepper-v"><b>${draft.attempts}</b><small>${draft.attempts === 1 ? 'try' : 'tries'}</small></span><button data-act="c-att" data-d="1" aria-label="More attempts">${icon('plus')}</button></div></div>
    <div class="results">
      <button data-act="c-log" data-v="flash" ${draft.attempts > 1 ? 'disabled' : ''}><b>Flash</b><small>first go</small></button>
      <button class="primary" data-act="c-log" data-v="send"><b>Send</b><small>topped it</small></button>
      <button data-act="c-log" data-v="project"><b>Project</b><small>not yet</small></button>
    </div>
    ${projects.length ? html`<p class="label">Your projects</p><div class="chips">${projects.map(p => html`<button class="chip proj" data-act="proj-sheet" data-id="${p.id}"><b>${p.grade}</b> ${p.name} · ${p.attempts}×</button>`)}</div>` : ''}
    ${a.climbs.length ? html`<p class="label">This session · ${plural(sends, 'send')}</p>${climbList(a.climbs.slice().reverse(), true)}` : ''}
    <div class="pfoot"><button class="btn primary lg block" data-act="p-done">${icon('check')} Finish climbing</button></div>
  </div>`;
}
const climbList = (cs: Climb[], del = false): Html => html`<ul class="climbs">${cs.map(c => html`<li><b class="g">${c.grade}</b><span>${c.styles.join(', ') || '–'}<small>${plural(c.attempts, 'try', 'tries')}</small></span><em class="res ${c.result}">${c.result}</em>
  ${del ? html`<button class="icon-btn" data-act="c-del" data-id="${c.id}" aria-label="Delete">${icon('x')}</button>` : ''}</li>`)}</ul>`;

function logClimb(result: ClimbResult, projectId?: string, grade = draft.grade, attempts = draft.attempts, styles = draft.styles): Climb {
  const c: Climb = { id: uid(), grade, system: state.settings.gradeSystem, styles: [...styles], attempts: result === 'flash' ? 1 : attempts, result, projectId, at: Date.now() };
  A().climbs.push(c);
  save();
  return c;
}

registerSheet('project', l => {
  const p = state.projects.find(x => x.id === l.id);
  if (!p) return html``;
  const inSession = cur()?.kind === 'climb';
  return html`<span class="tag accent">${p.status === 'sent' ? 'Sent' : 'Project'}</span>
    <h2 class="sheet-title">${p.grade} · ${p.name}</h2>
    <p class="muted">${plural(p.attempts, 'attempt')} so far · ${p.location === 'gym' ? 'Gym' : 'Outdoor'}</p>
    <form data-form="project" autocomplete="off">
      <input type="hidden" name="id" value="${p.id}">
      <label class="field"><small>Name</small><input class="in" name="name" value="${p.name}" maxlength="40"></label>
      <label class="field"><small>Notes: beta, holds, what to try next</small><textarea class="in" name="notes" rows="3">${p.notes}</textarea></label>
      ${p.status === 'active' ? html`<div class="btn-row">
        <button class="btn plain" name="do" value="try">${icon('plus')} ${inSession ? 'Log a try' : 'Add a try'}</button>
        <button class="btn primary" name="do" value="sent">Sent it!</button></div>` : ''}
      <div class="btn-row"><button class="btn plain" name="do" value="save">Save</button><button class="btn danger" name="do" value="delete">Delete</button></div>
    </form>`;
});

/* ---------- Overview & swap sheets ---------- */
registerSheet('overview', () => {
  const a = state.active;
  if (!a) return html``;
  return html`<h2 class="sheet-title">${a.name}</h2>
    <p class="muted">${a.steps.filter(s => s.status === 'done').length} of ${plural(a.steps.length, 'set')} done · tap one to jump to it</p>
    <ul class="ov">${a.items.map(it => {
      const st = a.steps.filter(s => s.itemId === it.id);
      return html`<li class="${cur()?.itemId === it.id ? 'cur' : ''}"><button data-act="p-jump" data-id="${it.id}" ${st.some(s => s.status === 'todo') ? '' : 'disabled'}>
        <span><b>${getEx(it.exId).name}</b><small>${st.length ? targetText(st[0]).replace(/^(Set|Round) \d+\/\d+ · /, '') : ''}</small></span>
        <i class="sets">${st.map(s => html`<i class="${s.status}"></i>`)}</i></button></li>`;
    })}</ul>
    <button class="btn plain block sheet-cta" data-act="p-finish-now">${icon('check')} Finish workout now</button>`;
});

registerSheet('swap', () => {
  const s = cur()!, e = getEx(s.exId), area = state.active!.area;
  const vars = [e.easier, e.harder].filter(Boolean) as string[];
  const same = findExercises({ area, group: e.group, equipOnly: area === 'home' }).filter(x => x.id !== e.id && !vars.includes(x.id) && x.type !== 'climb');
  const row = (id: string, tag?: string): Html => html`<li><button class="exrow" data-act="swap-to" data-id="${id}"><span><b>${getEx(id).name}</b><small>${tag ? `${tag} · ` : ''}${getEx(id).muscles.join(', ')}</small></span>${icon('swap')}</button>
    <button class="icon-btn" data-act="ex-sheet" data-id="${id}" data-swap="1" aria-label="About ${getEx(id).name}">${icon('info')}</button></li>`;
  return html`<h2 class="sheet-title">Swap ${e.name}</h2><p class="muted">For the rest of this workout.</p>
    <ul class="exlist">${e.easier ? row(e.easier, 'Easier') : ''}${e.harder ? row(e.harder, 'Harder') : ''}${same.slice(0, 10).map(x => row(x.id))}</ul>`;
});

/* ---------- Ending ---------- */
function askEnd(): void {
  const a = state.active;
  if (!a) { closeScreen(true); return; }
  const any = a.steps.some(s => s.status === 'done') || a.climbs.length > 0;
  ask('End workout?', any ? 'Save what you’ve done so far, or throw it away.' : 'Nothing is logged yet.', [
    ...(any ? [{ label: 'Finish & save', style: 'primary' as const, run: () => finish() }] : []),
    { label: 'Discard', style: 'danger', run: () => {
      const was = state.active;
      state.active = null; save(); stopTicker(); rescheduleSounds(); void keepAwake(false); closeScreen(true);
      if (was && any) toast('Workout thrown away', () => { state.active = was; save(); resume(); });
    } },
    { label: 'Keep going' },
  ]);
}

/* ---------- Finish screen ---------- */
registerScreen('finish', l => {
  const s = state.sessions.find(x => x.id === l.id);
  if (!s) return html`<div></div>`;
  return html`<div data-screen-class="scr-plain scr-finish">
    <div class="bar"><span></span><span class="bar-title">${s.name}</span><span class="bar-btn"></span></div>
    <div class="scr-body"><h1 class="done-h">Workout<br>done</h1>${sessionSummary(s)}</div>
    <div class="foot"><button class="btn primary lg" data-act="close-screen">Nice</button></div>
  </div>`;
});

export function sessionSummary(s: Session): Html {
  const t = totals(s.steps), u = state.settings.units;
  const sends = s.climbs.filter(c => c.result !== 'project').length;
  const stats: [string, string][] = [['Time', fmtDur((s.endedAt - s.startedAt) / 1000)]];
  if (t.volume) stats.push(['Volume', `${fmtInt(t.volume)} ${u}`]);
  if (t.reps) stats.push(['Reps', fmtInt(t.reps)]);
  if (s.climbs.length) stats.push(['Sends', `${sends}/${s.climbs.length}`]);
  if (t.sets) stats.push(['Sets', String(t.sets)]);
  stats.push(['Calories', `~${s.kcal}`]);
  const byItem = s.items.map(it => ({ it, steps: s.steps.filter(x => x.itemId === it.id && x.status === 'done' && x.kind !== 'climb') })).filter(x => x.steps.length);
  const fmt = (k: string, v: number): string => (k === 'weight' ? `${v} ${u}` : k === 'hold' ? fmtSecs(v) : `${v} reps`);
  return html`<div class="stats">${stats.slice(0, 4).map(([k, v]) => html`<div><b class="num">${v}</b><small>${k}</small></div>`)}</div>
    ${s.prs.length ? html`<h2 class="label pr-h">${icon('flame')} New records</h2><ul class="prs">${s.prs.map(p => html`<li><b>${getEx(p.exId).name}</b><span>${fmt(p.kind, p.value)}<small>was ${fmt(p.kind, p.prev)}</small></span></li>`)}</ul>` : ''}
    ${byItem.length ? html`<h2 class="label">What you did</h2><ul class="did">${byItem.map(({ it, steps }) => html`<li><b>${getEx(it.exId).name}</b><span>${steps.map(x => x.kind === 'weight' ? `${x.actual.reps}×${x.actual.weight}` : x.kind === 'time' ? fmtSecs(x.actual.secs) : x.kind === 'interval' ? `${x.target.reps}×${x.target.work}s` : String(x.actual.reps)).join(' · ')}</span></li>`)}</ul>` : ''}
    ${s.climbs.length ? html`<h2 class="label">Climbs · ${s.location === 'gym' ? 'Gym' : 'Outdoor'}</h2>${climbList(s.climbs)}` : ''}`;
}

/* ---------- Actions ---------- */
actions({
  'p-close'() { askEnd(); },
  resume() { resume(); },
  'p-overview'() { openSheet({ name: 'overview' }); },
  'p-done'() {
    const a = A(), s = cur()!;
    if (s.kind === 'time' && a.timer?.step === a.pos) s.actual.secs = Math.round(Math.min(s.target.secs, elapsed(a)));
    complete();
  },
  'p-adj'(el) {
    const a = A(), s = cur()!, f = el.dataset.f!, d = Number(el.dataset.d);
    if (f === 'weight') {
      const st = state.settings.units === 'lb' ? 5 : 2.5;
      s.actual.weight = clamp(Math.round((s.actual.weight + d * st) / st) * st, 0, 999);
      // later sets of this exercise follow the weight you pick
      for (const x of a.steps) if (x.itemId === s.itemId && x.status === 'todo') x.actual.weight = s.actual.weight;
    } else if (f === 'secs') { s.target.secs = clamp(s.target.secs + d * 5, 5, 1800); s.actual.secs = s.target.secs; }
    else s.actual.reps = clamp(s.actual.reps + d, 0, 999);
    save(); renderScreen();
  },
  'p-sug'(el) {
    const s = cur()!, v = Number(el.dataset.v);
    for (const x of A().steps) if (x.itemId === s.itemId && x.status === 'todo') x.actual.weight = v;
    save(); renderScreen();
  },
  'p-go'() { const a = A(); a.timer = { step: a.pos, start: Date.now() }; beep('go'); vibrate(20); save(); rescheduleSounds(); renderScreen(); },
  'p-pause'() {
    const t = A().timer!;
    if (t.pausedAt !== undefined) { t.start = Date.now() - t.pausedAt * 1000; delete t.pausedAt; }
    else t.pausedAt = (Date.now() - t.start) / 1000;
    save(); rescheduleSounds(); renderScreen();
  },
  'p-rest'(el) {
    const a = A(), d = Number(el.dataset.d);
    a.restEnd = Math.max(Date.now() + 1000, a.restEnd! + d * 1000);
    a.restTotal = Math.max(a.restTotal + d, (a.restEnd - Date.now()) / 1000);
    save(); rescheduleSounds(); tick();
  },
  'p-skip-rest'() { endRest(false); },
  'p-skip'() {
    const a = A(), s = cur()!;
    const name = getEx(s.exId).name, before = structuredClone(a.steps), pos = a.pos;
    for (const x of a.steps) if (x.itemId === s.itemId && x.status === 'todo') x.status = 'skipped';
    a.timer = null;
    advance(0);
    if (state.active) toast(`Skipped ${name}`, () => {
      if (!state.active) return;
      Object.assign(state.active, { steps: before, pos, restEnd: null });
      save(); renderScreen();
    });
  },
  'p-swap'() { openSheet({ name: 'swap' }); },
  'swap-to'(el) {
    const a = A(), s = cur()!, id = el.dataset.id!;
    const it = a.items.find(i => i.id === s.itemId)!;
    const from = getEx(it.exId), to = getEx(id);
    it.exId = id;
    if (to.type !== from.type) { Object.assign(it, { secs: to.secs, reps: to.reps, work: to.work, off: to.off }); if (to.type !== 'reps') it.timed = false; }
    const kind = itemKind(it);
    for (const x of a.steps) if (x.itemId === it.id && x.status === 'todo') {
      x.exId = id; x.kind = kind;
      if (to.type !== from.type) { x.target = { ...x.target, reps: it.reps, secs: it.secs, work: it.work, off: it.off }; x.actual = { ...x.actual, reps: it.reps, secs: it.secs }; }
    }
    a.timer = null;
    save(); closeSheet(); renderScreen(); rescheduleSounds();
    toast(`Swapped to ${to.name}`);
  },
  'p-jump'(el) {
    const a = A(), i = a.steps.findIndex(s => s.itemId === el.dataset.id && s.status === 'todo');
    if (i < 0) return;
    Object.assign(a, { pos: i, restEnd: null, timer: null });
    save(); rescheduleSounds(); closeSheet(); renderScreen();
  },
  'p-finish-now'() { ui.sheet = null; finish(); },
  'c-loc'(el) { A().location = el.dataset.v as 'gym' | 'outdoor'; save(); renderScreen(); },
  'c-grade'(el) { draft.grade = el.dataset.v!; renderScreen(); },
  'c-style'(el) { const v = el.dataset.v!; draft.styles = draft.styles.includes(v) ? draft.styles.filter(x => x !== v) : [...draft.styles, v]; renderScreen(); },
  'c-att'(el) { draft.attempts = clamp(draft.attempts + Number(el.dataset.d), 1, 99); renderScreen(); },
  'c-log'(el) {
    const r = el.dataset.v as ClimbResult;
    let pid: string | undefined;
    if (r === 'project') {
      const p: Project = { id: uid(), name: draft.styles.join(' ') || 'Project', grade: draft.grade, location: A().location, notes: '', attempts: draft.attempts, status: 'active', created: Date.now() };
      saveProject(p); pid = p.id;
    }
    const c = logClimb(r, pid);
    vibrate(r === 'project' ? 20 : [30, 40, 30]);
    draft.attempts = 1; draft.styles = [];
    renderScreen();
    toast(r === 'project' ? `${c.grade} saved to your projects` : `${c.grade} ${r === 'flash' ? 'flashed' : 'sent'}!`);
  },
  'c-del'(el) { const a = A(); a.climbs = a.climbs.filter(c => c.id !== el.dataset.id); save(); renderScreen(); },
  'proj-sheet'(el) { openSheet({ name: 'project', id: el.dataset.id }); },
});

forms({
  project(_f, d) {
    const p = state.projects.find(x => x.id === d.id);
    if (!p) return;
    p.name = d.name.trim() || p.name;
    p.notes = d.notes;
    const inSession = cur()?.kind === 'climb';
    if (d.do === 'delete') {
      ask(`Delete ${p.grade} ${p.name}?`, '', [{ label: 'Delete', style: 'danger', run: () => { deleteProject(p.id); closeSheet(); renderScreen(); } }, { label: 'Cancel' }]);
      return;
    }
    if (d.do === 'try') { p.attempts++; if (inSession) logClimb('project', p.id, p.grade, 1, []); }
    if (d.do === 'sent') {
      p.attempts++; p.status = 'sent'; p.sentAt = Date.now();
      if (inSession) logClimb('send', p.id, p.grade, p.attempts, []);
      beep('done'); vibrate([30, 40, 30, 40, 60]);
    }
    saveProject(p);
    if (d.do === 'sent') { closeSheet(); toast(`Sent ${p.grade} after ${plural(p.attempts, 'try', 'tries')}!`); }
    else if (d.do === 'save') { closeSheet(); toast('Saved'); }
    else renderSheet(true);
    if (ui.screen?.name === 'player') renderScreen();
  },
});

/* After a reload or an app update mid-workout, go straight back in. */
export function resumeOnStart(): void { if (state.active) resume(); }
window.addEventListener('screen:closed', e => { if ((e as CustomEvent).detail === 'player' && !state.active) { stopTicker(); void keepAwake(false); } });
