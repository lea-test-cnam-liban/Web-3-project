
const API_FOOD   = 'food.php';
const API_LOGOUT = 'logout.php';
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
    const text = await res.text();
  let j;
  try { j = JSON.parse(text); }
  catch (e) { throw new Error('Server replied (' + res.status + '): ' + (text.slice(0, 150) || 'nothing')); }
  if (!res.ok) throw new Error(j.error || 'Something went wrong');
  return j;
}

function render(d) {
  const bar = $('#calBar'), hint = $('#hint');
  hint.className = 'fd-hint';
  if (d.goal) {
    $('#total').textContent = `${fmt(d.total)} / ${fmt(d.goal)} kcal`;
    bar.style.width = Math.min(100, d.total / d.goal * 100) + '%';
    if (d.total > d.goal) { hint.textContent = `${fmt(d.total - d.goal)} kcal over your goal`; hint.classList.add('over'); }
    else hint.textContent = `${fmt(d.goal - d.total)} kcal left today`;
  } else {
    $('#total').textContent = `${fmt(d.total)} kcal`;
    bar.style.width = '0%';
    hint.textContent = 'Add a Calories goal on the Goals page to see your progress here.';
  }

  const box = $('#list');
  box.innerHTML = '';
  if (!d.entries.length) { box.innerHTML = '<div class="fd-empty">Nothing logged for this day yet.</div>'; return; }

  d.entries.forEach(e => {
    const row = document.createElement('div'); row.className = 'fd-row';
    const main = document.createElement('div'); main.className = 'main';
    const nm = document.createElement('div'); nm.className = 'nm'; nm.textContent = e.food_name;
    const meta = document.createElement('div'); meta.className = 'meta';
    meta.textContent = (e.quantity ? e.quantity + ' · ' : '') + e.time;
    main.append(nm, meta);
    const kc = document.createElement('div'); kc.className = 'kc'; kc.textContent = fmt(e.calories) + ' kcal';
    const del = document.createElement('button'); del.className = 'del'; del.textContent = 'Delete';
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


function fit() {
  const s = Math.min(1, (window.innerWidth - 32) / 1470);
  $('#stage').style.width = 1470 * s + 'px';
  $('#stage').style.height = 868 * s + 'px';
  $('#app').style.transform = `scale(${s})`;
}
window.addEventListener('resize', fit);
fit();

load();