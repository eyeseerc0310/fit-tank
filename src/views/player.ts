/* Workout player (step 3). */
import type { Workout } from '../types';
import { toast } from '../ui/app';

export function startWorkout(w: Workout, _workoutId: string | null): void {
  toast(`${w.name}: the player is coming next`);
}
