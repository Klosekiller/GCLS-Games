// Shared helpers for every game. game.html loads this before the game's own script.
//
// Plain scripts share one global scope, so a game uses these directly, and they
// draw on the game's own `ctx`. A game must not declare any of these names itself.
// Each game calls setupSound() once, where its sound code starts.

// ---------- Storage (guarded: can throw in private mode) ----------
function safeGet(k) {
  try { return localStorage.getItem(k); } catch { return null; }
}
function safeSet(k, v) {
  try { localStorage.setItem(k, v); } catch {}
}

// ---------- Palette (from the library) ----------
const PAPER = "#f3ead7";
const GOLD = "#d4a64a";
const MAPLE = "#d7a35e";
const NAVY = "#34404f";

// ---------- Sound (Web Audio API, no files needed) ----------
let audio = null; // created on first use, which is always after a key press or tap
let muted = false;
const soundSettings = {
  key: "", // muted state is saved as "<key>-muted"
  type: "square", // default wave for tone()
  volume: 0.12, // default volume for tone()
  blip: 0.12, // volume of the blip played when sound is turned back on
  softStart: false, // fade each note in, so it doesn't click (gentler)
  onMute: null, // called with true/false whenever sound is muted or unmuted
  startMuted: false, // true: sound is always off when the game loads, until the player turns it on
  effectsOff: false, // true: tone() is silent (a game's own setting for its sound effects)
};

// Load this game's saved mute setting, set its defaults and hook up its "Sound: on" button.
// Options are any of the soundSettings above, e.g. setupSound("garden", { type: "sine", volume: 0.1 }).
function setupSound(key, options = {}) {
  Object.assign(soundSettings, options, { key });
  muted = soundSettings.startMuted || safeGet(key + "-muted") === "1";
  updateMuteLabel();
  const btn = document.getElementById("mute");
  if (btn) btn.addEventListener("click", toggleMute);
}

function getAudio() {
  if (!audio) {
    // iPhone/iPad: play through the speaker even when the ringer switch is on silent
    // (the player turned sound on, so they want to hear it).
    try {
      if (navigator.audioSession) navigator.audioSession.type = "playback";
    } catch {}
    audio = new (window.AudioContext || window.webkitAudioContext)();
  }
  // "suspended" before the first tap, "interrupted" on iOS after a call or switching apps
  if (audio.state !== "running") audio.resume().catch(() => {});
  return audio;
}

// iOS only lets sound start from a finished tap (touchend / click), not from pointerdown,
// so wake the audio on those too, and play a silent blip, which is what actually unlocks it.
function unlockAudio() {
  if (muted) return;
  try {
    const a = getAudio();
    const src = a.createBufferSource();
    src.buffer = a.createBuffer(1, 1, 22050);
    src.connect(a.destination);
    src.start(0);
  } catch {}
}
for (const ev of ["touchend", "pointerup", "click", "keydown"]) {
  window.addEventListener(ev, unlockAudio);
}

// Play a short tone that slides from one pitch to another and fades out.
function tone(freqStart, freqEnd, duration, type = soundSettings.type, volume = soundSettings.volume, delay = 0) {
  if (muted || soundSettings.effectsOff) return;
  try {
    const a = getAudio();
    const t = a.currentTime + delay;
    const osc = a.createOscillator();
    const gain = a.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, t);
    osc.frequency.exponentialRampToValueAtTime(freqEnd, t + duration);
    let end = t + duration;
    if (soundSettings.softStart) {
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(volume, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, end);
      end += 0.02;
    } else {
      gain.gain.setValueAtTime(volume, t);
      gain.gain.exponentialRampToValueAtTime(0.001, end);
    }
    osc.connect(gain).connect(a.destination);
    osc.start(t);
    osc.stop(end);
  } catch {
    // no audio support: play silently
  }
}

function updateMuteLabel() {
  const btn = document.getElementById("mute");
  if (btn) btn.textContent = muted ? "Sound: off" : "Sound: on";
}
function toggleMute() {
  muted = !muted;
  safeSet(soundSettings.key + "-muted", muted ? "1" : "0");
  updateMuteLabel();
  if (soundSettings.onMute) soundSettings.onMute(muted);
  if (!muted) tone(660, 660, 0.08, "sine", soundSettings.blip); // a little blip so you know it's on
}

// ---------- Drawing helpers ----------
function R(x, y, w, h, c) {
  ctx.fillStyle = c;
  ctx.fillRect(x, y, w, h);
}
function roundRect(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath(); // so an outline stroked after this joins up neatly
  ctx.fill();
}
function text(str, x, y, font, color, align = "center") {
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.fillText(str, x, y);
}

