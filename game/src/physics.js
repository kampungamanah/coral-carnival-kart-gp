// Kart movement, track-progress tracking (lap counting that cannot be
// shortcut) and the rival AI driver.

import { offsetPoint } from './tracks.js';

export const PLAYER_MAX = 338;
export const BOOST_MAX = 472;

export function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

// Advance one kart. ctrl = { steer:-1..1, gas, brake, drift }.
// env.maxSpeed is the kart's current cap before boost/off-track adjustments.
export function stepKart(kart, ctrl, dt, env) {
  kart.boost = Math.max(0, kart.boost - dt);
  kart.shield = Math.max(0, kart.shield - dt);
  kart.star = Math.max(0, kart.star - dt);
  kart.shrink = Math.max(0, kart.shrink - dt);

  if (kart.spin > 0) {
    kart.spin -= dt;
    kart.ang += 11 * dt;
    kart.speed *= Math.max(0, 1 - 3.2 * dt);
    kart.x += Math.cos(kart.ang) * kart.speed * dt;
    kart.y += Math.sin(kart.ang) * kart.speed * dt;
    return;
  }

  let maxSpeed = env.maxSpeed;
  if (kart.boost > 0) maxSpeed = BOOST_MAX;
  if (kart.star > 0) maxSpeed = Math.max(maxSpeed, 408);
  if (kart.shrink > 0) maxSpeed *= 0.58;
  if (kart.offTrack && kart.boost <= 0 && kart.star <= 0) maxSpeed = Math.min(maxSpeed, 168);
  kart.currentMax = maxSpeed;

  const accel = kart.boost > 0 ? 420 : 285;
  if (ctrl.brake && kart.speed > 8) kart.speed -= 430 * dt;
  else if (ctrl.gas && kart.speed < maxSpeed) kart.speed += accel * dt;
  else if (ctrl.brake) kart.speed -= 190 * dt;
  else kart.speed -= kart.speed * 0.55 * dt; // coast drag
  if (kart.offTrack) kart.speed -= kart.speed * 0.9 * dt;
  const reverseMax = -118;
  if (kart.speed > maxSpeed) kart.speed = Math.max(maxSpeed, kart.speed - 340 * dt);
  kart.speed = Math.max(reverseMax, kart.speed);

  // Steering authority grows with speed, but a kart can always turn itself
  // around at a crawl — otherwise a spin-out facing backwards is a soft-lock.
  const speedRatio = Math.max(0.38, Math.min(1, Math.abs(kart.speed) / 150));
  const drifting = ctrl.drift && Math.abs(ctrl.steer) > 0.2 && kart.speed > 175;
  let turnRate = 2.55 * speedRatio * (kart.speed < 0 ? -1 : 1);
  if (drifting) {
    turnRate *= 1.6;
    kart.driftCharge = (kart.driftCharge || 0) + dt;
    kart.speed -= 26 * dt;
  } else if (kart.driftCharge > 0) {
    if (kart.driftCharge > 0.75 && !ctrl.drift) kart.boost = Math.max(kart.boost, 0.75); // drift mini-turbo
    kart.driftCharge = 0;
  }
  kart.drifting = drifting;
  kart.ang = wrapAngle(kart.ang + ctrl.steer * turnRate * dt);
  kart.steerVis += (ctrl.steer - kart.steerVis) * Math.min(1, dt * 10);

  kart.x += Math.cos(kart.ang) * kart.speed * dt;
  kart.y += Math.sin(kart.ang) * kart.speed * dt;
}

// Track where a kart is along the loop. Searching only a window around the
// last known sample means progress can only advance along the road itself —
// cutting across the infield never skips a checkpoint or fakes a lap.
export function updateProgress(track, kart) {
  const sm = track.samples;
  const n = sm.length;
  let best = kart.sampleIndex, bestD = Infinity;
  for (let k = -18; k <= 32; k++) {
    const i = ((kart.sampleIndex + k) % n + n) % n;
    const dx = kart.x - sm[i].x, dy = kart.y - sm[i].y;
    const d = dx * dx + dy * dy;
    if (d < bestD) { bestD = d; best = i; }
  }
  const sample = sm[best];
  let ds = sample.s - kart.s;
  if (ds > track.length / 2) ds -= track.length;
  if (ds < -track.length / 2) ds += track.length;
  ds = Math.max(-30, Math.min(30, ds));
  kart.progress += ds;
  kart.s = sample.s;
  kart.sampleIndex = best;
  kart.trackDist = Math.sqrt(bestD);
  kart.offTrack = kart.trackDist > track.width / 2 + 2;
  return ds;
}

