// Shop: Build. Houses, Land (with its piers), Crew, Decor. Only what stands or can come next is on show.
import { h, ico, fmt, money } from '../dom.js';
import { artPath } from '../../economy/data.js';
import { assetEntry } from '../../core/assets.js';
import { BUILDINGS } from '../../economy/rules.js';
import { Tile, TileGrid, Plate, StatRow } from '../kit.js';
import { sfx } from '../sfx.js';
import { showcase } from './shop.js';

const pct = (v) => `+${Math.round((v ?? 0) * 100)}%`;
const perMin = (v) => `${fmt((v ?? 0) / 60)} / min`;
const preview = (model) => (model && assetEntry('world', model)?.preview) || null;

/** What a building level does, as stat rows: [label, value of a level]. */
const EFFECT = {
  shop: [['Every haul', (l) => pct(l?.sellBonus)]],
  cooler: [['Every haul', (l) => pct(l?.sellBonus)]],
  workers_hut: [['Beds', (l) => `${l?.slots ?? 0}`], ['Crew speed', (l) => pct((l?.rateMult ?? 1) - 1)]],
  smokehouse: [['Crew earns', (l) => pct(l?.crewBonus)]],
  aquarium: [['Per species', (l) => perMin(l?.coinsPerSpeciesHour)]],
  net_rig: [['Earns', (l) => perMin(l?.coinsPerHour)]],
  reel_mill: [['Earns', (l) => perMin(l?.coinsPerHour)]],
  salt_works: [['Earns', (l) => perMin(l?.coinsPerHour)]],
  cannery: [['Earns', (l) => perMin(l?.coinsPerHour)], ['Whole harbour', (l) => pct(l?.factoryBonus)]],
  fish_market: [['Every haul', (l) => pct(l?.sellBonus)], ['Earns', (l) => perMin(l?.coinsPerHour)]],
  lighthouse: [['Whole harbour', (l) => pct(l?.idleBonus)]],
  harbour_cannon: [['Guards against', () => 'raids']],
};

export function buildView(ctx, sub, drawer, setDrawer) {
  const { state } = ctx;
  const next = ctx.economy.nextBuild();
  const mark = (tile, kind, id, cost) => {
    if (next && next.kind === kind && next.id === id) tile.dataset.hint = '';
    if (cost > state.profile.coins) tile.classList.add('is-dear');
    return tile;
  };
  const view = { buildings, land, crew, decor }[sub] ?? buildings;
  return view(ctx, drawer, setDrawer, mark);
}

/** Start placing or raising something, and get the shop out of the way. */
function start(ctx, kind, id) {
  const r = ctx.economy.startBuild(kind, id);
  if (!r.ok) return;
  ctx.ui.close();
  ctx.portal?.track('build', { kind, id });
}
const buildPlate = (label, cost, coins, go, blocked = false) => { const p = Plate([h('span', label), money(cost)], go, { disabled: blocked || cost > coins }); p.dataset.hint = ''; return p; };
const need = (text) => h('p.drawer__done.is-far', ico('lock'), text);

function buildings(ctx, drawer, setDrawer, mark) {
  const { state, economy, ui } = ctx;
  const plots = state.data.economy?.plots ?? {};
  let locked = 0;
  const tiles = BUILDINGS.map((id) => {
    const b = economy.building(id);
    if (!b || b.def.hidden) return null;
    const level = b.built ? b.index : 0;
    if (!b.siteOwned && ++locked > 2) return null;   // two to look forward to, no wall of padlocks
    const shown = b.next ?? b;
    return mark(Tile({
      art: artPath(state, `building.${id}.l${Math.max(1, b.next ? level + 1 : level)}`) ?? preview(shown.model),
      icon: 'house', name: b.def.name,
      value: b.next ? money(b.next.cost) : h('span.tile__state', 'Finished'),
      state: !b.next ? 'owned' : !b.siteOwned ? 'locked' : null,
      badge: level ? `${level}` : null,
      onTap: () => setDrawer(() => {
        const bb = economy.building(id), nn = bb.next, lvl = bb.built ? bb.index : 0;
        drawer.open(
          showcase(artPath(state, `building.${id}.l${Math.max(1, nn ? lvl + 1 : lvl)}`), nn?.model ?? bb.model ?? null),
          h('h3.drawer__title', nn ? nn.name : bb.name),
          h('div.drawer__stats', (EFFECT[id] ?? []).map(([label, f]) => (nn ? StatRow(label, lvl ? f(bb) : null, f(nn), true) : StatRow(label, f(bb), null)))),
          h('div.drawer__actions',
            !nn ? h('p.drawer__done', ico('check'), 'Finished') : !bb.siteOwned ? need(`Needs ${plots[bb.def.site]?.name}`) : buildPlate(lvl ? 'Upgrade' : 'Build', nn.cost, state.profile.coins, () => start(ctx, 'building', id)),
            lvl ? Plate('Move', () => { if (economy.moveBuilding(id).ok) ui.close(); }, { kind: 'wood' }) : null));
      }),
    }), 'building', id, b.next?.cost ?? 0);
  }).filter(Boolean);
  return TileGrid(tiles, { label: 'Houses', slots: tiles.length });
}

