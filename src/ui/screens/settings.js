// Settings: the captain's drawer. Sound, graphics, start over; test helpers only in test mode.
import { h, ico, fill } from '../dom.js';
import { artPath } from '../../economy/data.js';
import { Place, Plate } from '../kit.js';
import { eraseSave } from '../../save/profile.js';
import { isCalm, setCalm } from '../fx.js';

export function settingsSheet(ctx) {
  const { state, economy, ui } = ctx;
  const place = Place({ id: 'settings', art: artPath(state, 'screen.drawer'), sign: 'Settings', onClose: () => ui.close() });
  let sure = false;

  const row = (label, control) => h('div.opt', h('span.opt__label', label), control);
  const pick = (options, value, key, label) => h('div.choice', { role: 'group', 'aria-label': label }, options.map(([v, text]) =>
    h('button', { type: 'button', 'aria-pressed': String(v === value), on: { click: () => { economy.setSetting(key, v); render(); } } }, text)));

  function render() {
    const s = state.profile.settings;
    const on = s.sound !== false;
    const mute = h('button.bigswitch', { type: 'button', role: 'switch', 'aria-checked': String(on), 'aria-label': 'Sound', on: { click: () => { economy.setSetting('sound', !on); render(); } } }, ico(on ? 'sound' : 'soundOff'), h('span', on ? 'On' : 'Off'));
    const erase = Plate(sure ? 'Erase all?' : 'Erase save', async () => {
      if (!sure) { sure = true; render(); return; }
      await eraseSave(state);
      location.reload();
    }, { kind: sure ? 'danger' : 'wood' });
    fill(place.body, h('div.opts',
      row('Sound', mute),
      row('Graphics', pick([['low', 'Low'], ['auto', 'Auto'], ['high', 'High']], s.quality, 'quality', 'Graphics')),
      row('Calm effects', h('button.bigswitch', { type: 'button', role: 'switch', 'aria-checked': String(isCalm()), 'aria-label': 'Calm effects', on: { click: () => { setCalm(state, ctx.events, !isCalm()); render(); } } }, h('span', isCalm() ? 'On' : 'Off'))),
      state.test ? h('div.opts__test',
        Plate('+10,000', () => economy.testGrantCoins(), { kind: 'wood' }),
        Plate('3 h away', () => { ui.close(); economy.simulateAway(3 * 3600); }, { kind: 'wood' })) : null,
      h('div.opts__erase', erase, sure ? Plate('Keep it', () => { sure = false; render(); }) : null),
      h('p.opts__build', __BUILD__)));
  }
  render();
  return { id: 'settings', el: place.root, layerClass: 'is-place' };
}
