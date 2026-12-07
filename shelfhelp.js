// Shelf Help: a falling-books puzzle set in the library.
// Fill a whole shelf (row) with books to clear it.

// ---------- Setup ----------
const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const W = canvas.width,
  H = canvas.height;

// ---------- Tunables (units: px and ms) ----------
const COLS = 10,
  ROWS = 20,
  CELL = 28;
const BX = 30,
  BY = 64; // board top-left
const PX = 346,
  PW = 150; // side panel
const DAS = 170; // delay before a held left/right starts repeating
const ARR = 50; // time between those repeats
const SOFT_DROP_MS = 35;
const LOCK_MS = 500; // time a piece can sit on the stack before it locks
const MAX_LOCK_RESETS = 15; // moves allowed on the stack before it locks anyway
const CLEAR_MS = 320; // length of the row-clear flash
const LINE_SCORES = [0, 100, 300, 500, 800]; // × level
const CLEAR_NAMES = ["", "Shelved!", "Double shelf!", "Triple shelf!", "Full bookcase!"];

// ---------- Palette (from the library) ----------
// Each piece is a bundle of books in one color. Matrix values: 0 = empty, 1 = book.
const PIECES = {
  I: { color: "#3d4c8c", light: "#5466b0", dark: "#2b3768", m: [[0, 0, 0, 0], [1, 1, 1, 1], [0, 0, 0, 0], [0, 0, 0, 0]] },
  O: { color: "#e8b52a", light: "#f2c94e", dark: "#b88a17", m: [[1, 1], [1, 1]] },
  T: { color: "#6b3e75", light: "#87538f", dark: "#4d2b55", m: [[0, 1, 0], [1, 1, 1], [0, 0, 0]] },
  S: { color: "#4f7942", light: "#669456", dark: "#3a5a30", m: [[0, 1, 1], [1, 1, 0], [0, 0, 0]] },
  Z: { color: "#c92a2f", light: "#de4a4e", dark: "#951e22", m: [[1, 1, 0], [0, 1, 1], [0, 0, 0]] },
  J: { color: "#2f7d84", light: "#3f9aa2", dark: "#215a5f", m: [[1, 0, 0], [1, 1, 1], [0, 0, 0]] },
  L: { color: "#d9773a", light: "#ea9257", dark: "#a95a28", m: [[0, 0, 1], [1, 1, 1], [0, 0, 0]] },
};
const TYPES = Object.keys(PIECES);

// ---------- State ----------
let board, piece, queue, holdType, holdUsed;
let score, lines, level;
let dropTimer, lockTimer, lockResets;
let clearing = false,
  clearingRows = [],
  clearTimer = 0;
let particles = [],
  popups = [];
let state = "ready"; // ready (the start page) | help | playing | paused | over | settings
let settingsFrom = "ready"; // the screen Settings was opened over (and goes back to)
let best = Number(safeGet("shelf-best")) || 0;
let newBest = false; // did the last game beat the best score?
let time = 0;
let overAt = 0; // when the last game ended (its buttons wait a moment: see press)
let sel = 0; // which button on the screen is picked (see buttons)

// held inputs for auto-repeat
const held = { left: false, right: false, down: false };
let moveDir = 0,
  dasTimer = 0,
  arrTimer = 0;

function newBoard() {
  return Array.from({ length: ROWS }, () => Array(COLS).fill(null));
}
board = newBoard();
queue = [];

function startGame() {
  board = newBoard();
  queue = [];
  holdType = null;
  holdUsed = false;
  score = 0;
  lines = 0;
  level = 1;
  particles = [];
  popups = [];
  clearing = false;
  clearingRows = [];
  held.left = held.right = held.down = false;
  moveDir = 0;
  state = "playing";
  canvas.style.cursor = "";
  spawnNext();
  sfx.start();
}

// ---------- Pieces ----------
// "7-bag": every 7 pieces contain one of each, so droughts never get too long.
function nextType() {
  if (queue.length < 7) {
    const bag = [...TYPES];
    for (let i = bag.length - 1; i > 0; i--) {
      const j = (Math.random() * (i + 1)) | 0;
      [bag[i], bag[j]] = [bag[j], bag[i]];
    }
    queue.push(...bag);
  }
  return queue.shift();
}

function makePiece(type) {
  // Each book gets a random look (1–4) that travels with it when the piece rotates.
  const m = PIECES[type].m.map((row) => row.map((v) => (v ? 1 + ((Math.random() * 4) | 0) : 0)));
  const firstRow = m.findIndex((row) => row.some(Boolean));
  const y = -firstRow; // top books start on the top shelf
  return { type, m, x: Math.floor((COLS - m.length) / 2), y, lowest: y };
}

function spawnNext(type = nextType()) {
  piece = makePiece(type);
  dropTimer = 0;
  lockTimer = 0;
  lockResets = 0;
  if (collides(piece.m, piece.x, piece.y)) gameOver();
}

function forEachCell(m, x, y, fn) {
  for (let r = 0; r < m.length; r++)
    for (let c = 0; c < m[r].length; c++) if (m[r][c]) fn(x + c, y + r, m[r][c]);
}

function collides(m, x, y) {
  let hit = false;
  forEachCell(m, x, y, (bx, by) => {
    if (bx < 0 || bx >= COLS || by >= ROWS || (by >= 0 && board[by][bx])) hit = true;
  });
  return hit;
}

function onGround() {
  return collides(piece.m, piece.x, piece.y + 1);
}

// Moving or rotating while resting on the stack buys a little more time (up to a limit).
function afterMove() {
  if (onGround() && lockResets < MAX_LOCK_RESETS) {
    lockTimer = 0;
    lockResets++;
  }
}

function shift(dx) {
  if (!piece || collides(piece.m, piece.x + dx, piece.y)) return false;
  piece.x += dx;
  sfx.move();
  afterMove();
  return true;
}

function rotateMatrix(m, dir) {
  const n = m.length;
  const out = Array.from({ length: n }, () => Array(n).fill(0));
  for (let r = 0; r < n; r++)
    for (let c = 0; c < n; c++) {
      if (dir > 0) out[c][n - 1 - r] = m[r][c];
      else out[n - 1 - c][r] = m[r][c];
    }
  return out;
}

