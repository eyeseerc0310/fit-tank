/* UI core: state for what is on screen, rendering of the three layers
   (tab page, full screen, bottom sheet), actions, toasts and the back button. */
import { html, raw, type Html } from '../lib/html';
import { icon } from '../lib/icons';
import { state } from '../store';
import type { Area } from '../types';

export type Tab = 'home' | 'workout' | 'food';
export interface Layer { name: string; [k: string]: unknown }

export const ui = {
  tab: 'home' as Tab,
  area: 'home' as Area,
  screen: null as Layer | null,
  sheet: null as Layer | null,
};

/* ---------- Registries (filled by the view modules) ---------- */
type View = () => Html;
type LayerView = (l: Layer) => Html;
const tabs: Partial<Record<Tab, View>> = {};
const screens: Record<string, LayerView> = {};
const sheets: Record<string, LayerView> = {};
const screenClose: Record<string, (l: Layer) => boolean | void> = {};
export const registerTab = (t: Tab, v: View): void => { tabs[t] = v; };
/** onClose may return false to keep the screen open (e.g. to confirm first) */
export const registerScreen = (n: string, v: LayerView, onClose?: (l: Layer) => boolean | void): void => { screens[n] = v; if (onClose) screenClose[n] = onClose; };
export const registerSheet = (n: string, v: LayerView): void => { sheets[n] = v; };

type Handler = (el: HTMLElement, ev: Event) => void;
const handlers: Record<string, Handler> = {};
const inputHandlers: Record<string, Handler> = {};
const formHandlers: Record<string, (form: HTMLFormElement, data: Record<string, string>, submitter: HTMLElement | null) => void> = {};
export const actions = (m: Record<string, Handler>): void => { Object.assign(handlers, m); };
export const inputs = (m: Record<string, Handler>): void => { Object.assign(inputHandlers, m); };
export const forms = (m: typeof formHandlers): void => { Object.assign(formHandlers, m); };

/* ---------- Shared bits ---------- */
export const pageHead = (title: string, sub?: string | Html, extra?: Html): Html => html`
  <header class="page-head">
    <div class="page-head-t">${sub ? html`<p class="eyebrow">${sub}</p>` : ''}<h1>${title}</h1></div>
    ${extra ?? ''}
    <button class="icon-btn cog" data-act="open-settings" aria-label="Settings">${icon('cog')}</button>
  </header>`;

export const stepper = (value: string | number, label: string, act: string, data: Record<string, string | number> = {}): Html => {
  const attrs = Object.entries(data).map(([k, v]) => ` data-${k}="${v}"`).join('');
  return html`<div class="stepper">
    <button data-act="${act}" data-d="-1"${raw(attrs)} aria-label="Less ${label}">${icon('minus')}</button>
    <span class="stepper-v"><b>${value}</b><small>${label}</small></span>
    <button data-act="${act}" data-d="1"${raw(attrs)} aria-label="More ${label}">${icon('plus')}</button>
  </div>`;
};

/* ---------- Rendering ---------- */
const $ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document): T | null => r.querySelector<T>(s);
export { $ };

let shownTab: Tab | null = null;
export function renderTab(): void {
  const v = tabs[ui.tab];
  $('#app')!.innerHTML = v ? v().s : '';
  document.querySelectorAll<HTMLElement>('.tab').forEach(t => {
    const on = t.dataset.tab === ui.tab;
    t.classList.toggle('on', on);
    t.setAttribute('aria-current', on ? 'page' : 'false');
  });
  if (shownTab !== ui.tab) { window.scrollTo(0, 0); shownTab = ui.tab; }
}

let shownScreen: Layer | null = null;
export function renderScreen(): void {
  const el = $('#screen')!;
  if (!ui.screen) {
    if (shownScreen) {
      el.classList.remove('open');
      setTimeout(() => { if (!ui.screen) { el.innerHTML = ''; el.className = ''; } }, 420);
      window.dispatchEvent(new CustomEvent('screen:closed', { detail: shownScreen.name }));
    }
    shownScreen = null;
    document.documentElement.classList.remove('locked');
    return;
  }
  const same = shownScreen?.name === ui.screen.name;
  const keep = same ? $('.scr-body', el)?.scrollTop ?? 0 : 0;
  const view = screens[ui.screen.name];
  el.innerHTML = view ? view(ui.screen).s : '';
  const cls = (el.firstElementChild as HTMLElement | null)?.dataset.screenClass ?? '';
  el.className = `${cls} ${shownScreen ? 'open' : ''}`.trim();
  if (!shownScreen) { void el.offsetHeight; el.classList.add('open'); }
  const body = $('.scr-body', el);
  if (body) body.scrollTop = keep;
  shownScreen = ui.screen;
  document.documentElement.classList.add('locked');
}

let shownSheet: Layer | null = null;
export function renderSheet(force = false): void {
  const el = $('#sheet')!;
  if (!ui.sheet) {
    if (shownSheet) { el.classList.remove('open'); setTimeout(() => { if (!ui.sheet) el.innerHTML = ''; }, 380); }
    shownSheet = null;
    return;
  }
  if (shownSheet === ui.sheet && !force) return;
  const fresh = !shownSheet;
  const keep = fresh ? 0 : $('.panel', el)?.scrollTop ?? 0;
  const view = sheets[ui.sheet.name];
  el.innerHTML = `<div class="backdrop" data-act="close-sheet"></div><div class="panel" role="dialog" aria-modal="true"><div class="grabber"></div>${view ? view(ui.sheet).s : ''}</div>`;
  if (fresh) { el.classList.remove('open'); void el.offsetHeight; }
  el.classList.add('open');
  const p = $('.panel', el);
  if (p) p.scrollTop = keep;
  shownSheet = ui.sheet;
}

