const canvas = document.getElementById("game-canvas");
const ctx = canvas.getContext("2d");

const stageBadgeEl = document.getElementById("stage-badge");
const stageNameEl = document.getElementById("stage-name");
const filledCountEl = document.getElementById("filled-count");
const totalCountEl = document.getElementById("total-count");
const movesCountEl = document.getElementById("moves-count");
const parCountEl = document.getElementById("par-count");
const hintTextEl = document.getElementById("hint-text");

const clearModal = document.getElementById("clear-modal");
const clearMessageEl = document.getElementById("clear-message");
const stagesModal = document.getElementById("stages-modal");
const stagesGrid = document.getElementById("stages-grid");

const STORAGE_KEY = "cat_stretch_cleared_v1";

let levels = [];
let currentLevelIndex = 0;
let clearedSet = new Set(JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]"));

// ゲーム状態
let level = null;
let cols = 5;
let rows = 5;
let wallSet = new Set();
let walkableCount = 0;
let path = []; // [{x, y}, ...] 先頭がスタート（しっぽ）、末尾がネコの頭
let isDragging = false;
let isCleared = false;
let hintActiveCount = 0;

// 描画レイアウト情報
let cellSize = 60;
let offsetX = 0;
let offsetY = 0;

const DIRS = {
  up: { dx: 0, dy: -1 },
  down: { dx: 0, dy: 1 },
  left: { dx: -1, dy: 0 },
  right: { dx: 1, dy: 0 },
};

function keyOf(x, y) {
  return `${x},${y}`;
}

async function init() {
  try {
    const res = await fetch("./levels.json");
    const data = await res.json();
    levels = data.levels || [];
    if (levels.length === 0) {
      stageNameEl.textContent = "ステージがありません";
      return;
    }
    loadLevel(0);
    bindEvents();
    window.addEventListener("resize", () => {
      resizeCanvas();
      render();
    });
  } catch (err) {
    console.error(err);
    stageNameEl.textContent = "読み込み失敗 (HTTPサーバーで開いてください)";
  }
}

function loadLevel(index) {
  currentLevelIndex = index;
  level = levels[index];
  cols = level.size.cols;
  rows = level.size.rows;
  wallSet = new Set(level.walls.map((w) => keyOf(w.x, w.y)));
  walkableCount = cols * rows - wallSet.size;
  path = [{ x: level.head.x, y: level.head.y }];
  isDragging = false;
  isCleared = false;
  hintActiveCount = 0;

  stageBadgeEl.textContent = `STAGE ${index + 1} / ${levels.length}`;
  stageNameEl.textContent = level.name;
  totalCountEl.textContent = walkableCount;
  parCountEl.textContent = `${level.parMoves ?? "-"}`;
  hintTextEl.textContent = "ネコをドラッグして全マスを埋めながらお皿を目指そう！";

  clearModal.classList.add("hidden");
  updateStats();
  resizeCanvas();
  render();
}

function updateStats() {
  filledCountEl.textContent = path.length;
  movesCountEl.textContent = Math.max(0, path.length - 1);
}

function resizeCanvas() {
  const rect = canvas.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.max(1, Math.floor(rect.width * dpr));
  canvas.height = Math.max(1, Math.floor(rect.height * dpr));
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const pad = 16;
  const availW = rect.width - pad * 2;
  const availH = rect.height - pad * 2;
  cellSize = Math.floor(Math.min(availW / cols, availH / rows));
  offsetX = Math.floor((rect.width - cellSize * cols) / 2);
  offsetY = Math.floor((rect.height - cellSize * rows) / 2);
}

function getCellFromPointer(e) {
  const rect = canvas.getBoundingClientRect();
  const px = e.clientX - rect.left;
  const py = e.clientY - rect.top;
  const x = Math.floor((px - offsetX) / cellSize);
  const y = Math.floor((py - offsetY) / cellSize);
  if (x < 0 || x >= cols || y < 0 || y >= rows) return null;
  return { x, y };
}

function isInPath(x, y) {
  return path.some((p) => p.x === x && p.y === y);
}

