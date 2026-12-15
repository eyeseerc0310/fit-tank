/* FOOD tab. Calorie and macro tracking arrive in build step 4. */
import { html } from '../lib/html';
import { icon } from '../lib/icons';
import { pageHead, registerTab } from '../ui/app';

registerTab('food', () => html`
  ${pageHead('Food')}
  <section class="card empty-card">
    ${icon('food', 'big-ic')}
    <h2>Food tracking is next</h2>
    <p class="muted">Meals, macros, water, saved foods and barcode search come in the next build step.</p>
  </section>`);
