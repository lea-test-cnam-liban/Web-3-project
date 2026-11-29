const $ = s => document.querySelector(s);


const data = {
  name: 'Lea',
  streak: 12,
  quote: 'Small steps every day lead to big change.',
  stats: [
    { icon: '✅', label: 'Tasks',     value: '5 / 8',      pct: 5/8,    color: '#6c5ce7' },
    { icon: '💧', label: 'Hydration', value: '1.5 / 2 L',  pct: 1.5/2,  color: '#4cc9f0' },
    { icon: '🔥', label: 'Calories',  value: '1,450 kcal', pct: 1450/2000, color: '#f89b4f' },
    { icon: '🏋️', label: 'Workout',   value: '30 / 45 min',pct: 30/45,  color: '#ff6b6b' },
    { icon: '😊', label: 'Mood',      value: 'Happy',      pct: 0.75,   color: '#ff8fab' },
    { icon: '🎯', label: 'Goals',     value: '3 / 4',      pct: 3/4,    color: '#2ec4b6' }
  ]
};

function render(d) {
  const h = new Date().getHours();
  $('#hello').textContent = (h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening') + ', ' + d.name;
  $('#streak').textContent = d.streak + ' days';
  $('#quote').textContent = d.quote;
  $('#stats').innerHTML = d.stats.map(s => `
    <div class="card">
      <div class="l"><span>${s.icon}</span>${s.label}</div>
      <div class="v">${s.value}</div>
      <div class="bar"><i data-w="${Math.round(s.pct * 100)}" style="background:${s.color}"></i></div>
    </div>`).join('');
  requestAnimationFrame(() => document.querySelectorAll('.bar i').forEach(b => b.style.width = b.dataset.w + '%'));
}
render(data);


fetch('../api/me.php')
  .then(r => r.status === 401 ? (location.href = 'login.html') : r.json())
  .then(j => { if (j && j.user) { data.name = j.user.full_name.split(' ')[0]; render(data); } })
  .catch(() => {});

$('#logout').onclick = () => fetch('../api/logout.php').finally(() => location.href = 'login.html');


$('#aiBtn').onclick = () => $('#aiPanel').classList.toggle('open');
$('#aiForm').onsubmit = e => {
  e.preventDefault();
  const q = $('#aiInput').value.trim(); if (!q) return;
  const box = $('#msgs');
  box.insertAdjacentHTML('beforeend', '<div class="b u"></div>');
  box.lastChild.textContent = q;
  box.insertAdjacentHTML('beforeend', '<div class="b">The AI assistant will reply here once the backend is connected.</div>');
  box.scrollTop = box.scrollHeight;
  $('#aiInput').value = '';
};


fetch('../api/tasks.php?action=list')
  .then(r => r.ok ? r.json() : null)
  .then(j => {
    if (!j) return;
    const total = j.tasks.length, done = j.tasks.filter(t => t.status === 'completed').length;
    data.stats[0].value = done + ' / ' + total;
    data.stats[0].pct = total ? done / total : 0;
    render(data);
  })
  .catch(() => {});