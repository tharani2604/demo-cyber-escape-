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
    lastTime: 0,
    animationId: null,
  };

  function updateHUD() {
    statusEl.textContent = state.running ? "Running" : "Ready";
    scoreEl.textContent = `Score: ${state.score}`;
  }

  function clearCanvas() {
    ctx.fillStyle = "#1e293b";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }

  function render() {
    clearCanvas();

    ctx.fillStyle = "#94a3b8";
    ctx.font = "20px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const message = state.running
      ? "Game loop active — ready for Phase 02"
      : "Press Start to begin";
    ctx.fillText(message, canvas.width / 2, canvas.height / 2);
  }

  function update(_dt) {
    // Phase 02: add game entities, input handling, and physics here.
  }

  function gameLoop(timestamp) {
    if (!state.running) return;

    const dt = state.lastTime ? (timestamp - state.lastTime) / 1000 : 0;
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
