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
// Two layouts for the game. Every screen now uses the second (the phone's); the first is kept, off
// (SIDE is always false), in case it's wanted back:
//   desktop: the bookcase on the left, and a panel down the right (the logo, Next, Hold and the
//     scores);
//   phone-shaped (full screen on a phone held upright; on a computer, a phone-shaped game in the page): a header across the top of the screen (beside the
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
// The start page's gear and Sound buttons, and the pause button in a game: Dewey Dash's on a
// phone (54 on its 450-wide screen), scaled to this one
const START_BTN = Math.round((54 * W) / 450);
const HEAD_H = 118, // (the scores, centred in it)
  HEAD_GAP = 8, // from the header to the bookcase's frame
  FRAME = 12, // the bookcase's frame
  FLOOR_CELLS = 4, // the floor under the bookcase, in blocks, at most (full screen)
  CART_SHOW = 74, // the book cart (full screen): how much of it shows above the screen's bottom…
  CART_CELL = 40, // …and how big the next bundle's blocks are on it
  FLOOR_MIN = CART_SHOW + 2 * CART_CELL + 14, // the least floor, in px: room for the cart and the bundle
  MIN_ROWS = 14, // the fewest shelves the bookcase has (full screen)
  SIDE_CELLS = 1; // the margin each side of the bookcase, in blocks, frame and all (full screen)
let HEAD_Y = 8; // the header's top (full screen)
function layoutGame() {
  SIDE = false; // (the phone layout everywhere: see above)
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
const SIGN_X = 8, // (the header: the width of the screen, the pause button in its left end)
  SIGN_W = W - 2 * SIGN_X,
  SIGN_PAD = 16; // (the one gap used all through the header)
const DAS = 170; // delay before a held left/right starts repeating
const ARR = 50; // time between those repeats
const SOFT_DROP_MS = 35;
const LOCK_MS = 500; // time a piece can sit on the stack before it locks
const MAX_LOCK_RESETS = 15; // moves allowed on the stack before it locks anyway
const CLEAR_MS = 320; // length of the row-clear flash
const LINE_SCORES = [0, 100, 300, 500, 800]; // × level
// Overdue books: now and then a bundle brings one (a red tag on it). Clear its shelf within
// OVERDUE_DROPS bundles (the tag counts them down) for a bonus; let it run out and it turns into a
// heavy book (grey, strapped shut): its shelf then takes two clears (the first empties the rest of
// it and frees the book; see lockPiece and finishClear).
const OVERDUE_CHANCE = 0.11, // the chance a new bundle brings one (when none is out already)
  OVERDUE_DROPS = 6, // bundles to clear it in
  OVERDUE_BONUS = 300, // × level, for returning it on time
  OVERDUE_FLAG = 10, // (a falling bundle's special book: its look (1–4) + this × its kind; see SPECIAL)
  HEAVY = { color: "#7d8597", light: "#a9b0bf", dark: "#4a5061" }; // a heavy book's colours
const CLEAR_NAMES = ["", "Shelved!", "Double shelf!", "Triple shelf!", "Full bookcase!"];
// Book drops (the return slot): now and then a bundle brings one, with a gold tag that counts down
// DROP_DROPS bundles. When it reaches 0, every book of its colour linked to it (side by side or one
// on another, and on through the books linked to those) is returned: they go, and the books above
// fall into the gaps (and any shelf they fill clears: a chain reaction). Its shelf clearing before
// then cancels it. (See lockPiece, startReturn and finishReturn.)
const DROP_CHANCE = 0.033, // the chance a new bundle brings one (when no special is out already)
  DROP_DROPS = 5, // bundles before it goes off
  DROP_STEP = 25, // × level: the first book returned is worth this, the second twice it, and so on
  RETURN_MS = 750; // the linked books flashing gold before they go
// The kinds of special book (a falling bundle's special book is its look + OVERDUE_FLAG × its kind).
const SPECIAL = { overdue: 1, drop: 2 };
const specialKind = (v) => Math.floor(v / OVERDUE_FLAG),
  bookLook = (v) => v % OVERDUE_FLAG;

// ---------- Palette: the arcade look ----------
// (Design board: "Shelf Stack Logo", page "Arcade game".) A dark navy room with a faint grid,
// panels edged in cyan, Bungee lettering with hard shadows, bright books with dark outlines, and
// wooden shelves. The shared colours in common.js (PAPER, GOLD, NAVY, MAPLE) aren't used here.
const ARC = {
  room: "#14182b", // the background
  grid: "rgba(120, 140, 255, 0.08)", // its grid lines
  back: "#0e1122", // a bookcase's back
  panel: "#1c2140", // panels, frames and cards
  edge: "#3ad1ff", // their edges (cyan)
  ink: "#05060d", // outlines and hard shadows
  yellow: "#ffcf33",
  pink: "#ff4d6d",
  green: "#3dd68c",
  dim: "#8f9bd6", // small labels
  text: "#e8ecff", // sentences (How to play)
};
// A wooden shelf: its top face, front, grain line, and the dark lip under the front.
const WOOD = { top: "#e1b78d", front: "#d1904f", grain: "#a7733f", lip: "#7d562f" };
// Bungee for everything lettered; a plain bold sans for the sentences on How to play.
const ARC_FONT = "Bungee, 'Arial Black', sans-serif";
const arcFont = (px) => `${px}px ${ARC_FONT}`;
const BODY_FONT = "bold 15px 'Trebuchet MS', system-ui, sans-serif";

// Each piece is a bundle of books in one color. Matrix values: 0 = empty, 1 = book.
// color: the spine; light: its lit edge; dark: its shaded edge; alt: the second book in a cell.
const PIECES = {
  I: { color: "#3a86ff", light: "#89b6ff", dark: "#275bad", alt: "#5295ff", m: [[0, 0, 0, 0], [1, 1, 1, 1], [0, 0, 0, 0], [0, 0, 0, 0]] },
  O: { color: "#ffcf33", light: "#ffe285", dark: "#ad8d23", alt: "#ffd54b", m: [[1, 1], [1, 1]] },
  T: { color: "#a259ff", light: "#c79bff", dark: "#6e3dad", alt: "#ad6dff", m: [[0, 1, 0], [1, 1, 1], [0, 0, 0]] },
  S: { color: "#3dd68c", light: "#8be6ba", dark: "#29925f", alt: "#54db9a", m: [[0, 1, 1], [1, 1, 0], [0, 0, 0]] },
  Z: { color: "#ff4d6d", light: "#ff94a7", dark: "#ad344a", alt: "#ff627f", m: [[1, 1, 0], [0, 1, 1], [0, 0, 0]] },
  J: { color: "#22c7c7", light: "#7adddd", dark: "#178787", alt: "#3dcece", m: [[1, 0, 0], [1, 1, 1], [0, 0, 0]] },
  L: { color: "#ff9f1c", light: "#ffc577", dark: "#ad6c13", alt: "#ffab37", m: [[0, 0, 1], [1, 1, 1], [0, 0, 0]] },
};
const TYPES = Object.keys(PIECES);

// ---------- State ----------
let board, piece, queue, holdType, holdUsed;
// The next bundle's special book, decided when it comes up on the cart (so the cart can show it):
// { i: which of its books (counting them row by row, as they're laid out), kind }, or null for none.
let nextSpecial = null;
// A book drop whose count has run out, waiting for shelves cleared on the same drop to go first
// (its book: the cell itself, so it's still found once the shelves have moved)
let pendingReturn = null;
// The books being returned, while they flash (a Set of cells; null when there's no return on)
let returning = null;
let score, lines, level;
let dropTimer, lockTimer, lockResets;
let softDropping = false; // was the soft drop on last frame? (see update: it starts with a step)
let clearing = false,
  clearingRows = [],
  clearTimer = 0;
let particles = [],
  popups = [];
let state = "ready"; // ready (the start page) | help | countdown | playing | paused | over | settings | confirm (quit?)
let settingsFrom = "ready"; // the screen Settings was opened over (and goes back to)
let quitFrom = "paused"; // the screen "Quit this game?" was asked over: paused, or settings (and goes back to)
// The screen under Settings and "Quit this game?" (the one they were opened over).
function underState() {
  let st = state === "confirm" ? quitFrom : state;
  return st === "settings" ? settingsFrom : st;
}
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
  nextSpecial = null;
  holdType = null;
  holdUsed = false;
  score = 0;
  lines = 0;
  level = 1;
  particles = [];
  popups = [];
  clearing = false;
  clearingRows = [];
  pendingReturn = null;
  returning = null;
  held.left = held.right = held.down = false;
  moveDir = 0;
  // from the start page, a swarm of bundles pours down over it and leaves the game behind (see
  // swarmFrom); from anywhere else (or for reduced motion) the screen fades away over the game's
  // (see drawFade). Then a countdown.
  const swarming = state === "ready" && !BG_CALM;
  if (swarming) swarmFrom();
  else fadeFrom(FADE_MS);
  state = "countdown";
  countAt = time + (swarming ? SWARM.ms * 0.8 : FADE_MS * 0.6);
  countShown = -1;
  canvas.style.cursor = "";
  spawnNext(); // (the first bundle waits at the top through the countdown)
}

// ---------- Into the game: a fade, then 3, 2, 1, Go! ----------
const FADE_MS = 450,
  COUNT_MS = 1000, // each number of the countdown (a second each)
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
    label = "GO!";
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
  ctx.font = arcFont(size);
  ctx.lineJoin = "round";
  ctx.lineWidth = Math.max(4, size / 10);
  ctx.strokeStyle = ARC.ink;
  const sh = Math.round(size / 14);
  ctx.strokeText(label, cx + sh, cy + sh);
  ctx.fillStyle = ARC.ink;
  ctx.fillText(label, cx + sh, cy + sh);
  ctx.strokeText(label, cx, cy);
  ctx.fillStyle = label === "GO!" ? ARC.pink : ARC.yellow;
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

// The next bundle off the cart (or, given `fromHold`, the one on hold, which never has a special
// book: see holdPiece). Off the cart it brings the special book the cart showed, and the bundle
// that comes up on the cart in its place gets its own chance of one.
function spawnNext(fromHold) {
  piece = makePiece(fromHold || nextType());
  if (!fromHold) {
    if (nextSpecial) {
      const cells = [];
      piece.m.forEach((row, r) => row.forEach((v, c) => v && cells.push([r, c])));
      const [r, c] = cells[nextSpecial.i];
      piece.m[r][c] += OVERDUE_FLAG * nextSpecial.kind;
    }
    // (only one out at a time: none while this one, or one on the shelves, is still counting)
    const roll = Math.random(),
      kind = specialOut() ? 0 : roll < OVERDUE_CHANCE ? SPECIAL.overdue : roll < OVERDUE_CHANCE + DROP_CHANCE ? SPECIAL.drop : 0;
    nextSpecial = kind ? { i: (Math.random() * 4) | 0, kind } : null;
  }
  dropTimer = 0;
  softDropping = held.down; // (still held from the last bundle: no extra step to start this one)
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

// Is a special book out (falling, or on the shelves with its tag still counting)?
function specialOut() {
  if (piece && hasSpecial(piece.m)) return true;
  return !!pendingReturn || board.some((row) => row.some((cell) => cell && (cell.due || cell.drop)));
}
// The books linked to a book drop's book (at r, c): it, and every book of its colour beside, above
// or below it, and on through the ones beside, above or below those. (Heavy books are grey: never.)
function linkedBooks(r, c) {
  const t = board[r][c].t,
    seen = new Set(),
    todo = [[r, c]];
  while (todo.length) {
    const [y, x] = todo.pop(),
      cell = board[y] && board[y][x];
    if (!cell || seen.has(cell) || cell.t !== t || cell.heavy) continue;
    seen.add(cell);
    todo.push([y - 1, x], [y + 1, x], [y, x - 1], [y, x + 1]);
  }
  return seen;
}
// Where a cell is on the board ([r, c]), or null if it's gone.
function findCell(cell) {
  for (let r = 0; r < ROWS; r++) {
    const c = board[r].indexOf(cell);
    if (c >= 0) return [r, c];
  }
  return null;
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
    if (by >= 0) burst(BX + bx * CELL + CELL / 2, BY + (by + 1) * CELL, 2, "#ffffff");
  });
  lockPiece();
}

// (a bundle with a special book can't go on hold: it has to be played)
const hasSpecial = (m) => m.some((row) => row.some((v) => v > OVERDUE_FLAG));
function holdPiece() {
  if (!piece || holdUsed) return;
  if (hasSpecial(piece.m)) {
    sfx.noHold();
    popup("Special books can't be held", BY + Math.max(0, piece.y) * CELL);
    return;
  }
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
  // the overdue book on the shelves: one bundle closer to late (and late, it turns heavy); a book
  // drop: one closer to going off (once this bundle's shelved, so it can still join its chain)
  let goOff = null;
  for (let r = 0; r < ROWS; r++)
    for (let c = 0; c < COLS; c++) {
      const cell = board[r][c];
      if (cell && cell.drop && --cell.drop <= 0) {
        delete cell.drop;
        goOff = cell;
      }
      if (!cell || !cell.due) continue;
      if (--cell.due <= 0) {
        delete cell.due;
        cell.heavy = true;
        sfx.overdue();
        popup("Overdue!", BY + r * CELL);
        for (let i = 0; i < 6; i++) burst(BX + c * CELL + CELL / 2, BY + r * CELL + CELL / 2, 1, ARC.pink, 5);
      }
    }
  let above = false;
  forEachCell(piece.m, piece.x, piece.y, (bx, by, v) => {
    if (by < 0) above = true;
    else {
      const kind = specialKind(v),
        cell = { t: piece.type, v: bookLook(v) };
      if (kind === SPECIAL.overdue) cell.due = OVERDUE_DROPS;
      if (kind === SPECIAL.drop) cell.drop = DROP_DROPS;
      board[by][bx] = cell;
    }
  });
  piece = null;
  holdUsed = false;
  if (above) return gameOver();
  sfx.lock();
  pendingReturn = goOff;

  const full = fullShelves();
  if (full.length) return startClear(full);
  if (pendingReturn) return startReturn();
  spawnNext();
}
const fullShelves = () => board.map((row, r) => (row.every(Boolean) ? r : -1)).filter((r) => r >= 0);

// Shelves cleared! (chain: they filled up as books fell after a book drop)
function startClear(full, chain = false) {
  const n = full.length;
  score += LINE_SCORES[Math.min(4, n)] * level * Math.max(1, n / 4);
  lines += n;
  clearing = true;
  clearingRows = full;
  clearTimer = CLEAR_MS;
  sfx.clear(Math.min(4, n));
  for (const r of full)
    for (let c = 0; c < COLS; c++) burst(BX + c * CELL + CELL / 2, BY + r * CELL + CELL / 2, 2, "#ffffff", 6);
  const avgRow = full.reduce((a, b) => a + b, 0) / n;
  popup((chain ? "Chain! " : "") + CLEAR_NAMES[Math.min(4, n)], BY + avgRow * CELL);
  for (const r of full) {
    // an overdue book on a cleared shelf: returned on time
    if (board[r].some((cell) => cell.due)) {
      score += OVERDUE_BONUS * level;
      setTimeout(() => sfx.returned(), 180);
      popup("Returned on time! +" + (OVERDUE_BONUS * level).toLocaleString(), BY + r * CELL + 40);
    }
    // a book drop's shelf, cleared before it went off: it's cancelled
    if (board[r].some((cell) => cell.drop || cell === pendingReturn)) {
      for (const cell of board[r]) delete cell.drop;
      pendingReturn = null;
      setTimeout(() => sfx.cancel(), 180);
      popup("Book drop cancelled", BY + r * CELL + 40);
    }
  }

  const newLevel = 1 + Math.floor(lines / 10);
  if (newLevel > level) {
    level = newLevel;
    setTimeout(() => sfx.level(), 250);
    popup("Level " + level, BY + avgRow * CELL - 34);
  }
}

function finishClear() {
  // a shelf with a heavy book stays: the rest of it empties, and the book is freed (an ordinary book
  // now: the next time the shelf is full, it clears)
  const stay = clearingRows.filter((r) => board[r].some((cell) => cell.heavy));
  for (const r of stay) board[r] = board[r].map((cell) => (cell.heavy ? { t: cell.t, v: cell.v } : null));
  board = board.filter((_, r) => !clearingRows.includes(r) || stay.includes(r));
  while (board.length < ROWS) board.unshift(Array(COLS).fill(null));
  clearing = false;
  clearingRows = [];
  if (pendingReturn) return startReturn(); // (a book drop that ran out on the same drop)
  spawnNext();
}

