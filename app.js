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
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  play: '<path d="M8 5.5v13l10.5-6.5z" fill="currentColor" stroke="none"/>',
  stop: '<rect x="7" y="7" width="10" height="10" rx="2" fill="currentColor" stroke="none"/>',
  more: '<circle cx="5" cy="12" r="1.6" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none"/><circle cx="19" cy="12" r="1.6" fill="currentColor" stroke="none"/>',
  up: '<path d="M6 15l6-6 6 6"/>',
  down: '<path d="M6 9l6 6 6-6"/>',
  left: '<path d="M15 6l-6 6 6 6"/>',
  right: '<path d="M9 6l6 6-6 6"/>',
  trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
  bolt: '<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>',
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

function estimate(w) {
  let t = 0;
  for (const it of w.items) {
    const ex = getEx(it.exId);
    if (ex.type === 'climb') { t += 45 * 60; continue; }
    const work = ex.type === 'time' ? it.amt : it.amt * 3.5;
    t += it.sets * (work + (w.rest ?? 60)) + 30;
  }
  return t;
}
const amtText = (ex, amt) => ex.type === 'time' ? fmtSecs(amt) : `${amt}`;
const itemText = (ex, it) => ex.type === 'climb' ? 'Log climbs' : `${it.sets} × ${amtText(ex, it.amt)}${ex.type === 'weight' && num(it.weight) ? ` · ${it.weight} ${units()}` : ''}`;
const preview = w => w.items.slice(0, 3).map(it => esc(getEx(it.exId).name)).join(', ') + (w.items.length > 3 ? ` +${w.items.length - 3}` : '');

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
  const sends = climbs.filter(c => c.sent).length;
  return { sets, reps, volume, tries: climbs.length, sends, top: topGrade(climbs) };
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
  if (ex.type === 'time') return `Last time: ${sets.map(s => fmtSecs(num(s.amt))).join(' / ')}`;
  if (ex.type === 'weight') {
    const ws = sets.map(s => num(s.weight));
    if (ws.every(w => w === ws[0])) return `Last time: ${ws[0] ? ws[0] + ' ' + units() + ' × ' : ''}${sets.map(s => s.amt).join(' / ')}`;
    return `Last time: ${sets.map(s => `${num(s.weight)}×${s.amt}`).join(' · ')}`;
  }
  return `Last time: ${sets.map(s => s.amt).join(' / ')}`;
}
const foodTotals = k => (S.food[k] || []).reduce((t, f) => ({ kcal: t.kcal + num(f.kcal), protein: t.protein + num(f.protein) }), { kcal: 0, protein: 0 });

/* ---------- UI state ---------- */
const ui = {
  tab: 'today', foodDay: dayKey(), screen: S.active ? 'player' : null, sheet: null,
  draft: null, pick: null, grade: 'V3', countdown: null, summary: null,
};
{ const last = S.history.slice().reverse().find(h => h.climbs && h.climbs.length); if (last) ui.grade = last.climbs[last.climbs.length - 1].grade; }

/* ---------- Views: tabs ---------- */
function liveBanner() {
  const a = S.active;
  if (!a || ui.screen === 'player') return '';
  return `<button class="live sec-${a.section}" data-act="resume"><span class="pulse"></span><span class="live-t"><b>${esc(a.name)}</b><small>In progress · <span class="js-elapsed">${fmtClock((Date.now() - a.startedAt) / 1000)}</span></small></span><span class="pill accent">Resume</span></button>`;
}

function ring(p, size, sw, inner) {
  const r = (size - sw) / 2, c = 2 * Math.PI * r, o = c * (1 - clamp(p, 0, 1));
  return `<div class="ring-wrap" style="width:${size}px;height:${size}px"><svg class="ring ${p > 1.02 ? 'over' : ''}" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" aria-hidden="true"><circle class="ring-bg" cx="${size / 2}" cy="${size / 2}" r="${r}" stroke-width="${sw}"/><circle class="ring-fg" cx="${size / 2}" cy="${size / 2}" r="${r}" stroke-width="${sw}" stroke-dasharray="${c.toFixed(2)}" stroke-dashoffset="${o.toFixed(2)}" transform="rotate(-90 ${size / 2} ${size / 2})"/></svg><div class="ring-c">${inner}</div></div>`;
}
function proteinBar(p, goal) {
  return `<div class="meter"><div class="meter-h"><span>Protein</span><span><b>${fmtInt(p)}</b> / ${fmtInt(goal)} g</span></div><div class="bar-line"><i style="width:${clamp(goal ? p / goal : 0, 0, 1) * 100}%"></i></div></div>`;
}

function viewToday() {
  const k = dayKey(), now = new Date();
  const doneToday = S.history.filter(h => h.date === k);
  const plan = S.workouts.find(w => w.id === S.plan[k]);
  const f = foodTotals(k), g = S.goals;
  const left = g.kcal - f.kcal;
  const hour = now.getHours();
  const hello = hour < 5 ? 'Late one.' : hour < 12 ? 'Morning.' : hour < 18 ? 'Afternoon.' : 'Evening.';

  let wk;
  if (doneToday.length) {
    wk = `<div class="done-list">${doneToday.map(h => histRow(h)).join('')}</div>
      <div class="row-btns"><button class="btn ghost" data-act="pick-plan">Do another</button></div>`;
  } else if (plan) {
    wk = `<div class="plan sec-${plan.section}"><span class="chip">${SECTIONS[plan.section].label}</span>
        <h3>${esc(plan.name)}</h3><p class="muted">${plan.items.length} exercises · ~${fmtDur(estimate(plan))}</p>
        <p class="ex-preview">${preview(plan)}</p></div>
      <div class="row-btns"><button class="btn ghost" data-act="pick-plan">Change</button><button class="btn primary sec-${plan.section}" data-act="start" data-id="${plan.id}">${I(IC.play)} Start</button></div>`;
  } else {
    wk = `<p class="muted">Nothing planned yet. Pick one, or build today’s in under a minute.</p>
      <div class="row-btns"><button class="btn ghost" data-act="pick-plan">Pick a workout</button><button class="btn primary" data-act="build" data-today="1">${I(IC.plus)} Build one</button></div>`;
  }

  // this week (Mon–Sun)
  const mon = addDays(k, -((now.getDay() + 6) % 7));
  const days = Array.from({ length: 7 }, (_, i) => addDays(mon, i));
  const weekHist = S.history.filter(h => h.date >= days[0] && h.date <= days[6]);
  const weekMin = weekHist.reduce((t, h) => t + (h.endedAt - h.startedAt) / 60000, 0);
  const week = days.map(d => {
    const hs = S.history.filter(h => h.date === d);
    return `<div class="wday ${d === k ? 'today' : ''} ${d > k ? 'future' : ''}"><span>${WD[parseDay(d).getDay()][0]}</span><b>${parseDay(d).getDate()}</b><span class="wdots">${hs.slice(0, 3).map(h => `<i class="sec-${h.section}"></i>`).join('')}</span></div>`;
  }).join('');

  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const tip = !standalone && !S.hideTip ? `<div class="card tipcard"><div><b>Put Fit Tank on your home screen</b><p class="muted">${ios ? `Tap ${I(IC.share, 'inline')} Share, then <b>Add to Home Screen</b>.` : 'Open your browser menu and tap <b>Install app</b> or <b>Add to Home screen</b>.'} It opens full screen, and your data stays put.</p></div><button class="icon-btn" data-act="hide-tip" aria-label="Dismiss">${I(IC.x)}</button></div>` : '';

  return `
  <header class="top"><div><p class="eyebrow">${WDL[now.getDay()]} ${now.getDate()} ${MON[now.getMonth()]}</p><h1>${hello}</h1></div></header>
  ${liveBanner()}
  ${tip}
  <section class="card"><div class="card-h"><h2>Today’s workout</h2></div>${wk}</section>
  <section class="card tap" data-act="tab" data-tab="food">
    <div class="card-h"><h2>Calories</h2><button class="pill" data-act="add-food" data-day="${k}">${I(IC.plus)} Food</button></div>
    <div class="food-mini">${ring(g.kcal ? f.kcal / g.kcal : 0, 104, 10, `<b>${fmtInt(f.kcal)}</b><small>eaten</small>`)}
      <div class="food-mini-r"><p class="big-num ${left < 0 ? 'neg' : ''}">${fmtInt(Math.abs(left))}<small>${left < 0 ? 'kcal over' : 'kcal left'}</small></p>${proteinBar(f.protein, g.protein)}</div></div>
  </section>
  <section class="card"><div class="card-h"><h2>This week</h2><span class="muted small">${weekHist.length} workout${weekHist.length === 1 ? '' : 's'} · ${fmtInt(weekMin)} min</span></div><div class="week">${week}</div></section>`;
}

