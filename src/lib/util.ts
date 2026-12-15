export const uid = (): string => Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-5);
export const pad = (n: number): string => String(n).padStart(2, '0');
export const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v));
export const num = (v: unknown): number => { const n = parseFloat(String(v ?? '').replace(',', '.')); return Number.isFinite(n) ? n : 0; };
export const round1 = (n: number): number => Math.round(n * 10) / 10;
export const plural = (n: number, w: string, ws = w + 's'): string => `${n} ${n === 1 ? w : ws}`;
export const fmtInt = (n: number): string => Math.round(n).toLocaleString();

/** Local calendar day as YYYY-MM-DD */
export const dayKey = (d: Date | number = new Date()): string => { const x = new Date(d); return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}`; };
export const parseDay = (k: string): Date => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
export const addDays = (k: string, n: number): string => { const d = parseDay(k); d.setDate(d.getDate() + n); return dayKey(d); };
/** Monday = 0 … Sunday = 6 */
export const weekday = (d: Date | number = new Date()): number => (new Date(d).getDay() + 6) % 7;

export const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
export const DAYS_LONG = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export const fmtClock = (s: number): string => {
  s = Math.max(0, Math.ceil(s));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60;
  return h ? `${h}:${pad(m)}:${pad(x)}` : `${m}:${pad(x)}`;
};
export const fmtDur = (s: number): string => {
  const m = Math.round(s / 60);
  if (m < 60) return `${Math.max(1, m)} min`;
  return `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`;
};
export const fmtSecs = (s: number): string => (s >= 60 ? (s % 60 ? `${Math.floor(s / 60)}:${pad(s % 60)}` : `${s / 60} min`) : `${s}s`);
export const dayLabel = (k: string): string => {
  const t = dayKey();
  if (k === t) return 'Today';
  if (k === addDays(t, -1)) return 'Yesterday';
  const d = parseDay(k);
  return `${DAYS[weekday(d)]} ${d.getDate()} ${MONTHS[d.getMonth()].slice(0, 3)}`;
};
export function shuffle<T>(a: T[], rnd: () => number = Math.random): T[] {
  const b = a.slice();
  for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; }
  return b;
}