// A book drop goes off: its linked books flash gold for a moment (see finishReturn)
function startReturn() {
  const at = findCell(pendingReturn);
  pendingReturn = null;
  if (!at) return spawnNext();
  returning = linkedBooks(at[0], at[1]);
  const n = returning.size;
  let pts = 0;
  for (let i = 1; i <= n; i++) pts += DROP_STEP * i * level;
  score += pts;
  clearing = true;
  clearingRows = [];
  clearTimer = RETURN_MS;
  sfx.bookDrop(n);
  popup("Book drop! " + n + " returned +" + pts.toLocaleString(), BY + at[0] * CELL);
}
// …then they go, and the books above them fall into the gaps (in each column, everything above
// its lowest gap drops down to close it up); any shelves that fills clear too.
function finishReturn() {
  const gone = returning;
  returning = null;
  for (let c = 0; c < COLS; c++) {
    let low = -1;
    for (let r = 0; r < ROWS; r++)
      if (gone.has(board[r][c])) {
        burst(BX + c * CELL + CELL / 2, BY + r * CELL + CELL / 2, 3, ARC.yellow, 6);
        board[r][c] = null;
        low = r;
      }
    if (low < 0) continue;
    const books = [];
    for (let r = 0; r <= low; r++) if (board[r][c]) books.push(board[r][c]);
    for (let r = low; r >= 0; r--) board[r][c] = books.pop() || null;
  }
  clearing = false;
  const full = fullShelves();
  if (full.length) return startClear(full, true);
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
  updateIntro(dt);
  updateBgFall(dt);
  updateMusic();
  updateHelp(dt);
  updateParticles(dt);
  if (state === "countdown") updateCountdown();
  if (state !== "playing") return;

  if (clearing) {
    clearTimer -= dt;
    if (clearTimer <= 0) returning ? finishReturn() : finishClear();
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
  if (held.down !== softDropping) {
    softDropping = held.down;
    // the soft drop starts with a step down, right away, then falls at its own steady rate: the
    // time built up toward the next ordinary step is dropped (spent at the soft drop's rate, it
    // would send the bundle down many shelves at once, more the later in a step down was pressed)
    if (held.down) dropTimer = interval - dt;
    else dropTimer = 0;
  }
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
setupSound("shelf", { startMuted: true }); // sound stays off until the player turns it on (as in Dewey Dash)

const sfx = {
  tick: () => tone(880, 880, 0.07, "sine", 0.1), // (the countdown)
  move: () => tone(520, 520, 0.03, "square", 0.04),
  rotate: () => tone(660, 880, 0.05, "triangle", 0.08),
  lock: () => tone(160, 90, 0.08, "triangle", 0.14),
  drop: () => tone(300, 80, 0.12, "square", 0.1),
  hold: () => tone(500, 300, 0.1, "sine", 0.1),
  noHold: () => tone(200, 160, 0.12, "square", 0.06), // (a dull blip: this one can't be held)
  bookDrop: (n) => { for (let i = 0; i < Math.min(n, 12); i++) tone(240 - i * 9, 110, 0.09, "triangle", 0.12, i * 0.055); }, // (books thudding into the return bin)
  cancel: () => tone(420, 180, 0.25, "sawtooth", 0.05), // (a book drop cancelled)
  overdue: () => { tone(220, 140, 0.22, "sawtooth", 0.07); tone(150, 90, 0.3, "square", 0.05, 0.12); }, // (a late buzz)
  returned: () => [784, 988, 1319].forEach((f, i) => tone(f, f, 0.12, "triangle", 0.08, i * 0.07)), // (a bright chime)
  clear: (n) => {
    // one more note in the arpeggio for each shelf cleared, up the chord the music is playing (so
    // it rings out in tune)
    const c = musicChord();
    [...c, c[0] + 12].slice(0, n + 1).forEach((note, i) => {
      const f = noteHz(note + 12);
      tone(f, f, 0.12, "sine", 0.13, i * 0.07);
    });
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


// ---------- Music (generated in code, like the sound effects: no files) ----------
// Fast, retro chiptune, like an old games console: pulse-wave arpeggios racing up the chords
// in 16ths, a bass bouncing in octaves, noise drums, and a pulse-wave lead with an echo. The
// library is in the chords (a little jazzy) and the percussion: a date stamp's "ka-chunk", a page
// turning at the end of each verse, and the reading room's clock. It follows the game:
//   menu    the start page (once the logo's built): the arpeggios, bass and hats, no tune yet
//   run     a game: the full tune, faster each level
//   danger  the stack is near the top: faster still, the clock ticks, the bass gallops in 16ths
//   paused  the game's tune slowed down and laid back, a little softer, the clock ticking ("Shh…")
//   over    an "aww", then a gentler music box in A minor; a new best gets a "ta-da!" and the menu tune
// Settings' Music switch turns it off; M (or Sound off) turns it off with everything else.
const MUSIC_VOLUME = 0.55; // overall music level (the sound effects aren't affected)
const MUSIC_BPM = { menu: 136, run: 152, paused: 112, over: 100 }; // (the game's goes up with the level: see musicBpm)
const MUSIC_BPM_MAX = 192;
const DANGER_ROWS = 6; // a book this close to the top starts the danger layer
const noteHz = (n) => 440 * Math.pow(2, (n - 69) / 12); // MIDI note number → frequency
// 8 bars in C major: Cmaj7  Am7  Dm7  G7 | Em7  A7  Dm7  G7
const MUSIC_CHORDS = [
  [60, 64, 67, 71],
  [57, 60, 64, 67],
  [57, 60, 62, 65],
  [55, 59, 62, 65],
  [55, 59, 62, 64],
  [55, 57, 61, 64],
  [57, 60, 62, 65],
  [55, 59, 62, 65],
];
// the bass: each bar's root, and on its last beat a note stepping into the next bar's
const MUSIC_BASS = [
  [48, 46],
  [45, 49],
  [50, 44],
  [43, 41],
  [40, 46],
  [45, 51],
  [50, 44],
  [43, 47],
];
// the tune, bar by bar: [16th-note step, note, length in steps]
const MUSIC_MELODY = [
  [[0, 72, 2], [2, 76, 2], [4, 79, 2], [6, 83, 2], [8, 84, 3], [11, 83, 1], [12, 79, 2], [14, 76, 2]],
  [[0, 76, 3], [3, 72, 1], [4, 69, 2], [6, 72, 2], [8, 76, 2], [10, 79, 2], [12, 76, 4]],
  [[0, 74, 2], [2, 77, 2], [4, 81, 2], [6, 84, 2], [8, 86, 3], [11, 84, 1], [12, 81, 2], [14, 77, 2]],
  [[0, 79, 2], [2, 77, 2], [4, 74, 2], [6, 71, 2], [8, 74, 1], [9, 77, 1], [10, 79, 2], [12, 83, 4]],
  [[0, 79, 2], [2, 83, 2], [4, 86, 4], [8, 83, 2], [10, 79, 2], [12, 76, 2], [14, 79, 2]],
  [[0, 81, 3], [3, 79, 1], [4, 76, 2], [6, 73, 2], [8, 76, 2], [10, 79, 2], [12, 81, 2], [14, 85, 2]],
  [[0, 86, 2], [2, 84, 2], [4, 81, 2], [6, 77, 2], [8, 81, 2], [10, 77, 2], [12, 74, 2], [14, 77, 2]],
  [[0, 79, 4], [4, 77, 1], [5, 79, 1], [6, 77, 1], [7, 74, 1], [8, 71, 2], [10, 74, 2], [12, 79, 2], [14, 83, 2]],
];
// Game over: 8 bars in A minor, Am7  Fmaj7  Cmaj7  G | Am7  Dm7  E  E7 (leaning back round to Am).
const OVER_CHORDS = [
  [57, 60, 64, 67],
  [57, 60, 64, 65],
  [55, 59, 60, 64],
  [55, 59, 62, 67],
  [57, 60, 64, 67],
  [57, 60, 62, 65],
  [56, 59, 64, 68],
  [56, 59, 62, 64],
];
const OVER_BASS = [45, 41, 48, 43, 45, 50, 40, 40];
const OVER_MELODY = [
  [[0, 76, 6], [6, 74, 2], [8, 72, 8]],
  [[0, 72, 6], [6, 71, 2], [8, 69, 8]],
  [[0, 67, 4], [4, 72, 4], [8, 76, 4], [12, 79, 4]],
  [[0, 74, 8], [8, 71, 8]],
  [[0, 76, 6], [6, 77, 2], [8, 76, 4], [12, 72, 4]],
  [[0, 74, 6], [6, 72, 2], [8, 69, 8]],
  [[0, 71, 8], [8, 68, 8]],
  [[0, 68, 4], [4, 71, 4], [8, 74, 8]],
];
const OVER_DELAY = 1.4; // seconds after the game ends before the game-over tune starts (once the "aww" has played)
const BEST_DELAY = 2.0; // …or the menu tune, after a new best's "ta-da!"

let music = null, // the music's audio nodes, made the first time it plays
  musicStep = 0, // where we are in the loop (128 sixteenths = 8 bars)
  musicNext = 0, // when the next 16th is due, on the audio clock
  musicMode = "", // quiet | menu | run | danger | paused | over | best
  musicLevel = -1, // the volume last asked for
  musicUnlocked = false; // browsers only allow sound after the player taps or presses a key

// The chain every note goes through: input → muffle filter (for pause) → volume.
function buildMusicNodes(a) {
  const input = a.createGain(),
    filter = a.createBiquadFilter(),
    out = a.createGain();
  filter.type = "lowpass";
  filter.frequency.value = 18000;
  out.gain.value = 0;
  input.connect(filter).connect(out).connect(a.destination);
  const len = Math.floor(a.sampleRate * 0.4), // noise, for the brushes, the stamp and the page
    noise = a.createBuffer(1, len, a.sampleRate),
    d = noise.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  // pulse waves, the old consoles' sound: narrow (12.5%: thin and buzzy) and 25% (the lead)
  const pulse = (duty) => {
    const real = new Float32Array(32),
      imag = new Float32Array(32);
    for (let n = 1; n < 32; n++) real[n] = (2 / (n * Math.PI)) * Math.sin(n * Math.PI * duty);
    return a.createPeriodicWave(real, imag);
  };
  return { a, input, filter, out, noise, thin: pulse(0.125), lead: pulse(0.25) };
}
function musicNodes() {
  return (music ??= buildMusicNodes(getAudio()));
}

// One note: a quick fade in, then it dies away, on the audio clock at time t.
function mNote(freq, t, dur, type, vol, attack = 0.005) {
  const { a, input } = music,
    o = a.createOscillator(),
    g = a.createGain();
  if (type === "thin" || type === "lead") o.setPeriodicWave(music[type]); // (a pulse wave: see buildMusicNodes)
  else o.type = type;
  o.frequency.setValueAtTime(freq, t);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(input);
  o.start(t);
  o.stop(t + dur + 0.02);
}
// A burst of filtered noise: brushes on a snare, a stamp's click, a page.
function mNoise(t, dur, vol, type, freq, to = freq, q = 0.8) {
  const { a, input, noise } = music,
    src = a.createBufferSource(),
    f = a.createBiquadFilter(),
    g = a.createGain();
  src.buffer = noise;
  f.type = type;
  f.Q.value = q;
  f.frequency.setValueAtTime(freq, t);
  if (to !== freq) f.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + Math.min(0.01, dur / 3));
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(input);
  src.start(t, Math.random() * 0.2);
  src.stop(t + dur + 0.02);
}
// A snare: a crack of noise over a quick, dropping tone.
function mSnare(t, vol = 0.05) {
  mNoise(t, 0.11, vol, "bandpass", 2200, 1600, 0.7);
  const { a, input } = music,
    o = a.createOscillator(),
    g = a.createGain();
  o.type = "triangle";
  o.frequency.setValueAtTime(240, t);
  o.frequency.exponentialRampToValueAtTime(120, t + 0.06);
  g.gain.setValueAtTime(vol * 1.2, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
  o.connect(g).connect(input);
  o.start(t);
  o.stop(t + 0.09);
}
// A kick: a low sine that drops in pitch.
function mThump(t, vol = 0.08) {
  const { a, input } = music,
    o = a.createOscillator(),
    g = a.createGain();
  o.frequency.setValueAtTime(120, t);
  o.frequency.exponentialRampToValueAtTime(45, t + 0.12);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
  o.connect(g).connect(input);
  o.start(t);
  o.stop(t + 0.16);
}
// The librarian's date stamp: "ka-chunk" (a click, then a thud).
function mStamp(t) {
  mNoise(t, 0.03, 0.05, "bandpass", 2400, 2400, 2);
  mThump(t + 0.06, 0.07);
  mNoise(t + 0.06, 0.05, 0.03, "lowpass", 900);
}
// A page turning: a swish of noise sweeping up.
function mPage(t) {
  mNoise(t, 0.32, 0.035, "bandpass", 1200, 5000, 1.2);
}

// How fast the game's tune goes: a little faster each level.
function musicBpm(mode) {
  if (mode === "paused") return MUSIC_BPM.paused;
  if (mode === "run" || mode === "danger") return Math.min(MUSIC_BPM_MAX, MUSIC_BPM.run + ((level || 1) - 1) * 5 + (mode === "danger" ? 8 : 0));
  return mode === "over" ? MUSIC_BPM.over : MUSIC_BPM.menu;
}
const stepSec = (mode) => 60 / musicBpm(mode) / 4; // one 16th note, in seconds

// Everything that plays on one 16th note of the loop (the start page's, and the game's).
function scheduleMusicStep(step, t, mode) {
  const bar = Math.floor(step / 16) % 8,
    s = step % 16,
    st = stepSec(mode),
    chord = MUSIC_CHORDS[bar],
    menu = mode === "menu",
    danger = mode === "danger",
    root = MUSIC_BASS[bar][s < 12 ? 0 : 1]; // (the last beat steps into the next bar)
  // the arpeggio: racing up and down the chord in 16ths, an octave up, thin and buzzy
  mNote(noteHz(chord[[0, 1, 2, 3, 2, 1][s % 6]] + 12), t, st * 0.9, "thin", menu ? 0.011 : 0.009, 0.003);
  // the bass, bouncing in octaves on the 8ths (galloping in 16ths in danger)
  if (s % 2 === 0 || danger) mNote(noteHz(root + (s % 4 === 2 ? 12 : 0)), t, st * (danger ? 0.9 : 1.7), "triangle", 0.11, 0.004);
  // drums: hats on the 8ths (16ths in a game), a kick on 1 and 3 (and a push before 3), a snare on 2 and 4
  if (s % 2 === 0 || !menu) mNoise(t, s % 2 ? 0.025 : 0.04, s % 2 ? 0.009 : 0.016, "highpass", 7000);
  if (s === 0 || s === 8 || (!menu && s === 6)) mThump(t, 0.1);
  if (!menu && (s === 4 || s === 12)) mSnare(t);
  // the page turning at the end of the verse
  if (bar === 7 && s === 12) mPage(t);
  if (menu) return;
  // the tune, on a pulse wave, with an echo a dotted 8th behind
  for (const [ms, n, len] of MUSIC_MELODY[bar])
    if (ms === s) {
      mNote(noteHz(n), t, st * len * 0.85, "lead", 0.026, 0.004);
      mNote(noteHz(n), t + st * 3, st * len * 0.7, "lead", 0.008, 0.004);
    }
  // a date stamp, "ka-chunk", at the end of every other bar
  if (bar % 2 === 1 && bar !== 7 && s === 14) mStamp(t);
  // in danger: the reading room's clock, ticking hard on every 8th
  if (danger && s % 2 === 0) mNote(s % 4 === 0 ? 1250 : 940, t, 0.03, "square", 0.012);
}

// Everything that plays on one 16th note of the pause tune: the game's tune, slower and laid back.
// The arpeggio in 8ths, the bass on the beat, soft hats, a kick on 1 and 3 and a woodblock on 2 and
// 4 (no snare), the tune with a longer echo, and the reading room's clock ticking along.
function schedulePauseStep(step, t) {
  const bar = Math.floor(step / 16) % 8,
    s = step % 16,
    st = stepSec("paused"),
    chord = MUSIC_CHORDS[bar];
  if (s % 2 === 0) mNote(noteHz(chord[[0, 1, 2, 3, 2, 1, 2, 1][s / 2]] + 12), t, st * 1.6, "thin", 0.008, 0.004);
  if (s % 4 === 0) mNote(noteHz(MUSIC_BASS[bar][s < 12 ? 0 : 1]), t, st * 3.2, "triangle", 0.1, 0.006);
  if (s % 2 === 0) mNoise(t, 0.035, 0.01, "highpass", 7000);
  if (s === 0 || s === 8) mThump(t, 0.07);
  if (s === 4 || s === 12) mNote(1500, t, 0.035, "sine", 0.035); // woodblock
  for (const [ms, n, len] of MUSIC_MELODY[bar])
    if (ms === s) {
      mNote(noteHz(n), t, st * len * 0.9, "lead", 0.018, 0.008);
      mNote(noteHz(n), t + st * 4, st * len * 0.8, "lead", 0.006, 0.008);
    }
  if (s % 4 === 0) mNote(s % 8 === 0 ? 1250 : 940, t, 0.03, "sine", 0.014); // the clock: tick… tock…
  if (bar === 7 && s === 12) mPage(t);
}

// Everything that plays on one 16th note of the game-over tune: a slow music box in A minor.
function scheduleOverStep(step, t) {
  const bar = Math.floor(step / 16) % 8,
    s = step % 16,
    st = stepSec("over"),
    chord = OVER_CHORDS[bar],
    root = OVER_BASS[bar];
  if (s === 0) mNote(noteHz(root), t, st * 10, "triangle", 0.07, 0.02);
  if (s === 8) mNote(noteHz(root), t, st * 6, "triangle", 0.045, 0.02);
  if (s % 2 === 0) mNote(noteHz(chord[[0, 1, 2, 3, 2, 1, 2, 1][s / 2]] + 12), t, 0.7, "sine", 0.018);
  for (const [ms, n, len] of OVER_MELODY[bar])
    if (ms === s) mNote(noteHz(n), t, st * len * 0.95, "triangle", 0.04, 0.02);
  if (s % 4 === 0) mNote(s % 8 === 0 ? 1250 : 940, t, 0.03, "sine", 0.016); // the clock
  if (bar === 7 && s === 12) mPage(t);
}

// Game over: a little "aww", three notes stepping down.
function playOverSting(t) {
  [67, 63, 60].forEach((n, i) => mNote(noteHz(n), t + i * 0.28, i === 2 ? 0.8 : 0.3, "triangle", 0.07, 0.02));
}
// A new best: "ta-da!" A quick run up to a big held chord, stamped, with a sparkle on top.
function playBestSting(t) {
  [67, 72, 76, 79].forEach((n, i) => mNote(noteHz(n), t + i * 0.09, 0.16, "square", 0.035, 0.005));
  const hit = t + 0.4;
  [60, 64, 67, 71].forEach((n) => mNote(noteHz(n), hit, 1.3, "triangle", 0.045, 0.01));
  mNote(noteHz(84), hit, 1.2, "square", 0.03, 0.01);
  mNote(noteHz(48), hit, 1.0, "triangle", 0.09, 0.01);
  mStamp(hit - 0.06);
  [96, 100, 103, 107].forEach((n, i) => mNote(noteHz(n), hit + 0.12 + i * 0.07, 0.25, "sine", 0.014));
}

// How near the top the stack is: 0 (not in the top DANGER_ROWS shelves) to 1 (on the top one)
function dangerLevel() {
  for (let r = 0; r < Math.min(DANGER_ROWS, ROWS); r++) if (board[r].some(Boolean)) return (DANGER_ROWS - r) / DANGER_ROWS;
  return 0;
}
// Is the stack near the top?
function inDanger() {
  for (let r = 0; r < Math.min(DANGER_ROWS, ROWS); r++) if (board[r].some(Boolean)) return true;
  return false;
}
// What should be playing, from what's on screen.
function musicModeNow() {
  const st = underState();
  if (st === "over") return newBest ? "best" : "over";
  if (st === "paused") return "paused";
  if (st === "playing") return inDanger() ? "danger" : "run";
  if (st === "countdown" || intro) return "quiet"; // (the countdown's ticks, and the logo's knocks)
  return "menu";
}
// The notes of the chord playing now (the start page's chord when no tune is), for a shelf clear
// to ring out in tune with the music.
function musicChord() {
  if (!music || musicMode === "over") return MUSIC_CHORDS[0];
  return MUSIC_CHORDS[Math.floor(musicStep / 16) % 8];
}

// Called every frame: picks the mood, and schedules the next few notes.
function updateMusic() {
  if (!musicUnlocked || ((muted || !settings.music) && !music)) return; // no audio until sound (and music) is on
  const mode = musicModeNow(),
    m = musicNodes(),
    now = m.a.currentTime;
  if (mode !== musicMode) {
    const was = musicMode;
    if (mode === "over" || mode === "best") {
      if (settings.music && !muted) (mode === "over" ? playOverSting : playBestSting)(now + 0.05);
      musicStep = 0;
      musicNext = now + (mode === "over" ? OVER_DELAY : BEST_DELAY);
    } else if (mode === "menu" ? was !== "menu" && was !== "best" : (mode === "run" || mode === "danger") && !["run", "danger", "paused"].includes(was)) {
      musicStep = 0; // a tune starting fresh: from the top
      musicNext = now + 0.05;
    }
    m.filter.frequency.setTargetAtTime(mode === "paused" ? 3200 : 18000, now, 0.1); // a little softer when paused
    musicMode = mode;
  }
  const vol = muted || !settings.music || mode === "quiet" ? 0 : MUSIC_VOLUME * ({ menu: 0.75, paused: 0.7, over: 0.8, best: 0.85 }[mode] ?? 1);
  if (vol !== musicLevel) {
    m.out.gain.setTargetAtTime(vol, now, 0.08);
    musicLevel = vol;
  }
  if (!vol) return;
  if (musicNext < now - 0.2) musicNext = now + 0.05; // fell behind (the tab was hidden): pick up from now
  while (musicNext < now + 0.15) {
    if (mode === "over") scheduleOverStep(musicStep, musicNext);
    else if (mode === "paused") schedulePauseStep(musicStep, musicNext);
    else scheduleMusicStep(musicStep, musicNext, mode === "best" ? "menu" : mode);
    musicStep = (musicStep + 1) % 128;
    musicNext += stepSec(mode === "best" ? "menu" : mode);
  }
}
// The first tap or key press is allowed to start sound, so the music can begin.
for (const ev of ["keydown", "pointerdown"])
  document.addEventListener(ev, () => {
    if (musicUnlocked) return;
    musicUnlocked = true;
    if (!muted) getAudio(); // create / wake the audio inside the tap, as browsers require
  });

// "Shh…": pausing hushes the room (a breathy hiss that fades away).
function playShh() {
  if (muted || soundSettings.effectsOff || !music) return;
  mNoise(music.a.currentTime + 0.02, 0.6, 0.05, "bandpass", 3800, 2600, 1.5);
}

// ---------- Settings: Music and Sound effects ----------
// They switch on and off separately; M (and turning sound off) still turns all sound off. Sound
// is on exactly when Music or Sound effects (or both) can be heard. Remembered between visits.
const settings = {
  music: safeGet("shelf-music") !== "0",
  effects: safeGet("shelf-effects") !== "0",
};
soundSettings.effectsOff = !settings.effects; // (tone, in common.js, checks it)
function saveSoundSwitches() {
  safeSet("shelf-music", settings.music ? "1" : "0");
  safeSet("shelf-effects", settings.effects ? "1" : "0");
  soundSettings.effectsOff = !settings.effects;
}
// (toggleMute, in common.js, calls this) Turning sound on with both switches off switches both on,
// so there's something to hear.
soundSettings.onMute = (nowMuted) => {
  if (!nowMuted && !settings.music && !settings.effects) {
    settings.music = settings.effects = true;
    saveSoundSwitches();
  }
};
// What a switch shows: whether it's actually heard.
const settingOn = (k) => !muted && settings[k];
function toggleSetting(k) {
  if (settingOn(k)) {
    settings[k] = false; // heard: switch it off…
    saveSoundSwitches();
    if (!settings.music && !settings.effects) toggleMute(); // …and if that was the last, sound goes off too
  } else {
    settings[k] = true; // not heard: switch it on, and turn sound on too if it was all off
    saveSoundSwitches();
    if (muted) toggleMute();
  }
}

// ---------- Drawing helpers ----------

// An upright book standing on y = bottom: a rounded spine with a dark outline, lit down its left
// edge and shaded down its right, with bands (a pair near the top, one near the foot): white, or
// dark on a yellow book so they show. `color`: the spine's colour (the piece's own, by default).
function spine(x, bottom, w, h, p, color = p.color) {
  const top = bottom - h,
    ow = Math.max(1, Math.min(2, w * 0.12)); // the outline
  ctx.fillStyle = ARC.ink;
  roundRect(x, top, w, h, Math.min(2.5, w / 4));
  ctx.fillStyle = color;
  roundRect(x + ow, top + ow, w - 2 * ow, h - 2 * ow, Math.min(2, w / 5));
  R(x + ow, top + ow, Math.max(1, w * 0.2), h - 2 * ow, p.light);
  const sw = Math.max(1, w * 0.14);
  R(x + w - ow - sw, top + ow, sw, h - 2 * ow, p.dark);
  const band = p === PIECES.O ? "#7a4d00" : "rgba(255, 255, 255, 0.9)",
    bh = Math.max(1, h * 0.045);
  R(x + ow, top + h * 0.1, w - 2 * ow, bh, band);
  R(x + ow, top + h * 0.1 + bh * 1.8, w - 2 * ow, Math.max(1, bh * 0.6), band);
  R(x + ow, bottom - h * 0.16, w - 2 * ow, bh, band);
}
// A book lying on its side (resting on y = bottom), its spine facing out: the same look, turned.
function lyingSpine(x, bottom, w, h, p) {
  const top = bottom - h;
  ctx.fillStyle = ARC.ink;
  roundRect(x, top, w, h, 3);
  ctx.fillStyle = p.color;
  roundRect(x + 2, top + 2, w - 4, h - 4, 2);
  R(x + 2, top + 2, w - 4, Math.max(2, h * 0.18), p.light);
  R(x + 2, bottom - 2 - h * 0.14, w - 4, h * 0.14, p.dark);
  const band = p === PIECES.O ? "#7a4d00" : "rgba(255, 255, 255, 0.9)";
  for (const [bx, bw] of [[x + 10, 3], [x + 16, 2], [x + w - 18, 2], [x + w - 13, 3]]) R(bx, top + 3, bw, h - 6, band);
}
// A wooden shelf board (x, y: its top left; th: how thick), seen a little from above: its top face
// narrowing to the back, its front with a grain line and a dark lip, outlined, with a shadow under it.
function plank(x, y, w, th) {
  const topH = th * 0.42,
    inset = Math.min(th * 0.5, 6),
    fy = y + topH;
  R(x + 2, y + th, w - 4, th * 0.55, "rgba(0, 0, 0, 0.35)");
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = ARC.ink;
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(x + inset, y);
  ctx.lineTo(x + w - inset, y);
  ctx.lineTo(x + w, fy);
  ctx.lineTo(x, fy);
  ctx.closePath();
  ctx.fillStyle = WOOD.top;
  ctx.fill();
  ctx.stroke();
  R(x, fy, w, th - topH, WOOD.front);
  ctx.strokeRect(x, fy, w, th - topH);
  R(x + 1, fy + (th - topH) * 0.45, w - 2, Math.max(1, (th - topH) * 0.12), WOOD.grain);
  const lip = Math.max(1.5, th * 0.12);
  R(x + 1, y + th - lip - 0.8, w - 2, lip, WOOD.lip);
  ctx.lineJoin = "miter";
}
// A panel: dark, edged in cyan, with a hard shadow down and to the right.
function arcPanel(x, y, w, h, r = 6) {
  ctx.fillStyle = ARC.ink;
  roundRect(x + 3, y + 3, w, h, r);
  ctx.fillStyle = ARC.panel;
  roundRect(x, y, w, h, r);
  ctx.strokeStyle = ARC.edge;
  ctx.lineWidth = 2;
  ctx.stroke();
}
// Lettering in Bungee, with a hard shadow.
function arcText(str, x, y, px, color, align = "center", shadow = Math.max(1, Math.round(px / 9))) {
  if (shadow) text(str, x + shadow, y + shadow, arcFont(px), ARC.ink, align);
  text(str, x, y, arcFont(px), color, align);
}
// The largest size (from `px` down) at which `str` fits in `maxW`.
function fitSize(str, px, maxW, min = 12) {
  ctx.font = arcFont(px);
  while (px > min && ctx.measureText(str).width > maxW) ctx.font = arcFont(--px);
  return px;
}

// One cell = two upright books side by side, standing on the cell's shelf (the design from before
// the arcade look, in its colours): flat spines outlined in ink, the second in the lighter shade, a
// dark strip down each one's left edge, and two short yellow bars (near the top and the foot) across
// the middle (dark on a yellow book, so they show). `v` (1–4) picks which of the two is shorter.
function drawBook(x, y, size, p, v) {
  const half = size / 2,
    bits = v - 1,
    bottom = y + size - 3,
    ow = size < 20 ? 1 : 1.5, // (the outline: thinner on the little books)
    bar = Math.max(1, size * 0.06),
    gold = p === PIECES.O ? "#7a4d00" : ARC.yellow;
  for (let i = 0; i < 2; i++) {
    const sx = x + i * half + 0.5,
      w = half - 1,
      top = y + ((bits >> i) & 1 ? size * 0.16 : size * 0.05),
      h = bottom - top;
    ctx.fillStyle = ARC.ink;
    roundRect(sx, top, w, h, 2);
    ctx.fillStyle = i ? p.light : p.color;
    roundRect(sx + ow, top + ow, w - 2 * ow, h - 2 * ow, 1.5);
    R(sx + ow, top + ow, Math.max(1, half * 0.22), h - 2 * ow, p.dark);
    R(sx + half * 0.3, top + size * 0.1, half * 0.5, bar, gold);
    R(sx + half * 0.3, bottom - size * 0.2, half * 0.5, bar, gold);
  }
}

// The room: dark navy, with a faint grid.
function drawRoom() {
  R(0, -TOP, W, H + 2 * TOP, ARC.room);
  for (let x = 0; x <= W; x += 40) R(x, -TOP, 1, H + 2 * TOP, ARC.grid);
  for (let y = -TOP - ((-TOP % 40) + 40) % 40; y <= H + TOP; y += 40) R(0, y, W, 1, ARC.grid);
}
// Cover the whole screen (in full screen, that reaches past the layout, above and below).
function fillScreen(color) {
  ctx.fillStyle = color;
  ctx.fillRect(0, -TOP, W, H + 2 * TOP);
}

// The bookcase (the board "Game shelves" F): a wooden cabinet (side boards lit on the left and
// shaded on the right, a crown along the top, outlined in ink, with a hard shadow), its back the
// game's dark blue with a faint stripe down every other column. (Its planks: see drawBoard.)
// (bx, by: the inside's top left; frame: the side boards' width. Also How to play's little ones.)
function drawBookcase(bx, by, cols, rows, cell, frame = FRAME) {
  const bw = cols * cell,
    bh = rows * cell,
    k = frame / 12, // (the game's is 12)
    x = bx - frame,
    y = by - frame,
    w = bw + 2 * frame,
    h = bh + 2 * frame;
  R(x + 4 * k, y + 4 * k, w, h, ARC.ink);
  R(x, y, w, h, WOOD.front);
  R(x + 3 * k, y + 3 * k, 3 * k, h - 6 * k, WOOD.top); // light down the left board…
  R(x + w - 6 * k, y + 3 * k, 3 * k, h - 6 * k, WOOD.lip); // …dark down the right
  for (let gy = y + 40 * k; gy < y + h - 20 * k; gy += 97 * k) {
    R(x + 7 * k, gy, 2 * k, 30 * k, WOOD.grain);
    R(x + w - 9 * k, gy + 44 * k, 2 * k, Math.max(0, Math.min(26 * k, y + h - 6 * k - gy - 44 * k)), WOOD.grain);
  }
  ctx.strokeStyle = ARC.ink;
  ctx.lineWidth = 2;
  ctx.strokeRect(x, y, w, h);
  // the crown
  R(x - 6 * k, y - 6 * k, w + 12 * k, 9 * k, ARC.ink);
  R(x - 5 * k, y - 5 * k, w + 10 * k, 7 * k, WOOD.front);
  R(x - 5 * k, y - 5 * k, w + 10 * k, 2 * k, WOOD.top);
  R(x - 5 * k, y, w + 10 * k, 2 * k, WOOD.lip);
  // the back
  R(bx, by, bw, bh, ARC.back);
  for (let c = 1; c < cols; c += 2) R(bx + c * cell, by, cell, bh, "rgba(120, 140, 255, 0.09)");
  ctx.strokeRect(bx, by, bw, bh);
}
// Its shelves: a plank along the foot of every row (drawn over the books' feet)
function drawPlanks(bx, by, cols, rows, cell) {
  const th = Math.max(4, cell * 0.26); // (11 in the game)
  for (let r = 1; r <= rows; r++) plank(bx, by + r * cell - th * 0.55, cols * cell, th);
}
// A book on the shelves: as it is, with its special book's marks, or heavy (grey, with two dark
// straps round it). (marks: false leaves the marks off, for the board, which draws them over its
// planks: see drawBoard.)
function drawBoardBook(x, y, cell, size = CELL, marks = true) {
  if (!cell.heavy) {
    drawBook(x, y, size, PIECES[cell.t], cell.v);
    if (marks) drawBookMarks(x, y, cell, size);
    return;
  }
  drawBook(x, y, size, HEAVY, cell.v);
  for (const sy of [0.36, 0.66]) {
    R(x + 1, y + size * sy, size - 2, size * 0.1, ARC.ink);
    R(x + 2, y + size * sy + 1, size - 4, size * 0.1 - 2, "#2e3240");
  }
}
// A special book's marks: the overdue book's red tag; the book drop's slot and its gold tag.
function drawBookMarks(x, y, cell, size = CELL) {
  if (cell.due) drawDueTag(x, y, cell.due, size);
  if (cell.drop) {
    drawSlot(x, y, size);
    drawDueTag(x, y, cell.drop, size, true);
  }
}
// The same, for a book in a bundle not yet shelved (falling, or on the cart): its kind, with a full count.
function drawSpecialMarks(x, y, kind, size = CELL) {
  if (kind === SPECIAL.overdue) drawBookMarks(x, y, { due: OVERDUE_DROPS }, size);
  if (kind === SPECIAL.drop) drawBookMarks(x, y, { drop: DROP_DROPS }, size);
}
// The book drop's mark: a return slot across the middle of the book (a dark slot in a gold frame).
function drawSlot(x, y, size = CELL) {
  const w = size * 0.62,
    h = size * 0.2,
    sx = x + (size - w) / 2,
    sy = y + size * 0.52;
  ctx.fillStyle = ARC.ink;
  roundRect(sx - 1, sy - 1, w + 2, h + 2, 3);
  ctx.fillStyle = ARC.yellow;
  roundRect(sx, sy, w, h, 2);
  ctx.fillStyle = ARC.ink;
  roundRect(sx + h * 0.3, sy + h * 0.3, w - h * 0.6, h * 0.4, 1);
}
// The countdown tag: a little label on the book's top corner, with the bundles left: red for the
// overdue book (a punishment coming), gold for the book drop
function drawDueTag(x, y, left, size = CELL, gold = false) {
  const w = size * 0.46,
    h = size * 0.36,
    tx = x + size - w - 1,
    ty = y + 1;
  ctx.fillStyle = ARC.ink;
  roundRect(tx - 1, ty - 1, w + 2, h + 2, 4);
  const flash = left <= 2 && Math.floor(time / 250) % 2, // (flashing, nearly out)
    color = gold ? ARC.yellow : ARC.pink,
    ink = gold ? ARC.ink : "#ffffff";
  ctx.fillStyle = flash ? "#ffffff" : color;
  roundRect(tx, ty, w, h, 3);
  ctx.textBaseline = "middle";
  text(String(left), tx + w / 2, ty + h / 2 + 1, arcFont(Math.round(h * 0.75)), flash ? color : ink);
  ctx.textBaseline = "alphabetic";
}
function drawBoard() {
  const bw = COLS * CELL,
    bh = ROWS * CELL;
  // the stack near the top: the bookcase sways (more the higher it is), as the music's danger
  // layer plays (not for anyone who asks for less motion)
  ctx.save();
  if (state === "playing" && !BG_CALM) {
    const k = dangerLevel();
    if (k > 0) {
      const ax = BX + bw / 2,
        ay = BY + bh + FRAME;
      ctx.translate(ax, ay);
      ctx.rotate(Math.sin(time * 0.011) * 0.0045 * k);
      ctx.translate(-ax, -ay);
    }
  }
  drawBookcase(BX, BY, COLS, ROWS, CELL);

  // shelved books, and the planks in front of their feet
  for (let r = 0; r < ROWS; r++)
    for (let c = 0; c < COLS; c++) {
      const cell = board[r][c];
      if (cell) drawBoardBook(BX + c * CELL, BY + r * CELL, cell, CELL, false);
    }
  drawPlanks(BX, BY, COLS, ROWS, CELL);
  // over the planks, so no shelf hides them: a book drop's chain (each book linked to it, outlined
  // in gold), or the books it's returning (flashing gold); then the special books' marks
  let chain = returning;
  if (!chain)
    for (let r = 0; r < ROWS && !chain; r++) {
      const c = board[r].findIndex((cell) => cell && cell.drop);
      if (c >= 0) chain = linkedBooks(r, c);
    }
  if (chain) {
    ctx.save();
    if (returning) {
      ctx.globalAlpha = 0.35 + 0.35 * Math.sin(time * 0.04);
      ctx.fillStyle = ARC.yellow;
    }
    ctx.strokeStyle = ARC.yellow;
    ctx.lineWidth = 2;
    for (let r = 0; r < ROWS; r++)
      for (let c = 0; c < COLS; c++)
        if (chain.has(board[r][c])) {
          if (returning) ctx.fillRect(BX + c * CELL + 1, BY + r * CELL + 1, CELL - 2, CELL - 2);
          else ctx.strokeRect(BX + c * CELL + 2, BY + r * CELL + 2, CELL - 4, CELL - 4);
        }
    ctx.restore();
  }
  for (let r = 0; r < ROWS; r++)
    for (let c = 0; c < COLS; c++) {
      const cell = board[r][c];
      if (cell && !cell.heavy) drawBookMarks(BX + c * CELL, BY + r * CELL, cell);
    }

  // flash the shelves being cleared
  if (clearing) {
    const a = 0.45 + 0.45 * Math.sin(time * 0.05);
    for (const r of clearingRows) R(BX, BY + r * CELL, bw, CELL, `rgba(255, 255, 255, ${a})`);
  }

  if (piece && state !== "ready") {
    const p = PIECES[piece.type];
    // ghost: where the piece will land (a dashed outline in its colour, glowing in it too, so it
    // stands out)
    if (state === "playing") {
      const gy = piece.y + dropDistance();
      // the glow: each block filled faintly in its colour, blurred out round it
      ctx.save();
      ctx.shadowColor = p.color;
      ctx.shadowBlur = CELL * 0.6;
      ctx.globalAlpha = 0.3;
      forEachCell(piece.m, piece.x, gy, (bx, by) => {
        if (by >= 0) R(BX + bx * CELL + 3, BY + by * CELL + 3, CELL - 6, CELL - 6, p.color);
      });
      ctx.globalAlpha = 1;
      ctx.shadowBlur = CELL * 0.3;
      ctx.strokeStyle = p.color;
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 3]);
      forEachCell(piece.m, piece.x, gy, (bx, by) => {
        if (by < 0) return;
        R(BX + bx * CELL + 3, BY + by * CELL + 3, CELL - 6, CELL - 6, "rgba(255, 255, 255, 0.05)");
        ctx.strokeRect(BX + bx * CELL + 3, BY + by * CELL + 3, CELL - 6, CELL - 6);
      });
      ctx.setLineDash([]);
      ctx.restore();
    }
    // the falling bundle (only while it falls: once it settles it's on the board, drawn above,
    // without it): a glow in its colour behind it, then its books
    ctx.save();
    ctx.shadowColor = p.color;
    ctx.shadowBlur = CELL * 0.9;
    ctx.globalAlpha = 0.75;
    for (let pass = 0; pass < 2; pass++) // (twice over: stronger)
      forEachCell(piece.m, piece.x, piece.y, (bx, by) => {
        if (by >= 0) R(BX + bx * CELL + 3, BY + by * CELL + 3, CELL - 6, CELL - 6, p.color);
      });
    ctx.restore();
    forEachCell(piece.m, piece.x, piece.y, (bx, by, v) => {
      if (by < 0) return;
      drawBook(BX + bx * CELL, BY + by * CELL, CELL, p, bookLook(v));
      drawSpecialMarks(BX + bx * CELL, BY + by * CELL, specialKind(v));
    });
  }

  if (state === "over") R(BX, BY, bw, bh, "rgba(0, 0, 0, 0.45)");
  ctx.restore();
}

// Small preview of a piece, centered on (cx, cy).
// Into a game from the start page, and back out of one (Quit, or Menu after a game over): a swarm
// of bundles. A thick band of them, packed tight, pours down the screen like a curtain: below it
// the screen being left (as it was when the button was pressed), above it the new one, so as the
// band falls past the old screen is swept away. The books knock as they go.
const SWARM = {
  ms: 1100, // the whole fall, top to bottom
  band: 1000, // the band's height
  size: 92, // its bundles' blocks
};
let swarm = null; // { img (the screen it left), at, bundles: [{ type, x, y (in the band), drift }] }
function swarmFrom() {
  const img = document.createElement("canvas");
  img.width = canvas.width;
  img.height = canvas.height;
  img.getContext("2d").drawImage(canvas, 0, 0);
  const bundles = [];
  for (let y = 0; y < SWARM.band; y += SWARM.size * 1.4)
    for (let x = -20; x < W + 20; x += SWARM.size * 2.4)
      bundles.push({
        type: TYPES[Math.floor(Math.random() * TYPES.length)],
        x: x + (Math.random() - 0.5) * SWARM.size * 1.6,
        y: y + (Math.random() - 0.5) * SWARM.size,
        drift: (Math.random() - 0.5) * 90, // (some fall a little faster, some slower)
      });
  swarm = { img, at: time, bundles };
  fade = null;
  // a tumble of books: a run of knocks, quick then spreading out
  for (let i = 0; i < 10; i++) tone(240 + Math.random() * 140, 110, 0.06, "triangle", 0.07, i * 0.06 + i * i * 0.004);
}
function drawSwarm() {
  if (!swarm) return;
  const t = (time - swarm.at) / SWARM.ms;
  if (t >= 1 || swarm.img.width !== canvas.width || swarm.img.height !== canvas.height) return (swarm = null);
  const e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2, // (eased in and out)
    band = SWARM.band,
    top = -TOP - band + e * (H + 2 * TOP + band), // the band's top
    edge = top + band - SWARM.size * 2; // the screen it left shows below here
  // the screen it left, below the band
  if (edge < H + TOP) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, edge, W, H + TOP - edge);
    ctx.clip();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(swarm.img, 0, 0);
    ctx.restore();
  }
  // the band: dark behind, packed with bundles
  R(0, top + SWARM.size * 2, W, band - SWARM.size * 4, ARC.back);
  for (const b of swarm.bundles) drawMini(b.type, b.x, top + b.y + b.drift * (e - 0.5), SWARM.size);
}
// (special: { i: which of its books is a special book, counting row by row, kind }; null for none)
function drawMini(type, cx, cy, size, special = null) {
  const p = PIECES[type];
  const cells = [];
  forEachCell(p.m, 0, 0, (c, r) => cells.push([c, r]));
  const minC = Math.min(...cells.map((a) => a[0])),
    maxC = Math.max(...cells.map((a) => a[0]));
  const minR = Math.min(...cells.map((a) => a[1])),
    maxR = Math.max(...cells.map((a) => a[1]));
  const w = (maxC - minC + 1) * size,
    h = (maxR - minR + 1) * size;
  cells.forEach(([c, r], i) => {
    const bx = cx - w / 2 + (c - minC) * size,
      by = cy - h / 2 + (r - minR) * size;
    drawBook(bx, by, size, p, 1 + ((r * 3 + c) % 4));
    if (special && i === special.i) drawSpecialMarks(bx, by, special.kind, size);
  });
}