function tryStepTo(cell) {
  if (!cell || isCleared) return;
  const head = path[path.length - 1];
  if (cell.x === head.x && cell.y === head.y) return;

  // 1つ前のマスへ戻したらUndo（気持ちよく戻れる）
  if (path.length >= 2) {
    const prev = path[path.length - 2];
    if (cell.x === prev.x && cell.y === prev.y) {
      path.pop();
      updateStats();
      render();
      return;
    }
  }

  // 上下左右1マス隣だけ許可
  const dist = Math.abs(cell.x - head.x) + Math.abs(cell.y - head.y);
  if (dist !== 1) return;

  // 壁・自己衝突チェック
  if (wallSet.has(keyOf(cell.x, cell.y))) return;
  if (isInPath(cell.x, cell.y)) return;

  path.push(cell);
  updateStats();
  checkState();
  render();
}

function checkState() {
  const head = path[path.length - 1];
  const atGoal = head.x === level.goal.x && head.y === level.goal.y;
  const filledAll = path.length === walkableCount;

  if (atGoal && filledAll) {
    isCleared = true;
    isDragging = false;
    clearedSet.add(level.id);
    localStorage.setItem(STORAGE_KEY, JSON.stringify([...clearedSet]));
    clearMessageEl.textContent = `全${walkableCount}マスをきれいに埋めてお皿に到着したにゃ！`;
    setTimeout(() => clearModal.classList.remove("hidden"), 260);
  } else if (atGoal && !filledAll) {
    hintTextEl.textContent = "まだ空いているマスがあるよ！少し戻って全部埋めよう。";
  } else {
    hintTextEl.textContent = "いい感じ！そのままお皿まで伸ばそう。";
  }
}

function bindEvents() {
  canvas.addEventListener("pointerdown", (e) => {
    if (isCleared) return;
    canvas.setPointerCapture(e.pointerId);
    const cell = getCellFromPointer(e);
    if (!cell) return;
    isDragging = true;
    tryStepTo(cell);
  });

  canvas.addEventListener("pointermove", (e) => {
    if (!isDragging || isCleared) return;
    const cell = getCellFromPointer(e);
    tryStepTo(cell);
  });

  const endDrag = () => {
    isDragging = false;
  };
  canvas.addEventListener("pointerup", endDrag);
  canvas.addEventListener("pointercancel", endDrag);

  document.getElementById("btn-undo").addEventListener("click", () => {
    if (isCleared || path.length <= 1) return;
    path.pop();
    hintTextEl.textContent = "1手戻したよ。";
    updateStats();
    render();
  });

  document.getElementById("btn-retry").addEventListener("click", () => {
    loadLevel(currentLevelIndex);
  });

  document.getElementById("btn-hint").addEventListener("click", () => {
    if (!level.solutionHint || level.solutionHint.length === 0) {
      hintTextEl.textContent = "このステージにヒントデータはありません。";
      return;
    }
    hintActiveCount = Math.min(level.solutionHint.length, hintActiveCount + 2);
    hintTextEl.textContent = `うっすら点線で次の${hintActiveCount}手まで表示中！`;
    render();
  });

  document.getElementById("btn-modal-retry").addEventListener("click", () => {
    loadLevel(currentLevelIndex);
  });

  document.getElementById("btn-next-stage").addEventListener("click", () => {
    const next = (currentLevelIndex + 1) % levels.length;
    loadLevel(next);
  });

  document.getElementById("btn-stages").addEventListener("click", () => {
    renderStagesModal();
    stagesModal.classList.remove("hidden");
  });

  document.getElementById("btn-close-stages").addEventListener("click", () => {
    stagesModal.classList.add("hidden");
  });
}

function renderStagesModal() {
  stagesGrid.innerHTML = "";
  levels.forEach((lvl, idx) => {
    const btn = document.createElement("button");
    btn.className = "stage-tile";
    if (clearedSet.has(lvl.id)) btn.classList.add("cleared");
    if (idx === currentLevelIndex) btn.classList.add("current");
    btn.innerHTML = `${idx + 1}<span>${clearedSet.has(lvl.id) ? "CLEAR" : `★${lvl.difficulty}`}</span>`;
    btn.addEventListener("click", () => {
      stagesModal.classList.add("hidden");
      loadLevel(idx);
    });
    stagesGrid.appendChild(btn);
  });
}

