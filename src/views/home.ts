/* HOME tab: today. The full dashboard and progress charts arrive in step 5. */
import { html } from '../lib/html';
import { icon } from '../lib/icons';
import { DAYS_LONG, MONTHS, weekday } from '../lib/util';
import { pageHead, registerTab } from '../ui/app';

registerTab('home', () => {
  const now = new Date();
  const h = now.getHours();
  const hello = h < 5 ? 'Late one' : h < 12 ? 'Morning' : h < 18 ? 'Afternoon' : 'Evening';
  return html`
    ${pageHead(hello, `${DAYS_LONG[weekday(now)]} ${now.getDate()} ${MONTHS[now.getMonth()]}`)}
    <section class="card today-card">
      <p class="card-label">Today’s workout</p>
      <h2 class="card-big">Nothing planned</h2>
      <div class="btn-row">
        <button class="btn primary lg" data-act="tab" data-tab="workout">${icon('plus')} Build a workout</button>
      </div>
    </section>`;
});
