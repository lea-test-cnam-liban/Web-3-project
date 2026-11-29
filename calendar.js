(() => {
  'use strict';

  const API = 'php/calendar_api.php';
  const WEEK_START = 1;   // 0 = Sunday, 1 = Monday
  const MAX_PILLS = 2;    // events shown inside a day cell before "+N more"
  const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  const $ = (sel, root = document) => root.querySelector(sel);

  const state = {
    csrf: '',
    year: 0,
    month: 0,
    todayISO: '',
    selected: '',
    events: [],
    editingId: null,
    loadToken: 0
  };

  const pad = (n) => String(n).padStart(2, '0');
  const toISO = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const fromISO = (iso) => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d); };
  const toDMY = (iso) => { const [y, m, d] = iso.split('-'); return `${d}/${m}/${y}`; };
  const weekday = (d) => d.toLocaleDateString('en-GB', { weekday: 'long' });

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  async function api(action, { method = 'GET', body, params = {} } = {}) {
    const qs = new URLSearchParams({ action, ...params });
    const res = await fetch(`${API}?${qs}`, {
      method,
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': state.csrf },
      body: body ? JSON.stringify(body) : undefined
    });
    let data = {};
    try { data = await res.json(); } catch (_) { /* ignore */ }
    if (!res.ok) throw new Error(data.error || 'Something went wrong. Please try again.');
    return data;
  }

  let toastTimer;
  function toast(message) {
    const t = $('#toast');
    t.textContent = message;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), 2600);
  }

  function timeLabel(ev) {
    if (ev.all_day) return 'All day';
    if (!ev.start_time) return 'No time set';
    return ev.end_time ? `${ev.start_time} - ${ev.end_time}` : ev.start_time;
  }

  function sortEvents(list) {
    return list.slice().sort((a, b) =>
      (Number(b.all_day) - Number(a.all_day)) ||
      (a.start_time || '').localeCompare(b.start_time || '') ||
      a.title.localeCompare(b.title));
  }

  function eventItem(ev, showDate = false) {
    const li = el('li', 'c-' + ev.color);
    const btn = el('button', 'event-btn');
    btn.type = 'button';
    btn.addEventListener('click', () => openDialog({ event: ev }));
    const body = el('span', 'event-body');
    const meta = [showDate ? toDMY(ev.event_date) : '', timeLabel(ev), ev.location || ''].filter(Boolean).join(' | ');
    body.append(el('span', 'event-title', ev.title), el('span', 'event-meta', meta));
    btn.append(el('span', 'event-bar'), body);
    li.appendChild(btn);
    return li;
  }

  function gridRange() {
    const first = new Date(state.year, state.month, 1);
    const offset = (first.getDay() - WEEK_START + 7) % 7;
    const start = new Date(state.year, state.month, 1 - offset);
    const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 41);
    return { start, end };
  }

  function updateTitle() {
    $('#month-title').textContent = new Date(state.year, state.month, 1)
      .toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
  }

  function eventsFor(iso) {
    return sortEvents(state.events.filter((e) => e.event_date === iso));
  }

  function renderCalendar() {
    const { start } = gridRange();
    const grid = $('#cal-grid');
    grid.replaceChildren();

    const byDate = {};
    sortEvents(state.events).forEach((e) => { (byDate[e.event_date] = byDate[e.event_date] || []).push(e); });

    for (let i = 0; i < 42; i++) {
      const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
      const iso = toISO(d);
      const list = byDate[iso] || [];

      let cls = 'cell';
      if (d.getMonth() !== state.month) cls += ' other';
      if (iso === state.todayISO) cls += ' today';
      if (iso === state.selected) cls += ' selected';

      const cell = el('button', cls);
      cell.type = 'button';
      cell.dataset.date = iso;
      cell.tabIndex = iso === state.selected ? 0 : -1;
      cell.setAttribute('aria-pressed', String(iso === state.selected));
      const label = d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
      cell.setAttribute('aria-label', `${label}, ${list.length} event${list.length === 1 ? '' : 's'}`);

      cell.appendChild(el('span', 'num', String(d.getDate())));
      const pills = el('div', 'pills');
      list.slice(0, MAX_PILLS).forEach((ev) => {
        const prefix = ev.all_day || !ev.start_time ? '' : ev.start_time + ' ';
        pills.appendChild(el('span', 'pill c-' + ev.color, prefix + ev.title));
      });
      if (list.length > MAX_PILLS) pills.appendChild(el('span', 'more', `+${list.length - MAX_PILLS} more`));
      cell.appendChild(pills);
      grid.appendChild(cell);
    }
  }

  function renderDay() {
    const iso = state.selected;
    const d = fromISO(iso);
    $('#day-title').textContent = toDMY(iso);
    $('#day-sub').textContent = weekday(d) + (iso === state.todayISO ? ' (today)' : '');

    const list = $('#day-events');
    list.replaceChildren();
    const events = eventsFor(iso);
    if (!events.length) {
      list.appendChild(el('li', 'empty', 'No events on this day yet.'));
      return;
    }
    events.forEach((ev) => list.appendChild(eventItem(ev)));
  }

  async function loadMonth({ focus = false } = {}) {
    updateTitle();
    const token = ++state.loadToken;
    const { start, end } = gridRange();
    try {
      const data = await api('events', { params: { from: toISO(start), to: toISO(end) } });
      if (token !== state.loadToken) return;
      state.events = data.events;
    } catch (err) {
      if (token !== state.loadToken) return;
      state.events = [];
      toast(err.message);
    }
    renderCalendar();
    renderDay();
    if (focus) { const c = $('.cell.selected'); if (c) c.focus(); }
  }

  function selectDate(iso, { focus = false } = {}) {
    state.selected = iso;
    const d = fromISO(iso);
    if (d.getMonth() !== state.month || d.getFullYear() !== state.year) {
      state.year = d.getFullYear();
      state.month = d.getMonth();
      loadMonth({ focus });
      return;
    }
    renderCalendar();
    renderDay();
    if (focus) { const c = $('.cell.selected'); if (c) c.focus(); }
  }

  function shiftMonth(delta) {
    const d = new Date(state.year, state.month + delta, 1);
    state.year = d.getFullYear();
    state.month = d.getMonth();
    const today = fromISO(state.todayISO);
    state.selected = (today.getFullYear() === state.year && today.getMonth() === state.month)
      ? state.todayISO : toISO(d);
    loadMonth();
  }

  function goToday() {
    const t = fromISO(state.todayISO);
    state.year = t.getFullYear();
    state.month = t.getMonth();
    state.selected = state.todayISO;
    loadMonth();
  }

  async function refreshSummary() {
    const data = await api('summary', { params: { today: state.todayISO } });
    state.csrf = data.csrf;

    const todayEvents = sortEvents(data.today_events);
    const n = todayEvents.length;
    const now = `${pad(new Date().getHours())}:${pad(new Date().getMinutes())}`;
    const next = todayEvents.find((e) => !e.all_day && e.start_time && e.start_time > now);
    let note = `${weekday(fromISO(state.todayISO))}. ${n === 0 ? 'No events today.' : n === 1 ? '1 event today.' : `${n} events today.`}`;
    if (next) note += ` Next at ${next.start_time}: ${next.title}.`;
    $('#today-note').textContent = note;

    const list = $('#upcoming-list');
    list.replaceChildren();
    if (!data.upcoming.length) {
      list.appendChild(el('li', 'empty', 'Nothing planned yet. Add your first event.'));
    } else {
      data.upcoming.forEach((ev) => list.appendChild(eventItem(ev, true)));
    }
  }

  const dlg = () => $('#event-dialog');

  function syncAllDay() {
    const allDay = $('#ev-allday').checked;
    $('#ev-start').disabled = allDay;
    $('#ev-end').disabled = allDay;
  }

  function syncDateOut() {
    const v = $('#ev-date').value;
    $('#ev-date-out').textContent = v ? toDMY(v) : '';
  }

  function openDialog({ date, event } = {}) {
    $('#event-form').reset();
    $('#ev-msg').textContent = '';
    state.editingId = event ? event.id : null;

    $('#dialog-title').textContent = event ? 'Edit event' : 'New event';
    $('#ev-save').textContent = event ? 'Save changes' : 'Save event';
    $('#ev-delete').hidden = !event;

    $('#ev-title').value = event ? event.title : '';
    $('#ev-date').value = event ? event.event_date : (date || state.selected);
    $('#ev-allday').checked = event ? !!event.all_day : false;
    $('#ev-start').value = event ? (event.start_time || '') : '09:00';
    $('#ev-end').value = event ? (event.end_time || '') : '10:00';
    $('#ev-location').value = event && event.location ? event.location : '';
    $('#ev-notes').value = event && event.notes ? event.notes : '';
    const color = $(`input[name="color"][value="${event ? event.color : 'purple'}"]`);
    if (color) color.checked = true;

    syncAllDay();
    syncDateOut();
    dlg().showModal();
    $('#ev-title').focus();
  }

  async function saveEvent(e) {
    e.preventDefault();
    const msg = $('#ev-msg');
    const title = $('#ev-title').value.trim();
    const date = $('#ev-date').value;
    const allDay = $('#ev-allday').checked;
    const start = $('#ev-start').value;
    const end = $('#ev-end').value;

    if (!title) { msg.textContent = 'Give your event a title.'; $('#ev-title').focus(); return; }
    if (!date) { msg.textContent = 'Choose a date for the event.'; $('#ev-date').focus(); return; }
    if (!allDay && start && end && end < start) { msg.textContent = 'The end time must be after the start time.'; return; }

    const btn = $('#ev-save');
    btn.disabled = true;
    msg.textContent = '';
    try {
      const editing = state.editingId !== null;
      await api('save_event', {
        method: 'POST',
        body: {
          id: state.editingId,
          title,
          event_date: date,
          all_day: allDay,
          start_time: allDay ? null : (start || null),
          end_time: allDay ? null : (end || null),
          color: $('input[name="color"]:checked').value,
          location: $('#ev-location').value.trim(),
          notes: $('#ev-notes').value.trim()
        }
      });
      dlg().close();
      toast(editing ? 'Event updated' : 'Event added');
      await afterChange(date);
    } catch (err) {
      msg.textContent = err.message;
    } finally {
      btn.disabled = false;
    }
  }

  async function deleteEvent() {
    if (state.editingId === null) return;
    if (!confirm('Delete this event? This cannot be undone.')) return;
    try {
      await api('delete_event', { method: 'POST', body: { id: state.editingId } });
      dlg().close();
      toast('Event deleted');
      await afterChange(state.selected);
    } catch (err) {
      $('#ev-msg').textContent = err.message;
    }
  }

  async function afterChange(iso) {
    const d = fromISO(iso);
    state.selected = iso;
    state.year = d.getFullYear();
    state.month = d.getMonth();
    await Promise.all([loadMonth(), refreshSummary().catch(() => {})]);
  }

  async function init() {
    const now = new Date();
    state.todayISO = toISO(now);
    state.selected = state.todayISO;
    state.year = now.getFullYear();
    state.month = now.getMonth();

    $('#today-date').textContent = toDMY(state.todayISO);

    const wk = $('#weekdays');
    for (let i = 0; i < 7; i++) wk.appendChild(el('span', '', DAY_NAMES[(WEEK_START + i) % 7]));

    $('#prev-month').addEventListener('click', () => shiftMonth(-1));
    $('#next-month').addEventListener('click', () => shiftMonth(1));
    $('#go-today').addEventListener('click', goToday);
    $('#add-event').addEventListener('click', () => openDialog({ date: state.selected }));
    $('#add-event-day').addEventListener('click', () => openDialog({ date: state.selected }));

    const grid = $('#cal-grid');
    grid.addEventListener('click', (e) => {
      const cell = e.target.closest('.cell');
      if (cell) selectDate(cell.dataset.date, { focus: true });
    });
    grid.addEventListener('dblclick', (e) => {
      const cell = e.target.closest('.cell');
      if (cell) openDialog({ date: cell.dataset.date });
    });
    grid.addEventListener('keydown', (e) => {
      const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
      if (!step) return;
      e.preventDefault();
      const d = fromISO(state.selected);
      d.setDate(d.getDate() + step);
      selectDate(toISO(d), { focus: true });
    });

    $('#event-form').addEventListener('submit', saveEvent);
    $('#ev-allday').addEventListener('change', syncAllDay);
    $('#ev-date').addEventListener('input', syncDateOut);
    $('#ev-delete').addEventListener('click', deleteEvent);
    $('#ev-cancel').addEventListener('click', () => dlg().close());
    $('#dlg-close').addEventListener('click', () => dlg().close());
    dlg().addEventListener('click', (e) => { if (e.target === dlg()) dlg().close(); });

    updateTitle();
    renderCalendar();
    renderDay();
    try { await refreshSummary(); } catch (err) { toast(err.message); }
    await loadMonth();
}

  document.addEventListener('DOMContentLoaded', init);
})();