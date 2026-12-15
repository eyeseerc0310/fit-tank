/* History: a month calendar of past workouts; tap a day, then a session. */
import { html, type Html } from '../lib/html';
import { icon } from '../lib/icons';
import { dayKey, dayLabel, DAYS, fmtDur, MONTHS, parseDay, plural, weekday } from '../lib/util';
import { deleteSession, saveSession, state } from '../store';
import { AREA_LABEL, type Session } from '../types';
import { actions, ask, closeSheet, openSheet, registerScreen, registerSheet, renderScreen, toast, ui } from '../ui/app';
import { sessionSummary } from './player';

interface H { name: string; month: string; day: string }

registerScreen('history', l => {
  const h = l as unknown as H;
  const month = h.month ?? dayKey().slice(0, 7);
  const sel = h.day ?? dayKey();
  const [y, m] = month.split('-').map(Number);
  const first = new Date(y, m - 1, 1);
  const sun = state.settings.weekStart === 'sun';
  const lead = sun ? first.getDay() : weekday(first);
  const days = new Date(y, m, 0).getDate();
  const byDay = new Map<string, Session[]>();
  for (const s of state.sessions) { const a = byDay.get(s.date) ?? []; a.push(s); byDay.set(s.date, a); }
  const inMonth = state.sessions.filter(s => s.date.startsWith(month));
  const heads = sun ? ['Sun', ...DAYS.slice(0, 6)] : DAYS;
  const cells: Html[] = [];
  for (let i = 0; i < lead; i++) cells.push(html`<span></span>`);
  for (let d = 1; d <= days; d++) {
    const k = `${month}-${String(d).padStart(2, '0')}`;
    const ss = byDay.get(k) ?? [];
    cells.push(html`<button class="${[k === sel ? 'sel' : '', k === dayKey() ? 'today' : '', ss.length ? 'has' : ''].join(' ')}" data-act="h-day" data-k="${k}" aria-label="${dayLabel(k)}${ss.length ? `, ${plural(ss.length, 'workout')}` : ''}">
      <b>${d}</b><i>${ss.slice(0, 3).map(s => html`<em class="a-${s.area}"></em>`)}</i></button>`);
  }
  const list = byDay.get(sel) ?? [];
  const isNow = month === dayKey().slice(0, 7);
  return html`<div data-screen-class="scr-plain">
    <div class="bar"><button class="bar-btn" data-act="close-screen">${icon('left')} Back</button><span class="bar-title">History</span><span class="bar-btn"></span></div>
    <div class="scr-body">
      <div class="cal-head">
        <button class="icon-btn" data-act="h-month" data-d="-1" aria-label="Previous month">${icon('left')}</button>
        <h2>${MONTHS[m - 1]} <span class="faint">${y}</span></h2>
        <button class="icon-btn" data-act="h-month" data-d="1" aria-label="Next month" ${isNow ? 'disabled' : ''}>${icon('right')}</button>
      </div>
      <p class="muted center cal-sum">${plural(inMonth.length, 'workout')} this month · ${fmtDur(inMonth.reduce((t, s) => t + (s.endedAt - s.startedAt) / 1000, 0))}</p>
      <div class="cal">${heads.map(d => html`<small>${d.slice(0, 1)}</small>`)}${cells}</div>
      <div class="legend"><span><em class="a-home"></em>At Home</span><span><em class="a-gym"></em>Gym</span><span><em class="a-boulder"></em>Bouldering</span></div>
      <h2 class="label">${dayLabel(sel)}</h2>
      ${list.length ? html`<ul class="wlist">${list.map(s => html`<li class="wrow"><button class="wrow-main" data-act="h-session" data-id="${s.id}">
        <b>${s.name}</b><small>${AREA_LABEL[s.area]} · ${new Date(s.startedAt).toTimeString().slice(0, 5)} · ${fmtDur((s.endedAt - s.startedAt) / 1000)}${s.prs.length ? ` · ${plural(s.prs.length, 'record')}` : ''}</small></button></li>`)}</ul>`
        : html`<p class="empty-line">${sel === dayKey() ? 'Nothing yet today.' : 'Rest day.'}</p>`}
    </div></div>`;
});

registerSheet('session', l => {
  const s = state.sessions.find(x => x.id === l.id);
  if (!s) return html``;
  return html`<span class="tag accent">${AREA_LABEL[s.area]}</span>
    <h2 class="sheet-title">${s.name}</h2>
    <p class="muted">${dayLabel(s.date)} at ${new Date(s.startedAt).toTimeString().slice(0, 5)}</p>
    ${sessionSummary(s)}
    <button class="btn danger block sheet-cta" data-act="h-del" data-id="${s.id}">${icon('trash')} Delete from history</button>`;
});

actions({
  'h-day'(el) { (ui.screen as unknown as H).day = el.dataset.k!; renderScreen(); },
  'h-month'(el) {
    const h = ui.screen as unknown as H;
    const cur = parseDay(`${h.month ?? dayKey().slice(0, 7)}-01`);
    cur.setMonth(cur.getMonth() + Number(el.dataset.d));
    h.month = dayKey(cur).slice(0, 7);
    h.day = h.month === dayKey().slice(0, 7) ? dayKey() : `${h.month}-01`;
    renderScreen();
  },
  'h-session'(el) { openSheet({ name: 'session', id: el.dataset.id }); },
  'h-del'(el) {
    const id = el.dataset.id!;
    ask('Delete this workout from history?', 'Records and stats will be worked out again without it.', [
      { label: 'Delete', style: 'danger', run: () => { const s = deleteSession(id); closeSheet(); renderScreen(); if (s) toast('Deleted', () => saveSession(s)); } },
      { label: 'Cancel' },
    ]);
  },
});
