
(function () {
  const icons = {
    spark: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/>',
    dashboard: '<rect x="3" y="3" width="7" height="9" rx="2"/><rect x="14" y="3" width="7" height="5" rx="2"/><rect x="14" y="12" width="7" height="9" rx="2"/><rect x="3" y="16" width="7" height="5" rx="2"/>',
    tasks: '<rect x="3" y="3" width="18" height="18" rx="5"/><path d="M8 12.5l3 3 5-6"/>',
    calendar: '<rect x="3" y="5" width="18" height="16" rx="4"/><path d="M8 3v4M16 3v4M3 10h18"/>',
    mood: '<circle cx="12" cy="12" r="9"/><path d="M8 14q4 4 8 0"/><path d="M9 9.5h.01M15 9.5h.01"/>',
    food: '<path d="M6 3v7a2 2 0 0 0 4 0V3M8 3v18M17 3c-2 2-3 5-3 8h3v10"/>',
    water: '<path d="M12 3s6 6.3 6 10.8a6 6 0 0 1-12 0C6 9.3 12 3 12 3z"/>',
    workout: '<path d="M6 7v10M18 7v10M3 10v4M21 10v4M6 12h12"/>',
    goals: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>'
  };

  const links = [
    ["Dashboard", "index.html", "dashboard"],
    ["Tasks", "tasks.html", "tasks"],
    ["Calendar", "calendar.html", "calendar"],
    ["Mood", "mood.html", "mood"],
    ["Food", "food.html", "food"],
    ["Water", "water.html", "water"],
    ["Workout", "workout.html", "workout"],
    ["Goals", "goals.html", "goals"]
  ];

  const page = location.pathname.split("/").pop() || "index.html";

  const svg = (name) =>
    `<svg class="lg-ic" viewBox="0 0 24 24" aria-hidden="true">${icons[name]}</svg>`;

  const html = `
    <a class="lg-brand" href="index.html">
      ${svg("spark")}
      <span>LifeGlow</span>
    </a>

    <nav class="lg-nav">
      ${links.map(([label, href, icon]) =>
        `<a href="${href}"${href === page ? ' class="lg-active" aria-current="page"' : ""}>
          ${svg(icon)}
          ${label}
        </a>`
      ).join("")}
    </nav>

    <a class="logout" href="logout.php">
      <span>↩</span>
      <span>Log out</span>
    </a>
  `;

  const el = document.getElementById("lg-sidebar");

  if (el) {
    el.innerHTML = html;
  }

  console.log("Sidebar loaded:", el);
  console.log("Logout button:", document.querySelector(".logout"));

  // Floating AI button
  if (page !== "ai.html" && !document.querySelector(".ask-ai, #ai-btn")) {
    const a = document.createElement("a");
    a.className = "lg-ask-ai";
    a.href = "ai.html";
    a.innerHTML = svg("spark") + "<span>Ask LifeGlow AI</span>";
    document.body.appendChild(a);
  }

  // Dashboard scaling
  const stage = document.getElementById("stage");
  const app = document.getElementById("app");

  if (stage && app) {
    const fit = () => {
      const s = Math.min(1, (window.innerWidth - 32) / 1470);
      stage.style.width = 1470 * s + "px";
      stage.style.height = 868 * s + "px";
      app.style.transform = `scale(${s})`;
    };

    window.addEventListener("resize", fit);
    fit();
  }
})();