// A panel, and its title (if any) in its top left.
function panelBox(x, y, w, h, title) {
  arcPanel(x, y, w, h);
  if (title) text(title, x + 10, y + 20, arcFont(11), ARC.dim, "left");
}
// Each score's colour.
const STAT_COLORS = { SCORE: ARC.yellow, SHELVES: ARC.edge, LEVEL: ARC.green, BEST: ARC.pink };

// Desktop: the panel down the right: the logo on its own panel, Next (just the one coming), Hold,
// then the scores.
function drawSidePanel() {
  arcPanel(PX, BY - 12, PW, 52);
  drawArcLogo(PX + PW / 2, BY + 14, 22);

  panelBox(PX, BY + 52, PW, 82, "NEXT");
  if (queue.length && state !== "ready") drawMini(queue[0], PX + PW / 2, BY + 52 + 50, 16, nextSpecial);

  panelBox(PX, BY + 146, PW, 82, touchOnly ? "HOLD" : "HOLD (C)");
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
    const y = sy + 34 + i * 76,
      str = Number(value).toLocaleString();
    text(label, PX + 14, y, arcFont(11), ARC.dim, "left");
    arcText(str, PX + 14, y + 32, fitSize(str, 26, PW - 30), STAT_COLORS[label], "left", 3);
  });
}

