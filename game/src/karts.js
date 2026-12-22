// The 8-kart grid: names, liveries and the chunky top-down kart drawing.

export const KART_DEFS = [
  { name: 'YOU',   body: '#ff5d47', trim: '#ffc53d', helmet: '#fff7e6' },
  { name: 'MANGO', body: '#ffc53d', trim: '#e4572e', helmet: '#083f4a' },
  { name: 'REEF',  body: '#0e9aa7', trim: '#b8f1e8', helmet: '#ff5d47' },
  { name: 'PLUM',  body: '#7b5ea7', trim: '#ffc53d', helmet: '#fff7e6' },
  { name: 'KIWI',  body: '#7fb069', trim: '#fff7e6', helmet: '#e4572e' },
  { name: 'BUBBLE',body: '#ff8fab', trim: '#0e9aa7', helmet: '#fff7e6' },
  { name: 'COCO',  body: '#9c6644', trim: '#ffc53d', helmet: '#2ec4a6' },
  { name: 'BOLT',  body: '#4361ee', trim: '#ffc53d', helmet: '#ff5d47' },
];

export function createKart(def, index, isPlayer) {
  return {
    def, index, isPlayer,
    name: def.name,
    x: 0, y: 0, ang: 0, speed: 0,
    steerVis: 0,
    sampleIndex: 0, s: 0, progress: 0, lap: 1,
    position: index + 1,
    item: null, itemTimer: 0,
    boost: 0, shield: 0, star: 0, shrink: 0, spin: 0,
    finished: false, finishTime: 0,
    lapStart: 0, bestLap: 0, lastLap: 0,
    aiOffset: 0, aiSkill: 1, aiItemAt: 0,
    offTrack: false, drift: 0,
  };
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

// Draw one kart facing +x in local space, centred on (0,0). Caller translates/rotates.
export function drawKart(ctx, kart, time) {
  const d = kart.def;
  const shrinkScale = kart.shrink > 0 ? 0.62 : 1;
  ctx.save();
  ctx.scale(shrinkScale, shrinkScale);
  // soft shadow
  ctx.fillStyle = 'rgba(8,40,50,0.30)';
  ctx.beginPath(); ctx.ellipse(3, 6, 24, 15, 0, 0, Math.PI * 2); ctx.fill();
  // wheels
  ctx.fillStyle = '#22242e';
  for (const [wx, wy] of [[13, -15], [13, 15], [-14, -16], [-14, 16]]) {
    roundRect(ctx, wx - 7, wy - 5, 14, 10, 4); ctx.fill();
  }
  ctx.fillStyle = '#e8e8f0';
  for (const [wx, wy] of [[13, -15], [13, 15], [-14, -16], [-14, 16]]) {
    ctx.beginPath(); ctx.arc(wx, wy, 3, 0, Math.PI * 2); ctx.fill();
  }
  // body
  const grad = ctx.createLinearGradient(-20, 0, 22, 0);
  grad.addColorStop(0, d.body); grad.addColorStop(1, shade(d.body, 28));
  ctx.fillStyle = grad;
  roundRect(ctx, -21, -14, 44, 28, 11); ctx.fill();
  ctx.lineWidth = 2.5; ctx.strokeStyle = 'rgba(8,63,74,0.65)'; ctx.stroke();
  // nose stripe + spoiler
  ctx.fillStyle = d.trim;
  roundRect(ctx, 8, -5, 15, 10, 5); ctx.fill();
  roundRect(ctx, -24, -17, 7, 34, 3); ctx.fill();
  ctx.strokeStyle = 'rgba(8,63,74,0.5)'; ctx.lineWidth = 1.6;
  roundRect(ctx, -24, -17, 7, 34, 3); ctx.stroke();
  // seat + driver
  ctx.fillStyle = '#2b2d42';
  roundRect(ctx, -12, -10, 17, 20, 7); ctx.fill();
  ctx.fillStyle = d.trim; // suit shoulders
  ctx.beginPath(); ctx.arc(-4, 0, 8.5, 0, Math.PI * 2); ctx.fill();
  // helmet
  ctx.fillStyle = d.helmet;
  ctx.beginPath(); ctx.arc(-3, 0, 7.2, 0, Math.PI * 2); ctx.fill();
  ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(8,63,74,0.55)'; ctx.stroke();
  ctx.fillStyle = d.body; // helmet stripe
  ctx.beginPath(); ctx.ellipse(-3, 0, 7.2, 2.6, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#173a45'; // visor
  ctx.beginPath(); ctx.ellipse(1.5, 0, 3.4, 4.6, 0, -Math.PI / 2, Math.PI / 2); ctx.fill();
  // exhaust flames while boosting
  if (kart.boost > 0 || kart.star > 0) {
    const flick = 10 + Math.sin(time * 40 + kart.index) * 5;
    for (const ey of [-7, 7]) {
      const fg = ctx.createLinearGradient(-24, ey, -24 - flick - 16, ey);
      fg.addColorStop(0, '#fff3b0'); fg.addColorStop(0.5, '#ff9e2c'); fg.addColorStop(1, 'rgba(255,93,71,0)');
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.moveTo(-23, ey - 4); ctx.lineTo(-24 - flick - 18, ey); ctx.lineTo(-23, ey + 4);
      ctx.closePath(); ctx.fill();
    }
  }
  ctx.restore();
  // shield bubble / star sparkle ring (unshrunk)
  if (kart.shield > 0) {
    ctx.save();
    ctx.strokeStyle = 'rgba(120,230,255,0.9)'; ctx.lineWidth = 3;
    ctx.fillStyle = 'rgba(120,230,255,0.18)';
    ctx.beginPath(); ctx.arc(0, 0, 30 + Math.sin(time * 6) * 2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.restore();
  }
  if (kart.star > 0) {
    ctx.save();
    ctx.fillStyle = '#ffc53d';
    for (let i = 0; i < 6; i++) {
      const a = time * 5 + (i * Math.PI) / 3;
      star(ctx, Math.cos(a) * 30, Math.sin(a) * 30, 6);
    }
    ctx.restore();
  }
}

export function star(ctx, x, y, r) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5 - Math.PI / 2;
    const rad = i % 2 === 0 ? r : r * 0.45;
    const px = x + Math.cos(a) * rad, py = y + Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath(); ctx.fill();
}

export function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.max(0, Math.min(255, (n >> 16) + amt));
  const g = Math.max(0, Math.min(255, ((n >> 8) & 0xff) + amt));
  const b = Math.max(0, Math.min(255, (n & 0xff) + amt));
  return `rgb(${r},${g},${b})`;
}
