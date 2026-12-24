// Shop: rods, lines, reels, hooks, bait and tools. Each grid shows what is in use and the next steps up.
// One number says what gear is for: chain power (how well the line holds as the chain grows).
import { h, ico, fmt, money, artImg } from '../dom.js';
import { artPath } from '../../economy/data.js';
import { deriveGear, slotInfo } from '../../economy/rules.js';
import { Tile, TileGrid, Plate, StatRow } from '../kit.js';
import { sfx } from '../sfx.js';
import { formatMult } from '../../economy/format.js';
import { fishPose } from '../../economy/data.js';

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
    const gain = slot === 'rod' ? formatMult(item.stats?.worth ?? 1) : slot === 'hook' ? formatMult(item.stats?.luck ?? 1) : ['line', 'reel'].includes(slot) && !used ? `+${powerWith(state, slot, id) - now}` : slot === 'tool' ? `+${Math.round((item.stats?.haulBonus ?? 0) * 100)}%` : null;
    const t = Tile({
      art: artPath(state, `gear.${slot}.${id}`), icon: ICON[slot], name: item.name,
      value: used ? h('span.tile__state', slot === 'tool' ? 'Yours' : 'In use') : owned ? h('span.tile__state', 'Yours') : money(item.cost),
      state: used ? 'equipped' : null,
      badge: gain,
      label: `${item.name}, ${used ? 'in use' : owned ? 'owned' : `${fmt(item.cost)} coins`}`,
      onTap: () => setDrawer(() => drawer.open(...gearDrawer(ctx, slot, id, item, drawer))),
    });
    if (!used && !owned && item.cost > p.coins) t.classList.add('is-dear');
    if (hint?.slot === slot && hint.id === id) t.dataset.hint = '';
    return t;
  });
  if (slot === 'tool') tiles.unshift(luckTile(ctx, drawer, setDrawer));
  return TileGrid(tiles, { label: slotInfo(slot).label });
}

/** The lucky shell: a ladder that makes everything rare a little less rare. */
function luckTile(ctx, drawer, setDrawer) {
  const { state, economy } = ctx;
  const l = economy.luckLadder();
  const pic = () => h('img.drawer__pic', { src: 'art/ui/slot_charm.webp', alt: '' });
  const t = Tile({
    art: 'art/ui/slot_charm.webp', icon: 'clover', name: 'Lucky charm', badge: formatMult(l.now), state: l.max ? 'owned' : null, value: l.max ? h('span.tile__state', 'Finished') : money(l.cost),
    onTap: () => setDrawer(() => {
      const n = economy.luckLadder();
      drawer.open(h('div.drawer__head', pic(), h('div', h('h3.drawer__title', 'Lucky charm'), h('div.drawer__stats', StatRow('Luck', formatMult(n.now), n.max ? null : formatMult(n.next), true)))),
        h('div.drawer__actions', n.max ? h('p.drawer__done', ico('check'), 'Finished') : Plate([h('span', 'Buy'), money(n.cost)], () => { if (economy.buyLuck().ok) sfx.buy(); }, { disabled: n.cost > state.profile.coins })));
    }),
  });
  if (l.cost > state.profile.coins) t.classList.add('is-dear');
  return t;
}

/** The fish a bait calls, as little pictures (shadows until caught). */
const baitFish = (state, id) => h('div.baitfish', Object.entries(state.data.fish ?? {}).filter(([, f]) => f.bait?.includes(id)).slice(-6).map(([fid]) => h(`img${state.profile.fishdex[fid] ? '' : '.is-unknown'}`, { src: fishPose(state, fid, 'rest'), alt: '' })));

function gearDrawer(ctx, slot, id, item, drawer) {
  const { state, economy, ui } = ctx;
  const p = state.profile;
  const usedId = p.gear[slot];
  const used = slot !== 'tool' && id === usedId;
  const owned = economy.owns(slot, id);
  const cur = used || !usedId ? null : economy.item(slot, usedId);
  const rows = [];
  if (slot === 'rod') rows.push(cur ? StatRow('Fish worth', formatMult(cur.stats.worth ?? 1), formatMult(item.stats.worth ?? 1), true) : StatRow('Fish worth', formatMult(item.stats.worth ?? 1), null));
  if (slot === 'hook') rows.push(cur ? StatRow('Luck', formatMult(cur.stats.luck ?? 1), formatMult(item.stats.luck ?? 1), true) : StatRow('Luck', formatMult(item.stats.luck ?? 1), null));
  if (['rod', 'line', 'reel'].includes(slot)) rows.push(StatRow('Chain power', chainPower(state), used ? null : powerWith(state, slot, id), true));
  const stat = (label, key, f) => { const b = item.stats?.[key], a = cur?.stats?.[key]; if (b != null) rows.push(a == null ? StatRow(label, f(b), null) : StatRow(label, f(a), f(b), b > a ? true : b < a ? false : null)); };
  if (slot === 'rod') { stat('Cast', 'castDistance', (v) => `${v} m`); stat('Lands up to', 'rating', (v) => `${v} kg`); }
  if (slot === 'reel') stat('Reeling', 'reelSpeed', (v) => `${Math.round(v * 100)}%`);
  if (slot === 'tool') rows.push(StatRow('Every haul', `+${Math.round((item.stats?.haulBonus ?? 0) * 100)}%`, null));

  const buy = () => {
    const r = economy.buyItem(slot, id);
    if (!r.ok) return;
    sfx.buy();
    ui.stamp?.('Yours!');
    setTimeout(() => drawer.close(), 900);   // bought: back to the shelf by itself
    ctx.portal?.track('upgrade', { slot, id });
  };
  const actions = [];
  if (used || (slot === 'tool' && owned)) actions.push(h('p.drawer__done', ico('check'), slot === 'tool' ? 'Always with you' : 'In use'));
  else if (owned || item.unlimited) actions.push(Plate('Use this', () => economy.equipItem(slot, id)));
  else {
    const plate = Plate([h('span', 'Buy'), money(item.cost)], buy, { disabled: item.cost > p.coins });
    plate.dataset.hint = '';
    actions.push(plate);
  }
  const img = artImg(artPath(state, `gear.${slot}.${id}`), 'drawer__pic', { alt: '' });
  return [
    h('div.drawer__head', img, h('div', h('h3.drawer__title', item.name), h('p.drawer__line', item.flavour))),
    rows.length ? h('div.drawer__stats', rows) : null,
    slot === 'bait' ? baitFish(state, id) : null,
    h('div.drawer__actions', actions),
  ];
}
