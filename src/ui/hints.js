// First upgrade and first build, shown and not told: a hand taps the thing, a tag says at most four words.
// (Casting and the choice belong to the fishing agent.) One hint at a time, gone as soon as it is done.
import { h, ico } from './dom.js';
import { upgradesOf } from './unlocks.js';

export function createHints({ state, economy, ui, hud, root }) {
  const word = h('span.hint__word');
  const el = h('div.hint', { hidden: true, 'aria-live': 'polite' }, h('span.hint__hand', ico('hand')), word);
  root.append(el);
  let on = null;

  /** What the player should touch now: { target, text } or null. */
  function wanted() {
    const p = state.profile;
    if (!p || state.world?.placing) return null;
    const first = upgradesOf(p) === 0;
    const landless = (p.island?.plots?.length ?? 1) < 2 && !(p.island?.piers?.length > 0);
    if (!first && !landless) return null;
    const up = economy.nextUpgrade(), build = economy.nextBuild();
    const buy = document.querySelector('.drawer:not(.is-leaving) .plate[data-hint]:not([aria-disabled="true"])');
    if (ui.current?.id === 'shop') {
      if (first && ui.current.tab !== 'build') return buy ? { target: buy, text: '' } : { target: document.querySelector('.tile[data-hint]'), text: '' };   // the hand is enough, a word would cover the numbers
      if (!first && landless && ui.current.tab === 'build') return buy ? { target: buy, text: '' } : { target: document.querySelector('.tile[data-hint]'), text: '' };
      return null;
    }
    if (ui.current || hud.away) return null;
    if (first && up && up.cost <= p.coins) return { target: hud.buttons.shop, text: 'Get a better rod' };
    if (!first && landless && build && build.cost <= p.coins) return { target: hud.buttons.build, text: 'Grow your island' };
    return null;
  }

  function place() {
    const w = wanted();
    const r = w?.target && !w.target.hidden ? w.target.getBoundingClientRect() : null;
    if (!r || !r.width) { if (on) { el.hidden = true; on = null; } return; }
    if (on !== w.target || word.textContent !== w.text) { on = w.target; word.textContent = w.text; el.hidden = false; }
    const x = r.left + r.width * 0.62, y = r.top + r.height * 0.42;
    el.style.transform = `translate(${x}px, ${y}px)`;
    // the word goes where there is room: above the hand low on the screen, below it high up
    el.classList.toggle('is-low', y > window.innerHeight * 0.4);
    el.classList.toggle('is-right', x > window.innerWidth * 0.6);
  }
  setInterval(place, 120);
  return { place };
}
