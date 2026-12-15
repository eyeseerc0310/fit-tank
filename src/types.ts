export type Area = 'home' | 'gym' | 'boulder';
export const AREAS: Area[] = ['home', 'gym', 'boulder'];
export const AREA_LABEL: Record<Area, string> = { home: 'At Home', gym: 'Gym', boulder: 'Bouldering' };

/** reps: bodyweight reps · weight: reps × load · time: hold/work for N seconds
 *  interval: N reps of work/off seconds (hangboard) · climb: climbing log */
export type ExType = 'reps' | 'weight' | 'time' | 'interval' | 'climb';
export type Equip = 'chair' | 'bar' | 'bands' | 'dumbbells' | 'backpack';
export const EQUIP_LABEL: Record<Equip, string> = { chair: 'Chair / bed', bar: 'Pull-up bar', bands: 'Bands', dumbbells: 'Dumbbells', backpack: 'Backpack' };
export type Gear = 'barbell' | 'dumbbell' | 'cable' | 'machine' | 'bodyweight' | 'hangboard' | 'wall' | 'bands';

export interface Exercise {
  id: string;
  name: string;
  areas: Area[];
  group: string;
  muscles: string[];
  level: 1 | 2 | 3;
  type: ExType;
  /** At Home: equipment needed (empty = none) */
  equip: Equip[];
  gear?: Gear;
  sets: number;
  reps: number;
  secs: number;
  work: number;
  off: number;
  rest?: number;
  tips: string[];
  easier?: string;
  harder?: string;
  unilateral?: boolean;
  custom?: boolean;
}

export interface Item {
  id: string;
  exId: string;
  sets: number;
  reps: number;
  secs: number;
  work: number;
  off: number;
  /** target load (gym), 0 = none */
  weight: number;
  /** run a reps exercise as a timed one (e.g. 40s on / 20s off) */
  timed: boolean;
  /** rest after each set; null = use the workout's rest */
  rest: number | null;
  /** items sharing a group id (consecutive) form a superset / circuit */
  group: string | null;
}

export interface Workout {
  id: string;
  name: string;
  area: Area;
  items: Item[];
  rest: number;
  favourite: boolean;
  /** scheduled weekdays, Monday = 0 */
  days: number[];
  planId?: string;
  created: number;
  updated: number;
}

export type StepKind = 'reps' | 'weight' | 'time' | 'interval' | 'climb';
export interface Step {
  itemId: string;
  exId: string;
  kind: StepKind;
  set: number;
  sets: number;
  /** label for supersets / circuits, e.g. "Superset A" */
  block: string | null;
  round: number;
  rounds: number;
  target: { reps: number; secs: number; weight: number; work: number; off: number };
  actual: { reps: number; secs: number; weight: number };
  rest: number;
  status: 'todo' | 'done' | 'skipped';
  at?: number;
}

export type ClimbResult = 'flash' | 'send' | 'project';
export interface Climb {
  id: string;
  grade: string;
  system: 'v' | 'colour';
  styles: string[];
  attempts: number;
  result: ClimbResult;
  projectId?: string;
  at: number;
}

export interface Project {
  id: string;
  name: string;
  grade: string;
  location: 'gym' | 'outdoor';
  notes: string;
  attempts: number;
  status: 'active' | 'sent';
  created: number;
  sentAt?: number;
}

export interface TimerState {
  step: number;
  start: number;
  /** paused: seconds already run */
  pausedAt?: number;
}

export interface Active {
  id: string;
  workoutId: string | null;
  name: string;
  area: Area;
  startedAt: number;
  items: Item[];
  steps: Step[];
  pos: number;
  restEnd: number | null;
  restTotal: number;
  timer: TimerState | null;
  climbs: Climb[];
  location: 'gym' | 'outdoor';
}

export interface PR { exId: string; kind: 'reps' | 'weight' | 'hold'; value: number; prev: number }

export interface Session {
  id: string;
  workoutId: string | null;
  name: string;
  area: Area;
  date: string;
  startedAt: number;
  endedAt: number;
  items: Item[];
  steps: Step[];
  climbs: Climb[];
  location: 'gym' | 'outdoor';
  prs: PR[];
  kcal: number;
}

export interface Settings {
  theme: 'dark' | 'light';
  units: 'kg' | 'lb';
  length: 'cm' | 'ftin';
  weekStart: 'mon' | 'sun';
  rest: Record<Area, number>;
  sound: boolean;
  vibration: boolean;
  equipment: Equip[];
  gradeSystem: 'v' | 'colour';
  colours: string[];
  bodyweight: number; // kg, used for calorie estimates until the profile exists
}
