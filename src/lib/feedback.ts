/* Sounds, vibration and the screen wake lock.
   Beeps for timers are scheduled on the audio clock ahead of time, so they
   still land on the second even if the page's JS timers are throttled. */
import { state } from '../store';

let ctx: AudioContext | null = null;
const scheduled = new Map<string, OscillatorNode[]>();

function audio(): AudioContext | null {
  if (!state.settings.sound) return null;
  try {
    ctx ??= new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  } catch { return null; }
}
/** iOS only allows audio after a user gesture: unlock on the first touch. */
document.addEventListener('pointerdown', () => { const a = audio(); if (a) tone(a, a.currentTime, 440, 0.01, 0.0001); }, { once: true });

function tone(a: AudioContext, at: number, freq: number, dur: number, vol = 0.2): OscillatorNode {
  const o = a.createOscillator(), g = a.createGain();
  o.type = 'sine';
  o.frequency.value = freq;
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(vol, at + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  o.connect(g).connect(a.destination);
  o.start(at);
  o.stop(at + dur + 0.05);
  return o;
}

export function beep(kind: 'tick' | 'go' | 'end' | 'done' = 'tick'): void {
  const a = audio();
  if (!a) return;
  const t = a.currentTime;
  if (kind === 'tick') tone(a, t, 660, 0.09, 0.12);
  else if (kind === 'go') tone(a, t, 990, 0.14);
  else if (kind === 'done') { tone(a, t, 660, 0.1, 0.14); tone(a, t + 0.11, 990, 0.16, 0.16); }
  else { tone(a, t, 880, 0.15); tone(a, t + 0.17, 1320, 0.3); }
}

/** Schedule 3-2-1 ticks and an end chime for a timer ending at endMs (epoch). */
export function scheduleTimer(key: string, endMs: number, ticks = true): void {
  cancelTimer(key);
  const a = audio();
  if (!a) return;
  const inSec = (endMs - Date.now()) / 1000;
  if (inSec <= 0) return;
  const t0 = a.currentTime + inSec;
  const nodes: OscillatorNode[] = [];
  if (ticks) for (const s of [3, 2, 1]) if (inSec > s + 0.05) nodes.push(tone(a, t0 - s, 660, 0.09, 0.12));
  nodes.push(tone(a, t0, 880, 0.15), tone(a, t0 + 0.17, 1320, 0.3));
  scheduled.set(key, nodes);
}
export function cancelTimer(key: string): void {
  for (const o of scheduled.get(key) ?? []) { try { o.stop(); } catch { /* already stopped */ } }
  scheduled.delete(key);
}

export function vibrate(pattern: number | number[]): void {
  if (state.settings.vibration && 'vibrate' in navigator) navigator.vibrate(pattern);
}

let lock: WakeLockSentinel | null = null;
let wantLock = false;
export async function keepAwake(on: boolean): Promise<void> {
  wantLock = on;
  if (!on) { await lock?.release().catch(() => {}); lock = null; return; }
  if (lock || !('wakeLock' in navigator) || document.visibilityState !== 'visible') return;
  try {
    lock = await navigator.wakeLock.request('screen');
    lock.addEventListener('release', () => { lock = null; });
  } catch { lock = null; }
}
// The lock is dropped when the app is hidden; take it again on return.
document.addEventListener('visibilitychange', () => { if (wantLock && document.visibilityState === 'visible') void keepAwake(true); });
