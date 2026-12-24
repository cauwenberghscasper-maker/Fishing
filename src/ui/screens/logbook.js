// The logbook: the collection. One page of 3-up fish, silhouettes until caught, sorted from small fry to
// monsters; the records on top; details in the drawer. The other islands are stamps still to come.
import { h, ico, fill, fmt, fmtKg, money, artImg } from '../dom.js';
import { fishPose, artPath } from '../../economy/data.js';
import { variantIds, variantOf } from '../../economy/rules.js';
import { Place, Tabs, Tile, Drawer, Plate } from '../kit.js';

// Three pages of at most 12, so nothing scrolls on a phone.
const PAGES = [
  { id: 'small', label: 'Small fry', icon: 'fish', tiers: ['common'] },
  { id: 'hunters', label: 'Hunters', icon: 'hook', tiers: ['uncommon'] },
  { id: 'giants', label: 'Giants', icon: 'boat', tiers: ['rare', 'epic', 'big', 'legendary', 'monster', 'boss'] },
];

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
      const mark = h(`span.vmark${have ? '.is-have' : ''}`, { title: def.name, role: 'img', 'aria-label': `${def.name}${have ? '' : ', not caught'}`, style: { '--el': def.accent } });
      const art = artImg(artPath(state, `variant.${v}`), '', { alt: '', onShow: () => mark.classList.add('has-art') });
      if (art) mark.append(art);
      return mark;
    });
    drawer.open(
      h(`div.drawer__fish${rec ? '' : '.is-unknown'}`, img),
      h('h3.drawer__title', rec ? f.name : 'Still out there'),
      rec ? h('div.drawer__facts', h('span.t-num', `×${fmt(rec.count)}`), h('span.fact', ico('rosette'), h('span.t-num', fmtKg(rec.heaviest))), money(f.baseValue)) : h('p.drawer__line', f.hint ?? 'Leave a fish out as bait'),
      rec ? h('div.vmarks', marks) : null);
  }

  function render() {
    const dex = state.profile.fishdex;
    const best = economy.best();
    const known = all.filter(([id]) => dex[id]).length;
    const tiers = PAGES.find((p) => p.id === page).tiers;
    const tiles = all.filter(([, f]) => tiers.includes(f.tier)).map(([id, f]) => {
      const rec = dex[id];
      const t = Tile({ fish: true, art: fishPose(state, id, 'rest'), name: rec ? f.name : '???', value: rec ? h('span.t-num', fmtKg(rec.heaviest)) : null, label: rec ? `${f.name}, ${fmt(rec.count)} caught` : 'Not caught yet', onTap: () => detail(id, f, rec) });
      if (!rec) t.classList.add('is-unknown');
      return t;
    });
    const grid = h('div.tilegrid.tilegrid--log', { role: 'list', 'aria-label': 'Fish' }, tiles);
    fill(place.body, h('div.journal',
      h('div.records',
        h('div.record', h('b.t-num', best.chain || '–'), h('span', 'Longest chain')),
        h('div.record', h('b.t-num', best.haul ? fmt(best.haul) : '–'), h('span', 'Best haul')),
        h('div.record', h('b.t-num', `${known}/${all.length}`), h('span', 'Species'))),
      Tabs(PAGES, page, (id) => { page = id; drawer.close(); render(); }, { level: 2, label: 'Pages' }),
      grid,
      Plate([ico('compass'), h('span', 'Sea chart')], () => ui.openTravel(), { kind: 'wood' })));
  }
  render();
  return { id: 'logbook', el: place.root, layerClass: 'is-place', dismiss: () => { if (drawer.isOpen) drawer.close(); else ui.close(); } };
}