// If a rotation is blocked, try nudging the piece sideways or up ("wall kicks").
const KICKS = [[0, 0], [-1, 0], [1, 0], [0, -1], [-2, 0], [2, 0], [-1, -1], [1, -1]];
function rotate(dir) {
  if (!piece || piece.type === "O") return;
  const m = rotateMatrix(piece.m, dir);
  for (const [kx, ky] of KICKS) {
    if (!collides(m, piece.x + kx, piece.y + ky)) {
      piece.m = m;
      piece.x += kx;
      piece.y += ky;
      sfx.rotate();
      afterMove();
      return;
    }
  }
}

function dropDistance() {
  let d = 0;
  while (!collides(piece.m, piece.x, piece.y + d + 1)) d++;
  return d;
}

function hardDrop() {
  if (!piece) return;
  const d = dropDistance();
  piece.y += d;
  score += 2 * d;
  sfx.drop();
  forEachCell(piece.m, piece.x, piece.y, (bx, by) => {
    if (by >= 0) burst(BX + bx * CELL + CELL / 2, BY + (by + 1) * CELL, 2, PAPER);
  });
  lockPiece();
}

function holdPiece() {
  if (!piece || holdUsed) return;
  const t = piece.type;
  if (holdType) {
    const swap = holdType;
    holdType = t;
    spawnNext(swap);
  } else {
    holdType = t;
    spawnNext();
  }
  holdUsed = true;
  sfx.hold();
}

function lockPiece() {
  let above = false;
  forEachCell(piece.m, piece.x, piece.y, (bx, by, v) => {
    if (by < 0) above = true;
    else board[by][bx] = { t: piece.type, v };
  });
  piece = null;
  holdUsed = false;
  if (above) return gameOver();
  sfx.lock();

  const full = [];
  for (let r = 0; r < ROWS; r++) if (board[r].every(Boolean)) full.push(r);
  if (!full.length) return spawnNext();

  // Shelf cleared!
  const n = full.length;
  score += LINE_SCORES[n] * level;
  lines += n;
  clearing = true;
  clearingRows = full;
  clearTimer = CLEAR_MS;
  sfx.clear(n);
  for (const r of full)
    for (let c = 0; c < COLS; c++) burst(BX + c * CELL + CELL / 2, BY + r * CELL + CELL / 2, 2, PAPER, 6);
  const avgRow = full.reduce((a, b) => a + b, 0) / n;
  popup(CLEAR_NAMES[n], BY + avgRow * CELL);

  const newLevel = 1 + Math.floor(lines / 10);
  if (newLevel > level) {
    level = newLevel;
    setTimeout(() => sfx.level(), 250);
    popup("Level " + level, BY + avgRow * CELL - 34);
  }
}

function finishClear() {
  board = board.filter((_, r) => !clearingRows.includes(r));
  while (board.length < ROWS) board.unshift(Array(COLS).fill(null));
  clearing = false;
  clearingRows = [];
  spawnNext();
}

function gravityMs() {
  return Math.max(60, 800 * Math.pow(0.85, level - 1));
}

function gameOver() {
  state = "over";
  overAt = time;
  sel = 0;
  sfx.over();
  newBest = score > best;
  if (score > best) {
    best = score;
    safeSet("shelf-best", best);
  }
}

// ---------- Update ----------
function update(dt) {
  time += dt;
  updateParticles(dt);
  if (state !== "playing") return;

  if (clearing) {
    clearTimer -= dt;
    if (clearTimer <= 0) finishClear();
    return;
  }
  if (!piece) return;

  // held left/right auto-repeat
  if (moveDir !== 0) {
    dasTimer += dt;
    if (dasTimer >= DAS) {
      arrTimer += dt;
      while (arrTimer >= ARR) {
        arrTimer -= ARR;
        if (!shift(moveDir)) {
          arrTimer = 0;
          break;
        }
      }
    }
  }

  // gravity (faster while soft-dropping)
  const interval = held.down ? Math.min(SOFT_DROP_MS, gravityMs()) : gravityMs();
  dropTimer += dt;
  while (dropTimer >= interval) {
    dropTimer -= interval;
    if (onGround()) {
      dropTimer = 0;
      break;
    }
    piece.y++;
    if (held.down) score += 1;
    if (piece.y > piece.lowest) {
      piece.lowest = piece.y; // reaching a new low gives back the lock-delay moves
      lockResets = 0;
    }
  }

  if (onGround()) {
    lockTimer += dt;
    if (lockTimer >= LOCK_MS) lockPiece();
  } else lockTimer = 0;
}

// ---------- Particles & popups ----------
function burst(x, y, n, color, size = 4) {
  for (let i = 0; i < n; i++) {
    particles.push({
      x, y,
      vx: (Math.random() - 0.5) * 0.3,
      vy: -Math.random() * 0.3,
      life: 400 + Math.random() * 400,
      color,
      size,
    });
  }
}
function popup(text, y) {
  popups.push({ text, x: BX + (COLS * CELL) / 2, y, life: 1000 });
}
function updateParticles(dt) {
  for (const p of particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 0.0009 * dt;
    p.life -= dt;
  }
  particles = particles.filter((p) => p.life > 0);
  for (const p of popups) {
    p.y -= 0.03 * dt;
    p.life -= dt;
  }
  popups = popups.filter((p) => p.life > 0);
}

// ---------- Sound (Web Audio API, no files needed) ----------
setupSound("shelf");

const sfx = {
  move: () => tone(520, 520, 0.03, "square", 0.04),
  rotate: () => tone(660, 880, 0.05, "triangle", 0.08),
  lock: () => tone(160, 90, 0.08, "triangle", 0.14),
  drop: () => tone(300, 80, 0.12, "square", 0.1),
  hold: () => tone(500, 300, 0.1, "sine", 0.1),
  clear: (n) => {
    // one more note in the arpeggio for each shelf cleared
    [523, 659, 784, 1047, 1319].slice(0, n + 1).forEach((f, i) => tone(f, f, 0.12, "sine", 0.13, i * 0.07));
  },
  level: () => [392, 523, 659, 784].forEach((f, i) => tone(f, f, 0.1, "triangle", 0.12, i * 0.08)),
  over: () => {
    tone(400, 100, 0.6, "sawtooth", 0.12);
    tone(200, 60, 0.6, "square", 0.08, 0.1);
  },
  click: () => tone(700, 700, 0.04, "triangle", 0.08),
  start: () => {
    tone(523, 523, 0.08, "triangle", 0.12);
    tone(784, 784, 0.12, "triangle", 0.12, 0.08);
  },
};