// Rival driver: chase a point ahead on the racing line, brake for bends.
// Returns a ctrl object plus the speed cap the difficulty allows.
export function aiControl(track, kart, time, baseMax, others = []) {
  const lookahead = 96 + Math.max(0, kart.speed) * 0.42;
  const weave = Math.sin(time * 0.45 + kart.index * 1.7) * 16;
  // Overtaking: if a kart is just ahead on our line, swing to the other side
  // instead of rear-ending it (which also stops idle players being shoved).
  let lateral = kart.aiOffset + weave;
  let trafficFactor = 1;
  let trafficCap = Infinity;
  for (const other of others) {
    if (other === kart) continue;
    const gap = other.progress - kart.progress;
    if (gap > 4 && gap < 118) {
      const dx = other.x - kart.x, dy = other.y - kart.y;
      const dist2 = dx * dx + dy * dy;
      if (dist2 < 84 * 84) {
        lateral += (kart.aiOffset >= (other.aiOffset || 0) ? 1 : -1) * 58;
        trafficFactor = 0.94;
        // Never ram the kart ahead: match its speed until the swing clears.
        // Only when it is actually in front of our nose, not alongside.
        const dist = Math.sqrt(dist2) || 1;
        const aheadDot = (dx * Math.cos(kart.ang) + dy * Math.sin(kart.ang)) / dist;
        if (dist2 < 74 * 74 && aheadDot > 0.55) {
          trafficCap = Math.min(trafficCap, Math.max(0, other.speed) + 30);
        }
      }
    }
  }
  lateral = Math.max(-62, Math.min(62, lateral));
  const target = offsetPoint(track, kart.s + lookahead, lateral);
  const desired = Math.atan2(target.y - kart.y, target.x - kart.x);
  const diff = wrapAngle(desired - kart.ang);
  const steer = Math.max(-1, Math.min(1, diff * 2.4));

  // How sharp is the road just ahead? Slow for hairpins, flat-out on straights.
  const now = track.samples[kart.sampleIndex];
  const ahead = track.samples[(kart.sampleIndex + 34) % track.samples.length];
  const bend = Math.abs(wrapAngle(ahead.ang - now.ang));
  const cornerFactor = Math.max(0.62, 1 - bend * 0.34);

  // Facing the wrong way (after a spin): creep forward while turning round
  // rather than sitting still forever.
  const recovering = Math.abs(diff) > 1.1;
  return {
    steer,
    gas: true,
    brake: Math.abs(diff) > 0.95 && kart.speed > 210,
    drift: bend > 0.75 && kart.speed > 230,
    maxSpeed: recovering ? 108
      : Math.min(baseMax * cornerFactor * kart.aiSkill * trafficFactor, trafficCap),
  };
}

// Gentle kart-on-kart separation so the grid never stacks into one blob.
// Returns pairs that touched (for star-power spin-outs).
export function separateKarts(karts, dt = 1 / 60) {
  const touches = [];
  for (let i = 0; i < karts.length; i++) {
    for (let j = i + 1; j < karts.length; j++) {
      const a = karts[i], b = karts[j];
      const dx = b.x - a.x, dy = b.y - a.y;
      const d2 = dx * dx + dy * dy;
      const min = 40;
      if (d2 > min * min || d2 === 0) continue;
      const d = Math.sqrt(d2);
      const push = ((min - d) / 2) * Math.min(1, dt * 16);
      const nx = dx / d, ny = dy / d;
      // The moving kart does most of the dodging; a stationary kart that a
      // rival brushes should stay put, not get shoved down the road.
      const speedSum = Math.abs(a.speed) + Math.abs(b.speed) + 20;
      const aShare = Math.max(0.12, Math.min(0.88, Math.abs(a.speed) / speedSum));
      a.x -= nx * push * 2 * aShare; a.y -= ny * push * 2 * aShare;
      b.x += nx * push * 2 * (1 - aShare); b.y += ny * push * 2 * (1 - aShare);
      // dt-scaled: a per-substep fraction here would launch a stationary kart.
      const rel = a.speed - b.speed;
      const exchange = Math.min(0.5, dt * 1.4);
      a.speed -= rel * exchange * aShare * 1.3;
      b.speed += rel * exchange * (1 - aShare) * 1.3;
      touches.push([a, b]);
    }
  }
  return touches;
}
