// A treasure chest. It shows what can be in it, then opens: one, two or three prizes, straight away.
// Chests always give something good. The mystery crate is the gamble: in-game coins only, real odds on the screen
// (economy/crate.js), never real money and never an ad.
import { h, ico, fmt, money, artImg } from '../dom.js';
import { fishPose } from '../../economy/data.js';
import { variantOdds } from '../../economy/rules.js';
import { CRATE, drawCrate } from '../../economy/crate.js';
import { Plate } from '../kit.js';
import { sfx } from '../sfx.js';
import { coinRain } from '../fx.js';
import { fishInfo, rosterFor, TIER_RANK } from '../../fishing/fishData.js';

const TIERS = {
  wood: { name: 'Sunken chest', prizes: 1, mult: 4 },
  silver: { name: 'Silver chest', prizes: 2, mult: 8 },
  gold: { name: 'Golden chest', prizes: 3, mult: 20 },
  mystery: { name: 'Mystery crate', prizes: 1, mult: 0 },
};
const IN_IT = [['coin', 'Coins'], ['charm', 'Lucky charm'], ['fish', 'Rare fish'], ['gem', 'Mutated fish']];
const ODDS = { coin: 50, charm: 20, fish: 18, gem: 12 };
const pick = (list) => list[Math.floor(Math.random() * list.length)];
const pickKey = (weights) => { let r = Math.random() * Object.values(weights).reduce((a, b) => a + b, 0); for (const [k, w] of Object.entries(weights)) if ((r -= w) <= 0) return k; return 'coin'; };
const slot = (k) => h('img', { src: `art/ui/slot_${k}.webp`, alt: '', draggable: 'false' });

const ODDS_ROW = { small: ['coin', '35% back'], good: ['coin', 'Coins ×1.5'], charm: ['charm', 'Lucky charm'], gem: ['gem', 'Mutant + coins back'], big: ['coin', 'Coins ×5'], jackpot: ['coin', 'Treasure ×25'] };

