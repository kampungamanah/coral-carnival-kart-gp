// World rendering: sunny festival tracks, scenery, item boxes, boost pads,
// dropped peels, seeker shells, particles and the 8 karts.

import { drawKart } from './karts.js';
import { offsetPoint } from './tracks.js';

const FLAG_COLORS = ['#ff5d47', '#ffc53d', '#0e9aa7', '#ff8fab'];

export function drawWorld(ctx, state, view) {
  const { track } = state;
  const def = track.def;
  ctx.save();
  ctx.translate(view.w / 2, view.h / 2);
  ctx.scale(view.zoom, view.zoom);
  ctx.translate(-view.camX, -view.camY);

  drawGround(ctx, state, view);
  drawRoad(ctx, track);
  drawStartLine(ctx, track);
  for (const pad of track.pads) drawBoostPad(ctx, pad, state.time);
  drawFlags(ctx, track);
  for (const item of track.scenery.items) drawScenery(ctx, item, def);
  for (const box of track.boxes) if (box.active) drawItemBox(ctx, box, state.time);
  for (const b of state.bananas) drawBanana(ctx, b);
  for (const p of state.particles) drawParticle(ctx, p);
  for (const shell of state.shells) drawShell(ctx, shell, state.time);

  const sorted = [...state.karts].sort((a, b) => a.y - b.y);
  for (const kart of sorted) {
    ctx.save();
    ctx.translate(kart.x, kart.y);
    ctx.rotate(kart.ang);
    drawKart(ctx, kart, state.time);
    ctx.restore();
    if (kart.isPlayer && state.phase !== 'title') drawPlayerMarker(ctx, kart, state.time);
    if (kart.item && !kart.isPlayer) drawHeldItem(ctx, kart);
  }
  ctx.restore();
}

function visibleRect(view) {
  const hw = view.w / 2 / view.zoom + 120;
  const hh = view.h / 2 / view.zoom + 120;
  return { x0: view.camX - hw, y0: view.camY - hh, x1: view.camX + hw, y1: view.camY + hh };
}

