/* Settings (opened from the cog on every tab). */
import { html, type Html } from '../lib/html';
import { icon } from '../lib/icons';
import { dayKey, fmtSecs, clamp } from '../lib/util';
import { beep } from '../lib/feedback';
import { state, setSettings, exportData, importData, resetAll } from '../store';
import { AREAS, AREA_LABEL, EQUIP_LABEL, type Area, type Equip } from '../types';
import { actions, applyTheme, ask, openScreen, registerScreen, render, renderScreen, stepper, toast, ui, $ } from '../ui/app';

function choice<T extends string>(key: string, options: [T, string][], cur: T): Html {
  return html`<div class="seg seg-sm" role="radiogroup">${options.map(([v, l]) => html`<button role="radio" aria-checked="${v === cur}" class="${v === cur ? 'on' : ''}" data-act="set-choice" data-key="${key}" data-v="${v}">${l}</button>`)}</div>`;
}
const toggle = (key: 'sound' | 'vibration', on: boolean): Html =>
  html`<button class="switch ${on ? 'on' : ''}" role="switch" aria-checked="${on}" data-act="set-toggle" data-key="${key}" aria-label="${key}"><i></i></button>`;

registerScreen('settings', () => {
  const s = state.settings;
  return html`<div data-screen-class="scr-plain">
    <div class="bar"><button class="bar-btn" data-act="close-screen" aria-label="Back">${icon('left')} Back</button><span class="bar-title">Settings</span><span class="bar-btn"></span></div>
    <div class="scr-body">
      <h2 class="group-h">Look &amp; units</h2>
      <div class="row"><span>Theme</span>${choice('theme', [['dark', 'Dark'], ['light', 'Light']], s.theme)}</div>
      <div class="row"><span>Weight</span>${choice('units', [['kg', 'kg'], ['lb', 'lb']], s.units)}</div>
      <div class="row"><span>Height</span>${choice('length', [['cm', 'cm'], ['ftin', 'ft / in']], s.length)}</div>
      <div class="row"><span>Week starts on</span>${choice('weekStart', [['mon', 'Mon'], ['sun', 'Sun']], s.weekStart)}</div>

      <h2 class="group-h">Workouts</h2>
      ${AREAS.map(a => html`<div class="row"><span>Rest · ${AREA_LABEL[a]}</span>${stepper(fmtSecs(s.rest[a]), 'rest', 'set-rest', { area: a })}</div>`)}
      <div class="row"><span>Timer sounds</span>${toggle('sound', s.sound)}</div>
      <div class="row"><span>Vibration</span>${toggle('vibration', s.vibration)}</div>
      <div class="row col"><span>My equipment at home</span>
        <div class="chips wrap">${(Object.keys(EQUIP_LABEL) as Equip[]).map(e => html`<button class="chip ${s.equipment.includes(e) ? 'on' : ''}" data-act="set-equip" data-e="${e}" aria-pressed="${s.equipment.includes(e)}">${EQUIP_LABEL[e]}</button>`)}</div>
        <small class="muted">At Home only shows exercises you can do with this.</small></div>
      <div class="row"><span>Climbing grades</span>${choice('gradeSystem', [['v', 'V-scale'], ['colour', 'Colours']], s.gradeSystem)}</div>

      <h2 class="group-h">Your data</h2>
      <p class="muted small">Everything stays on this phone. Export a backup now and then.</p>
      <div class="row"><span>Back up to a file</span><button class="btn plain sm" data-act="export">Export</button></div>
      <div class="row"><span>Restore a backup</span><button class="btn plain sm" data-act="import">Import</button></div>
      <div class="row"><span>Erase everything</span><button class="btn danger sm" data-act="reset">Erase</button></div>
      <p class="muted small center version">Fit Tank · works offline</p>
    </div>
  </div>`;
});

actions({
  'open-settings'() { openScreen({ name: 'settings' }); },
  'set-choice'(el) {
    const key = el.dataset.key as 'theme' | 'units' | 'length' | 'weekStart' | 'gradeSystem';
    setSettings({ [key]: el.dataset.v } as never);
    if (key === 'theme') applyTheme();
    render();
  },
  'set-toggle'(el) {
    const key = el.dataset.key as 'sound' | 'vibration';
    setSettings({ [key]: !state.settings[key] });
    if (key === 'sound' && state.settings.sound) beep('done');
    renderScreen();
  },
  'set-rest'(el) {
    const a = el.dataset.area as Area;
    setSettings({ rest: { ...state.settings.rest, [a]: clamp(state.settings.rest[a] + 15 * Number(el.dataset.d), 0, 600) } });
    renderScreen();
  },
  'set-equip'(el) {
    const e = el.dataset.e as Equip, cur = state.settings.equipment;
    setSettings({ equipment: cur.includes(e) ? cur.filter(x => x !== e) : [...cur, e] });
    render();
  },
  async export() {
    const blob = await exportData();
    const file = new File([blob], `fit-tank-backup-${dayKey()}.json`, { type: 'application/json' });
    // Phones: the share sheet lets you save to Files / Drive. Otherwise download.
    if (navigator.canShare?.({ files: [file] })) {
      try { await navigator.share({ files: [file], title: 'Fit Tank backup' }); return; } catch (err) { if ((err as Error).name === 'AbortError') return; }
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(file);
    a.download = file.name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  },
  import() { $<HTMLInputElement>('#import-file')!.click(); },
  reset() {
    ask('Erase everything?', 'Workouts, history, food and progress will be deleted from this phone. Export a backup first if you might want it.', [
      { label: 'Erase everything', style: 'danger', run: async () => { await resetAll(); applyTheme(); ui.screen = null; ui.tab = 'home'; render(); toast('All data erased'); window.dispatchEvent(new CustomEvent('store:reset')); } },
      { label: 'Cancel' },
    ]);
  },
});

export function bindImport(): void {
  const input = $<HTMLInputElement>('#import-file')!;
  input.addEventListener('change', async () => {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    const text = await file.text();
    ask('Restore this backup?', 'It replaces everything on this phone with what’s in the file.', [
      { label: 'Restore', style: 'primary', run: async () => {
        try { await importData(text); applyTheme(); ui.screen = null; render(); toast('Backup restored'); }
        catch { render(); toast('That file isn’t a Fit Tank backup'); }
      } },
      { label: 'Cancel' },
    ]);
  });
}
