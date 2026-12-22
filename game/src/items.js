// The 6 festival items: definitions, position-weighted rolls and icons.
// Effect application lives in main.js (it owns race state); this module is
// the catalogue the HUD, boxes and results all read from.

export const ITEMS = {
  boost:   { id: 'boost',   name: 'Turbo Boost',  icon: '🚀', color: '#ff9e2c', blurb: 'Rocket ahead' },
  shield:  { id: 'shield',  name: 'Bubble Shield',icon: '🫧', color: '#4cc9f0', blurb: 'Blocks one hit' },
  banana:  { id: 'banana',  name: 'Banana Peel',  icon: '🍌', color: '#ffd60a', blurb: 'Drop a slippery peel' },
  seeker:  { id: 'seeker',  name: 'Seeker Shell', icon: '🐚', color: '#ff5d47', blurb: 'Homes on the kart ahead' },
  star:    { id: 'star',    name: 'Star Power',   icon: '⭐', color: '#ffc53d', blurb: 'Fast + untouchable' },
  thunder: { id: 'thunder', name: 'Thunder Zap',  icon: '⚡', color: '#b388ff', blurb: 'Shrinks every rival' },
};

export const ITEM_IDS = Object.keys(ITEMS);

// Kart-racer staple: leaders get defence, tail-enders get the big toys.
export function rollItem(position, totalKarts, rnd = Math.random) {
  const back = totalKarts <= 1 ? 0 : (position - 1) / (totalKarts - 1); // 0 = 1st, 1 = last
  const table = [
    ['banana', 26 - back * 14],
    ['shield', 22 - back * 8],
    ['boost', 20 + back * 10],
    ['seeker', 12 + back * 16],
    ['star', 4 + back * 14],
    ['thunder', back > 0.45 ? 2 + back * 10 : 0],
  ];
  let sum = 0;
  for (const [, w] of table) sum += Math.max(0, w);
  let roll = rnd() * sum;
  for (const [id, w] of table) {
    roll -= Math.max(0, w);
    if (roll <= 0) return id;
  }
  return 'boost';
}

// Draw an item glyph centred at (0,0) inside a slot of radius r.
export function drawItemIcon(ctx, id, r) {
  const item = ITEMS[id];
  if (!item) return;
  ctx.save();
  ctx.font = `${Math.round(r * 1.25)}px "Segoe UI Emoji", "Apple Color Emoji", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(item.icon, 0, r * 0.06);
  ctx.restore();
}
