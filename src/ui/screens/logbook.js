// The logbook: the collection. One page of 3-up fish, silhouettes until caught, sorted from small fry to
// monsters; the records on top; details in the drawer. The other islands are stamps still to come.
import { h, ico, fill, fmt, fmtKg, money, artImg } from '../dom.js';
import { fishPose, artPath } from '../../economy/data.js';
import { variantIds, variantOf } from '../../economy/rules.js';
import { formatMult, formatOdds } from '../../economy/format.js';
import { Place, Tabs, Tile, Drawer, Plate } from '../kit.js';

// Three pages of at most 12, so nothing scrolls on a phone.
const PAGES = [
  { id: 'small', label: 'Small fry', icon: 'fish', tiers: ['common'] },
  { id: 'hunters', label: 'Hunters', icon: 'hook', tiers: ['uncommon'] },
  { id: 'giants', label: 'Giants', icon: 'boat', tiers: ['rare', 'epic', 'big', 'legendary', 'monster', 'boss'] },
  { id: 'trophies', label: 'Trophies', icon: 'rosette', tiers: [] },
];

/** Two honest digits: 10,294 -> 10,000. */
const roundTwo = (n) => { const step = Math.pow(10, Math.max(0, Math.floor(Math.log10(n)) - 1)); return Math.round(n / step) * step; };

export function logbookSheet(ctx) {
  const { state, economy, ui } = ctx;
  const place = Place({ id: 'logbook', art: artPath(state, 'screen.logbook'), sign: 'Logbook', onClose: () => ui.close() });
  const drawer = Drawer(place.drawerHost);
  const all = Object.entries(state.data.fish ?? {}).sort((a, b) => a[1].baseValue - b[1].baseValue);
  let page = 'small';

  function detail(id, f, rec) {
    const img = artImg(fishPose(state, id, 'rest'), '', { alt: '' });
    const marks = variantIds(state.data).filter((v) => v !== 'basic').map((v) => {
      const def = variantOf(state.data, v), have = rec?.variants?.[v] > 0;
      const mark = h(`span.vmark${have ? '.is-have' : ''}`, { role: 'img', 'aria-label': `${def.name}${have ? '' : ', not caught'}, ${formatOdds(economy.odds(v))}`, style: { '--el': def.accent } });
      const art = artImg(artPath(state, `variant.${v}`), '', { alt: '', onShow: () => mark.classList.add('has-art') });
      if (art) mark.append(art);
      return h('li', mark, h('b', formatMult(def.valueMult)), h('span', `1 in ${fmt(roundTwo(economy.odds(v)))}`));
    });
    drawer.open(
      h(`div.drawer__fish${rec ? '' : '.is-unknown'}`, img),
      h('h3.drawer__title', rec ? f.name : 'Still out there'),
      rec ? h('div.drawer__facts', h('span.t-num', `×${fmt(rec.count)}`), h('span.fact', ico('rosette'), h('span.t-num', fmtKg(rec.heaviest))), money(f.baseValue)) : h('p.drawer__line', f.hint ?? 'Leave a fish out as bait'),
      rec ? h('ul.vmarks', marks) : null);
  }

  /** Every trophy adds a quarter to the power, for good. */
  const trophies = () => h('ul.trophies', economy.trophies().map((t) => h(`li.trophy${t.done ? '.is-done' : ''}`, ico(t.icon), h('b', t.name),
    t.done ? h('span.trophy__plus', '+0.25') : h('span.bar', { style: { '--v': Math.min(1, t.have / t.goal) } }, h('span.t-num', `${fmt(t.have)}/${fmt(t.goal)}`)))));

  function render() {
    const dex = state.profile.fishdex;
    const best = economy.best();
    const tiers = PAGES.find((p) => p.id === page).tiers;
    const tiles = all.filter(([, f]) => tiers.includes(f.tier)).map(([id, f]) => {
      const rec = dex[id];
      const t = Tile({ fish: true, art: fishPose(state, id, 'rest'), name: rec ? f.name : '???', value: rec ? h('span.t-num', fmtKg(rec.heaviest)) : null, label: rec ? `${f.name}, ${fmt(rec.count)} caught` : 'Not caught yet', onTap: () => detail(id, f, rec) });
      if (!rec) t.classList.add('is-unknown');
      return t;
    });
    const grid = page === 'trophies' ? trophies() : h('div.tilegrid.tilegrid--log', { role: 'list', 'aria-label': 'Fish' }, tiles);
    fill(place.body, h('div.journal',
      h('div.records',
        h('div.record', h('b.t-num', best.chain || '–'), h('span', 'Longest chain')),
        h('div.record', h('b.t-num', best.haul ? fmt(best.haul) : '–'), h('span', 'Best haul')),
        h('div.record', h('b.t-num', formatMult(economy.power())), h('span', 'Power'))),
      Tabs(PAGES, page, (id) => { page = id; drawer.close(); render(); }, { level: 2, label: 'Pages' }),
      grid,
      page === 'trophies' ? null : Plate([ico('compass'), h('span', 'Sea chart')], () => ui.openTravel(), { kind: 'wood' })));
  }
  render();
  return { id: 'logbook', el: place.root, layerClass: 'is-place', dismiss: () => { if (drawer.isOpen) drawer.close(); else ui.close(); } };
}