function histRow(h) {
  const st = stats(h);
  const bits = [fmtDur((h.endedAt - h.startedAt) / 1000)];
  if (st.sets) bits.push(plural(st.sets, 'set'));
  if (st.tries) bits.push(`${plural(st.sends, 'send')}${st.top ? ' · top ' + st.top : ''}`);
  return `<button class="hrow sec-${h.section}" data-act="hist" data-id="${h.id}"><span class="tick">${I(IC.check)}</span><span class="hrow-t"><b>${esc(h.name)}</b><small>${bits.join(' · ')}</small></span>${I(IC.right, 'chev')}</button>`;
}

function segSections(cur, act) {
  return `<div class="seg" role="tablist">${SEC_KEYS.map(s => `<button class="sec-${s} ${cur === s ? 'on' : ''}" role="tab" aria-selected="${cur === s}" data-act="${act}" data-sec="${s}"><i class="dot"></i>${SECTIONS[s].label}</button>`).join('')}</div>`;
}

function viewTrain() {
  const sec = S.section;
  const list = S.workouts.filter(w => w.section === sec);
  const planId = S.plan[dayKey()];
  return `
  <header class="top"><h1>Train</h1></header>
  ${liveBanner()}
  <div class="sticky-seg">${segSections(sec, 'section')}</div>
  <p class="sec-sub">${SECTIONS[sec].sub}</p>
  <button class="cta sec-${sec}" data-act="build">${I(IC.plus)} Build a ${SECTIONS[sec].label.toLowerCase()} workout</button>
  ${list.length ? list.map(w => `
    <article class="wcard sec-${w.section}">
      <button class="wcard-main" data-act="wopen" data-id="${w.id}">
        <h3>${esc(w.name)}${w.id === planId ? ' <span class="chip">Today</span>' : ''}</h3>
        <p>${w.items.length} exercise${w.items.length === 1 ? '' : 's'} · ~${fmtDur(estimate(w))}</p>
        <p class="ex-preview">${preview(w)}</p>
      </button>
      <button class="play" data-act="start" data-id="${w.id}" aria-label="Start ${esc(w.name)}">${I(IC.play)}</button>
    </article>`).join('') : `<div class="empty"><p>No ${SECTIONS[sec].label.toLowerCase()} workouts yet.</p><p class="muted">Build one above and it’ll live here.</p></div>`}`;
}

function viewFood() {
  const k = ui.foodDay, today = dayKey();
  const entries = S.food[k] || [];
  const f = foodTotals(k), g = S.goals, left = g.kcal - f.kcal;
  const quick = quickFoods().slice(0, 6);
  return `
  <header class="top"><h1>Food</h1><button class="pill" data-act="goals">Goals</button></header>
  ${liveBanner()}
  <div class="daynav"><button class="icon-btn" data-act="food-day" data-d="-1" aria-label="Previous day">${I(IC.left)}</button><b>${dayLabel(k)}</b><button class="icon-btn" data-act="food-day" data-d="1" ${k >= today ? 'disabled' : ''} aria-label="Next day">${I(IC.right)}</button></div>
  <section class="card food-hero">
    ${ring(g.kcal ? f.kcal / g.kcal : 0, 168, 14, `<b>${fmtInt(f.kcal)}</b><small>of ${fmtInt(g.kcal)} kcal</small>`)}
    <p class="big-num center ${left < 0 ? 'neg' : ''}">${fmtInt(Math.abs(left))}<small>${left < 0 ? 'kcal over goal' : 'kcal left'}</small></p>
    ${proteinBar(f.protein, g.protein)}
  </section>
  <button class="btn primary block lg" data-act="add-food" data-day="${k}">${I(IC.plus)} Add food</button>
  ${quick.length ? `<div class="quick"><p class="label">Quick add</p><div class="qwrap">${quick.map((q, i) => qchip(q, i, k)).join('')}</div></div>` : ''}
  <section class="card"><div class="card-h"><h2>${dayLabel(k)}</h2><span class="muted small">${entries.length} item${entries.length === 1 ? '' : 's'}</span></div>
    ${entries.length ? `<ul class="food-list">${entries.slice().reverse().map(e => {
      const t = new Date(e.t);
      return `<li><span class="fl-t"><b>${esc(e.name || 'Food')}</b><small>${pad(t.getHours())}:${pad(t.getMinutes())}${num(e.protein) ? ` · ${fmtInt(num(e.protein))} g protein` : ''}</small></span><b class="kcal">${fmtInt(num(e.kcal))}</b><button class="icon-btn" data-act="food-del" data-id="${e.id}" aria-label="Remove ${esc(e.name)}">${I(IC.x)}</button></li>`;
    }).join('')}</ul>` : `<p class="muted">Nothing logged ${k === today ? 'yet today' : 'this day'}.</p>`}
  </section>`;
}
function quickFoods() {
  const seen = new Set(), out = [];
  for (const f of [...S.recentFoods, ...COMMON_FOODS.map(([name, kcal, protein]) => ({ name, kcal, protein }))]) {
    const key = f.name.toLowerCase();
    if (!seen.has(key)) { seen.add(key); out.push(f); }
  }
  return out;
}
const qchip = (q, i, k) => `<button class="qchip" data-act="food-quick" data-i="${i}" data-day="${k}"><b>${esc(q.name)}</b><small>${fmtInt(num(q.kcal))} kcal${num(q.protein) ? ` · ${fmtInt(num(q.protein))} g` : ''}</small></button>`;

function viewLog() {
  const k = dayKey(), since = addDays(k, -6);
  const recent = S.history.filter(h => h.date >= since);
  const totalSec = recent.reduce((t, h) => t + (h.endedAt - h.startedAt) / 1000, 0);
  const sends = recent.reduce((t, h) => t + stats(h).sends, 0);
  const byDay = {};
  for (const h of S.history.slice().reverse()) (byDay[h.date] = byDay[h.date] || []).push(h);
  const u = units();
  return `
  <header class="top"><h1>Log</h1></header>
  ${liveBanner()}
  <section class="card"><div class="card-h"><h2>Last 7 days</h2></div>
    <div class="stats"><div class="stat"><b>${recent.length}</b><small>workouts</small></div><div class="stat"><b>${fmtInt(totalSec / 60)}</b><small>minutes</small></div><div class="stat"><b>${sends}</b><small>sends</small></div></div>
  </section>
  ${Object.keys(byDay).length ? Object.entries(byDay).map(([d, hs]) => `<p class="label">${dayLabel(d)}</p>${hs.map(histRow).join('')}`).join('') : `<div class="empty"><p>No workouts logged yet.</p><p class="muted">Finish one and it shows up here.</p></div>`}
  <section class="card settings"><div class="card-h"><h2>Settings</h2></div>
    <div class="srow"><span>Weight units</span><div class="seg sm">${['lb', 'kg'].map(x => `<button class="${u === x ? 'on' : ''}" data-act="units" data-u="${x}">${x}</button>`).join('')}</div></div>
    <div class="srow"><span>Timer sounds</span><button class="switch ${S.settings.sound ? 'on' : ''}" data-act="sound" role="switch" aria-checked="${S.settings.sound}" aria-label="Timer sounds"><i></i></button></div>
    <div class="srow"><span>Back up your data</span><button class="pill" data-act="export">Export</button></div>
    <div class="srow"><span>Restore a backup</span><button class="pill" data-act="import">Import</button></div>
    <div class="srow"><span>Start over</span><button class="pill danger-text" data-act="reset">Erase all</button></div>
  </section>
  <p class="foot-note">Fit Tank keeps everything on this phone. Export now and then to keep a copy.</p>`;
}

