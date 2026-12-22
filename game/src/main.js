// Coral Carnival Kart GP — 3 tracks · 8 karts · 6 items · 3 difficulties.
// Race state machine, item effects, camera and DOM wiring. The heavy lifting
// lives in tracks.js (geometry), physics.js (driving + AI), render.js and
// hud.js (drawing), items.js (catalogue), input.js and audio.js.

import { TRACKS, buildTrack, offsetPoint, pointAt } from './tracks.js';
import { KART_DEFS, createKart } from './karts.js';
import { ITEMS, rollItem } from './items.js';
import { stepKart, updateProgress, aiControl, separateKarts, wrapAngle, PLAYER_MAX } from './physics.js';
import { drawWorld } from './render.js';
import { drawHUD, fmtTime, ordinal } from './hud.js';
import { Input } from './input.js';
import { SoundBank } from './audio.js';

const DIFFICULTY = {
  easy:   { label: '🌴 Easy',   aiBase: 274, rubber: 0.085 },
  normal: { label: '☀️ Normal', aiBase: 306, rubber: 0.05 },
  hard:   { label: '🔥 Hard',   aiBase: 334, rubber: 0.022 },
};

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const els = {
  title: document.getElementById('title'),
  pause: document.getElementById('pause'),
  results: document.getElementById('results'),
  chrome: document.getElementById('chrome'),
  touch: document.getElementById('touch'),
  trackRow: document.getElementById('trackRow'),
  bestLine: document.getElementById('bestLine'),
  status: document.getElementById('status'),
  muteBtn: document.getElementById('muteBtn'),
  trophy: document.getElementById('trophy'),
  resultTitle: document.getElementById('resultTitle'),
  resultSub: document.getElementById('resultSub'),
  standings: document.getElementById('standings'),
};

const input = new Input();
const sound = new SoundBank();
const trackCache = new Map();

const state = {
  phase: 'title', // title | countdown | race | finished | results | paused
  prevPhase: 'race',
  trackIdx: 0,
  difficulty: 'easy', // easiest is the first-open default
  totalLaps: 3,
  track: null,
  karts: [],
  player: null,
  bananas: [],
  shells: [],
  particles: [],
  time: 0,
  raceTime: 0,
  countdown: 0,
  lastCountBeep: 4,
  banner: '', bannerTimer: 0, bannerColor: '#ffc53d',
  toast: '', toastTimer: 0,
  camX: 0, camY: 0,
  touchMode: false,
  autopilot: false,
  shotFrozen: false,
  resultsTimer: 0,
  wrongWayTimer: 0,
  muted: false,
};

function getTrack(idx) {
  if (!trackCache.has(idx)) trackCache.set(idx, buildTrack(TRACKS[idx], idx + 3));
  return trackCache.get(idx);
}

// ---------------------------------------------------------------- setup
function setupRace() {
  state.track = getTrack(state.trackIdx);
  const track = state.track;
  for (const box of track.boxes) { box.active = true; box.timer = 0; }
  state.bananas = [];
  state.shells = [];
  state.particles = [];
  state.raceTime = 0;
  state.banner = ''; state.bannerTimer = 0;
  state.toast = ''; state.toastTimer = 0;
  state.wrongWayTimer = 0;

  // Grid slots: 4 rows x 2, player starts 5th so there is a pack to chase.
  const slotOf = [4, 0, 1, 2, 3, 5, 6, 7]; // kart index -> grid slot
  state.karts = KART_DEFS.map((def, i) => {
    const kart = createKart(def, i, i === 0);
    const slot = slotOf[i];
    const row = Math.floor(slot / 2), col = slot % 2;
    const sBehind = -64 - row * 86;
    const p = offsetPoint(track, sBehind, col === 0 ? -40 : 40);
    kart.x = p.x; kart.y = p.y; kart.ang = p.ang;
    const at = pointAt(track, sBehind);
    kart.sampleIndex = at.index;
    kart.s = ((sBehind % track.length) + track.length) % track.length;
    kart.progress = sBehind;
    kart.position = slot + 1;
    kart.aiOffset = [-44, 30, -18, 46, -34, 14, 40][i - 1] || 0;
    kart.aiSkill = 0.97 + ((i * 37) % 10) / 110; // 0.97..1.05, deterministic
    kart.padCooldown = 0;
    return kart;
  });
  state.player = state.karts[0];
  const focus = offsetPoint(track, -150, 0);
  state.camX = focus.x; state.camY = focus.y;
  updatePositions();
}

