// "You need a better rod": after a fish that was too strong (economy.rodNeeded, fishing/tease.js). A paper
// card with the next rod and what is still missing; it never blocks and goes when you cast again.
import { h, ico, artImg, fmt } from '../dom.js';
import { Plate } from '../kit.js';
import { artPath } from '../../economy/data.js';
import { sfx } from '../sfx.js';

export function rodCard(ctx, rod, host) {
  const { state, ui } = ctx, have = state.profile.coins, ready = have >= rod.cost;
  const card = h('article.rodcard', { role: 'status' },
    h('h3', 'Too strong!'), h('p', 'You need a better rod'),
    h('div.rodcard__rod', artImg(artPath(state, `gear.rod.${rod.id}`), 'rodcard__pic', { alt: '' }), h('div', h('b', rod.name), h('span.rodcard__cost', ico('coin'), h('span.t-num', fmt(rod.cost))))),
    ready ? null : h('div.rodcard__bar', { role: 'img', 'aria-label': `You have ${fmt(have)} of ${fmt(rod.cost)}` }, h('i', { style: { width: `${Math.max(4, Math.min(100, (have / rod.cost) * 100))}%` } })),
    Plate(h('span', ready ? 'Get it' : 'Shop'), () => { gone(); ui.openShop(); }, { kind: ready ? 'brass' : 'wood' }));
  host.replaceChildren(card);
  sfx.stamp();
  let left = false;
  const gone = () => { if (left) return; left = true; clearTimeout(timer); card.classList.add('is-leaving'); setTimeout(() => card.remove(), 230); };
  const timer = setTimeout(gone, 9000);
  return gone;
}