// ---------- Library logo ----------
// Drawn on a white badge so the brand colors stay true on any background.
const LOGO = new Image();
LOGO.src = "logo-icon.svg";
const LOGO_RATIO = 122 / 182; // width / height of the icon
function drawLogo(cx, top, h) {
  const w = h * LOGO_RATIO,
    pad = h * 0.18;
  ctx.fillStyle = "#ffffff";
  roundRect(cx - w / 2 - pad, top, w + pad * 2, h + pad * 2, Math.min(8, pad * 1.5));
  if (LOGO.complete && LOGO.naturalWidth) ctx.drawImage(LOGO, cx - w / 2, top + pad, w, h);
}

// ---------- Opening card ("GCLS presents") ----------
// Every game opens with it, like a game company's studio card: on black, the library's full logo
// drops in big in the middle with a gold glow, "presents" fades in under it, it holds for a
// moment, then fades away and the black lifts off the game. A tap, click or key skips it.
// game.html starts it (playStudioCard) before the game's script loads. It's drawn on its own
// canvas laid over the game's, so a game needs nothing to have it; one that times its own
// opening to it (Dewey Dash) asks afterStudioCard to be told when it's over.
const FULL_LOGO = new Image();
FULL_LOGO.src = "gcls-logo-color%20(5).svg";
const FULL_LOGO_RATIO = 800 / 261.92, // width / height of the full logo
  FULL_LOGO_PAD = 0.2; // its white plate's padding, as a share of its height
const STUDIO_DROP_MS = 650, // the logo dropping in
  STUDIO_PRESENTS_AT = STUDIO_DROP_MS + 150, // then "presents" fading in, once it has landed…
  STUDIO_PRESENTS_MS = 500,
  STUDIO_OUT_AT = STUDIO_PRESENTS_AT + STUDIO_PRESENTS_MS + 1300, // …holding a moment…
  STUDIO_OUT_MS = 500, // …then fading back to black…
  STUDIO_LIFT_AT = STUDIO_OUT_AT + STUDIO_OUT_MS + 150, // …and after a beat, the black lifting off the game
  STUDIO_LIFT_MS = 400,
  STUDIO_LOGO_WAIT = 1500; // the most to wait for the logo to load before starting anyway
const studioCard = { playing: false, skipped: false, waiting: [] };

// Has the opening card finished? fn(skipped) is called once it has (straight away if it already
// has, or never played). skipped: true if a tap or key cut it short.
function afterStudioCard(fn) {
  if (studioCard.playing) studioCard.waiting.push(fn);
  else fn(studioCard.skipped);
}

