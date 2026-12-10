const API = 'phpai.php';
const $ = (s) => document.querySelector(s);
const log = $('#log');
const input = $('#msg');
const sendBtn = $('#send');
const history = [];
let busy = false;

function bubble(text, cls) {
  const d = document.createElement('div');
  d.className = 'msg ' + cls;
  d.textContent = text;
  log.appendChild(d);
  log.scrollTop = log.scrollHeight;
  return d;
}

async function ask(text) {
  text = text.trim();
  if (!text || busy) return;
  busy = true;
  sendBtn.disabled = true;
  bubble(text, 'me');
  input.value = '';
  const wait = bubble('Thinking...', 'bot typing');

  try {
    const res = await fetch(API, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: text, history })
    });
    const raw = await res.text();
    let j;
    try { j = JSON.parse(raw); }
    catch (e) { throw new Error('Server replied (' + res.status + '): ' + (raw.slice(0, 120) || 'nothing')); }
    if (!res.ok) throw new Error(j.error || 'Something went wrong.');

    wait.className = 'msg bot';
    wait.textContent = j.reply;
    history.push({ role: 'user', content: text }, { role: 'assistant', content: j.reply });
    if (history.length > 16) history.splice(0, history.length - 16);
  } catch (e) {
    wait.className = 'msg err';
    wait.textContent = e.message;
  } finally {
    busy = false;
    sendBtn.disabled = false;
    input.focus();
    log.scrollTop = log.scrollHeight;
  }
}

$('#form').addEventListener('submit', (e) => {
  e.preventDefault();
  ask(input.value);
});

document.querySelectorAll('.ai-chip').forEach((chip) => {
  chip.addEventListener('click', () => ask(chip.dataset.q));
});

bubble("Hi! I'm your LifeGlow assistant. Ask me to plan your day, suggest a simple workout, or help you build healthy habits.", 'bot');
input.focus();