function drawRoundedRect(x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();
}

function render() {
  if (!level) return;
  const rect = canvas.getBoundingClientRect();
  ctx.clearRect(0, 0, rect.width, rect.height);

  // 1. グリッド背景 & 壁
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const px = offsetX + x * cellSize;
      const py = offsetY + y * cellSize;
      const gap = 3;
      if (wallSet.has(keyOf(x, y))) {
        ctx.fillStyle = "#8d7b6d";
        drawRoundedRect(px + gap, py + gap, cellSize - gap * 2, cellSize - gap * 2, 10);
        // ちょっとした立体ハイライト
        ctx.fillStyle = "#a39182";
        drawRoundedRect(px + gap + 3, py + gap + 3, cellSize - gap * 2 - 6, (cellSize - gap * 2) * 0.4, 7);
      } else {
        ctx.fillStyle = (x + y) % 2 === 0 ? "#fffaf3" : "#f9efe2";
        drawRoundedRect(px + gap, py + gap, cellSize - gap * 2, cellSize - gap * 2, 10);
      }
    }
  }

  // 2. ヒントの点線
  if (hintActiveCount > 0 && level.solutionHint) {
    ctx.save();
    ctx.strokeStyle = "rgba(240, 138, 75, 0.45)";
    ctx.lineWidth = Math.max(4, cellSize * 0.1);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.setLineDash([8, 8]);
    ctx.beginPath();
    let hx = level.head.x;
    let hy = level.head.y;
    ctx.moveTo(offsetX + (hx + 0.5) * cellSize, offsetY + (hy + 0.5) * cellSize);
    for (let i = 0; i < hintActiveCount; i++) {
      const d = DIRS[level.solutionHint[i]];
      if (!d) break;
      hx += d.dx;
      hy += d.dy;
      ctx.lineTo(offsetX + (hx + 0.5) * cellSize, offsetY + (hy + 0.5) * cellSize);
    }
    ctx.stroke();
    ctx.restore();
  }

  // 3. ゴール（エサ入りのお皿）
  drawGoalDish(level.goal.x, level.goal.y);

  // 4. ネコの伸びる胴体
  if (path.length > 0) {
    ctx.save();
    const bodyWidth = cellSize * 0.62;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    // ふちどり
    ctx.strokeStyle = "#4b382e";
    ctx.lineWidth = bodyWidth + 5;
    ctx.beginPath();
    path.forEach((p, i) => {
      const cx = offsetX + (p.x + 0.5) * cellSize;
      const cy = offsetY + (p.y + 0.5) * cellSize;
      if (i === 0) ctx.moveTo(cx, cy);
      else ctx.lineTo(cx, cy);
    });
    ctx.stroke();

    // 胴体の色（ミケ・茶トラ風のやさしいオレンジ）
    ctx.strokeStyle = "#f4a261";
    ctx.lineWidth = bodyWidth;
    ctx.stroke();

    // お腹のハイライト
    ctx.strokeStyle = "#ffe5cc";
    ctx.lineWidth = bodyWidth * 0.36;
    ctx.stroke();
    ctx.restore();

    // しっぽ（スタート位置）
    drawCatTail(path[0]);
    // 頭（現在位置）
    const head = path[path.length - 1];
    const prev = path.length >= 2 ? path[path.length - 2] : null;
    drawCatHead(head, prev);
  }
}

