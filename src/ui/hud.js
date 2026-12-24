// The heads-up display: the purse, and buttons that appear one by one (unlocks.js). Bottom left is the
// thumb dock (Shop, Build), top right the small ones (Tide, Logbook, Settings). Everything but the purse
// steps aside while the line is out.
import { h, ico, fmt, artImg } from './dom.js';
import { artPath } from '../economy/data.js';
import { unlocks } from './unlocks.js';
import { sfx } from './sfx.js';

export function createHud({ state, events, economy, ui }) {
  // ---------------------------------------------------------------- purse
  const coinsEl = h('span.purse__coins.t-num', fmt(state.profile.coins));
  const plate = h('div.purse__plate.plaque', { role: 'status', 'aria-label': 'Coins' }, ico('coin'), coinsEl);
  const rateEl = h('div.purse__rate.t-num', { hidden: true });
  const purse = h('div.purse', plate, rateEl);

  // ---------------------------------------------------------------- buttons
  const dockBtn = (key, art, icon, label, go) => {
    const pic = h('span.dockbtn__pic', ico(icon));
    const img = artImg(artPath(state, art), '', { alt: '', onShow: () => pic.querySelector('svg')?.remove() });
    if (img) pic.append(img);
    return h('button.dockbtn', { type: 'button', 'aria-label': label, dataset: { key }, hidden: true, on: { click: go } }, pic, h('span.dockbtn__word', label), h('span.dockbtn__dot', { 'aria-hidden': 'true' }));
  };
  const small = (key, icon, label, go) => h('button.btn.btn--round.hudbtn', { type: 'button', 'aria-label': label, dataset: { key }, hidden: true, on: { click: go } }, ico(icon), h('span.hudbtn__dot', { 'aria-hidden': 'true' }));
  const buttons = {
    shop: dockBtn('shop', 'icon.tab.gear', 'rod', 'Shop', () => ui.openShop()),
    build: dockBtn('build', 'icon.tab.build', 'hammer', 'Build', () => ui.openShop({ tab: 'build' })),
    tide: small('tide', 'chest', 'Tide board', () => ui.openTide()),
    logbook: small('logbook', 'logbook', 'Logbook', () => ui.openLogbook()),
    settings: small('settings', 'wheel', 'Settings', () => ui.openSettings()),
  };
  const dock = h('nav.dock', { 'aria-label': 'Shop and build' }, buttons.shop, buttons.build);
  const rail = h('nav.rail', { 'aria-label': 'More' }, buttons.settings, buttons.logbook, buttons.tide);
  const cards = h('div.hud-cards');
  const el = h('div.hud', purse, rail, dock, cards);

  // ---------------------------------------------------------------- coins: the number waits for the show
  let shown = state.profile.coins, target = shown, held = 0, raf = 0;
  function animate(to) {
    cancelAnimationFrame(raf);
    const from = shown, t0 = performance.now();
    const step = (t) => {
      const k = Math.min(1, (t - t0) / 420);
      shown = Math.round(from + (to - from) * (1 - Math.pow(1 - k, 3)));
      coinsEl.textContent = fmt(shown);
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    if (to > from) { plate.classList.remove('coin-pop'); void plate.offsetWidth; plate.classList.add('coin-pop'); }
  }
  function setCoins(n) { target = n; if (!held) animate(n); }
  const hold = () => { held += 1; };
  function release() { held = Math.max(0, held - 1); if (!held && shown !== target) animate(target); }

  /** Coins fly from where they were earned into the purse; the number moves when they land. */
  function flyCoins(from, amount) {
    if (!amount) { release(); return; }
    const to = plate.querySelector('svg').getBoundingClientRect();
    const n = Math.max(4, Math.min(14, Math.round(Math.log2(amount + 1) * 1.7)));
    for (let i = 0; i < n; i++) {
      const coin = h('span.flying-coin', ico('coin'));
      const sx = from.left + from.width / 2 + (Math.random() - 0.5) * Math.max(40, from.width * 0.6);
      const sy = from.top + from.height / 2 + (Math.random() - 0.5) * 24;
      coin.style.left = `${sx}px`;
      coin.style.top = `${sy}px`;
      coin.style.setProperty('--tx', `${to.left + to.width / 2 - sx}px`);
      coin.style.setProperty('--ty', `${to.top + to.height / 2 - sy}px`);
      coin.style.setProperty('--arc', `${-50 - Math.random() * 70}px`);
      coin.style.animationDelay = `${i * 45}ms`;
      el.append(coin);
      if (i % 2 === 0) setTimeout(() => sfx.coin(), 500 + i * 45);
      setTimeout(() => coin.remove(), 700 + i * 45);
    }
    setTimeout(release, 520);
  }

  // ---------------------------------------------------------------- one new thing at a time
  const seen = {};
  let settled = false, showing = false;
  const order = ['settings', 'shop', 'build', 'logbook', 'tide'];
  function reveal() {
    const open = unlocks(state.profile);
    if (!settled) {   // first look at this save: what was there stays there, no fuss
      for (const k of order) { seen[k] = open[k]; buttons[k].hidden = !open[k]; }
      settled = true;
      return;
    }
    if (showing || ui.current) return;
    const next = order.find((k) => open[k] && !seen[k]);
    if (!next) return;
    seen[next] = true;
    showing = true;
    buttons[next].hidden = false;
    buttons[next].classList.add('is-born');
    sfx.pop();
    setTimeout(() => { buttons[next].classList.remove('is-born'); showing = false; reveal(); }, 900);
  }

  function refresh() {
    const p = state.profile;
    if (!p) return;
    const perMin = economy.incomePerMinute();
    rateEl.hidden = perMin < 1;
    rateEl.textContent = `+${fmt(perMin)} / min`;
    const up = economy.nextUpgrade();
    const build = economy.nextBuild();
    buttons.shop.classList.toggle('is-calling', !!up && up.cost <= p.coins);
    buttons.build.classList.toggle('is-calling', !!build && build.cost <= p.coins);
    const chest = economy.chest();
    buttons.tide.classList.toggle('is-calling', economy.goal().ready || !economy.streak().claimed || chest.free);
    reveal();
  }

  // ---------------------------------------------------------------- step aside while the line is out
  let away = false, placing = false;
  events.on('build:start', ({ place } = {}) => { placing = !!place; });
  for (const ev of ['build:done', 'build:cancel', 'build:placed']) events.on(ev, () => { placing = false; });
  setInterval(() => {
    const mode = state.world?.mode ?? 'explore';
    const next = placing || !!ui.current || (mode !== 'explore' && mode !== 'menu');
    if (next === away) return;
    away = next;
    el.classList.toggle('is-away', away);
    if (!away) refresh();
  }, 150);
  setInterval(refresh, 15000);

  events.on('coins:changed', ({ coins }) => { setCoins(coins); refresh(); });
  events.on('profile:changed', refresh);
  refresh();
  return { el, cards, buttons, flyCoins, hold, release, refresh, get away() { return away; } };
}
