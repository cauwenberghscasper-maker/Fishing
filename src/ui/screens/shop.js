// The shop at the counter: Gear, Bait, Tools, Build. Selling is gone, hauls pay straight away. Sections
// open one by one (unlocks.js), every grid fits one screen, details and the one buy button in the drawer.
import { h, ico, fmt, fill, artImg } from '../dom.js';
import { artPath } from '../../economy/data.js';
import { attachGearPreview, detachAllGearPreviews, gearManifestReady, hasGearModel } from '../gear-preview.js';
import { Place, Tabs, Drawer, changeGate } from '../kit.js';
import { unlocks } from '../unlocks.js';
import { gearView } from './shop-gear.js';
import { buildView } from './shop-build.js';

const SECTIONS = [
  { id: 'gear', icon: 'rod', art: 'gear', label: 'Gear' },
  { id: 'bait', icon: 'worm', art: 'bait', label: 'Bait', needs: 'bait' },
  { id: 'tools', icon: 'net', art: 'tools', label: 'Tools', needs: 'tools' },
  { id: 'build', icon: 'hammer', art: 'build', label: 'Build', needs: 'build' },
];
const SUBS = {
  gear: [{ id: 'rod', icon: 'rod', art: 'rods', label: 'Rods' }, { id: 'line', icon: 'line', art: 'lines', label: 'Lines' }, { id: 'reel', icon: 'reel', art: 'reels', label: 'Reels' }, { id: 'hook', icon: 'hook', art: 'hooks', label: 'Hooks' }],
  build: [{ id: 'buildings', icon: 'house', art: 'buildings', label: 'Houses' }, { id: 'land', icon: 'plot', art: 'land', label: 'Land' }, { id: 'crew', icon: 'crew', art: 'crew', label: 'Crew' }, { id: 'decor', icon: 'plot', art: null, label: 'Decor' }],
};

/** A turning 3D model or a painting for the drawer; removes itself when there is neither. */
export function showcase(art, modelId, kind = 'world') {
  if (!art && !modelId) return null;
  const show = h('div.showcase', { hidden: true });
  const reveal = () => { show.hidden = false; };
  const img = artImg(art, 'showcase__art', { alt: '', onShow: reveal });
  if (img) show.append(img);
  if (modelId) {
    const canvas = h('canvas.showcase__model', { 'aria-hidden': 'true' });
    show.append(canvas);
    gearManifestReady().then(() => {
      if (!hasGearModel(modelId, kind)) { canvas.remove(); return; }
      attachGearPreview(canvas, modelId, { kind, onReady: () => { canvas.classList.add('is-live'); img?.remove(); reveal(); }, onMissing: () => canvas.remove() });
    });
  }
  return show;
}

export function shopSheet(ctx, { tab = 'gear', focus = null } = {}) {
  const { state, economy, ui } = ctx;
  let section = { buy: 'gear', sell: 'gear', harbour: 'build', tackle: 'gear' }[tab] ?? tab;
  // Open on what can be bought now: the cheapest step up, the cheapest thing to build.
  const upgrade = economy.nextUpgrade(), build = economy.nextBuild();
  const subOf = {
    gear: SUBS.gear.some((s) => s.id === focus) ? focus : upgrade?.slot ?? 'rod',
    build: { land: 'land', crew: 'crew', workers_hut: 'buildings', decor: 'decor', buildings: 'buildings' }[focus] ?? { land: 'land', piers: 'land', crew: 'crew' }[build?.sub] ?? 'buildings',
  };
  const place = Place({
    id: 'shop',
    art: artPath(state, `screen.shop.l${economy.building('shop')?.index || 1}`) ?? artPath(state, 'screen.shop.l1'),
    sign: economy.building('shop')?.name ?? 'Shop',
    label: 'Shop',
    onClose: () => ui.close(),
  });
  const drawer = Drawer(place.drawerHost);
  let drawerFor = null;
  const coins = h('span.purse__coins.t-num');
  const purse = h('div.purse__plate.plaque.shop-purse', { role: 'status', 'aria-label': 'Your coins' }, ico('coin'), coins);
  place.root.querySelector('.place__top').insertBefore(purse, place.root.querySelector('.place__close'));

  const keeper = h('div.shopkeeper');
  const face = artImg(artPath(state, 'npc.shopkeeper'), '', { alt: '', slot: keeper });
  if (face) keeper.append(face);

  const tabArt = (t) => ({ ...t, art: t.art ? artPath(state, `icon.tab.${t.art}`) : null });
  function render() {
    detachAllGearPreviews();
    const open = unlocks(state.profile);
    const sections = SECTIONS.filter((s) => !s.needs || open[s.needs] || s.id === section);
    const tabs = sections.length > 1 ? Tabs(sections.map(tabArt), section, (id) => { section = id; drawer.close(); render(); }, { label: 'Shop sections' }) : null;
    const sub = SUBS[section] ? Tabs(SUBS[section].map(tabArt), subOf[section], (id) => { subOf[section] = id; drawer.close(); render(); }, { level: 2, label: 'Categories' }) : null;
    const grid = section === 'build' ? buildView(ctx, subOf.build, drawer, setDrawer) : gearView(ctx, { gear: subOf.gear, bait: 'bait', tools: 'tool' }[section], drawer, setDrawer);
    fill(place.body, face ? keeper : null, h('div.counter', tabs, sub, grid));
    if (drawer.isOpen && drawerFor) drawerFor();
  }
  function setDrawer(fn) { drawerFor = fn; fn(); }

  const prices = [
    ...Object.values(state.data.items ?? {}).flatMap((g) => (typeof g === 'object' ? Object.values(g).map((i) => i?.cost).filter(Number.isFinite) : [])),
    ...Object.values(state.data.economy?.buildings ?? {}).flatMap((b) => (b?.levels ?? []).map((l) => l.cost)),
    ...['plots', 'piers'].flatMap((k) => Object.values(state.data.economy?.[k] ?? {}).map((x) => x?.cost).filter(Number.isFinite)),
    ...(state.data.economy?.offline?.watch ?? []).map((w) => w.cost),
    economy.luckLadder().cost ?? 0,
    ...['training', 'netting', 'armoury'].map((k) => economy.ladder(k)?.cost).filter(Number.isFinite),
  ];
  const gate = changeGate();
  const sig = () => { const p = state.profile; return JSON.stringify([section, subOf, p.gear, p.owned, p.stacks._luck, p.island, p.workers.length, p.watch, p.training, p.netting, p.armoury]); };
  const showCoins = () => { coins.textContent = fmt(state.profile.coins); };
  showCoins();
  gate(sig(), state.profile.coins, prices);
  render();
  return {
    id: 'shop',
    el: place.root,
    layerClass: 'is-place',
    get tab() { return section; },
    refresh: () => { showCoins(); if (gate(sig(), state.profile.coins, prices)) render(); },
    onClose: () => detachAllGearPreviews(),
    dismiss: () => { if (drawer.isOpen) drawer.close(); else ui.close(); },
  };
}
