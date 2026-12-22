// Race HUD drawn on canvas: lap counter, live position, timer, speed,
// held-item slot, minimap with all 8 karts, and centre banners.

import { ITEMS, drawItemIcon } from './items.js';

export function fmtTime(sec) {
  if (!isFinite(sec) || sec < 0) sec = 0;
  const m = Math.floor(sec / 60);
  const s = sec - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}

export function ordinal(n) {
  return ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'][n - 1] || `${n}th`;
}

function pill(ctx, x, y, w, h, fill = 'rgba(8,63,74,0.88)') {
  ctx.save();
  ctx.fillStyle = fill;
  ctx.strokeStyle = 'rgba(255,247,230,0.9)';
  ctx.lineWidth = 2.5;
  roundRect(ctx, x, y, w, h, h / 2);
  ctx.fill(); ctx.stroke();
  ctx.restore();
}

export function drawHUD(ctx, state, view) {
  const { w, h } = view;
  const player = state.player;
  const small = w < 620;
  ctx.save();
  ctx.textBaseline = 'middle';

  // --- lap + timer, top centre ---
  const lapText = `LAP ${Math.min(player.lap, state.totalLaps)}/${state.totalLaps}`;
  const timeText = fmtTime(state.raceTime);
  ctx.font = `900 ${small ? 17 : 21}px "Trebuchet MS", sans-serif`;
  const lapW = ctx.measureText(lapText).width;
  const timeW = ctx.measureText(timeText).width;
  const pillW = lapW + timeW + 58;
  const pillX = small ? w - pillW - 12 : (w - pillW) / 2;
  // On narrow phones the lap pill stacks below chrome/minimap instead of
  // sliding underneath them.
  const pillY = small ? 118 : 10;
  pill(ctx, pillX, pillY, pillW, small ? 38 : 44);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffc53d';
  ctx.fillText(lapText, pillX + 18, pillY + (small ? 20 : 23));
  ctx.fillStyle = '#fff7e6';
  ctx.fillText(timeText, pillX + 34 + lapW, pillY + (small ? 20 : 23));

  // --- position, under the chrome buttons at top-left ---
  const posY = 66;
  pill(ctx, 10, posY, small ? 104 : 126, small ? 46 : 56, 'rgba(255,93,71,0.94)');
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff';
  ctx.font = `900 ${small ? 26 : 32}px "Trebuchet MS", sans-serif`;
  ctx.fillText(ordinal(player.position), 10 + (small ? 52 : 63), posY + (small ? 24 : 29));
  ctx.font = `800 ${small ? 10 : 11}px "Trebuchet MS", sans-serif`;
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  // (position caption sits inside the pill bottom edge on tall screens)
  if (!small) ctx.fillText('OF 8 KARTS', 73, posY + 47);

  // --- speed, bottom centre-left (clear of touch clusters) ---
  const kmh = Math.round(Math.abs(player.speed) * 0.42);
  // Touch mode: speed sits under the position pill, clear of the thumb buttons.
  const speedY = state.touchMode ? posY + (small ? 54 : 64) : h - 58;
  pill(ctx, 12, speedY, small ? 108 : 128, 42);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff7e6';
  ctx.font = `900 ${small ? 19 : 22}px "Trebuchet MS", sans-serif`;
  ctx.fillText(`${kmh} km/h`, 12 + (small ? 54 : 64), speedY + 22);

  // --- held item slot, bottom right above touch buttons ---
  const slot = small ? 62 : 76;
  const slotX = w - slot - 12;
  const slotY = h - slot - (state.touchMode ? 104 : 14);
  ctx.save();
  ctx.fillStyle = player.item ? 'rgba(255,251,240,0.96)' : 'rgba(8,63,74,0.55)';
  ctx.strokeStyle = player.item ? ITEMS[player.item].color : 'rgba(255,247,230,0.6)';
  ctx.lineWidth = 4;
  roundRect(ctx, slotX, slotY, slot, slot, 16);
  ctx.fill(); ctx.stroke();
  ctx.translate(slotX + slot / 2, slotY + slot / 2 - 9);
  if (player.item) drawItemIcon(ctx, player.item, slot * 0.34);
  else {
    ctx.fillStyle = 'rgba(255,247,230,0.75)';
    ctx.font = `900 ${slot * 0.42}px "Trebuchet MS", sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText('?', 0, 2);
  }
  ctx.restore();
  ctx.textAlign = 'center';
  ctx.font = '900 10px "Trebuchet MS", sans-serif';
  const itemLabel = player.item ? ITEMS[player.item].name.toUpperCase() : 'ITEM';
  const labelW = Math.min(slot + 26, ctx.measureText(itemLabel).width + 16);
  pill(ctx, slotX + slot / 2 - labelW / 2, slotY + slot - 11, labelW, 20,
    player.item ? 'rgba(8,63,74,0.94)' : 'rgba(8,63,74,0.65)');
  ctx.fillStyle = '#fff7e6';
  ctx.fillText(itemLabel, slotX + slot / 2, slotY + slot - 0.5);

  drawMinimap(ctx, state, view);
  drawBanner(ctx, state, view);
  ctx.restore();
}

function drawMinimap(ctx, state, view) {
  const { w } = view;
  const track = state.track;
  const b = track.bounds;
  const mw = w < 620 ? 118 : 168;
  const mh = mw * 0.78;
  const x0 = w - mw - 12, y0 = 10;
  ctx.save();
  ctx.fillStyle = 'rgba(8,63,74,0.82)';
  ctx.strokeStyle = 'rgba(255,247,230,0.9)';
  ctx.lineWidth = 2.5;
  roundRect(ctx, x0, y0, mw, mh, 14);
  ctx.fill(); ctx.stroke();
  const pad = 14;
  const sx = (mw - pad * 2) / (b.maxX - b.minX);
  const sy = (mh - pad * 2) / (b.maxY - b.minY);
  const scale = Math.min(sx, sy);
  const ox = x0 + (mw - (b.maxX - b.minX) * scale) / 2;
  const oy = y0 + (mh - (b.maxY - b.minY) * scale) / 2;
  const px = (x) => ox + (x - b.minX) * scale;
  const py = (y) => oy + (y - b.minY) * scale;
  // road ribbon
  ctx.beginPath();
  const sm = track.samples;
  for (let i = 0; i < sm.length; i += 3) {
    if (i === 0) ctx.moveTo(px(sm[i].x), py(sm[i].y));
    else ctx.lineTo(px(sm[i].x), py(sm[i].y));
  }
  ctx.closePath();
  ctx.strokeStyle = '#fff7e6'; ctx.lineWidth = 7; ctx.lineJoin = 'round'; ctx.stroke();
  ctx.strokeStyle = track.def.edgeA; ctx.lineWidth = 3.4; ctx.stroke();
  // start tick
  ctx.fillStyle = '#ffc53d';
  ctx.beginPath(); ctx.arc(px(sm[0].x), py(sm[0].y), 4, 0, Math.PI * 2); ctx.fill();
  // karts (player last, ringed)
  const ordered = [...state.karts].sort((a, b2) => (a.isPlayer ? 1 : 0) - (b2.isPlayer ? 1 : 0));
  for (const kart of ordered) {
    ctx.beginPath();
    ctx.arc(px(kart.x), py(kart.y), kart.isPlayer ? 6 : 4.6, 0, Math.PI * 2);
    ctx.fillStyle = kart.def.body; ctx.fill();
    ctx.lineWidth = kart.isPlayer ? 2.6 : 1.6;
    ctx.strokeStyle = kart.isPlayer ? '#fff' : 'rgba(8,63,74,0.8)';
    ctx.stroke();
  }
  ctx.restore();
}

function drawBanner(ctx, state, view) {
  const { w, h } = view;
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (state.phase === 'countdown') {
    const n = Math.ceil(state.countdown);
    const label = state.countdown > 0.35 ? String(Math.min(3, Math.max(1, n))) : 'GO!';
    const frac = 1 - (state.countdown % 1);
    const size = (w < 620 ? 92 : 132) * (0.8 + frac * 0.25);
    ctx.font = `900 ${size}px "Trebuchet MS", sans-serif`;
    ctx.lineWidth = 14; ctx.strokeStyle = '#083f4a';
    ctx.strokeText(label, w / 2, h * 0.38);
    ctx.fillStyle = label === 'GO!' ? '#2ec4a6' : '#ffc53d';
    ctx.fillText(label, w / 2, h * 0.38);
    ctx.font = `900 ${w < 620 ? 17 : 21}px "Trebuchet MS", sans-serif`;
    ctx.lineWidth = 6;
    const sub = `${state.track.def.name} · ${state.totalLaps} lap${state.totalLaps > 1 ? 's' : ''} · ${state.difficulty}`;
    ctx.strokeText(sub, w / 2, h * 0.38 + size * 0.62);
    ctx.fillStyle = '#fff7e6';
    ctx.fillText(sub, w / 2, h * 0.38 + size * 0.62);
  } else if (state.banner && state.bannerTimer > 0) {
    const alpha = Math.min(1, state.bannerTimer / 0.4);
    ctx.globalAlpha = alpha;
    ctx.font = `900 ${w < 620 ? 40 : 58}px "Trebuchet MS", sans-serif`;
    ctx.lineWidth = 11; ctx.strokeStyle = '#083f4a';
    ctx.strokeText(state.banner, w / 2, h * 0.3);
    ctx.fillStyle = state.bannerColor || '#ffc53d';
    ctx.fillText(state.banner, w / 2, h * 0.3);
    ctx.globalAlpha = 1;
  }
  if (state.toast && state.toastTimer > 0 && state.phase === 'race') {
    ctx.globalAlpha = Math.min(1, state.toastTimer / 0.3);
    ctx.font = `900 ${w < 620 ? 16 : 19}px "Trebuchet MS", sans-serif`;
    const tw = Math.min(w - 24, ctx.measureText(state.toast).width + 36);
    // Toast rides under the lap pill so it never covers the player's kart.
    const toastY = w < 620 ? 164 : 66;
    pill(ctx, (w - tw) / 2, toastY, tw, 36, 'rgba(255,251,240,0.95)');
    ctx.fillStyle = '#083f4a';
    ctx.fillText(state.toast, w / 2, toastY + 19);
    ctx.globalAlpha = 1;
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
