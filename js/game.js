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
  const replayL1Btn = document.getElementById("replayL1Btn");
  const continueL2Btn = document.getElementById("continueL2Btn");
  const skipBtn = document.getElementById("skipBtn");
  const muteBtn = document.getElementById("muteBtn");
  const resetBtn = document.getElementById("resetBtn");

  // Optional Web Audio synthesizer (no external files required)
  let audioCtx = null;
  let muted = false;

  function playTone(freq, duration, type = "sine", delay = 0) {
    if (muted) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    try {
      if (!audioCtx) audioCtx = new AudioCtx();
      if (audioCtx.state === "suspended") audioCtx.resume();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, audioCtx.currentTime + delay);
      gain.gain.setValueAtTime(0.08, audioCtx.currentTime + delay);
      gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + delay + duration);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(audioCtx.currentTime + delay);
      osc.stop(audioCtx.currentTime + delay + duration);
    } catch (_err) {
      // Ignore audio errors if blocked by browser policy
    }
  }

  function playSfx(name) {
    if (name === "activate") {
      playTone(520, 0.12, "triangle", 0);
      playTone(780, 0.16, "triangle", 0.08);
    } else if (name === "warning") {
      playTone(220, 0.16, "sawtooth", 0);
      playTone(165, 0.2, "sawtooth", 0.1);
    } else if (name === "win") {
      playTone(523, 0.16, "sine", 0);
      playTone(659, 0.16, "sine", 0.12);
      playTone(784, 0.28, "sine", 0.24);
    } else if (name === "lose") {
      playTone(260, 0.22, "sawtooth", 0);
      playTone(170, 0.35, "sawtooth", 0.18);
    }
  }

  function toggleMute() {
    muted = !muted;
    if (muteBtn) {
      muteBtn.textContent = muted ? "Sound: Off" : "Sound: On";
      muteBtn.setAttribute("aria-pressed", String(muted));
    }
  }

  const TUTORIAL_DONE_KEY = "cyberGridTutorialDone";

  if (!canvas || !ctx) {
    console.error("Failed to initialize game canvas.");
    return;
  }

  const LEVEL_TIME = 60;
  const NODES_PER_LEVEL = 5;

  const state = {
    mode: "ready", // "ready" | "running" | "paused" | "gameover" | "levelcomplete"
    level: 1,
    score: 0,
    timeLeft: LEVEL_TIME,
    nodesCollected: 0,
    time: 0,
    lastTime: 0,
    animationId: null,
    flashTimer: 0,
    successMsg: "",
    successTimer: 0,
    tutorialStep: 1, // 1: move, 2: activate terminal, 3: reach exit
    tutorialDone: localStorage.getItem(TUTORIAL_DONE_KEY) === "true",
    burstParticles: [],
  };

  const keys = new Set();

  const player = {
    x: 80,
    y: canvas.height / 2,
    vx: 0,
    vy: 0,
    size: 26,
    accel: 1650,
    maxSpeed: 280,
    drag: 9,
    angle: 0,
    trail: [],
  };

  const node = {
    x: 680,
    y: 230,
    radius: 13,
  };

  let obstacles = [];
  let hazards = [];

  // Solid walls the player cannot pass through (rebuilt per level)
  let walls = [];

  // Interactive terminals (press E or click when nearby)
  let terminals = [];
  const INTERACT_RANGE = 68;

  // Starting point pad (left side of the escape room)
  const startZone = { x: 26, y: 185, w: 72, h: 90 };

  // Locked exit gate (right side — unlocks once the Objective Terminal is hacked)
  const exitGate = { x: 750, y: 185, w: 26, h: 90, unlocked: false };

  // Accessible glowing route pathways connecting Start -> Objective -> Exit
  const pathways = [
    [
      { x: 62, y: 230 },
      { x: 250, y: 230 },
      { x: 250, y: 88 },
      { x: 470, y: 88 },
      { x: 470, y: 230 },
      { x: 750, y: 230 },
    ],
    [
      { x: 250, y: 230 },
      { x: 250, y: 375 },
      { x: 560, y: 375 },
      { x: 560, y: 230 },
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

  function buildWalls(level = state.level) {
    if (level === 3) {
      // Unique final vault design: central core + staggered security bulkheads
      walls = [
        { x: 165, y: 70, w: 20, h: 115 },
        { x: 165, y: 275, w: 20, h: 115 },
        { x: 355, y: 175, w: 90, h: 110 }, // Central vault core
        { x: 545, y: 0, w: 20, h: 150 },
        { x: 545, y: 310, w: 20, h: 150 },
      ];
      return;
    }
    walls = [
      { x: 165, y: 150, w: 20, h: 160 },
      { x: 345, y: 0, w: 20, h: 120 },
      { x: 345, y: 340, w: 20, h: 120 },
      { x: 515, y: 165, w: 20, h: 130 },
    ];
  }

  function buildObstacles(level) {
    buildWalls(level);
    if (level === 1) {
      // Static obstacles for beginner-friendly Level 1 tutorial
      obstacles = [
        { x: 260, y: 290, w: 24, h: 90, vy: 0 },
        { x: 590, y: 80, w: 24, h: 90, vy: 0 },
      ];
      hazards = [];
      return;
    }
    if (level === 3) {
      // Final level: moderately harder barriers + 3 moving hazards
      obstacles = [
        { x: 265, y: 60, w: 20, h: 110, vy: 132 },
        { x: 485, y: 250, w: 20, h: 115, vy: -145 },
        { x: 640, y: 110, w: 20, h: 110, vy: 150 },
      ];
      hazards = [
        { x: 280, y: 115, r: 12, axis: "x", min: 200, max: 520, v: 96 },
        { x: 310, y: 345, r: 12, axis: "x", min: 200, max: 520, v: -92 },
        { x: 615, y: 220, r: 12, axis: "y", min: 65, max: 395, v: 88 },
      ];
      return;
    }
    const speedBoost = 1 + (level - 2) * 0.18;
    obstacles = [
      { x: 260, y: 80, w: 22, h: 120, vy: 110 * speedBoost },
      { x: 430, y: 240, w: 22, h: 130, vy: -125 * speedBoost },
      { x: 590, y: 120, w: 22, h: 110, vy: 135 * speedBoost },
    ];
    hazards = [
      {
        x: 310,
        y: 230,
        r: 12,
        axis: "x",
        min: 205,
        max: 495,
        v: 78 * speedBoost,
      },
      {
        x: 645,
        y: 160,
        r: 12,
        axis: "y",
        min: 60,
        max: 390,
        v: 72 * speedBoost,
      },
    ];
  }

  function buildTerminals(level = state.level) {
    if (level === 1) {
      // Single easy terminal for the Level 1 tutorial
      terminals = [
        { id: "OBJ", x: 440, y: 213, w: 34, h: 34, hacked: false, isObjective: true },
      ];
    } else if (level === 2) {
      // Level 2: two separate target terminals (0/2 -> 1/2 -> 2/2)
      terminals = [
        { id: "T-01", x: 234, y: 358, w: 34, h: 34, hacked: false, isObjective: true },
        { id: "T-02", x: 585, y: 72, w: 34, h: 34, hacked: false, isObjective: true },
      ];
    } else {
      // Level 3 final vault: two core terminals
      terminals = [
        { id: "C-1", x: 383, y: 65, w: 34, h: 34, hacked: false, isObjective: true },
        { id: "C-2", x: 383, y: 365, w: 34, h: 34, hacked: false, isObjective: true },
      ];
    }
    exitGate.unlocked = false;
  }

  function isPlayerNearTerminal(term) {
    const tx = term.x + term.w / 2;
    const ty = term.y + term.h / 2;
    return Math.hypot(player.x - tx, player.y - ty) <= INTERACT_RANGE;
  }

  function getTerminalStats() {
    const total = terminals.length;
    const hacked = terminals.filter((t) => t.hacked).length;
    return { hacked, total };
  }

  function interactWithTerminal(target) {
    if (state.mode !== "running" || !target || target.hacked) return;
    target.hacked = true;
    const bonus = target.isObjective ? 250 * state.level : 150 * state.level;
    state.score += bonus;

    const { hacked, total } = getTerminalStats();
    playSfx("activate");
    if (hacked >= total) {
      exitGate.unlocked = true;
      if (state.level === 1) state.tutorialStep = 3;
      state.successMsg = `ALL TERMINALS ACTIVE! EXIT UNLOCKED (+${bonus})`;
    } else {
      state.successMsg = `${target.id} ACTIVATED (${hacked}/${total}) (+${bonus})`;
    }
    state.successTimer = 2.8;
    updateHUD();
  }

  function resolveWallCollision(rect) {
    const half = player.size / 2;
    const left = player.x - half;
    const right = player.x + half;
    const top = player.y - half;
    const bottom = player.y + half;

    if (
      right <= rect.x ||
      left >= rect.x + rect.w ||
      bottom <= rect.y ||
      top >= rect.y + rect.h
    ) {
      return false;
    }

    const overlapLeft = right - rect.x;
    const overlapRight = rect.x + rect.w - left;
    const overlapTop = bottom - rect.y;
    const overlapBottom = rect.y + rect.h - top;

    const minOverlap = Math.min(overlapLeft, overlapRight, overlapTop, overlapBottom);
    if (minOverlap === overlapLeft) {
      player.x = rect.x - half;
      player.vx = Math.min(0, player.vx);
    } else if (minOverlap === overlapRight) {
      player.x = rect.x + rect.w + half;
      player.vx = Math.max(0, player.vx);
    } else if (minOverlap === overlapTop) {
      player.y = rect.y - half;
      player.vy = Math.min(0, player.vy);
    } else {
      player.y = rect.y + rect.h + half;
      player.vy = Math.max(0, player.vy);
    }
    return true;
  }

  function spawnNode() {
    node.x = 120 + Math.random() * (canvas.width - 200);
    node.y = 60 + Math.random() * (canvas.height - 120);
  }

  function resetPlayer() {
    player.x = 70;
    player.y = canvas.height / 2;
    player.vx = 0;
    player.vy = 0;
    player.angle = 0;
    player.trail = [];
  }

  function updateHUD() {
    const labels = {
      ready: "Ready",
      running: "Active",
      paused: "Paused",
      gameover: "Time Up",
      levelcomplete: "Cleared",
    };
    statusEl.textContent = labels[state.mode];
    levelEl.textContent = state.level;
    const secsLeft = Math.max(0, Math.ceil(state.timeLeft));
    timerEl.textContent = `${secsLeft}s`;
    timerEl.classList.toggle("timer-low", state.mode === "running" && secsLeft <= 10);
    scoreEl.textContent = state.score;

    const { hacked, total } = getTerminalStats();
    const pct = total > 0 ? Math.min(100, Math.round((hacked / total) * 100)) : 0;
    progressTextEl.textContent = `${pct}%`;
    progressFillEl.style.width = `${pct}%`;
    progressTrackEl.setAttribute("aria-valuenow", String(pct));

    nodesCountEl.textContent = `${hacked} / ${total}`;
    objectiveTextEl.innerHTML = exitGate.unlocked
      ? `<strong>All Terminals Active!</strong> Exit gate is <span style="color:#34d399;font-weight:700">OPEN</span> — escape through <strong>EXIT</strong>.`
      : `Activate all <strong>${total} Terminals</strong> (<kbd>E</kbd> or click) to unlock the Exit Gate.`;

    startBtn.disabled = state.mode === "running";
    startBtn.style.display = state.mode === "levelcomplete" && state.level === 1 ? "none" : "inline-block";
    startBtn.textContent = state.mode === "levelcomplete" ? "Next Level" : "Start";
    pauseBtn.disabled = state.mode !== "running" && state.mode !== "paused";
    pauseBtn.textContent = state.mode === "paused" ? "Resume" : "Pause";
    if (replayL1Btn) {
      replayL1Btn.style.display = state.mode === "levelcomplete" && state.level === 1 ? "inline-block" : "none";
    }
    if (continueL2Btn) {
      continueL2Btn.style.display = state.mode === "levelcomplete" && state.level === 1 ? "inline-block" : "none";
    }
    if (skipBtn) skipBtn.style.display = state.level === 1 && state.mode !== "levelcomplete" ? "inline-block" : "none";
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

  function drawStartAndExit() {
    ctx.save();

    // Starting point pad
    ctx.fillStyle = "rgba(0, 240, 255, 0.08)";
    ctx.strokeStyle = "rgba(0, 240, 255, 0.45)";
    ctx.lineWidth = 1.5;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.roundRect(startZone.x, startZone.y, startZone.w, startZone.h, 8);
    ctx.fill();
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = "rgba(0, 240, 255, 0.75)";
    ctx.font = "700 10px 'Segoe UI', system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("START", startZone.x + startZone.w / 2, startZone.y - 10);

    // Exit gate
    const gx = exitGate.x;
    const gy = exitGate.y;
    const gw = exitGate.w;
    const gh = exitGate.h;
    const gatePulse = 0.5 + 0.5 * Math.sin(state.time * (exitGate.unlocked ? 6 : 3));
    ctx.fillStyle = exitGate.unlocked
      ? `rgba(16, 185, 129, ${0.18 + gatePulse * 0.2})`
      : `rgba(255, 68, 102, ${0.16 + gatePulse * 0.14})`;
    ctx.strokeStyle = exitGate.unlocked ? "#34d399" : "#ff4466";
    ctx.shadowColor = exitGate.unlocked ? "#10b981" : "#ff4466";
    ctx.shadowBlur = exitGate.unlocked ? 18 + gatePulse * 10 : 10 + gatePulse * 6;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(gx, gy, gw, gh, 6);
    ctx.fill();
    ctx.stroke();

    // Animated vertical energy scan bar inside exit gate
    const scanY = gy + 8 + ((state.time * (exitGate.unlocked ? 65 : 28)) % (gh - 16));
    ctx.shadowBlur = 0;
    ctx.fillStyle = exitGate.unlocked
      ? "rgba(167, 243, 208, 0.75)"
      : "rgba(255, 179, 193, 0.5)";
    ctx.fillRect(gx + 4, scanY, gw - 8, 3);

    ctx.fillStyle = exitGate.unlocked ? "#6ee7b7" : "#ffd1dc";
    ctx.font = "700 10px 'Segoe UI', system-ui, sans-serif";
    ctx.fillText(exitGate.unlocked ? "OPEN" : "LOCK", gx + gw / 2, gy + gh / 2);
    ctx.fillText("EXIT", gx + gw / 2, gy - 10);

    ctx.restore();
  }

  function drawWalls() {
    ctx.save();
    walls.forEach((wall) => {
      ctx.fillStyle = "rgba(15, 36, 70, 0.95)";
      ctx.shadowColor = "rgba(0, 180, 255, 0.35)";
      ctx.shadowBlur = 8;
      ctx.fillRect(wall.x, wall.y, wall.w, wall.h);
      ctx.strokeStyle = "#38bdf8";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(wall.x, wall.y, wall.w, wall.h);
    });
    ctx.restore();
  }

  function drawTerminals() {
    ctx.save();
    terminals.forEach((term) => {
      const tx = term.x + term.w / 2;
      const ty = term.y + term.h / 2;
      const near = state.mode === "running" && isPlayerNearTerminal(term);

      ctx.fillStyle = term.hacked ? "rgba(16, 185, 129, 0.25)" : "rgba(0, 240, 255, 0.16)";
      ctx.strokeStyle = term.hacked ? "#34d399" : near ? "#e0fbff" : "#00f0ff";
      ctx.shadowColor = term.hacked ? "#10b981" : "#00f0ff";
      ctx.shadowBlur = near ? 18 : 10;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(term.x, term.y, term.w, term.h, 5);
      ctx.fill();
      ctx.stroke();

      if (term.hacked) {
        ctx.save();
        ctx.strokeStyle = "rgba(52, 211, 153, 0.5)";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(tx, ty, 22 + Math.sin(state.time * 5) * 3, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      ctx.shadowBlur = 0;
      ctx.fillStyle = term.hacked ? "#6ee7b7" : "#e6f7ff";
      ctx.font = "700 10px 'Segoe UI', system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(term.hacked ? (term.isObjective ? "ACTV" : "OK") : term.id, tx, ty);

      if (near && !term.hacked) {
        ctx.fillStyle = "rgba(4, 10, 24, 0.85)";
        ctx.strokeStyle = "#00f0ff";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect(tx - 44, term.y - 24, 88, 18, 4);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = "#e0fbff";
        ctx.font = "600 10px 'Segoe UI', system-ui, sans-serif";
        ctx.fillText("[E] / Click", tx, term.y - 15);
      }
    });
    ctx.restore();
  }

  function drawHazards() {
    if (hazards.length === 0) return;
    ctx.save();
    hazards.forEach((h) => {
      // Predictable dashed patrol track
      ctx.strokeStyle = "rgba(251, 191, 36, 0.25)";
      ctx.lineWidth = 1.5;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      if (h.axis === "x") {
        ctx.moveTo(h.min, h.y);
        ctx.lineTo(h.max, h.y);
      } else {
        ctx.moveTo(h.x, h.min);
        ctx.lineTo(h.x, h.max);
      }
      ctx.stroke();
      ctx.setLineDash([]);

      // Proximity warning ring when approaching player
      const dist = Math.hypot(player.x - h.x, player.y - h.y);
      if (dist < 95 && state.mode === "running") {
        const pulse = 18 + Math.sin(state.time * 18) * 5;
        ctx.strokeStyle = "rgba(251, 191, 36, 0.7)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(h.x, h.y, pulse, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Digital hazard core with rotating energy halo
      ctx.save();
      ctx.translate(h.x, h.y);
      ctx.rotate(state.time * 3.5);
      ctx.strokeStyle = "rgba(251, 191, 36, 0.65)";
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.arc(0, 0, h.r + 5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      ctx.fillStyle = "#f59e0b";
      ctx.shadowColor = "#fbbf24";
      ctx.shadowBlur = 14;
      ctx.beginPath();
      ctx.arc(h.x, h.y, h.r, 0, Math.PI * 2);
      ctx.fill();

      ctx.shadowBlur = 0;
      ctx.strokeStyle = "#fef3c7";
      ctx.lineWidth = 1.5;
      ctx.stroke();
    });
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

    // Glowing movement trail
    player.trail.forEach((pt, idx) => {
      const ratio = (idx + 1) / player.trail.length;
      const r = (player.size * 0.42) * ratio;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
      ctx.fillStyle = state.flashTimer > 0
        ? `rgba(255, 68, 102, ${ratio * 0.35})`
        : `rgba(0, 240, 255, ${ratio * 0.32})`;
      ctx.fill();
    });

    const speedRatio = Math.min(1, Math.hypot(player.vx, player.vy) / player.maxSpeed);
    const pulse = 1 + Math.sin(state.time * 7) * 0.05;
    const half = player.size / 2;

    ctx.translate(player.x, player.y);
    ctx.rotate(player.angle);
    ctx.scale(pulse + speedRatio * 0.1, pulse - speedRatio * 0.05);

    // Outer neon aura
    ctx.shadowColor = state.flashTimer > 0 ? "#ff4466" : "#00f0ff";
    ctx.shadowBlur = 16 + speedRatio * 14;
    ctx.fillStyle = state.flashTimer > 0 ? "#ff8899" : "#1e90ff";
    ctx.beginPath();
    ctx.roundRect(-half, -half, player.size, player.size, 6);
    ctx.fill();

    // Border
    ctx.strokeStyle = "#e6f7ff";
    ctx.lineWidth = 2;
    ctx.stroke();

    // Inner glowing energy core
    ctx.shadowBlur = 8;
    ctx.fillStyle = "#e0fbff";
    ctx.beginPath();
    ctx.arc(0, 0, 4.5 + speedRatio * 1.5, 0, Math.PI * 2);
    ctx.fill();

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

  function drawSuccessToast() {
    if (state.successTimer <= 0 || !state.successMsg) return;
    const alpha = Math.min(1, state.successTimer / 0.6);
    ctx.save();
    ctx.globalAlpha = alpha;
    const w = 360;
    const h = 38;
    const x = (canvas.width - w) / 2;
    const y = 18;
    ctx.fillStyle = "rgba(6, 40, 32, 0.9)";
    ctx.strokeStyle = "#34d399";
    ctx.shadowColor = "#10b981";
    ctx.shadowBlur = 14;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 8);
    ctx.fill();
    ctx.stroke();

    ctx.shadowBlur = 0;
    ctx.fillStyle = "#a7f3d0";
    ctx.font = "700 13px 'Segoe UI', system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(state.successMsg, canvas.width / 2, y + h / 2);
    ctx.restore();
  }

  function update(dt) {
    state.time += dt;
    if (state.flashTimer > 0) state.flashTimer = Math.max(0, state.flashTimer - dt);
    if (state.successTimer > 0) state.successTimer = Math.max(0, state.successTimer - dt);
    updateBurst(dt);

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
      playSfx("lose");
      updateHUD();
      return;
    }

    // Smooth player movement with acceleration, drag & boundary clamping
    let ax = 0;
    let ay = 0;
    if (keys.has("ArrowUp") || keys.has("w") || keys.has("W")) ay -= 1;
    if (keys.has("ArrowDown") || keys.has("s") || keys.has("S")) ay += 1;
    if (keys.has("ArrowLeft") || keys.has("a") || keys.has("A")) ax -= 1;
    if (keys.has("ArrowRight") || keys.has("d") || keys.has("D")) ax += 1;

    if (ax !== 0 && ay !== 0) {
      const inv = 1 / Math.SQRT2;
      ax *= inv;
      ay *= inv;
    }

    player.vx += ax * player.accel * dt;
    player.vy += ay * player.accel * dt;

    // Apply damping when no input on an axis
    const damping = Math.exp(-player.drag * dt);
    if (ax === 0) player.vx *= damping;
    if (ay === 0) player.vy *= damping;

    // Clamp max speed
    const speed = Math.hypot(player.vx, player.vy);
    if (speed > player.maxSpeed) {
      const scale = player.maxSpeed / speed;
      player.vx *= scale;
      player.vy *= scale;
    }

    player.x += player.vx * dt;
    player.y += player.vy * dt;

    // Prevent crossing canvas boundaries
    const half = player.size / 2;
    if (player.x < half) {
      player.x = half;
      player.vx = 0;
    } else if (player.x > canvas.width - half) {
      player.x = canvas.width - half;
      player.vx = 0;
    }
    if (player.y < half) {
      player.y = half;
      player.vy = 0;
    } else if (player.y > canvas.height - half) {
      player.y = canvas.height - half;
      player.vy = 0;
    }

    // Prevent crossing solid walls
    walls.forEach(resolveWallCollision);

    // Exit gate: blocks while locked, triggers Level Complete screen once unlocked
    if (!exitGate.unlocked) {
      resolveWallCollision(exitGate);
    } else if (
      player.x + half > exitGate.x &&
      player.x - half < exitGate.x + exitGate.w &&
      player.y + half > exitGate.y &&
      player.y - half < exitGate.y + exitGate.h
    ) {
      state.score += 300 * state.level;
      if (state.level === 1) {
        state.tutorialDone = true;
        localStorage.setItem(TUTORIAL_DONE_KEY, "true");
      }
      state.mode = "levelcomplete";
      playSfx("win");
      spawnCelebrationBurst();
      updateHUD();
      return;
    }

    // Subtle rotation toward movement direction & glowing trail
    if (speed > 20) {
      const targetAngle = Math.atan2(player.vy, player.vx);
      player.angle = targetAngle;
      player.trail.push({ x: player.x, y: player.y });
      if (player.trail.length > 10) player.trail.shift();
      if (state.level === 1 && state.tutorialStep === 1) {
        state.tutorialStep = 2;
      }
    } else if (player.trail.length > 0) {
      player.trail.shift();
    }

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
        state.timeLeft = Math.max(0, state.timeLeft - 3);
        state.successMsg = "BARRIER HIT! -3s — Reset to START";
        state.successTimer = 1.8;
        playSfx("warning");
        resetPlayer();
      }
    });

    // Slow-moving digital hazards with predictable paths
    hazards.forEach((h) => {
      if (h.axis === "x") {
        h.x += h.v * dt;
        if (h.x <= h.min) {
          h.x = h.min;
          h.v = Math.abs(h.v);
        } else if (h.x >= h.max) {
          h.x = h.max;
          h.v = -Math.abs(h.v);
        }
      } else {
        h.y += h.v * dt;
        if (h.y <= h.min) {
          h.y = h.min;
          h.v = Math.abs(h.v);
        } else if (h.y >= h.max) {
          h.y = h.max;
          h.v = -Math.abs(h.v);
        }
      }

      const hit = Math.hypot(player.x - h.x, player.y - h.y) < half + h.r;
      if (hit) {
        state.flashTimer = 0.45;
        state.timeLeft = Math.max(0, state.timeLeft - 3);
        state.successMsg = "HAZARD HIT! -3s — Reset to START";
        state.successTimer = 1.8;
        playSfx("warning");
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

  function drawFailureScreen() {
    ctx.save();
    ctx.fillStyle = "rgba(18, 4, 12, 0.82)";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const w = 420;
    const h = 156;
    const x = (canvas.width - w) / 2;
    const y = (canvas.height - h) / 2;

    ctx.fillStyle = "rgba(28, 6, 18, 0.94)";
    ctx.strokeStyle = "#ff4466";
    ctx.shadowColor = "#ff4466";
    ctx.shadowBlur = 22;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 12);
    ctx.fill();
    ctx.stroke();

    ctx.shadowBlur = 0;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    ctx.fillStyle = "#ff6b81";
    ctx.font = "800 28px 'Segoe UI', system-ui, sans-serif";
    ctx.fillText("SYSTEM LOCKDOWN", canvas.width / 2, y + 42);

    ctx.fillStyle = "#ffd1dc";
    ctx.font = "500 15px 'Segoe UI', system-ui, sans-serif";
    ctx.fillText(
      `Time expired — Level ${state.level}  |  Final Score: ${state.score}`,
      canvas.width / 2,
      y + 82
    );

    ctx.fillStyle = "#93c5e8";
    ctx.font = "400 13px 'Segoe UI', system-ui, sans-serif";
    ctx.fillText("Press Start or Reset to try again", canvas.width / 2, y + 118);
    ctx.restore();
  }

  function spawnCelebrationBurst() {
    state.burstParticles = Array.from({ length: 36 }, (_, i) => {
      const angle = (Math.PI * 2 * i) / 36;
      const speed = 70 + Math.random() * 140;
      return {
        x: canvas.width / 2,
        y: canvas.height / 2,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        r: 2.5 + Math.random() * 3,
        color: i % 2 === 0 ? "#34d399" : "#00f0ff",
        life: 1,
      };
    });
  }

  function updateBurst(dt) {
    state.burstParticles = state.burstParticles.filter((p) => {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.96;
      p.vy *= 0.96;
      p.life -= dt * 0.7;
      return p.life > 0;
    });
  }

  function drawBurst() {
    if (state.burstParticles.length === 0) return;
    ctx.save();
    state.burstParticles.forEach((p) => {
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.fillStyle = p.color;
      ctx.shadowColor = p.color;
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.restore();
  }

  function drawLevelCompleteScreen() {
    ctx.save();
    ctx.fillStyle = "rgba(4, 20, 16, 0.82)";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    drawBurst();

    const w = 460;
    const h = 172;
    const x = (canvas.width - w) / 2;
    const y = (canvas.height - h) / 2;

    ctx.fillStyle = "rgba(6, 36, 28, 0.94)";
    ctx.strokeStyle = "#34d399";
    ctx.shadowColor = "#10b981";
    ctx.shadowBlur = 24;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 12);
    ctx.fill();
    ctx.stroke();

    ctx.shadowBlur = 0;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    ctx.fillStyle = "#6ee7b7";
    ctx.font = "800 28px 'Segoe UI', system-ui, sans-serif";
    ctx.fillText(
      state.level >= 3 ? "ESCAPE COMPLETE!" : `LEVEL ${state.level} COMPLETE`,
      canvas.width / 2,
      y + 42
    );

    ctx.fillStyle = "#a7f3d0";
    ctx.font = "600 14px 'Segoe UI', system-ui, sans-serif";
    ctx.fillText(
      state.level === 1
        ? "Tutorial complete — all objectives cleared!"
        : state.level >= 3
          ? "Final vault breached — you escaped Cyber Grid!"
          : "All terminals hacked & exit reached!",
      canvas.width / 2,
      y + 74
    );

    ctx.fillStyle = "#d1fae5";
    ctx.font = "500 14px 'Segoe UI', system-ui, sans-serif";
    ctx.fillText(
      `Time Left: ${Math.max(0, Math.ceil(state.timeLeft))}s  |  Score: ${state.score}`,
      canvas.width / 2,
      y + 104
    );

    ctx.fillStyle = "#93c5e8";
    ctx.font = "400 13px 'Segoe UI', system-ui, sans-serif";
    ctx.fillText(
      state.level === 1
        ? "Choose Replay Level 1 or Continue to Level 2 below"
        : "Click Next Level to continue or Reset to restart",
      canvas.width / 2,
      y + 138
    );
    ctx.restore();
  }

  function drawTutorialHint() {
    if (state.level !== 1 || state.mode !== "running") return;
    const messages = {
      1: "STEP 1/3: Use WASD or Arrow Keys to move",
      2: "STEP 2/3: Reach the glowing OBJ terminal & press E (or Click)",
      3: "STEP 3/3: Exit gate is OPEN — walk into EXIT to finish!",
    };
    const text = messages[state.tutorialStep] || "";
    if (!text) return;

    ctx.save();
    const w = 520;
    const h = 34;
    const x = (canvas.width - w) / 2;
    const y = canvas.height - 46;
    ctx.fillStyle = "rgba(4, 14, 30, 0.88)";
    ctx.strokeStyle = "rgba(0, 240, 255, 0.6)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 8);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#e0fbff";
    ctx.font = "600 13px 'Segoe UI', system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, canvas.width / 2, y + h / 2);
    ctx.restore();
  }

  function render() {
    drawBackground();
    drawStartAndExit();
    drawWalls();
    drawTerminals();
    drawNode();
    drawObstacles();
    drawHazards();
    drawPlayer();
    drawSuccessToast();
    drawTutorialHint();

    if (state.mode === "ready") {
      drawBanner(
        state.level === 1 ? "LEVEL 1 — TUTORIAL" : `LEVEL ${state.level} READY`,
        state.level === 1
          ? "Press Start to learn movement, terminals & exit"
          : `Press Start and activate all ${terminals.length} terminals`
      );
    } else if (state.mode === "paused") {
      drawBanner("PAUSED", "Press Resume or P to continue");
    } else if (state.mode === "gameover") {
      drawFailureScreen();
    } else if (state.mode === "levelcomplete") {
      drawLevelCompleteScreen();
    }
  }

  function gameLoop(timestamp) {
    const dt = state.lastTime ? Math.min((timestamp - state.lastTime) / 1000, 0.05) : 0;
    state.lastTime = timestamp;

    update(dt);
    render();

    if (state.mode === "running" || state.burstParticles.length > 0) {
      state.animationId = window.requestAnimationFrame(gameLoop);
    } else {
      state.animationId = null;
    }
  }

  function startGame() {
    if (state.mode === "running") return;
    if (state.mode === "gameover") {
      resetGame();
    } else if (state.mode === "levelcomplete") {
      state.level += 1;
      state.nodesCollected = 0;
      state.timeLeft = LEVEL_TIME;
      state.flashTimer = 0;
      state.successTimer = 0;
      resetPlayer();
      buildObstacles(state.level);
      buildTerminals();
      spawnNode();
    }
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

  function replayLevel1() {
    if (state.animationId !== null) {
      window.cancelAnimationFrame(state.animationId);
      state.animationId = null;
    }
    state.level = 1;
    state.tutorialStep = 1;
    state.nodesCollected = 0;
    state.timeLeft = LEVEL_TIME;
    state.flashTimer = 0;
    state.successTimer = 0;
    state.burstParticles = [];
    state.mode = "running";
    state.lastTime = 0;
    resetPlayer();
    buildObstacles(1);
    buildTerminals(1);
    spawnNode();
    updateHUD();
    state.animationId = window.requestAnimationFrame(gameLoop);
  }

  function continueToLevel2() {
    state.tutorialDone = true;
    localStorage.setItem(TUTORIAL_DONE_KEY, "true");
    if (state.animationId !== null) {
      window.cancelAnimationFrame(state.animationId);
      state.animationId = null;
    }
    state.level = 2;
    state.nodesCollected = 0;
    state.timeLeft = LEVEL_TIME;
    state.flashTimer = 0;
    state.successTimer = 0;
    state.burstParticles = [];
    state.mode = "running";
    state.lastTime = 0;
    resetPlayer();
    buildObstacles(2);
    buildTerminals(2);
    spawnNode();
    updateHUD();
    state.animationId = window.requestAnimationFrame(gameLoop);
  }

  function skipTutorial() {
    if (state.level !== 1) return;
    continueToLevel2();
  }

  function resetGame() {
    if (state.animationId !== null) {
      window.cancelAnimationFrame(state.animationId);
      state.animationId = null;
    }
    const startLevel = state.tutorialDone ? 2 : 1;
    state.mode = "ready";
    state.level = startLevel;
    state.tutorialStep = 1;
    state.score = 0;
    state.timeLeft = LEVEL_TIME;
    state.nodesCollected = 0;
    state.flashTimer = 0;
    state.successTimer = 0;
    state.burstParticles = [];
    state.lastTime = 0;
    resetPlayer();
    buildObstacles(startLevel);
    buildTerminals(startLevel);
    spawnNode();
    updateHUD();
    render();
  }

  window.addEventListener("keydown", (e) => {
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.key)) {
      e.preventDefault();
    }
    keys.add(e.key);
    if (e.key === "e" || e.key === "E") {
      const target = terminals.find((t) => !t.hacked && isPlayerNearTerminal(t));
      if (target) interactWithTerminal(target);
    }
    if (e.key === "p" || e.key === "P") togglePause();
    if (e.key === "m" || e.key === "M") toggleMute();
    if (e.key === "r" || e.key === "R") resetGame();
  });

  canvas.addEventListener("click", (e) => {
    if (state.mode !== "running") return;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    const mx = (e.clientX - rect.left) * scaleX;
    const my = (e.clientY - rect.top) * scaleY;

    const clicked = terminals.find(
      (t) =>
        !t.hacked &&
        isPlayerNearTerminal(t) &&
        mx >= t.x - 10 &&
        mx <= t.x + t.w + 10 &&
        my >= t.y - 10 &&
        my <= t.y + t.h + 10
    );
    if (clicked) interactWithTerminal(clicked);
  });

  window.addEventListener("keyup", (e) => {
    keys.delete(e.key);
  });

  startBtn.addEventListener("click", startGame);
  pauseBtn.addEventListener("click", togglePause);
  if (replayL1Btn) replayL1Btn.addEventListener("click", replayLevel1);
  if (continueL2Btn) continueL2Btn.addEventListener("click", continueToLevel2);
  if (skipBtn) skipBtn.addEventListener("click", skipTutorial);
  if (muteBtn) muteBtn.addEventListener("click", toggleMute);
  resetBtn.addEventListener("click", resetGame);

  // Initialize (skip tutorial automatically if already completed)
  if (state.tutorialDone) {
    state.level = 2;
  }
  buildObstacles(state.level);
  buildTerminals(state.level);
  spawnNode();
  updateHUD();
  render();
})();