function showPhase() {
  els.title.classList.toggle('hidden', state.phase !== 'title');
  els.pause.classList.toggle('hidden', state.phase !== 'paused');
  els.results.classList.toggle('hidden', state.phase !== 'results');
  const inRace = ['countdown', 'race', 'finished', 'paused'].includes(state.phase);
  els.chrome.classList.toggle('hidden', !inRace);
  state.touchMode = inRace && (window.innerWidth < 820 || 'ontouchstart' in window);
  els.touch.classList.toggle('on', state.touchMode && state.phase !== 'paused');
}

function toTitle() {
  state.phase = 'title';
  setupRace();
  refreshTitle();
  showPhase();
  els.status.textContent = 'Coral Carnival Kart GP title screen. Pick a track and press Start Race.';
}

function startRace() {
  sound.unlock();
  setupRace();
  state.phase = 'countdown';
  state.countdown = 3.0;
  state.lastCountBeep = 4;
  showPhase();
  els.status.textContent = `Race starting on ${state.track.def.name}. Countdown.`;
}

function refreshTitle() {
  for (const btn of els.trackRow.children) {
    btn.classList.toggle('sel', Number(btn.dataset.track) === state.trackIdx);
  }
  document.querySelectorAll('#diffRow .segBtn').forEach((b) =>
    b.classList.toggle('sel', b.dataset.diff === state.difficulty));
  document.querySelectorAll('#lapRow .segBtn').forEach((b) =>
    b.classList.toggle('sel', Number(b.dataset.laps) === state.totalLaps));
  const best = loadBest();
  els.bestLine.textContent = best
    ? `★ Your best on ${TRACKS[state.trackIdx].name} (${state.totalLaps} laps): ${fmtTime(best)}`
    : '';
}

function bestKey() { return `cckgp-best-${TRACKS[state.trackIdx].id}-${state.totalLaps}`; }
function loadBest() {
  try { const v = Number(localStorage.getItem(bestKey())); return v > 0 ? v : 0; }
  catch { return 0; }
}
function saveBest(t) {
  try {
    const prev = loadBest();
    if (!prev || t < prev) localStorage.setItem(bestKey(), String(t));
  } catch { /* private mode: best times simply do not persist */ }
}

// ---------------------------------------------------------------- items
function toast(text, dur = 2.2) { state.toast = text; state.toastTimer = dur; }
function banner(text, color = '#ffc53d', dur = 1.6) {
  state.banner = text; state.bannerColor = color; state.bannerTimer = dur;
}

function spawnParticles(x, y, n, colors, speed = 130, size = 5, life = 0.7) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = speed * (0.35 + Math.random() * 0.85);
    state.particles.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
      life: life * (0.6 + Math.random() * 0.7), maxLife: life,
      size: size * (0.6 + Math.random() * 0.9),
      color: colors[i % colors.length],
    });
  }
}

function spinKart(kart, attacker) {
  if (kart.star > 0 || kart.spin > 0 || kart.finished) return false;
  if (kart.shield > 0) {
    kart.shield = 0;
    spawnParticles(kart.x, kart.y, 14, ['#aee9ff', '#4cc9f0', '#fff7e6']);
    if (kart.isPlayer) { toast('🫧 Bubble Shield blocked it!'); sound.shieldUp(); }
    return false;
  }
  kart.spin = 1.15;
  kart.speed *= 0.22;
  spawnParticles(kart.x, kart.y, 16, ['#ffc53d', '#ff5d47', '#fff7e6']);
  if (kart.isPlayer) { toast('💫 Spun out!'); sound.spin(); }
  else if (attacker && attacker.isPlayer) { toast(`💥 ${kart.name} spun out!`); sound.hit(); }
  return true;
}