// ---------- Drawing helpers ----------

// One cell = two upright books side by side. `v` (1–4) picks which of the two is shorter.
function drawBook(x, y, size, p, v) {
  const half = size / 2;
  const bits = v - 1;
  for (let i = 0; i < 2; i++) {
    const sx = x + i * half + 0.5;
    const top = y + ((bits >> i) & 1 ? size * 0.16 : size * 0.05);
    const bottom = y + size - 2;
    R(sx, top, half - 1, bottom - top, i ? p.light : p.color);
    R(sx, top, Math.max(1, half * 0.22), bottom - top, p.dark);
    const band = Math.max(1, size * 0.06);
    R(sx + half * 0.3, top + size * 0.1, half * 0.5, band, GOLD);
    R(sx + half * 0.3, bottom - size * 0.2, half * 0.5, band, GOLD);
  }
}

function drawRoom() {
  R(0, 0, W, H, "#8b919a");
  // red column between the bookcase and the panel
  R(326, 0, 14, H - 8, "#c62a2f");
  R(336, 0, 4, H - 8, "#a31f24");
  // carpet
  R(0, H - 8, W, 8, "#c3b493");
}

function drawBoard() {
  const bw = COLS * CELL,
    bh = ROWS * CELL;
  // bookcase frame and back
  R(BX - 12, BY - 12, bw + 24, bh + 24, "#cda46c");
  R(BX - 12, BY - 12, bw + 24, 4, "#e0b97f");
  R(BX, BY, bw, bh, "#3a2e25");
  for (let r = 1; r <= ROWS; r++) R(BX, BY + r * CELL - 2, bw, 2, "rgba(205, 164, 108, 0.35)");

  // shelved books
  for (let r = 0; r < ROWS; r++)
    for (let c = 0; c < COLS; c++) {
      const cell = board[r][c];
      if (cell) drawBook(BX + c * CELL, BY + r * CELL, CELL, PIECES[cell.t], cell.v);
    }

  // flash the shelves being cleared
  if (clearing) {
    const a = 0.45 + 0.45 * Math.sin(time * 0.05);
    for (const r of clearingRows) R(BX, BY + r * CELL, bw, CELL, `rgba(255, 246, 220, ${a})`);
  }

  if (piece && state !== "ready") {
    const p = PIECES[piece.type];
    // ghost: where the piece will land
    if (state === "playing") {
      const gy = piece.y + dropDistance();
      ctx.strokeStyle = p.light;
      ctx.lineWidth = 2;
      forEachCell(piece.m, piece.x, gy, (bx, by) => {
        if (by < 0) return;
        R(BX + bx * CELL + 3, BY + by * CELL + 3, CELL - 6, CELL - 6, "rgba(255, 255, 255, 0.06)");
        ctx.strokeRect(BX + bx * CELL + 3, BY + by * CELL + 3, CELL - 6, CELL - 6);
      });
    }
    forEachCell(piece.m, piece.x, piece.y, (bx, by, v) => {
      if (by >= 0) drawBook(BX + bx * CELL, BY + by * CELL, CELL, p, v);
    });
  }

  if (state === "over") R(BX, BY, bw, bh, "rgba(0, 0, 0, 0.35)");
}

// Small preview of a piece, centered on (cx, cy).
function drawMini(type, cx, cy, size) {
  const p = PIECES[type];
  const cells = [];
  forEachCell(p.m, 0, 0, (c, r) => cells.push([c, r]));
  const minC = Math.min(...cells.map((a) => a[0])),
    maxC = Math.max(...cells.map((a) => a[0]));
  const minR = Math.min(...cells.map((a) => a[1])),
    maxR = Math.max(...cells.map((a) => a[1]));
  const w = (maxC - minC + 1) * size,
    h = (maxR - minR + 1) * size;
  for (const [c, r] of cells) {
    drawBook(cx - w / 2 + (c - minC) * size, cy - h / 2 + (r - minR) * size, size, p, 1 + ((r * 3 + c) % 4));
  }
}

function panelBox(y, h, title) {
  R(PX, y, PW, h, NAVY);
  ctx.strokeStyle = MAPLE;
  ctx.lineWidth = 2;
  ctx.strokeRect(PX + 1, y + 1, PW - 2, h - 2);
  text(title, PX + 12, y + 20, "bold 12px system-ui, sans-serif", GOLD, "left");
}

function drawPanel() {
  // wood sign, like the Meeting Room lettering
  R(PX, BY - 12, PW, 52, MAPLE);
  R(PX, BY + 36, PW, 4, "#b07636");
  drawLogo(PX + 22, BY - 5, 28);
  text("Shelf Help", PX + 97, BY + 20, "bold 20px Georgia, serif", "#f4efe6");

  panelBox(BY + 52, 150, "NEXT");
  for (let i = 0; i < 3 && i < queue.length; i++) {
    if (state === "ready") break;
    drawMini(queue[i], PX + PW / 2, BY + 52 + 52 + i * 40, i === 0 ? 16 : 13);
  }

  panelBox(BY + 214, 82, touchOnly ? "HOLD" : "HOLD  (C)");
  if (holdType && state !== "ready") {
    ctx.globalAlpha = holdUsed ? 0.35 : 1;
    drawMini(holdType, PX + PW / 2, BY + 214 + 50, 16);
    ctx.globalAlpha = 1;
  }

  const sy = BY + 308;
  panelBox(sy, ROWS * CELL - 308, "");
  const rows = [
    ["SCORE", score ?? 0],
    ["SHELVES", lines ?? 0],
    ["LEVEL", level ?? 1],
    ["BEST", Math.max(best, score ?? 0)],
  ];
  rows.forEach(([label, value], i) => {
    const y = sy + 26 + i * 62;
    text(label, PX + 14, y, "bold 12px system-ui, sans-serif", GOLD, "left");
    text(String(value), PX + 14, y + 28, "bold 24px Georgia, serif", PAPER, "left");
  });
}

