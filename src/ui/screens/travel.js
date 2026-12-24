// The sea chart: the painted map fills the screen, islands are pins on it, details in the drawer.
// Waters that are not charted yet say so with a padlock; nothing is offered that cannot be done.
import { h, ico, money, fill, artImg } from '../dom.js';
import { artPath } from '../../economy/data.js';
import { Place, Drawer, Plate } from '../kit.js';

export const charted = (isle) => (isle?.fish?.length ?? 0) > 0;

export function travelSheet(ctx) {
  const { state, economy, ui } = ctx;
  const place = Place({ id: 'chart', art: null, sign: 'Sea chart', onClose: () => ui.close() });
  const drawer = Drawer(place.drawerHost);
  const entry = state.data.art?.['screen.chart'] ?? {};
  const isles = Object.entries(state.data.islands ?? {}).sort((a, b) => a[1].index - b[1].index);

  function detail(id, isle) {
    const here = id === (state.world?.islandId ?? state.profile.currentIsland);
    const unlocked = state.profile.unlockedIslands.includes(id);
    const reqs = economy.islandRequirements(id) ?? [];
    let go = null;
    if (here) go = h('p.drawer__done', ico('check'), 'You are here');
    else if (!charted(isle)) go = h('p.drawer__done.is-far', ico('lock'), 'Coming later');
    else if (unlocked) go = Plate('Sail there', () => { if (economy.travel(id).ok) ui.close(); });
    else go = Plate([h('span', 'Unlock'), money(isle.unlock?.coins ?? 0)], () => { if (economy.unlockIsland(id).ok) { ui.toast(`${isle.name} unlocked`); render(); drawer.close(); } }, { disabled: reqs.some((r) => !r.met) });
    const img = artImg(artPath(state, `stamp.${id}`), 'chart__stamp', { alt: '' });
    drawer.open(h('div.chart__card', img, h('div', h('h3.drawer__title', isle.name), h('p.drawer__line', isle.feel))), h('div.drawer__actions', go));
  }

  function render() {
    const here = state.world?.islandId ?? state.profile.currentIsland;
    const map = h('div.chart__map', artImg(artPath(state, 'screen.chart'), '', { alt: '' }));
    for (const [id, isle] of isles) {
      const pin = entry.pins?.[id];
      if (!pin) continue;
      const open = charted(isle);
      map.append(h(`button.chart__pin${id === here ? '.is-here' : ''}${open ? '' : '.is-far'}`, { type: 'button', 'aria-label': isle.name, style: { left: `${pin[0] * 100}%`, top: `${pin[1] * 100}%` }, on: { click: () => detail(id, isle) } }, ico(id === here ? 'boat' : open ? 'compass' : 'lock')));
    }
    fill(place.body, map);
  }
  render();
  setTimeout(() => place.body.querySelector('.is-here')?.scrollIntoView({ block: 'center' }), 260);
  return { id: 'travel', el: place.root, layerClass: 'is-place', dismiss: () => { if (drawer.isOpen) drawer.close(); else ui.close(); } };
}