function useItem(kart) {
  if (!kart.item || kart.spin > 0 || state.phase !== 'race') return;
  const id = kart.item;
  kart.item = null;
  const me = kart.isPlayer;
  if (id === 'boost') {
    kart.boost = Math.max(kart.boost, 1.7);
    spawnParticles(kart.x, kart.y, 18, ['#ff9e2c', '#ffc53d', '#ff5d47']);
    if (me) { toast('🚀 Turbo Boost!'); sound.boost(); }
  } else if (id === 'shield') {
    kart.shield = 9;
    if (me) { toast('🫧 Bubble Shield up!'); sound.shieldUp(); }
  } else if (id === 'banana') {
    const bx = kart.x - Math.cos(kart.ang) * 42;
    const by = kart.y - Math.sin(kart.ang) * 42;
    state.bananas.push({ x: bx, y: by, owner: kart, age: 0, rot: Math.random() * 6 });
    if (me) { toast('🍌 Banana dropped!'); sound.drop(); }
  } else if (id === 'seeker') {
    const ahead = state.karts
      .filter((k) => k !== kart && !k.finished && k.progress > kart.progress)
      .sort((a, b) => a.progress - b.progress)[0] || null;
    state.shells.push({
      x: kart.x + Math.cos(kart.ang) * 34, y: kart.y + Math.sin(kart.ang) * 34,
      ang: kart.ang, speed: 430, owner: kart, target: ahead, life: 7,
    });
    if (me) { toast(ahead ? `🐚 Seeker away — chasing ${ahead.name}!` : '🐚 Seeker away!'); sound.launch(); }
  } else if (id === 'star') {
    kart.star = 6.5;
    kart.boost = Math.max(kart.boost, 0.6);
    spawnParticles(kart.x, kart.y, 24, ['#ffc53d', '#fff3b0', '#ff8fab']);
    if (me) { toast('⭐ STAR POWER — untouchable!'); sound.starJingle(); }
  } else if (id === 'thunder') {
    let hitCount = 0;
    for (const other of state.karts) {
      if (other === kart || other.finished) continue;
      if (other.star > 0) continue;
      if (other.shield > 0) { other.shield = 0; continue; }
      other.shrink = 4.5;
      other.speed *= 0.5;
      hitCount++;
      spawnParticles(other.x, other.y, 12, ['#b388ff', '#ffc53d', '#fff7e6']);
    }
    if (me) { toast(`⚡ Thunder Zap shrank ${hitCount} rival${hitCount === 1 ? '' : 's'}!`); sound.thunder(); }
    else if (state.player.shrink > 0) { toast('⚡ Zapped — you shrank!'); sound.thunder(); }
  }
}

function giveItem(kart) {
  kart.item = rollItem(kart.position, state.karts.length);
  kart.itemTimer = 0;
  kart.aiUseAt = state.raceTime + 2.4 + Math.random() * 4.2;
  if (kart.isPlayer) {
    toast(`${ITEMS[kart.item].icon} ${ITEMS[kart.item].name} — ${ITEMS[kart.item].blurb}! [SPACE]`);
    sound.pickup();
  }
  spawnParticles(kart.x, kart.y - 10, 10, ['#ffc53d', '#ff8fab', '#0e9aa7'], 90, 4, 0.55);
}

// ---------------------------------------------------------------- race flow
function updatePositions() {
  const ordered = [...state.karts].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.progress - a.progress;
  });
  ordered.forEach((kart, i) => { kart.position = i + 1; });
  return ordered;
}

