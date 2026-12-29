(() => {
  "use strict";

  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");

  const statusEl = document.getElementById("status");
  const levelEl = document.getElementById("level");
  const timerEl = document.getElementById("timer");
  const scoreEl = document.getElementById("score");
  const progressTextEl = document.getElementById("progressText");
  const progressFillEl = document.getElementById("progressFill");
  const progressTrackEl = document.getElementById("progressTrack");
  const nodesCountEl = document.getElementById("nodesCount");
  const objectiveTextEl = document.getElementById("objectiveText");

  const startBtn = document.getElementById("startBtn");
  const pauseBtn = document.getElementById("pauseBtn");
  const resetBtn = document.getElementById("resetBtn");

  if (!canvas || !ctx) {
    console.error("Failed to initialize game canvas.");
    return;
  }

  const LEVEL_TIME = 60;
  const NODES_PER_LEVEL = 5;

  const state = {
    mode: "ready", // "ready" | "running" | "paused" | "gameover"
    level: 1,
    score: 0,
    timeLeft: LEVEL_TIME,
    nodesCollected: 0,
    time: 0,
    lastTime: 0,
    animationId: null,
    flashTimer: 0,
  };

  const keys = new Set();

  const player = {
    x: 80,
    y: canvas.height / 2,
    size: 26,
    speed: 240,
  };

  const node = {
    x: 680,
    y: 230,
    radius: 13,
  };

  let obstacles = [];

  const pathways = [
    [
      { x: 0, y: 100 },
      { x: 180, y: 100 },
      { x: 240, y: 160 },
      { x: 520, y: 160 },
      { x: 590, y: 80 },
      { x: 800, y: 80 },
    ],
    [
      { x: 0, y: 365 },
      { x: 140, y: 365 },
      { x: 210, y: 300 },
      { x: 460, y: 300 },
      { x: 540, y: 385 },
      { x: 800, y: 385 },
    ],
  ];

  const particles = Array.from({ length: 36 }, (_, i) => ({
    x: (i * 97) % canvas.width,
    y: (i * 61) % canvas.height,
    vx: (Math.random() - 0.5) * 24,
    vy: -10 - Math.random() * 20,
    radius: 1.2 + Math.random() * 2,
    alpha: 0.3 + Math.random() * 0.5,
    hue: i % 2 === 0 ? "#00f0ff" : "#1e90ff",
  }));

  function buildObstacles(level) {
    const speedBoost = 1 + (level - 1) * 0.18;
    obstacles = [
      { x: 260, y: 80, w: 22, h: 120, vy: 110 * speedBoost },
      { x: 430, y: 240, w: 22, h: 130, vy: -125 * speedBoost },
      { x: 590, y: 120, w: 22, h: 110, vy: 135 * speedBoost },
    ];
  }

  function spawnNode() {
    node.x = 120 + Math.random() * (canvas.width - 200);
    node.y = 60 + Math.random() * (canvas.height - 120);
  }

  function resetPlayer() {
    player.x = 70;
    player.y = canvas.height / 2;
  }

  function updateHUD() {
    const labels = {
      ready: "Ready",
      running: "Active",
      paused: "Paused",
      gameover: "Time Up",
    };
    statusEl.textContent = labels[state.mode];
    levelEl.textContent = state.level;
    timerEl.textContent = `${Math.max(0, Math.ceil(state.timeLeft))}s`;
    scoreEl.textContent = state.score;

    const pct = Math.min(100, Math.round((state.nodesCollected / NODES_PER_LEVEL) * 100));
    progressTextEl.textContent = `${pct}%`;
    progressFillEl.style.width = `${pct}%`;
    progressTrackEl.setAttribute("aria-valuenow", String(pct));

    nodesCountEl.textContent = `${state.nodesCollected} / ${NODES_PER_LEVEL}`;
    objectiveTextEl.innerHTML =
      `Collect <strong>${NODES_PER_LEVEL} Data Nodes</strong> in Level ${state.level} while avoiding security barriers.`;

    startBtn.disabled = state.mode === "running";
    pauseBtn.disabled = state.mode !== "running" && state.mode !== "paused";
    pauseBtn.textContent = state.mode === "paused" ? "Resume" : "Pause";
  }

  function drawBackground() {
    const grad = ctx.createLinearGradient(0, 0, 0, canvas.height);
    grad.addColorStop(0, "#040814");
    grad.addColorStop(0.55, "#061126");
    grad.addColorStop(1, "#030a18");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const gridSize = 40;
    const offsetY = (state.time * 22) % gridSize;
    ctx.save();
    ctx.strokeStyle = "rgba(0, 195, 255, 0.11)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 0; x <= canvas.width; x += gridSize) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, canvas.height);
    }
    for (let y = offsetY; y <= canvas.height; y += gridSize) {
      ctx.moveTo(0, y);
      ctx.lineTo(canvas.width, y);
    }
    ctx.stroke();

    pathways.forEach((pts, idx) => {
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
      ctx.strokeStyle = idx % 2 === 0 ? "rgba(0, 240, 255, 0.22)" : "rgba(30, 144, 255, 0.22)";
      ctx.lineWidth = 2;
      ctx.stroke();
    });

    particles.forEach((p) => {
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      ctx.fillStyle = p.hue;
      ctx.globalAlpha = p.alpha;
      ctx.fill();
    });
    ctx.restore();
  }

  function drawNode() {
    ctx.save();
    ctx.translate(node.x, node.y);
    ctx.rotate(state.time * 2.2);
    ctx.fillStyle = "#00f0ff";
    ctx.shadowColor = "#00f0ff";
    ctx.shadowBlur = 18;
    const r = node.radius;
    ctx.beginPath();
    ctx.moveTo(0, -r);
    ctx.lineTo(r, 0);
    ctx.lineTo(0, r);
    ctx.lineTo(-r, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawObstacles() {
    ctx.save();
    obstacles.forEach((ob) => {
      ctx.fillStyle = "rgba(255, 68, 102, 0.85)";
      ctx.shadowColor = "#ff4466";
      ctx.shadowBlur = 14;
      ctx.fillRect(ob.x, ob.y, ob.w, ob.h);
      ctx.strokeStyle = "#ffd1dc";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(ob.x, ob.y, ob.w, ob.h);
    });
    ctx.restore();
  }

  function drawPlayer() {
    ctx.save();
    const half = player.size / 2;
    ctx.fillStyle = state.flashTimer > 0 ? "#ff8899" : "#1e90ff";
    ctx.shadowColor = state.flashTimer > 0 ? "#ff4466" : "#00f0ff";
    ctx.shadowBlur = 16;
    ctx.beginPath();
    ctx.roundRect(player.x - half, player.y - half, player.size, player.size, 6);
    ctx.fill();

    ctx.strokeStyle = "#e6f7ff";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }

  function drawBanner(title, subtitle) {
    ctx.save();
    ctx.fillStyle = "rgba(4, 10, 24, 0.72)";
    ctx.strokeStyle = "rgba(0, 240, 255, 0.45)";
    ctx.lineWidth = 1.5;
    const w = 360;
    const h = 86;
    const x = (canvas.width - w) / 2;
    const y = (canvas.height - h) / 2;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 10);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#e6f7ff";
    ctx.font = "700 22px 'Segoe UI', system-ui, sans-serif";
    ctx.fillText(title, canvas.width / 2, canvas.height / 2 - 12);

    ctx.fillStyle = "#93c5e8";
    ctx.font = "400 14px 'Segoe UI', system-ui, sans-serif";
    ctx.fillText(subtitle, canvas.width / 2, canvas.height / 2 + 18);
    ctx.restore();
  }

  function update(dt) {
    state.time += dt;
    if (state.flashTimer > 0) state.flashTimer = Math.max(0, state.flashTimer - dt);

    particles.forEach((p) => {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.y < -10) {
        p.y = canvas.height + 10;
        p.x = Math.random() * canvas.width;
      }
      if (p.x < -10) p.x = canvas.width + 10;
      if (p.x > canvas.width + 10) p.x = -10;
    });

    if (state.mode !== "running") return;

    // Countdown timer
    state.timeLeft -= dt;
    if (state.timeLeft <= 0) {
      state.timeLeft = 0;
      state.mode = "gameover";
      updateHUD();
      return;
    }

    // Player movement
    let dx = 0;
    let dy = 0;
    if (keys.has("ArrowUp") || keys.has("w") || keys.has("W")) dy -= 1;
    if (keys.has("ArrowDown") || keys.has("s") || keys.has("S")) dy += 1;
    if (keys.has("ArrowLeft") || keys.has("a") || keys.has("A")) dx -= 1;
    if (keys.has("ArrowRight") || keys.has("d") || keys.has("D")) dx += 1;

    if (dx !== 0 && dy !== 0) {
      const inv = 1 / Math.SQRT2;
      dx *= inv;
      dy *= inv;
    }

    const half = player.size / 2;
    player.x = Math.max(half, Math.min(canvas.width - half, player.x + dx * player.speed * dt));
    player.y = Math.max(half, Math.min(canvas.height - half, player.y + dy * player.speed * dt));

    // Obstacle patrol & collision
    obstacles.forEach((ob) => {
      ob.y += ob.vy * dt;
      if (ob.y <= 16) {
        ob.y = 16;
        ob.vy = Math.abs(ob.vy);
      } else if (ob.y + ob.h >= canvas.height - 16) {
        ob.y = canvas.height - 16 - ob.h;
        ob.vy = -Math.abs(ob.vy);
      }

      const hit =
        player.x + half > ob.x &&
        player.x - half < ob.x + ob.w &&
        player.y + half > ob.y &&
        player.y - half < ob.y + ob.h;
      if (hit) {
        state.flashTimer = 0.4;
        resetPlayer();
      }
    });

    // Collect node
    const dist = Math.hypot(player.x - node.x, player.y - node.y);
    if (dist < half + node.radius) {
      state.score += 100 * state.level;
      state.nodesCollected += 1;
      if (state.nodesCollected >= NODES_PER_LEVEL) {
        state.level += 1;
        state.nodesCollected = 0;
        state.timeLeft = LEVEL_TIME;
        buildObstacles(state.level);
      }
      spawnNode();
    }

    updateHUD();
  }

  function render() {
    drawBackground();
    drawNode();
    drawObstacles();
    drawPlayer();

    if (state.mode === "ready") {
      drawBanner("CYBER GRID READY", "Press Start and collect the glowing Data Nodes");
    } else if (state.mode === "paused") {
      drawBanner("PAUSED", "Press Resume or P to continue");
    } else if (state.mode === "gameover") {
      drawBanner("TIME UP", `Final Score: ${state.score} — Press Reset to play again`);
    }
  }

  function gameLoop(timestamp) {
    const dt = state.lastTime ? Math.min((timestamp - state.lastTime) / 1000, 0.05) : 0;
    state.lastTime = timestamp;

    update(dt);
    render();

    if (state.mode === "running") {
      state.animationId = window.requestAnimationFrame(gameLoop);
    } else {
      state.animationId = null;
    }
  }

  function startGame() {
    if (state.mode === "running") return;
    if (state.mode === "gameover") resetGame();
    state.mode = "running";
    state.lastTime = 0;
    updateHUD();
    state.animationId = window.requestAnimationFrame(gameLoop);
  }

  function togglePause() {
    if (state.mode === "running") {
      state.mode = "paused";
      if (state.animationId !== null) {
        window.cancelAnimationFrame(state.animationId);
        state.animationId = null;
      }
      updateHUD();
      render();
    } else if (state.mode === "paused") {
      state.mode = "running";
      state.lastTime = 0;
      updateHUD();
      state.animationId = window.requestAnimationFrame(gameLoop);
    }
  }

  function resetGame() {
    if (state.animationId !== null) {
      window.cancelAnimationFrame(state.animationId);
      state.animationId = null;
    }
    state.mode = "ready";
    state.level = 1;
    state.score = 0;
    state.timeLeft = LEVEL_TIME;
    state.nodesCollected = 0;
    state.flashTimer = 0;
    state.lastTime = 0;
    resetPlayer();
    buildObstacles(1);
    spawnNode();
    updateHUD();
    render();
  }

  window.addEventListener("keydown", (e) => {
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.key)) {
      e.preventDefault();
    }
    keys.add(e.key);
    if (e.key === "p" || e.key === "P") togglePause();
    if (e.key === "r" || e.key === "R") resetGame();
  });

  window.addEventListener("keyup", (e) => {
    keys.delete(e.key);
  });

  startBtn.addEventListener("click", startGame);
  pauseBtn.addEventListener("click", togglePause);
  resetBtn.addEventListener("click", resetGame);

  // Initialize
  buildObstacles(1);
  spawnNode();
  updateHUD();
  render();
})();
