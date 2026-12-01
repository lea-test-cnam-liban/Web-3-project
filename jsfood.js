
const API_FOOD   = 'api/food.php';
const API_LOGOUT = 'api/logout.php';
const LOGIN_PAGE = 'login.html';

const $ = s => document.querySelector(s);
const fmt = n => Number(n).toLocaleString('en-US');
const todayStr = () => new Date().toLocaleDateString('en-CA');   // YYYY-MM-DD in local time

async function call(action, data, query = '') {
  const res = await fetch(API_FOOD + (data ? '' : '?action=' + action + query), {
    method: data ? 'POST' : 'GET',
    headers: { 'Content-Type': 'application/json' },
    body: data ? JSON.stringify({ action, ...data }) : undefined
  });
  if (res.status === 401) { location.href = LOGIN_PAGE; throw new Error('Not logged in'); }
  const j = await res.json();
  if (!res.ok) throw new Error(j.error || 'Something went wrong');
  return j;
}

function render(d) {
  $('#total').textContent = fmt(d.total);
  const bar = $('#calBar'), hint = $('#hint'), goalText = $('#goalText');
  hint.className = 'hint';
  if (d.goal) {
    goalText.textContent = ` / ${fmt(d.goal)} kcal`;
    bar.style.width = Math.min(100, d.total / d.goal * 100) + '%';
    if (d.total > d.goal) { hint.textContent = `${fmt(d.total - d.goal)} kcal over your goal`; hint.classList.add('over'); }
    else hint.textContent = `${fmt(d.goal - d.total)} kcal left today`;
  } else {
    goalText.textContent = ' kcal';
    bar.style.width = '0%';
    hint.textContent = 'Add a Calories goal on the Goals page to see your progress here.';
  }

  const box = $('#list');
  box.innerHTML = '';
  if (!d.entries.length) { box.innerHTML = '<div class="empty">Nothing logged for this day yet.</div>'; return; }

  d.entries.forEach(e => {
    const row = document.createElement('div'); row.className = 'f';
    const main = document.createElement('div'); main.className = 'main';
    const nm = document.createElement('div'); nm.className = 'nm'; nm.textContent = e.food_name;
    const meta = document.createElement('div'); meta.className = 'meta';
    meta.textContent = (e.quantity ? e.quantity + ' · ' : '') + e.time;
    main.append(nm, meta);
    const kc = document.createElement('div'); kc.className = 'kc'; kc.textContent = fmt(e.calories) + ' kcal';
    const del = document.createElement('button'); del.className = 'del'; del.title = 'Delete'; del.textContent = '🗑';
    del.onclick = () => remove(e.food_id);
    row.append(main, kc, del);
    box.append(row);
  });
}

async function load() {
  try { render(await call('list', null, '&date=' + encodeURIComponent($('#day').value))); }
  catch (e) { $('#err').textContent = e.message; }
}
async function remove(id) {
  if (!confirm('Delete this entry?')) return;
  try { await call('delete', { food_id: id }); await load(); }
  catch (e) { $('#err').textContent = e.message; }
}

$('#day').value = todayStr();
$('#day').max = todayStr();
$('#day').onchange = load;

$('#foodForm').onsubmit = async e => {
  e.preventDefault();
  $('#err').textContent = '';
  try {
    await call('create', { food_name: $('#fName').value, quantity: $('#fQty').value, calories: $('#fCal').value, date: $('#day').value });
    $('#foodForm').reset();
    await load();
  } catch (err) { $('#err').textContent = err.message; }
};
$('#logout').onclick = () => fetch(API_LOGOUT).finally(() => location.href = LOGIN_PAGE);
load();