/* ---------- Views: full screens ---------- */
function stepper(val, label, act, i, f) {
  return `<div class="stepper"><button data-act="${act}" data-i="${i}" data-f="${f}" data-d="-1" aria-label="Less ${label}">−</button><span class="val"><b>${val}</b><small>${label}</small></span><button data-act="${act}" data-i="${i}" data-f="${f}" data-d="1" aria-label="More ${label}">+</button></div>`;
}

function viewBuilder() {
  const d = ui.draft;
  const quick = QUICK[d.section] || {};
  const rows = d.items.map((it, i) => {
    const ex = getEx(it.exId);
    let ctrls;
    if (ex.type === 'climb') ctrls = `<p class="muted small">Log each climb by grade while you train.</p>`;
    else {
      ctrls = stepper(it.sets, it.sets === 1 ? 'set' : 'sets', 'step', i, 'sets')
        + stepper(ex.type === 'time' ? fmtSecs(it.amt) : it.amt, ex.type === 'time' ? 'hold' : 'reps', 'step', i, 'amt');
      if (ex.type === 'weight') ctrls += `<label class="wf"><input inputmode="decimal" data-item-w="${i}" value="${esc(it.weight)}" placeholder="–" aria-label="Weight"><small>${units()}</small></label>`;
    }
    return `<li class="brow">
      <div class="brow-head"><span class="num">${i + 1}</span><span class="brow-t"><b>${esc(ex.name)}</b><small>${GROUPS[ex.group] || ''}</small></span>
        <span class="brow-tools"><button class="icon-btn" data-act="move" data-i="${i}" data-d="-1" ${i === 0 ? 'disabled' : ''} aria-label="Move up">${I(IC.up)}</button><button class="icon-btn" data-act="move" data-i="${i}" data-d="1" ${i === d.items.length - 1 ? 'disabled' : ''} aria-label="Move down">${I(IC.down)}</button><button class="icon-btn" data-act="item-remove" data-i="${i}" aria-label="Remove">${I(IC.x)}</button></span></div>
      <div class="brow-ctrls">${ctrls}</div></li>`;
  }).join('');
  return `
  <div class="bar"><button class="link" data-act="close">Cancel</button><h2>${d.id ? 'Edit workout' : 'New workout'}</h2><button class="link strong" data-act="draft-save">Save</button></div>
  <div class="screen-body">
    <input class="title-in" data-draft="name" value="${esc(d.name)}" placeholder="${esc(defaultName(d))}" aria-label="Workout name" autocomplete="off" enterkeyhint="done">
    ${segSections(d.section, 'draft-sec')}
    <div class="srow rest-row"><span>Rest between sets</span>${stepper(d.rest ? fmtSecs(d.rest) : 'none', 'rest', 'rest-step', 0, 'rest')}</div>
    ${!d.items.length ? `<p class="label">Quick fill</p><div class="qwrap">${Object.keys(quick).map(q => `<button class="fchip sec-${d.section}" data-act="quick-fill" data-q="${esc(q)}">${I(IC.bolt)} ${esc(q)}</button>`).join('')}</div><p class="label">Or pick exercises</p>` : ''}
    <ol class="build-list">${rows}</ol>
    <button class="cta sec-${d.section}" data-act="picker" data-target="draft">${I(IC.plus)} Add exercises</button>
    ${d.items.length ? `<p class="muted small center">${d.items.length} exercises · about ${fmtDur(estimate(d))}</p>` : ''}
  </div>
  <div class="foot"><button class="btn ghost" data-act="draft-save">Save</button><button class="btn primary sec-${d.section}" data-act="draft-start">${I(IC.play)} Save &amp; start</button></div>`;
}
function defaultName(d) {
  return `${WDL[new Date().getDay()]} ${SECTIONS[d.section].label.toLowerCase()}`;
}

function viewPlayer() {
  const a = S.active;
  const total = a.items.reduce((n, it) => n + it.sets.length, 0);
  const done = a.items.reduce((n, it) => n + it.sets.filter(s => s.done).length, 0);
  return `
  <div class="bar"><button class="icon-btn" data-act="close" aria-label="Minimise">${I(IC.down)}</button>
    <div class="bar-t"><h2>${esc(a.name)}</h2><span class="js-elapsed mono">${fmtClock((Date.now() - a.startedAt) / 1000)}</span></div>
    <button class="pill accent" data-act="finish">Finish</button></div>
  <div class="pbar"><i style="width:${total ? done / total * 100 : (a.climbs.length ? 100 : 0)}%"></i></div>
  <div class="screen-body">
    ${a.items.map((it, i) => playerItem(it, i)).join('')}
    <button class="cta" data-act="picker" data-target="session">${I(IC.plus)} Add exercise</button>
    <div class="srow rest-row"><span>Rest between sets</span>${stepper(a.rest ? fmtSecs(a.rest) : 'none', 'rest', 'rest-step', 0, 'rest')}</div>
  </div>
  <div class="restbar js-restbar ${a.restEnd ? 'show' : ''}"><i class="js-rest-fill"></i><span class="rest-l">Rest</span><b class="js-rest mono">${a.restEnd ? fmtClock((a.restEnd - Date.now()) / 1000) : '0:00'}</b><button class="pill" data-act="rest-add">+15s</button><button class="pill accent" data-act="rest-skip">Skip</button></div>`;
}