// Full screen: the header (a panel with the logo and the scores), and the top of the book cart
// under the bookcase, with the next bundle and the one on hold on it.
function drawPanel() {
  if (SIDE) return drawSidePanel();
  const playing = state !== "ready";

  // the header (board "Gameplay header" C): one sign the width of the screen. The pause button in
  // its left end; then the score, big (the best under it); a divider; and shelves and level, two
  // rows at the right end. One gap (SIGN_PAD) all through; everything centred up and down.
  const x = SIGN_X,
    y = HEAD_Y,
    w = SIGN_W,
    h = HEAD_H,
    P = SIGN_PAD;
  panelBox(x, y, w, h, "");
  if (playing) drawPauseButton();
  const rowH = 39,
    rowGap = 8,
    rw = 176,
    rx = x + w - P - rw,
    divX = rx - P;
  [["SHELVES", lines ?? 0], ["LEVEL", level ?? 1]].forEach(([label, value], i) => {
    const ry = y + (h - 2 * rowH - rowGap) / 2 + i * (rowH + rowGap);
    ctx.fillStyle = ARC.back;
    roundRect(rx, ry, rw, rowH, 8);
    ctx.textBaseline = "middle";
    text(label, rx + 14, ry + rowH / 2 + 1, arcFont(12), ARC.dim, "left");
    arcText(Number(value).toLocaleString(), rx + rw - 14, ry + rowH / 2 + 2, 24, STAT_COLORS[label], "right", 2);
    ctx.textBaseline = "alphabetic";
  });
  R(divX - 1, y + P, 2, h - 2 * P, "rgba(255, 255, 255, 0.08)");
  // the score, between the pause button and the divider (a long one shrinks to fit), and the best
  // score small under it (once it's beaten: "New best!")
  const sx = pauseBtn().x + START_BTN + P,
    str = Number(score ?? 0).toLocaleString(),
    beat = best > 0 && (score ?? 0) > best,
    bestStr = beat ? "NEW BEST!" : "BEST " + Math.max(best, score ?? 0).toLocaleString();
  text("SCORE", sx, y + 33, arcFont(14), ARC.dim, "left");
  arcText(str, sx - 2, y + 79, fitSize(str, 48, divX - P - sx), ARC.yellow, "left", 4);
  text(bestStr, sx, y + 97, arcFont(11), beat ? ARC.pink : ARC.dim, "left");

  drawCart(playing && queue.length ? queue[0] : null, playing ? holdType : null);
}

