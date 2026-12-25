// Game events -> the site: when play starts and stops, and a few numbers that show where players leave.
import { gameplayStart, gameplayStop, track } from './bridge.js';
import { breakAd, chainLost } from './ads.js';

export function wirePortal(events, state) {
  const t0 = performance.now(), done = new Set();
  const once = (name, data) => { if (done.has(name)) return; done.add(name); track(name, { seconds: Math.round((performance.now() - t0) / 1000), ...data }); };

  // play = the player has control: from the first touch, except while a menu is open
  let menu = false, touched = false;
  const play = () => { if (touched && !menu) gameplayStart(); else gameplayStop(); };
  const touch = () => { touched = true; removeEventListener('pointerdown', touch, true); removeEventListener('keydown', touch, true); setTimeout(play); };
  addEventListener('pointerdown', touch, true);
  addEventListener('keydown', touch, true);
  events.on('ui:modal', ({ open } = {}) => { menu = !!open; play(); });

  // the first minute, step by step
  events.on('cast:land', () => once('first_cast'));
  events.on('fish:caught', ({ fishId } = {}) => once('first_fish', { fish: fishId }));
  events.on('chain:choice', () => once('first_choice'));
  events.on('coins:changed', ({ delta } = {}) => { if (delta < 0) once('first_buy', { price: -delta }); });
  events.on('chain:strike', ({ count, monster } = {}) => { once('first_double', { count }); if (monster) once('first_monster', { count }); });

  // the chain itself
  events.on('chain:choice-end', ({ left } = {}) => track('chain_choice', { left_out: !!left }));
  events.on('chain:haul', ({ count, mult, total } = {}) => track('chain_haul', { count, mult, total }));
  events.on('chain:lost', ({ count, value, canSave } = {}) => { chainLost(canSave); track('chain_lost', { count, value, can_save: !!canSave }); });
  events.on('chain:save', () => track('chain_saved'));
  events.on('reveal:closed', () => { const m = state?.world?.mode ?? 'explore'; if (m === 'explore' || m === 'menu' || m === 'catch') breakAd('after_haul'); });   // the one natural pause: fish on deck, nothing on the line
}