function playerItem(it, i) {
  const ex = getEx(it.exId);
  if (ex.type === 'climb') return climbLog(i);
  const doneN = it.sets.filter(s => s.done).length;
  const last = lastHint(it.exId);
  return `<section class="pex ${it.sets.length && doneN === it.sets.length ? 'complete' : ''}">
    <header class="pex-head"><div><h3>${esc(ex.name)}</h3>${ex.tip ? `<p class="tip">${esc(ex.tip)}</p>` : ''}${last ? `<p class="last">${esc(last)}</p>` : ''}</div><span class="count">${doneN}/${it.sets.length}</span></header>
    <div class="sets">${it.sets.map((s, j) => setRow(ex, s, i, j)).join('')}</div>
    <div class="pex-foot"><button class="mini" data-act="set-add" data-i="${i}">${I(IC.plus)} Set</button>${it.sets.length > 1 ? `<button class="mini" data-act="set-del" data-i="${i}">Remove set</button>` : ''}<span class="grow"></span><button class="mini" data-act="sitem-del" data-i="${i}" aria-label="Remove exercise">${I(IC.trash)}</button></div>
  </section>`;
}
function setRow(ex, s, i, j) {
  const k = `${i}.${j}`;
  let mid;
  if (ex.type === 'time') {
    const cd = ui.countdown && ui.countdown.i === i && ui.countdown.j === j;
    mid = cd
      ? `<button class="timer-btn running" data-act="count" data-i="${i}" data-j="${j}">${I(IC.stop)}<span class="js-count mono">${fmtClock((ui.countdown.end - Date.now()) / 1000)}</span></button>`
      : `<button class="timer-btn" data-act="count" data-i="${i}" data-j="${j}" ${s.done ? 'disabled' : ''}>${s.done ? '' : I(IC.play)}<span>${fmtSecs(num(s.amt))}</span></button>`;
  } else {
    mid = `<label class="nf"><input inputmode="numeric" pattern="[0-9]*" value="${esc(s.amt)}" data-set="${k}" data-f="amt" aria-label="Reps, set ${j + 1}"><small>reps</small></label>`;
    if (ex.type === 'weight') mid += `<label class="nf"><input inputmode="decimal" value="${esc(s.weight)}" data-set="${k}" data-f="weight" placeholder="–" aria-label="Weight, set ${j + 1}"><small>${units()}</small></label>`;
  }
  return `<div class="set ${s.done ? 'done' : ''}"><span class="set-n">${j + 1}</span>${mid}<button class="check" data-act="set-done" data-i="${i}" data-j="${j}" aria-label="${s.done ? 'Undo' : 'Done'} set ${j + 1}" aria-pressed="${!!s.done}">${I(IC.check)}</button></div>`;
}
function climbLog() {
  const cl = S.active.climbs;
  const sends = cl.filter(c => c.sent).length;
  const tally = GRADES.map(g => ({ g, list: cl.filter(c => c.grade === g) })).filter(t => t.list.length).reverse();
  return `<section class="pex climb">
    <header class="pex-head"><div><h3>Climbing</h3><p class="tip">Pick the grade, then log each go.</p></div><span class="count">${sends} send${sends === 1 ? '' : 's'}${cl.length ? ` / ${cl.length}` : ''}</span></header>
    <div class="grades">${GRADES.map(g => `<button class="grade ${ui.grade === g ? 'on' : ''}" data-act="grade" data-g="${g}">${g}</button>`).join('')}</div>
    <div class="climb-btns"><button class="btn ghost" data-act="climb" data-sent="0">Fell</button><button class="btn primary" data-act="climb" data-sent="1">${I(IC.check)} Sent ${ui.grade}</button></div>
    ${tally.length ? `<ul class="tally">${tally.map(t => `<li><b>${t.g}</b><span class="cdots">${t.list.map(c => `<i class="${c.sent ? 'on' : ''}"></i>`).join('')}</span><small>${t.list.filter(c => c.sent).length}/${t.list.length}</small></li>`).join('')}</ul>
      <div class="pex-foot"><button class="mini" data-act="climb-undo">Undo last</button></div>` : ''}
  </section>`;
}

function viewSummary() {
  const h = ui.summary, st = stats(h), u = units();
  const cells = [[fmtDur((h.endedAt - h.startedAt) / 1000), 'time'], [st.sets, st.sets === 1 ? 'set' : 'sets']];
  if (st.reps) cells.push([fmtInt(st.reps), 'reps']);
  if (st.volume) cells.push([fmtInt(st.volume), `${u} lifted`]);
  if (st.tries) cells.push([st.sends, st.sends === 1 ? 'send' : 'sends'], [st.top || '–', 'top grade']);
  return `
  <div class="screen-body summary sec-${h.section}">
    <div class="sum-check">${I(IC.check)}</div>
    <h1>Done.</h1>
    <p class="muted center">${esc(h.name)}</p>
    <div class="stats">${cells.map(([v, l]) => `<div class="stat"><b>${v}</b><small>${l}</small></div>`).join('')}</div>
  </div>
  <div class="foot"><button class="btn primary block" data-act="close">Nice</button></div>`;
}

/* ---------- Views: sheets ---------- */
function sheetHTML() {
  const s = ui.sheet;
  switch (s.type) {
    case 'picker': return sheetPicker();
    case 'workout': return sheetWorkout(s.id);
    case 'plan': return sheetPlan();
    case 'food': return sheetFood(s.day);
    case 'goals': return sheetGoals();
    case 'hist': return sheetHist(s.id);
    case 'ask': return `<h2>${esc(s.title)}</h2>${s.text ? `<p class="muted">${esc(s.text)}</p>` : ''}<div class="stack"><button class="btn block ${s.danger ? 'danger' : 'primary'}" data-act="ask-ok">${esc(s.ok)}</button><button class="btn ghost block" data-act="close">${esc(s.cancel || 'Cancel')}</button></div>`;
  }
  return '';
}

function sheetPicker() {
  const p = ui.pick;
  const groups = [...new Set(allExercises().filter(e => p.all || e.sections.includes(p.section)).map(e => e.group))];
  return `<div class="pick-head"><h2>Add exercises</h2><button class="btn primary sm sec-${p.section} js-pick-add" data-act="pick-done" ${p.sel.length ? '' : 'disabled'}>${p.sel.length ? `Add ${p.sel.length}` : 'Add'}</button></div>
    <input class="in search" type="search" placeholder="Search or type a new one" data-pick-q value="${esc(p.q)}" autocomplete="off" enterkeyhint="search">
    <div class="chips"><button class="fchip ${p.group === 'all' ? 'on' : ''}" data-act="pick-group" data-g="all">All</button>${groups.map(g => `<button class="fchip ${p.group === g ? 'on' : ''}" data-act="pick-group" data-g="${g}">${GROUPS[g]}</button>`).join('')}<button class="fchip ${p.all ? 'on' : ''}" data-act="pick-all">${p.all ? 'All sections' : `+ Other sections`}</button></div>
    <div class="js-pick-list">${pickList()}</div>`;
}
const allExercises = () => [...Object.values(BUILTIN), ...S.custom];
function pickList() {
  const p = ui.pick, q = p.q.trim().toLowerCase();
  const list = allExercises().filter(e =>
    (p.all || q || e.sections.includes(p.section)) &&
    (p.group === 'all' || e.group === p.group) &&
    (!q || e.name.toLowerCase().includes(q)));
  list.sort((a, b) => (b.sections.includes(p.section) - a.sections.includes(p.section)));
  const exact = list.some(e => e.name.toLowerCase() === q);
  return `${q && !exact ? `<div class="custom-new"><p>Add <b>“${esc(p.q.trim())}”</b> as a new exercise:</p><div class="qwrap">
      <button class="fchip" data-act="custom" data-type="reps">Reps</button><button class="fchip" data-act="custom" data-type="time">Timed hold</button><button class="fchip" data-act="custom" data-type="weight">Weights</button></div></div>` : ''}
    ${list.map(e => {
      const on = p.sel.includes(e.id);
      return `<button class="pick-row sec-${p.section} ${on ? 'on' : ''}" data-act="pick-toggle" data-id="${esc(e.id)}"><span class="tick">${I(IC.check)}</span><span class="pick-t"><b>${esc(e.name)}</b><small>${GROUPS[e.group] || ''}${e.type === 'climb' ? '' : ` · ${e.sets} × ${amtText(e, e.amt)}`}${p.all || q ? ` · ${e.sections.map(s => SECTIONS[s]?.label).filter(Boolean).join(', ')}` : ''}</small></span></button>`;
    }).join('') || (q ? '' : '<p class="muted">Nothing here.</p>')}`;
}

function sheetWorkout(id) {
  const w = S.workouts.find(x => x.id === id);
  if (!w) return '';
  const isToday = S.plan[dayKey()] === w.id;
  return `<div class="sec-${w.section}"><span class="chip">${SECTIONS[w.section].label}</span>
    <h2>${esc(w.name)}</h2><p class="muted">${w.items.length} exercises · ~${fmtDur(estimate(w))} · ${w.rest ? fmtSecs(w.rest) + ' rest' : 'no rest'}</p>
    <ol class="ex-mini">${w.items.map(it => { const ex = getEx(it.exId); return `<li><b>${esc(ex.name)}</b><span>${itemText(ex, it)}</span></li>`; }).join('')}</ol>
    <button class="btn primary block lg" data-act="start" data-id="${w.id}">${I(IC.play)} Start workout</button>
    <div class="grid2">
      <button class="btn ghost" data-act="plan-today" data-id="${w.id}" ${isToday ? 'disabled' : ''}>${isToday ? `${I(IC.check)} Today’s pick` : 'Do it today'}</button>
      <button class="btn ghost" data-act="edit" data-id="${w.id}">Edit</button>
      <button class="btn ghost" data-act="dup" data-id="${w.id}">Duplicate</button>
      <button class="btn danger" data-act="wdel" data-id="${w.id}">Delete</button>
    </div></div>`;
}