// ---------- Start page, How to play, and buttons ----------
// The start page is a big bookcase: the wood sign with the name, the settings gear, Play and How
// to play each sit on a shelf, with books filling in around them (see drawStartPage).

// Each screen's buttons (null: a screen without any). Ones with `primary` are gold; a `toggle`
// is drawn as a switch, on or off. (The settings gear isn't one of them: see settingsBtn.)
function buttons(st = state) {
  if (st === "settings")
    return [
      { x: W / 2 - 120, y: H / 2 - 30, w: 240, h: 50, label: "Sound", toggle: () => !muted, act: toggleMute },
      { x: W / 2 - 80, y: H / 2 + 46, w: 160, h: 46, label: "Done", act: closeSettings, primary: true },
    ];
  if (st === "ready")
    return [
      { x: W / 2 - 110, y: SHELVES[1] - 60, w: 220, h: 60, label: "Play", act: startGame, primary: true, big: true },
      { x: W / 2 - 110, y: SHELVES[2] - 50, w: 220, h: 50, label: "How to play", act: openHelp },
    ];
  if (st === "help")
    return [
      { x: W / 2 - 150, y: 568, w: 140, h: 46, label: "Back", act: openStart },
      { x: W / 2 + 10, y: 568, w: 140, h: 46, label: "Play", act: startGame, primary: true },
    ];
  if (st === "over")
    return [
      { x: W / 2 - 140, y: H / 2 + 56, w: 134, h: 44, label: "Play again", act: startGame, primary: true },
      { x: W / 2 + 6, y: H / 2 + 56, w: 134, h: 44, label: "Menu", act: openStart },
    ];
  return null;
}
function openStart() {
  state = "ready";
  sel = 0;
}
function openHelp() {
  state = "help";
  sel = 1; // (Play)
}
// A button pressed (by key, click or tap). Just after a game ends they wait a moment, so a key
// still being hammered from the game doesn't start the next one straight away.
const OVER_WAIT = 700;
function press(b) {
  if (state === "over" && time - overAt < OVER_WAIT) return;
  sfx.click();
  b.act();
}

function drawButton(b, picked) {
  if (b.toggle) return drawToggle(b, picked);
  const lift = picked ? 2 : 0;
  // its shadow, then the button
  ctx.fillStyle = "rgba(0, 0, 0, 0.35)";
  roundRect(b.x, b.y + 3, b.w, b.h, 10);
  ctx.fillStyle = b.primary ? GOLD : NAVY;
  roundRect(b.x, b.y - lift, b.w, b.h, 10);
  ctx.strokeStyle = b.primary ? "#f2d58a" : MAPLE;
  ctx.lineWidth = 2;
  ctx.stroke();
  if (picked) {
    ctx.strokeStyle = PAPER;
    ctx.lineWidth = 3;
    ctx.fillStyle = "transparent";
    roundRect(b.x - 5, b.y - lift - 5, b.w + 10, b.h + 10, 13); // (just its outline)
    ctx.stroke();
  }
  ctx.textBaseline = "middle";
  text(b.label, b.x + b.w / 2, b.y - lift + b.h / 2 + 1, `bold ${b.big ? 24 : 18}px Georgia, serif`, b.primary ? "#2a1c10" : PAPER);
  ctx.textBaseline = "alphabetic";
}
function drawButtons(st = state) {
  // (a screen drawn under Settings shows its buttons, with none of them picked)
  buttons(st).forEach((b, i) => drawButton(b, st === state && i === sel));
}

// ---------- Settings ----------
// A gear in the top left corner (on every screen but game over: on the start page it sits on the
// top shelf) opens Settings over whatever is showing; opened during a game, it pauses it. Done (or
// Esc) goes back.
function settingsBtn() {
  const st = state === "settings" ? settingsFrom : state;
  return st === "ready" ? { x: GEAR_X, y: SHELVES[0] - 40, w: 40, h: 40 } : { x: 8, y: 8, w: 40, h: 40 };
}
function settingsShown() {
  return state !== "over" && state !== "settings";
}
function openSettings() {
  settingsFrom = state === "playing" ? "paused" : state;
  endGesture();
  held.left = held.right = held.down = false;
  moveDir = 0;
  state = "settings";
  sel = 0;
}
function closeSettings() {
  state = settingsFrom;
  sel = settingsFrom === "help" ? 1 : 0;
}
function drawSettingsButton() {
  const b = settingsBtn(),
    cx = b.x + b.w / 2,
    cy = b.y + b.h / 2;
  ctx.fillStyle = "rgba(0, 0, 0, 0.3)";
  roundRect(b.x, b.y + 2, b.w, b.h, 9);
  ctx.fillStyle = NAVY;
  roundRect(b.x, b.y, b.w, b.h, 9);
  ctx.strokeStyle = MAPLE;
  ctx.lineWidth = 2;
  ctx.stroke();
  // the gear: eight teeth round a ring
  ctx.fillStyle = PAPER;
  ctx.beginPath();
  for (let i = 0; i < 16; i++) {
    const a0 = (i / 16) * Math.PI * 2 - Math.PI / 16,
      a1 = a0 + Math.PI / 8,
      r = i % 2 ? 9.5 : 13;
    ctx.arc(cx, cy, r, a0, a1);
  }
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = NAVY;
  ctx.beginPath();
  ctx.arc(cx, cy, 4.5, 0, Math.PI * 2);
  ctx.fill();
}
function drawSettings() {
  ctx.fillStyle = "rgba(26, 18, 12, 0.55)";
  ctx.fillRect(0, 0, W, H);
  const pw = 300,
    ph = 220,
    px = W / 2 - pw / 2,
    py = H / 2 - 118;
  ctx.fillStyle = "rgba(26, 18, 12, 0.95)";
  roundRect(px, py, pw, ph, 12);
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  text("Settings", W / 2, py + 48, "bold 28px Georgia, serif", PAPER);
  R(W / 2 - 44, py + 60, 88, 3, GOLD);
  drawButtons();
}
// A toggle: its label on the left, a switch on the right (gold and to the right when on).
function drawToggle(b, picked) {
  const on = b.toggle();
  ctx.fillStyle = NAVY;
  roundRect(b.x, b.y, b.w, b.h, 10);
  ctx.strokeStyle = MAPLE;
  ctx.lineWidth = 2;
  ctx.stroke();
  if (picked) {
    ctx.strokeStyle = PAPER;
    ctx.lineWidth = 3;
    ctx.fillStyle = "transparent";
    roundRect(b.x - 5, b.y - 5, b.w + 10, b.h + 10, 13);
    ctx.stroke();
  }
  ctx.textBaseline = "middle";
  text(b.label, b.x + 18, b.y + b.h / 2 + 1, "bold 18px Georgia, serif", PAPER, "left");
  text(on ? "On" : "Off", b.x + b.w - 84, b.y + b.h / 2 + 1, "16px Georgia, serif", on ? GOLD : "#a9a294", "right");
  ctx.textBaseline = "alphabetic";
  const sw = 52,
    sh = 28,
    sx = b.x + b.w - sw - 16,
    sy = b.y + (b.h - sh) / 2;
  ctx.fillStyle = on ? GOLD : "#5b6270";
  roundRect(sx, sy, sw, sh, sh / 2);
  ctx.fillStyle = PAPER;
  ctx.beginPath();
  ctx.arc(on ? sx + sw - sh / 2 : sx + sh / 2, sy + sh / 2, sh / 2 - 4, 0, Math.PI * 2);
  ctx.fill();
}