function playStudioCard(game) {
  const cover = document.createElement("canvas");
  cover.setAttribute("aria-hidden", "true");
  cover.style.cssText =
    "position:fixed;z-index:1000;border-radius:10px;touch-action:none;cursor:pointer;";
  document.body.appendChild(cover);
  const c = cover.getContext("2d");
  studioCard.playing = true;
  let start = null, // when the clock started (once the logo is in, or we've waited long enough)
    lift = 0; // ms into the black lifting (cut short when skipped)
  const opened = performance.now();

  function finish(skipped) {
    if (!studioCard.playing) return;
    studioCard.playing = false;
    studioCard.skipped = skipped;
    window.removeEventListener("keydown", onKey, true);
    window.removeEventListener("keyup", swallow, true);
    cover.remove();
    for (const fn of studioCard.waiting.splice(0)) fn(skipped);
  }
  // While it plays, keys go to it and not the game (window, capturing: before any game sees them).
  function swallow(e) {
    e.stopImmediatePropagation();
    if (e.code === "Space" || e.code.startsWith("Arrow") || e.code === "Enter") e.preventDefault();
  }
  function onKey(e) {
    swallow(e);
    if (!e.repeat) finish(true);
  }
  window.addEventListener("keydown", onKey, true);
  window.addEventListener("keyup", swallow, true);
  cover.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    finish(true);
  });
  cover.addEventListener("contextmenu", (e) => e.preventDefault());

  function frame(now) {
    if (!studioCard.playing) return;
    if (start === null && ((FULL_LOGO.complete && FULL_LOGO.naturalWidth) || now - opened > STUDIO_LOGO_WAIT))
      start = now;
    const t = start === null ? 0 : now - start;
    if (t >= STUDIO_LIFT_AT + STUDIO_LIFT_MS) return finish(false);

    // sit exactly over the game's canvas (it can move or resize as the page lays out)
    // (a game that turns its canvas, like Shelf Stack on a phone on its side, gets the card turned
    // the same way: it then measures the canvas before the turn and turns about its middle)
    const box = game.getBoundingClientRect(),
      spin = /rotate\([^)]*\)/.exec(game.style.transform),
      r = spin ? { width: game.offsetWidth, height: game.offsetHeight } : box,
      dpr = window.devicePixelRatio || 1;
    Object.assign(cover.style, {
      left: (spin ? box.left + box.width / 2 : box.left) + "px",
      top: (spin ? box.top + box.height / 2 : box.top) + "px",
      width: r.width + "px",
      height: r.height + "px",
      transform: spin ? "translate(-50%, -50%) " + spin[0] : "",
      borderRadius: getComputedStyle(game).borderRadius,
    });
    const pw = Math.round(r.width * dpr),
      ph = Math.round(r.height * dpr);
    if (cover.width !== pw || cover.height !== ph) {
      cover.width = pw;
      cover.height = ph;
    }
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, r.width, r.height);
    const black = 1 - Math.min(1, Math.max(0, (t - STUDIO_LIFT_AT) / STUDIO_LIFT_MS));
    c.fillStyle = `rgba(0, 0, 0, ${black})`;
    c.fillRect(0, 0, r.width, r.height);
    if (start !== null) {
      // a game that gives its width in its own pixels (studioCard.gameWidth) has the card drawn
      // in those, so it grows and shrinks with the game (Dewey Dash, which fills big windows)
      const gw = studioCard.gameWidth && studioCard.gameWidth(),
        k = gw > 0 ? r.width / gw : 1;
      c.setTransform(dpr * k, 0, 0, dpr * k, 0, 0);
      drawStudioCard(c, t, r.width / k, r.height / k);
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

// The card itself, t ms in, on a W × H screen (c: the cover's context).
function drawStudioCard(c, t, W, H) {
  const p = Math.min(1, t / STUDIO_DROP_MS);
  const fade = 1 - Math.min(1, Math.max(0, (t - STUDIO_OUT_AT) / STUDIO_OUT_MS));
  if (p <= 0 || fade <= 0) return;
  // the logo's height: 80, or less to fit a narrow screen
  const h = Math.min(80, (W * 0.8) / (FULL_LOGO_RATIO + FULL_LOGO_PAD * 2)),
    w = h * FULL_LOGO_RATIO,
    pad = h * FULL_LOGO_PAD,
    plateH = h + pad * 2,
    x = W / 2,
    top = (H - plateH) / 2 - 16, // (a little above the middle, to leave room for "presents")
    cy = top + plateH / 2;
  c.save();
  c.globalAlpha = fade;
  // the slow drift closer, from when it lands to when it's gone
  const z = 1 + Math.max(0, t - STUDIO_DROP_MS) * 0.000015;
  c.translate(x, cy);
  c.scale(z, z);
  c.translate(-x, -cy);
  // the glow, once it lands (at about 70% of the drop)
  const g = (t - STUDIO_DROP_MS * 0.7) / 1000;
  if (g > 0 && g < 1) {
    const gr = 100 + g * 220;
    const glow = c.createRadialGradient(x, cy, 0, x, cy, gr);
    glow.addColorStop(0, `rgba(212, 166, 74, ${0.55 * (1 - g)})`);
    glow.addColorStop(1, "rgba(212, 166, 74, 0)");
    c.fillStyle = glow;
    c.fillRect(x - gr, cy - gr, gr * 2, gr * 2);
  }
  // the drop: falls from above, lands at 70%, a small bounce after
  let dy;
  if (p < 0.7) {
    const q = p / 0.7;
    dy = -(1 - q * q) * (top + plateH + 20); // speeding up as it falls
  } else dy = -Math.sin(((p - 0.7) / 0.3) * Math.PI) * 8;
  c.save();
  c.globalAlpha *= Math.min(1, p * 3);
  c.translate(0, dy);
  // the logo, on a white plate so the brand colors stay true
  const rad = Math.min(8, pad * 1.5),
    px = x - w / 2 - pad,
    pw = w + pad * 2;
  c.fillStyle = "#ffffff";
  c.beginPath();
  c.moveTo(px + rad, top);
  c.arcTo(px + pw, top, px + pw, top + plateH, rad);
  c.arcTo(px + pw, top + plateH, px, top + plateH, rad);
  c.arcTo(px, top + plateH, px, top, rad);
  c.arcTo(px, top, px + pw, top, rad);
  c.closePath();
  c.fill();
  if (FULL_LOGO.complete && FULL_LOGO.naturalWidth) c.drawImage(FULL_LOGO, x - w / 2, top + pad, w, h);
  c.restore();
  // "presents" fades in under it once it has landed
  const pr = (t - STUDIO_PRESENTS_AT) / STUDIO_PRESENTS_MS;
  if (pr > 0) {
    c.globalAlpha *= Math.min(1, pr);
    c.font = "italic 20px Fraunces, Georgia, serif";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillStyle = PAPER;
    c.fillText("presents", x, top + plateH + 30);
  }
  c.restore();
}