function sheetPlan() {
  const cur = S.plan[dayKey()];
  return `<h2>Pick today’s workout</h2>
    ${SEC_KEYS.map(s => { const ws = S.workouts.filter(w => w.section === s); return ws.length ? `<p class="label">${SECTIONS[s].label}</p>${ws.map(w => `<button class="pick-row sec-${s} ${w.id === cur ? 'on' : ''}" data-act="set-plan" data-id="${w.id}"><span class="tick">${I(IC.check)}</span><span class="pick-t"><b>${esc(w.name)}</b><small>${w.items.length} exercises · ~${fmtDur(estimate(w))}</small></span></button>`).join('')}` : ''; }).join('')}
    <div class="stack"><button class="btn primary block" data-act="build" data-today="1">${I(IC.plus)} Build a new one</button>${cur ? `<button class="btn ghost block" data-act="set-plan" data-id="">Clear today’s pick</button>` : ''}</div>`;
}

function sheetFood(k) {
  const quick = quickFoods().slice(0, 14);
  return `<h2>Add food</h2><p class="muted">${dayLabel(k)}</p>
    <form data-form="food" data-day="${k}" autocomplete="off">
      <input class="in" name="name" placeholder="What did you eat?" enterkeyhint="next" aria-label="Food name">
      <div class="row2"><label class="field"><small>Calories</small><input class="in" name="kcal" inputmode="numeric" pattern="[0-9]*" placeholder="0" required></label>
      <label class="field"><small>Protein (g)</small><input class="in" name="protein" inputmode="decimal" placeholder="0"></label></div>
      <button class="btn primary block" type="submit">Add</button>
    </form>
    <p class="label">Tap to add</p><div class="qwrap">${quick.map((q, i) => qchip(q, i, k)).join('')}</div>`;
}

function sheetGoals() {
  const g = S.goals, p = S.profile || {}, lb = units() === 'lb';
  const sel = (name, opts, cur) => `<select class="in" name="${name}">${opts.map(([v, l]) => `<option value="${v}" ${String(cur) === String(v) ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
  return `<h2>Daily goals</h2>
    <form data-form="goals" autocomplete="off">
      <div class="row2"><label class="field"><small>Calories</small><input class="in" name="kcal" inputmode="numeric" value="${g.kcal}"></label>
      <label class="field"><small>Protein (g)</small><input class="in" name="protein" inputmode="numeric" value="${g.protein}"></label></div>
      <button class="btn primary block" type="submit">Save goals</button>
    </form>
    <details class="calc" ${p.weight ? '' : 'open'}><summary>Work it out for me</summary>
      <form data-form="calc" autocomplete="off">
        <div class="row2"><label class="field"><small>Sex</small>${sel('sex', [['m', 'Male'], ['f', 'Female']], p.sex || 'm')}</label><label class="field"><small>Age</small><input class="in" name="age" inputmode="numeric" value="${esc(p.age || '')}"></label></div>
        <div class="row2"><label class="field"><small>Weight (${lb ? 'lb' : 'kg'})</small><input class="in" name="weight" inputmode="decimal" value="${esc(p.weight || '')}"></label>
        ${lb ? `<label class="field"><small>Height (ft / in)</small><span class="row2 tight"><input class="in" name="ft" inputmode="numeric" placeholder="ft" value="${esc(p.ft || '')}"><input class="in" name="inch" inputmode="numeric" placeholder="in" value="${esc(p.inch || '')}"></span></label>`
              : `<label class="field"><small>Height (cm)</small><input class="in" name="cm" inputmode="numeric" value="${esc(p.cm || '')}"></label>`}</div>
        <label class="field"><small>How active</small>${sel('act', [['1.2', 'Mostly sitting'], ['1.375', '1–3 workouts a week'], ['1.55', '4–5 workouts a week'], ['1.725', 'Hard training most days']], p.act || '1.55')}</label>
        <label class="field"><small>Goal</small>${sel('goal', [['cut', 'Get lean and ripped (lose fat)'], ['keep', 'Stay where I am'], ['bulk', 'Build muscle (lean bulk)']], p.goal || 'cut')}</label>
        <button class="btn ghost block" type="submit">Calculate</button>
      </form>
      <div class="calc-out js-calc-out"></div>
    </details>`;
}

function sheetHist(id) {
  const h = S.history.find(x => x.id === id);
  if (!h) return '';
  const st = stats(h), u = units();
  const items = h.items.filter(it => getEx(it.exId).type !== 'climb' && it.sets.some(s => s.done));
  const t = new Date(h.startedAt);
  return `<div class="sec-${h.section}"><span class="chip">${SECTIONS[h.section].label}</span><h2>${esc(h.name)}</h2>
    <p class="muted">${dayLabel(h.date)} · ${pad(t.getHours())}:${pad(t.getMinutes())} · ${fmtDur((h.endedAt - h.startedAt) / 1000)}</p>
    <ol class="ex-mini">${items.map(it => {
      const ex = getEx(it.exId);
      const sets = it.sets.filter(s => s.done).map(s => ex.type === 'time' ? fmtSecs(num(s.amt)) : ex.type === 'weight' && num(s.weight) ? `${num(s.weight)}×${s.amt}` : s.amt);
      return `<li><b>${esc(ex.name)}</b><span>${sets.join(' · ')}${ex.type === 'weight' && it.sets.some(s => num(s.weight)) ? ` ${u}` : ''}</span></li>`;
    }).join('')}
    ${st.tries ? `<li><b>Climbing</b><span>${st.sends} sends / ${st.tries} goes${st.top ? ` · top ${st.top}` : ''}</span></li>` : ''}</ol>
    <button class="btn danger block" data-act="hdel" data-id="${h.id}">Delete from log</button></div>`;
}

/* ---------- Rendering ---------- */
function render() {
  renderMain();
  renderScreen();
  renderSheet();
  syncGuard();
}
let shownTab = null;
function renderMain() {
  const v = { today: viewToday, train: viewTrain, food: viewFood, log: viewLog }[ui.tab];
  $('#app').innerHTML = v();
  document.querySelectorAll('.tab').forEach(t => t.classList.toggle('on', t.dataset.tab === ui.tab));
  if (shownTab !== ui.tab) { window.scrollTo(0, 0); shownTab = ui.tab; }
}

let shownScreen = null;
function renderScreen() {
  const el = $('#screen');
  if (ui.screen === 'player' && !S.active) ui.screen = null;
  if (!ui.screen) {
    if (shownScreen) {
      el.classList.remove('open');
      setTimeout(() => { if (!ui.screen) el.innerHTML = ''; }, 420);
      releaseWake();
    }
    shownScreen = null;
    document.documentElement.classList.remove('locked');
    return;
  }
  const body = el.querySelector('.screen-body');
  const keep = body && shownScreen === ui.screen ? body.scrollTop : 0;
  const sec = ui.screen === 'builder' ? ui.draft.section : ui.screen === 'player' ? S.active.section : ui.summary.section;
  el.innerHTML = ui.screen === 'builder' ? viewBuilder() : ui.screen === 'player' ? viewPlayer() : viewSummary();
  el.className = `screen sec-${sec} ${shownScreen ? 'open' : ''}`;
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
    if (shownSheet) {
      el.classList.remove('open');
      setTimeout(() => { if (!ui.sheet) el.innerHTML = ''; }, 360);
    }
    shownSheet = null;
    return;
  }
  if (shownSheet === ui.sheet && !force) return;
  const fresh = !shownSheet;
  const panel = el.querySelector('.panel');
  const keep = panel && !fresh ? panel.scrollTop : 0;
  el.innerHTML = `<div class="backdrop" data-act="close"></div><div class="panel" role="dialog" aria-modal="true"><div class="grabber"></div>${sheetHTML()}</div>`;
  if (fresh) { el.classList.remove('open'); void el.offsetHeight; }
  el.classList.add('open');
  if (!fresh) el.querySelector('.panel').scrollTop = keep;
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

/* ---------- Toast ---------- */
let toastTimer;
function toast(msg, undo) {
  const el = $('#toast');
  el.innerHTML = `<span>${esc(msg)}</span>${undo ? '<button data-act="undo">Undo</button>' : ''}`;
  toast.undo = undo || null;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), undo ? 4500 : 2600);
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
function cue() {
  beep(880, 0.15); setTimeout(() => beep(1320, 0.28), 170);
  if (navigator.vibrate) navigator.vibrate([140, 70, 140]);
}
document.addEventListener('pointerdown', () => { if (S.settings.sound && !actx) beep(440, 0.01, 0.0001); }, { once: true });