function drawGoalDish(gx, gy) {
  const cx = offsetX + (gx + 0.5) * cellSize;
  const cy = offsetY + (gy + 0.5) * cellSize;
  const r = cellSize * 0.36;

  // お皿の影
  ctx.fillStyle = "rgba(61, 49, 42, 0.14)";
  ctx.beginPath();
  ctx.ellipse(cx, cy + r * 0.32, r * 0.95, r * 0.48, 0, 0, Math.PI * 2);
  ctx.fill();

  // お皿本体（ミントグリーン）
  ctx.fillStyle = "#52b788";
  ctx.strokeStyle = "#3b7a5e";
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.ellipse(cx, cy + r * 0.1, r * 0.92, r * 0.58, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // お皿の内側
  ctx.fillStyle = "#fff8ee";
  ctx.beginPath();
  ctx.ellipse(cx, cy, r * 0.72, r * 0.38, 0, 0, Math.PI * 2);
  ctx.fill();

  // カリカリ＆おさかな
  ctx.fillStyle = "#8d5524";
  const kibbleOffsets = [
    [-0.28, -0.05],
    [0.0, -0.14],
    [0.25, -0.02],
    [-0.1, 0.12],
    [0.14, 0.14],
  ];
  kibbleOffsets.forEach(([ox, oy]) => {
    ctx.beginPath();
    ctx.arc(cx + ox * r, cy + oy * r, Math.max(2.5, r * 0.16), 0, Math.PI * 2);
    ctx.fill();
  });
}

function drawCatTail(start) {
  const cx = offsetX + (start.x + 0.5) * cellSize;
  const cy = offsetY + (start.y + 0.5) * cellSize;
  const r = cellSize * 0.12;
  ctx.fillStyle = "#f4a261";
  ctx.strokeStyle = "#4b382e";
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
}

function drawCatHead(head, prev) {
  const cx = offsetX + (head.x + 0.5) * cellSize;
  const cy = offsetY + (head.y + 0.5) * cellSize;
  const r = cellSize * 0.34;

  // 進行方向の少しのオフセット
  let dx = 0;
  let dy = 0;
  if (prev) {
    dx = head.x - prev.x;
    dy = head.y - prev.y;
  }

  ctx.save();
  ctx.translate(cx, cy);

  // 耳
  ctx.fillStyle = "#f4a261";
  ctx.strokeStyle = "#4b382e";
  ctx.lineWidth = 2.5;

  // 左耳
  ctx.beginPath();
  ctx.moveTo(-r * 0.78, -r * 0.2);
  ctx.lineTo(-r * 0.85, -r * 1.02);
  ctx.lineTo(-r * 0.18, -r * 0.72);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // 右耳
  ctx.beginPath();
  ctx.moveTo(r * 0.78, -r * 0.2);
  ctx.lineTo(r * 0.85, -r * 1.02);
  ctx.lineTo(r * 0.18, -r * 0.72);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // 顔
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // 顔の白パッチ
  ctx.fillStyle = "#fff8ee";
  ctx.beginPath();
  ctx.ellipse(0, r * 0.25, r * 0.58, r * 0.42, 0, 0, Math.PI * 2);
  ctx.fill();

  // 目
  const eyeShiftX = dx * r * 0.12;
  const eyeShiftY = dy * r * 0.1;
  ctx.fillStyle = "#3d312a";
  ctx.beginPath();
  ctx.arc(-r * 0.34 + eyeShiftX, -r * 0.08 + eyeShiftY, r * 0.12, 0, Math.PI * 2);
  ctx.arc(r * 0.34 + eyeShiftX, -r * 0.08 + eyeShiftY, r * 0.12, 0, Math.PI * 2);
  ctx.fill();

  // 鼻
  ctx.fillStyle = "#e76f51";
  ctx.beginPath();
  ctx.arc(eyeShiftX, r * 0.16 + eyeShiftY, r * 0.09, 0, Math.PI * 2);
  ctx.fill();

  // 口 (ω)
  ctx.strokeStyle = "#4b382e";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(eyeShiftX, r * 0.22 + eyeShiftY);
  ctx.lineTo(eyeShiftX - r * 0.16, r * 0.36 + eyeShiftY);
  ctx.moveTo(eyeShiftX, r * 0.22 + eyeShiftY);
  ctx.lineTo(eyeShiftX + r * 0.16, r * 0.36 + eyeShiftY);
  ctx.stroke();

  ctx.restore();
}

init();