function finishKart(kart) {
  kart.finished = true;
  kart.finishTime = state.raceTime;
  spawnParticles(kart.x, kart.y, 42, ['#ff5d47', '#ffc53d', '#0e9aa7', '#ff8fab'], 240, 6, 1.1);
  if (kart.isPlayer) {
    state.phase = 'finished';
    state.resultsTimer = 1.7;
    banner('🏁 FINISH!', '#2ec4a6', 1.7);
    saveBest(state.raceTime);
    updatePositions();
    sound.fanfare(kart.position === 1);
    els.status.textContent = `You finished ${ordinal(kart.position)} in ${fmtTime(state.raceTime)}.`;
    showPhase();
  }
}

function showResults() {
  state.phase = 'results';
  const ordered = updatePositions();
  const me = state.player;
  const won = me.position === 1;
  els.trophy.textContent = won ? '🏆' : me.position <= 3 ? '🥈' : '🏁';
  els.resultTitle.textContent = won ? 'YOU WIN!' : `You finished ${ordinal(me.position)}`;
  els.resultSub.textContent =
    `${state.track.def.name} · ${state.totalLaps} lap${state.totalLaps > 1 ? 's' : ''} · ${DIFFICULTY[state.difficulty].label} · your time ${fmtTime(me.finishTime)}` +
    (me.bestLap ? ` · best lap ${fmtTime(me.bestLap)}` : '');
  els.standings.innerHTML = '';
  for (const kart of ordered) {
    const row = document.createElement('div');
    row.className = 'standRow' + (kart.isPlayer ? ' me' : '');
    let timeText;
    if (kart.finished) timeText = fmtTime(kart.finishTime);
    else {
      const remaining = state.totalLaps * state.track.length - kart.progress;
      const projected = state.raceTime + remaining / 250;
      timeText = `≈${fmtTime(projected)}`;
    }
    row.innerHTML =
      `<span class="pos">${ordinal(kart.position)}</span>` +
      `<span class="dot" style="background:${kart.def.body}"></span>` +
      `<span class="nm">${kart.name}</span><span>${timeText}</span>`;
    els.standings.appendChild(row);
  }
  // confetti over the finish straight
  const p = offsetPoint(state.track, 40, 0);
  spawnParticles(p.x, p.y, 70, ['#ff5d47', '#ffc53d', '#0e9aa7', '#ff8fab', '#7fb069'], 320, 6, 1.6);
  showPhase();
}

function playerControl(dt) {
  if (state.autopilot || state.phase === 'finished') {
    const ctrl = aiControl(state.track, state.player, state.time, PLAYER_MAX, state.karts);
    ctrl.maxSpeed = PLAYER_MAX;
    if (state.player.item) {
      state.player.itemTimer += dt;
      if (state.player.itemTimer > 0.9) useItem(state.player);
    }
    return ctrl;
  }
  return {
    steer: input.steer(),
    gas: input.gas,
    brake: input.brake,
    drift: input.drift,
    maxSpeed: PLAYER_MAX,
  };
}