let wake = null;
async function requestWake() {
  if (wake || !('wakeLock' in navigator) || document.visibilityState !== 'visible') return;
  try { wake = await navigator.wakeLock.request('screen'); wake.addEventListener('release', () => { wake = null; }); } catch { wake = null; }
}
function releaseWake() { if (wake) { wake.release().catch(() => {}); wake = null; } }
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') { if (ui.screen === 'player') requestWake(); if (ui.tab === 'today' || ui.tab === 'food') renderMain(); }
});

/* ---------- Timers (elapsed, rest, timed sets) ---------- */
function startRest() {
  const a = S.active;
  if (!a || !a.rest) return;
  const remaining = a.items.some(it => it.sets.some(s => !s.done));
  if (!remaining) return;
  a.restEnd = Date.now() + a.rest * 1000;
  a.restTotal = a.rest;
}
function tick() {
  const a = S.active;
  if (!a) return;
  const now = Date.now();
  const el = fmtClock((now - a.startedAt) / 1000);
  document.querySelectorAll('.js-elapsed').forEach(e => { if (e.textContent !== el) e.textContent = el; });

  if (a.restEnd) {
    const left = (a.restEnd - now) / 1000;
    if (left <= 0) { a.restEnd = null; save(); cue(); }
    const bar = $('.js-restbar');
    if (bar) {
      bar.classList.toggle('show', !!a.restEnd);
      if (a.restEnd) {
        const t = fmtClock(left);
        const r = $('.js-rest'); if (r.textContent !== t) r.textContent = t;
        $('.js-rest-fill').style.transform = `scaleX(${clamp(left / (a.restTotal || a.rest || 1), 0, 1)})`;
      }
    }
  }

  const c = ui.countdown;
  if (c) {
    const left = (c.end - now) / 1000;
    const whole = Math.ceil(left);
    if (left <= 0) {
      ui.countdown = null;
      const s = a.items[c.i] && a.items[c.i].sets[c.j];
      if (s) s.done = true;
      cue(); startRest(); save();
      if (ui.screen === 'player') renderScreen();
    } else {
      const e = $('.js-count'); const t = fmtClock(left);
      if (e && e.textContent !== t) e.textContent = t;
      if (whole <= 3 && whole !== c.lastBeep) { c.lastBeep = whole; beep(660, 0.08, 0.12); }
    }
  }
}
setInterval(tick, 250);

/* ---------- Workouts ---------- */
function newDraft(section, forToday) {
  return { id: null, name: '', section, rest: DEFAULT_REST[section], items: [], forToday: !!forToday };
}
function itemFor(exId) {
  const ex = getEx(exId);
  return { exId, sets: ex.sets || 3, amt: ex.amt || 10, weight: '' };
}
function commitDraft() {
  const d = ui.draft;
  if (!d.items.length) { toast('Add at least one exercise'); return null; }
  const name = d.name.trim() || defaultName(d);
  let w = d.id && S.workouts.find(x => x.id === d.id);
  const data = { name, section: d.section, rest: d.rest, items: d.items.map(it => ({ ...it })) };
  if (w) Object.assign(w, data);
  else { w = { id: uid(), created: Date.now(), ...data }; S.workouts.push(w); }
  if (d.forToday) S.plan[dayKey()] = w.id;
  S.section = d.section;
  save();
  return w;
}
function sessionItem(it) {
  const ex = getEx(it.exId);
  if (ex.type === 'climb') return { exId: it.exId, sets: [] };
  const prev = ex.type === 'weight' ? lastSets(it.exId) : null;
  const sets = Array.from({ length: it.sets }, (_, j) => {
    let weight = '';
    if (ex.type === 'weight') weight = num(it.weight) ? it.weight : (prev ? prev[Math.min(j, prev.length - 1)].weight : '');
    return { amt: it.amt, weight, done: false };
  });
  return { exId: it.exId, sets };
}
function beginWorkout(w) {
  S.active = {
    id: uid(), workoutId: w.id, name: w.name, section: w.section, rest: w.rest ?? DEFAULT_REST[w.section],
    startedAt: Date.now(), restEnd: null, climbs: [], items: w.items.map(sessionItem),
  };
  ui.countdown = null;
  save();
  ui.sheet = null; ui.draft = null;
  ui.screen = 'player';
  render();
}
function startWorkout(id) {
  const w = S.workouts.find(x => x.id === id);
  if (!w) return;
  if (S.active) {
    if (S.active.workoutId === id) { ui.sheet = null; ui.screen = 'player'; render(); return; }
    openSheet({ type: 'ask', title: `${S.active.name} is still going`, text: 'Starting this one throws away the one in progress.', ok: `Start ${w.name}`, danger: true, cancel: 'Keep the current one', onOk: () => beginWorkout(w) });
    return;
  }
  beginWorkout(w);
}
function finishWorkout() {
  const a = S.active;
  const h = { id: a.id, workoutId: a.workoutId, name: a.name, section: a.section, date: dayKey(new Date(a.startedAt)), startedAt: a.startedAt, endedAt: Date.now(), items: a.items, climbs: a.climbs };
  S.history.push(h);
  S.active = null;
  ui.countdown = null;
  save();
  ui.sheet = null;
  ui.summary = h;
  ui.screen = 'summary';
  cue();
  render();
}