// The room behind the start page and How to play: just the wall and carpet, dimmed so the
// words stand out (no red column: that's for the game's own layout).
function drawMenuRoom() {
  R(0, 0, W, H, "#8b919a");
  R(0, H - 8, W, 8, "#c3b493");
  ctx.fillStyle = "rgba(26, 18, 12, 0.55)";
  ctx.fillRect(0, 0, W, H - 8);
}

// Is this a touch screen with no mouse? (The words then talk about tapping, not keys.)
const touchOnly = window.matchMedia && matchMedia("(hover: none)").matches;

// The start page's bookcase: its frame, and the tops of its shelves (the last one, its floor).
const CASE_SIDE = 18, // the frame's sides and top
  CASE_BASE = 34, // the plinth along the bottom (the hint is lettered on it)
  BOARD = 12; // a shelf's thickness
const SHELVES = [150, 300, 440, H - CASE_BASE];

// The books around the things on the shelves, made once (a seeded shuffle, so they're the same
// every time). Each is upright, or lying in a pile (`lying`).
function seeded(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
// Upright books from x0 to x1 on a shelf (base: its top), between hMin and hMax tall.
function bookRow(x0, x1, base, hMin, hMax, seed) {
  const rnd = seeded(seed),
    out = [];
  let x = x0;
  while (true) {
    const w = 13 + Math.floor(rnd() * 9);
    if (x + w > x1) break;
    out.push({ x, y: base, w, h: hMin + rnd() * (hMax - hMin), p: PIECES[TYPES[Math.floor(rnd() * TYPES.length)]], band: rnd() < 0.5 });
    x += w + 1;
  }
  return out;
}
// A pile of books lying flat, n of them, centred on cx.
function bookPile(cx, base, n, seed) {
  const rnd = seeded(seed),
    out = [];
  let y = base;
  for (let i = 0; i < n; i++) {
    const w = 52 + rnd() * 16,
      h = 11 + Math.floor(rnd() * 4);
    out.push({ lying: true, x: cx - w / 2 + (rnd() - 0.5) * 6, y, w, h, p: PIECES[TYPES[Math.floor(rnd() * TYPES.length)]] });
    y -= h;
  }
  return out;
}
const L0 = CASE_SIDE + 8, // the inside's left and right, less a little room
  R0 = W - CASE_SIDE - 8;
const GEAR_X = L0 + 6, // the settings gear's left edge, on the top shelf
  SIGN_X = 122; // the sign's left edge (it's 316 wide: see drawStartPage)
const START_BOOKS = [
  // top shelf: a couple between the gear and the sign, and a few past the sign
  ...bookRow(GEAR_X + 48, SIGN_X - 6, SHELVES[0], 56, 84, 2),
  ...bookRow(SIGN_X + 316 + 8, R0, SHELVES[0], 70, 104, 1),
  // Play's shelf
  ...bookRow(L0, W / 2 - 122, SHELVES[1], 84, 124, 3),
  ...bookRow(W / 2 + 122, R0, SHELVES[1], 84, 124, 4),
  // How to play's shelf: a pile, then books
  ...bookPile(L0 + 34, SHELVES[2], 4, 5),
  ...bookRow(L0 + 72, W / 2 - 122, SHELVES[2], 70, 110, 6),
  ...bookRow(W / 2 + 122, R0, SHELVES[2], 70, 112, 7),
  // the bottom shelf, with the best score standing in the middle
  ...bookRow(L0, W / 2 - 70, SHELVES[3], 96, 136, 8),
  ...bookRow(W / 2 + 70, R0, SHELVES[3], 96, 136, 9),
];
function drawShelfBook(b) {
  const { p } = b;
  if (b.lying) {
    // lying flat: the spine faces out, with a gold band near each end
    R(b.x, b.y - b.h, b.w, b.h, p.color);
    R(b.x, b.y - b.h, b.w, 2, p.light);
    R(b.x, b.y - 2, b.w, 2, p.dark);
    R(b.x + 6, b.y - b.h + 3, 2, b.h - 6, GOLD);
    R(b.x + b.w - 8, b.y - b.h + 3, 2, b.h - 6, GOLD);
    return;
  }
  const top = b.y - b.h;
  R(b.x, top, b.w, b.h, p.color);
  R(b.x, top, Math.max(2, b.w * 0.22), b.h, p.dark); // shade down one side
  R(b.x + b.w - 3, top, 2, b.h, p.light);
  R(b.x + 3, top + 8, b.w - 6, 2, GOLD); // gold bands
  R(b.x + 3, b.y - 12, b.w - 6, 2, GOLD);
  if (b.band) R(b.x + 3, top + b.h * 0.38, b.w - 6, b.h * 0.14, p.light); // a label
}

function drawStartPage() {
  // the bookcase: maple frame, dark back (faint planks), and its shelves
  R(0, 0, W, H, "#cda46c");
  R(0, 0, W, 4, "#e0b97f");
  R(CASE_SIDE, CASE_SIDE, W - CASE_SIDE * 2, H - CASE_SIDE - CASE_BASE, "#3a2e25");
  for (let x = CASE_SIDE + 70; x < W - CASE_SIDE; x += 70) R(x, CASE_SIDE, 2, H - CASE_SIDE - CASE_BASE, "rgba(0, 0, 0, 0.18)");
  R(CASE_SIDE, CASE_SIDE, W - CASE_SIDE * 2, 3, "rgba(0, 0, 0, 0.35)");
  for (let i = 0; i < SHELVES.length; i++) {
    const y = SHELVES[i];
    if (i < SHELVES.length - 1) {
      // the board, and its shadow on the back below it
      const sh = ctx.createLinearGradient(0, y + BOARD, 0, y + BOARD + 14);
      sh.addColorStop(0, "rgba(0, 0, 0, 0.4)");
      sh.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = sh;
      ctx.fillRect(CASE_SIDE, y + BOARD, W - CASE_SIDE * 2, 14);
      R(CASE_SIDE, y, W - CASE_SIDE * 2, BOARD, "#cda46c");
      R(CASE_SIDE, y, W - CASE_SIDE * 2, 3, "#e0b97f");
      R(CASE_SIDE, y + BOARD - 2, W - CASE_SIDE * 2, 2, "#a67f4d");
    }
  }
  // the plinth
  R(0, H - CASE_BASE, W, 3, "#e0b97f");
  R(0, H - 4, W, 4, "#a67f4d");

  for (const b of START_BOOKS) drawShelfBook(b);

  // the wood sign, standing on the top shelf
  const sw = 316,
    sh = 92,
    sx = SIGN_X, // (a little right of centre, to leave the gear room)
    sy = SHELVES[0] - sh;
  ctx.fillStyle = "rgba(0, 0, 0, 0.4)";
  roundRect(sx + 4, sy + 4, sw, sh - 4, 8);
  ctx.fillStyle = MAPLE;
  roundRect(sx, sy, sw, sh, 8);
  ctx.save();
  ctx.clip();
  ctx.strokeStyle = "rgba(120, 72, 30, 0.18)"; // the grain
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 5; i++) {
    const gy = sy + 12 + i * 17;
    ctx.beginPath();
    ctx.moveTo(sx, gy);
    ctx.bezierCurveTo(sx + 100, gy - 6, sx + 210, gy + 6, sx + sw, gy - 2);
    ctx.stroke();
  }
  R(sx, sy + sh - 6, sw, 6, "#b07636");
  ctx.restore();
  drawLogo(sx + 44, sy + 16, 46);
  ctx.save();
  ctx.shadowColor = "rgba(60, 34, 12, 0.6)";
  ctx.shadowOffsetY = 2;
  ctx.shadowBlur = 3;
  text("Shelf Help", sx + 192, sy + 58, "bold 42px Georgia, serif", "#fffaf0");
  ctx.restore();

  drawButtons("ready");

  // the best score, on a little framed card standing on the bottom shelf
  const cw = 124,
    ch = 70,
    cx = W / 2 - cw / 2,
    cy = SHELVES[3] - ch;
  R(cx + 3, cy + 3, cw, ch - 3, "rgba(0, 0, 0, 0.4)");
  R(cx, cy, cw, ch, "#8a6238");
  R(cx + 5, cy + 5, cw - 10, ch - 10, PAPER);
  text("BEST SCORE", W / 2, cy + 27, "bold 11px system-ui, sans-serif", "#8a6238");
  text(best > 0 ? best.toLocaleString() : "—", W / 2, cy + 53, "bold 22px Georgia, serif", "#2a1c10");

  // lettered on the plinth
  ctx.textBaseline = "middle";
  text(touchOnly ? "Tap Play to start" : "Enter to play · H how to play · M sound on/off", W / 2, H - CASE_BASE / 2 + 1, "bold 13px Georgia, serif", "#5e3f24");
  ctx.textBaseline = "alphabetic";
}

