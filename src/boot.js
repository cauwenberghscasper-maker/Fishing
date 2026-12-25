// Boot wiring only. Order: data, save, economy, UI, world, effects (docs/INTERFACES.md). src/main.js runs this after the site is ready.
import { events } from './core/events.js';
import { state } from './core/state.js';
import { loadData } from './economy/data.js';
import { loadProfile } from './save/profile.js';
import { startEconomy } from './economy/index.js';
import { startUI } from './ui/app.js';
import { startWorld } from './world/game.js';
import { startVfx } from './vfx/index.js';
import { startNet } from './net/index.js';
import { breakAd, canReward, gameReady, loadProgress, rewarded } from './portal/index.js';
import { wirePortal } from './portal/wire.js';

/** Two drawn frames, or 1.5 s where the page is still hidden and gets no frames (Wavedash shows it only after game_ready). */
const drawn = () => new Promise((done) => {
  requestAnimationFrame(() => requestAnimationFrame(done));
  setTimeout(done, 1500);
});

export async function boot() {
  loadProgress(10);
  await loadData(state);
  if (state.dataIncomplete) throw new Error(`game data did not load: ${state.dataIncomplete}`);
  loadProgress(25);
  await loadProfile(state, events);
  loadProgress(30);
  startEconomy({ state, events });
  wirePortal(events, state);
  await startUI({ root: document.getElementById('ui'), state, events });
  loadProgress(45);
  await startWorld({ canvas: document.getElementById('game'), state, events });
  loadProgress(90);
  await startVfx({ state, events });
  await startNet({ state, events });
  window.__game = { state, events };
  if (__TEST_BUILD__) window.__portalAds = { breakAd, canReward, rewarded }; // tools/portal-test.mjs
  events.emit('game:ready', {});
  await drawn();
  for (let i = 0; i < 30 && document.getElementById('loader'); i++) await new Promise((r) => setTimeout(r, 50));   // step 6: never while our own loading screen is up
  gameReady();
  window.__gameReady = true;
}
