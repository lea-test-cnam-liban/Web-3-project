const API = "workout_api.php";
let goalMin = 45;

const VIDEOS = {
  "Abs":         ["QBwC-DmSmeU", "hhmIBwtweQs"],
  "Arms":        ["h4SiwT91r0Q", "KGDhtH4ouME"],
  "Back":        ["AgUPhDMesyk", "137BbBHSD8M"],
  "Legs":        ["P_dU6o5CXWA", "kFUMQDQQWNY"],
  "Full body":   ["QWImOxVxxsU", "1PbXNE7FVmw"],
  "Cardio":      ["X3HW8_fSw6w", "zmxPXaeEXBU"],
  "Stretching":  ["YZMeaq-m7FY", "l6FfN8tH1z4"],
  "Weight loss": ["9UQXI0kfbJs", "pDGIvEWW8t8"]
};
const TYPES = Object.keys(VIDEOS);

const $ = (id) => document.getElementById(id);
const fmt = (n) => n.toLocaleString("en-US");

async function loadWorkout() {
  try {
    const res = await fetch(API);
    const data = await res.json();
    goalMin = data.goal;
    $("goal-input").value = goalMin;
    render(data.total, data.logs);
    renderWeek(data.week);
  } catch (err) {
    $("workout-msg").textContent = "Could not load your workout data.";
  }
}

function render(total, logs) {
  $("workout-total").textContent = `${fmt(total)} / ${fmt(goalMin)} min`;
  $("workout-bar").style.width = Math.min(100, (total / goalMin) * 100) + "%";

  const pct = total / goalMin;
  $("workout-msg").textContent =
    pct >= 1   ? "Goal reached! Great job." :
    pct >= 0.5 ? "Over halfway there, keep going!" :
    pct > 0    ? "Good start, keep moving." :
                 "Time to move!";

  const list = $("workout-list");
  list.innerHTML = "";

  if (!logs.length) {
    const p = document.createElement("li");
    p.className = "empty-msg";
    p.textContent = "No workouts logged yet today.";
    list.appendChild(p);
    return;
  }

  logs.forEach((log) => {
    const li = document.createElement("li");

    const badge = document.createElement("span");
    badge.className = "badge";
    badge.textContent = log.workout_type;

    const info = document.createElement("div");
    info.className = "w-info";
    info.textContent = `${fmt(Number(log.duration_min))} min`;
    if (log.note) {
      const note = document.createElement("span");
      note.className = "w-note";
      note.textContent = log.note;
      info.appendChild(note);
    }

    const del = document.createElement("button");
    del.className = "del";
    del.textContent = "Delete";
    del.addEventListener("click", () => removeLog(log.id));

    li.append(badge, info, del);
    list.appendChild(li);
  });
}

function renderWeek(week) {
  const chart = $("week-chart");
  chart.innerHTML = "";

  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const key = new Date(d.getTime() - d.getTimezoneOffset() * 60000)
      .toISOString().slice(0, 10);
    const min = Number(week[key] || 0);

    const col = document.createElement("div");
    col.className = "week-col";

    const val = document.createElement("span");
    val.className = "week-val";
    val.textContent = min ? min + " min" : "";

    const bar = document.createElement("div");
    bar.className = "week-bar" + (min === 0 ? " empty" : min >= goalMin ? " reached" : "");
    bar.style.height = Math.min(100, (min / goalMin) * 100) * 0.8 + "%";

    const day = document.createElement("span");
    day.className = "week-day";
    day.textContent = d.toLocaleDateString("en", { weekday: "short" });

    col.append(val, bar, day);
    chart.appendChild(col);
  }
}

async function addWorkout() {
  const type = $("type-select").value;
  const minutes = Number($("minutes").value);
  const note = $("note").value;

  if (!minutes || minutes < 1 || minutes > 600) {
    $("workout-msg").textContent = "Enter minutes between 1 and 600.";
    return;
  }
  try {
    const res = await fetch(API, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ workout_type: type, duration_min: minutes, note: note })
    });
    if (!res.ok) throw new Error();
    $("minutes").value = "";
    $("note").value = "";
    loadWorkout();
  } catch (err) {
    $("workout-msg").textContent = "Could not save. Try again.";
  }
}

async function removeLog(id) {
  await fetch(`${API}?id=${id}`, { method: "DELETE" });
  loadWorkout();
}

async function saveGoal() {
  const goal = Number($("goal-input").value);
  if (!goal || goal < 5 || goal > 600) {
    $("workout-msg").textContent = "Goal must be between 5 and 600 minutes.";
    return;
  }
  try {
    const res = await fetch(API, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ goal_min: goal })
    });
    if (!res.ok) throw new Error();
    loadWorkout();
  } catch (err) {
    $("workout-msg").textContent = "Could not save the goal.";
  }
}

let currentCat = TYPES[0];
let currentVideo = 0;

function renderChips() {
  const box = $("cat-chips");
  box.innerHTML = "";
  TYPES.forEach((cat) => {
    const b = document.createElement("button");
    b.className = "chip" + (cat === currentCat ? " active" : "");
    b.textContent = cat;
    b.addEventListener("click", () => {
      currentCat = cat;
      currentVideo = 0;
      renderChips();
      renderVideos();
    });
    box.appendChild(b);
  });
}

function renderVideos() {
  const ids = VIDEOS[currentCat];

  const player = $("video-player");
  player.innerHTML = "";
  const frame = document.createElement("iframe");
  frame.src = `https://www.youtube.com/embed/${ids[currentVideo]}`;
  frame.title = `${currentCat} workout video`;
  frame.allow = "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture";
  frame.allowFullscreen = true;
  player.appendChild(frame);

  const list = $("video-list");
  list.innerHTML = "";
  ids.forEach((id, i) => {
    const item = document.createElement("button");
    item.className = "video-item" + (i === currentVideo ? " active" : "");

    const img = document.createElement("img");
    img.src = `https://img.youtube.com/vi/${id}/mqdefault.jpg`;
    img.alt = "";

    const label = document.createElement("span");
    label.textContent = `${currentCat} workout ${i + 1}`;

    item.append(img, label);
    item.addEventListener("click", () => {
      currentVideo = i;
      renderVideos();
    });
    list.appendChild(item);
  });

  const logBtn = document.createElement("button");
  logBtn.className = "btn primary log-this";
  logBtn.textContent = `Log a ${currentCat} workout`;
  logBtn.addEventListener("click", () => {
    $("type-select").value = currentCat;
    window.scrollTo({ top: 0, behavior: "smooth" });
    document.querySelector(".main").scrollTo({ top: 0, behavior: "smooth" });
    $("minutes").focus();
  });
  list.appendChild(logBtn);
}

function fillTypes() {
  const select = $("type-select");
  TYPES.forEach((t) => {
    const opt = document.createElement("option");
    opt.value = t;
    opt.textContent = t;
    select.appendChild(opt);
  });
}

function fit() {
  const s = Math.min(1, (window.innerWidth - 32) / 1470);
  $("stage").style.width = 1470 * s + "px";
  $("stage").style.height = 868 * s + "px";
  $("app").style.transform = `scale(${s})`;
}

$("add-btn").addEventListener("click", addWorkout);
$("goal-save").addEventListener("click", saveGoal);
window.addEventListener("resize", fit);

fillTypes();
renderChips();
renderVideos();
fit();
loadWorkout();