function drawHelp() {
  drawMenuRoom();
  text("How to play", W / 2, 92, "bold 32px Georgia, serif", PAPER);
  R(W / 2 - 60, 104, 120, 3, GOLD);
  const steps = [
    ["Bundles of books fall onto the bookcase.", "Slide and turn them so they fit."],
    ["Fill a shelf all the way across to clear it.", "Clear more at once for more points!"],
    ["Every 10 shelves you go up a level,", "and the books fall faster."],
    ["Don't let the books pile up to the top", "of the bookcase, or it's game over."],
  ];
  steps.forEach(([a, b], i) => {
    const y = 130 + i * 74;
    R(40, y, 76, 62, NAVY);
    ctx.strokeStyle = MAPLE;
    ctx.lineWidth = 2;
    ctx.strokeRect(41, y + 1, 74, 60);
    helpIcon(i, 78, y + 31);
    text(a, 134, y + 26, "16px Georgia, serif", PAPER, "left");
    text(b, 134, y + 48, "16px Georgia, serif", PAPER, "left");
  });
  // the controls
  const cy = 432;
  R(40, cy, W - 80, 112, NAVY);
  ctx.strokeStyle = MAPLE;
  ctx.strokeRect(41, cy + 1, W - 82, 110);
  text("CONTROLS", 58, cy + 24, "bold 12px system-ui, sans-serif", GOLD, "left");
  const lines = touchOnly
    ? ["Tap right to turn · tap left to turn back", "Slide left or right to move · swipe up to hold", "Swipe down to drop · hold and drag down: faster"]
    : ["← →  move  ·  ↑ or X  turn  ·  Z  turn back", "↓  faster  ·  Space  drop  ·  C  hold", "P  pause  ·  M  sound on/off"];
  lines.forEach((l, i) => text(l, 58, cy + 52 + i * 22, "15px Georgia, serif", PAPER, "left"));
  drawButtons("help");
}
// The little pictures beside each step, centered on (x, y).
function helpIcon(i, x, y) {
  if (i === 0) {
    drawMini("T", x, y - 4, 14);
    // falling: a few speed lines above
    R(x - 12, y - 26, 2, 6, PAPER);
    R(x - 1, y - 28, 2, 6, PAPER);
    R(x + 10, y - 26, 2, 6, PAPER);
  } else if (i === 1) {
    const order = ["I", "O", "T", "S"];
    order.forEach((t, k) => drawBook(x - 28 + k * 14, y - 7, 14, PIECES[t], 1 + k));
    const a = 0.3 + 0.3 * Math.sin(time * 0.008);
    R(x - 28, y - 7, 56, 14, `rgba(255, 246, 220, ${a})`);
  } else if (i === 2) {
    ctx.fillStyle = GOLD;
    roundRect(x - 26, y - 14, 52, 28, 6);
    ctx.textBaseline = "middle";
    text("LV 2", x, y + 1, "bold 16px system-ui, sans-serif", "#2a1c10");
    ctx.textBaseline = "alphabetic";
  } else {
    // a bookcase stacked to the top
    R(x - 18, y - 24, 36, 48, "#3a2e25");
    const t = ["Z", "L", "J", "S", "O", "I"];
    for (let r = 0; r < 4; r++)
      for (let c = 0; c < 3; c++) if ((r + c) % 4 !== 1 || r === 3) drawBook(x - 18 + c * 12, y - 24 + r * 12, 12, PIECES[t[(r + c) % 6]], 1 + c);
    R(x - 22, y - 26, 44, 2, "#c92a2f");
  }
}