// Full screen: the top of a book cart, rolled up from below the screen and as wide as it: a
// library book truck (Dewey Dash's cart, scaled up) in the arcade look: pink, outlined in ink,
// lit down one side. Its end panels each have a handle loop standing up above the top shelf; the
// shelf under that one is packed with books. The next bundle stands on the top shelf on the left
// and the one on hold on the right (faded once it's been used this turn), each over a name tag.
const CART = { body: "#ff4d6d", light: "#ff94a7", shade: "#ad344a", back: "#5a1a2b" };
function drawCart(next, held) {
  const s = 2.3,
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
    rise = 16 * s,
    ink = (rx, ry, rw, rh) => {
      ctx.strokeStyle = ARC.ink;
      ctx.lineWidth = 2;
      ctx.strokeRect(rx, ry, rw, rh);
    };
  R(inX, top, inW, bottom - top + lip, c.back); // the middle divider, behind the books
  // the books on the shelf under the top one, packed in (the same every time)
  const rnd = seeded(29),
    room = mid - top - lip - 3 * s;
  for (let bx = inX + 3 * s; bx < inX + inW - 9 * s; ) {
    const bw = (6 + rnd() * 6) * s,
      bh = room * (0.68 + rnd() * 0.32),
      p = PIECES[TYPES[Math.floor(rnd() * TYPES.length)]];
    spine(bx, mid, bw, bh, p);
    bx += bw + s;
  }
  // its lip
  R(inX, mid, inW, lip, c.body);
  R(inX, mid, inW, 1.5 * s, c.light);
  ink(inX, mid, inW, lip);
  // the end panels, each with its handle loop: a rounded tube standing up above the top shelf
  for (const px of [x, x + w - pw]) {
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    for (const [color, lw, dx] of [[ARC.ink, 4 * s + 4, 0], [c.body, 4 * s, 0], [c.light, 1.2 * s, -0.8 * s]]) {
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
    R(px, top, pw, H + TOP - top, c.body);
    R(px + 1.5 * s, top + 4 * s, 2 * s, H + TOP - top, c.light);
    R(px + pw - 2 * s, top, 2 * s, H + TOP - top, c.shade);
    ink(px, top, pw, H + TOP - top + 4);
  }
  // the top shelf
  R(inX - 2 * s, top, inW + 4 * s, 6 * s, c.body);
  R(inX - 2 * s, top, inW + 4 * s, 1.5 * s, c.light);
  R(inX - 2 * s, top + 6 * s, inW + 4 * s, 1.5 * s, c.shade);
  ink(inX - 2 * s, top, inW + 4 * s, 7.5 * s);
  // the two spots on the top shelf: each a name tag (dark, edged in cyan), and a bundle over it
  const spot = (cx, label, type, alpha, special = null) => {
    ctx.font = arcFont(16);
    const cw = ctx.measureText(label).width + 28,
      ch = 32,
      x0 = cx - cw / 2,
      y0 = top + 4 * s;
    ctx.fillStyle = ARC.ink;
    roundRect(x0 + 2, y0 + 2, cw, ch, 5);
    ctx.fillStyle = ARC.panel;
    roundRect(x0, y0, cw, ch, 5);
    ctx.strokeStyle = ARC.edge;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.textBaseline = "middle";
    text(label, cx, y0 + ch / 2 + 2, arcFont(16), ARC.yellow);
    ctx.textBaseline = "alphabetic";
    if (!type) return;
    const rows = PIECES[type].m.filter((row) => row.some(Boolean)).length;
    ctx.globalAlpha = alpha;
    drawMini(type, cx, top - (rows * CART_CELL) / 2, CART_CELL, special);
    ctx.globalAlpha = 1;
  };
  const off = Math.round(inW / 4);
  spot(W / 2 - off, "NEXT", next, 1, next ? nextSpecial : null); // (with its special book's tag)
  spot(W / 2 + off, "ON HOLD", held, holdUsed ? 0.4 : 1);
}

// ---------- Start page, How to play, and buttons ----------
// The start page is a big bookcase: the logo (big) and the settings gear in the open space at the
// top, Play on How to play on the shelf below, the best score on the bottom (see drawStartPage).

// Each screen's buttons (null: a screen without any). Ones with `primary` are gold; a `toggle`
// is drawn as a switch, on or off. (The settings gear isn't one of them: see settingsBtn.)
// The cards over a screen (the pause screen, Settings, "Quit this game?", game over) are drawn bigger than
// they're laid out: MODAL_K times, about their middles. Their buttons are scaled to match here, so
// taps and clicks land on them; inside the cards they're drawn as laid out (see cardButtons).
const MODAL_K = 1.3;
function modalCentre(st) {
  if (st === "paused") return [W / 2, (PAUSE_TOP + PAUSE_SHELVES[2] + 30) / 2];
  if (st === "settings") return [W / 2, SET_Y + 178];
  if (st === "confirm") return [W / 2, CONFIRM_Y + 135];
  if (st === "over") return [W / 2, (OVER_TOP + OVER_SHELVES[3] + 30) / 2];
  return null;
}
// Draw what follows at the card's size (until ctx.restore()).
function modalIn(st) {
  const [cx, cy] = modalCentre(st);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(MODAL_K, MODAL_K);
  ctx.translate(-cx, -cy);
}
function buttons(st = state) {
  const list = cardButtons(st),
    c = list && modalCentre(st);
  if (!c) return list;
  const k = MODAL_K;
  return list.map((b) => ({ ...b, x: c[0] + (b.x - c[0]) * k, y: c[1] + (b.y - c[1]) * k, w: b.w * k, h: b.h * k }));
}
// Each screen's buttons, as laid out (before a card's scaling: see buttons).
function cardButtons(st = state) {
  if (st === "confirm")
    return [
      { x: W / 2 - 130, y: CONFIRM_Y + 142, w: 260, h: 46, label: "Keep playing", act: cancelQuit, primary: true },
      { x: W / 2 - 130, y: CONFIRM_Y + 202, w: 260, h: 44, label: "Quit", act: quitGame, danger: true },
    ];
  if (st === "settings")
    return [
      { x: W / 2 - 130, y: SET_Y + 88, w: 260, h: 50, label: "Music", toggle: () => settingOn("music"), act: () => toggleSetting("music") },
      { x: W / 2 - 130, y: SET_Y + 148, w: 260, h: 50, label: "Sound FX", toggle: () => settingOn("effects"), act: () => toggleSetting("effects") },
      // From a paused game, Quit game takes Reset progress's place (resetting then would wipe the
      // best score the game may be about to beat).
      settingsFrom === "paused" || settingsFrom === "countdown"
        ? { x: W / 2 - 130, y: SET_Y + 216, w: 260, h: 44, label: "Quit game", act: askQuit }
        : { x: W / 2 - 130, y: SET_Y + 216, w: 260, h: 44, label: "Reset progress", reset: true, act: pressReset },
      { x: W / 2 - 80, y: SET_Y + 278, w: 160, h: 46, label: "Done", act: closeSettings, primary: true },
      // Out of a game: a house in the card's top left corner, back to all the games (see goHome)
      ...(settingsFrom === "paused" || settingsFrom === "countdown" || window.TEST_MODE
        ? []
        : [{ x: W / 2 - 160 + 14, y: SET_Y + 14, w: 40, h: 40, label: "All games", house: true, act: goHome }]),
    ];
  if (st === "ready")
    return [
      // two books lying on the first shelf, Play on top of How to play, their right ends lined up
      { x: W / 2 - 142, y: SHELVES[0] - 52 - 66, w: 284, h: 66, label: "Play", act: startGame, book: PIECES.O },
      { x: W / 2 + 142 - 240, y: SHELVES[0] - 52, w: 240, h: 52, label: "How to play", act: openHelp, book: PIECES.I },
    ];
  if (st === "help") {
    // (on the scrolling page: see drawHelp) Back and the menu button, pinned in the bar at the top;
    // then the chapters, while the menu's open, or Play lying on Back to menu on the shelf at the end
    const pinned = [
      { x: 16, y: -TOP + 24, w: 110, h: 44, label: "‹ Back", act: openStart },
      { x: W - 60, y: -TOP + 24, w: 44, h: 44, menu: true, act: toggleHelpMenu },
    ];
    if (helpMenu)
      return pinned.concat(
        HELP_CHAPTERS.map((c, i) => ({
          x: W - 16 - HELP_MENU_W + 10,
          y: -TOP + HELP_HEAD + 20 + i * HELP_ITEM_H,
          w: HELP_MENU_W - 20,
          h: HELP_ITEM_H - 6,
          chapter: i,
          act: () => {
            helpMenu = false;
            sel = 1;
            helpGoTo(i);
          },
        })),
      );
    const end = helpLayout().end - TOP - helpScroll;
    return pinned.concat([
      { x: W / 2 - 142, y: end - 52 - 66, w: 284, h: 66, label: "Play", act: startGame, book: PIECES.O },
      { x: W / 2 + 142 - 240, y: end - 52, w: 240, h: 52, label: "Back to menu", act: openStart, book: PIECES.I },
    ]);
  }
  if (st === "paused")
    return [
      // two books lying on the pause bookcase's shelves (see drawPaused)
      { x: W / 2 - 104, y: PAUSE_SHELVES[1] - 58, w: 208, h: 56, label: "Resume", act: togglePause, book: PIECES.O },
      { x: W / 2 - 134, y: PAUSE_SHELVES[2] - 48, w: 156, h: 46, label: "Settings", act: openSettings, book: PIECES.I },
      { x: W / 2 + 30, y: PAUSE_SHELVES[2] - 48, w: 104, h: 46, label: "Quit", act: askQuit, book: PIECES.Z },
    ];
  if (st === "over")
    return [
      // two books lying on the game-over bookcase's shelves (see drawOver)
      { x: W / 2 - 112, y: OVER_SHELVES[2] - 58, w: 224, h: 56, label: "Play again", act: startGame, book: PIECES.O },
      { x: W / 2 - 84, y: OVER_SHELVES[3] - 48, w: 168, h: 46, label: "Menu", act: () => openStart(true), book: PIECES.I },
    ];
  return null;
}
// Back to the start page (quitting, Menu after a game, or Back from How to play): the screen it
// left fades away over it, as going into a game does (see fadeFrom).
// (swarming: out of a game, under a swarm of bundles; see swarmFrom)
function openStart(swarming = false) {
  if (swarming && !BG_CALM) swarmFrom();
  else fadeFrom(FADE_MS);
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
  openStart(true);
}
// A button pressed (by key, click or tap). Just after a game ends they wait a moment, so a key
// still being hammered from the game doesn't start the next one straight away.
const OVER_WAIT = 700;
function press(b) {
  if (state === "over" && time - overAt < OVER_WAIT) return;
  sfx.click();
  b.act();
}

// A button drawn as a book lying on its side: its spine faces out, with bands at each end and its
// name across the middle. Picked, it has a white ring around it (it doesn't lift: it's resting on
// the book or shelf under it).
function drawBookButton(b, picked) {
  const { x, y, w, h, book: p } = b,
    big = h >= 60;
  R(x + 3, y + (big ? 6 : 4), w, h, "rgba(0, 0, 0, 0.45)");
  lyingSpine(x, y + h, w, h, p);
  ctx.textBaseline = "middle";
  const label = b.label.toUpperCase(),
    px = big ? 28 : 17;
  if (p === PIECES.O) text(label, x + w / 2, y + h / 2 + 2, arcFont(px), ARC.ink);
  else arcText(label, x + w / 2, y + h / 2 + 2, px, "#ffffff", "center", 2);
  ctx.textBaseline = "alphabetic";
  if (picked) pickedRing(x - 6, y - 6, w + 12, h + 14, 10);
}
// The ring around the picked button.
function pickedRing(x, y, w, h, r) {
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 3;
  ctx.fillStyle = "transparent";
  roundRect(x + 1.5, y + 1.5, w - 3, h - 3, r); // (just its outline)
  ctx.stroke();
}

function drawButton(b, picked) {
  if (b.toggle) return drawToggle(b, picked);
  if (b.chapter !== undefined) return drawChapterItem(b, picked);
  if (b.menu) return drawMenuButton(b, picked);
  if (b.reset) return drawResetButton(b, picked);
  if (b.house) return drawHouseButton(b, picked);
  if (b.danger) return drawDangerButton(b, picked);
  if (b.book) return drawBookButton(b, picked);
  const lift = picked ? 2 : 0;
  // its shadow, then the button: yellow (the main one) or a dark panel edged in cyan
  ctx.fillStyle = ARC.ink;
  roundRect(b.x + 3, b.y + 3, b.w, b.h, 8);
  ctx.fillStyle = b.primary ? ARC.yellow : ARC.panel;
  roundRect(b.x, b.y - lift, b.w, b.h, 8);
  ctx.strokeStyle = b.primary ? ARC.ink : ARC.edge;
  ctx.lineWidth = 2;
  ctx.stroke();
  if (picked) pickedRing(b.x - 5, b.y - lift - 5, b.w + 10, b.h + 10, 12);
  ctx.textBaseline = "middle";
  text(b.label.toUpperCase(), b.x + b.w / 2, b.y - lift + b.h / 2 + 2, arcFont(b.big ? 22 : 17), b.primary ? ARC.ink : "#ffffff");
  ctx.textBaseline = "alphabetic";
}
function drawButtons(st = state, inCard = false) {
  // (a screen drawn under Settings shows its buttons, with none of them picked; inCard: inside a
  // card drawn bigger, so as laid out)
  (inCard ? cardButtons : buttons)(st).forEach((b, i) => drawButton(b, st === state && i === sel));
}

// ---------- Settings ----------
const SET_Y = H / 2 - 182; // the Settings card's top
// A gear in the top left corner (on every screen but game over: on the start page it sits inside
// the bookcase's top left corner) opens Settings over whatever is showing; opened during a game, it pauses it. Done (or
// Esc) goes back.
function settingsBtn() {
  const st = underState();
  if (st === "ready") return { x: GEAR_X, y: -TOP + CASE_SIDE + 8, w: START_BTN, h: START_BTN }; // (Dewey Dash phone size)
  if (st === "help") return { x: W - 56, y: -TOP + 26, w: 40, h: 40 }; // (in the pinned bar)
  return { x: 8, y: SIDE ? 8 : HEAD_Y, w: 40, h: 40 };
}
function settingsShown() {
  return state === "ready"; // (in a game, the corner has the pause button; Settings is on the pause card)
}
// In a game: the pause button, in the header's corner (where the start page has its gear)
function pauseBtn() {
  // (the start page's size, in the header's left end, centred up and down)
  return { x: SIGN_X + SIGN_PAD, y: SIDE ? 8 : HEAD_Y + (HEAD_H - START_BTN) / 2, w: START_BTN, h: START_BTN };
}
const pauseShown = () => state === "playing" || state === "countdown";
function drawPauseButton() {
  const b = pauseBtn(),
    cx = b.x + b.w / 2,
    cy = b.y + b.h / 2;
  ctx.fillStyle = ARC.ink;
  roundRect(b.x, b.y + 3, b.w, b.h, 8);
  ctx.fillStyle = ARC.panel;
  roundRect(b.x, b.y, b.w, b.h, 8);
  ctx.strokeStyle = ARC.edge;
  ctx.lineWidth = 2;
  ctx.stroke();
  // two bars (sized to the button)
  const k = b.h / 40;
  R(cx - 8 * k, cy - 9 * k, 6 * k, 18 * k, ARC.yellow);
  R(cx + 2 * k, cy - 9 * k, 6 * k, 18 * k, ARC.yellow);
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
  sel = settingsFrom === "help" ? HELP_PLAY : settingsFrom === "paused" ? 1 : 0; // (paused: back on Settings)
}
function drawSettingsButton() {
  const b = settingsBtn(),
    cx = b.x + b.w / 2,
    cy = b.y + b.h / 2;
  ctx.fillStyle = ARC.ink;
  roundRect(b.x, b.y + 3, b.w, b.h, 8);
  ctx.fillStyle = ARC.panel;
  roundRect(b.x, b.y, b.w, b.h, 8);
  ctx.strokeStyle = ARC.edge;
  ctx.lineWidth = 2;
  ctx.stroke();
  // the gear: eight teeth round a ring (drawn for a 40px button, and scaled to this one)
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(b.h / 40, b.h / 40);
  ctx.translate(-cx, -cy);
  ctx.fillStyle = ARC.yellow;
  ctx.beginPath();
  for (let i = 0; i < 16; i++) {
    const a0 = (i / 16) * Math.PI * 2 - Math.PI / 16,
      a1 = a0 + Math.PI / 8,
      r = i % 2 ? 9.5 : 13;
    ctx.arc(cx, cy, r, a0, a1);
  }
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = ARC.panel;
  ctx.beginPath();
  ctx.arc(cx, cy, 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}
// "Quit this game?": asked before quitting (Quit on the pause screen, or Quit game in Settings).
// Keep playing (picked to start with, and Esc) goes back to where it was asked; Quit quits.
const CONFIRM_Y = H / 2 - 130; // its card's top
function askQuit() {
  quitFrom = state;
  state = "confirm";
  sel = 0; // (Keep playing)
}
function cancelQuit() {
  state = quitFrom;
  sel = 2; // (back on the Quit button it came from: the third on the pause card and in Settings)
}
function drawConfirm() {
  fillScreen("rgba(5, 6, 13, 0.7)");
  modalIn("confirm");
  const pw = 340,
    ph = 270,
    px = W / 2 - pw / 2,
    py = CONFIRM_Y;
  arcPanel(px, py, pw, ph, 12);
  arcText("QUIT THIS GAME?", W / 2, py + 50, 24, ARC.pink);
  R(W / 2 - 44, py + 62, 88, 3, ARC.yellow);
  text("You'll go back to the start page,", W / 2, py + 92, BODY_FONT, ARC.text);
  text("and this game will end.", W / 2, py + 114, BODY_FONT, ARC.text);
  drawButtons("confirm", true);
  ctx.restore();
}
// A button for something that can't be undone: pink, like Reset progress.
function drawDangerButton(b, picked) {
  ctx.fillStyle = "rgba(255, 77, 109, 0.14)";
  roundRect(b.x, b.y, b.w, b.h, 8);
  ctx.strokeStyle = ARC.pink;
  ctx.lineWidth = 2;
  ctx.stroke();
  if (picked) pickedRing(b.x - 5, b.y - 5, b.w + 10, b.h + 10, 12);
  ctx.textBaseline = "middle";
  text(b.label.toUpperCase(), b.x + b.w / 2, b.y + b.h / 2 + 2, arcFont(17), "#ff94a7");
  ctx.textBaseline = "alphabetic";
}
// Under the start page's gear: the Sound button (as in Dewey Dash), which turns all sound on and
// off, as M does: a square like the gear, with just the speaker. Dim while sound is off.
function soundBtn() {
  const g = settingsBtn();
  return { x: g.x, y: g.y + g.h + Math.round((8 * W) / 450), w: g.w, h: g.h };
}
const soundShown = () => state === "ready" && !intro; // (pressable: the start page, once it's up)
function drawSoundButton() {
  const b = soundBtn(),
    cy = b.y + b.h / 2,
    color = muted ? ARC.dim : ARC.yellow;
  ctx.fillStyle = ARC.ink;
  roundRect(b.x, b.y + 3, b.w, b.h, 8);
  ctx.fillStyle = ARC.panel;
  roundRect(b.x, b.y, b.w, b.h, 8);
  ctx.strokeStyle = muted ? "#3a4170" : ARC.edge;
  ctx.lineWidth = 2;
  ctx.stroke();
  const k = b.h / 40; // (the speaker is drawn for a 40px button)
  ctx.save();
  ctx.translate(b.x + b.w / 2, cy);
  ctx.scale(k, k);
  drawSpeaker(-2, 0, muted, color);
  ctx.restore();
}
// All games (the house in Settings' top left, out of a game): back to the list of all the games
// (index.html). Not on a one-day test link (game.html sets TEST_MODE for those).
function goHome() {
  location.href = "index.html";
}
// Its button: a square like the gear's, with a house (a roof over a box, a door cut out).
function drawHouseButton(b, picked) {
  const cx = b.x + b.w / 2,
    cy = b.y + b.h / 2;
  ctx.fillStyle = ARC.ink;
  roundRect(b.x, b.y + 3, b.w, b.h, 8);
  ctx.fillStyle = ARC.panel;
  roundRect(b.x, b.y, b.w, b.h, 8);
  ctx.strokeStyle = ARC.edge;
  ctx.lineWidth = 2;
  ctx.stroke();
  if (picked) pickedRing(b.x - 5, b.y - 5, b.w + 10, b.h + 10, 12);
  const k = b.h / 40; // (drawn for a 40px button)
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(k, k);
  ctx.fillStyle = ARC.yellow;
  ctx.beginPath();
  ctx.moveTo(-12, -1);
  ctx.lineTo(0, -12);
  ctx.lineTo(12, -1);
  ctx.closePath();
  ctx.rect(-8, -2, 16, 13);
  ctx.fill();
  ctx.fillStyle = ARC.panel;
  ctx.fillRect(-2.5, 3, 5, 8); // (the door)
  ctx.restore();
}
// A speaker centred on (cx, cy): sound waves, or a cross when it's off.
function drawSpeaker(cx, cy, off, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(cx - 9, cy - 4);
  ctx.lineTo(cx - 4, cy - 4);
  ctx.lineTo(cx + 2, cy - 9);
  ctx.lineTo(cx + 2, cy + 9);
  ctx.lineTo(cx - 4, cy + 4);
  ctx.lineTo(cx - 9, cy + 4);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.lineCap = "round";
  ctx.beginPath();
  if (off) {
    ctx.moveTo(cx + 6, cy - 4);
    ctx.lineTo(cx + 12, cy + 4);
    ctx.moveTo(cx + 12, cy - 4);
    ctx.lineTo(cx + 6, cy + 4);
  } else {
    ctx.arc(cx + 3, cy, 5, -Math.PI / 3, Math.PI / 3);
    ctx.moveTo(cx + 3 + 9 * Math.cos(-Math.PI / 3), cy + 9 * Math.sin(-Math.PI / 3));
    ctx.arc(cx + 3, cy, 9, -Math.PI / 3, Math.PI / 3);
  }
  ctx.stroke();
  ctx.lineCap = "butt";
}
function drawSettings() {
  fillScreen("rgba(5, 6, 13, 0.7)");
  modalIn("settings");
  const pw = 320,
    ph = 356,
    px = W / 2 - pw / 2,
    py = SET_Y;
  arcPanel(px, py, pw, ph, 12);
  arcText("SETTINGS", W / 2, py + 48, 26, ARC.yellow);
  R(W / 2 - 44, py + 60, 88, 3, ARC.pink);
  drawButtons("settings", true);
  ctx.restore();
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
    done = now - resetDoneAt < 2500;
  ctx.fillStyle = armed ? ARC.pink : "rgba(255, 77, 109, 0.14)";
  roundRect(b.x, b.y, b.w, b.h, 8);
  ctx.strokeStyle = ARC.pink;
  ctx.lineWidth = 2;
  ctx.stroke();
  if (picked) pickedRing(b.x - 5, b.y - 5, b.w + 10, b.h + 10, 12);
  ctx.textBaseline = "middle";
  // (the long question is in the plain font, so it fits)
  if (armed && !done) text("Press again to erase your best score", b.x + b.w / 2, b.y + b.h / 2 + 1, "bold 14px 'Trebuchet MS', system-ui, sans-serif", "#ffffff");
  else text(done ? "PROGRESS RESET ✓" : b.label.toUpperCase(), b.x + b.w / 2, b.y + b.h / 2 + 2, arcFont(15), "#ff94a7");
  ctx.textBaseline = "alphabetic";
}
// A toggle: its label on the left, a switch on the right (yellow and to the right when on).
function drawToggle(b, picked) {
  const on = b.toggle();
  ctx.fillStyle = ARC.panel;
  roundRect(b.x, b.y, b.w, b.h, 8);
  ctx.strokeStyle = ARC.edge;
  ctx.lineWidth = 2;
  ctx.stroke();
  if (picked) pickedRing(b.x - 5, b.y - 5, b.w + 10, b.h + 10, 12);
  ctx.textBaseline = "middle";
  text(b.label.toUpperCase(), b.x + 18, b.y + b.h / 2 + 2, arcFont(17), "#ffffff", "left");
  text(on ? "ON" : "OFF", b.x + b.w - 80, b.y + b.h / 2 + 2, arcFont(13), on ? ARC.yellow : ARC.dim, "right");
  ctx.textBaseline = "alphabetic";
  const sw = 52,
    sh = 28,
    sx = b.x + b.w - sw - 16,
    sy = b.y + (b.h - sh) / 2;
  ctx.fillStyle = on ? ARC.yellow : "#3a4170";
  roundRect(sx, sy, sw, sh, sh / 2);
  ctx.strokeStyle = ARC.ink;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.arc(on ? sx + sw - sh / 2 : sx + sh / 2, sy + sh / 2, sh / 2 - 4, 0, Math.PI * 2);
  ctx.fill();
}

// Is this a touch screen with no mouse? (The words then talk about tapping, not keys.)
const touchOnly = window.matchMedia && matchMedia("(hover: none)").matches;

// The start page's bookcase: its frame, and the tops of its shelves (the last one, its floor).
// In full screen the bookcase runs the whole height of the screen, so its shelves are taller.
const CASE_SIDE = 18, // the frame's sides and top
  CASE_BASE = 34, // the plinth along the bottom (the hint is lettered on it)
  BOARD = 12; // a shelf's thickness
// Two shelves: Play on How to play, and the best score (the floor). Above them, open space with the
// logo and the settings gear. (Set by layoutStart.)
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
const GEAR_X = CASE_SIDE + 8; // the settings gear: in the bookcase's top left corner
function layoutStart() {
  // (the inside is split in thirds: the top two thirds, with no shelf between them, for the logo
  // and the buttons; the bottom third for the best score)
  const room = (H + 2 * TOP - CASE_SIDE - CASE_BASE - 2 * BOARD) / 3;
  SHELVES = [1, 2].map((i) => -TOP + CASE_SIDE + (i + 1) * room + i * BOARD);
  const [s1, s2] = SHELVES;
  // (a bigger screen's taller shelves get taller books, but not towers)
  BOOK_TALL = Math.min(room * 0.84, 125) * 1.15;
  START_BOOKS = [
    // Play and How to play's shelf: two books at each end, a gap between them and the buttons
    ...bookGroup(L0 + 4, s1, 2, 66),
    ...bookGroup(R0 - 4, s1, -2, 67),
    // the bottom shelf: a pile on the left, four standing on the right
    ...bookPile(L0 + 72, s2, 3, 73),
    ...bookGroup(W / 2 + 86, s2, 4, 69),
  ];
}
function drawShelfBook(b) {
  if (b.lying) lyingSpine(b.x, b.y, b.w, b.h, b.p);
  else spine(b.x, b.y, b.w, b.h, b.p);
}

// ---------- The game's logo ----------
// "SHELF" (yellow) over a wooden shelf, "STACK" (pink) set in under it, in Bungee with hard
// shadows. Two books stand at the end of the shelf on SHELF's baseline (a tall one, a shorter one,
// the second flush with the shelf's end); by STACK, one leans on a taller one, its foot at the
// logo's left edge. The same logo heads the start page, the game's panel, pause and game over.
// (Design board: "Shelf Stack Logo", page "Arcade game".) `size`: the letters' px; centred on (cx, cy).
const LOGO_BOOKS = [PIECES.T, PIECES.S, PIECES.L, PIECES.I];
// `t`: ms into the opening (see below), to build the logo up as it plays; left out, it's built.
function drawArcLogo(cx, cy, size, t = Infinity) {
  const k = size / 60;
  ctx.font = arcFont(size);
  ctx.textAlign = "left"; // (the ink's measured from where the text's drawn, which this sets)
  const sh = ctx.measureText("SHELF"),
    st = ctx.measureText("STACK");
  const aS = sh.actualBoundingBoxAscent || size * 0.73,
    rS = sh.actualBoundingBoxRight || sh.width,
    aT = st.actualBoundingBoxAscent || size * 0.73,
    rT = st.actualBoundingBoxRight || st.width,
    lT = st.actualBoundingBoxLeft || 0;
  // the books, in proportion to the letters
  const gap = 7 * k,
    lean = 0.15, // radians
    gW = 12 * k,
    pW = 13 * k,
    rW = 15 * k,
    tW = 16 * k;
  const gH = aT * 0.82,
    pH = aT * 1.05,
    rH = aS,
    tH = aS * 0.75;
  // STACK is set in far enough for the two books by it (and a gap); the shelf runs from the
  // logo's left edge to the end of STACK (or past SHELF and its books, if that's further)
  const indent = gW * Math.cos(lean) + gH * Math.sin(lean) + 0.5 * k + pW + gap + lT,
    shelfW = Math.max(indent + rT, rS + gap * 2 + rW + 2 * k + tW),
    th = Math.max(6, 14 * k), // the shelf's thickness
    shelfY = 0.14 * size, // SHELF's baseline to the shelf's top
    line2 = shelfY + th + 0.9 * size; // SHELF's baseline to STACK's
  const b1 = cy - (line2 - aS) / 2,
    b2 = b1 + line2,
    x = cx - shelfW / 2,
    shadow = Math.max(1.5, 4 * k);
  const built = t >= LOGO_BUILT;
  // How far above its place a thing starting to drop at `at` still is (it falls `dist` to `base`
  // and bounces: from off the top of the screen, unless told otherwise); null: not dropping yet.
  const drop = (at, base, dist = base + TOP + size * 1.5) => {
    const p = (t - at) / INTRO.dropMs;
    if (p < 0) return null;
    return p >= 1 ? 0 : (1 - bounceOut(p)) * dist;
  };
  // (STACK and its books drop out from under the shelf, so they don't fall across SHELF)
  const under = b1 + shelfY + th,
    fromShelf = b2 - under + size * 0.1;
  const word = (str, wx, base, color, at, dist) => {
    if (built) {
      text(str, wx + shadow, base + shadow, arcFont(size), ARC.ink, "left");
      text(str, wx, base, arcFont(size), color, "left");
      return;
    }
    // one letter at a time, each dropping in a moment after the last
    for (let i = 0; i < str.length; i++) {
      const dy = drop(at + i * INTRO.letterGap, base, dist);
      if (dy === null) continue;
      ctx.font = arcFont(size);
      const lx = wx + ctx.measureText(str.slice(0, i)).width;
      text(str[i], lx + shadow, base - dy + shadow, arcFont(size), ARC.ink, "left");
      text(str[i], lx, base - dy, arcFont(size), color, "left");
    }
  };
  const book = (bx, base, w, h, p, at, dist) => {
    const dy = built ? 0 : drop(at, base, dist);
    if (dy !== null) spine(bx, base - dy, w, h, p);
  };

  word("SHELF", x, b1, ARC.yellow, INTRO.shelfAt);
  const tX = x + shelfW - tW,
    rX = tX - 2 * k - rW;
  book(rX, b1, rW, rH, LOGO_BOOKS[0], INTRO.booksAt);
  book(tX, b1, tW, tH, LOGO_BOOKS[1], INTRO.booksAt + INTRO.bookGap);
  // the shelf: grows out from its middle
  const grow = built ? 1 : easeOut(Math.min(1, Math.max(0, (t - INTRO.plankAt) / INTRO.plankMs)));
  if (grow > 0) plank(x + (shelfW * (1 - grow)) / 2, b1 + shelfY, shelfW * grow, th);
  const gx = x + gW * Math.cos(lean), // (the leaning book's foot, on its right)
    pX = gx + gH * Math.sin(lean) + 0.5 * k;
  if (!built) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(x - size, under, shelfW + 2 * size, b2 - under + size);
    ctx.clip();
  }
  // the leaning book drops in upright, then tips over onto the tall one
  const gdy = built ? 0 : drop(INTRO.pairAt + INTRO.bookGap, b2, fromShelf);
  if (gdy !== null) {
    const tip = built ? 1 : Math.min(1, Math.max(0, (t - INTRO.tipAt) / INTRO.tipMs));
    ctx.save();
    ctx.translate(gx, b2 - gdy);
    ctx.rotate(lean * backOut(tip));
    spine(-gW, 0, gW, gH, LOGO_BOOKS[2]);
    ctx.restore();
  }
  book(pX, b2, pW, pH, LOGO_BOOKS[3], INTRO.pairAt, fromShelf + pH - aT);
  word("STACK", x + indent, b2, ARC.pink, INTRO.stackAt, fromShelf);
  if (!built) ctx.restore();
}
const easeOut = (p) => 1 - (1 - p) * (1 - p);
// (lands, then two little bounces)
function bounceOut(p) {
  const n = 7.5625,
    d = 2.75;
  if (p < 1 / d) return n * p * p;
  if (p < 2 / d) return n * (p -= 1.5 / d) * p + 0.75;
  if (p < 2.5 / d) return n * (p -= 2.25 / d) * p + 0.9375;
  return n * (p -= 2.625 / d) * p + 0.984375;
}
// (goes a little past, then settles back)
const backOut = (p) => 1 + 2.70158 * Math.pow(p - 1, 3) + 1.70158 * Math.pow(p - 1, 2);

// ---------- The opening ----------
// When the game first loads, after the library's "presents" card (see playStudioCard in
// common.js), the start page builds itself, like Dewey Dash's: on the empty bookcase the logo's
// shelf grows out, SHELF's letters drop in one by one and bounce, then its two books, then the
// books by STACK (the left one tipping over to lean on the other) and STACK's letters. Then the
// rest (shelves, books, buttons, best score, gear) fades up. A key or tap skips it; skipping the
// card skips it too. It plays once, and not at all for players who ask for reduced motion.
const INTRO = {
  plankAt: 0, // the shelf growing out
  plankMs: 360,
  shelfAt: 180, // SHELF's first letter dropping
  stackAt: 900, // STACK's
  letterGap: 80, // between letters
  dropMs: 520, // a letter (or book) falling and bouncing
  booksAt: 640, // the two books on the shelf
  bookGap: 120,
  pairAt: 1320, // the two by STACK (the leaning one after the other)…
  tipAt: 1980, // …and it tipping over
  tipMs: 380,
  uiDelay: 150, // after the logo's built, before the rest fades up
  uiMs: 600,
};
const LOGO_BUILT = INTRO.tipAt + INTRO.tipMs;
let intro = !(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches),
  introTime = 0; // ms into it
// How faded-up everything but the logo is: 0 hidden … 1 showing (always 1 after the opening).
function introUI() {
  if (!intro) return 1;
  return Math.min(1, Math.max(0, (introTime - LOGO_BUILT - INTRO.uiDelay) / INTRO.uiMs));
}
// The moments something lands (a soft knock, rising letter by letter).
const INTRO_KNOCKS = [
  ...[0, 1, 2, 3, 4].map((i) => INTRO.shelfAt + i * INTRO.letterGap),
  INTRO.booksAt,
  INTRO.booksAt + INTRO.bookGap,
  INTRO.pairAt,
  INTRO.pairAt + INTRO.bookGap,
  ...[0, 1, 2, 3, 4].map((i) => INTRO.stackAt + i * INTRO.letterGap),
]
  .map((at) => at + INTRO.dropMs / 2.75) // (bounceOut first touches down at 1 / 2.75 of the way)
  .sort((a, b) => a - b);
function updateIntro(dt) {
  if (!intro) return;
  if (state !== "ready") return skipIntro();
  if (studioCard.playing) return; // (waits for the card)
  const before = introTime;
  introTime += dt;
  INTRO_KNOCKS.forEach((at, i) => {
    if (before < at && introTime >= at) tone(260 + i * 30, 140 + i * 15, 0.07, "triangle", 0.08);
  });
  if (before < LOGO_BUILT && introTime >= LOGO_BUILT) sfx.start();
  if (introUI() >= 1) intro = false;
}
afterStudioCard((skipped) => {
  if (skipped) skipIntro();
});
function skipIntro() {
  intro = false;
}

// ---------- Start page: bundles falling in the background ----------
// Faint bundles drift slowly down the back of the bookcase, behind everything else, so the start
// page is never still (and shows what the game's about). Not for players who ask for reduced motion.
const BG_FALL = {
  every: 1500, // ms between new ones (give or take a third)
  speed: 0.04, // px per ms (give or take a fifth)
  size: 22, // their blocks
  alpha: 0.14, // how faint
};
const BG_CALM = !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
let bgFalling = [],
  bgNext = 0;
function newBgBundle(y) {
  const room = W - 2 * CASE_SIDE - 4 * BG_FALL.size;
  let x;
  do x = CASE_SIDE + 2 * BG_FALL.size + Math.random() * room; // (not right on top of the last one)
  while (bgFalling.length && Math.abs(x - bgFalling[bgFalling.length - 1].x) < 4 * BG_FALL.size);
  bgFalling.push({
    type: TYPES[Math.floor(Math.random() * TYPES.length)],
    x,
    y,
    speed: BG_FALL.speed * (0.8 + Math.random() * 0.4),
  });
}
function updateBgFall(dt) {
  if (state !== "ready" || BG_CALM) return;
  if (!bgFalling.length) for (let i = 0; i < 5; i++) newBgBundle(-TOP + Math.random() * (H + 2 * TOP)); // (start with a few already on their way)
  for (const b of bgFalling) b.y += dt * b.speed;
  bgFalling = bgFalling.filter((b) => b.y < H + TOP + 4 * BG_FALL.size);
  bgNext -= dt;
  if (bgNext <= 0) {
    bgNext = BG_FALL.every * (0.67 + Math.random() * 0.67);
    newBgBundle(-TOP - 3 * BG_FALL.size);
  }
}
function drawBgFall(alpha) {
  ctx.globalAlpha = alpha * BG_FALL.alpha;
  for (const b of bgFalling) drawMini(b.type, b.x, b.y, BG_FALL.size);
  ctx.globalAlpha = 1;
}

function drawStartPage() {
  // the bookcase: a dark cabinet edged in cyan, its back a darker grid, and wooden shelves
  const top = -TOP,
    inH = H + 2 * TOP - CASE_SIDE - CASE_BASE; // (the inside's height)
  R(0, top, W, H + 2 * TOP, ARC.panel);
  ctx.strokeStyle = ARC.edge;
  ctx.lineWidth = 2;
  ctx.strokeRect(2, top + 2, W - 4, H + 2 * TOP - 4);
  R(CASE_SIDE, top + CASE_SIDE, W - CASE_SIDE * 2, inH, ARC.back);
  for (let x = CASE_SIDE + 40; x < W - CASE_SIDE; x += 40) R(x, top + CASE_SIDE, 1, inH, ARC.grid);
  // (during the opening, everything but the logo fades up once the logo's built: see introUI)
  const ui = introUI();
  drawBgFall(ui);
  ctx.globalAlpha = ui;
  for (let i = 0; i < SHELVES.length - 1; i++) plank(CASE_SIDE, SHELVES[i], W - CASE_SIDE * 2, BOARD);
  plank(CASE_SIDE, H + TOP - CASE_BASE, W - CASE_SIDE * 2, BOARD); // the floor: a shelf like the others

  for (const b of START_BOOKS) drawShelfBook(b);

  // the logo, big, centred in the open space above Play
  ctx.globalAlpha = 1;
  drawArcLogo(W / 2, (top + CASE_SIDE + SHELVES[0] - 52 - 66) / 2, 72, intro ? introTime : Infinity);
  ctx.globalAlpha = ui;

  drawButtons("ready");

  // the best score, on a little card centred in the bottom shelf
  const cw = 164, // (clear of the standing books on the right, at x 346)
    ch = 98,
    cx = W / 2 - cw / 2,
    cy = (SHELVES[0] + BOARD + SHELVES[1]) / 2 - ch / 2;
  arcPanel(cx, cy, cw, ch);
  const bestStr = best > 0 ? best.toLocaleString() : "—";
  text("BEST SCORE", W / 2, cy + 32, arcFont(15), ARC.dim);
  arcText(bestStr, W / 2, cy + 76, fitSize(bestStr, 36, cw - 24), ARC.yellow, "center", 3);

  // lettered on the plinth
  ctx.textBaseline = "middle";
  text(touchOnly ? "TAP PLAY TO START" : "ENTER TO PLAY · H HOW TO PLAY · M SOUND", W / 2, H + TOP - CASE_BASE / 2 + 5, arcFont(11), ARC.dim);
  ctx.textBaseline = "alphabetic";
  ctx.globalAlpha = 1;
}

// ---------- How to play: the shelver's handbook ----------
// (Design board: "Shelf Stack Logo", page "How to play", A.) A long page that scrolls under a bar
// pinned to the top of the screen (see HELP_HEAD): Back on its left, the title, and a menu button
// on its right that opens a list of the chapters (pressing one scrolls to it; each has its
// chapter's number badge, in its colour). The chapters, each a heading and a card: The goal,
// Controls (keys, or taps and swipes on a touch screen), Points, The book cart, Levels, Special
// books, and Librarian's tips. At the end Play lies on Back to menu, on a shelf. It scrolls with the mouse
// wheel, a finger (with a flick), the up and down arrows, Page up / Page down, Space, Home and End;
// left and right pick a button, Enter presses it, 1 to 7 jump to a chapter. With the menu open,
// up and down pick a chapter and Esc closes it. (No settings gear here: the menu has its place.)
// Everything is laid out in "page" px: y 0 is the top of the screen when it's scrolled to the top.
const HELP_CHAPTERS = [
  { title: "THE GOAL", p: PIECES.I },
  { title: "CONTROLS", p: PIECES.O },
  { title: "POINTS", p: PIECES.Z },
  { title: "THE BOOK CART", p: PIECES.S },
  { title: "LEVELS", p: PIECES.T },
  { title: "SPECIAL BOOKS", p: PIECES.J },
  { title: "LIBRARIAN'S TIPS", p: PIECES.L },
];
const HELP_HEAD = 92, // the bar pinned to the top of the screen (it doesn't scroll)
  HELP_TOP = 218, // the first chapter's heading
  HELP_CARD_W = 440,
  HELP_PLAY = 2, // Play's place in buttons("help")
  HELP_MENU_W = 300, // the chapters menu
  HELP_ITEM_H = 52; // each chapter in it
let helpMenu = false; // is the chapters menu open?
function toggleHelpMenu() {
  helpMenu = !helpMenu;
  sel = helpMenu ? 2 : 1; // (open: its first chapter; closed: the menu button)
}
// How much room each chapter takes: its heading, its card and the gap after it.
function helpBlocks() {
  return [310, touchOnly ? 292 : 262, 330, 320, 338, 524, 392];
}
// Where each chapter's heading is, where the end shelf is, and how long the page is.
function helpLayout() {
  const at = [];
  let y = HELP_TOP;
  for (const h of helpBlocks()) {
    at.push(y);
    y += h;
  }
  const end = y + 150;
  return { at, end, height: end + BOARD + 60 };
}
const helpView = () => H + 2 * TOP; // the screen's height
const helpMax = () => Math.max(0, helpLayout().height - helpView());
let helpScroll = 0, // how far down the page is scrolled
  helpTarget = 0, // where it's gliding to (a chapter, a button, a key press)
  helpVel = 0, // a flick's speed (page px per ms), slowing down
  helpDrag = null; // a finger or mouse dragging the page: { id, y0, s0, y, t, v, moved }
const helpClamp = (s) => Math.max(0, Math.min(helpMax(), s));
function helpScrollBy(d) {
  helpVel = 0;
  helpTarget = helpClamp(helpTarget + d);
}
function helpGoTo(i) {
  helpVel = 0;
  helpTarget = helpClamp(helpLayout().at[i] - HELP_HEAD - 44);
}
// Scroll so a button (in screen px) is on the screen.
function helpShow(b) {
  const top = b.y + TOP + helpScroll,
    view = helpView();
  if (top < helpTarget + HELP_HEAD + 20) helpTarget = helpClamp(top - HELP_HEAD - 20);
  else if (top + b.h > helpTarget + view - 20) helpTarget = helpClamp(top + b.h - view + 20);
  helpVel = 0;
}
function updateHelp(dt) {
  if (state !== "help" || helpDrag) return;
  if (helpVel) {
    // a flick: keep going, slowing down
    helpScroll = helpClamp(helpScroll + helpVel * dt);
    helpVel *= Math.pow(0.94, dt / 16);
    if (Math.abs(helpVel) < 0.02 || helpScroll <= 0 || helpScroll >= helpMax()) helpVel = 0;
    helpTarget = helpScroll;
  } else {
    helpTarget = helpClamp(helpTarget);
    helpScroll += (helpTarget - helpScroll) * Math.min(1, dt / 90);
    if (Math.abs(helpTarget - helpScroll) < 0.5) helpScroll = helpTarget;
  }
}
function openHelp() {
  state = "help";
  helpMenu = false;
  sel = HELP_PLAY;
  helpScroll = helpTarget = helpVel = 0;
  helpDrag = null;
}

// Words wrapped to a width; returns the y under the last line.
function helpPara(str, x, y, w, color = ARC.text, font = BODY_FONT, lh = 22) {
  ctx.font = font;
  let line = "";
  for (const word of str.split(" ")) {
    const t = line ? line + " " + word : word;
    if (ctx.measureText(t).width > w && line) {
      text(line, x, y, font, color, "left");
      y += lh;
      line = word;
    } else line = t;
  }
  if (line) text(line, x, y, font, color, "left");
  return y + lh;
}
const HELP_SMALL = "bold 13px 'Trebuchet MS', system-ui, sans-serif";
// A chapter's heading: its number on a badge in the chapter's colour, and its title.
function helpHeading(y, i) {
  const { title, p } = HELP_CHAPTERS[i],
    x = 40;
  ctx.fillStyle = ARC.ink;
  ctx.beginPath();
  ctx.arc(x + 17, y - 7, 17, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = p.color;
  ctx.beginPath();
  ctx.arc(x + 16, y - 9, 16, 0, Math.PI * 2);
  ctx.fill();
  ctx.textBaseline = "middle";
  const dark = p === PIECES.O || p === PIECES.S || p === PIECES.L; // (light badges get a dark number)
  text(String(i + 1), x + 16, y - 7, arcFont(16), dark ? ARC.ink : "#ffffff");
  ctx.textBaseline = "alphabetic";
  arcText(title, x + 44, y, 22, "#ffffff", "left", 2);
}
// A little bookcase of `rows` (strings: a piece's letter a book, "." empty).
function helpBoard(x, y, cell, rows, dim) {
  const bw = rows[0].length * cell,
    bh = rows.length * cell;
  drawBookcase(x, y, rows[0].length, rows.length, cell, 8); // (the game's bookcase, smaller)
  rows.forEach((row, r) =>
    [...row].forEach((ch, c) => {
      if (ch !== ".") drawBook(x + c * cell, y + r * cell, cell, PIECES[ch], 1 + ((r * 7 + c * 3) % 4));
    }),
  );
  drawPlanks(x, y, rows[0].length, rows.length, cell);
  if (dim) R(x, y, bw, bh, "rgba(0, 0, 0, 0.45)");
}
function helpArrow(x0, y0, x1, y1, color = ARC.yellow) {
  const a = Math.atan2(y1 - y0, x1 - x0),
    s = 11;
  ctx.strokeStyle = color;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1 - Math.cos(a) * 7, y1 - Math.sin(a) * 7);
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x1 - Math.cos(a - 0.5) * s, y1 - Math.sin(a - 0.5) * s);
  ctx.lineTo(x1 - Math.cos(a + 0.5) * s, y1 - Math.sin(a + 0.5) * s);
  ctx.closePath();
  ctx.fill();
}
// A keycap: a label, or an arrow (L, R, U, D).
function helpKeycap(x, y, w, label, dir) {
  const h = 26;
  ctx.fillStyle = ARC.ink;
  roundRect(x, y + 3, w, h, 5);
  ctx.fillStyle = "#2b3263";
  roundRect(x, y, w, h, 5);
  ctx.strokeStyle = ARC.dim;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  if (dir) {
    const cx = x + w / 2,
      cy = y + h / 2,
      s = 6,
      pts = {
        L: [[cx - s, cy], [cx + s * 0.7, cy - s], [cx + s * 0.7, cy + s]],
        R: [[cx + s, cy], [cx - s * 0.7, cy - s], [cx - s * 0.7, cy + s]],
        U: [[cx, cy - s], [cx - s, cy + s * 0.7], [cx + s, cy + s * 0.7]],
        D: [[cx, cy + s], [cx - s, cy - s * 0.7], [cx + s, cy - s * 0.7]],
      }[dir];
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.moveTo(...pts[0]);
    ctx.lineTo(...pts[1]);
    ctx.lineTo(...pts[2]);
    ctx.closePath();
    ctx.fill();
  } else {
    ctx.textBaseline = "middle";
    text(label, x + w / 2, y + h / 2 + 1, arcFont(10), "#ffffff");
    ctx.textBaseline = "alphabetic";
  }
}
// The keys (two columns), or on a touch screen the taps and swipes.
const HELP_KEYS = [
  [[["", "L"], ["", "R"]], "Move"],
  [[["", "U"], ["X"]], "Turn"],
  [[["Z"]], "Turn back"],
  [[["", "D"]], "Faster"],
  [[["SPACE"]], "Drop"],
  [[["C"]], "Hold"],
  [[["P"]], "Pause"],
  [[["M"]], "Sound"],
];
function helpKeys(x, y) {
  HELP_KEYS.forEach(([keys, label], i) => {
    const rx = x + (i % 2) * 200,
      ry = y + Math.floor(i / 2) * 40;
    let kx = rx;
    keys.forEach(([lab, dir], k) => {
      const w = lab === "SPACE" ? 70 : 30;
      if (k) {
        text("or", kx + 4, ry + 18, HELP_SMALL, ARC.dim, "left");
        kx += 22;
      }
      helpKeycap(kx, ry, w, lab, dir);
      kx += w + 4;
    });
    text(label, rx + 96, ry + 18, BODY_FONT, ARC.text, "left");
  });
}
const HELP_TOUCH = [
  ["tap", "Tap the right side", "Turn"],
  ["tap", "Tap the left side", "Turn back"],
  ["right", "Slide left or right", "Move"],
  ["down", "Swipe down", "Drop"],
  ["down", "Drag down", "Faster"],
  ["up", "Swipe up", "Hold"],
];
// A fingertip, with rings for a tap or an arrow for a swipe.
function helpFinger(x, y, kind) {
  if (kind === "tap") {
    ctx.strokeStyle = ARC.edge;
    ctx.lineWidth = 2;
    for (const r of [15, 21]) {
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.stroke();
    }
  } else {
    const [dx, dy] = { right: [1, 0], up: [0, -1], down: [0, 1] }[kind];
    helpArrow(x + dx * 6, y + dy * 6, x + dx * 26, y + dy * 26, ARC.edge);
  }
  ctx.fillStyle = ARC.ink;
  ctx.beginPath();
  ctx.arc(x + 1, y + 2, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#ffe0c2";
  ctx.beginPath();
  ctx.arc(x, y, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = ARC.ink;
  ctx.lineWidth = 2;
  ctx.stroke();
}
function helpTouch(x, y) {
  HELP_TOUCH.forEach(([kind, how, does], i) => {
    const cx = x + (i % 2) * 210,
      cy = y + Math.floor(i / 2) * 62;
    helpFinger(cx + 18, cy + 22, kind);
    text(does.toUpperCase(), cx + 54, cy + 16, arcFont(12), ARC.yellow, "left");
    text(how, cx + 54, cy + 36, HELP_SMALL, ARC.text, "left");
  });
}
// The points for each clear: little shelves of books, its name, and its points.
function helpPoints(x, y, w) {
  CLEAR_NAMES.slice(1).forEach((name, i) => {
    const ry = y + i * 46,
      n = i + 1;
    if (i % 2 === 0) R(x, ry, w, 46, "rgba(255, 255, 255, 0.03)");
    for (let k = 0; k < n; k++) {
      const sy = ry + 38 - k * 9;
      R(x + 10, sy, 38, 4, WOOD.front);
      R(x + 10, sy, 38, 1, WOOD.top);
      for (let c = 0; c < 5; c++) R(x + 11 + c * 7.4, sy - 5, 6, 5, PIECES[TYPES[(c + k * 2) % 7]].color);
    }
    text(name.toUpperCase(), x + 62, ry + 29, arcFont(14), "#ffffff", "left");
    arcText(String(LINE_SCORES[n]), x + w - 52, ry + 31, 20, ARC.yellow, "right", 2);
    text("× LV", x + w - 10, ry + 29, arcFont(11), ARC.dim, "right");
  });
  return y + 4 * 46;
}
// How fast the books fall, level by level.
function helpSpeed(x, y, w) {
  for (let l = 1; l <= 5; l++) {
    const by = y + (l - 1) * 26;
    text("LV " + l, x, by + 15, arcFont(11), ARC.dim, "left");
    ctx.fillStyle = [ARC.green, ARC.edge, ARC.yellow, "#ff9f1c", ARC.pink][l - 1];
    roundRect(x + 52, by + 3, (w - 60) * (0.25 + 0.15 * (l - 1)), 14, 4);
  }
}
const HELP_TIPS = [
  ["Keep the top flat", "Bumps and pits are hard to fill. Aim for an even row of books."],
  ["Save a gap for the long one", "Leave one column open, then drop the long blue bundle in to clear four shelves at once."],
  ["Use the cart", "Peek at NEXT to plan ahead. Put a bundle ON HOLD when it doesn't fit."],
  ["Watch the dashed outline", "It shows exactly where your bundle will land."],
];
// A bookmark ribbon.
function helpBookmark(x, y) {
  for (const [dx, color] of [[2, ARC.ink], [0, ARC.pink]]) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x + dx, y + dx);
    ctx.lineTo(x + dx + 18, y + dx);
    ctx.lineTo(x + dx + 18, y + dx + 28);
    ctx.lineTo(x + dx + 9, y + dx + 21);
    ctx.lineTo(x + dx, y + dx + 28);
    ctx.closePath();
    ctx.fill();
  }
}
const HELP_GOAL = ["..........", "....I.....", "....I.....", "....I.....", "....I.....", "..........", "ZZ.JJJ.OOL", "SZZTJLLOOL", "SSTTTLJJJ."];
const HELP_FULL = ["Z.LL.OOJ.", "ZZTLLOOJJ", "SZTTLIJJI", "SSTLLIOOI", "LSJJJIOOI", "LLLTTTJJJ", "OOSSTJJLL", "OOSSTTJLL", "IIII.SSZZ", "TTT.SSZZJ", "JJJLLLOOI", "ZZ.SSTTTI", "LLLJJJOOI"];