function updateRace(dt) {
  state.raceTime += dt;
  const track = state.track;
  const diff = DIFFICULTY[state.difficulty];

  for (const kart of state.karts) {
    let ctrl;
    if (kart.isPlayer) {
      ctrl = playerControl(dt);
    } else {
      // rubber-banding keeps the pack honest but beatable on Easy
      const gap = kart.progress - state.player.progress;
      let factor = 1;
      if (gap > 520) factor = 1 - diff.rubber;
      else if (gap < -520) factor = 1 + diff.rubber;
      const base = diff.aiBase * factor * (kart.finished ? 0.72 : 1);
      ctrl = aiControl(track, kart, state.time, base, state.karts);
      if (kart.item && state.raceTime >= kart.aiUseAt && !kart.finished) useItem(kart);
    }
    stepKart(kart, ctrl, dt, { maxSpeed: ctrl.maxSpeed });
    kart.padCooldown = Math.max(0, (kart.padCooldown || 0) - dt);
    updateProgress(track, kart);

    // laps + finish, driven purely by along-track progress
    const lapNow = Math.floor(kart.progress / track.length) + 1;
    if (lapNow > kart.lap && !kart.finished) {
      kart.lap = lapNow;
      const lapTime = state.raceTime - kart.lapStart;
      kart.lapStart = state.raceTime;
      if (lapNow > 1 && lapTime > 4) {
        kart.lastLap = lapTime;
        if (!kart.bestLap || lapTime < kart.bestLap) kart.bestLap = lapTime;
      }
      if (kart.isPlayer && lapNow <= state.totalLaps) {
        if (lapNow === state.totalLaps && state.totalLaps > 1) banner('🔔 FINAL LAP!', '#ff5d47');
        else banner(`LAP ${lapNow}/${state.totalLaps}`, '#ffc53d');
        toast(`Lap time ${fmtTime(lapTime)}`);
        sound.lap();
      }
    }
    if (!kart.finished && kart.progress >= state.totalLaps * track.length) finishKart(kart);

    // item boxes
    if (!kart.item && !kart.finished) {
      for (const box of track.boxes) {
        if (!box.active) continue;
        const dx = kart.x - box.x, dy = kart.y - box.y;
        if (dx * dx + dy * dy < 36 * 36) {
          box.active = false; box.timer = 3.5;
          giveItem(kart);
          break;
        }
      }
    }
    // boost pads
    if (kart.padCooldown <= 0 && kart.spin <= 0) {
      for (const pad of track.pads) {
        const dx = kart.x - pad.x, dy = kart.y - pad.y;
        if (dx * dx + dy * dy < 46 * 46) {
          kart.boost = Math.max(kart.boost, 1.0);
          kart.padCooldown = 1.6;
          spawnParticles(kart.x, kart.y, 12, ['#2ec4a6', '#a7f3e8'], 110, 4, 0.5);
          if (kart.isPlayer) sound.boost();
          break;
        }
      }
    }
    // drift smoke / off-track dust
    if ((kart.drifting || (kart.offTrack && Math.abs(kart.speed) > 90)) && Math.random() < 0.55) {
      state.particles.push({
        x: kart.x - Math.cos(kart.ang) * 18, y: kart.y - Math.sin(kart.ang) * 18,
        vx: (Math.random() - 0.5) * 40, vy: (Math.random() - 0.5) * 40,
        life: 0.45, maxLife: 0.45, size: 6, color: kart.offTrack ? '#d9c39a' : '#e8e8f0',
      });
    }
  }

  // kart-on-kart: star power spins whoever it touches
  for (const [a, b] of separateKarts(state.karts, dt)) {
    if (a.star > 0 && b.star <= 0) spinKart(b, a);
    else if (b.star > 0 && a.star <= 0) spinKart(a, b);
  }

  // bananas
  for (const banana of state.bananas) {
    banana.age += dt;
    for (const kart of state.karts) {
      if (kart.finished || kart.spin > 0) continue;
      if (kart === banana.owner && banana.age < 1.6) continue;
      const dx = kart.x - banana.x, dy = kart.y - banana.y;
      if (dx * dx + dy * dy < 27 * 27) {
        banana.dead = true;
        spinKart(kart, banana.owner);
        break;
      }
    }
  }
  state.bananas = state.bananas.filter((b) => !b.dead && b.age < 45);

  // seeker shells
  for (const shell of state.shells) {
    shell.life -= dt;
    if (shell.target && !shell.target.finished) {
      const desired = Math.atan2(shell.target.y - shell.y, shell.target.x - shell.x);
      const turn = Math.max(-3.4 * dt, Math.min(3.4 * dt, wrapAngle(desired - shell.ang)));
      shell.ang += turn;
    }
    shell.x += Math.cos(shell.ang) * shell.speed * dt;
    shell.y += Math.sin(shell.ang) * shell.speed * dt;
    if (Math.random() < 0.8) {
      state.particles.push({
        x: shell.x, y: shell.y, vx: 0, vy: 0, life: 0.3, maxLife: 0.3, size: 4, color: '#ffb3a3',
      });
    }
    for (const kart of state.karts) {
      if (kart === shell.owner || kart.finished) continue;
      const dx = kart.x - shell.x, dy = kart.y - shell.y;
      if (dx * dx + dy * dy < 30 * 30) {
        shell.life = 0;
        spinKart(kart, shell.owner);
        break;
      }
    }
  }
  state.shells = state.shells.filter((s) => s.life > 0);

  for (const box of track.boxes) {
    if (!box.active) {
      box.timer -= dt;
      if (box.timer <= 0) box.active = true;
    }
  }

  updatePositions();

  // wrong-way nudge
  const p = state.player;
  const tangent = track.samples[p.sampleIndex].ang;
  if (p.speed > 70 && Math.abs(wrapAngle(p.ang - tangent)) > 2.35) {
    state.wrongWayTimer += dt;
    if (state.wrongWayTimer > 0.9) { toast('⚠ WRONG WAY — turn around!'); state.wrongWayTimer = -2.5; }
  } else if (state.wrongWayTimer > 0) state.wrongWayTimer = 0;

  if (state.phase === 'finished') {
    state.resultsTimer -= dt;
    if (state.resultsTimer <= 0) showResults();
  }
}

