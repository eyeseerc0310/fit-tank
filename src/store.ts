/* App state, loaded from IndexedDB at start and written through on every change. */
import * as db from './db';
import type { Active, Exercise, Project, Session, Settings, Workout } from './types';

const defaultUnits = /^en-(US|LR)|^my/i.test(navigator.language || '') ? 'lb' : 'kg';

export const defaultSettings = (): Settings => ({
  theme: 'dark',
  units: defaultUnits,
  length: defaultUnits === 'lb' ? 'ftin' : 'cm',
  weekStart: 'mon',
  rest: { home: 45, gym: 90, boulder: 120 },
  sound: true,
  vibration: true,
  equipment: ['chair'],
  gradeSystem: 'v',
  colours: ['White', 'Yellow', 'Green', 'Blue', 'Red', 'Black'],
  bodyweight: 75,
});

export const state = {
  settings: defaultSettings(),
  workouts: [] as Workout[],
  sessions: [] as Session[],
  projects: [] as Project[],
  custom: [] as Exercise[],
  active: null as Active | null,
  seeded: false,
};

let saveError = false;
const guard = (p: Promise<unknown>): void => {
  p.catch(err => {
    console.error(err);
    if (!saveError) { saveError = true; window.dispatchEvent(new CustomEvent('store:error')); }
  });
};

export async function load(): Promise<void> {
  const [settings, workouts, sessions, projects, custom, active, seeded] = await Promise.all([
    db.kvGet<Settings>('settings'),
    db.getAll<Workout>('workouts'),
    db.getAll<Session>('sessions'),
    db.getAll<Project>('projects'),
    db.getAll<Exercise>('exercises'),
    db.kvGet<Active>('active'),
    db.kvGet<boolean>('seeded'),
  ]);
  state.settings = { ...defaultSettings(), ...(settings ?? {}) };
  state.workouts = workouts.sort((a, b) => a.created - b.created);
  state.sessions = sessions.sort((a, b) => a.startedAt - b.startedAt);
  state.projects = projects.sort((a, b) => a.created - b.created);
  state.custom = custom;
  state.active = active ?? null;
  state.seeded = !!seeded;
  if (navigator.storage?.persist) navigator.storage.persist().catch(() => {});
}

export function setSettings(patch: Partial<Settings>): void {
  Object.assign(state.settings, patch);
  guard(db.kvSet('settings', state.settings));
}

export function saveWorkout(w: Workout): void {
  w.updated = Date.now();
  const i = state.workouts.findIndex(x => x.id === w.id);
  if (i >= 0) state.workouts[i] = w; else state.workouts.push(w);
  guard(db.put('workouts', w));
}
export function deleteWorkout(id: string): Workout | undefined {
  const i = state.workouts.findIndex(x => x.id === id);
  if (i < 0) return undefined;
  const [w] = state.workouts.splice(i, 1);
  guard(db.del('workouts', id));
  return w;
}

export function saveSession(s: Session): void {
  const i = state.sessions.findIndex(x => x.id === s.id);
  if (i >= 0) state.sessions[i] = s; else { state.sessions.push(s); state.sessions.sort((a, b) => a.startedAt - b.startedAt); }
  guard(db.put('sessions', s));
}
export function deleteSession(id: string): Session | undefined {
  const i = state.sessions.findIndex(x => x.id === id);
  if (i < 0) return undefined;
  const [s] = state.sessions.splice(i, 1);
  guard(db.del('sessions', id));
  return s;
}

export function saveProject(p: Project): void {
  const i = state.projects.findIndex(x => x.id === p.id);
  if (i >= 0) state.projects[i] = p; else state.projects.push(p);
  guard(db.put('projects', p));
}
export function deleteProject(id: string): void {
  state.projects = state.projects.filter(p => p.id !== id);
  guard(db.del('projects', id));
}

export function saveCustomExercise(e: Exercise): void {
  state.custom.push(e);
  guard(db.put('exercises', e));
}

/** The workout in progress is saved on every change, so a reload or a
 *  closed tab never loses it. */
export function saveActive(): void { guard(db.kvSet('active', state.active)); }

export function markSeeded(): void { state.seeded = true; guard(db.kvSet('seeded', true)); }

export async function exportData(): Promise<Blob> {
  const data = await db.dumpAll();
  return new Blob([JSON.stringify({ app: 'fit-tank', version: 1, exported: new Date().toISOString(), data })], { type: 'application/json' });
}
export async function importData(text: string): Promise<void> {
  const parsed = JSON.parse(text) as { app?: string; data?: Record<string, unknown> };
  if (parsed.app !== 'fit-tank' || !parsed.data) throw new Error('Not a Fit Tank backup');
  await db.restoreAll(parsed.data);
  await load();
}
export async function resetAll(): Promise<void> {
  await db.wipe();
  await load();
}