export function render(): void {
  renderTab();
  renderScreen();
  renderSheet();
  syncGuard();
}

/* ---------- Layers ---------- */
export function openScreen(l: Layer): void { ui.sheet = null; ui.screen = l; render(); }
export function openSheet(l: Layer): void { ui.sheet = l; render(); }
export function closeSheet(): void { ui.sheet = null; render(); }
export function closeScreen(force = false): void {
  if (!ui.screen) return;
  const fn = screenClose[ui.screen.name];
  if (!force && fn && fn(ui.screen) === false) return;
  ui.screen = null;
  render();
}
function closeTop(): void {
  if (ui.sheet) { ui.sheet = null; render(); return; }
  closeScreen();
}

/* The phone's back button closes the top layer instead of leaving the app. */
let guard = false, ignorePop = false;
function syncGuard(): void {
  const open = !!(ui.sheet || ui.screen);
  if (open && !guard) { history.pushState({ ft: 1 }, ''); guard = true; }
  else if (!open && guard) { guard = false; ignorePop = true; history.back(); }
}
addEventListener('popstate', () => {
  if (ignorePop) { ignorePop = false; return; }
  guard = false;
  if (ui.sheet || ui.screen) closeTop();
});

/* ---------- Confirm sheet ---------- */
export interface AskButton { label: string; style?: 'primary' | 'danger' | 'plain'; run?: () => void }
export function ask(title: string, text: string, buttons: AskButton[]): void {
  openSheet({ name: 'ask', title, text, buttons });
}
registerSheet('ask', l => {
  const buttons = l.buttons as AskButton[];
  return html`<h2 class="sheet-title">${l.title as string}</h2>${l.text ? html`<p class="muted">${l.text as string}</p>` : ''}
    <div class="stack">${buttons.map((b, i) => html`<button class="btn ${b.style ?? 'plain'} block" data-act="ask-btn" data-i="${i}">${b.label}</button>`)}</div>`;
});

/* ---------- Toast ---------- */
let toastTimer = 0;
let toastUndo: (() => void) | null = null;
export function toast(msg: string, undo?: () => void): void {
  const el = $('#toast')!;
  el.innerHTML = html`<span>${msg}</span>${undo ? html`<button data-act="toast-undo">Undo</button>` : ''}`.s;
  toastUndo = undo ?? null;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => el.classList.remove('show'), undo ? 4500 : 2400);
}

/* ---------- Theme ---------- */
export function applyTheme(): void {
  const t = state.settings.theme;
  document.documentElement.dataset.theme = t;
  $('meta[name=theme-color]')?.setAttribute('content', t === 'light' ? '#f5f4f0' : '#0b0b0c');
}

/* ---------- Events ---------- */
actions({
  tab(el) { ui.tab = el.dataset.tab as Tab; ui.sheet = null; render(); },
  'close-sheet'() { closeSheet(); },
  'close-screen'() { closeScreen(); },
  'ask-btn'(el) {
    const b = (ui.sheet?.buttons as AskButton[] | undefined)?.[Number(el.dataset.i)];
    ui.sheet = null;
    if (b?.run) b.run(); else render();
  },
  'toast-undo'() {
    const u = toastUndo; toastUndo = null;
    $('#toast')!.classList.remove('show');
    if (u) { u(); render(); }
  },
});

export function bindEvents(): void {
  document.addEventListener('click', e => {
    const el = (e.target as Element).closest<HTMLElement>('[data-act]');
    if (!el || (el as HTMLButtonElement).disabled) return;
    const h = handlers[el.dataset.act!];
    if (h) h(el, e);
  });
  const onInput = (e: Event): void => {
    const el = e.target as HTMLElement;
    const key = el.dataset?.input;
    if (key && inputHandlers[key]) inputHandlers[key](el, e);
  };
  document.addEventListener('input', onInput);
  document.addEventListener('change', e => { if ((e.target as HTMLElement).dataset?.change) inputHandlers[(e.target as HTMLElement).dataset.change!]?.(e.target as HTMLElement, e); });
  document.addEventListener('submit', e => {
    const f = e.target as HTMLFormElement;
    const h = f.dataset.form && formHandlers[f.dataset.form];
    if (!h) return;
    e.preventDefault();
    const data: Record<string, string> = {};
    new FormData(f).forEach((v, k) => { data[k] = String(v); });
    const sub = (e as SubmitEvent).submitter as HTMLElement | null;
    if (sub?.getAttribute('name')) data[sub.getAttribute('name')!] = (sub as HTMLButtonElement).value;
    h(f, data, sub);
  });
  // Enter in a single-line field closes the keyboard instead of submitting by accident
  document.addEventListener('keydown', e => {
    const t = e.target as HTMLElement;
    if (e.key === 'Enter' && t.matches('input[data-enter-blur]')) { e.preventDefault(); t.blur(); }
  });
  window.addEventListener('store:error', () => toast('Couldn’t save. Is the phone’s storage full?'));
}
