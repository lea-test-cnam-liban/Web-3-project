const API_TASKS  = 'phptasks.php';
  const API_LOGOUT = 'logout.php';
  const LOGIN_PAGE = 'login.html';


  const $ = s => document.querySelector(s);
  let tasks = [];

  async function call(action, data) {
    const res = await fetch(API_TASKS + (data ? '' : '?action=' + action), {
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

  function render() {
    const done = tasks.filter(t => t.status === 'completed').length;
    $('#count').textContent = `${done} / ${tasks.length} done`;
    $('#bar').style.width = tasks.length ? (done / tasks.length * 100) + '%' : '0%';
    const box = $('#list');
    box.innerHTML = '';
    if (!tasks.length) { box.innerHTML = '<div class="empty">No tasks yet. Add your first one above ✨</div>'; return; }
    const today = new Date().toISOString().slice(0, 10);

    tasks.forEach(t => {
      const row = document.createElement('div');
      row.className = 't' + (t.status === 'completed' ? ' done' : '');

      const cb = document.createElement('input');
      cb.type = 'checkbox'; cb.checked = t.status === 'completed';
      cb.onchange = () => update(t.task_id, { status: cb.checked ? 'completed' : 'pending' });

      const main = document.createElement('div'); main.className = 'main';
      const ttl = document.createElement('div'); ttl.className = 'ttl'; ttl.textContent = t.title;
      main.append(ttl);
      if (t.due_date) {
        const due = document.createElement('div');
        due.className = 'due' + (t.due_date < today && t.status !== 'completed' ? ' late' : '');
        due.textContent = '📅 ' + t.due_date;
        main.append(due);
      }

      const pill = document.createElement('span');
      pill.className = 'pill ' + t.priority; pill.textContent = t.priority;

      const del = document.createElement('button');
      del.className = 'del'; del.title = 'Delete'; del.textContent = '🗑';
      del.onclick = () => remove(t.task_id);

      row.append(cb, main, pill, del);
      box.append(row);
    });
  }

  async function load() {
  try {
    const result = await call('list');

    tasks = result.tasks || [];

    console.log("Tasks loaded:", tasks);

    render();

  } catch (e) {
    $('#err').textContent = e.message;
    console.error("Task loading error:", e);
  }
}
  async function update(id, fields) {
    try { await call('update', { task_id: id, ...fields }); await load(); }
    catch (e) { $('#err').textContent = e.message; }
  }
  async function remove(id) {
    if (!confirm('Delete this task?')) return;
    try { await call('delete', { task_id: id }); await load(); }
    catch (e) { $('#err').textContent = e.message; }
  }

  $('#addForm').onsubmit = async e => {
    e.preventDefault();
    $('#err').textContent = '';
    try {
      await call('create', { title: $('#title').value, due_date: $('#due').value, priority: $('#prio').value });
      $('#addForm').reset(); $('#prio').value = 'medium';
      await load();
    } catch (err) { $('#err').textContent = err.message; }
  };


  load();