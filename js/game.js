(() => {
  "use strict";

  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");
  const statusEl = document.getElementById("status");
  const scoreEl = document.getElementById("score");
  const startBtn = document.getElementById("startBtn");
  const resetBtn = document.getElementById("resetBtn");

  if (!canvas || !ctx) {
    console.error("Failed to initialize game canvas.");
    return;
  }

  const state = {
    running: false,
    score: 0,
    time: 0,
    lastTime: 0,
    animationId: null,
  };

  // Predefined glowing circuit pathways
  const pathways = [
    [
      { x: 0, y: 110 },
      { x: 180, y: 110 },
      { x: 240, y: 170 },
      { x: 520, y: 170 },
      { x: 590, y: 90 },
      { x: 800, y: 90 },
    ],
    [
      { x: 0, y: 390 },
      { x: 140, y: 390 },
      { x: 210, y: 320 },
      { x: 460, y: 320 },
      { x: 540, y: 410 },
      { x: 800, y: 410 },
    ],
    [
      { x: 120, y: 0 },
      { x: 120, y: 180 },
      { x: 200, y: 260 },
      { x: 200, y: 500 },
    ],
    [
      { x: 680, y: 500 },
      { x: 680, y: 310 },
      { x: 610, y: 240 },
      { x: 610, y: 0 },
    ],
  ];

  // Animated cyber particles
  const particles = Array.from({ length: 42 }, (_, i) => ({
    x: (i * 97) % canvas.width,
    y: (i * 61) % canvas.height,
    vx: (Math.random() - 0.5) * 28,
    vy: -12 - Math.random() * 24,
    radius: 1.2 + Math.random() * 2.2,
    alpha: 0.35 + Math.random() * 0.55,
    hue: i % 2 === 0 ? "#00f0ff" : "#1e90ff",
  }));

  function updateHUD() {
    statusEl.textContent = state.running ? "Active" : "Ready";
    scoreEl.textContent = `Score: ${state.score}`;
  }

  function drawBackground() {
    const grad = ctx.createLinearGradient(0, 0, 0, canvas.height);
    grad.addColorStop(0, "#040814");
    grad.addColorStop(0.55, "#061126");
    grad.addColorStop(1, "#030a18");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Subtle radial glow center
    const glow = ctx.createRadialGradient(
      canvas.width / 2,
      canvas.height * 0.45,
      20,
      canvas.width / 2,
      canvas.height * 0.45,
      360
    );
    glow.addColorStop(0, "rgba(0, 240, 255, 0.14)");
    glow.addColorStop(0.5, "rgba(30, 144, 255, 0.06)");
    glow.addColorStop(1, "rgba(4, 8, 20, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }

  function drawDigitalGrid() {
    const gridSize = 40;
    const offsetY = (state.time * 24) % gridSize;

    ctx.save();
    ctx.strokeStyle = "rgba(0, 195, 255, 0.12)";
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

    // Horizon perspective accent lines
    ctx.strokeStyle = "rgba(0, 240, 255, 0.22)";
    ctx.beginPath();
    ctx.moveTo(0, canvas.height - 1);
    ctx.lineTo(canvas.width, canvas.height - 1);
    ctx.stroke();
    ctx.restore();
  }

  function drawPathways() {
    ctx.save();
    pathways.forEach((pts, index) => {
      // Base glowing track
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) {
        ctx.lineTo(pts[i].x, pts[i].y);
      }
      ctx.strokeStyle = index % 2 === 0 ? "rgba(0, 240, 255, 0.28)" : "rgba(30, 144, 255, 0.28)";
      ctx.lineWidth = 2;
      ctx.shadowColor = index % 2 === 0 ? "#00f0ff" : "#1e90ff";
      ctx.shadowBlur = 10;
      ctx.stroke();

      // Animated data pulse along the path
      const totalSegs = pts.length - 1;
      const progress = ((state.time * 0.45 + index * 0.27) % 1) * totalSegs;
      const segIdx = Math.min(Math.floor(progress), totalSegs - 1);
      const t = progress - segIdx;
      const px = pts[segIdx].x + (pts[segIdx + 1].x - pts[segIdx].x) * t;
      const py = pts[segIdx].y + (pts[segIdx + 1].y - pts[segIdx].y) * t;

      ctx.beginPath();
      ctx.arc(px, py, 3.5, 0, Math.PI * 2);
      ctx.fillStyle = "#e0fbff";
      ctx.shadowColor = "#00f0ff";
      ctx.shadowBlur = 16;
      ctx.fill();
    });
    ctx.restore();
  }

  function drawParticles() {
    ctx.save();
    particles.forEach((p) => {
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      ctx.fillStyle = p.hue;
      ctx.globalAlpha = p.alpha;
      ctx.shadowColor = p.hue;
      ctx.shadowBlur = 10;
      ctx.fill();
    });
    ctx.restore();
  }

  function drawOverlayText() {
    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    // Subtle dark pill behind text for high readability
    ctx.fillStyle = "rgba(4, 10, 24, 0.68)";
    ctx.strokeStyle = "rgba(0, 240, 255, 0.35)";
    ctx.lineWidth = 1;
    const boxW = 420;
    const boxH = 84;
    const boxX = (canvas.width - boxW) / 2;
    const boxY = (canvas.height - boxH) / 2;
    ctx.beginPath();
    ctx.roundRect(boxX, boxY, boxW, boxH, 10);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#e6f7ff";
    ctx.font = "600 22px 'Segoe UI', system-ui, sans-serif";
    ctx.shadowColor = "rgba(0, 240, 255, 0.6)";
    ctx.shadowBlur = 12;
    ctx.fillText(
      state.running ? "SYSTEM ONLINE" : "CYBER GRID READY",
      canvas.width / 2,
      canvas.height / 2 - 12
    );

    ctx.shadowBlur = 0;
    ctx.fillStyle = "#93c5e8";
    ctx.font = "400 14px 'Segoe UI', system-ui, sans-serif";
    ctx.fillText(
      state.running ? "Animated grid, pathways & particles active" : "Press Start to activate the cyber loop",
      canvas.width / 2,
      canvas.height / 2 + 18
    );
    ctx.restore();
  }

  function update(dt) {
    state.time += dt;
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
  }

  function render() {
    drawBackground();
    drawDigitalGrid();
    drawPathways();
    drawParticles();
    drawOverlayText();
  }

  function gameLoop(timestamp) {
    if (!state.running) return;

    const dt = state.lastTime ? Math.min((timestamp - state.lastTime) / 1000, 0.05) : 0;
    state.lastTime = timestamp;

    update(dt);
    render();

    state.animationId = window.requestAnimationFrame(gameLoop);
  }

  function startGame() {
    if (state.running) return;
    state.running = true;
    state.lastTime = 0;
    updateHUD();
    state.animationId = window.requestAnimationFrame(gameLoop);
  }

  function resetGame() {
    if (state.animationId !== null) {
      window.cancelAnimationFrame(state.animationId);
      state.animationId = null;
    }
    state.running = false;
    state.score = 0;
    state.time = 0;
    state.lastTime = 0;
    updateHUD();
    render();
  }

  startBtn.addEventListener("click", startGame);
  resetBtn.addEventListener("click", resetGame);

  // Initial render
  updateHUD();
  render();
})();
