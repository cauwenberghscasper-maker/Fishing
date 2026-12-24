// Shop: rods, lines, reels, hooks, bait and tools. Each grid shows what is in use and the next steps up.
// One number says what gear is for: chain power (how well the line holds as the chain grows).
import { h, ico, fmt, money, artImg } from '../dom.js';
import { artPath } from '../../economy/data.js';
import { deriveGear, slotInfo } from '../../economy/rules.js';
import { Tile, TileGrid, Plate, StatRow } from '../kit.js';
import { sfx } from '../sfx.js';

const ICON = { rod: 'rod', reel: 'reel', line: 'line', bait: 'worm', hook: 'hook', tool: 'net' };
const SHOWN = 6;

/** The same weights the fight uses (predation.json chain.gear); the starter set is 100. */
export function chainPower(state, gear = state.gear) {
  const w = state.data.predation?.chain?.gear ?? { rod: 0.45, line: 0.35, reel: 0.2 };
  return Math.round(100 * ((gear.rodPower ?? 1) * w.rod + (gear.lineStrength ?? 1) * w.line + (gear.reelSpeed ?? 1) * w.reel));
}
const powerWith = (state, slot, id) => chainPower(state, deriveGear(state.data, { ...state.profile, gear: { ...state.profile.gear, [slot]: id } }));

export function gearView(ctx, slot, drawer, setDrawer) {
  const { state, economy } = ctx;
  const p = state.profile;
  const items = Object.entries(state.data.items?.[slotInfo(slot).group] ?? {}).filter(([, i]) => !i.retired).sort((a, b) => a[1].cost - b[1].cost);
  const usedId = p.gear[slot];
  const usedCost = items.find(([id]) => id === usedId)?.[1].cost ?? 0;
  const list = slot === 'tool' || slot === 'bait' ? items : items.filter(([, i]) => i.cost >= usedCost).slice(0, SHOWN);
  const hint = economy.nextUpgrade();
  const now = chainPower(state);
  const tiles = list.map(([id, item]) => {
    const owned = economy.owns(slot, id);
    const used = slot === 'tool' ? owned : id === usedId;
    const stack = Number.isFinite(item.stack) ? economy.stackOf(id) : 0;
    const gain = ['rod', 'line', 'reel', 'hook'].includes(slot) && !used ? powerWith(state, slot, id) - now : 0;
    const t = Tile({
      art: artPath(state, `gear.${slot}.${id}`), icon: ICON[slot], name: item.name,
      value: used ? h('span.tile__state', slot === 'tool' ? 'Yours' : 'In use') : (owned && !item.stack) || item.unlimited ? h('span.tile__state', item.unlimited ? 'Free' : 'Yours') : money(item.cost),
      state: used ? 'equipped' : null,
      badge: stack ? `×${stack}` : gain > 0 ? `+${gain}` : null,
      label: `${item.name}, ${used ? 'in use' : owned ? 'owned' : `${fmt(item.cost)} coins`}`,
      onTap: () => setDrawer(() => drawer.open(...gearDrawer(ctx, slot, id, item))),
    });
    if (!used && !owned && item.cost > p.coins) t.classList.add('is-dear');
    if (hint?.slot === slot && hint.id === id) t.dataset.hint = '';
    return t;
  });
  return TileGrid(tiles, { label: slotInfo(slot).label, slots: tiles.length });
}

function gearDrawer(ctx, slot, id, item) {
  const { state, economy, ui } = ctx;
  const p = state.profile;
  const usedId = p.gear[slot];
  const used = slot !== 'tool' && id === usedId;
  const owned = economy.owns(slot, id);
  const cur = used || !usedId ? null : economy.item(slot, usedId);
  const rows = [];
  if (['rod', 'line', 'reel', 'hook'].includes(slot)) rows.push(StatRow('Chain power', chainPower(state), used ? null : powerWith(state, slot, id), true));
  const stat = (label, key, f) => { const b = item.stats?.[key], a = cur?.stats?.[key]; if (b != null) rows.push(a == null ? StatRow(label, f(b), null) : StatRow(label, f(a), f(b), b > a ? true : b < a ? false : null)); };
  if (slot === 'rod') { stat('Cast', 'castDistance', (v) => `${v} m`); stat('Lands up to', 'rating', (v) => `${v} kg`); }
  if (slot === 'reel') stat('Reeling', 'reelSpeed', (v) => `${Math.round(v * 100)}%`);
  if (slot === 'line') stat('Strength', 'lineStrength', (v) => `${Math.round(v * 100)}%`);
  if (slot === 'bait') stat('Draws fish', 'attraction', (v) => `${Math.round(v * 100)}%`);
  if (slot === 'tool') rows.push(StatRow('Every haul', `+${Math.round((item.stats?.haulBonus ?? 0) * 100)}%`, null));

  const buy = (packs) => () => {
    const r = economy.buyItem(slot, id, packs);
    if (!r.ok) return;
    sfx.fanfare(false);
    ui.stamp?.('Yours!');
    ctx.portal?.track('upgrade', { slot, id });
  };
  const dear = (n = 1) => item.cost * n > p.coins;
  const actions = [];
  if (Number.isFinite(item.stack)) {
    if (owned && !used) actions.push(Plate('Use', () => economy.equipItem(slot, id), { kind: 'wood' }));
    actions.push(Plate([h('span', `×${item.stack}`), money(item.cost)], buy(1), { disabled: dear() }));
    if (!dear(4)) actions.push(Plate([h('span', `×${item.stack * 4}`), money(item.cost * 4)], buy(4), { kind: 'wood' }));
  } else if (used || (slot === 'tool' && owned)) actions.push(h('p.drawer__done', ico('check'), slot === 'tool' ? 'Always with you' : 'In use'));
  else if (owned || item.unlimited) actions.push(Plate('Use this', () => economy.equipItem(slot, id)));
  else {
    const plate = Plate([h('span', 'Buy'), money(item.cost)], buy(1), { disabled: dear() });
    plate.dataset.hint = '';
    actions.push(plate);
  }
  const img = artImg(artPath(state, `gear.${slot}.${id}`), 'drawer__pic', { alt: '' });
  return [
    h('div.drawer__head', img, h('div', h('h3.drawer__title', item.name), h('p.drawer__line', item.flavour))),
    rows.length ? h('div.drawer__stats', rows) : null,
    h('div.drawer__actions', actions),
  ];
}