// The menu button: three bars (yellow on the dark panel; dark on yellow while the menu's open).
function drawMenuButton(b, picked) {
  ctx.fillStyle = ARC.ink;
  roundRect(b.x, b.y + 3, b.w, b.h, 8);
  ctx.fillStyle = helpMenu ? ARC.yellow : ARC.panel;
  roundRect(b.x, b.y, b.w, b.h, 8);
  ctx.strokeStyle = helpMenu ? ARC.ink : ARC.edge;
  ctx.lineWidth = 2;
  ctx.stroke();
  for (let i = -1; i <= 1; i++) {
    ctx.fillStyle = helpMenu ? ARC.ink : ARC.yellow;
    roundRect(b.x + 11, b.y + b.h / 2 - 2 + i * 8, b.w - 22, 4, 2);
  }
  if (picked) pickedRing(b.x - 5, b.y - 5, b.w + 10, b.h + 10, 12);
}
// A chapter in the menu: its number badge, in its colour, and its title.
function drawChapterItem(b, picked) {
  const { p, title } = HELP_CHAPTERS[b.chapter];
  if (picked) {
    ctx.fillStyle = "#2b3263";
    roundRect(b.x, b.y, b.w, b.h, 8);
  }
  ctx.fillStyle = p.color;
  ctx.beginPath();
  ctx.arc(b.x + 26, b.y + b.h / 2, 15, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = ARC.ink;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.textBaseline = "middle";
  const dark = p === PIECES.O || p === PIECES.S || p === PIECES.L;
  text(String(b.chapter + 1), b.x + 26, b.y + b.h / 2 + 2, arcFont(15), dark ? ARC.ink : "#ffffff");
  text(title, b.x + 54, b.y + b.h / 2 + 2, arcFont(16), "#ffffff", "left");
  ctx.textBaseline = "alphabetic";
  if (picked) pickedRing(b.x - 3, b.y - 3, b.w + 6, b.h + 6, 10);
}

function drawHelp() {
  // the room, its grid scrolling with the page
  R(0, -TOP, W, H + 2 * TOP, ARC.room);
  for (let x = 0; x <= W; x += 40) R(x, -TOP, 1, H + 2 * TOP, ARC.grid);
  for (let y = -TOP - (helpScroll % 40); y <= H + TOP; y += 40) R(0, y, W, 1, ARC.grid);
  const { at, end } = helpLayout(),
    cw = HELP_CARD_W;
  ctx.save();
  ctx.translate(0, -TOP - helpScroll); // (page px from here on)
  text("THE SHELVER'S HANDBOOK", W / 2, 146, arcFont(12), ARC.dim);
  // 1 the goal
  let y = at[0];
  helpHeading(y, 0);
  arcPanel(40, y + 20, cw, 248);
  helpBoard(64, y + 44, 20, HELP_GOAL);
  helpArrow(126, y + 52, 126, y + 112);
  let ty = helpPara("Bundles of books fall into the bookcase. Slide and turn each one so it fits.", 284, y + 62, 176);
  helpPara("Fill a shelf all the way across and it's shelved: it clears away!", 284, ty + 10, 176, ARC.yellow);
  // 2 controls
  y = at[1];
  helpHeading(y, 1);
  arcPanel(40, y + 20, cw, helpBlocks()[1] - 62);
  if (touchOnly) helpTouch(60, y + 40);
  else helpKeys(60, y + 44);
  // 3 points
  y = at[2];
  helpHeading(y, 2);
  arcPanel(40, y + 20, cw, 268);
  const py = helpPoints(56, y + 36, 408);
  helpPara("Clear more shelves at once for more points. Dropping a bundle scores too: 2 points a row (1 if you just speed it up).", 56, py + 24, 408, ARC.text, HELP_SMALL, 19);
  // 4 the book cart (the game's own, with a bundle on each spot)
  y = at[3];
  helpHeading(y, 3);
  arcPanel(40, y + 20, cw, 258);
  ty = helpPara("The cart at the bottom of the screen shows the NEXT bundle, and the one you've put ON HOLD.", 60, y + 50, 400);
  helpPara("Hold a bundle to save it for later. You can swap once per bundle.", 60, ty + 4, 400, ARC.dim, HELP_SMALL);
  ctx.save();
  ctx.beginPath();
  ctx.rect(42, y + 22, cw - 4, 254);
  ctx.clip();
  ctx.translate(0, y + 222 - (H + TOP - CART_SHOW));
  const used = holdUsed;
  holdUsed = false;
  drawCart("T", "I");
  holdUsed = used;
  ctx.restore();
  // 5 levels, and game over
  y = at[4];
  helpHeading(y, 4);
  arcPanel(40, y + 20, cw, 276);
  ty = helpPara("Every 10 shelves you go up a level, and the books fall faster.", 60, y + 50, 220);
  helpSpeed(60, ty + 6, 220);
  helpBoard(320, y + 46, 13, HELP_FULL, true);
  arcText("FULL!", 380, y + 140, 18, ARC.pink, "center", 2);
  helpPara("Books piled to the top? Game over.", 310, y + 254, 160, ARC.text, HELP_SMALL, 18);
  // 6 special books: what they are; then each one: the overdue book (a book with its tag, a shelf
  // it's cleared from in time, and a heavy book), and the book drop (a book with its slot and tag,
  // a chain of books linked to it, and a shelf that cancels it)
  y = at[5];
  helpHeading(y, 5);
  arcPanel(40, y + 20, cw, 456);
  ty = helpPara("Now and then a bundle brings a special book. It shows on the cart, and can't go on hold.", 60, y + 50, 400);
  text("OVERDUE BOOK", 60, ty + 16, arcFont(14), ARC.pink, "left");
  const iy = ty + 34,
    colX = (i) => 40 + (cw / 3) * i + 18,
    colW = cw / 3 - 30;
  drawBoardBook(colX(0) + (colW - 52) / 2, iy, { t: "J", v: 1, due: OVERDUE_DROPS }, 52);
  helpPara("Its red tag counts down: one for every bundle you drop.", colX(0), iy + 82, colW, ARC.text, HELP_SMALL, 18);
  const sx = colX(1) + (colW - 3 * 30) / 2;
  const shelf = (books) => {
    books.forEach((b, i) => drawBoardBook(sx + i * 30, b.y, b, 30, false));
    plank(sx - 6, books[0].y + 27, 102, 7);
    books.forEach((b, i) => drawBookMarks(sx + i * 30, b.y, b, 30)); // (over the shelf)
  };
  shelf(["O", "J", "L"].map((t, i) => (i === 1 ? { t, v: 3, due: 2, y: iy + 22 } : { t, v: 1 + i, y: iy + 22 })));
  arcText("+" + OVERDUE_BONUS, colX(1) + colW / 2, iy + 14, 16, ARC.yellow, "center", 2);
  helpPara("Clear its shelf in time for a bonus: more each level.", colX(1), iy + 82, colW, ARC.text, HELP_SMALL, 18);
  drawBoardBook(colX(2) + (colW - 52) / 2, iy, { t: "J", v: 2, heavy: true }, 52);
  helpPara("Too late? It turns heavy, and its shelf takes two clears.", colX(2), iy + 82, colW, ARC.text, HELP_SMALL, 18);
  text("BOOK DROP", 60, iy + 160, arcFont(14), ARC.yellow, "left");
  const dy = iy + 178;
  drawBoardBook(colX(0) + (colW - 52) / 2, dy, { t: "I", v: 1, drop: DROP_DROPS }, 52);
  helpPara("Its gold tag counts down: one for every bundle you drop.", colX(0), dy + 82, colW, ARC.text, HELP_SMALL, 18);
  // a chain: the blue books linked to it, outlined in gold (the yellow ones aren't its color)
  const k = 24,
    gx = colX(1) + (colW - 3 * k) / 2,
    grid = ["IIO", "OIO", "OII"];
  grid.forEach((row, r) =>
    [...row].forEach((t, c) => {
      const b = { t, v: 1 + ((r + c) % 4) };
      if (r === 0 && c === 0) b.drop = 1;
      drawBoardBook(gx + c * k, dy + r * k, b, k, false);
      if (t === "I") {
        ctx.strokeStyle = ARC.yellow;
        ctx.lineWidth = 2;
        ctx.strokeRect(gx + c * k + 2, dy + r * k + 2, k - 4, k - 4);
      }
    }),
  );
  drawBookMarks(gx, dy, { drop: 1 }, k);
  helpPara("At 0, every book of its color linked to it is returned.", colX(1), dy + 82, colW, ARC.text, HELP_SMALL, 18);
  const sx2 = colX(2) + (colW - 3 * 30) / 2;
  ["S", "I", "T"].forEach((t, i) => drawBoardBook(sx2 + i * 30, dy + 22, i === 1 ? { t, v: 2 } : { t, v: 1 + i }, 30, false));
  plank(sx2 - 6, dy + 49, 102, 7);
  drawBookMarks(sx2 + 30, dy + 22, { drop: 3 }, 30);
  arcText("CANCELLED", colX(2) + colW / 2, dy + 14, 13, ARC.pink, "center", 2);
  helpPara("Clear its shelf before then, and it's cancelled.", colX(2), dy + 82, colW, ARC.text, HELP_SMALL, 18);
  // 7 tips
  y = at[6];
  helpHeading(y, 6);
  arcPanel(40, y + 20, cw, 330);
  ty = y + 66;
  for (const [title, body] of HELP_TIPS) {
    helpBookmark(62, ty - 14);
    text(title.toUpperCase(), 94, ty, arcFont(14), ARC.yellow, "left");
    ty = helpPara(body, 94, ty + 22, 364) + 16;
  }
  // the end: a shelf for Play and Back to menu
  plank(32, end, W - 64, BOARD);
  ctx.restore();
  const list = buttons("help"),
    picked = (i) => state === "help" && i === sel;
  if (!helpMenu) list.forEach((b, i) => i > 1 && drawButton(b, picked(i))); // (Play and Back to menu, scrolling)
  // the bar pinned to the top: Back and the title (the gear's drawn over it: see draw)
  const top = -TOP;
  R(0, top, W, HELP_HEAD, ARC.room);
  for (let x = 0; x <= W; x += 40) R(x, top, 1, HELP_HEAD, ARC.grid);
  R(0, top + HELP_HEAD, W, 2, ARC.edge);
  R(0, top + HELP_HEAD + 2, W, 6, "rgba(5, 6, 13, 0.5)"); // (a shadow on the page under it)
  drawButton(list[0], picked(0));
  drawButton(list[1], picked(1));
  arcText("HOW TO PLAY", W / 2, top + 58, 28, ARC.yellow);
  R(W / 2 - 50, top + 70, 100, 3, ARC.pink);
  // the scroll bar, down the right edge, under the bar
  const view = helpView(),
    total = helpLayout().height;
  if (total > view) {
    const track = view - HELP_HEAD - 24,
      th = Math.max(40, (track * (view - HELP_HEAD)) / total);
    R(W - 9, top + HELP_HEAD + 12, 4, track, "rgba(143, 155, 214, 0.18)");
    ctx.fillStyle = ARC.edge;
    roundRect(W - 10, top + HELP_HEAD + 12 + ((track - th) * helpScroll) / helpMax(), 6, th, 3);
  }
  // the chapters menu, dropping down from its button, over the page (dimmed)
  if (helpMenu) {
    R(0, top + HELP_HEAD + 2, W, H + 2 * TOP - HELP_HEAD - 2, "rgba(5, 6, 13, 0.6)");
    const mx = W - 16 - HELP_MENU_W,
      my = top + HELP_HEAD + 10;
    arcPanel(mx, my, HELP_MENU_W, HELP_CHAPTERS.length * HELP_ITEM_H + 14, 10);
    list.forEach((b, i) => i > 1 && drawButton(b, picked(i)));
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
  fillScreen("rgba(5, 6, 13, 0.7)");
  modalIn("over");
  const base = drawLittleCase(OVER_W, OVER_TOP, OVER_SHELVES);
  drawArcLogo(W / 2, OVER_TOP + 14 + 42, 28);
  arcText("SHELVES FULL!", W / 2, OVER_SHELVES[0] - 14, 16, ARC.pink, "center", 2);
  // the score and the shelves cleared, each on a little card standing on its shelf
  [["SCORE", score], ["SHELVES", lines]].forEach(([label, value], i) => {
    const cw = 118,
      ch = 68,
      cx = W / 2 + (i ? 8 : -8 - cw),
      cy = OVER_SHELVES[1] - ch,
      str = Number(value).toLocaleString();
    arcPanel(cx, cy, cw, ch);
    text(label, cx + cw / 2, cy + 25, arcFont(11), ARC.dim);
    arcText(str, cx + cw / 2, cy + 53, fitSize(str, 22, cw - 20), STAT_COLORS[label], "center", 2);
  });
  // (the buttons fade in once they work: see press)
  ctx.globalAlpha = Math.min(1, Math.max(0.35, (time - overAt) / OVER_WAIT));
  drawButtons("over", true);
  ctx.globalAlpha = 1;
  // lettered on the plinth: the best score
  ctx.textBaseline = "middle";
  text(newBest ? "NEW BEST SCORE!" : `BEST SCORE: ${best.toLocaleString()}`, W / 2, OVER_SHELVES[3] + base / 2 + 5, arcFont(12), newBest ? ARC.yellow : ARC.dim);
  ctx.textBaseline = "alphabetic";
  ctx.restore();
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
  // a dark cabinet edged in cyan, its back a darker grid
  R(x + 4, top + 8, w, bottom - top, "rgba(0, 0, 0, 0.45)");
  arcPanel(x, top, w, bottom - top, 6);
  R(x + side, top + side, w - 2 * side, floor - top - side, ARC.back);
  for (let px = x + side + 40; px < x + w - side; px += 40) R(px, top + side, 1, floor - top - side, ARC.grid);
  // the wooden shelves, and the plinth's top
  for (const y of shelves.slice(0, -1)) plank(x + side, y, w - 2 * side, BOARD);
  plank(x, floor, w, 8);
  return base;
}

// The pause screen: a little bookcase, like the start page's. On its top shelf the logo and
// "Shh… paused"; Resume lies on the shelf under it, Settings and Quit side by side on the one under that; the plinth says how to go on.
const PAUSE_W = 300,
  PAUSE_TOP = H / 2 - 176, // the frame's top
  PAUSE_SHELVES = [PAUSE_TOP + 132, PAUSE_TOP + 222, PAUSE_TOP + 302]; // the shelves' tops (the last: the floor)
function drawPaused() {
  fillScreen("rgba(5, 6, 13, 0.7)");
  modalIn("paused");
  const top = PAUSE_TOP,
    side = 14,
    base = drawLittleCase(PAUSE_W, PAUSE_TOP, PAUSE_SHELVES);
  // the top shelf: the logo, and "Shh… paused" under it
  drawArcLogo(W / 2, top + side + 44, 30);
  arcText("SHH… PAUSED", W / 2, PAUSE_SHELVES[0] - 14, 16, ARC.edge, "center", 2);
  drawButtons("paused", true);
  // lettered on the plinth
  ctx.textBaseline = "middle";
  text(touchOnly ? "TAP ANYWHERE TO KEEP SHELVING" : "P OR ESC TO KEEP SHELVING", W / 2, PAUSE_SHELVES[2] + base / 2 + 5, arcFont(11), ARC.dim);
  ctx.textBaseline = "alphabetic";
  ctx.restore();
}

function draw() {
  ctx.setTransform(RES, 0, 0, RES, 0, TOP * RES); // (layout px, with y 0 at the layout's top)
  const st = underState();
  drawScreen(st);
  if (st === "countdown" || st === "playing") drawCountdown();
  if (st === "ready") {
    ctx.globalAlpha = introUI(); // (fades up with the start page)
    drawSettingsButton();
    drawSoundButton(); // (under the gear)
    ctx.globalAlpha = 1;
  }
  // (in a game, the pause button is in the header: see drawPanel)
  drawFade();
  drawSwarm();
  if (state === "settings") drawSettings();
  if (state === "confirm") drawConfirm();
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
    const label = p.text.toUpperCase();
    ctx.font = arcFont(18);
    const tw = ctx.measureText(label).width;
    ctx.fillStyle = "rgba(5, 6, 13, 0.85)";
    roundRect(p.x - tw / 2 - 12, p.y - 24, tw + 24, 32, 8);
    ctx.strokeStyle = ARC.edge;
    ctx.lineWidth = 2;
    ctx.stroke();
    arcText(label, p.x, p.y, 18, ARC.yellow, "center", 2);
  }
  ctx.globalAlpha = 1;

  if (st === "paused" && state !== "settings")
    drawPaused();
  if (st === "over") drawOver();
}

// ---------- Screen size ----------
// Full screen on a phone held upright (the page sees it's taller than it's wide, and narrow).
// Anywhere else the game keeps the phone's layout, in a phone-shaped canvas DESK_TOP taller above
// and below (tall enough for the full 20 shelves at the phone's block size), which the page fits
// to the window's height.
const DESK_TOP = 230; // (520 × 1100 in all)
// A phone turned on its side keeps the game upright on the phone, as if it were still held
// upright: the canvas turns a quarter turn the other way from the screen (turn: its CSS rotation,
// in degrees; 0 when the phone is upright, or this isn't a phone).
let turn = 0;
function sideways() {
  if (!touchOnly || !(window.innerWidth > window.innerHeight && window.innerHeight <= 600)) return 0;
  const a = screen.orientation ? screen.orientation.angle : window.orientation;
  return a === 270 || a === -90 ? 90 : -90; // (turned clockwise, or anticlockwise)
}
function wantTop() {
  turn = sideways();
  const vw = turn ? window.innerHeight : window.innerWidth,
    vh = turn ? window.innerWidth : window.innerHeight;
  if (!(vh > vw && vw <= 600)) return -1;
  return Math.max(0, Math.round(((W * vh) / vw - H) / 2));
}
const topFor = (t) => (t >= 0 ? t : DESK_TOP);
let tallNow = false;
function applyLayout() {
  const t = wantTop();
  tallNow = t >= 0;
  TOP = topFor(t);
  document.documentElement.classList.toggle("fullscreen", tallNow);
  // (the page keeps the canvas short enough to fit the window: game.css's --ratio)
  document.body.style.setProperty("--ratio", String(W / (H + 2 * TOP)));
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
  const s = canvas.style;
  if (!tallNow) {
    s.width = s.height = s.position = s.left = s.top = s.transform = "";
    return;
  }
  const vw = turn ? window.innerHeight : window.innerWidth,
    vh = turn ? window.innerWidth : window.innerHeight;
  const k = Math.min(vw / W, vh / (H + 2 * TOP));
  s.width = W * k + "px";
  s.height = (H + 2 * TOP) * k + "px";
  // turned: pinned to the middle of the screen, then turned about its middle
  if (turn) {
    s.position = "fixed";
    s.left = s.top = "50%";
    s.transform = `translate(-50%, -50%) rotate(${turn}deg)`;
  } else s.position = s.left = s.top = s.transform = "";
}
// Match the canvas's resolution to the screen pixels it covers, so the game is never blurry
// (capped at about 3.2 million pixels, so a big phone screen doesn't make each frame too slow).
function fitRes() {
  const shown = canvas.offsetWidth * (window.devicePixelRatio || 1); // (its width before any turn)
  if (!shown) return;
  const cap = Math.sqrt(3.2e6 / (W * (H + 2 * TOP)));
  const res = Math.min(3, cap, Math.max(1, Math.ceil((shown / W) * 4) / 4)); // (in quarter steps)
  if (res === RES) return;
  RES = res;
  canvas.width = Math.round(W * RES);
  canvas.height = Math.round((H + 2 * TOP) * RES);
}
applyLayout();
function onResize() {
  const t = wantTop();
  if (t >= 0 !== tallNow || topFor(t) !== TOP) applyLayout();
  else {
    fitCanvas();
    fitRes();
  }
}
window.addEventListener("resize", onResize);
// (turning a phone from one side straight to the other doesn't change the window's size)
if (screen.orientation) screen.orientation.addEventListener("change", onResize);
else window.addEventListener("orientationchange", onResize);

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
  playShh();
}

