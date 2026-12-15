/* Fit Tank — home, gym and bouldering workouts + calorie tracking.
   Everything is saved on the device (localStorage). No build step. */
(() => {
'use strict';

/* ---------- Helpers ---------- */
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-5);
const pad = n => String(n).padStart(2, '0');
const dayKey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parseDay = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (k, n) => { const d = parseDay(k); d.setDate(d.getDate() + n); return dayKey(d); };
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const num = v => { const n = parseFloat(String(v ?? '').replace(',', '.')); return Number.isFinite(n) ? n : 0; };
const fmtInt = n => Math.round(n).toLocaleString();
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const fmtClock = s => { s = Math.max(0, Math.ceil(s)); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60; return h ? `${h}:${pad(m)}:${pad(x)}` : `${m}:${pad(x)}`; };
const fmtDur = s => { const m = Math.round(s / 60); if (m < 60) return `${Math.max(1, m)} min`; return `${Math.floor(m / 60)} h${m % 60 ? ' ' + (m % 60) + ' min' : ''}`; };
const fmtSecs = s => s >= 60 ? (s % 60 ? `${Math.floor(s / 60)}:${pad(s % 60)}` : `${s / 60} min`) : `${s}s`;
const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const WDL = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const dayLabel = k => { const t = dayKey(); if (k === t) return 'Today'; if (k === addDays(t, -1)) return 'Yesterday'; const d = parseDay(k); return `${WD[d.getDay()]} ${d.getDate()} ${MON[d.getMonth()]}`; };

/* ---------- Icons ---------- */
const I = (d, cls = '') => `<svg class="ic ${cls}" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const IC = {
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  play: '<path d="M8 5.5v13l10.5-6.5z" fill="currentColor" stroke="none"/>',
  more: '<circle cx="5" cy="12" r="1.7" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.7" fill="currentColor" stroke="none"/><circle cx="19" cy="12" r="1.7" fill="currentColor" stroke="none"/>',
  down: '<path d="M6 9l6 6 6-6"/>',
  left: '<path d="M15 6l-6 6 6 6"/>',
  right: '<path d="M9 6l6 6-6 6"/>',
  share: '<path d="M12 3v12M7 8l5-5 5 5M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/>',
};

/* ---------- Exercise library ----------
   [id, name, sections (h=home g=gym b=boulder), group, type, sets, reps-or-seconds, tip]
   type: reps | time (seconds) | weight (reps + load) | climb (grade log) */
const SECTIONS = {
  home: { label: 'Home', sub: 'Bodyweight only. Your room is the gym.' },
  gym: { label: 'Gym', sub: 'Barbells, dumbbells, cables, machines.' },
  boulder: { label: 'Boulder', sub: 'Climb, hang, pull. Log your sends.' },
};
const SEC_KEYS = ['home', 'gym', 'boulder'];
const SEC_LETTER = { h: 'home', g: 'gym', b: 'boulder' };
const DEFAULT_REST = { home: 45, gym: 90, boulder: 120 };
const GROUPS = { push: 'Push', pull: 'Pull', legs: 'Legs', core: 'Core', cardio: 'Cardio', climb: 'Climbing', fingers: 'Fingers', mobility: 'Mobility' };
const GRADES = ['VB', 'V0', 'V1', 'V2', 'V3', 'V4', 'V5', 'V6', 'V7', 'V8', 'V9', 'V10'];

const LIB = [
  ['pushup', 'Push-ups', 'h', 'push', 'reps', 3, 12, 'Body in one straight line, chest to the floor.'],
  ['wide-pushup', 'Wide push-ups', 'h', 'push', 'reps', 3, 12, 'Hands past your shoulders. More chest.'],
  ['diamond-pushup', 'Diamond push-ups', 'h', 'push', 'reps', 3, 10, 'Hands together under your chest. Triceps.'],
  ['decline-pushup', 'Decline push-ups', 'h', 'push', 'reps', 3, 10, 'Feet up on the bed or a chair. Upper chest.'],
  ['pike-pushup', 'Pike push-ups', 'h', 'push', 'reps', 3, 8, 'Hips high, head down between your hands. Shoulders.'],
  ['archer-pushup', 'Archer push-ups', 'h', 'push', 'reps', 3, 6, 'Shift onto one arm each rep. Count both sides.'],
  ['chair-dip', 'Chair dips', 'h', 'push', 'reps', 3, 12, 'Sturdy chair, elbows straight back, not out.'],
  ['door-row', 'Doorframe rows', 'h', 'pull', 'reps', 3, 12, 'Grip the frame, lean back, pull your chest to it.'],
  ['table-row', 'Table rows', 'h', 'pull', 'reps', 3, 10, 'Lie under a sturdy table, pull your chest to the edge.'],
  ['towel-row', 'Towel door rows', 'h', 'pull', 'reps', 3, 12, 'Towel round the handle of a closed door. Lean and pull.'],
  ['superman', 'Superman hold', 'h', 'pull', 'time', 3, 30, 'Lift arms and legs, squeeze your whole back.'],
  ['pullup', 'Pull-ups', 'hgb', 'pull', 'reps', 3, 6, 'Doorway bar at home. Chin over the bar, full hang at the bottom.'],
  ['chinup', 'Chin-ups', 'hg', 'pull', 'reps', 3, 6, 'Palms facing you. More biceps.'],
  ['squat', 'Bodyweight squats', 'h', 'legs', 'reps', 3, 20, 'Sit back and down, knees follow your toes.'],
  ['split-squat', 'Bulgarian split squats', 'h', 'legs', 'reps', 3, 10, 'Back foot on the bed. Reps per leg.'],
  ['lunge', 'Reverse lunges', 'h', 'legs', 'reps', 3, 12, 'Step back, back knee just off the floor.'],
  ['jump-squat', 'Jump squats', 'h', 'legs', 'reps', 3, 12, 'Land soft and go straight into the next one.'],
  ['glute-bridge', 'Glute bridges', 'h', 'legs', 'reps', 3, 15, 'Drive through your heels, squeeze at the top.'],
  ['wall-sit', 'Wall sit', 'h', 'legs', 'time', 3, 45, 'Thighs parallel to the floor.'],
  ['calf-raise', 'Calf raises', 'h', 'legs', 'reps', 3, 20, 'On a step edge for more range.'],
  ['plank', 'Plank', 'hb', 'core', 'time', 3, 45, 'Squeeze your glutes, don’t let your hips sag.'],
  ['side-plank', 'Side plank', 'h', 'core', 'time', 2, 30, 'Per side. Hips high.'],
  ['hollow', 'Hollow hold', 'hb', 'core', 'time', 3, 30, 'Lower back pressed into the floor.'],
  ['leg-raise', 'Lying leg raises', 'h', 'core', 'reps', 3, 12, 'Lower slowly. Don’t arch your back.'],
  ['bicycle', 'Bicycle crunches', 'h', 'core', 'reps', 3, 20, 'Elbow to opposite knee, slow and controlled.'],
  ['v-up', 'V-ups', 'h', 'core', 'reps', 3, 10, 'Hands and feet meet over your hips.'],
  ['mountain', 'Mountain climbers', 'h', 'cardio', 'time', 3, 30, 'Fast feet, hips level.'],
  ['burpee', 'Burpees', 'h', 'cardio', 'reps', 3, 10, 'Chest to the floor, jump at the top.'],
  ['high-knees', 'High knees', 'h', 'cardio', 'time', 3, 30, 'Knees to hip height, stay on your toes.'],
  ['jacks', 'Jumping jacks', 'h', 'cardio', 'time', 3, 45, ''],
  ['shadowbox', 'Shadow boxing', 'h', 'cardio', 'time', 3, 60, 'Keep your hands up and keep moving.'],

  ['bench', 'Bench press', 'g', 'push', 'weight', 4, 8, 'Shoulder blades pinned, bar to mid-chest.'],
  ['incline-db', 'Incline dumbbell press', 'g', 'push', 'weight', 3, 10, ''],
  ['ohp', 'Overhead press', 'g', 'push', 'weight', 3, 8, 'Squeeze glutes, press straight up past your face.'],
  ['lateral', 'Lateral raises', 'g', 'push', 'weight', 3, 15, 'Light weight, lead with the elbows.'],
  ['pushdown', 'Triceps pushdown', 'g', 'push', 'weight', 3, 12, ''],
  ['cable-fly', 'Cable fly', 'g', 'push', 'weight', 3, 12, ''],
  ['dips', 'Dips', 'g', 'push', 'reps', 3, 10, ''],
  ['deadlift', 'Deadlift', 'g', 'pull', 'weight', 3, 5, 'Bar over mid-foot, flat back, push the floor away.'],
  ['row', 'Barbell row', 'g', 'pull', 'weight', 3, 8, ''],
  ['pulldown', 'Lat pulldown', 'g', 'pull', 'weight', 4, 10, ''],
  ['cable-row', 'Seated cable row', 'g', 'pull', 'weight', 3, 10, ''],
  ['face-pull', 'Face pulls', 'g', 'pull', 'weight', 3, 15, ''],
  ['curl', 'Dumbbell curls', 'g', 'pull', 'weight', 3, 12, ''],
  ['back-squat', 'Back squat', 'g', 'legs', 'weight', 4, 6, 'Brace hard, break at hips and knees together.'],
  ['rdl', 'Romanian deadlift', 'g', 'legs', 'weight', 3, 8, 'Hips back, soft knees, feel the hamstrings.'],
  ['leg-press', 'Leg press', 'g', 'legs', 'weight', 3, 12, ''],
  ['leg-curl', 'Leg curl', 'g', 'legs', 'weight', 3, 12, ''],
  ['leg-ext', 'Leg extension', 'g', 'legs', 'weight', 3, 12, ''],
  ['hip-thrust', 'Hip thrust', 'g', 'legs', 'weight', 3, 10, ''],
  ['calf-machine', 'Standing calf raise', 'g', 'legs', 'weight', 4, 15, ''],
  ['cable-crunch', 'Cable crunch', 'g', 'core', 'weight', 3, 15, ''],
  ['hanging-leg', 'Hanging leg raises', 'gb', 'core', 'reps', 3, 10, 'No swinging. Toes as high as you can.'],
  ['treadmill', 'Incline treadmill walk', 'g', 'cardio', 'time', 1, 900, ''],
  ['rower', 'Rower', 'g', 'cardio', 'time', 1, 600, ''],

  ['climb', 'Climbing', 'b', 'climb', 'climb', 1, 0, 'Pick the grade, then log each go.'],
  ['traverse', 'Warm-up traverse', 'b', 'climb', 'time', 1, 600, 'Easy moves on big holds. Breathe.'],
  ['repeaters', 'Hangboard repeaters', 'b', 'fingers', 'time', 6, 7, '7 s on, 3 s off. Open hand on a 20 mm edge.'],
  ['max-hang', 'Max hangs', 'b', 'fingers', 'time', 5, 10, 'The hardest 10 seconds you can hold. Rest fully.'],
  ['lock-off', 'Lock-offs', 'b', 'pull', 'time', 3, 10, 'Hold at the top, then at 90°.'],
  ['campus', 'Campus ladders', 'b', 'pull', 'reps', 3, 6, 'Only once your fingers are strong. Moves per set.'],
  ['tuck-lever', 'Tuck front lever', 'b', 'core', 'time', 3, 10, 'Knees tucked, back flat, arms straight.'],
  ['antagonist', 'Push-ups (antagonist)', 'b', 'push', 'reps', 3, 15, 'Balance out all that pulling.'],
  ['reverse-wrist', 'Reverse wrist curls', 'b', 'fingers', 'reps', 3, 15, 'Light weight. Keeps your elbows happy.'],
  ['shoulder-iyt', 'Shoulder I-Y-T raises', 'b', 'mobility', 'reps', 2, 10, ''],
  ['hip-open', 'Frog stretch', 'b', 'mobility', 'time', 2, 60, 'Hips open for high steps.'],
];
const BUILTIN = Object.fromEntries(LIB.map(([id, name, secs, group, type, sets, amt, tip]) =>
  [id, { id, name, sections: [...secs].map(c => SEC_LETTER[c]), group, type, sets, amt, tip }]));

/* Starter workouts, added on first launch (editable like any other) */
const PRESETS = [
  ['Room Shred · Upper', 'home', 45, [['pushup', 4, 12], ['door-row', 4, 12], ['pike-pushup', 3, 8], ['chair-dip', 3, 12], ['diamond-pushup', 3, 10], ['plank', 3, 45]]],
  ['Room Shred · Legs & Core', 'home', 45, [['squat', 4, 20], ['split-squat', 3, 10], ['glute-bridge', 3, 15], ['wall-sit', 3, 45], ['leg-raise', 3, 12], ['hollow', 3, 30]]],
  ['20-min Burner', 'home', 30, [['burpee', 4, 10], ['mountain', 4, 30], ['jump-squat', 4, 12], ['pushup', 4, 10], ['high-knees', 4, 30]]],
  ['Push Day', 'gym', 90, [['bench', 4, 8], ['incline-db', 3, 10], ['ohp', 3, 8], ['lateral', 3, 15], ['pushdown', 3, 12]]],
  ['Pull Day', 'gym', 90, [['deadlift', 3, 5], ['pulldown', 4, 10], ['cable-row', 3, 10], ['face-pull', 3, 15], ['curl', 3, 12]]],
  ['Leg Day', 'gym', 120, [['back-squat', 4, 6], ['rdl', 3, 8], ['leg-press', 3, 12], ['leg-curl', 3, 12], ['calf-machine', 4, 15]]],
  ['Bouldering Session', 'boulder', 90, [['traverse', 1, 600], ['climb', 1, 0], ['antagonist', 3, 15], ['shoulder-iyt', 2, 10]]],
  ['Fingers & Pull', 'boulder', 120, [['repeaters', 6, 7], ['max-hang', 5, 10], ['pullup', 4, 6], ['lock-off', 3, 10], ['hanging-leg', 3, 10]]],
];

/* One-tap fills for an empty workout in the builder */
const QUICK = {
  home: { Upper: ['pushup', 'door-row', 'pike-pushup', 'chair-dip', 'table-row', 'diamond-pushup'], Legs: ['squat', 'split-squat', 'lunge', 'glute-bridge', 'wall-sit', 'calf-raise'], Core: ['plank', 'hollow', 'leg-raise', 'bicycle', 'side-plank'], 'Full body': ['burpee', 'pushup', 'squat', 'door-row', 'lunge', 'plank'], HIIT: ['burpee', 'mountain', 'jump-squat', 'high-knees', 'jacks'] },
  gym: { Push: ['bench', 'incline-db', 'ohp', 'lateral', 'pushdown'], Pull: ['deadlift', 'pulldown', 'cable-row', 'face-pull', 'curl'], Legs: ['back-squat', 'rdl', 'leg-press', 'leg-curl', 'calf-machine'], Upper: ['bench', 'row', 'ohp', 'pulldown', 'curl', 'pushdown'] },
  boulder: { Session: ['traverse', 'climb', 'antagonist', 'shoulder-iyt'], Fingers: ['repeaters', 'max-hang', 'reverse-wrist'], Strength: ['pullup', 'lock-off', 'tuck-lever', 'hanging-leg', 'antagonist'], Mobility: ['hip-open', 'shoulder-iyt'] },
};

const COMMON_FOODS = [
  ['Eggs (2 large)', 140, 12], ['Chicken breast 150 g', 250, 46], ['Protein shake', 120, 24], ['Greek yogurt 170 g', 100, 17],
  ['Oats 50 g', 190, 7], ['Rice, 1 cup cooked', 205, 4], ['Banana', 105, 1], ['Apple', 95, 0], ['Tuna, 1 can', 120, 26],
  ['Milk 250 ml', 125, 8], ['Peanut butter 1 tbsp', 95, 4], ['Bread, 1 slice', 80, 3], ['Ground beef 150 g', 375, 37], ['Salmon 150 g', 310, 34],
];

/* ---------- State ---------- */
const KEY = 'fittank.v1';
const defaultUnits = /^en-(US|LR)|^my/i.test(navigator.language || '') ? 'lb' : 'kg';
const makeWorkout = (name, section, rest, items) => ({ id: uid(), name, section, rest, created: Date.now(), items: items.map(([exId, sets, amt]) => ({ exId, sets, amt, weight: '' })) });
function fresh() {
  return {
    v: 1,
    workouts: PRESETS.map(p => makeWorkout(...p)),
    history: [], food: {}, plan: {}, custom: [], recentFoods: [], active: null,
    goals: { kcal: 2400, protein: 150 }, profile: {},
    settings: { units: defaultUnits, sound: true }, section: 'home', hideTip: false,
  };
}
let S;
try { S = JSON.parse(localStorage.getItem(KEY)); } catch { S = null; }
if (!S || S.v !== 1) S = fresh();
{ const base = fresh(); for (const k in base) if (!(k in S)) S[k] = base[k]; }
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(S)); }
  catch { toast('Couldn’t save. Is the phone’s storage full?'); }
}
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});

const getEx = id => BUILTIN[id] || S.custom.find(c => c.id === id) || { id, name: 'Exercise', type: 'reps', group: 'core', sections: [], sets: 3, amt: 10, tip: '' };
const units = () => S.settings.units;
const wStep = () => units() === 'lb' ? 5 : 2.5;

function estimate(w) {
  let t = 0;
  for (const it of w.items) {
    const ex = getEx(it.exId);
    if (ex.type === 'climb') { t += 45 * 60; continue; }
    t += it.sets * ((ex.type === 'time' ? it.amt : it.amt * 3.5) + (w.rest ?? 60)) + 30;
  }
  return t;
}
const amtText = (ex, amt) => ex.type === 'time' ? fmtSecs(amt) : `${amt}`;
const itemText = (ex, it) => ex.type === 'climb' ? 'climb log' : `${it.sets} × ${amtText(ex, it.amt)}`;

function stats(h) {
  let sets = 0, reps = 0, volume = 0;
  for (const it of h.items) {
    const ex = getEx(it.exId);
    for (const s of it.sets) if (s.done) {
      sets++;
      if (ex.type !== 'time') reps += num(s.amt);
      if (ex.type === 'weight') volume += num(s.amt) * num(s.weight);
    }
  }
  const climbs = h.climbs || [];
  return { sets, reps, volume, tries: climbs.length, sends: climbs.filter(c => c.sent).length, top: topGrade(climbs) };
}
function topGrade(climbs) {
  let best = -1;
  for (const c of climbs) if (c.sent) best = Math.max(best, GRADES.indexOf(c.grade));
  return best >= 0 ? GRADES[best] : '';
}
function lastSets(exId) {
  for (let i = S.history.length - 1; i >= 0; i--) {
    const it = S.history[i].items.find(x => x.exId === exId);
    const done = it && it.sets.filter(s => s.done);
    if (done && done.length) return done;
  }
  return null;
}
function lastHint(exId) {
  const ex = getEx(exId), sets = lastSets(exId);
  if (!sets) return '';
  if (ex.type === 'time') return `Last time ${sets.map(s => fmtSecs(num(s.amt))).join(' / ')}`;
  if (ex.type === 'weight') return `Last time ${sets.map(s => `${num(s.weight)}×${s.amt}`).join('  ')}`;
  return `Last time ${sets.map(s => s.amt).join(' / ')}`;
}
const foodTotals = k => (S.food[k] || []).reduce((t, f) => ({ kcal: t.kcal + num(f.kcal), protein: t.protein + num(f.protein) }), { kcal: 0, protein: 0 });

/* ---------- Workout steps ----------
   A session is a list of steps: each set, or one step for a climb log. */
function steps(a) {
  const out = [];
  a.items.forEach((it, i) => {
    if (getEx(it.exId).type === 'climb') out.push({ i, j: -1 });
    else it.sets.forEach((_, j) => out.push({ i, j }));
  });
  return out;
}
const stepDone = (a, p) => p.j === -1 ? !!a.items[p.i].done : !!a.items[p.i].sets[p.j].done;
function nextStep(a, from) {
  const list = steps(a);
  const at = from ? list.findIndex(p => p.i === from.i && p.j === from.j) : -1;
  for (let k = 1; k <= list.length; k++) {
    const p = list[(at + k + list.length) % list.length];
    if (!stepDone(a, p)) return p;
  }
  return null;
}
function firstStepOf(a, i) {
  const it = a.items[i];
  if (getEx(it.exId).type === 'climb') return { i, j: -1 };
  const j = it.sets.findIndex(s => !s.done);
  return { i, j: j >= 0 ? j : Math.max(0, it.sets.length - 1) };
}
function validPos(a) {
  const p = a.pos;
  return p && a.items[p.i] && (p.j === -1 ? getEx(a.items[p.i].exId).type === 'climb' : !!a.items[p.i].sets[p.j]);
}

/* ---------- UI state ---------- */
const ui = { tab: 'train', foodDay: dayKey(), screen: S.active ? 'player' : null, sheet: null, draft: null, openRow: -1, custom: false, countdown: null, summary: null, grade: 'V3' };
{ const last = S.history.slice().reverse().find(h => h.climbs && h.climbs.length); if (last) ui.grade = last.climbs[last.climbs.length - 1].grade; }

/* ---------- Tabs ---------- */
function liveBanner() {
  const a = S.active;
  if (!a || ui.screen === 'player') return '';
  return `<button class="live sec-${a.section}" data-act="resume"><span class="pulse"></span><span class="live-t"><b>${esc(a.name)}</b><small class="js-elapsed">${fmtClock((Date.now() - a.startedAt) / 1000)}</small></span><span class="live-go">Resume</span></button>`;
}
function secSwitch(cur, act, cls = '') {
  return `<div class="secs ${cls}" role="tablist">${SEC_KEYS.map(s => `<button class="sec-${s} ${cur === s ? 'on' : ''}" role="tab" aria-selected="${cur === s}" data-act="${act}" data-sec="${s}">${SECTIONS[s].label}</button>`).join('')}</div>`;
}

function viewTrain() {
  const sec = S.section, k = dayKey();
  const list = S.workouts.filter(w => w.section === sec);
  const doneToday = new Set(S.history.filter(h => h.date === k).map(h => h.workoutId));
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  return `
  <header class="head sec-${sec}">${secSwitch(sec, 'section')}<p class="sub">${SECTIONS[sec].sub}</p></header>
  ${liveBanner()}
  <ul class="wlist sec-${sec}">${list.map(w => `
    <li class="wrow">
      <button class="wrow-go" data-act="start" data-id="${w.id}">
        <span class="go-dot">${I(IC.play)}</span>
        <span class="wrow-t"><b>${esc(w.name)}</b><small>${plural(w.items.length, 'exercise')} · ${fmtDur(estimate(w))}${doneToday.has(w.id) ? ' · <em>done today</em>' : ''}</small></span>
      </button>
      <button class="wrow-more" data-act="wopen" data-id="${w.id}" aria-label="Edit ${esc(w.name)}">${I(IC.more)}</button>
    </li>`).join('')}</ul>
  ${list.length ? '' : `<p class="empty">No ${SECTIONS[sec].label.toLowerCase()} workouts yet.</p>`}
  <button class="newbtn sec-${sec}" data-act="build">${I(IC.plus)} New workout</button>
  ${!standalone && !S.hideTip ? `<p class="tipline">${ios ? `Tip: tap ${I(IC.share, 'inline')} then <b>Add to Home Screen</b> to keep it like an app.` : 'Tip: use your browser menu → <b>Install app</b> to keep it like an app.'} <button data-act="hide-tip">Got it</button></p>` : ''}`;
}

function viewFood() {
  const k = ui.foodDay, today = dayKey();
  const entries = S.food[k] || [];
  const f = foodTotals(k), g = S.goals, left = g.kcal - f.kcal;
  const quick = quickFoods().slice(0, 10);
  return `
  <header class="head row"><h1 class="title">Food</h1>
    <div class="daynav"><button data-act="food-day" data-d="-1" aria-label="Previous day">${I(IC.left)}</button><span>${dayLabel(k)}</span><button data-act="food-day" data-d="1" ${k >= today ? 'disabled' : ''} aria-label="Next day">${I(IC.right)}</button></div></header>
  ${liveBanner()}
  <button class="kbig ${left < 0 ? 'over' : ''}" data-act="goals"><b>${fmtInt(Math.abs(left))}</b><span>${left < 0 ? 'kcal over' : 'kcal left'}</span></button>
  <div class="meters">
    <div class="meter"><span>Eaten</span><i><u style="width:${clamp(g.kcal ? f.kcal / g.kcal : 0, 0, 1) * 100}%"></u></i><span>${fmtInt(f.kcal)} / ${fmtInt(g.kcal)}</span></div>
    <div class="meter prot"><span>Protein</span><i><u style="width:${clamp(g.protein ? f.protein / g.protein : 0, 0, 1) * 100}%"></u></i><span>${fmtInt(f.protein)} / ${fmtInt(g.protein)} g</span></div>
  </div>
  <form class="addrow" data-form="food" data-day="${k}" autocomplete="off">
    <input name="name" placeholder="Food" aria-label="Food" enterkeyhint="next">
    <input name="kcal" inputmode="numeric" pattern="[0-9]*" placeholder="kcal" aria-label="Calories" enterkeyhint="next">
    <input name="protein" inputmode="decimal" placeholder="prot g" aria-label="Protein in grams" enterkeyhint="done">
    <button type="submit" aria-label="Add">${I(IC.plus)}</button>
  </form>
  <div class="qscroll">${quick.map((q, i) => `<button class="q" data-act="food-quick" data-i="${i}"><b>${esc(q.name)}</b><small>${fmtInt(num(q.kcal))}</small></button>`).join('')}</div>
  <ul class="flist">${entries.slice().reverse().map(e => `<li><span><b>${esc(e.name || 'Food')}</b>${num(e.protein) ? `<small>${fmtInt(num(e.protein))} g protein</small>` : ''}</span><em>${fmtInt(num(e.kcal))}</em><button data-act="food-del" data-id="${e.id}" aria-label="Remove ${esc(e.name)}">${I(IC.x)}</button></li>`).join('')}</ul>
  ${entries.length ? '' : `<p class="empty">Nothing logged ${k === today ? 'yet today' : 'this day'}.</p>`}`;
}
function quickFoods() {
  const seen = new Set(), out = [];
  for (const f of [...S.recentFoods, ...COMMON_FOODS.map(([name, kcal, protein]) => ({ name, kcal, protein }))]) {
    const key = f.name.toLowerCase();
    if (!seen.has(key)) { seen.add(key); out.push(f); }
  }
  return out;
}

function viewLog() {
  const k = dayKey(), now = new Date();
  const mon = addDays(k, -((now.getDay() + 6) % 7));
  const week = S.history.filter(h => h.date >= mon);
  const byDay = {};
  for (const h of S.history.slice().reverse()) (byDay[h.date] = byDay[h.date] || []).push(h);
  const u = units();
  return `
  <header class="head"><h1 class="title">Log</h1></header>
  ${liveBanner()}
  <div class="kbig static"><b>${week.length}</b><span>${week.length === 1 ? 'workout' : 'workouts'} this week</span></div>
  ${Object.entries(byDay).map(([d, hs]) => `<p class="label">${dayLabel(d)}</p><ul class="hlist">${hs.map(histRow).join('')}</ul>`).join('') || '<p class="empty">Finish a workout and it shows up here.</p>'}
  <details class="settings"><summary>Settings &amp; backup</summary>
    <div class="srow"><span>Weight units</span><span class="toggle2">${['lb', 'kg'].map(x => `<button class="${u === x ? 'on' : ''}" data-act="units" data-u="${x}">${x}</button>`).join('')}</span></div>
    <div class="srow"><span>Timer sounds</span><span class="toggle2">${[['on', true], ['off', false]].map(([l, v]) => `<button class="${S.settings.sound === v ? 'on' : ''}" data-act="sound" data-v="${v}">${l}</button>`).join('')}</span></div>
    <div class="srow"><span>Save a backup file</span><button data-act="export">Export</button></div>
    <div class="srow"><span>Restore a backup</span><button data-act="import">Import</button></div>
    <div class="srow"><span>Erase everything</span><button class="danger" data-act="reset">Erase</button></div>
    <p class="note">Your data lives on this phone only.</p>
  </details>`;
}
function histRow(h) {
  const st = stats(h), bits = [fmtDur((h.endedAt - h.startedAt) / 1000)];
  if (st.sets) bits.push(plural(st.sets, 'set'));
  if (st.tries) bits.push(`${plural(st.sends, 'send')}${st.top ? ', top ' + st.top : ''}`);
  return `<li><button class="hrow sec-${h.section}" data-act="hist" data-id="${h.id}"><i></i><span><b>${esc(h.name)}</b><small>${bits.join(' · ')}</small></span></button></li>`;
}

/* ---------- Builder ---------- */
function stepper(val, label, act, i, f) {
  return `<div class="stepper"><button data-act="${act}" data-i="${i}" data-f="${f}" data-d="-1" aria-label="Less ${label}">${I(IC.minus)}</button><span><b>${val}</b><small>${label}</small></span><button data-act="${act}" data-i="${i}" data-f="${f}" data-d="1" aria-label="More ${label}">${I(IC.plus)}</button></div>`;
}
const defaultName = d => `${WDL[new Date().getDay()]} ${SECTIONS[d.section].label.toLowerCase()}`;

function viewBuilder() {
  const d = ui.draft;
  const chosen = new Set(d.items.map(it => it.exId));
  const lib = [...Object.values(BUILTIN), ...S.custom].filter(e => e.sections.includes(d.section));
  const groups = [...new Set(lib.map(e => e.group))];
  const rows = d.items.map((it, i) => {
    const ex = getEx(it.exId), open = ui.openRow === i;
    let ctrls = '';
    if (open) {
      ctrls = `<div class="crow-ctrls">${ex.type === 'climb' ? '<p class="muted">Log each climb by grade while you go.</p>'
        : stepper(it.sets, it.sets === 1 ? 'set' : 'sets', 'step', i, 'sets') + stepper(ex.type === 'time' ? fmtSecs(it.amt) : it.amt, ex.type === 'time' ? 'hold' : 'reps', 'step', i, 'amt')}
        <button class="rm" data-act="item-remove" data-i="${i}">Remove</button></div>`;
    }
    return `<li class="crow ${open ? 'open' : ''}"><button class="crow-h" data-act="row-open" data-i="${i}"><span>${esc(ex.name)}</span><em>${itemText(ex, it)}</em></button>${ctrls}</li>`;
  }).join('');
  return `
  <div class="bar"><button class="barbtn" data-act="close">Cancel</button><span class="bar-mid">${d.id ? 'Edit' : 'New workout'}</span><button class="barbtn strong" data-act="draft-save">Save</button></div>
  <div class="screen-body">
    <input class="name-in" data-draft="name" value="${esc(d.name)}" placeholder="${esc(defaultName(d))}" aria-label="Workout name" autocomplete="off" enterkeyhint="done">
    ${secSwitch(d.section, 'draft-sec', 'small')}
    ${d.items.length ? `<ol class="chosen">${rows}</ol><p class="hint">Tap an exercise to change sets and reps.</p>`
      : `<p class="label">Quick fill</p><div class="qfill">${Object.keys(QUICK[d.section] || {}).map(q => `<button data-act="quick-fill" data-q="${esc(q)}">${esc(q)}</button>`).join('')}</div>`}
    <p class="label">Tap to add</p>
    ${groups.map(g => `<div class="lgroup"><p class="lg-h">${GROUPS[g]}</p>${lib.filter(e => e.group === g).map(e => `<button class="lrow ${chosen.has(e.id) ? 'on' : ''}" data-act="lib-toggle" data-id="${esc(e.id)}"><span>${esc(e.name)}</span><i>${I(chosen.has(e.id) ? IC.check : IC.plus)}</i></button>`).join('')}</div>`).join('')}
    ${ui.custom ? `<form class="customf" data-form="custom" autocomplete="off"><input name="name" placeholder="Exercise name" aria-label="Exercise name" required><div class="qfill"><button type="submit" name="type" value="reps">Reps</button><button type="submit" name="type" value="time">Timed</button><button type="submit" name="type" value="weight">Weights</button></div></form>`
      : `<button class="lrow add" data-act="custom-open"><span>Your own exercise</span><i>${I(IC.plus)}</i></button>`}
  </div>
  <div class="foot"><button class="go" data-act="draft-save">${d.items.length ? `Save · ${plural(d.items.length, 'exercise')}` : 'Save'}</button></div>`;
}

/* ---------- Player (one set at a time) ---------- */
function viewPlayer() {
  const a = S.active;
  if (!validPos(a)) a.pos = nextStep(a) || { i: 0, j: a.items[0] && getEx(a.items[0].exId).type === 'climb' ? -1 : 0 };
  const list = steps(a);
  const top = `<div class="pl-top"><button class="barbtn" data-act="close" aria-label="Minimise">${I(IC.down)}</button>
    <button class="pl-prog" data-act="overview" aria-label="All exercises">${list.map(p => `<i class="${stepDone(a, p) ? 'd' : ''} ${p.i === a.pos.i && p.j === a.pos.j ? 'c' : ''}"></i>`).join('')}<small class="js-elapsed">${fmtClock((Date.now() - a.startedAt) / 1000)}</small></button>
    <button class="barbtn strong" data-act="finish">End</button></div>`;
  if (a.restEnd && a.restEnd > Date.now()) return top + restView(a);
  const it = a.items[a.pos.i], ex = getEx(it.exId);
  const head = `<p class="pl-step">${a.pos.i + 1} / ${a.items.length}${a.pos.j >= 0 ? ` · set ${a.pos.j + 1} of ${it.sets.length}` : ''}</p><h1 class="pl-name">${esc(ex.name)}</h1>${ex.tip ? `<p class="pl-tip">${esc(ex.tip)}</p>` : ''}`;
  const nav = `<div class="pl-nav"><button data-act="jump" data-d="-1" ${a.pos.i === 0 ? 'disabled' : ''}>${I(IC.left)} Prev</button><button data-act="jump" data-d="1" ${a.pos.i >= a.items.length - 1 ? 'disabled' : ''}>Next ${I(IC.right)}</button></div>`;
  if (ex.type === 'climb') return top + climbView(a, head, nav);
  const s = it.sets[a.pos.j];
  const last = lastHint(it.exId);
  let big, btn;
  if (ex.type === 'time') {
    const cd = ui.countdown && ui.countdown.i === a.pos.i && ui.countdown.j === a.pos.j;
    big = `<div class="big ${cd ? 'running' : ''}">${cd ? '' : `<button data-act="adj" data-f="amt" data-d="-5" aria-label="Less time">${I(IC.minus)}</button>`}<b class="js-count">${cd ? fmtClock((ui.countdown.end - Date.now()) / 1000) : fmtClock(num(s.amt))}</b>${cd ? '' : `<button data-act="adj" data-f="amt" data-d="5" aria-label="More time">${I(IC.plus)}</button>`}</div><p class="unit">${cd ? 'hold it' : 'seconds'}</p>`;
    btn = s.done ? `<button class="go done" data-act="undo-set">${I(IC.check)} Done · undo</button>` : `<button class="go" data-act="count">${cd ? 'Stop' : 'Start'}</button>${cd ? '' : '<button class="skipdone" data-act="done">Mark done without timer</button>'}`;
  } else {
    big = `<div class="big"><button data-act="adj" data-f="amt" data-d="-1" aria-label="One less rep">${I(IC.minus)}</button><b>${num(s.amt)}</b><button data-act="adj" data-f="amt" data-d="1" aria-label="One more rep">${I(IC.plus)}</button></div><p class="unit">reps</p>`;
    if (ex.type === 'weight') big += `<div class="mid"><button data-act="adj" data-f="weight" data-d="-1" aria-label="Less weight">${I(IC.minus)}</button><b>${num(s.weight) || '—'}<small>${units()}</small></b><button data-act="adj" data-f="weight" data-d="1" aria-label="More weight">${I(IC.plus)}</button></div>`;
    btn = s.done ? `<button class="go done" data-act="undo-set">${I(IC.check)} Done · undo</button>` : `<button class="go" data-act="done">Done</button>`;
  }
  return `${top}<div class="pl-body">${head}<div class="pl-center">${big}${last ? `<p class="pl-last">${esc(last)}</p>` : ''}</div></div><div class="pl-foot">${btn}${nav}</div>`;
}
function restView(a) {
  const p = a.pos, it = a.items[p.i], ex = getEx(it.exId);
  const what = p.j === -1 ? 'Climbing' : `Set ${p.j + 1} of ${it.sets.length} · ${ex.type === 'time' ? fmtSecs(num(it.sets[p.j].amt)) : `${num(it.sets[p.j].amt)} reps`}${ex.type === 'weight' && num(it.sets[p.j].weight) ? ` · ${num(it.sets[p.j].weight)} ${units()}` : ''}`;
  return `<div class="pl-body rest"><p class="pl-step">Rest</p><div class="pl-center"><div class="big"><b class="js-rest">${fmtClock((a.restEnd - Date.now()) / 1000)}</b></div>
    <p class="upnext">Up next</p><h2 class="pl-next">${esc(ex.name)}</h2><p class="pl-tip">${what}</p></div></div>
    <div class="pl-foot rest"><button class="go" data-act="rest-skip">Go now</button><div class="pl-nav"><button data-act="rest-add" data-d="-15">−15 s</button><button data-act="rest-add" data-d="15">+15 s</button></div></div>`;
}
function climbView(a, head, nav) {
  const cl = a.climbs, sends = cl.filter(c => c.sent).length, top = topGrade(cl);
  const tally = GRADES.map(g => ({ g, l: cl.filter(c => c.grade === g) })).filter(t => t.l.length);
  return `<div class="pl-body">${head}
    <div class="grades">${GRADES.map(g => `<button class="${ui.grade === g ? 'on' : ''}" data-act="grade" data-g="${g}">${g}</button>`).join('')}</div>
    <div class="climb-btns"><button data-act="climb" data-sent="0">Fell</button><button class="sent" data-act="climb" data-sent="1">Sent ${ui.grade}</button></div>
    <p class="ctally">${cl.length ? `<b>${plural(sends, 'send')}</b> · ${cl.length} ${cl.length === 1 ? 'go' : 'goes'}${top ? ` · top ${top}` : ''}<br>${tally.map(t => `${t.g} ${t.l.filter(c => c.sent).length}/${t.l.length}`).join('  ·  ')} <button data-act="climb-undo">Undo</button>` : 'Pick a grade, then tap after every go.'}</p>
  </div><div class="pl-foot"><button class="go" data-act="done">${a.items[a.pos.i].done ? 'Next' : 'Done climbing'}</button>${nav}</div>`;
}

function viewSummary() {
  const h = ui.summary, st = stats(h), u = units();
  const cells = [[fmtDur((h.endedAt - h.startedAt) / 1000), 'time']];
  if (st.sets) cells.push([st.sets, st.sets === 1 ? 'set' : 'sets']);
  if (st.reps) cells.push([fmtInt(st.reps), 'reps']);
  if (st.volume) cells.push([fmtInt(st.volume), `${u} moved`]);
  if (st.tries) cells.push([st.sends, st.sends === 1 ? 'send' : 'sends'], [st.top || '—', 'top grade']);
  return `<div class="screen-body summary"><p class="pl-step">${esc(h.name)}</p><h1 class="done-h">Done.</h1>
    <div class="sumgrid">${cells.map(([v, l]) => `<div><b>${v}</b><small>${l}</small></div>`).join('')}</div></div>
    <div class="foot"><button class="go" data-act="close">Nice</button></div>`;
}

/* ---------- Sheets ---------- */
function sheetHTML() {
  const s = ui.sheet;
  if (s.type === 'workout') {
    const w = S.workouts.find(x => x.id === s.id);
    if (!w) return '';
    return `<h2>${esc(w.name)}</h2><p class="muted">${plural(w.items.length, 'exercise')} · ${fmtDur(estimate(w))}</p>
      <ul class="mini">${w.items.map(it => { const ex = getEx(it.exId); return `<li><span>${esc(ex.name)}</span><em>${itemText(ex, it)}</em></li>`; }).join('')}</ul>
      <div class="sheet-btns"><button class="go sec-${w.section}" data-act="start" data-id="${w.id}">Start</button>
      <div class="three"><button data-act="edit" data-id="${w.id}">Edit</button><button data-act="dup" data-id="${w.id}">Copy</button><button class="danger" data-act="wdel" data-id="${w.id}">Delete</button></div></div>`;
  }
  if (s.type === 'overview') {
    const a = S.active;
    return `<h2>${esc(a.name)}</h2><ul class="mini tap">${a.items.map((it, i) => {
      const ex = getEx(it.exId), d = it.sets.filter(x => x.done).length;
      return `<li><button data-act="goto" data-i="${i}" class="${i === a.pos.i ? 'cur' : ''}"><span>${esc(ex.name)}</span><em>${ex.type === 'climb' ? (it.done ? 'done' : 'climb') : `${d}/${it.sets.length}`}</em></button></li>`;
    }).join('')}</ul>
      <div class="srow"><span>Rest between sets</span>${stepper(a.rest ? fmtSecs(a.rest) : 'off', 'rest', 'rest-step', 0, 'rest')}</div>
      ${a.pos.j >= 0 ? `<div class="three"><button data-act="set-add">+ Set</button><button data-act="set-del" ${a.items[a.pos.i].sets.length < 2 ? 'disabled' : ''}>− Set</button><button class="danger" data-act="sitem-del">Skip it</button></div>` : ''}`;
  }
  if (s.type === 'goals') return sheetGoals();
  if (s.type === 'hist') {
    const h = S.history.find(x => x.id === s.id);
    if (!h) return '';
    const st = stats(h), u = units(), t = new Date(h.startedAt);
    const items = h.items.filter(it => getEx(it.exId).type !== 'climb' && it.sets.some(x => x.done));
    return `<h2>${esc(h.name)}</h2><p class="muted">${dayLabel(h.date)}, ${pad(t.getHours())}:${pad(t.getMinutes())} · ${fmtDur((h.endedAt - h.startedAt) / 1000)}</p>
      <ul class="mini">${items.map(it => { const ex = getEx(it.exId); return `<li><span>${esc(ex.name)}</span><em>${it.sets.filter(x => x.done).map(x => ex.type === 'time' ? fmtSecs(num(x.amt)) : ex.type === 'weight' && num(x.weight) ? `${num(x.weight)}×${x.amt}` : x.amt).join('  ')}${ex.type === 'weight' && it.sets.some(x => num(x.weight)) ? ` ${u}` : ''}</em></li>`; }).join('')}
      ${st.tries ? `<li><span>Climbing</span><em>${st.sends}/${st.tries} sent${st.top ? ` · top ${st.top}` : ''}</em></li>` : ''}</ul>
      <div class="sheet-btns"><button class="danger wide" data-act="hdel" data-id="${h.id}">Delete from log</button></div>`;
  }
  if (s.type === 'ask') {
    return `<h2>${esc(s.title)}</h2>${s.text ? `<p class="muted">${esc(s.text)}</p>` : ''}<div class="sheet-btns">${s.buttons.map((b, i) => `<button class="${b.cls || ''}" data-act="ask" data-i="${i}">${esc(b.label)}</button>`).join('')}</div>`;
  }
  return '';
}
function sheetGoals() {
  const g = S.goals, p = S.profile || {}, lb = units() === 'lb';
  const sel = (name, opts, cur) => `<select name="${name}">${opts.map(([v, l]) => `<option value="${v}" ${String(cur) === String(v) ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
  return `<h2>Daily goal</h2>
    <form class="form" data-form="goals" autocomplete="off">
      <div class="two"><label><small>Calories</small><input name="kcal" inputmode="numeric" value="${g.kcal}"></label><label><small>Protein (g)</small><input name="protein" inputmode="numeric" value="${g.protein}"></label></div>
      <button class="go" type="submit">Save</button>
    </form>
    <details class="calc" ${p.weight ? '' : 'open'}><summary>Not sure? Work it out</summary>
      <form class="form" data-form="calc" autocomplete="off">
        <div class="two"><label><small>Sex</small>${sel('sex', [['m', 'Male'], ['f', 'Female']], p.sex || 'm')}</label><label><small>Age</small><input name="age" inputmode="numeric" value="${esc(p.age || '')}"></label></div>
        <div class="two"><label><small>Weight (${lb ? 'lb' : 'kg'})</small><input name="weight" inputmode="decimal" value="${esc(p.weight || '')}"></label>
        ${lb ? `<label><small>Height (ft, in)</small><span class="two tight"><input name="ft" inputmode="numeric" placeholder="ft" value="${esc(p.ft || '')}"><input name="inch" inputmode="numeric" placeholder="in" value="${esc(p.inch || '')}"></span></label>`
             : `<label><small>Height (cm)</small><input name="cm" inputmode="numeric" value="${esc(p.cm || '')}"></label>`}</div>
        <label><small>Training</small>${sel('act', [['1.2', 'Barely'], ['1.375', '1–3 times a week'], ['1.55', '4–5 times a week'], ['1.725', 'Most days, hard']], p.act || '1.55')}</label>
        <label><small>Goal</small>${sel('goal', [['cut', 'Get lean / ripped'], ['keep', 'Stay the same'], ['bulk', 'Build muscle']], p.goal || 'cut')}</label>
        <button class="ghost" type="submit">Calculate</button>
      </form><div class="calc-out js-calc-out"></div>
    </details>`;
}

/* ---------- Rendering ---------- */
function render() { renderMain(); renderScreen(); renderSheet(); syncGuard(); }
let shownTab = null;
function renderMain() {
  $('#app').innerHTML = ({ train: viewTrain, food: viewFood, log: viewLog }[ui.tab])();
  document.querySelectorAll('.tab').forEach(t => t.classList.toggle('on', t.dataset.tab === ui.tab));
  if (shownTab !== ui.tab) { window.scrollTo(0, 0); shownTab = ui.tab; }
}
let shownScreen = null;
function renderScreen() {
  const el = $('#screen');
  if (ui.screen === 'player' && !S.active) ui.screen = null;
  if (!ui.screen) {
    if (shownScreen) { el.classList.remove('open'); setTimeout(() => { if (!ui.screen) el.innerHTML = ''; }, 420); releaseWake(); }
    shownScreen = null;
    document.documentElement.classList.remove('locked');
    return;
  }
  const body = el.querySelector('.screen-body');
  const keep = body && shownScreen === ui.screen ? body.scrollTop : 0;
  const sec = ui.screen === 'builder' ? ui.draft.section : ui.screen === 'player' ? S.active.section : ui.summary.section;
  el.innerHTML = ui.screen === 'builder' ? viewBuilder() : ui.screen === 'player' ? viewPlayer() : viewSummary();
  const resting = ui.screen === 'player' && !!el.querySelector('.rest');
  el.className = `sec-${sec} ${resting ? 'resting' : ''} ${shownScreen ? 'open' : ''}`;
  if (!shownScreen) { void el.offsetHeight; el.classList.add('open'); }
  const nb = el.querySelector('.screen-body');
  if (nb) nb.scrollTop = keep;
  if (ui.screen === 'player') requestWake(); else releaseWake();
  shownScreen = ui.screen;
  document.documentElement.classList.add('locked');
}
let shownSheet = null;
function renderSheet(force) {
  const el = $('#sheet');
  if (!ui.sheet) {
    if (shownSheet) { el.classList.remove('open'); setTimeout(() => { if (!ui.sheet) el.innerHTML = ''; }, 360); }
    shownSheet = null;
    return;
  }
  if (shownSheet === ui.sheet && !force) return;
  const fresh = !shownSheet;
  el.innerHTML = `<div class="backdrop" data-act="close"></div><div class="panel" role="dialog" aria-modal="true"><div class="grabber"></div>${sheetHTML()}</div>`;
  if (fresh) { el.classList.remove('open'); void el.offsetHeight; }
  el.classList.add('open');
  shownSheet = ui.sheet;
}

/* Back button closes the top layer (sheet, then screen) instead of leaving the app */
let guard = false, ignorePop = false;
function syncGuard() {
  const open = !!(ui.sheet || ui.screen);
  if (open && !guard) { history.pushState({ ft: 1 }, ''); guard = true; }
  else if (!open && guard) { guard = false; ignorePop = true; history.back(); }
}
addEventListener('popstate', () => {
  if (ignorePop) { ignorePop = false; return; }
  guard = false;
  if (ui.sheet || ui.screen) { closeTop(); render(); }
});
function closeTop() {
  if (ui.sheet) { ui.sheet = null; return; }
  if (ui.screen === 'builder') ui.draft = null;
  if (ui.screen === 'summary') ui.summary = null;
  ui.screen = null;
}
const openSheet = s => { ui.sheet = s; render(); };
const ask = (title, text, buttons) => openSheet({ type: 'ask', title, text, buttons });

/* ---------- Toast ---------- */
let toastTimer;
function toast(msg, undo) {
  const el = $('#toast');
  el.innerHTML = `<span>${esc(msg)}</span>${undo ? '<button data-act="undo">Undo</button>' : ''}`;
  toast.undo = undo || null;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), undo ? 4500 : 2400);
}

/* ---------- Sound, vibration, wake lock ---------- */
let actx;
function beep(freq = 880, dur = 0.16, vol = 0.18) {
  if (!S.settings.sound) return;
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    if (actx.state === 'suspended') actx.resume();
    const o = actx.createOscillator(), g = actx.createGain(), t = actx.currentTime;
    o.type = 'sine'; o.frequency.value = freq;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(actx.destination); o.start(t); o.stop(t + dur + 0.02);
  } catch { /* no audio */ }
}
function cue() { beep(880, 0.15); setTimeout(() => beep(1320, 0.28), 170); if (navigator.vibrate) navigator.vibrate([140, 70, 140]); }
document.addEventListener('pointerdown', () => { if (S.settings.sound && !actx) beep(440, 0.01, 0.0001); }, { once: true });

let wake = null;
async function requestWake() {
  if (wake || !('wakeLock' in navigator) || document.visibilityState !== 'visible') return;
  try { wake = await navigator.wakeLock.request('screen'); wake.addEventListener('release', () => { wake = null; }); } catch { wake = null; }
}
function releaseWake() { if (wake) { wake.release().catch(() => {}); wake = null; } }
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  if (ui.screen === 'player') { requestWake(); renderScreen(); }
  renderMain();
});

/* ---------- Timers ---------- */
function tick() {
  const a = S.active;
  if (!a) return;
  const now = Date.now();
  const el = fmtClock((now - a.startedAt) / 1000);
  document.querySelectorAll('.js-elapsed').forEach(e => { if (e.textContent !== el) e.textContent = el; });
  if (a.restEnd) {
    const left = (a.restEnd - now) / 1000;
    if (left <= 0) { a.restEnd = null; save(); cue(); if (ui.screen === 'player') renderScreen(); }
    else {
      const r = $('.js-rest'), t = fmtClock(left);
      if (r && r.textContent !== t) r.textContent = t;
      const whole = Math.ceil(left);
      if (whole <= 3 && whole !== tick.restBeep) { tick.restBeep = whole; beep(660, 0.08, 0.12); }
    }
  }
  const c = ui.countdown;
  if (c) {
    const left = (c.end - now) / 1000, whole = Math.ceil(left);
    if (left <= 0) { ui.countdown = null; cue(); completeStep({ i: c.i, j: c.j }); }
    else {
      const e = $('.js-count'), t = fmtClock(left);
      if (e && e.textContent !== t) e.textContent = t;
      if (whole <= 3 && whole !== c.lastBeep) { c.lastBeep = whole; beep(660, 0.08, 0.12); }
    }
  }
}
setInterval(tick, 250);

/* ---------- Workout flow ---------- */
function itemFor(exId) { const ex = getEx(exId); return { exId, sets: ex.sets || 3, amt: ex.amt || 10, weight: '' }; }
function sessionItem(it) {
  const ex = getEx(it.exId);
  if (ex.type === 'climb') return { exId: it.exId, sets: [], done: false };
  const prev = ex.type === 'weight' ? lastSets(it.exId) : null;
  return {
    exId: it.exId,
    sets: Array.from({ length: it.sets }, (_, j) => ({
      amt: it.amt,
      weight: ex.type === 'weight' ? (num(it.weight) ? it.weight : prev ? prev[Math.min(j, prev.length - 1)].weight : '') : '',
      done: false,
    })),
  };
}
function beginWorkout(w) {
  S.active = { id: uid(), workoutId: w.id, name: w.name, section: w.section, rest: w.rest ?? DEFAULT_REST[w.section], startedAt: Date.now(), restEnd: null, climbs: [], items: w.items.map(sessionItem) };
  S.active.pos = nextStep(S.active);
  ui.countdown = null; ui.sheet = null; ui.draft = null; ui.screen = 'player';
  save(); render();
}
function startWorkout(id) {
  const w = S.workouts.find(x => x.id === id);
  if (!w) return;
  if (S.active) {
    if (S.active.workoutId === id) { ui.sheet = null; ui.screen = 'player'; render(); return; }
    ask(`${S.active.name} is still going`, 'Start a new one instead? The one in progress will be thrown away.', [
      { label: `Start ${w.name}`, cls: 'danger', fn: () => beginWorkout(w) },
      { label: 'Go back to it', fn: () => { ui.sheet = null; ui.screen = 'player'; render(); } },
    ]);
    return;
  }
  beginWorkout(w);
}
function completeStep(p) {
  const a = S.active;
  if (!a) return;
  if (p.j === -1) a.items[p.i].done = true; else a.items[p.i].sets[p.j].done = true;
  if (navigator.vibrate) navigator.vibrate(25);
  const n = nextStep(a, p);
  if (!n) { finishWorkout(); return; }
  a.pos = n;
  if (a.rest && p.j !== -1) { a.restEnd = Date.now() + a.rest * 1000; tick.restBeep = null; }
  save(); renderScreen();
}
function finishWorkout() {
  const a = S.active;
  const h = { id: a.id, workoutId: a.workoutId, name: a.name, section: a.section, date: dayKey(new Date(a.startedAt)), startedAt: a.startedAt, endedAt: Date.now(), items: a.items, climbs: a.climbs };
  S.history.push(h);
  S.active = null; ui.countdown = null; ui.sheet = null;
  ui.summary = h; ui.screen = 'summary';
  save(); cue(); render();
}
function commitDraft() {
  const d = ui.draft;
  if (!d.items.length) { toast('Add at least one exercise'); return null; }
  const data = { name: d.name.trim() || defaultName(d), section: d.section, rest: d.rest, items: d.items.map(it => ({ ...it })) };
  let w = d.id && S.workouts.find(x => x.id === d.id);
  if (w) Object.assign(w, data);
  else { w = { id: uid(), created: Date.now(), ...data }; S.workouts.push(w); }
  S.section = d.section;
  save();
  return w;
}
const openBuilder = draft => { ui.draft = draft; ui.openRow = -1; ui.custom = false; ui.sheet = null; ui.screen = 'builder'; render(); };

/* ---------- Actions ---------- */
const act = {
  tab(el) { ui.tab = el.dataset.tab; if (ui.tab === 'food') ui.foodDay = dayKey(); render(); },
  close() { closeTop(); render(); },
  undo() { const u = toast.undo; toast.undo = null; $('#toast').classList.remove('show'); if (u) { u(); save(); render(); } },
  ask(el) { const b = ui.sheet && ui.sheet.buttons[+el.dataset.i]; if (b && b.fn) b.fn(); else { ui.sheet = null; render(); } },
  'hide-tip'() { S.hideTip = true; save(); render(); },
  resume() { ui.screen = 'player'; render(); },

  section(el) { S.section = el.dataset.sec; save(); render(); },
  build() { openBuilder({ id: null, name: '', section: S.section, rest: DEFAULT_REST[S.section], items: [] }); },
  wopen(el) { openSheet({ type: 'workout', id: el.dataset.id }); },
  start(el) { startWorkout(el.dataset.id); },
  edit(el) {
    const w = S.workouts.find(x => x.id === el.dataset.id);
    if (w) openBuilder({ id: w.id, name: w.name, section: w.section, rest: w.rest ?? DEFAULT_REST[w.section], items: w.items.map(it => ({ ...it })) });
  },
  dup(el) {
    const w = S.workouts.find(x => x.id === el.dataset.id);
    if (!w) return;
    S.workouts.splice(S.workouts.indexOf(w) + 1, 0, { ...w, id: uid(), name: `${w.name} copy`, created: Date.now(), items: w.items.map(it => ({ ...it })) });
    save(); ui.sheet = null; render(); toast('Copied');
  },
  wdel(el) {
    const i = S.workouts.findIndex(x => x.id === el.dataset.id);
    if (i < 0) return;
    const [w] = S.workouts.splice(i, 1);
    save(); ui.sheet = null; render();
    toast(`Deleted ${w.name}`, () => S.workouts.splice(i, 0, w));
  },

  // builder
  'draft-sec'(el) {
    const d = ui.draft;
    if (d.rest === DEFAULT_REST[d.section]) d.rest = DEFAULT_REST[el.dataset.sec];
    d.section = el.dataset.sec; renderScreen();
  },
  'row-open'(el) { const i = +el.dataset.i; ui.openRow = ui.openRow === i ? -1 : i; renderScreen(); },
  step(el) {
    const it = ui.draft.items[+el.dataset.i], d = +el.dataset.d;
    if (el.dataset.f === 'sets') it.sets = clamp(it.sets + d, 1, 20);
    else if (getEx(it.exId).type === 'time') it.amt = clamp(it.amt + d * (d > 0 ? (it.amt < 60 ? 5 : it.amt < 300 ? 15 : 60) : (it.amt <= 60 ? 5 : it.amt <= 300 ? 15 : 60)), 5, 3600);
    else it.amt = clamp(it.amt + d, 1, 200);
    renderScreen();
  },
  'item-remove'(el) { ui.draft.items.splice(+el.dataset.i, 1); ui.openRow = -1; renderScreen(); },
  'lib-toggle'(el) {
    const d = ui.draft, id = el.dataset.id, i = d.items.findIndex(it => it.exId === id);
    if (i >= 0) d.items.splice(i, 1); else d.items.push(itemFor(id));
    ui.openRow = -1;
    renderScreen();
  },
  'quick-fill'(el) {
    const d = ui.draft;
    d.items = (QUICK[d.section][el.dataset.q] || []).map(itemFor);
    if (!d.name.trim()) d.name = el.dataset.q;
    renderScreen();
  },
  'custom-open'() { ui.custom = true; renderScreen(); const f = $('.customf input'); if (f) f.focus(); },
  'draft-save'() {
    const w = commitDraft();
    if (!w) return;
    ui.draft = null; ui.screen = null; render(); toast(`Saved ${w.name}`);
  },

  // player
  done() {
    const a = S.active;
    ui.countdown = null;
    if (a.pos.j === -1 && a.items[a.pos.i].done) { const n = nextStep(a, a.pos); if (n) { a.pos = n; save(); renderScreen(); } else finishWorkout(); return; }
    completeStep(a.pos);
  },
  'undo-set'() { const a = S.active, p = a.pos; if (p.j >= 0) a.items[p.i].sets[p.j].done = false; save(); renderScreen(); },
  count() {
    const a = S.active, p = a.pos, c = ui.countdown;
    if (c && c.i === p.i && c.j === p.j) { ui.countdown = null; renderScreen(); return; }
    ui.countdown = { i: p.i, j: p.j, end: Date.now() + num(a.items[p.i].sets[p.j].amt) * 1000 };
    beep(990, 0.1, 0.12); renderScreen();
  },
  adj(el) {
    const a = S.active, p = a.pos, it = a.items[p.i], f = el.dataset.f, d = +el.dataset.d;
    const cur = it.sets[p.j];
    let v;
    if (f === 'weight') v = Math.max(0, Math.round((num(cur.weight) + d * wStep()) * 10) / 10);
    else v = Math.max(getEx(it.exId).type === 'time' ? 5 : 0, num(cur.amt) + d);
    // apply to this set and the ones still to come
    for (let k = p.j; k < it.sets.length; k++) if (k === p.j || !it.sets[k].done) it.sets[k][f] = f === 'weight' ? String(v) : v;
    save(); renderScreen();
  },
  jump(el) {
    const a = S.active, i = clamp(a.pos.i + +el.dataset.d, 0, a.items.length - 1);
    ui.countdown = null; a.restEnd = null; a.pos = firstStepOf(a, i); save(); renderScreen();
  },
  goto(el) { const a = S.active; ui.countdown = null; a.restEnd = null; a.pos = firstStepOf(a, +el.dataset.i); save(); ui.sheet = null; render(); },
  overview() { openSheet({ type: 'overview' }); },
  'rest-step'(el) { const a = S.active; a.rest = clamp((a.rest || 0) + 15 * +el.dataset.d, 0, 600); save(); renderSheet(true); },
  'rest-add'(el) { const a = S.active; if (a.restEnd) { a.restEnd = Math.max(Date.now() + 1000, a.restEnd + +el.dataset.d * 1000); save(); tick(); } },
  'rest-skip'() { S.active.restEnd = null; save(); renderScreen(); },
  'set-add'() { const a = S.active, it = a.items[a.pos.i], l = it.sets[it.sets.length - 1]; it.sets.push({ amt: l.amt, weight: l.weight, done: false }); save(); ui.sheet = null; render(); },
  'set-del'() {
    const a = S.active, it = a.items[a.pos.i];
    if (it.sets.length < 2) return;
    it.sets.pop(); if (a.pos.j >= it.sets.length) a.pos = firstStepOf(a, a.pos.i);
    save(); ui.sheet = null; render();
  },
  'sitem-del'() {
    const a = S.active, i = a.pos.i;
    if (a.items.length < 2) { toast('That’s the last exercise. Use End instead.'); return; }
    a.items.splice(i, 1); ui.countdown = null;
    a.pos = nextStep(a, null) || firstStepOf(a, Math.min(i, a.items.length - 1));
    save(); ui.sheet = null; render();
  },
  grade(el) { ui.grade = el.dataset.g; renderScreen(); },
  climb(el) {
    S.active.climbs.push({ grade: ui.grade, sent: el.dataset.sent === '1', t: Date.now() });
    if (navigator.vibrate) navigator.vibrate(el.dataset.sent === '1' ? [30, 40, 30] : 18);
    save(); renderScreen();
  },
  'climb-undo'() { S.active.climbs.pop(); save(); renderScreen(); },
  finish() {
    const a = S.active, any = steps(a).some(p => stepDone(a, p)) || a.climbs.length;
    const discard = { label: 'Throw it away', cls: 'danger', fn: () => { S.active = null; ui.countdown = null; ui.sheet = null; ui.screen = null; save(); render(); } };
    if (!any) ask('End this workout?', 'Nothing’s logged yet, so there’s nothing to save.', [discard, { label: 'Keep going' }]);
    else ask('End workout?', 'Sets you’ve finished get saved to your log.', [{ label: 'Save and finish', cls: 'go', fn: finishWorkout }, { label: 'Keep going' }, discard]);
  },

  // food
  'food-quick'(el) { const q = quickFoods()[+el.dataset.i]; if (q) addFood(ui.foodDay, q); },
  'food-del'(el) {
    const k = ui.foodDay, list = S.food[k] || [], i = list.findIndex(f => f.id === el.dataset.id);
    if (i < 0) return;
    const [f] = list.splice(i, 1);
    save(); render();
    toast(`Removed ${f.name || 'food'}`, () => (S.food[k] = S.food[k] || []).splice(i, 0, f));
  },
  'food-day'(el) { const n = addDays(ui.foodDay, +el.dataset.d); if (n <= dayKey()) { ui.foodDay = n; render(); } },
  goals() { openSheet({ type: 'goals' }); },
  'use-calc'(el) { S.goals = { kcal: +el.dataset.kcal, protein: +el.dataset.protein }; save(); ui.sheet = null; render(); toast('Goal updated'); },

  // log
  hist(el) { openSheet({ type: 'hist', id: el.dataset.id }); },
  hdel(el) {
    const i = S.history.findIndex(h => h.id === el.dataset.id);
    if (i < 0) return;
    const [h] = S.history.splice(i, 1);
    save(); ui.sheet = null; render(); toast('Deleted', () => S.history.splice(i, 0, h));
  },
  units(el) { S.settings.units = el.dataset.u; save(); renderMain(); $('.settings').open = true; },
  sound(el) { S.settings.sound = el.dataset.v === 'true'; save(); renderMain(); $('.settings').open = true; if (S.settings.sound) beep(); },
  export() {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(S)], { type: 'application/json' }));
    a.download = `fit-tank-backup-${dayKey()}.json`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  },
  import() { $('#import-file').click(); },
  reset() {
    ask('Erase everything?', 'Workouts, food and your log will be gone from this phone.', [
      { label: 'Erase', cls: 'danger', fn: () => { S = fresh(); save(); Object.assign(ui, { sheet: null, screen: null, draft: null, countdown: null, tab: 'train' }); render(); toast('Fresh start'); } },
      { label: 'Cancel' },
    ]);
  },
};

function addFood(k, f) {
  const entry = { id: uid(), name: String(f.name || '').trim(), kcal: Math.round(num(f.kcal)), protein: Math.round(num(f.protein) * 10) / 10, t: k === dayKey() ? Date.now() : parseDay(k).setHours(12) };
  (S.food[k] = S.food[k] || []).push(entry);
  if (entry.name) S.recentFoods = [{ name: entry.name, kcal: entry.kcal, protein: entry.protein }, ...S.recentFoods.filter(r => r.name.toLowerCase() !== entry.name.toLowerCase())].slice(0, 12);
  save(); renderMain();
  toast(`+${fmtInt(entry.kcal)} kcal${entry.name ? ' · ' + entry.name : ''}`, () => { const l = S.food[k], i = l.indexOf(entry); if (i >= 0) l.splice(i, 1); });
}

/* ---------- Events ---------- */
document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]');
  if (!el || el.disabled) return;
  const fn = act[el.dataset.act];
  if (fn) fn(el, e);
});
document.addEventListener('input', e => { if (e.target.dataset.draft === 'name' && ui.draft) ui.draft.name = e.target.value; });
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('[data-draft]')) { e.preventDefault(); e.target.blur(); } });

document.addEventListener('submit', e => {
  const f = e.target, type = f.dataset.form;
  if (!type) return;
  e.preventDefault();
  const v = Object.fromEntries(new FormData(f));
  if (e.submitter && e.submitter.name) v[e.submitter.name] = e.submitter.value;
  if (type === 'food') {
    if (!num(v.kcal) && !num(v.protein)) { toast('Type the calories first'); f.elements.kcal.focus(); return; }
    addFood(f.dataset.day, v);
    const n = $('.addrow input[name=name]'); if (n) n.focus();
  } else if (type === 'custom') {
    const raw = String(v.name || '').trim();
    if (!raw) return;
    const name = raw.charAt(0).toUpperCase() + raw.slice(1), t = v.type || 'reps';
    const ex = { id: 'c-' + uid(), name, sections: [ui.draft.section], group: t === 'weight' ? 'push' : 'core', type: t, sets: 3, amt: t === 'time' ? 30 : 10, tip: '', custom: true };
    S.custom.push(ex); save();
    ui.draft.items.push(itemFor(ex.id)); ui.custom = false;
    renderScreen();
  } else if (type === 'goals') {
    const kcal = Math.round(num(v.kcal)), protein = Math.round(num(v.protein));
    if (kcal < 800 || kcal > 8000) { toast('Calories should be 800 to 8000'); return; }
    S.goals = { kcal, protein: clamp(protein, 0, 500) };
    save(); ui.sheet = null; render(); toast('Goal saved');
  } else if (type === 'calc') {
    const lb = units() === 'lb', age = num(v.age), w = num(v.weight);
    const kg = lb ? w * 0.45359 : w, cm = lb ? (num(v.ft) * 12 + num(v.inch)) * 2.54 : num(v.cm);
    if (!age || !kg || !cm) { toast('Fill in age, weight and height'); return; }
    S.profile = { sex: v.sex, age: v.age, weight: v.weight, ft: v.ft, inch: v.inch, cm: v.cm, act: v.act, goal: v.goal };
    save();
    const tdee = (10 * kg + 6.25 * cm - 5 * age + (v.sex === 'f' ? -161 : 5)) * num(v.act);
    const kcal = Math.round((tdee + { cut: -450, keep: 0, bulk: 250 }[v.goal]) / 50) * 50;
    const protein = Math.round(kg * (v.goal === 'cut' ? 2.0 : 1.8) / 5) * 5;
    $('.js-calc-out').innerHTML = `<p><b>${fmtInt(kcal)} kcal</b> and <b>${protein} g protein</b> a day.</p><p class="muted">You burn about ${fmtInt(tdee)} a day.${v.goal === 'cut' ? ' This loses around 1 lb (0.5 kg) a week.' : ''}</p><button class="go" data-act="use-calc" data-kcal="${kcal}" data-protein="${protein}">Use this</button>`;
  }
});

$('#import-file').addEventListener('change', async e => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    if (!data || data.v !== 1 || !Array.isArray(data.workouts) || !Array.isArray(data.history)) throw new Error('bad');
    ask('Restore this backup?', `${plural(data.workouts.length, 'workout')} and ${plural(data.history.length, 'logged session')}. It replaces what’s on this phone.`, [
      { label: 'Restore', cls: 'go', fn: () => { S = data; const base = fresh(); for (const k in base) if (!(k in S)) S[k] = base[k]; save(); Object.assign(ui, { sheet: null, screen: S.active ? 'player' : null }); render(); toast('Restored'); } },
      { label: 'Cancel' },
    ]);
  } catch { toast('That isn’t a Fit Tank backup'); }
});

let lastDay = dayKey();
setInterval(() => { const k = dayKey(); if (k !== lastDay) { if (ui.foodDay === lastDay) ui.foodDay = k; lastDay = k; renderMain(); } }, 30000);

render();
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
})();
