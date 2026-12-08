// Shelf Stack: a falling-books puzzle set in the library.
// Fill a whole shelf (row) with books to clear it.

// ---------- Setup ----------
const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const W = canvas.width,
  H = canvas.height;
// Full screen (a phone held upright): the game takes over the whole screen like an app, the
// same way Dewey Dash does. Everything is still laid out in the W × H area, which sits in the
// middle; the canvas is TOP taller above and below it to match the screen's shape (the room, or
// the start page's bookcase, carries on into it).
let TOP = 0;
// RES: the canvas has RES pixels for every layout pixel, so the game stays sharp on any screen.
let RES = 1;

// ---------- Tunables (units: px and ms) ----------
const COLS = 10;
let ROWS = 20; // (fewer on a short phone screen: see layoutGame)
// Two layouts for the game (layoutGame picks one):
//   desktop: the bookcase on the left, and a panel down the right (the logo, Next, Hold and the
//     scores), past a red column;
//   full screen (a phone held upright): a header across the top of the screen (beside the
//     settings gear): a sign with the logo and the scores; the bookcase centred
//     under it, as wide as it can be (about a block's margin each side of it); and under that, up
//     to four blocks of floor, with the top of a book cart (as wide as the screen) coming up from
//     the bottom of it: the next bundle stands on it on the left, and the one on hold on the right. A shorter screen gives up floor first, down to what
//     the cart needs, then shelves (rows), down to MIN_ROWS, and only then gets
//     smaller blocks.
let SIDE = true, // the desktop layout?
  CELL = 28,
  BX = 30,
  BY = 64; // the board's top left
const PX = 346,
  PW = 150; // the side panel
const HEAD_H = 68,
  HEAD_GAP = 8, // from the header to the bookcase's frame
  FRAME = 12, // the bookcase's frame
  FLOOR_CELLS = 4, // the floor under the bookcase, in blocks, at most (full screen)
  CART_SHOW = 58, // the book cart (full screen): how much of it shows above the screen's bottom…
  CART_CELL = 30, // …and how big the next bundle's blocks are on it
  FLOOR_MIN = CART_SHOW + 2 * CART_CELL + 14, // the least floor, in px: room for the cart and the bundle
  MIN_ROWS = 14, // the fewest shelves the bookcase has (full screen)
  SIDE_CELLS = 1; // the margin each side of the bookcase, in blocks, frame and all (full screen)
let HEAD_Y = 8; // the header's top (full screen)
function layoutGame() {
  SIDE = !tallNow;
  if (SIDE) {
    CELL = 28;
    ROWS = 20;
    BX = 30;
    BY = 64;
    return fitBoard();
  }
  const screenH = H + 2 * TOP, // (the whole screen, in layout px)
    above = 8 + HEAD_H + HEAD_GAP + FRAME; // the screen's top to the board's
  const room = screenH - above - FRAME - FLOOR_MIN; // (the height the shelves can have)
  CELL = Math.floor(Math.min(W / (COLS + 2 * SIDE_CELLS), room / MIN_ROWS));
  ROWS = Math.min(20, Math.floor(room / CELL));
  // the floor takes what height is left, up to FLOOR_CELLS blocks (or FLOOR_MIN, if that's more);
  // any more is split half above the header, half on the floor
  const left = screenH - above - ROWS * CELL - FRAME,
    spare = Math.max(0, left - Math.max(FLOOR_MIN, FLOOR_CELLS * CELL));
  HEAD_Y = -TOP + 8 + Math.floor(spare / 2);
  BX = Math.round((W - COLS * CELL) / 2);
  BY = HEAD_Y + HEAD_H + HEAD_GAP + FRAME;
  fitBoard();
}
// Give the board ROWS shelves, adding or taking them away at the top (the screen turned during a
// game, say), and keep the falling bundle where it was on the shelves below.
function fitBoard() {
  if (!board) return;
  const d = ROWS - board.length;
  if (!d) return;
  if (d > 0) for (let i = 0; i < d; i++) board.unshift(Array(COLS).fill(null));
  else board.splice(0, -d);
  if (piece) piece.y += d;
  clearingRows = clearingRows.map((r) => r + d).filter((r) => r >= 0);
}
const SIGN_X = 56,
  SIGN_W = W - 8 - SIGN_X;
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
let state = "ready"; // ready (the start page) | help | countdown | playing | paused | over | settings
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
  // the screen it started from fades away over the game's (see drawFade), then a countdown
  fadeFrom(FADE_MS);
  state = "countdown";
  countAt = time + FADE_MS * 0.6;
  countShown = -1;
  canvas.style.cursor = "";
  spawnNext(); // (the first bundle waits at the top through the countdown)
}

// ---------- Into the game: a fade, then 3, 2, 1, Go! ----------
const FADE_MS = 450,
  COUNT_MS = 650, // each number of the countdown
  GO_MS = 600; // "Go!", once play has begun
let fade = null, // { img (the screen as it was), at, ms }
  countAt = 0, // when the countdown's 3 shows
  countShown = -1, // which of its numbers has shown (and ticked)
  goAt = -Infinity; // when play began