// Game over: the score, and Play again / Menu.
function drawOver() {
  ctx.fillStyle = "rgba(26, 18, 12, 0.5)";
  ctx.fillRect(0, 0, W, H);
  const pw = 320,
    ph = 236,
    px = W / 2 - pw / 2,
    py = H / 2 - 128;
  ctx.fillStyle = "rgba(26, 18, 12, 0.94)";
  roundRect(px, py, pw, ph, 12);
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  drawLogo(W / 2, py + 12, 30);
  text("Shelves full!", W / 2, py + 86, "bold 32px Georgia, serif", PAPER);
  text(`Score: ${score.toLocaleString()} · Shelves: ${lines}`, W / 2, py + 116, "17px Georgia, serif", PAPER);
  if (newBest) text("New best score!", W / 2, py + 142, "bold 16px Georgia, serif", GOLD);
  else text(`Best: ${best.toLocaleString()}`, W / 2, py + 142, "15px Georgia, serif", GOLD);
  // (the buttons fade in once they work: see press)
  ctx.globalAlpha = Math.min(1, Math.max(0.35, (time - overAt) / OVER_WAIT));
  drawButtons("over");
  ctx.globalAlpha = 1;
}

function overlay(title, sub, extra) {
  ctx.fillStyle = "rgba(26, 18, 12, 0.45)";
  ctx.fillRect(0, 0, W, H);
  const widths = [["bold 34px Georgia, serif", title], ["18px Georgia, serif", sub], ["15px Georgia, serif", extra || ""]].map(
    ([font, t]) => ((ctx.font = font), ctx.measureText(t).width)
  );
  const pw = Math.max(...widths) + 56,
    ph = (extra ? 112 : 88) + 50; // + room for the logo
  ctx.fillStyle = "rgba(26, 18, 12, 0.92)";
  roundRect(W / 2 - pw / 2, H / 2 - 104, pw, ph, 12);
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  drawLogo(W / 2, H / 2 - 96, 30);
  text(title, W / 2, H / 2 - 14, "bold 34px Georgia, serif", PAPER);
  text(sub, W / 2, H / 2 + 18, "18px Georgia, serif", GOLD);
  if (extra) text(extra, W / 2, H / 2 + 44, "15px Georgia, serif", PAPER);
}

function draw() {
  const st = state === "settings" ? settingsFrom : state;
  drawScreen(st);
  if (st !== "over") drawSettingsButton();
  if (state === "settings") drawSettings();
}
// A screen (st: which), without the settings gear or panel.
function drawScreen(st) {
  if (st === "ready") return drawStartPage();
  if (st === "help") return drawHelp();
  drawRoom();
  drawBoard();
  drawPanel();

  for (const p of particles) {
    ctx.globalAlpha = Math.max(0, p.life / 800);
    R(p.x, p.y, p.size, p.size * 0.75, p.color);
  }
  for (const p of popups) {
    ctx.globalAlpha = Math.max(0, Math.min(1, p.life / 400));
    ctx.font = "bold 20px Georgia, serif";
    const tw = ctx.measureText(p.text).width;
    ctx.fillStyle = "rgba(20, 14, 10, 0.8)";
    roundRect(p.x - tw / 2 - 10, p.y - 22, tw + 20, 30, 8);
    text(p.text, p.x, p.y, "bold 20px Georgia, serif", PAPER);
  }
  ctx.globalAlpha = 1;

  if (st === "paused" && state !== "settings")
    overlay("Shh… paused", touchOnly ? "Tap to keep shelving" : "Press P to keep shelving");
  if (st === "over") drawOver();
}