/* ---------- Actions ---------- */
const act = {
  tab(el, e) {
    if (e && e.target.closest('[data-act]') !== el) return;
    ui.tab = el.dataset.tab;
    if (ui.tab === 'food') ui.foodDay = dayKey();
    render();
  },
  close() { closeTop(); render(); },
  undo() { const u = toast.undo; toast.undo = null; $('#toast').classList.remove('show'); if (u) { u(); save(); render(); } },
  'hide-tip'() { S.hideTip = true; save(); render(); },
  resume() { ui.screen = 'player'; render(); },

  section(el) { S.section = el.dataset.sec; save(); render(); },
  build(el) {
    const today = el.dataset.today === '1';
    ui.sheet = null;
    ui.draft = newDraft(ui.tab === 'train' ? S.section : (S.section || 'home'), today);
    ui.screen = 'builder';
    render();
  },
  wopen(el) { openSheet({ type: 'workout', id: el.dataset.id }); },
  start(el) { startWorkout(el.dataset.id); },
  'plan-today'(el) { S.plan[dayKey()] = el.dataset.id; save(); ui.sheet = null; render(); toast('Set as today’s workout'); },
  'pick-plan'() { openSheet({ type: 'plan' }); },
  'set-plan'(el) {
    const k = dayKey();
    if (el.dataset.id) S.plan[k] = el.dataset.id; else delete S.plan[k];
    save(); ui.sheet = null; render();
  },
  edit(el) {
    const w = S.workouts.find(x => x.id === el.dataset.id);
    if (!w) return;
    ui.draft = { id: w.id, name: w.name, section: w.section, rest: w.rest ?? DEFAULT_REST[w.section], items: w.items.map(it => ({ ...it })), forToday: false };
    ui.sheet = null; ui.screen = 'builder'; render();
  },
  dup(el) {
    const w = S.workouts.find(x => x.id === el.dataset.id);
    if (!w) return;
    const copy = { ...w, id: uid(), name: `${w.name} (copy)`, created: Date.now(), items: w.items.map(it => ({ ...it })) };
    S.workouts.splice(S.workouts.indexOf(w) + 1, 0, copy);
    save(); ui.sheet = null; render(); toast('Duplicated');
  },
  wdel(el) {
    const w = S.workouts.find(x => x.id === el.dataset.id);
    if (!w) return;
    const i = S.workouts.indexOf(w);
    S.workouts.splice(i, 1);
    save(); ui.sheet = null; render();
    toast(`Deleted ${w.name}`, () => S.workouts.splice(i, 0, w));
  },

  // builder
  'draft-sec'(el) {
    const d = ui.draft;
    if (d.rest === DEFAULT_REST[d.section]) d.rest = DEFAULT_REST[el.dataset.sec];
    d.section = el.dataset.sec;
    render();
  },
  step(el) {
    const it = ui.draft.items[+el.dataset.i], d = +el.dataset.d;
    if (el.dataset.f === 'sets') it.sets = clamp(it.sets + d, 1, 20);
    else {
      const ex = getEx(it.exId);
      if (ex.type === 'time') {
        const s = d > 0 ? (it.amt < 60 ? 5 : it.amt < 300 ? 15 : 60) : (it.amt <= 60 ? 5 : it.amt <= 300 ? 15 : 60);
        it.amt = clamp(it.amt + d * s, 5, 3600);
      } else it.amt = clamp(it.amt + d, 1, 200);
    }
    renderScreen();
  },
  'rest-step'(el) {
    const tgt = ui.screen === 'player' ? S.active : ui.draft;
    tgt.rest = clamp((tgt.rest || 0) + 15 * +el.dataset.d, 0, 600);
    if (ui.screen === 'player') save();
    renderScreen();
  },
  move(el) {
    const items = ui.draft.items, i = +el.dataset.i, j = i + +el.dataset.d;
    if (j < 0 || j >= items.length) return;
    [items[i], items[j]] = [items[j], items[i]];
    renderScreen();
  },
  'item-remove'(el) { ui.draft.items.splice(+el.dataset.i, 1); renderScreen(); },
  'quick-fill'(el) {
    const d = ui.draft, ids = QUICK[d.section][el.dataset.q] || [];
    d.items = ids.map(itemFor);
    if (!d.name.trim()) d.name = `${el.dataset.q}${d.section === 'home' ? ' · home' : ''}`;
    renderScreen();
  },
  'draft-save'() {
    const w = commitDraft();
    if (!w) return;
    ui.draft = null; ui.screen = null;
    render();
    toast(`Saved ${w.name}`);
  },
  'draft-start'() {
    const w = commitDraft();
    if (!w) return;
    startWorkout(w.id);
  },

  // picker
  picker(el) {
    const target = el.dataset.target;
    const section = target === 'draft' ? ui.draft.section : S.active.section;
    ui.pick = { target, section, q: '', group: 'all', all: false, sel: [] };
    openSheet({ type: 'picker' });
  },
  'pick-group'(el) { ui.pick.group = el.dataset.g; renderSheet(true); },
  'pick-all'() { ui.pick.all = !ui.pick.all; ui.pick.group = 'all'; renderSheet(true); },
  'pick-toggle'(el) {
    const p = ui.pick, id = el.dataset.id, i = p.sel.indexOf(id);
    if (i >= 0) p.sel.splice(i, 1); else p.sel.push(id);
    el.classList.toggle('on', i < 0);
    const b = $('.js-pick-add');
    b.textContent = p.sel.length ? `Add ${p.sel.length}` : 'Add';
    b.disabled = !p.sel.length;
  },
  custom(el) {
    const p = ui.pick, raw = p.q.trim(), name = raw.charAt(0).toUpperCase() + raw.slice(1);
    if (!name) return;
    const type = el.dataset.type;
    const ex = { id: 'c-' + uid(), name, sections: [p.section], group: 'core', type, sets: 3, amt: type === 'time' ? 30 : 10, tip: '', custom: true };
    if (type === 'weight') ex.group = 'push';
    S.custom.push(ex); save();
    p.sel.push(ex.id); p.q = '';
    renderSheet(true);
    toast(`Added ${name} to your exercises`);
  },
  'pick-done'() {
    const p = ui.pick;
    if (p.target === 'draft') ui.draft.items.push(...p.sel.map(itemFor));
    else if (S.active) { S.active.items.push(...p.sel.map(id => sessionItem(itemFor(id)))); save(); }
    ui.pick = null; ui.sheet = null;
    render();
    const body = $('#screen .screen-body');
    if (body) body.scrollTo({ top: body.scrollHeight, behavior: 'smooth' });
  },

  // player
  'set-done'(el) {
    const a = S.active, i = +el.dataset.i, j = +el.dataset.j;
    const s = a.items[i].sets[j];
    s.done = !s.done;
    if (ui.countdown && ui.countdown.i === i && ui.countdown.j === j) ui.countdown = null;
    if (s.done) { startRest(); if (navigator.vibrate) navigator.vibrate(18); }
    save(); renderScreen();
  },
  count(el) {
    const i = +el.dataset.i, j = +el.dataset.j, c = ui.countdown;
    if (c && c.i === i && c.j === j) { ui.countdown = null; renderScreen(); return; }
    const s = S.active.items[i].sets[j];
    S.active.restEnd = null;
    ui.countdown = { i, j, end: Date.now() + num(s.amt) * 1000 };
    beep(990, 0.1, 0.12);
    save(); renderScreen();
  },
  'set-add'(el) {
    const it = S.active.items[+el.dataset.i], last = it.sets[it.sets.length - 1];
    it.sets.push(last ? { amt: last.amt, weight: last.weight, done: false } : { ...sessionItem(itemFor(it.exId)).sets[0] });
    save(); renderScreen();
  },
  'set-del'(el) {
    const it = S.active.items[+el.dataset.i];
    if (it.sets.length > 1) it.sets.pop();
    ui.countdown = null;
    save(); renderScreen();
  },
  'sitem-del'(el) {
    const i = +el.dataset.i, it = S.active.items[i];
    S.active.items.splice(i, 1);
    ui.countdown = null;
    save(); renderScreen();
    toast(`Removed ${getEx(it.exId).name}`, () => S.active && S.active.items.splice(i, 0, it));
  },
  'rest-add'() { const a = S.active; if (a.restEnd) { a.restEnd += 15000; a.restTotal = (a.restTotal || a.rest) + 15; save(); tick(); } },
  'rest-skip'() { S.active.restEnd = null; save(); tick(); },
  grade(el) { ui.grade = el.dataset.g; renderScreen(); },
  climb(el) {
    S.active.climbs.push({ grade: ui.grade, sent: el.dataset.sent === '1', t: Date.now() });
    if (navigator.vibrate) navigator.vibrate(el.dataset.sent === '1' ? [30, 40, 30] : 18);
    save(); renderScreen();
  },
  'climb-undo'() { S.active.climbs.pop(); save(); renderScreen(); },
  finish() {
    const a = S.active;
    const done = a.items.reduce((n, it) => n + it.sets.filter(s => s.done).length, 0);
    const left = a.items.reduce((n, it) => n + it.sets.filter(s => !s.done).length, 0);
    if (!done && !a.climbs.length) {
      openSheet({ type: 'ask', title: 'Nothing logged yet', text: 'End this workout without saving it?', ok: 'Discard workout', danger: true, cancel: 'Keep going',
        onOk: () => { S.active = null; ui.countdown = null; save(); ui.sheet = null; ui.screen = null; render(); } });
      return;
    }
    if (left) {
      openSheet({ type: 'ask', title: 'Finish now?', text: `${done} set${done === 1 ? '' : 's'} done, ${left} still to go. Only the finished sets are saved.`, ok: 'Finish workout', cancel: 'Keep going', onOk: finishWorkout });
      return;
    }
    finishWorkout();
  },
  'ask-ok'() { const fn = ui.sheet && ui.sheet.onOk; if (fn) fn(); },

  // food
  'add-food'(el, e) { e.stopPropagation(); openSheet({ type: 'food', day: el.dataset.day || ui.foodDay }); },
  'food-quick'(el) {
    const q = quickFoods()[+el.dataset.i];
    if (q) addFood(el.dataset.day, q);
  },
  'food-del'(el) {
    const k = ui.foodDay, list = S.food[k] || [], i = list.findIndex(f => f.id === el.dataset.id);
    if (i < 0) return;
    const [f] = list.splice(i, 1);
    save(); render();
    toast(`Removed ${f.name || 'food'}`, () => { (S.food[k] = S.food[k] || []).splice(i, 0, f); });
  },
  'food-day'(el) {
    const n = addDays(ui.foodDay, +el.dataset.d);
    if (n > dayKey()) return;
    ui.foodDay = n; render();
  },
  goals() { openSheet({ type: 'goals' }); },
  'use-calc'(el) {
    S.goals = { kcal: +el.dataset.kcal, protein: +el.dataset.protein };
    save(); ui.sheet = null; render(); toast('Goals updated');
  },

  // log
  hist(el) { openSheet({ type: 'hist', id: el.dataset.id }); },
  hdel(el) {
    const i = S.history.findIndex(h => h.id === el.dataset.id);
    if (i < 0) return;
    const [h] = S.history.splice(i, 1);
    save(); ui.sheet = null; render();
    toast('Workout deleted', () => S.history.splice(i, 0, h));
  },
  units(el) { S.settings.units = el.dataset.u; save(); render(); },
  sound() { S.settings.sound = !S.settings.sound; save(); render(); if (S.settings.sound) beep(); },
  export() {
    const blob = new Blob([JSON.stringify(S)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `fit-tank-backup-${dayKey()}.json`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  },
  import() { $('#import-file').click(); },
  reset() {
    openSheet({ type: 'ask', title: 'Erase everything?', text: 'Workouts, food and your log will be gone from this phone. Export first if you want a copy.', ok: 'Erase all', danger: true,
      onOk: () => { S = fresh(); save(); Object.assign(ui, { sheet: null, screen: null, draft: null, countdown: null, tab: 'today' }); render(); toast('Fresh start'); } });
  },
};

function addFood(k, f) {
  const entry = { id: uid(), name: String(f.name || '').trim(), kcal: Math.round(num(f.kcal)), protein: Math.round(num(f.protein) * 10) / 10, t: k === dayKey() ? Date.now() : parseDay(k).setHours(12) };
  (S.food[k] = S.food[k] || []).push(entry);
  if (entry.name) {
    S.recentFoods = [{ name: entry.name, kcal: entry.kcal, protein: entry.protein }, ...S.recentFoods.filter(r => r.name.toLowerCase() !== entry.name.toLowerCase())].slice(0, 12);
  }
  save();
  ui.foodDay = k;
  renderMain();
  toast(`Added ${entry.name || 'food'} · ${fmtInt(entry.kcal)} kcal`, () => { const l = S.food[k]; const i = l.indexOf(entry); if (i >= 0) l.splice(i, 1); });
}

/* ---------- Events ---------- */
document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]');
  if (!el || el.disabled) return;
  const fn = act[el.dataset.act];
  if (fn) fn(el, e);
});