// Fade from what's on the screen now: a copy of the canvas, drawn over each frame, fading out.
function fadeFrom(ms) {
  const img = document.createElement("canvas");
  img.width = canvas.width;
  img.height = canvas.height;
  img.getContext("2d").drawImage(canvas, 0, 0);
  fade = { img, at: time, ms };
}
function drawFade() {
  if (!fade) return;
  const t = (time - fade.at) / fade.ms;
  if (t >= 1 || fade.img.width !== canvas.width || fade.img.height !== canvas.height) return (fade = null);
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1 - t * t * (3 - 2 * t); // (eased)
  ctx.drawImage(fade.img, 0, 0);
  ctx.restore();
}
function updateCountdown() {
  const n = Math.floor((time - countAt) / COUNT_MS); // 0, 1, 2: showing 3, 2, 1
  if (n >= 3) {
    state = "playing";
    goAt = time;
    sfx.start();
    return;
  }
  if (n >= 0 && n !== countShown) {
    countShown = n;
    sfx.tick();
  }
}
// The countdown's number (or "Go!"), big over the middle of the bookcase: each one pops in and
// settles, then fades as the next comes.
function drawCountdown() {
  let label, t;
  if (state === "countdown") {
    const into = time - countAt;
    if (into < 0) return;
    label = String(3 - Math.floor(into / COUNT_MS));
    t = (into % COUNT_MS) / COUNT_MS;
  } else if (time - goAt < GO_MS) {
    label = "Go!";
    t = (time - goAt) / GO_MS;
  } else return;
  const cx = BX + (COLS * CELL) / 2,
    cy = BY + (ROWS * CELL) / 2,
    pop = 1 + 0.35 * Math.max(0, 1 - t * 4), // (big, then settling)
    size = Math.round(Math.min(COLS * CELL * 0.42, 130) * pop);
  ctx.save();
  ctx.globalAlpha = t < 0.7 ? 1 : 1 - (t - 0.7) / 0.3;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `bold ${size}px Georgia, serif`;
  ctx.lineJoin = "round";
  ctx.lineWidth = Math.max(4, size / 10);
  ctx.strokeStyle = "rgba(26, 18, 12, 0.85)";
  ctx.strokeText(label, cx, cy);
  ctx.fillStyle = label === "Go!" ? GOLD : PAPER;
  ctx.fillText(label, cx, cy);
  ctx.restore();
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
  if (state === "countdown") updateCountdown();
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
  tick: () => tone(880, 880, 0.07, "sine", 0.1), // (the countdown)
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
  R(0, -TOP, W, H + 2 * TOP, "#8b919a");
  if (SIDE) {
    // red column between the bookcase and the panel
    R(326, -TOP, 14, H + TOP - 8, "#c62a2f");
    R(336, -TOP, 4, H + TOP - 8, "#a31f24");
  }
  // carpet (in full screen, the floor the bookcase stands on)
  const floor = SIDE ? H - 8 : BY + ROWS * CELL + FRAME - 6;
  R(0, floor, W, H + TOP - floor, "#c3b493");
}
// Cover the whole screen (in full screen, that reaches past the layout, above and below).
function fillScreen(color) {
  ctx.fillStyle = color;
  ctx.fillRect(0, -TOP, W, H + 2 * TOP);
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

// A navy box with a maple edge, and its title (if any) in its top left.
function panelBox(x, y, w, h, title) {
  R(x, y, w, h, NAVY);
  ctx.strokeStyle = MAPLE;
  ctx.lineWidth = 2;
  ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
  if (title) text(title, x + 10, y + 18, "bold 11px system-ui, sans-serif", GOLD, "left");
}

// Desktop: the panel down the right, under the logo's sign: Next (just the one coming), Hold,
// then the scores.
function drawSidePanel() {
  R(PX, BY - 12, PW, 52, NAVY);
  ctx.strokeStyle = MAPLE;
  ctx.lineWidth = 2;
  ctx.strokeRect(PX + 1, BY - 11, PW - 2, 50);
  drawLogoWords(PX + PW / 2, BY + 14, 21, 9);

  panelBox(PX, BY + 52, PW, 82, "NEXT");
  if (queue.length && state !== "ready") drawMini(queue[0], PX + PW / 2, BY + 52 + 50, 16);

  panelBox(PX, BY + 146, PW, 82, touchOnly ? "HOLD" : "HOLD  (C)");
  if (holdType && state !== "ready") {
    ctx.globalAlpha = holdUsed ? 0.35 : 1;
    drawMini(holdType, PX + PW / 2, BY + 146 + 50, 16);
    ctx.globalAlpha = 1;
  }

  const sy = BY + 240;
  panelBox(PX, sy, PW, ROWS * CELL - 240, "");
  const rows = [
    ["SCORE", score ?? 0],
    ["SHELVES", lines ?? 0],
    ["LEVEL", level ?? 1],
    ["BEST", Math.max(best, score ?? 0)],
  ];
  rows.forEach(([label, value], i) => {
    const y = sy + 34 + i * 76;
    text(label, PX + 14, y, "bold 12px system-ui, sans-serif", GOLD, "left");
    text(String(value), PX + 14, y + 28, "bold 24px Georgia, serif", PAPER, "left");
  });
}

// Full screen: the header (a sign with the logo and the scores), and the book cart under the
// bookcase, with the next bundle and the one on hold on it.
function drawPanel() {
  if (SIDE) return drawSidePanel();
  const playing = state !== "ready";

  // the sign: the logo on the left, the scores in a row beside it (no level: no room to spare)
  panelBox(SIGN_X, HEAD_Y, SIGN_W, HEAD_H, "");
  drawLogoWords(SIGN_X + 58, HEAD_Y + HEAD_H / 2, 25, 10);
  const stats = [
    ["SCORE", score ?? 0],
    ["SHELVES", lines ?? 0],
    ["BEST", Math.max(best, score ?? 0)],
  ];
  const sx = SIGN_X + 118,
    colW = (SIGN_W - 118 - 6) / stats.length;
  stats.forEach(([label, value], i) => {
    const cx = sx + colW * (i + 0.5);
    text(label, cx, HEAD_Y + 23, "bold 12px system-ui, sans-serif", GOLD);
    // (a long number shrinks to fit its column)
    const str = Number(value).toLocaleString();
    let size = 27;
    ctx.font = `bold ${size}px Georgia, serif`;
    while (size > 12 && ctx.measureText(str).width > colW - 6) ctx.font = `bold ${--size}px Georgia, serif`;
    text(str, cx, HEAD_Y + 55, ctx.font, PAPER);
  });

  drawCart(playing && queue.length ? queue[0] : null, playing ? holdType : null);
}

// The top of a book cart, rolled up from below the screen and as wide as it: a library book truck
// as in Dewey Dash (red powder-coated steel, an end panel at each side with a handle loop rising
// above the top shelf, and a shelf of books under the top one, running off the bottom of the
// screen). On the top shelf stand the next bundle (left) and the one on hold (right, faded once
// it's been used this turn), each over a card taped to the shelf's front: NEXT and ON HOLD.
const CART = { body: "#a3182b", shade: "#6e0f1c", light: "#cf4a5e" };
function drawCart(next, held) {
  const s = 1.6, // (Dewey Dash's cart, scaled up)
    c = CART,
    x = 4,
    w = W - 8,
    top = H + TOP - CART_SHOW, // the top shelf
    floorY = top + 72 * s, // (where the cart would stand, well below the screen)
    pw = 13 * s, // the end panels
    lip = 5 * s,
    bottom = floorY - 13 * s,
    mid = top + (bottom - top) * 0.48, // the shelf under the top one
    inX = x + pw - 2 * s,
    inW = w - 2 * pw + 4 * s,
    rise = 16 * s;
  R(inX, top, inW, bottom - top + lip, c.shade); // the middle divider, behind the books
  // the books on the shelf under the top one, packed in (the same every time)
  const rnd = seeded(29),
    room = mid - top - lip - 3 * s;
  for (let bx = inX + 3 * s; bx < inX + inW - 9 * s; ) {
    const bw = (6 + rnd() * 6) * s,
      bh = room * (0.68 + rnd() * 0.32),
      p = PIECES[TYPES[Math.floor(rnd() * TYPES.length)]];
    R(bx, mid - bh, bw, bh, p.color);
    R(bx, mid - bh, Math.max(2, bw * 0.2), bh, p.dark);
    R(bx + s, mid - bh + 3 * s, bw - 2 * s, 1.5 * s, GOLD);
    bx += bw + s;
  }
  R(inX, mid, inW, lip, c.body); // its lip
  R(inX, mid, inW, 1.5 * s, c.light);
  // the end panels, each with its handle loop: a rounded tube standing up above the top shelf
  for (const px of [x, x + w - pw]) {
    R(px, top, pw, H + TOP - top, c.body);
    R(px + 1.5 * s, top + 4 * s, 2 * s, H + TOP - top, c.light);
    R(px + pw - 2 * s, top, 2 * s, H + TOP - top, c.shade);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    for (const [color, lw, dx] of [[c.body, 4 * s, 0], [c.light, 1.2 * s, -0.8 * s]]) {
      ctx.strokeStyle = color;
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.moveTo(px + 2 * s + dx, top);
      ctx.lineTo(px + 2 * s + dx, top - rise + pw / 2);
      ctx.arc(px + pw / 2, top - rise + pw / 2, pw / 2 - 2 * s - dx, Math.PI, 0);
      ctx.lineTo(px + pw - 2 * s, top);
      ctx.stroke();
    }
    ctx.lineCap = "butt";
    ctx.lineJoin = "miter";
  }
  // the top shelf
  R(inX - 2 * s, top, inW + 4 * s, 6 * s, c.body);
  R(inX - 2 * s, top, inW + 4 * s, 1.5 * s, c.light);
  R(inX - 2 * s, top + 6 * s, inW + 4 * s, 1.5 * s, c.shade);
  // the two spots on the top shelf: each a card, and a bundle standing over it
  const spot = (cx, label, type, alpha) => {
    ctx.font = "bold 13px system-ui, sans-serif";
    const cw = ctx.measureText(label).width + 22,
      ch = 24,
      x0 = cx - cw / 2,
      y0 = top + 4 * s;
    R(x0 + 2, y0 + 2, cw, ch, "rgba(0, 0, 0, 0.3)");
    R(x0, y0, cw, ch, "#fbf6e9");
    R(cx - 10, y0 - 3, 20, 7, "rgba(240, 230, 190, 0.85)"); // (the tape)
    ctx.textBaseline = "middle";
    text(label, cx, y0 + ch / 2 + 2, "bold 13px system-ui, sans-serif", "#2a1c10");
    ctx.textBaseline = "alphabetic";
    if (!type) return;
    const rows = PIECES[type].m.filter((row) => row.some(Boolean)).length;
    ctx.globalAlpha = alpha;
    drawMini(type, cx, top - (rows * CART_CELL) / 2, CART_CELL);
    ctx.globalAlpha = 1;
  };
  const off = Math.round(inW / 4);
  spot(W / 2 - off, "NEXT", next, 1);
  spot(W / 2 + off, "ON HOLD", held, holdUsed ? 0.4 : 1);
}

// ---------- Start page, How to play, and buttons ----------
// The start page is a big bookcase: the logo, the settings gear, Play and How to play each sit
// on a shelf, with books filling in around them (see drawStartPage).

// Each screen's buttons (null: a screen without any). Ones with `primary` are gold; a `toggle`
// is drawn as a switch, on or off. (The settings gear isn't one of them: see settingsBtn.)
function buttons(st = state) {
  if (st === "settings")
    return [
      { x: W / 2 - 120, y: SET_Y + 88, w: 240, h: 50, label: "Sound", toggle: () => !muted, act: toggleMute },
      // From a paused game, Quit game takes Reset progress's place (resetting then would wipe the
      // best score the game may be about to beat).
      settingsFrom === "paused" || settingsFrom === "countdown"
        ? { x: W / 2 - 130, y: SET_Y + 152, w: 260, h: 44, label: "Quit game", act: quitGame }
        : { x: W / 2 - 130, y: SET_Y + 152, w: 260, h: 44, label: "Reset progress", reset: true, act: pressReset },
      { x: W / 2 - 80, y: SET_Y + 214, w: 160, h: 46, label: "Done", act: closeSettings, primary: true },
    ];
  if (st === "ready")
    return [
      // two books lying on their shelves, each on another book (see START_BOOKS)
      { x: W / 2 - 142, y: SHELVES[1] - 82, w: 284, h: 66, label: "Play", act: startGame, book: PIECES.O, bands: "#8a6510" },
      { x: W / 2 - 120, y: SHELVES[2] - 68, w: 240, h: 52, label: "How to play", act: openHelp, book: PIECES.I, bands: GOLD },
    ];
  if (st === "help")
    return [
      { x: W / 2 - 150, y: 568, w: 140, h: 46, label: "Back", act: openStart },
      { x: W / 2 + 10, y: 568, w: 140, h: 46, label: "Play", act: startGame, primary: true },
    ];
  if (st === "paused")
    return [
      // two books lying on the pause bookcase's shelves (see drawPaused)
      { x: W / 2 - 104, y: PAUSE_SHELVES[1] - 58, w: 208, h: 56, label: "Resume", act: togglePause, book: PIECES.O, bands: "#8a6510" },
      { x: W / 2 - 84, y: PAUSE_SHELVES[2] - 48, w: 168, h: 46, label: "Quit", act: quitGame, book: PIECES.Z, bands: GOLD },
    ];
  if (st === "over")
    return [
      // two books lying on the game-over bookcase's shelves (see drawOver)
      { x: W / 2 - 112, y: OVER_SHELVES[2] - 58, w: 224, h: 56, label: "Play again", act: startGame, book: PIECES.O, bands: "#8a6510" },
      { x: W / 2 - 84, y: OVER_SHELVES[3] - 48, w: 168, h: 46, label: "Menu", act: openStart, book: PIECES.I, bands: GOLD },
    ];
  return null;
}
// Back to the start page (quitting, Menu after a game, or Back from How to play): the screen it
// left fades away over it, as going into a game does (see fadeFrom).
function openStart() {
  fadeFrom(FADE_MS);
  state = "ready";
  sel = 0;
}
// Quit the game being played and go back to the start page (a score that beats the best still
// counts as the best).
function quitGame() {
  endGesture();
  held.left = held.right = held.down = false;
  moveDir = 0;
  if (score > best) {
    best = score;
    safeSet("shelf-best", best);
  }
  openStart();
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

// A button drawn as a book lying on its side: its spine faces out, with two bands at each end and
// a cream label in the middle. Picked, it has a ring around it (it doesn't lift: it's resting on
// the book under it).
function drawBookButton(b, picked) {
  const { x, y, w, h, book: p } = b,
    big = h >= 60,
    top = big ? 5 : 4,
    bottom = big ? 6 : 5;
  ctx.fillStyle = "rgba(0, 0, 0, 0.45)";
  roundRect(x, y + (big ? 6 : 4), w, h, 6);
  ctx.fillStyle = p.color;
  roundRect(x, y, w, h, 6);
  R(x + 3, y, w - 6, top, p.light);
  R(x + 2, y + h - bottom, w - 4, bottom, p.dark);
  // the bands
  const bw = big ? 4 : 3,
    bgap = big ? 7 : 6,
    bh = big ? 40 : 30,
    by = y + top + (h - top - bottom - bh) / 2,
    pad = big ? 14 : 12;
  for (const bx of [x + pad, x + pad + bgap, x + w - pad - bw, x + w - pad - bw - bgap]) R(bx, by, bw, bh, b.bands);
  // the label
  const font = `bold ${big ? 26 : 17}px Georgia, serif`;
  ctx.font = font;
  const lw = ctx.measureText(b.label).width + (big ? 60 : 32),
    lh = big ? 42 : 30,
    cy = y + top + (h - top - bottom) / 2;
  ctx.fillStyle = "#fbf6e9";
  roundRect(x + w / 2 - lw / 2, cy - lh / 2, lw, lh, 4);
  ctx.textBaseline = "middle";
  text(b.label, x + w / 2, cy + 1, font, "#2a1c10");
  ctx.textBaseline = "alphabetic";
  if (picked) {
    ctx.strokeStyle = PAPER;
    ctx.lineWidth = 3;
    ctx.fillStyle = "transparent";
    roundRect(x - 6 + 1.5, y - 6 + 1.5, w + 12 - 3, h + 14 - 3, 10); // (just its outline)
    ctx.stroke();
  }
}

function drawButton(b, picked) {
  if (b.toggle) return drawToggle(b, picked);
  if (b.reset) return drawResetButton(b, picked);
  if (b.book) return drawBookButton(b, picked);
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
const SET_Y = H / 2 - 150; // the Settings card's top
// A gear in the top left corner (on every screen but game over: on the start page it sits on the
// top shelf) opens Settings over whatever is showing; opened during a game, it pauses it. Done (or
// Esc) goes back.
function settingsBtn() {
  const st = state === "settings" ? settingsFrom : state;
  return st === "ready" ? { x: GEAR_X, y: -TOP + CASE_SIDE + 8, w: 40, h: 40 } : { x: 8, y: SIDE ? 8 : HEAD_Y, w: 40, h: 40 };
}
function settingsShown() {
  return state !== "over" && state !== "settings";
}
function openSettings() {
  settingsFrom = state === "playing" ? "paused" : state;
  resetArmedAt = -Infinity;
  endGesture();
  held.left = held.right = held.down = false;
  moveDir = 0;
  state = "settings";
  sel = 0;
}
function closeSettings() {
  state = settingsFrom;
  if (state === "countdown") {
    countAt = time + 200; // (back from Settings: count down from the top again)
    countShown = -1;
  }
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
  fillScreen("rgba(26, 18, 12, 0.55)");
  const pw = 320,
    ph = 292,
    px = W / 2 - pw / 2,
    py = SET_Y;
  ctx.fillStyle = "rgba(26, 18, 12, 0.95)";
  roundRect(px, py, pw, ph, 12);
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  text("Settings", W / 2, py + 48, "bold 28px Georgia, serif", PAPER);
  R(W / 2 - 44, py + 60, 88, 3, GOLD);
  drawButtons();
}
// Reset progress (the best score): as in Dewey Dash, the first press arms it (the button turns red
// and asks again) and a second press within a few seconds erases. (Two presses rather than a
// hold, so it works the same with a mouse, a finger or the keys.)
const RESET_CONFIRM_MS = 3500;
let resetArmedAt = -Infinity,
  resetDoneAt = -Infinity; // (shows "Progress reset" for a moment)
function pressReset() {
  const now = performance.now();
  if (now - resetArmedAt > RESET_CONFIRM_MS) {
    resetArmedAt = now;
    return;
  }
  resetArmedAt = -Infinity;
  resetDoneAt = now;
  best = 0;
  newBest = false;
  safeSet("shelf-best", 0);
}
function drawResetButton(b, picked) {
  const now = performance.now(),
    armed = now - resetArmedAt < RESET_CONFIRM_MS,
    done = now - resetDoneAt < 2500,
    red = "#c92a2f";
  ctx.fillStyle = armed ? red : "rgba(201, 42, 47, 0.14)";
  roundRect(b.x, b.y, b.w, b.h, 10);
  ctx.strokeStyle = red;
  ctx.lineWidth = 2;
  ctx.stroke();
  if (picked) {
    ctx.strokeStyle = PAPER;
    ctx.lineWidth = 3;
    ctx.fillStyle = "transparent";
    roundRect(b.x - 5, b.y - 5, b.w + 10, b.h + 10, 13); // (just its outline)
    ctx.stroke();
  }
  ctx.textBaseline = "middle";
  const label = done ? "Progress reset ✓" : armed ? "Press again to erase your best score" : b.label;
  text(label, b.x + b.w / 2, b.y + b.h / 2 + 1, `bold ${armed ? 14 : 17}px Georgia, serif`, armed ? PAPER : "#f0a0a0");
  ctx.textBaseline = "alphabetic";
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
  R(0, -TOP, W, H + 2 * TOP, "#8b919a");
  R(0, H - 8, W, 8 + TOP, "#c3b493");
  ctx.fillStyle = "rgba(26, 18, 12, 0.55)";
  ctx.fillRect(0, -TOP, W, H + TOP - 8);
}

// Is this a touch screen with no mouse? (The words then talk about tapping, not keys.)
const touchOnly = window.matchMedia && matchMedia("(hover: none)").matches;

// The start page's bookcase: its frame, and the tops of its shelves (the last one, its floor).
// In full screen the bookcase runs the whole height of the screen, so its shelves are taller.
const CASE_SIDE = 18, // the frame's sides and top
  CASE_BASE = 34, // the plinth along the bottom (the hint is lettered on it)
  BOARD = 12; // a shelf's thickness
// Four shelves: the logo; Play; How to play; the best score. (Set by layoutStart.)
let SHELVES = [],
  START_BOOKS = [],
  BOOK_TALL = 100; // the tallest a book on them stands (set by layoutStart, from the shelves' height)

// The books on the shelves, made once for each layout (a seeded shuffle, so they're the same
// every time). Each is upright, or lying flat (`lying`).
function seeded(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
// A group of n upright books on a shelf (base: its top), from x rightwards (or, given a negative
// n, ending at x), each three quarters to all of BOOK_TALL, so they're in step with the shelves
// and the button books. They're all short of the shelf above, and the groups leave gaps between
// them, so the back of the bookcase shows.
function bookGroup(x, base, n, seed) {
  const rnd = seeded(seed),
    out = [];
  let at = 0;
  for (let i = 0; i < Math.abs(n); i++) {
    const h = BOOK_TALL * (0.75 + rnd() * 0.25),
      w = Math.round(h * (0.2 + rnd() * 0.07));
    out.push({ x: at, y: base, w, h, p: PIECES[TYPES[Math.floor(rnd() * TYPES.length)]], band: rnd() < 0.5 });
    at += w + 1;
  }
  const dx = n < 0 ? x - (at - 1) : x;
  for (const b of out) b.x += dx;
  return out;
}
// A pile of n books lying flat, centred on cx.
function bookPile(cx, base, n, seed) {
  const rnd = seeded(seed),
    out = [];
  let y = base;
  for (let i = 0; i < n; i++) {
    const w = BOOK_TALL * (0.8 + rnd() * 0.15),
      h = Math.round(BOOK_TALL * (0.16 + rnd() * 0.05));
    out.push({ lying: true, x: cx - w / 2 + (rnd() - 0.5) * 6, y, w, h, p: PIECES[TYPES[Math.floor(rnd() * TYPES.length)]] });
    y -= h;
  }
  return out;
}
const L0 = CASE_SIDE + 8, // the inside's left and right, less a little room
  R0 = W - CASE_SIDE - 8;
const GEAR_X = CASE_SIDE + 8; // the settings gear: in the top shelf's top left corner
function layoutStart() {
  const room = (H + 2 * TOP - CASE_SIDE - CASE_BASE - 3 * BOARD) / 4; // (each shelf's height inside)
  SHELVES = [0, 1, 2, 3].map((i) => -TOP + CASE_SIDE + (i + 1) * room + i * BOARD);
  const [s0, s1, s2, s3] = SHELVES;
  // (a bigger screen's taller shelves get taller books, but not towers)
  BOOK_TALL = Math.min(room * 0.84, 125);
  START_BOOKS = [
    // the logo's shelf: a few books past the logo
    ...bookGroup(R0 - 4, s0, -4, 81),
    // Play's shelf: a few either side, and the red book Play lies on
    ...bookGroup(W / 2 - 154, s1, -3, 62),
    ...bookGroup(W / 2 + 160, s1, 3, 65),
    { lying: true, x: W / 2 - 152, y: s1, w: 304, h: 16, p: PIECES.Z },
    // How to play's shelf, the same with a green one
    ...bookGroup(L0 + 4, s2, 3, 66),
    ...bookGroup(R0, s2, -2, 67),
    { lying: true, x: W / 2 - 130, y: s2, w: 260, h: 16, p: PIECES.S },
    // the bottom shelf: the best score stands in the middle
    ...bookPile(L0 + 62, s3, 3, 73),
    ...bookGroup(W / 2 + 86, s3, 4, 69),
  ];
}
function drawShelfBook(b) {
  const { p } = b;
  if (b.lying) {
    // lying flat: the spine faces out, with a gold band near each end
    R(b.x, b.y - b.h, b.w, b.h, p.color);
    R(b.x, b.y - b.h, b.w, 2, p.light);
    R(b.x, b.y - 2, b.w, 2, p.dark);
    R(b.x + 8, b.y - b.h + 3, 3, b.h - 6, GOLD);
    R(b.x + b.w - 11, b.y - b.h + 3, 3, b.h - 6, GOLD);
    return;
  }
  const top = b.y - b.h;
  R(b.x, top, b.w, b.h, p.color);
  R(b.x, top, Math.max(2, b.w * 0.22), b.h, p.dark); // shade down one side
  R(b.x + b.w - 3, top, 2, b.h, p.light);
  R(b.x + 3, top + 10, b.w - 6, 3, GOLD); // gold bands, a pair at the top and one at the foot
  R(b.x + 3, top + 16, b.w - 6, 2, GOLD);
  R(b.x + 3, b.y - 15, b.w - 6, 3, GOLD);
  if (b.band) R(b.x + 4, top + b.h * 0.36, b.w - 8, b.h * 0.16, p.light); // a label
}

// ---------- The game's logo ----------
// "shelf" over "stack" (Outfit, heavy), "stack" set in a little, with a maple shelf line between
// them. The same logo heads the start page and the sign over the game's side panel. The font
// comes in through game.html (data-font).
const LOGO_FONT = "Outfit, 'Trebuchet MS', system-ui, sans-serif";
// The logo: `size` px, with "stack" set in by `indent`
// (a small step, as Dewey Dash does with "Dash") and the shelf line running the width of both.
// Its ink is centred on (cx, cy). (Design board: "Shelf Stack Logo", Start page, Words 2.)
function drawLogoWords(cx, cy, size, indent) {
  ctx.font = `800 ${size}px ${LOGO_FONT}`;
  ctx.textAlign = "left"; // (the ink's measured from where the text's drawn, which this sets)
  const sh = ctx.measureText("shelf"),
    st = ctx.measureText("stack");
  const barH = Math.max(2, Math.round(size / 9)),
    gap = size * 0.16 + barH + size * 0.86, // "shelf"'s baseline to "stack"'s
    up = sh.actualBoundingBoxAscent || size * 0.75, // (how far "shelf" rises above its baseline…
    down = st.actualBoundingBoxDescent || 0, // …and "stack" dips below its own)
    left = -(st.actualBoundingBoxLeft || 0),
    right = indent + (st.actualBoundingBoxRight || st.width);
  const x = cx - (left + right) / 2,
    line1 = cy - (up + gap + down) / 2 + up;
  ctx.fillStyle = PAPER;
  ctx.fillText("shelf", x, line1);
  ctx.fillStyle = MAPLE;
  roundRect(x, line1 + size * 0.16, indent + st.width, barH, barH / 2);
  ctx.fillStyle = GOLD;
  ctx.fillText("stack", x + indent, line1 + gap);
}

function drawStartPage() {
  // the bookcase: maple frame, dark back (faint planks), and its shelves
  const top = -TOP,
    inH = H + 2 * TOP - CASE_SIDE - CASE_BASE; // (the inside's height)
  R(0, top, W, H + 2 * TOP, "#cda46c");
  R(0, top, W, 4, "#e0b97f");
  R(CASE_SIDE, top + CASE_SIDE, W - CASE_SIDE * 2, inH, "#3a2e25");
  for (let x = CASE_SIDE + 70; x < W - CASE_SIDE; x += 70) R(x, top + CASE_SIDE, 2, inH, "rgba(0, 0, 0, 0.18)");
  R(CASE_SIDE, top + CASE_SIDE, W - CASE_SIDE * 2, 3, "rgba(0, 0, 0, 0.35)");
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
  R(0, H + TOP - CASE_BASE, W, 3, "#e0b97f");
  R(0, H + TOP - 4, W, 4, "#a67f4d");

  for (const b of START_BOOKS) drawShelfBook(b);

  // the logo, centred in the top shelf (with a little shadow on the bookcase's back)
  ctx.save();
  ctx.shadowColor = "rgba(0, 0, 0, 0.55)";
  ctx.shadowOffsetY = 3;
  ctx.shadowBlur = 4;
  drawLogoWords(W / 2, (top + CASE_SIDE + SHELVES[0]) / 2, 60, 26);
  ctx.restore();

  drawButtons("ready");

  // the best score, on a little framed card standing on its shelf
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
  text(touchOnly ? "Tap Play to start" : "Enter to play · H how to play · M sound on/off", W / 2, H + TOP - CASE_BASE / 2 + 1, "bold 13px Georgia, serif", "#5e3f24");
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
// The game-over screen: a little bookcase like the pause screen's. On its top shelf the logo and
// "Shelves full!"; on the next, the game's score and shelves on two framed cards; Play again and
// Menu lie on the two under that; the plinth has the best score.
const OVER_W = 320,
  OVER_TOP = H / 2 - 212, // the frame's top
  OVER_SHELVES = [OVER_TOP + 128, OVER_TOP + 226, OVER_TOP + 310, OVER_TOP + 386]; // (the last: the floor)
function drawOver() {
  fillScreen("rgba(26, 18, 12, 0.6)");
  const base = drawLittleCase(OVER_W, OVER_TOP, OVER_SHELVES);
  ctx.save();
  ctx.shadowColor = "rgba(0, 0, 0, 0.55)";
  ctx.shadowOffsetY = 3;
  ctx.shadowBlur = 4;
  drawLogoWords(W / 2, OVER_TOP + 14 + 42, 32, 13);
  ctx.restore();
  text("Shelves full!", W / 2, OVER_SHELVES[0] - 12, "italic bold 18px Georgia, serif", GOLD);
  // the score and the shelves cleared, each on a little framed card standing on its shelf
  [["SCORE", score], ["SHELVES", lines]].forEach(([label, value], i) => {
    const cw = 118,
      ch = 68,
      cx = W / 2 + (i ? 8 : -8 - cw),
      cy = OVER_SHELVES[1] - ch;
    R(cx + 3, cy + 3, cw, ch - 3, "rgba(0, 0, 0, 0.4)");
    R(cx, cy, cw, ch, "#8a6238");
    R(cx + 5, cy + 5, cw - 10, ch - 10, PAPER);
    text(label, cx + cw / 2, cy + 25, "bold 11px system-ui, sans-serif", "#8a6238");
    const str = Number(value).toLocaleString();
    let size = 22;
    ctx.font = `bold ${size}px Georgia, serif`;
    while (size > 12 && ctx.measureText(str).width > cw - 20) ctx.font = `bold ${--size}px Georgia, serif`;
    text(str, cx + cw / 2, cy + 51, ctx.font, "#2a1c10");
  });
  // (the buttons fade in once they work: see press)
  ctx.globalAlpha = Math.min(1, Math.max(0.35, (time - overAt) / OVER_WAIT));
  drawButtons("over");
  ctx.globalAlpha = 1;
  // lettered on the plinth: the best score
  ctx.textBaseline = "middle";
  text(newBest ? "New best score!" : `Best score: ${best.toLocaleString()}`, W / 2, OVER_SHELVES[3] + base / 2 + 1, "bold 14px Georgia, serif", newBest ? "#8a2a1c" : "#5e3f24");
  ctx.textBaseline = "alphabetic";
}

// A little bookcase in the middle of the screen (the pause and game-over screens), `w` wide, its
// frame's top at `top`, with shelves whose tops are `shelves` (the last: its floor). Returns how
// tall its plinth is.
function drawLittleCase(w, top, shelves) {
  const x = W / 2 - w / 2,
    side = 14,
    base = 30,
    floor = shelves[shelves.length - 1],
    bottom = floor + base;
  // maple frame, dark back with faint planks
  ctx.fillStyle = "rgba(0, 0, 0, 0.45)";
  roundRect(x + 4, top + 8, w, bottom - top, 6);
  R(x, top, w, bottom - top, "#cda46c");
  R(x, top, w, 4, "#e0b97f");
  R(x + side, top + side, w - 2 * side, floor - top - side, "#3a2e25");
  for (let px = x + side + 60; px < x + w - side; px += 60) R(px, top + side, 2, floor - top - side, "rgba(0, 0, 0, 0.18)");
  R(x + side, top + side, w - 2 * side, 3, "rgba(0, 0, 0, 0.35)");
  // the shelves, each with its shadow on the back below it
  for (const y of shelves.slice(0, -1)) {
    const sh = ctx.createLinearGradient(0, y + BOARD, 0, y + BOARD + 12);
    sh.addColorStop(0, "rgba(0, 0, 0, 0.4)");
    sh.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = sh;
    ctx.fillRect(x + side, y + BOARD, w - 2 * side, 12);
    R(x + side, y, w - 2 * side, BOARD, "#cda46c");
    R(x + side, y, w - 2 * side, 3, "#e0b97f");
    R(x + side, y + BOARD - 2, w - 2 * side, 2, "#a67f4d");
  }
  // the plinth
  R(x, floor, w, 3, "#e0b97f");
  R(x, bottom - 4, w, 4, "#a67f4d");
  return base;
}

// The pause screen: a little bookcase, like the start page's. On its top shelf the logo and
// "Shh… paused"; Resume and Quit lie on the two shelves under it; the plinth says how to go on.
const PAUSE_W = 300,
  PAUSE_TOP = H / 2 - 176, // the frame's top
  PAUSE_SHELVES = [PAUSE_TOP + 132, PAUSE_TOP + 222, PAUSE_TOP + 302]; // the shelves' tops (the last: the floor)
function drawPaused() {
  fillScreen("rgba(26, 18, 12, 0.6)");
  const top = PAUSE_TOP,
    side = 14,
    base = drawLittleCase(PAUSE_W, PAUSE_TOP, PAUSE_SHELVES);
  // the top shelf: the logo (with a little shadow on the back), and "Shh… paused" under it
  ctx.save();
  ctx.shadowColor = "rgba(0, 0, 0, 0.55)";
  ctx.shadowOffsetY = 3;
  ctx.shadowBlur = 4;
  drawLogoWords(W / 2, top + side + 44, 34, 14);
  ctx.restore();
  text("Shh… paused", W / 2, PAUSE_SHELVES[0] - 12, "italic bold 17px Georgia, serif", GOLD);
  drawButtons("paused");
  // lettered on the plinth
  ctx.textBaseline = "middle";
  text(touchOnly ? "Tap anywhere to keep shelving" : "P or Esc to keep shelving", W / 2, PAUSE_SHELVES[2] + base / 2 + 1, "bold 13px Georgia, serif", "#5e3f24");
  ctx.textBaseline = "alphabetic";
}

function draw() {
  ctx.setTransform(RES, 0, 0, RES, 0, TOP * RES); // (layout px, with y 0 at the layout's top)
  const st = state === "settings" ? settingsFrom : state;
  drawScreen(st);
  if (st === "countdown" || st === "playing") drawCountdown();
  if (st !== "over") drawSettingsButton();
  drawFade();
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
    drawPaused();
  if (st === "over") drawOver();
}

// ---------- Screen size ----------
// Full screen on a phone held upright (the page sees it's taller than it's wide, and narrow).
function wantTop() {
  if (!(window.innerHeight > window.innerWidth && window.innerWidth <= 600)) return -1;
  return Math.max(0, Math.round(((W * window.innerHeight) / window.innerWidth - H) / 2));
}
let tallNow = false;
function applyLayout() {
  const t = wantTop();
  tallNow = t >= 0;
  TOP = Math.max(0, t);
  document.documentElement.classList.toggle("fullscreen", tallNow);
  canvas.width = W; // (fitRes, below, sets the real resolution once the page has sized it)
  canvas.height = H + 2 * TOP;
  RES = 1;
  layoutStart();
  layoutGame();
  fitCanvas();
  fitRes();
}
// Full screen: size the canvas to fill the screen exactly. Otherwise the page's CSS sizes it.
function fitCanvas() {
  if (!tallNow) {
    canvas.style.width = canvas.style.height = "";
    return;
  }
  const k = Math.min(window.innerWidth / W, window.innerHeight / (H + 2 * TOP));
  canvas.style.width = W * k + "px";
  canvas.style.height = (H + 2 * TOP) * k + "px";
}
// Match the canvas's resolution to the screen pixels it covers, so the game is never blurry
// (capped at about 3.2 million pixels, so a big phone screen doesn't make each frame too slow).
function fitRes() {
  const shown = canvas.getBoundingClientRect().width * (window.devicePixelRatio || 1);
  if (!shown) return;
  const cap = Math.sqrt(3.2e6 / (W * (H + 2 * TOP)));
  const res = Math.min(3, cap, Math.max(1, Math.ceil((shown / W) * 4) / 4)); // (in quarter steps)
  if (res === RES) return;
  RES = res;
  canvas.width = Math.round(W * RES);
  canvas.height = Math.round((H + 2 * TOP) * RES);
}
applyLayout();
window.addEventListener("resize", () => {
  const t = wantTop();
  if (t >= 0 !== tallNow || Math.max(0, t) !== TOP) applyLayout();
  else {
    fitCanvas();
    fitRes();
  }
});

// ---------- Main loop ----------
let last = performance.now();
function frame(now) {
  const dt = Math.min(now - last, 50); // clamp so tab-switching doesn't skip ahead
  last = now;
  update(dt);
  fitRes(); // (cheap, and catches the page settling the canvas's size after it loads)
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
  if (state === "playing") pause();
  else if (state === "paused") state = "playing";
}
function pause() {
  endGesture();
  held.left = held.right = held.down = false;
  moveDir = 0;
  state = "paused";
  sel = 0; // (Resume)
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
  else if ((e.code === "KeyP" || e.code === "Escape") && state === "paused") togglePause();
  else if (e.code === "Escape" && state === "settings") closeSettings();
  else if (e.code === "Escape" && state !== "ready") openStart();
  else if (e.code === "KeyH" && state === "ready") openHelp();
}

// Where on the canvas (in its own pixels) a pointer is, and which button it's on (-1: none).
function toCanvas(e) {
  const r = canvas.getBoundingClientRect();
  return [((e.clientX - r.left) * W) / r.width, ((e.clientY - r.top) * (H + 2 * TOP)) / r.height - TOP];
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
    } else if (state === "paused") togglePause(); // (paused, a tap off the buttons resumes)
    return;
  }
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
  if (document.hidden && state === "playing") pause();
});