function updateParticles(dt) {
  for (const p of state.particles) {
    p.life -= dt;
    p.x += p.vx * dt; p.y += p.vy * dt;
    p.vx *= 1 - 1.6 * dt; p.vy *= 1 - 1.6 * dt;
  }
  state.particles = state.particles.filter((p) => p.life > 0);
}

// ---------------------------------------------------------------- camera + loop
let viewW = 0, viewH = 0, dpr = 1;
function resize() {
  dpr = Math.min(2, window.devicePixelRatio || 1);
  viewW = window.innerWidth; viewH = window.innerHeight;
  canvas.width = Math.round(viewW * dpr);
  canvas.height = Math.round(viewH * dpr);
  showPhase();
}
window.addEventListener('resize', resize);

function currentView(dt) {
  const baseZoom = Math.max(0.6, Math.min(1.22, Math.min(viewW, viewH) / 600));
  let focusX, focusY, zoom = baseZoom;
  // Ease the camera out a touch at full chat / on boost for a sense of speed.
  if (state.phase !== 'title' && state.player) {
    const speedRatio = Math.min(1, Math.abs(state.player.speed) / 460);
    zoom = baseZoom * (1 - speedRatio * 0.13);
  }
  if (state.phase === 'title') {
    const focus = offsetPoint(state.track, -140, 0);
    focusX = focus.x; focusY = focus.y;
    zoom = baseZoom * 0.86;
    state.camX = focusX; state.camY = focusY;
  } else {
    const p = state.player;
    focusX = p.x + Math.cos(p.ang) * Math.min(120, Math.abs(p.speed) * 0.32);
    focusY = p.y + Math.sin(p.ang) * Math.min(120, Math.abs(p.speed) * 0.32);
    const k = 1 - Math.exp(-dt * 5.2);
    state.camX += (focusX - state.camX) * k;
    state.camY += (focusY - state.camY) * k;
  }
  let camX = state.camX;
  // On the title screen, shift the scene right so the grid clears the card.
  if (state.phase === 'title' && viewW > 820) camX -= (viewW * 0.21) / zoom;
  return { w: viewW, h: viewH, camX, camY: state.camY, zoom };
}