export function treasureChest(ctx, { tier = 'wood', onDone, cost = 0 } = {}) {
  const { state, economy, ui, events } = ctx;
  const T = TIERS[tier] ?? TIERS.wood;
  const island = state.world?.islandId || 'driftwood_cove';
  const fishes = [];   // land after the chest is closed
  let coins = 0, opened = false, finished = false;

  function rareFish() {
    const ids = rosterFor(state, island).filter((id) => { const r = TIER_RANK[fishInfo(state, id).tier] ?? 0; return r >= 2 && r <= 4; });
    return ids.length ? pick(ids) : null;
  }
  let jackpot = false;
  function drawMystery() {
    const c = drawCrate(), won = c.key === 'charm' || c.key === 'gem' ? draw(c.key) : null;
    if (!c.coins) return won;
    const n = Math.round(cost * c.coins);
    coins += n; jackpot = c.key === 'jackpot';
    economy.grantTreasure({ coins: n });
    if (won) return { art: won.art, text: `${won.text} +${fmt(n)}` };
    return { art: slot('coin'), text: `${jackpot ? 'Treasure! ' : ''}+${fmt(n)}` };
  }
  function draw(kind) {
    if (kind === 'fish' || kind === 'gem') {
      const id = rareFish();
      if (id) {
        // a mutated fish is drawn from the real table, plain ones left out
        const { basic, ...odds } = variantOdds(state.data, island, economy.luck());
        void basic;
        const variant = kind === 'gem' ? pickKey(odds) : 'basic';
        const [a, b] = fishInfo(state, id).weight || [0.5, 2];
        fishes.push({ fishId: id, variant, weight: a + (b - a) * (0.5 + Math.random() * 0.5) });
        return { art: artImg(fishPose(state, id, 'rest'), '', { alt: '' }), text: `${kind === 'gem' ? economy.variant(variant).name + ' ' : ''}${state.data.fish[id].name}` };
      }
    }
    if (kind === 'charm') {
      const p = state.profile, which = Math.random() < 0.5 ? 'rare' : 'element', casts = 5 * T.prizes;
      p.charm = { kind: which, casts: (p.charm?.kind === which ? p.charm.casts : 0) + casts };
      events.emit('profile:changed', { keys: ['charm'] });
      return { art: slot('charm'), text: `Lucky for ${p.charm.casts} casts` };
    }
    const n = Math.max(50, Math.round(economy.purseScale() * T.mult * (0.8 + Math.random() * 0.4)));
    coins += n;
    economy.grantTreasure({ coins: n });
    return { art: slot('coin'), text: `+${fmt(n)}` };
  }

  const rain = h('div.haul__rain', { 'aria-hidden': 'true' });
  const box = h('button.chest__box', { type: 'button', 'aria-label': `Open the ${T.name.toLowerCase()}`, on: { click: () => openIt() } }, h('span.chest__rays', { 'aria-hidden': 'true' }), h('img', { src: `art/ui/chest_${tier === 'mystery' ? 'silver' : tier}.webp`, alt: '', draggable: 'false' }));
  const inside = tier === 'mystery'
    ? h('div.chest__inside.chest__odds', h('span', 'Chances'), h('ul', CRATE.map((c) => h('li', slot(ODDS_ROW[c.key][0]), h('b.t-num', `${c.pct}%`), h('span', ODDS_ROW[c.key][1])))))
    : h('div.chest__inside', h('span', 'Can be in it'), h('ul', IN_IT.map(([k, word]) => h('li', slot(k), h('span', word)))));
  const prizes = h('div.chest__prizes');
  // The crate is paid here, after the odds were on the screen, and drawn in the same moment.
  const price = tier === 'mystery' ? economy.crate() : null;
  const foot = h('div.chest__foot', ...(price
    ? [Plate([h('span', 'Open'), money(price.cost)], () => openIt(), { disabled: !price.can }), Plate('No thanks', () => leave(), { kind: 'paper' })]
    : [Plate('Open', () => openIt())]));
  function leave() { if (!opened) { finished = true; ui.close(view); onDone?.(); } }
  const root = h(`div.chest.is-${tier}`, { role: 'dialog', 'aria-modal': 'true', 'aria-label': T.name }, rain, h('h2.chest__title', T.name), box, prizes, inside, foot);

  function openIt() {
    if (opened || finished) return;
    if (price) { const r = economy.buyCrate(); if (!r) return; cost = r.cost; }
    ui.holdCoins();   // after paying: a purse held for a crate that was not bought stays frozen
    opened = true;
    const drawn = price ? drawMystery() : null;
    root.classList.add('is-shaking');
    sfx.creak();
    navigator.vibrate?.([20, 40, 20, 40, 20]);
    foot.replaceChildren();
    setTimeout(() => {
      root.classList.remove('is-shaking');
      root.classList.add('is-open');
      sfx.fanfare(tier === 'gold');
      coinRain(rain, tier === 'gold' ? 50 : 24);
      for (let i = 0; i < T.prizes; i++) {
        const d = drawn ?? draw(i === 0 && T.prizes > 1 ? 'coin' : pickKey(ODDS));
        if (jackpot) { root.classList.add('is-jackpot'); coinRain(rain, 60); sfx.fanfare(true); }
        prizes.append(h('div.prize', { style: { '--i': i } }, d.art ?? ico('coin'), h('b', d.text)));
        if (i) setTimeout(() => sfx.pop(), i * 160);
      }
      foot.replaceChildren(Plate('Take it!', () => finish()), ...(tier === 'mystery' ? [again()] : []));
      foot.firstChild.focus({ preventScroll: true });
    }, 620);
  }
  /** Another crate, at today's price. Same size as the way out. */
  function again() {
    const next = economy.crate();
    return Plate([h('span', 'Another one'), money(next.cost)], () => { if (finished) return; finish(); ui.open(treasureChest(ctx, { tier: 'mystery' })); }, { kind: 'wood', disabled: !next.can });
  }
  function finish() {
    if (finished) return;
    if (!opened) { if (price) leave(); else openIt(); return; }   // a won chest is never lost by closing it, a crate is not bought yet
    if (!root.classList.contains('is-open')) return;
    finished = true;
    const from = prizes.getBoundingClientRect();
    ui.close(view);
    ui.flyCoins(from, coins);
    setTimeout(() => { for (const f of fishes) economy.grantFish(f); }, 350);
    onDone?.();
  }
  const view = { id: 'treasure', el: root, layerClass: 'is-chest', onOpen: () => sfx.swell(), dismiss: finish };
  return view;
}