function drawGround(ctx, state, view) {
  const def = state.track.def;
  const r = visibleRect(view);
  ctx.fillStyle = def.ground;
  ctx.fillRect(r.x0, r.y0, r.x1 - r.x0, r.y1 - r.y0);
  // mow stripes
  ctx.fillStyle = def.groundAlt;
  const stripe = 180;
  const start = Math.floor(r.x0 / stripe) * stripe;
  for (let x = start; x < r.x1; x += stripe * 2) ctx.fillRect(x, r.y0, stripe, r.y1 - r.y0);
  // soft decorative pools / dunes away from the road
  ctx.fillStyle = def.water;
  ctx.globalAlpha = 0.55;
  const b = state.track.bounds;
  const blobs = [
    [b.minX - 330, b.minY - 200, 300, 170], [b.maxX + 320, b.maxY + 180, 340, 190],
    [b.maxX + 360, b.minY - 160, 260, 150], [b.minX - 300, b.maxY + 240, 280, 160],
    [(b.minX + b.maxX) / 2, (b.minY + b.maxY) / 2, 190, 130],
  ];
  for (const [x, y, rx, ry] of blobs) {
    ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0.4, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function roadPath(ctx, track, lateral = 0) {
  const sm = track.samples;
  ctx.beginPath();
  for (let i = 0; i < sm.length; i += 2) {
    const p = sm[i];
    const x = p.x + Math.cos(p.ang + Math.PI / 2) * lateral;
    const y = p.y + Math.sin(p.ang + Math.PI / 2) * lateral;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function drawRoad(ctx, track) {
  const def = track.def;
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  // kerbs: white base, then alternating colour blocks down BOTH edges
  roadPath(ctx, track);
  ctx.strokeStyle = def.edgeB; ctx.lineWidth = track.width + 30; ctx.stroke();
  ctx.setLineDash([46, 46]);
  for (const lat of [-(track.width / 2 + 7), track.width / 2 + 7]) {
    roadPath(ctx, track, lat);
    ctx.strokeStyle = def.edgeA; ctx.lineWidth = 15; ctx.stroke();
  }
  ctx.setLineDash([]);
  // asphalt
  roadPath(ctx, track);
  ctx.strokeStyle = def.road; ctx.lineWidth = track.width; ctx.stroke();
  roadPath(ctx, track);
  ctx.strokeStyle = def.roadAlt; ctx.lineWidth = track.width - 34;
  ctx.globalAlpha = 0.55; ctx.stroke(); ctx.globalAlpha = 1;
  // lane dashes
  for (const lat of [-track.width / 4, track.width / 4]) {
    ctx.setLineDash([30, 38]);
    roadPath(ctx, track, lat);
    ctx.strokeStyle = 'rgba(255,247,230,0.5)'; ctx.lineWidth = 5; ctx.stroke();
  }
  ctx.setLineDash([16, 26]);
  roadPath(ctx, track, 0);
  ctx.strokeStyle = 'rgba(255,197,61,0.75)'; ctx.lineWidth = 6; ctx.stroke();
  ctx.setLineDash([]);
}

function drawStartLine(ctx, track) {
  const cols = 8, rows = 2, cell = track.width / cols;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const p = offsetPoint(track, r * cell - cell / 2, -track.width / 2 + cell * (c + 0.5));
      ctx.save();
      ctx.translate(p.x, p.y); ctx.rotate(p.ang);
      ctx.fillStyle = (r + c) % 2 === 0 ? '#fff7e6' : '#22242e';
      ctx.fillRect(-cell / 2, -cell / 2, cell, cell);
      ctx.restore();
    }
  }
  // gantry banner poles
  for (const side of [-1, 1]) {
    const p = offsetPoint(track, 0, side * (track.width / 2 + 22));
    ctx.fillStyle = '#083f4a';
    ctx.beginPath(); ctx.arc(p.x, p.y, 9, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = side < 0 ? '#ff5d47' : '#0e9aa7';
    ctx.beginPath(); ctx.arc(p.x, p.y, 5.5, 0, Math.PI * 2); ctx.fill();
  }
}

function drawBoostPad(ctx, pad, time) {
  ctx.save();
  ctx.translate(pad.x, pad.y); ctx.rotate(pad.ang);
  const pulse = 0.75 + Math.sin(time * 6) * 0.25;
  ctx.fillStyle = `rgba(46,196,166,${0.35 * pulse})`;
  roundRect(ctx, -34, -30, 68, 60, 12); ctx.fill();
  ctx.fillStyle = `rgba(140,255,230,${0.95 * pulse})`;
  for (let i = 0; i < 3; i++) {
    const x = -22 + i * 20;
    ctx.beginPath();
    ctx.moveTo(x, -18); ctx.lineTo(x + 14, 0); ctx.lineTo(x, 18); ctx.lineTo(x + 6, 0);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}

function drawItemBox(ctx, box, time) {
  const bob = Math.sin(time * 3.4 + box.spin) * 4;
  ctx.save();
  ctx.translate(box.x, box.y);
  ctx.fillStyle = 'rgba(8,40,50,0.25)';
  ctx.beginPath(); ctx.ellipse(0, 16, 17, 7, 0, 0, Math.PI * 2); ctx.fill();
  ctx.translate(0, bob);
  ctx.rotate(Math.sin(time * 2.2 + box.spin) * 0.22);
  const g = ctx.createLinearGradient(-16, -16, 16, 16);
  g.addColorStop(0, '#ff8fab'); g.addColorStop(0.45, '#ffc53d'); g.addColorStop(1, '#0e9aa7');
  ctx.shadowColor = 'rgba(255,197,61,0.9)'; ctx.shadowBlur = 16;
  ctx.fillStyle = g;
  roundRect(ctx, -16, -16, 32, 32, 9); ctx.fill();
  ctx.shadowBlur = 0;
  ctx.lineWidth = 3; ctx.strokeStyle = '#fff7e6';
  roundRect(ctx, -16, -16, 32, 32, 9); ctx.stroke();
  ctx.fillStyle = '#083f4a';
  ctx.font = '900 22px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('?', 0, 1);
  ctx.restore();
}

function drawBanana(ctx, b) {
  ctx.save();
  ctx.translate(b.x, b.y); ctx.rotate(b.rot);
  ctx.font = '26px "Segoe UI Emoji", "Apple Color Emoji", sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('🍌', 0, 0);
  ctx.restore();
}

function drawShell(ctx, shell, time) {
  ctx.save();
  ctx.translate(shell.x, shell.y);
  ctx.rotate(time * 14);
  ctx.shadowColor = 'rgba(255,93,71,0.9)'; ctx.shadowBlur = 14;
  ctx.fillStyle = '#ff5d47';
  ctx.beginPath(); ctx.arc(0, 0, 13, 0, Math.PI * 2); ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#fff7e6';
  ctx.beginPath(); ctx.arc(0, 0, 8, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ff5d47';
  ctx.beginPath(); ctx.arc(3, 0, 4, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function drawParticle(ctx, p) {
  ctx.save();
  ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
  ctx.fillStyle = p.color;
  ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function drawPlayerMarker(ctx, kart, time) {
  const bounce = Math.sin(time * 6) * 4;
  ctx.save();
  // Sit behind the kart relative to its heading, so the marker never points
  // at a rival who happens to be screen-above the player.
  ctx.translate(
    kart.x - Math.cos(kart.ang) * 52,
    kart.y - Math.sin(kart.ang) * 52 - 6 + bounce,
  );
  ctx.fillStyle = '#ff5d47';
  ctx.strokeStyle = '#fff7e6'; ctx.lineWidth = 2.5;
  ctx.save();
  ctx.rotate(kart.ang - Math.PI / 2); // apex points at the kart
  ctx.beginPath();
  ctx.moveTo(0, 13); ctx.lineTo(-11, -7); ctx.lineTo(11, -7);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.restore();
  ctx.font = '900 13px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'center';
  ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(8,63,74,0.85)';
  ctx.strokeText('YOU', 0, -14);
  ctx.fillStyle = '#fff7e6';
  ctx.fillText('YOU', 0, -14);
  ctx.restore();
}

function drawHeldItem(ctx, kart) {
  ctx.save();
  ctx.translate(kart.x + 20, kart.y - 26);
  ctx.fillStyle = 'rgba(255,251,240,0.92)';
  ctx.beginPath(); ctx.arc(0, 0, 11, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#083f4a'; ctx.lineWidth = 2; ctx.stroke();
  ctx.font = '13px "Segoe UI Emoji", "Apple Color Emoji", sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const icons = { boost: '🚀', shield: '🫧', banana: '🍌', seeker: '🐚', star: '⭐', thunder: '⚡' };
  ctx.fillText(icons[kart.item] || '?', 0, 1);
  ctx.restore();
}

function drawFlags(ctx, track) {
  for (const f of track.scenery.flags) {
    ctx.save();
    ctx.translate(f.x, f.y);
    ctx.fillStyle = 'rgba(8,40,50,0.22)';
    ctx.beginPath(); ctx.ellipse(2, 4, 8, 4, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#083f4a'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(0, 6); ctx.lineTo(0, -26); ctx.stroke();
    ctx.fillStyle = FLAG_COLORS[f.hue];
    ctx.beginPath();
    ctx.moveTo(0, -26); ctx.lineTo(20 * f.side, -19); ctx.lineTo(0, -12);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }
}

function drawScenery(ctx, item, def) {
  ctx.save();
  ctx.translate(item.x, item.y);
  ctx.scale(item.scale, item.scale);
  ctx.fillStyle = 'rgba(8,40,50,0.20)';
  ctx.beginPath(); ctx.ellipse(4, 8, 22, 10, 0, 0, Math.PI * 2); ctx.fill();
  if (item.kind === 'palm') {
    ctx.strokeStyle = '#9c6644'; ctx.lineWidth = 6; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(0, 8); ctx.quadraticCurveTo(6, -8, 12, -18); ctx.stroke();
    ctx.strokeStyle = '#2e9e5b'; ctx.lineWidth = 5;
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + item.rot;
      ctx.beginPath();
      ctx.moveTo(12, -18);
      ctx.quadraticCurveTo(12 + Math.cos(a) * 20, -18 + Math.sin(a) * 20 - 6,
        12 + Math.cos(a) * 32, -18 + Math.sin(a) * 32 + 8);
      ctx.stroke();
    }
    ctx.fillStyle = '#7a4a21';
    ctx.beginPath(); ctx.arc(9, -14, 4, 0, Math.PI * 2); ctx.arc(15, -13, 4, 0, Math.PI * 2); ctx.fill();
  } else if (item.kind === 'cactus') {
    ctx.fillStyle = '#4c956c';
    ctx.strokeStyle = 'rgba(8,63,74,0.4)'; ctx.lineWidth = 2;
    roundRect(ctx, -7, -30, 14, 40, 7); ctx.fill(); ctx.stroke();
    roundRect(ctx, -20, -18, 9, 18, 4.5); ctx.fill();
    roundRect(ctx, 11, -24, 9, 20, 4.5); ctx.fill();
    if (item.v > 0.6) {
      ctx.fillStyle = '#ff8fab';
      ctx.beginPath(); ctx.arc(0, -32, 5, 0, Math.PI * 2); ctx.fill();
    }
    if (item.v < 0.3) { // rock buddy
      ctx.fillStyle = '#b08968';
      ctx.beginPath(); ctx.ellipse(22, 6, 13, 9, 0.3, 0, Math.PI * 2); ctx.fill();
    }
  } else { // pine
    ctx.fillStyle = '#7a4a21';
    ctx.fillRect(-3, 2, 6, 12);
    const greens = ['#2e7d4f', '#35945e', '#3fae6d'];
    for (let i = 0; i < 3; i++) {
      const w = 30 - i * 7, y = 8 - i * 15;
      ctx.fillStyle = greens[i];
      ctx.beginPath();
      ctx.moveTo(-w / 2, y); ctx.lineTo(w / 2, y); ctx.lineTo(0, y - 24);
      ctx.closePath(); ctx.fill();
    }
    if (item.v > 0.72) { // flower patch
      for (let i = 0; i < 5; i++) {
        ctx.fillStyle = FLAG_COLORS[i % 4];
        ctx.beginPath();
        ctx.arc(-24 + i * 11, 14 + (i % 2) * 7, 3.4, 0, Math.PI * 2); ctx.fill();
      }
    }
  }
  ctx.restore();
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
