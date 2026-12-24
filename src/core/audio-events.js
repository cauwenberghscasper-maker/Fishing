// Which event makes which sound (docs/MAKEOVER.md, docs/INTERFACES.md). Started once by audio.js.
import { events } from './events.js';
import { state } from './state.js';
import { onPlatformState } from '../portal/index.js';

export function wire(audio, score) {
  // The site decides too: sound only while it allows it, silence while it pauses us (an ad, a hidden tab).
  onPlatformState((p) => { audio.setEnabled(p?.audio !== false, 'site'); audio.setPaused(Boolean(p?.paused), 'site'); });

  const on = (name, fn) => events.on(name, (e) => { try { fn(e || {}); } catch (err) { console.warn('[audio]', name, err); } });
  let booted = false;
  let stinger = 0;
  on('game:ready', () => { booted = true; });
  on('ui:modal', (e) => score.menu(e.open));

  // cast and bite
  on('aim:end', (e) => { if (!e.cancelled) audio.cast(); });
  on('cast:land', () => audio.plop());
  on('bite', () => audio.bite());
  on('hook:result', (e) => { if (e.success) audio.hook(); });
  // the fight: the music follows, and the line can be heard straining
  on('fight:start', () => score.fight(1));
  on('fight:update', (e) => { score.alive(); audio.strain(e.tension ?? 0); });
  on('monster:tease', () => { audio.lurk(); });
  // the chain
  on('chain:choice', (e) => { score.alive(); audio.lurk(); audio.heartbeat(true, e.seconds ?? 3); });
  on('chain:choice-end', () => audio.heartbeat(false));
  on('chain:strike', (e) => { audio.heartbeat(false); score.fight(e.count ?? 2); audio.chomp(e.count, e.monster); });
  on('chain:lost', (e) => {
    audio.heartbeat(false); audio.snap();
    if (!e.canSave) score.calm();                  // with an ad on offer the music holds its breath
  });
  on('chain:save', () => { score.alive(); audio.hook(); });
  for (const name of ['chain:giveup', 'chain:over', 'reveal:closed', 'fish:lost']) on(name, () => { audio.heartbeat(false); score.calm(); });
  on('fish:caught', (e) => { if (!e.chain) score.calm(); });
  on('chain:haul', () => { audio.heartbeat(false); score.calm(); });
  // the rarity show: shorter from the second time on, as the picture is; a tap jumps to the bang
  const seen = new Set();
  on('rarity:show', (e) => {
    const n = Math.max(0, Math.min(4, e.level | 0)), short = seen.has(n) || state.settings?.calm;
    seen.add(n);
    const sec = [0.1, 0.35, 0.7, 1.2, 2.6][n] * (short ? 0.5 : 1);
    score.calm();
    audio.rarityUp(n, sec);
    clearTimeout(stinger);
    stinger = setTimeout(() => audio.mutation(e.variant), 1000 * (sec + 0.35));
  });
  on('rarity:skip', () => { clearTimeout(stinger); audio.raritySkip(); });
  on('tide:changed', (e) => { if (!e.initial) audio.newTide(); });
  // money and building
  on('coins:changed', (e) => {
    if (!booted) return;
    if (e.delta > 0) audio.coinsUp(Math.min(9, 3 + Math.floor(Math.log10(e.delta + 1) * 1.5)));
    else if (e.delta < 0) audio.buy();
  });
  on('build:placed', () => audio.built());
  on('island:grown', () => audio.splash(1.8));

  // Every button of the interface clicks; the fishing controls have their own sounds.
  document.addEventListener('click', (e) => {
    const b = e.target?.closest?.('button, .btn, [role="button"]');
    if (b && !b.disabled && !b.closest('#hud-fishing')) audio.button();
  }, { capture: true, passive: true });
}
