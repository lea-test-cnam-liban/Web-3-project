(() => {
  'use strict';

  const API = 'php/mood_api.php';
  const MAX_FEELINGS = 5;

  const ENERGY_LABELS = { 1: 'Drained', 2: 'Low', 3: 'Steady', 4: 'Good', 5: 'Energised' };
  const MOOD_COLORS = { 1: '#FF6B6B', 2: '#F59A4E', 3: '#45C4EC', 4: '#2EC4B6', 5: '#6C5CE7' };
  const MOOD_LABELS = { 1: 'Very low', 2: 'Low', 3: 'Okay', 4: 'Good', 5: 'Great' };

  const PROMPTS = [
    'What is one thing that went well today, however small?',
    'What is taking up the most space in your mind right now?',
    'What would you say to a friend who felt the way you feel today?',
    'What do you need more of this week, and what do you need less of?',
    'Describe a moment today when you felt at ease.',
    'What are you proud of that nobody has noticed yet?',
    'What is one thing you can let go of tonight?',
    'Who made your day a little easier, and how?',
    'What does your body need from you right now?',
    'If tomorrow went well, what would it look like?'
  ];


  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  const state = { csrf: '', mood: null, promptIndex: 0 };

  async function api(action, { method = 'GET', body } = {}) {
    const res = await fetch(`${API}?action=${encodeURIComponent(action)}`, {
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
    const el = $('#toast');
    el.textContent = message;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
  }

  function setMsg(id, text, type = '') {
    const el = $(id);
    el.textContent = text;
    el.className = 'form-msg' + (type ? ' ' + type : '');
  }

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }


  function formatDate(iso) {
    const d = new Date(iso.replace(' ', 'T'));
    return d.toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  }

  function setGreeting(name) {
    const h = new Date().getHours();
    const part = h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
    $('#greeting').textContent = name ? `${part}, ${name}` : part;
  }

  function renderSummary(data) {
    state.csrf = data.csrf || state.csrf;
    setGreeting(data.user_name);

    // Streak
    $('#streak-days').textContent = data.streak;
    $('#streak-note').textContent = data.checked_in_today
      ? 'Keep it glowing'
      : data.streak > 0 ? 'Check in today to keep your streak going.' : 'Check in today to start your streak.';

    const chart = $('#week-chart');
    chart.replaceChildren();
    data.week.forEach((d) => {
      const day = el('div', 'day' + (d.is_today ? ' today' : ''));
      const track = el('div', 'bar-track');
      if (d.mood_level) {
        const bar = el('div', 'bar');
        bar.style.height = `${d.mood_level * 20}%`;
        bar.style.background = MOOD_COLORS[d.mood_level];
        track.appendChild(bar);
        track.title = `${d.label}: ${MOOD_LABELS[d.mood_level]}`;
      } else {
        track.title = `${d.label}: no check-in`;
      }
      day.append(track, el('span', 'day-label', d.label));
      chart.appendChild(day);
    });

    $('#week-summary').textContent = data.week_average
      ? `Your average this week is ${data.week_average} out of 5.`
      : 'Your mood over the last seven days will appear here.';

    const top = $('#top-feelings');
    top.replaceChildren();
    data.top_feelings.forEach((f) => top.appendChild(el('span', 'chip-static', f)));

    state.mood = data.today ? data.today.mood_level : null;
    const status = $('#checkin-status');
    status.textContent = data.today ? `Checked in: ${MOOD_LABELS[data.today.mood_level]}` : 'Not checked in yet';
    status.classList.toggle('done', !!data.today);
    $('#checkin-btn').textContent = data.today ? 'Update check-in' : 'Save check-in';

    if (data.today) {
      const radio = $(`input[name="mood"][value="${data.today.mood_level}"]`);
      if (radio) radio.checked = true;
      $('#energy').value = data.today.energy_level;
      $$('#feeling-chips input').forEach((cb) => { cb.checked = data.today.feelings.includes(Number(cb.value)); });
    }
    updateEnergyLabel();
    limitFeelings();

  }

  function renderFeelings(list) {
    const wrap = $('#feeling-chips');
    wrap.replaceChildren();
    list.forEach((f) => {
      const label = el('label', 'chip');
      const input = document.createElement('input');
      input.type = 'checkbox';
      input.value = f.id;
      input.addEventListener('change', limitFeelings);
      label.append(input, el('span', '', f.name));
      wrap.appendChild(label);
    });
  }

  function limitFeelings() {
    const boxes = $$('#feeling-chips input');
    const count = boxes.filter((b) => b.checked).length;
    boxes.forEach((b) => { b.disabled = !b.checked && count >= MAX_FEELINGS; });
  }

  function updateEnergyLabel() {
    $('#energy-out').textContent = ENERGY_LABELS[$('#energy').value];
  }

  async function saveCheckin(e) {
    e.preventDefault();
    const selected = $('input[name="mood"]:checked');
    if (!selected) {
      setMsg('#checkin-msg', 'Choose how you are feeling to save your check-in.', 'error');
      return;
    }
    const btn = $('#checkin-btn');
    btn.disabled = true;
    setMsg('#checkin-msg', '');
    try {
      const data = await api('save_checkin', {
        method: 'POST',
        body: {
          mood_level: Number(selected.value),
          energy_level: Number($('#energy').value),
          feelings: $$('#feeling-chips input:checked').map((c) => Number(c.value)),
        }
      });
      renderSummary(data);
      toast('Check-in saved');
    } catch (err) {
      setMsg('#checkin-msg', err.message, 'error');
    } finally {
      btn.disabled = false;
    }
  }

  function showPrompt() {
    $('#prompt-text').textContent = PROMPTS[state.promptIndex % PROMPTS.length];
  }

  function renderEntries(entries) {
    const list = $('#entries');
    list.replaceChildren();
    if (!entries.length) {
      list.appendChild(el('li', 'empty', 'Your reflections will appear here after your first entry.'));
      return;
    }
    entries.forEach((en) => {
      const li = el('li', 'entry');
      const top = el('div', 'entry-top');
      top.appendChild(el('span', 'entry-date', formatDate(en.created_at)));

      const del = el('button', 'icon-btn');
      del.type = 'button';
      del.setAttribute('aria-label', 'Delete this entry');
      del.innerHTML = '<svg class="ic"><use href="#i-trash"/></svg>';
      del.addEventListener('click', () => deleteEntry(en.id));
      top.appendChild(del);

      li.appendChild(top);
      if (en.prompt) li.appendChild(el('p', 'entry-prompt', en.prompt));
      const text = el('p', 'entry-text', en.content);
      li.appendChild(text);
      if (en.content.length > 160 || en.content.split('\n').length > 3) {
        const more = el('button', 'link-btn', 'Read more');
        more.type = 'button';
        more.addEventListener('click', () => {
          const open = li.classList.toggle('open');
          more.textContent = open ? 'Show less' : 'Read more';
        });
        li.appendChild(more);
      }
      list.appendChild(li);
    });
  }

  async function loadEntries() {
    try { renderEntries((await api('journal')).entries); }
    catch (err) { toast(err.message); }
  }

  async function saveJournal(content, prompt, msgId, btn) {
    if (!content.trim()) {
      setMsg(msgId, 'Write a few words before saving.', 'error');
      return false;
    }
    btn.disabled = true;
    setMsg(msgId, '');
    try {
      const data = await api('save_journal', { method: 'POST', body: { content: content.trim(), prompt } });
      renderEntries(data.entries);
      toast('Entry saved');
      return true;
    } catch (err) {
      setMsg(msgId, err.message, 'error');
      return false;
    } finally {
      btn.disabled = false;
    }
  }

  async function deleteEntry(id) {
    if (!confirm('Delete this reflection? This cannot be undone.')) return;
    try {
      renderEntries((await api('delete_journal', { method: 'POST', body: { id } })).entries);
      toast('Entry deleted');
    } catch (err) { toast(err.message); }
  }

  function renderBoosters() {
    const list = $('#booster-list');
    list.replaceChildren();
    state.boosters.forEach((b) => {
      const done = state.done.has(b.id);
      const li = el('li', 'booster' + (done ? ' done' : ''));
      const info = el('div');
      info.append(el('div', 'booster-title', b.title), el('div', 'booster-meta', `${b.category}, ${b.duration_min} min`));
      const btn = el('button', 'check-btn');
      btn.type = 'button';
      btn.setAttribute('aria-pressed', String(done));
      btn.setAttribute('aria-label', done ? `Mark "${b.title}" as not done` : `Mark "${b.title}" as done`);
      btn.innerHTML = '<svg class="ic"><use href="#i-check"/></svg>';
      btn.addEventListener('click', () => toggleBooster(b.id, !done));
      li.append(info, btn);
      list.appendChild(li);
    });
  }

  async function toggleBooster(id, done) {
    try {
      await api('toggle_booster', { method: 'POST', body: { activity_id: id, done } });
      done ? state.done.add(id) : state.done.delete(id);
      renderBoosters();
      if (done) toast('Nicely done. Small steps add up.');
    } catch (err) { toast(err.message); }
  }

  function showAffirmation() {
    const pool = AFFIRMATIONS[tier(state.mood)];
    let next;
    do { next = pool[Math.floor(Math.random() * pool.length)]; } while (pool.length > 1 && next === $('#affirmation').textContent);
    $('#affirmation').textContent = next;
  }

  const PHASES = [
    { name: 'Inhale', sec: 4, scale: 1 },
    { name: 'Hold', sec: 4, scale: 1 },
    { name: 'Exhale', sec: 6, scale: 0.6 }
  ];
  const breath = { running: false, timer: null, tick: null, rounds: 0 };

  function runPhase(i) {
    if (!breath.running) return;
    const p = PHASES[i];
    const circle = $('#breath-circle');
    circle.style.transitionDuration = p.name === 'Hold' ? '0s' : `${p.sec}s`;
    circle.style.transform = `scale(${p.scale})`;
    $('#breath-label').textContent = p.name;

    let left = p.sec;
    $('#breath-count').textContent = left;
    clearInterval(breath.tick);
    breath.tick = setInterval(() => {
      left -= 1;
      $('#breath-count').textContent = left > 0 ? left : '';
    }, 1000);

    breath.timer = setTimeout(() => {
      clearInterval(breath.tick);
      if (i === PHASES.length - 1) {
        breath.rounds += 1;
        $('#breath-rounds').textContent = breath.rounds;
      }
      runPhase((i + 1) % PHASES.length);
    }, p.sec * 1000);
  }

  function toggleBreathing() {
    const btn = $('#breath-btn');
    const circle = $('#breath-circle');
    if (breath.running) {
      breath.running = false;
      clearTimeout(breath.timer);
      clearInterval(breath.tick);
      circle.style.transitionDuration = '0.6s';
      circle.style.transform = 'scale(0.6)';
      $('#breath-label').textContent = breath.rounds ? 'Well done' : 'Ready';
      $('#breath-count').textContent = '';
      btn.textContent = 'Start';
    } else {
      breath.running = true;
      btn.textContent = 'Stop';
      runPhase(0);
    }
  }

  async function init() {
    state.promptIndex = Math.floor(Math.random() * PROMPTS.length);
    showPrompt();
    setGreeting('');

    $('#energy').addEventListener('input', updateEnergyLabel);
    $('#checkin-form').addEventListener('submit', saveCheckin);

    $('#new-prompt').addEventListener('click', () => { state.promptIndex += 1; showPrompt(); });
    $('#breath-btn').addEventListener('click', toggleBreathing);

    const journalText = $('#journal-text');
    journalText.addEventListener('input', () => { $('#journal-count').textContent = `${journalText.value.length} / 5000`; });
    $('#journal-save').addEventListener('click', async () => {
      const ok = await saveJournal(journalText.value, $('#prompt-text').textContent, '#journal-msg', $('#journal-save'));
      if (ok) { journalText.value = ''; $('#journal-count').textContent = '0 / 5000'; }
    });

    $('#grat-save').addEventListener('click', async () => {
      const items = [1, 2, 3].map((n) => $(`#grat-${n}`).value.trim()).filter(Boolean);
      const ok = await saveJournal(items.map((t) => `- ${t}`).join('\n'), 'Three good things from today', '#grat-msg', $('#grat-save'));
      if (ok) [1, 2, 3].forEach((n) => { $(`#grat-${n}`).value = ''; });
    });

    try {
      const data = await api('summary');
      state.csrf = data.csrf;
      renderFeelings(data.feelings);
      renderSummary(data);
      await loadEntries();
    } catch (err) {
      setMsg('#checkin-msg', err.message, 'error');
    }
  }

  document.addEventListener('DOMContentLoaded', init);
})();