function land(ctx, drawer, setDrawer, mark) {
  const { state, economy } = ctx;
  const p = state.profile, E = state.data.economy ?? {};
  const rows = (obj, owned) => Object.entries(obj ?? {}).filter(([k]) => !k.startsWith('_') && !owned.includes(k)).sort((a, b) => a[1].order - b[1].order);
  const plots = rows(E.plots, p.island.plots).slice(0, 3);
  const pier = economy.nextPier();
  const tiles = plots.map(([id, def], i) => mark(Tile({
    art: preview(def.model) ?? artPath(state, 'icon.tab.land'), icon: 'plot', name: def.name, value: money(def.cost), state: i ? 'locked' : null,
    onTap: () => setDrawer(() => drawer.open(
      showcase(preview(def.model) ?? artPath(state, 'icon.tab.land'), def.model),
      h('h3.drawer__title', def.name),
      h('div.drawer__stats', def.crewSpots ? StatRow('Crew places', `+${def.crewSpots}`, null) : null, def.nets ? StatRow('Nets', `+${def.nets}`, null) : null, StatRow('Room to build', 'yes', null)),
      h('div.drawer__actions', economy.nextPlot() === id ? buildPlate('Raise it', def.cost, state.profile.coins, () => start(ctx, 'plot', id)) : need(`After ${E.plots[economy.nextPlot()]?.name}`)))),
  }), 'plot', id, def.cost));
  if (pier) {
    tiles.push(mark(Tile({
      art: artPath(state, 'icon.tab.piers'), icon: 'pier', name: pier.name, value: money(pier.cost), state: pier.plotOwned ? null : 'locked',
      onTap: () => setDrawer(() => drawer.open(
        h('div.drawer__head', h('img.drawer__pic', { src: artPath(state, 'icon.tab.piers'), alt: '' }), h('div', h('h3.drawer__title', pier.name), h('p.drawer__line', pier.about))),
        h('div.drawer__stats', StatRow('Water', `${pier.depth} m deep`, null), StatRow('Crew places', '+1', null)),
        h('div.drawer__actions', pier.plotOwned ? buildPlate('Build', pier.cost, state.profile.coins, () => start(ctx, 'pier', pier.id)) : need(`Needs ${E.plots[pier.plot]?.name}`)))),
    }), 'pier', pier.id, pier.cost));
  }
  return TileGrid(tiles, { label: 'Land and piers', slots: tiles.length, empty: 'The whole cove is yours' });
}

