const user = { name: "", streak: 12 };

const data = {
  tasks:    { current: 5,    goal: 8,    unit: "",      step: 1 },
  water:    { current: 1.5,  goal: 2,    unit: " L",    step: 0.25 },
  calories: { current: 1450, goal: 2000, unit: " kcal", step: 50 },
  workout:  { current: 30,   goal: 45,   unit: " min",  step: 5 },
  goals:    { current: 3,    goal: 4,    unit: "",      step: 1 }
};

const moods = [
  { label: "Very low", score: 20 },
  { label: "Low", score: 40 },
  { label: "Okay", score: 60 },
  { label: "Good", score: 80 },
  { label: "Great", score: 100 }
];

let moodIndex = null;

const quotes = [
  "Small steps every day lead to big change.",
  "Progress, not perfection.",
  "You are one habit away from a better day.",
  "Drink water, take a walk, breathe."
];

const $ = (id) => document.getElementById(id);
const fmt = (n) => n.toLocaleString("en-US");

function render() {
  for (const key in data) {
    const { current, goal, unit } = data[key];
    $(`${key}-value`).textContent = key === "calories"
      ? `${fmt(current)}${unit}`
      : `${fmt(current)} / ${fmt(goal)}${unit}`;
    $(`${key}-bar`).style.width = Math.min(100, (current / goal) * 100) + "%";
  }
  if (moodIndex !== null) {
  $("mood-value").textContent = moods[moodIndex].label;
  $("mood-bar").style.width = moods[moodIndex].score + "%";
} else {
  $("mood-value").textContent = "Not checked in";
  $("mood-bar").style.width = "0%";
}
  $("streak").textContent = `${user.streak} days`;
}

function setGreeting(name) {
  const h = new Date().getHours();
  const part = h < 12 ? "morning" : h < 18 ? "afternoon" : "evening";

  $("greeting").textContent = `Good ${part}, ${name}`;
}

const PAGES = {
  tasks: "tasks.html",
  water: "water.html",
  calories: "food.html",
  workout: "workout.html",
  mood: "mood.html",
  goals: "goals.html"
};

document.querySelectorAll(".stat").forEach((card) => {
  card.addEventListener("click", () => {
    const page = PAGES[card.dataset.key];
    if (page) window.location.href = page;
  });
});

const dayOfYear = Math.floor((Date.now() - new Date(new Date().getFullYear(), 0, 0)) / 864e5);
$("quote").textContent = quotes[dayOfYear % quotes.length];


$("ai-btn").addEventListener("click", () => {
  window.location.href = "ai.html";
});

async function loadUser() {
  try {
    const res = await fetch("get_user.php");
    const d = await res.json();

    console.log("User response:", d);

    if (!res.ok || !d.ok) {
      window.location.href = "login.html";
      return;
    }

user.name = d.full_name;

console.log("Name from database:", user.name);

setGreeting(user.name);

console.log("Final greeting:", $("greeting").textContent);

  } catch (error) {
    console.error("Could not load user:", error);
  }
}

function fit() {
  const s = Math.min(1, (window.innerWidth - 32) / 1470);
  $("stage").style.width = 1470 * s + "px";
  $("stage").style.height = 868 * s + "px";
  $("app").style.transform = `scale(${s})`;
}
window.addEventListener("resize", fit);

async function loadWater() {
  try {
    const res = await fetch("water_api.php");
    const d = await res.json();
    data.water.current = d.total / 1000;
   data.water.goal = d.goal / 1000;
    render();
  } catch (err) {
    console.log("Could not load water data");
  }
}

async function loadWorkout() {
  try {
    const res = await fetch("workout_api.php");
    const d = await res.json();
    data.workout.current = d.total;
    data.workout.goal = d.goal;
    render();
  } catch (err) {
    console.log("Could not load workout data");
  }
}


async function loadCalories() {
  try {
    const res = await fetch("food.php?action=list");

    if (!res.ok) {
      throw new Error("Could not load food data");
    }

    const d = await res.json();

    data.calories.current = Number(d.total) || 0;


    if (d.goal !== null && Number(d.goal) > 0) {
      data.calories.goal = Number(d.goal);
    }

    render();

    console.log("Calories loaded:", data.calories.current);

  } catch (err) {
    console.error("Could not load calories:", err);
  }
}

async function loadMood() {
  try {
    const res = await fetch("mood_api.php?action=summary");

    if (!res.ok) {
      throw new Error("Could not load mood data");
    }

    const d = await res.json();

    if (d.today) {
      moodIndex = Number(d.today.mood_level) - 1;
    } else {
      moodIndex = null;
    }

    render();

    console.log("Mood loaded:", d.today);

  } catch (err) {
    console.error("Could not load mood:", err);
  }
}

async function loadTasks() {
  try {
    const res = await fetch("phptasks.php?action=list");
    const d = await res.json();

    if (!res.ok || !d.tasks) {
      throw new Error("Could not load tasks");
    }

    const tasks = d.tasks;

    data.tasks.current = tasks.filter(
      t => t.status === "completed"
    ).length;

    data.tasks.goal = tasks.length;

    render();

  } catch (err) {
    console.error("Could not load tasks:", err);
  }
}

async function loadGoals() {
  try {
    const res = await fetch("goals.php?action=list");

    if (!res.ok) {
      throw new Error("Could not load goals");
    }

    const d = await res.json();

   
    const activeGoals = d.goals.filter(g => Number(g.is_active) === 1);

    // Count completed goals
    data.goals.current = activeGoals.filter(
      g => Number(g.today_done) === 1
    ).length;

   
    data.goals.goal = activeGoals.length;

    render();

    console.log("Goals loaded:", data.goals);

  } catch (err) {
    console.error("Could not load goals:", err);
  }
}

loadUser();
fit();
setTimeout(render, 100);

loadWater();
loadWorkout();
loadTasks();
loadCalories();
loadMood();
loadGoals();