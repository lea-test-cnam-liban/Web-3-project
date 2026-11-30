
const API_GOALS  = 'goals.php';
const API_LOGOUT = 'logout.php';
const LOGIN_PAGE = 'login.html';


const $ = s => document.querySelector(s);
const UNITS = { hydration: 'ml', calories: 'kcal', workout: 'min', mood: 'times', task: 'tasks', custom: '' };
const TYPE_NAMES = { hydration: 'Hydration', calories: 'Calories', workout: 'Workout', mood: 'Mood', task: 'Tasks', custom: 'Custom' };
const num = n => String(parseFloat(Number(n).toFixed(2)));   

async function call(action, data) {
  const res = await fetch(API_GOALS + (data ? '' : '?action=' + action), {
    method: data ? 'POST' : 'GET',
    headers: { 'Content-Type': 'application/json' },
    body: data ? JSON.stringify({ action, ...data }) : undefined
  });
  if (res.status === 401) { location.href = LOGIN_PAGE; throw new Error('Not logged in'); }
    const text = await res.text();
  let j;
  try { j = JSON.parse(text); }
  catch (e) { throw new Error('Server replied (' + res.status + '): ' + (text.slice(0, 150) || 'nothing')); }
  if (!res.ok) throw new Error(j.error || 'Something went wrong');
  return j;
}

function render(data) {
  $('#streakNow').textContent  = data.streak.current;
  $('#streakBest').textContent = data.streak.longest;

  const box = $('#goals');
  box.innerHTML = '';
  if (!data.goals.length) {
    box.innerHTML = '<div class="empty">No goals yet. Add your first one above.</div>';
    return;
  }

  data.goals.forEach(g => {
    const card = document.createElement('div');
    card.className = 'goal' + (g.is_active ? '' : ' off');

    const top = document.createElement('div'); top.className = 'g-top';
    const title = document.createElement('div'); title.className = 'g-title';
    title.textContent = g.title;
    const tag = document.createElement('span'); tag.className = 'g-tag';
    tag.textContent = TYPE_NAMES[g.goal_type] || g.goal_type;
    title.append(tag);
    if (!g.is_active) {
      const off = document.createElement('span'); off.className = 'g-tag'; off.textContent = 'Archived'; title.append(off);
    } else if (g.today_done) {
      const ok = document.createElement('span'); ok.className = 'g-tag done'; ok.textContent = 'Done today'; title.append(ok);
    }
    top.append(title);

    const val = document.createElement('div'); val.className = 'g-val';
    val.textContent = `Today: ${num(g.today_value)} / ${num(g.target_value)}${g.unit ? ' ' + g.unit : ''}`;

    const bar = document.createElement('div'); bar.className = 'bar';
    const fill = document.createElement('i');
    fill.style.background = g.today_done ? '#2ec4b6' : '#6c5ce7';
    fill.style.width = Math.min(100, g.today_value / g.target_value * 100) + '%';
    bar.append(fill);

    const act = document.createElement('div'); act.className = 'g-act';
    if (g.is_active) {
      const amt = document.createElement('input');
      amt.type = 'number'; amt.min = '0'; amt.step = 'any'; amt.placeholder = 'Amount';
      const log = document.createElement('button'); log.textContent = 'Log progress';
      log.onclick = () => run('log', { goal_id: g.goal_id, amount: amt.value });
      act.append(amt, log);
    }
    const arch = document.createElement('button'); arch.className = 'ghost';
    arch.textContent = g.is_active ? 'Archive' : 'Reactivate';
    arch.onclick = () => run('toggle', { goal_id: g.goal_id, is_active: g.is_active ? 0 : 1 });
    const del = document.createElement('button'); del.className = 'ghost'; del.textContent = 'Delete';
    del.onclick = () => { if (confirm('Delete this goal and its history?')) run('delete', { goal_id: g.goal_id }); };
    act.append(arch, del);

    card.append(top, val, bar, act);
    box.append(card);
  });
}

async function load() {
  try { render(await call('list')); }
  catch (e) { $('#err').textContent = e.message; }
}
async function run(action, data) {
  $('#err').textContent = '';
  try { await call(action, data); await load(); }
  catch (e) { $('#err').textContent = e.message; }
}

$('#gType').onchange = () => { $('#gUnit').value = UNITS[$('#gType').value] || ''; };
$('#gUnit').value = UNITS[$('#gType').value] || '';

$('#goalForm').onsubmit = async e => {
  e.preventDefault();
  $('#err').textContent = '';
  try {
    await call('create', { title: $('#gTitle').value, goal_type: $('#gType').value, target_value: $('#gTarget').value, unit: $('#gUnit').value });
    $('#goalForm').reset(); $('#gUnit').value = UNITS[$('#gType').value] || '';
    await load();
  } catch (err) { $('#err').textContent = err.message; }
};
if ($('#logout')) $('#logout').onclick = () => fetch(API_LOGOUT).finally(() => location.href = LOGIN_PAGE);
load();