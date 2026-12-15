/* HOME tab: today's workout (one tap to start). The full dashboard and
   progress charts arrive in build step 5. */
import { html } from '../lib/html';
import { icon } from '../lib/icons';
import { dayKey, DAYS_LONG, fmtDur, MONTHS, plural, weekday } from '../lib/util';
import { estimate } from '../library';
import { state } from '../store';
import { AREA_LABEL } from '../types';
import { pageHead, registerTab } from '../ui/app';

registerTab('home', () => {
  const now = new Date();
  const h = now.getHours();
  const hello = h < 5 ? 'Late one' : h < 12 ? 'Morning' : h < 18 ? 'Afternoon' : 'Evening';
  const today = state.workouts.filter(w => w.days.includes(weekday(now)));
  const done = state.sessions.filter(s => s.date === dayKey());
  const w = today.find(x => !done.some(s => s.workoutId === x.id)) ?? today[0];
  const a = state.active;
  return html`
    ${pageHead(hello, `${DAYS_LONG[weekday(now)]} ${now.getDate()} ${MONTHS[now.getMonth()]}`)}
    ${a ? html`<section class="card today-card live">
      <p class="card-label">In progress</p><h2 class="card-big">${a.name}</h2>
      <div class="btn-row"><button class="btn primary lg" data-act="resume">${icon('play')} Resume</button></div></section>` : ''}
    <section class="card today-card">
      <p class="card-label">${done.length ? html`${icon('check')} ${plural(done.length, 'workout')} done today` : 'Today’s workout'}</p>
      ${w ? html`<h2 class="card-big">${w.name}</h2>
        <p class="muted">${AREA_LABEL[w.area]} · ${plural(w.items.length, 'exercise')} · about ${fmtDur(estimate(w))}</p>
        <div class="btn-row"><button class="btn primary lg" data-act="start" data-id="${w.id}">${icon('play')} Start</button></div>
        ${today.length > 1 ? html`<p class="also muted small">Also today: ${today.filter(x => x !== w).map(x => x.name).join(', ')}</p>` : ''}`
      : html`<h2 class="card-big">${done.length ? 'Rest up' : 'Nothing planned'}</h2>
        <p class="muted">${state.workouts.length ? 'Pick days for a workout and it shows up here.' : 'Make a workout or save a ready-made plan.'}</p>
        <div class="btn-row"><button class="btn ${done.length ? 'plain' : 'primary'} lg" data-act="tab" data-tab="workout">${icon('plus')} Build a workout</button></div>`}
    </section>`;
});
