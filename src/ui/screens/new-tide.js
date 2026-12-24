// New Tide: start over with coins and gear, keep the collection and the island, and be many times stronger.
// Pictures before words: what the power becomes, what stays, what starts over, one button.
import { h, ico, fill, fmt, money, artImg } from '../dom.js';
import { artPath } from '../../economy/data.js';
import { formatMult } from '../../economy/format.js';
import { Place, Plate } from '../kit.js';
import { sfx } from '../sfx.js';
import { coinRain } from '../fx.js';

export function newTideScreen(ctx) {
  const { state, economy, ui } = ctx;
  const place = Place({ id: 'newtide', art: artPath(state, 'screen.catch.driftwood_cove'), sign: 'New Tide', onClose: () => ui.close() });
  const thing = (key, icon, word) => h('span.keep', artImg(artPath(state, key), '', { alt: '' }) ?? ico(icon), h('span', word));
  let sure = false, rising = false;

  function rise(btn) {
    if (rising) return;
    if (!sure) { sure = true; render(); return; }
    rising = true;
    const r = economy.riseTide();
    if (!r.ok) { rising = false; return; }
    ctx.portal?.track('new_tide', { level: r.level });
    place.root.classList.add('is-rising');
    sfx.fanfare(true);
    navigator.vibrate?.([60, 50, 120]);
    fill(place.body, h('div.newtide', h('h2.newtide__shout', `Tide ${r.level}!`), h('div.newtide__mult', formatMult(economy.power())), h('p.newtide__word', 'Power')));
    coinRain(place.root, 40);
    setTimeout(() => ui.close(view), 2300);
    void btn;
  }
  function render() {
    if (rising) return;
    const t = economy.tide(), trophies = 1 + economy.trophyCount();
    fill(place.body, h('div.newtide',
      h('div.newtide__power', { style: { '--n': Math.max(4, formatMult(t.next * trophies).length) } }, h('span.newtide__now', formatMult(t.mult * trophies)), h('span.newtide__arrow', ico('wave')), h('span.newtide__next', formatMult(t.next * trophies))),
      h('p.newtide__word', 'Power on every haul'),
      h('div.newtide__cards',
        h('section.newtide__card.is-keep', h('h3', ico('check'), 'You keep'), h('div', thing('icon.tab.buildings', 'house', 'Island'), h('span.keep', ico('logbook'), h('span', 'Logbook')), h('span.keep', ico('rosette'), h('span', 'Trophies')))),
        h('section.newtide__card.is-gone', h('h3', ico('wave'), 'Starts over'), h('div', h('span.keep', ico('coin'), h('span', 'Coins')), thing('icon.tab.gear', 'rod', 'Gear')))),
      h('div.bar.newtide__bar', { style: { '--v': t.share } }, h('span.t-num', `${fmt(Math.min(state.profile.coins, t.price))} / ${fmt(t.price)}`)),
      Plate([ico('wave'), h('span', sure && t.ready ? 'Yes, go!' : 'New Tide'), t.ready ? null : money(t.price)], (e) => rise(e.currentTarget), { disabled: !t.ready, kind: 'glow' })));
  }
  render();
  const view = { id: 'newtide', el: place.root, layerClass: 'is-place', refresh: render, dismiss: () => { if (!rising) ui.close(); } };
  return view;
}