let lastTs = performance.now();
function frame(ts) {
  requestAnimationFrame(frame);
  let dt = Math.min(0.05, (ts - lastTs) / 1000);
  lastTs = ts;
  if (state.phase !== 'paused') {
    state.time += dt;
    state.bannerTimer = Math.max(0, state.bannerTimer - dt);
    state.toastTimer = Math.max(0, state.toastTimer - dt);
    if (!state.shotFrozen) {
      if (state.phase === 'countdown') {
        state.countdown -= dt;
        const beep = Math.ceil(state.countdown);
        if (beep < state.lastCountBeep && beep >= 1) { sound.countBeep(false); state.lastCountBeep = beep; }
        if (state.countdown <= 0) {
          state.phase = 'race';
          banner('GO! GO! GO!', '#2ec4a6', 0.95);
          sound.countBeep(true);
          for (const kart of state.karts) kart.lapStart = 0;
          els.status.textContent = 'GO! Race on.';
          showPhase();
        }
      } else if (state.phase === 'race' || state.phase === 'finished') {
        // fixed substeps keep collisions + progress tracking stable
        let remaining = dt;
        while (remaining > 0) {
          const step = Math.min(remaining, 1 / 120);
          updateRace(step);
          remaining -= step;
          if (state.phase === 'results') break;
        }
      }
      updateParticles(dt);
    }
  }
  const view = currentView(dt);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  drawWorld(ctx, state, view);
  if (['countdown', 'race', 'finished', 'paused'].includes(state.phase)) drawHUD(ctx, state, view);
  sound.engine(state.player ? state.player.speed / PLAYER_MAX : 0,
    state.phase === 'race' || state.phase === 'countdown');
}

// ---------------------------------------------------------------- wiring
TRACKS.forEach((def, i) => {
  const btn = document.createElement('button');
  btn.className = 'trackBtn';
  btn.dataset.track = String(i);
  btn.innerHTML = `<span class="swatch" style="background:${def.swatch}"></span>${def.name}<small>${def.sub}</small>`;
  btn.addEventListener('click', () => {
    sound.unlock(); sound.click();
    state.trackIdx = i;
    setupRace();
    refreshTitle();
  });
  els.trackRow.appendChild(btn);
});
document.querySelectorAll('#diffRow .segBtn').forEach((btn) => {
  btn.addEventListener('click', () => {
    sound.unlock(); sound.click();
    state.difficulty = btn.dataset.diff;
    refreshTitle();
  });
});
document.querySelectorAll('#lapRow .segBtn').forEach((btn) => {
  btn.addEventListener('click', () => {
    sound.unlock(); sound.click();
    state.totalLaps = Number(btn.dataset.laps);
    refreshTitle();
  });
});
document.getElementById('startBtn').addEventListener('click', startRace);
document.getElementById('againBtn').addEventListener('click', startRace);
document.getElementById('changeBtn').addEventListener('click', toTitle);
document.getElementById('quitBtn').addEventListener('click', toTitle);
document.getElementById('resumeBtn').addEventListener('click', togglePause);
document.getElementById('pauseBtn').addEventListener('click', togglePause);
els.muteBtn.addEventListener('click', toggleMute);

function togglePause() {
  if (state.phase === 'race' || state.phase === 'countdown' || state.phase === 'finished') {
    state.prevPhase = state.phase;
    state.phase = 'paused';
    showPhase();
  } else if (state.phase === 'paused') {
    state.phase = state.prevPhase;
    showPhase();
  }
}
function toggleMute() {
  state.muted = !state.muted;
  sound.setMuted(state.muted);
  els.muteBtn.textContent = state.muted ? '✕' : '♪';
  els.muteBtn.setAttribute('aria-label', state.muted ? 'Unmute' : 'Mute');
}

input.onAny = () => sound.unlock();
input.onItem = () => { if (state.phase === 'race') useItem(state.player); };
input.onPause = () => togglePause();
input.onMute = () => toggleMute();
input.bindHold(document.getElementById('tLeft'), 'touchLeft');
input.bindHold(document.getElementById('tRight'), 'touchRight');
input.bindHold(document.getElementById('tGas'), 'touchGas');
input.bindHold(document.getElementById('tBrake'), 'touchBrake');
input.bindTap(document.getElementById('tItem'), () => {
  if (state.phase === 'race') useItem(state.player);
});