function crew(ctx, drawer, setDrawer, mark) {
  const { state, economy } = ctx;
  const p = state.profile;
  const slots = economy.crewSlots(), room = p.workers.length < slots;
  const art = (key) => artPath(state, `icon.tab.${key}`);
  const simple = (key, title, rows, action) => setDrawer(() => drawer.open(h('div.drawer__head', h('img.drawer__pic', { src: art(key), alt: '' }), h('div', h('h3.drawer__title', title()), h('div.drawer__stats', rows()))), h('div.drawer__actions', action())));
  const ok = (r) => { if (r.ok) sfx.fanfare(false); };
  const tiles = [mark(Tile({
    art: art('crew'), icon: 'crew', name: 'Fisher', badge: `${p.workers.length}/${slots}`, state: room ? null : 'locked',
    value: room ? money(economy.hireCost()) : h('span.tile__state', 'No room'),
    onTap: () => simple('crew', () => 'Hire a fisher', () => [StatRow('Crew', p.workers.length, room ? p.workers.length + 1 : null, true), StatRow('Harbour earns', `${fmt(economy.incomePerMinute())} / min`, null)],
      () => (p.workers.length < economy.crewSlots() ? buildPlate('Hire', economy.hireCost(), p.coins, () => ok(economy.hireWorker())) : need(economy.crewBunks() <= p.workers.length ? 'Needs more beds' : 'Needs more land'))),
  }), 'crew', 'crew', room ? economy.hireCost() : 0)];
  const raids = (p.island?.plots?.length ?? 0) >= 4;
  for (const [kind, pic, label] of [['training', 'rods', 'Crew earns'], ['netting', 'tools', 'Nets earn'], ['armoury', 'hooks', 'Harpoons hit']]) {
    const l = economy.ladder(kind);
    if (!l || (kind === 'training' && !p.workers.length) || (kind === 'netting' && !(economy.incomeRates().nets > 0)) || (kind === 'armoury' && !raids)) continue;
    tiles.push(mark(Tile({
      art: art(pic), icon: 'hat', name: l.def.name, badge: l.tier ? `${l.tier}` : null, state: l.max ? 'owned' : null, value: l.max ? h('span.tile__state', 'Finished') : money(l.cost),
      onTap: () => { const now = () => economy.ladder(kind); simple(pic, () => now().nextTitle ?? now().title, () => [StatRow(label, pct(now().bonus), now().max ? null : pct(now().nextBonus), true)], () => (now().max ? h('p.drawer__done', ico('check'), 'Finished') : buildPlate('Train', now().cost, p.coins, () => ok(economy.buyLadder(kind))))); },
    }), kind, kind, l.cost ?? 0));
  }
  const watch = economy.nextWatch();
  if (p.workers.length) {
    tiles.push(mark(Tile({
      art: artPath(state, 'building.lighthouse.l1'), icon: 'hourglass', name: 'Night watch', state: watch ? null : 'owned', value: watch ? money(watch.cost) : h('span.tile__state', 'Finished'),
      onTap: () => simple('crew', () => economy.nextWatch()?.name ?? 'Night watch', () => [StatRow('Works while away', `${economy.offlineCapHours()} h`, economy.nextWatch() ? `${economy.nextWatch().hours} h` : null, true)],
        () => (economy.nextWatch() ? buildPlate('Hire', economy.nextWatch().cost, p.coins, () => ok(economy.buyWatch())) : h('p.drawer__done', ico('check'), 'Finished'))),
    }), 'watch', 'watch', watch?.cost ?? 0));
  }
  return TileGrid(tiles, { label: 'Crew', slots: tiles.length });
}

function decor(ctx, drawer, setDrawer, mark) {
  const { state, economy, ui } = ctx;
  const D = state.data.economy?.decor ?? {};
  const have = state.profile.island.decor ?? [];
  const tiles = Object.entries(D.items ?? {}).sort((a, b) => a[1].cost - b[1].cost).map(([id, def]) => mark(Tile({
    art: preview(def.model), icon: 'plot', name: def.name, value: money(def.cost), badge: have.filter((d) => d.item === id).length || null,
    onTap: () => setDrawer(() => drawer.open(
      showcase(preview(def.model), def.model),
      h('h3.drawer__title', def.name),
      h('div.drawer__actions',
        buildPlate('Place it', def.cost, state.profile.coins, () => { if (economy.buyDecor(id).ok) ui.close(); }),
        have.length ? Plate('Undo last', () => economy.removeLastDecor(), { kind: 'wood' }) : null))),
  }), 'decor', id, def.cost));
  const grid = TileGrid(tiles, { label: 'Decor', slots: tiles.length });
  grid.classList.add('tilegrid--small');
  return grid;
}