document.addEventListener("keydown", (e) => {
  // during the opening, any key skips it (and does nothing else)
  if (intro && state === "ready") {
    if (e.code === "Space" || e.code === "Enter" || e.code.startsWith("Arrow")) e.preventDefault();
    return skipIntro();
  }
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
  if (state === "help" && helpKey(e, list)) return;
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
  else if (e.code === "Escape" && state === "confirm") cancelQuit();
  else if (e.code === "Escape" && state !== "ready") openStart();
  else if (e.code === "KeyH" && state === "ready") openHelp();
}

// How to play's keys: up and down (and Page up / Page down, Space, Home, End) scroll; left and
// right pick a button (scrolling to it); 1 to 6 jump to a chapter. (Enter and Esc as on any
// screen.) True if the key was one of these.
function helpKey(e, list) {
  if (helpMenu) {
    // the menu's open: up and down pick a chapter, Esc closes it (Enter: as on any screen)
    const step = { ArrowUp: -1, KeyW: -1, ArrowLeft: -1, KeyA: -1, ArrowDown: 1, KeyS: 1, ArrowRight: 1, KeyD: 1 }[e.code];
    if (step) {
      e.preventDefault();
      if (!e.repeat) {
        const n = HELP_CHAPTERS.length;
        sel = 2 + ((Math.max(0, sel - 2) + (sel < 2 ? 0 : step) + n) % n);
        sfx.move();
      }
      return true;
    }
    if (e.code === "Escape") {
      toggleHelpMenu();
      return true;
    }
  }
  const view = helpView(),
    by = { ArrowUp: -80, KeyW: -80, ArrowDown: 80, KeyS: 80, PageUp: -view * 0.85, PageDown: view * 0.85, Space: (e.shiftKey ? -1 : 1) * view * 0.85 }[e.code];
  if (by !== undefined) {
    e.preventDefault();
    helpScrollBy(by);
    return true;
  }
  if (e.code === "Home" || e.code === "End") {
    e.preventDefault();
    helpVel = 0;
    helpTarget = e.code === "Home" ? 0 : helpMax();
    return true;
  }
  const step = { ArrowLeft: -1, KeyA: -1, ArrowRight: 1, KeyD: 1 }[e.code];
  if (step) {
    e.preventDefault();
    if (e.repeat) return true;
    sel = (sel + step + list.length) % list.length;
    sfx.move();
    if (sel > 1) helpShow(buttons()[sel]); // (Back and the menu button are pinned: no need)
    return true;
  }
  const n = /^Digit([1-7])$/.exec(e.code);
  if (n) {
    helpMenu = false;
    sel = HELP_PLAY;
    helpGoTo(+n[1] - 1);
    return true;
  }
  return false;
}

// Where on the canvas (in its own pixels) a pointer is, and which button it's on (-1: none).
function toCanvas(e) {
  const r = canvas.getBoundingClientRect();
  if (!turn)
    return [((e.clientX - r.left) * W) / r.width, ((e.clientY - r.top) * (H + 2 * TOP)) / r.height - TOP];
  // turned on its side: undo the turn about the canvas's middle, then scale its unturned size
  const a = (turn * Math.PI) / 180,
    dx = e.clientX - (r.left + r.width / 2),
    dy = e.clientY - (r.top + r.height / 2),
    w = canvas.offsetWidth,
    h = canvas.offsetHeight;
  const lx = dx * Math.cos(a) + dy * Math.sin(a),
    ly = -dx * Math.sin(a) + dy * Math.cos(a);
  return [((lx + w / 2) * W) / w, ((ly + h / 2) * (H + 2 * TOP)) / h - TOP];
}
function buttonAt(list, [x, y]) {
  if (state === "help" && y < -TOP + HELP_HEAD) list = list.slice(0, 2); // (How to play: only Back and the menu button are up in its bar)
  return list.findIndex((b) => x >= b.x && x <= b.x + b.w && y >= b.y - 2 && y <= b.y + b.h);
}

// Playing with a finger (or a mouse) on the game itself:
//   tap the right half: turn the bundle clockwise; tap the left half: turn it back
//   slide left or right: move it, a column for each CELL the finger travels
//   drag down: soft drop, from as soon as the finger is clearly going down until it lifts; and
//   then, if it was a quick swipe or went a long way down: hard drop
//   swipe up: hold the bundle (or swap it with the one held)
// Which one it is gets settled by the first way the finger goes far enough (GESTURE_SLOP);
// a slide stays a slide and a drag down stays a drop until the finger lifts.
const GESTURE_SLOP = 12, // canvas px a finger can wander and still be a tap
  TAP_MS = 300, // longer than this, and it isn't a tap
  SWIPE_MS = 220, // a swipe down this quick (from touching to lifting) is a hard drop…
  SWIPE_MIN = 40, // …if it went at least this far down
  SWIPE_LONG = 4; // and a drag down this many blocks long is one, however slow
let gesture = null; // { id, x0, y0, at, ax (where the next column's move counts from), mode }

// On a screen with buttons a tap presses one; paused, a tap resumes; playing, it starts a gesture.
canvas.addEventListener("pointerdown", (e) => {
  e.preventDefault();
  if (intro && state === "ready") return skipIntro(); // (a tap skips the opening)
  if (settingsShown() && buttonAt([settingsBtn()], toCanvas(e)) === 0) {
    sfx.click();
    return openSettings();
  }
  if (pauseShown() && buttonAt([pauseBtn()], toCanvas(e)) === 0) {
    sfx.click();
    return pause();
  }
  if (soundShown() && buttonAt([soundBtn()], toCanvas(e)) === 0) return toggleMute(); // (its own blip says it's on)
  if (state === "help") {
    // How to play: a drag scrolls the page; a tap that doesn't move presses a button (on lifting)
    const [, y] = toCanvas(e);
    helpDrag = { id: e.pointerId, y0: y, s0: helpScroll, y, t: performance.now(), v: 0, moved: false };
    helpVel = 0;
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {}
    return;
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
  const onGear = (settingsShown() && buttonAt([settingsBtn()], toCanvas(e)) === 0) || (soundShown() && buttonAt([soundBtn()], toCanvas(e)) === 0) || (pauseShown() && buttonAt([pauseBtn()], toCanvas(e)) === 0);
  canvas.style.cursor = i >= 0 || onGear ? "pointer" : "";
  const d = helpDrag;
  if (d && e.pointerId === d.id) {
    const [, y] = toCanvas(e),
      now = performance.now();
    if (Math.abs(y - d.y0) >= GESTURE_SLOP) d.moved = true;
    if (d.moved) {
      helpScroll = helpTarget = helpClamp(d.s0 - (y - d.y0));
      if (now > d.t) d.v = 0.7 * d.v + (0.3 * (d.y - y)) / (now - d.t); // (page px per ms, smoothed)
    }
    d.y = y;
    d.t = now;
  }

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
  } else if (g.mode === "down" && !held.down) {
    held.down = true; // soft drop, straight away (until the finger lifts: see endGesture)
  }
});
canvas.addEventListener("pointerup", (e) => {
  const d = helpDrag;
  if (d && e.pointerId === d.id) {
    helpDrag = null;
    if (state !== "help") return;
    if (d.moved) {
      if (performance.now() - d.t < 80) helpVel = d.v; // a flick keeps it going
      return;
    }
    const list = buttons(),
      i = buttonAt(list, toCanvas(e));
    if (i >= 0) {
      sel = i;
      press(list[i]);
    } else if (helpMenu) toggleHelpMenu(); // (a tap off the open menu closes it)
    return;
  }
  const g = gesture;
  if (!g || e.pointerId !== g.id) return;
  const [x, y] = toCanvas(e),
    ms = performance.now() - g.at;
  endGesture();
  if (state !== "playing" || clearing) return;
  if (!g.mode && ms < TAP_MS) rotate(x >= W / 2 ? 1 : -1); // a tap: which half of the screen?
  else if (g.mode === "down" && ((ms < SWIPE_MS && y - g.y0 >= SWIPE_MIN) || y - g.y0 >= SWIPE_LONG * CELL)) hardDrop();
});
canvas.addEventListener("pointercancel", (e) => {
  if (helpDrag && e.pointerId === helpDrag.id) helpDrag = null;
  if (gesture && e.pointerId === gesture.id) endGesture();
});
// The mouse wheel (or a trackpad) scrolls How to play.
canvas.addEventListener(
  "wheel",
  (e) => {
    if (state !== "help") return;
    e.preventDefault();
    const px = (H + 2 * TOP) / canvas.getBoundingClientRect().height; // (screen px → page px)
    helpScrollBy(e.deltaY * (e.deltaMode === 1 ? 40 : e.deltaMode === 2 ? helpView() : px));
  },
  { passive: false },
);
function endGesture() {
  if (gesture && gesture.mode === "down") held.down = false;
  gesture = null;
}

document.addEventListener("visibilitychange", () => {
  if (document.hidden && state === "playing") pause();
});
