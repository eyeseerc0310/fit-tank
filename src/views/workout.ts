/* WORKOUT tab. */
import { html } from '../lib/html';
import { AREAS, AREA_LABEL, type Area } from '../types';
import { actions, pageHead, registerTab, render, ui } from '../ui/app';

registerTab('workout', () => html`
  ${pageHead('Workout')}
  <div class="seg area-seg" role="tablist">${AREAS.map(a => html`<button role="tab" aria-selected="${ui.area === a}" class="${ui.area === a ? 'on' : ''}" data-act="area" data-area="${a}">${AREA_LABEL[a]}</button>`)}</div>
  <section class="card empty-card"><p class="muted">Exercise library and builder come in step 2.</p></section>`);

actions({ area(el) { ui.area = el.dataset.area as Area; render(); } });