// ---------- Main loop ----------
let last = performance.now();
function frame(now) {
  const dt = Math.min(now - last, 50); // clamp so tab-switching doesn't skip ahead
  last = now;
  update(dt);
  draw();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// ---------- Input ----------
// Keyboard, touch buttons and taps all go through actionDown / actionUp.
function actionDown(a) {
  if (a in held) held[a] = true;
  if (state !== "playing" || clearing) {
    if (a === "left" || a === "right") moveDir = a === "left" ? -1 : 1;
    return;
  }
  switch (a) {
    case "left":
    case "right":
      moveDir = a === "left" ? -1 : 1;
      dasTimer = arrTimer = 0;
      shift(moveDir);
      break;
    case "cw":
      rotate(1);
      break;
    case "ccw":
      rotate(-1);
      break;
    case "drop":
      hardDrop();
      break;
    case "hold":
      holdPiece();
      break;
  }
}

function actionUp(a) {
  if (a in held) held[a] = false;
  if (a === "left" || a === "right") {
    moveDir = held.left ? -1 : held.right ? 1 : 0;
    dasTimer = arrTimer = 0;
  }
}

const KEYS = {
  ArrowLeft: "left", KeyA: "left",
  ArrowRight: "right", KeyD: "right",
  ArrowDown: "down", KeyS: "down",
  ArrowUp: "cw", KeyX: "cw", KeyW: "cw",
  KeyZ: "ccw",
  Space: "drop",
  KeyC: "hold", ShiftLeft: "hold", ShiftRight: "hold",
};

function togglePause() {
  if (state === "playing") state = "paused";
  else if (state === "paused") state = "playing";
}

document.addEventListener("keydown", (e) => {
  if (e.code === "KeyM") return toggleMute();
  if (buttons()) return menuKey(e);
  if (e.code === "KeyP" || e.code === "Escape") return togglePause();
  const a = KEYS[e.code];
  if (!a) return;
  e.preventDefault();
  if (!e.repeat) actionDown(a);
});
document.addEventListener("keyup", (e) => {
  const a = KEYS[e.code];
  if (a) actionUp(a);
});

// On a screen with buttons: arrows pick one, Enter or Space presses it, Esc goes back.
function menuKey(e) {
  const list = buttons();
  const step = { ArrowLeft: -1, ArrowUp: -1, KeyA: -1, KeyW: -1, ArrowRight: 1, ArrowDown: 1, KeyD: 1, KeyS: 1 }[e.code];
  const go = e.code === "Enter" || e.code === "Space";
  if (step || go) e.preventDefault();
  if (e.repeat) return;
  if (step) {
    sel = (sel + step + list.length) % list.length;
    sfx.move();
  } else if (go) press(list[sel]);
  else if (e.code === "Escape" && state === "settings") closeSettings();
  else if (e.code === "Escape" && state !== "ready") openStart();
  else if (e.code === "KeyH" && state === "ready") openHelp();
}

// Where on the canvas (in its own pixels) a pointer is, and which button it's on (-1: none).
function toCanvas(e) {
  const r = canvas.getBoundingClientRect();
  return [((e.clientX - r.left) * W) / r.width, ((e.clientY - r.top) * H) / r.height];
}
function buttonAt(list, [x, y]) {
  return list.findIndex((b) => x >= b.x && x <= b.x + b.w && y >= b.y - 2 && y <= b.y + b.h);
}

// Playing with a finger (or a mouse) on the game itself:
//   tap the right half: turn the bundle clockwise; tap the left half: turn it back
//   slide left or right: move it, a column for each CELL the finger travels
//   swipe down (quickly): hard drop
//   swipe up: hold the bundle (or swap it with the one held)
//   hold, then drag down: soft drop, for as long as the finger stays down
// Which one it is gets settled by the first way the finger goes far enough (GESTURE_SLOP);
// a slide stays a slide and a drag down stays a drop until the finger lifts.
const GESTURE_SLOP = 12, // canvas px a finger can wander and still be a tap
  TAP_MS = 300, // longer than this, and it isn't a tap
  SWIPE_MS = 220, // a swipe down this quick (from touching to lifting) is a hard drop…
  SWIPE_MIN = 40, // …if it went at least this far down
  SOFT_HOLD_MS = 180; // a drag down that starts later than this is a soft drop
let gesture = null; // { id, x0, y0, at, ax (where the next column's move counts from), mode }

// On a screen with buttons a tap presses one; paused, a tap resumes; playing, it starts a gesture.
canvas.addEventListener("pointerdown", (e) => {
  e.preventDefault();
  if (settingsShown() && buttonAt([settingsBtn()], toCanvas(e)) === 0) {
    sfx.click();
    return openSettings();
  }
  const list = buttons();
  if (list) {
    const i = buttonAt(list, toCanvas(e));
    if (i >= 0) {
      sel = i;
      press(list[i]);
    }
    return;
  }
  if (state === "paused") return togglePause();
  if (state !== "playing" || gesture) return; // (one finger at a time)
  const [x, y] = toCanvas(e);
  gesture = { id: e.pointerId, x0: x, y0: y, at: performance.now(), ax: x, mode: null };
  try {
    canvas.setPointerCapture(e.pointerId); // (keeps following a finger that slides off the game)
  } catch {}
});
canvas.addEventListener("pointermove", (e) => {
  // a mouse over a button picks it (and shows the hand)
  const list = buttons();
  const i = list ? buttonAt(list, toCanvas(e)) : -1;
  if (i >= 0 && e.pointerType === "mouse") sel = i;
  const onGear = settingsShown() && buttonAt([settingsBtn()], toCanvas(e)) === 0;
  canvas.style.cursor = i >= 0 || onGear ? "pointer" : "";

  const g = gesture;
  if (!g || e.pointerId !== g.id) return;
  if (state !== "playing") return endGesture();
  const [x, y] = toCanvas(e),
    dx = x - g.x0,
    dy = y - g.y0;
  if (!g.mode) {
    if (Math.abs(dx) >= GESTURE_SLOP && Math.abs(dx) > Math.abs(dy)) g.mode = "slide";
    else if (dy >= GESTURE_SLOP && dy > Math.abs(dx)) g.mode = "down";
    else if (-dy >= GESTURE_SLOP && -dy > Math.abs(dx)) g.mode = "up";
    else return;
  }
  if (g.mode === "slide") {
    // a column for each cell's width the finger has gone since the last one
    while (Math.abs(x - g.ax) >= CELL) {
      const dir = Math.sign(x - g.ax);
      g.ax += dir * CELL;
      if (!clearing) shift(dir);
    }
  } else if (g.mode === "up") {
    // held as soon as it's gone far enough (once per swipe)
    if (!g.done && -dy >= SWIPE_MIN && !clearing) {
      g.done = true;
      holdPiece();
    }
  } else if (g.mode === "down" && !held.down && performance.now() - g.at > SOFT_HOLD_MS) {
    held.down = true; // soft drop (until the finger lifts: see endGesture)
  }
});
canvas.addEventListener("pointerup", (e) => {
  const g = gesture;
  if (!g || e.pointerId !== g.id) return;
  const [x, y] = toCanvas(e),
    ms = performance.now() - g.at;
  endGesture();
  if (state !== "playing" || clearing) return;
  if (!g.mode && ms < TAP_MS) rotate(x >= W / 2 ? 1 : -1); // a tap: which half of the screen?
  else if (g.mode === "down" && ms < SWIPE_MS && y - g.y0 >= SWIPE_MIN) hardDrop();
});
canvas.addEventListener("pointercancel", (e) => {
  if (gesture && e.pointerId === gesture.id) endGesture();
});
function endGesture() {
  if (gesture && gesture.mode === "down") held.down = false;
  gesture = null;
}

document.addEventListener("visibilitychange", () => {
  if (document.hidden && state === "playing") state = "paused";
});