document.addEventListener('input', e => {
  const t = e.target;
  if (t.dataset.draft === 'name' && ui.draft) ui.draft.name = t.value;
  else if (t.dataset.itemW != null && ui.draft) { const it = ui.draft.items[+t.dataset.itemW]; if (it) it.weight = t.value.trim(); }
  else if (t.dataset.set && S.active) {
    const [i, j] = t.dataset.set.split('.').map(Number);
    const s = S.active.items[i] && S.active.items[i].sets[j];
    if (s) { s[t.dataset.f] = t.dataset.f === 'amt' ? Math.max(0, Math.round(num(t.value))) : t.value.trim(); save(); }
  } else if ('pickQ' in t.dataset && ui.pick) { ui.pick.q = t.value; $('.js-pick-list').innerHTML = pickList(); }
});

// Enter in a field just closes the keyboard
document.addEventListener('keydown', e => {
  if (e.key === 'Enter' && e.target.matches('[data-draft], [data-set], [data-item-w], [data-pick-q]')) { e.preventDefault(); e.target.blur(); }
});

document.addEventListener('submit', e => {
  const f = e.target, type = f.dataset.form;
  if (!type) return;
  e.preventDefault();
  const v = Object.fromEntries(new FormData(f));
  if (type === 'food') {
    if (!num(v.kcal) && !num(v.protein)) { toast('Add the calories'); return; }
    addFood(f.dataset.day, v);
    f.reset(); f.elements.name.focus();
  } else if (type === 'goals') {
    const kcal = Math.round(num(v.kcal)), protein = Math.round(num(v.protein));
    if (kcal < 800 || kcal > 8000) { toast('Calories should be between 800 and 8000'); return; }
    S.goals = { kcal, protein: clamp(protein, 0, 500) };
    save(); ui.sheet = null; render(); toast('Goals saved');
  } else if (type === 'calc') {
    const lb = units() === 'lb';
    const age = num(v.age), w = num(v.weight);
    const kg = lb ? w * 0.45359 : w;
    const cm = lb ? (num(v.ft) * 12 + num(v.inch)) * 2.54 : num(v.cm);
    if (!age || !kg || !cm) { toast('Fill in age, weight and height'); return; }
    S.profile = { sex: v.sex, age: v.age, weight: v.weight, ft: v.ft, inch: v.inch, cm: v.cm, act: v.act, goal: v.goal };
    save();
    const bmr = 10 * kg + 6.25 * cm - 5 * age + (v.sex === 'f' ? -161 : 5);
    const tdee = bmr * num(v.act);
    const kcal = Math.round((tdee + { cut: -450, keep: 0, bulk: 250 }[v.goal]) / 50) * 50;
    const protein = Math.round(kg * (v.goal === 'cut' ? 2.0 : 1.8) / 5) * 5;
    const why = { cut: 'A steady cut: about half a kilo (1 lb) of fat a week while you keep your muscle.', keep: 'Enough to hold your weight while you train.', bulk: 'A small surplus to build muscle without much fat.' }[v.goal];
    $('.js-calc-out').innerHTML = `<p>Eat about <b>${fmtInt(kcal)} kcal</b> and <b>${protein} g protein</b> a day.</p><p class="muted small">${why} Your body burns roughly ${fmtInt(tdee)} kcal a day.</p><button class="btn primary block" data-act="use-calc" data-kcal="${kcal}" data-protein="${protein}">Use these goals</button>`;
  }
});

$('#import-file').addEventListener('change', async e => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    if (!data || data.v !== 1 || !Array.isArray(data.workouts) || !Array.isArray(data.history)) throw new Error('bad');
    openSheet({ type: 'ask', title: 'Restore this backup?', text: `It has ${data.workouts.length} workouts and ${data.history.length} logged sessions. It replaces what’s on this phone now.`, ok: 'Restore',
      onOk: () => { S = data; const base = fresh(); for (const k in base) if (!(k in S)) S[k] = base[k]; save(); Object.assign(ui, { sheet: null, screen: S.active ? 'player' : null }); render(); toast('Backup restored'); } });
  } catch { toast('That file isn’t a Fit Tank backup'); }
});

// Keep "today" honest when the app stays open past midnight
let lastDay = dayKey();
setInterval(() => { const k = dayKey(); if (k !== lastDay) { if (ui.foodDay === lastDay) ui.foodDay = k; lastDay = k; renderMain(); } }, 30000);

render();

if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
})();