// ---------------------------------------------------------------- screenshot staging
// ?shot=cover|race|item|finish stages a real, deterministic race scene for
// the dossier screenshots. Physics is frozen; rendering is the game's own.
function stageShot(kind) {
  state.shotFrozen = true;
  if (kind === 'cover') { toTitle(); return; }
  setupRace();
  const track = state.track;
  const place = (kart, s, lat, progressLaps = 1) => {
    const p = offsetPoint(track, s, lat);
    kart.x = p.x; kart.y = p.y; kart.ang = p.ang;
    kart.sampleIndex = pointAt(track, s).index;
    kart.s = ((s % track.length) + track.length) % track.length;
    kart.progress = progressLaps * track.length + s;
    kart.lap = progressLaps + 1;
    kart.speed = 300;
  };
  if (kind === 'race' || kind === 'item') {
    state.phase = 'race';
    state.raceTime = 47.3;
    const base = track.length * 0.30;
    const order = [150, 96, 44, 0, -58, -112, -168, -226]; // player 4th, pack around
    const lats = [-34, 38, -8, 12, -44, 30, -20, 44];
    state.karts.forEach((kart, i) => place(kart, base + order[i === 0 ? 3 : i < 4 ? i - 1 : i], lats[i]));
    state.player.item = kind === 'item' ? 'boost' : 'seeker';
    state.karts[1].item = 'banana';
    state.karts[2].shield = 5;
    if (kind === 'item') {
      state.player.speed = 438;
      state.player.boost = 1.4;
      state.player.shield = 6;
      state.player.position = 2;
      toast('🚀 Turbo Boost!', 99);
      const ahead = state.karts[1];
      state.shells.push({
        x: state.player.x + Math.cos(state.player.ang) * 120,
        y: state.player.y + Math.sin(state.player.ang) * 120,
        ang: state.player.ang, speed: 430, owner: state.player, target: ahead, life: 7,
      });
      state.bananas.push({
        x: state.player.x - Math.cos(state.player.ang) * 90,
        y: state.player.y - Math.sin(state.player.ang) * 90,
        owner: state.player, age: 2, rot: 1,
      });
      spawnParticles(state.player.x, state.player.y, 26, ['#ff9e2c', '#ffc53d', '#ff5d47'], 170, 5, 0.9);
    }
    updatePositions();
    if (kind === 'item') state.player.position = 2;
    state.camX = state.player.x; state.camY = state.player.y;
    showPhase();
  } else if (kind === 'finish') {
    state.phase = 'race';
    state.raceTime = 92.4;
    const L = track.length;
    state.karts.forEach((kart, i) => {
      place(kart, -30 - i * 62, i % 2 === 0 ? -36 : 36, state.totalLaps - 1);
      kart.progress = state.totalLaps * L - 30 - i * 62;
      kart.finished = i < 3;
      kart.finishTime = 88.2 + i * 2.1;
      kart.speed = 240;
    });
    state.player.finished = true;
    state.player.finishTime = 88.2;
    state.player.bestLap = 28.6;
    state.camX = state.player.x; state.camY = state.player.y;
    showResults();
  }
}

const params = new URLSearchParams(location.search);
resize();
setupRace();
refreshTitle();
showPhase();
const shot = params.get('shot');
if (shot) stageShot(shot);
requestAnimationFrame(frame);

// Test/automation handle (also handy for curious players in devtools).
window.__kart = {
  state, startRace, toTitle, useItem, giveItem,
  setAutopilot(v) { state.autopilot = !!v; },
  setSettings(trackIdx, difficulty, laps) {
    state.trackIdx = trackIdx; state.difficulty = difficulty; state.totalLaps = laps;
    setupRace(); refreshTitle(); showPhase();
  },
};
