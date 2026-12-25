// The UI: heads-up display, one modal at a time, and the screens. Boot order and events: docs/INTERFACES.md
// and docs/MAKEOVER.md. The fishing agent owns #hud-fishing.
import './theme.css';
import './ui.css';
import './kit.css';
import './hud.css';
import './haul.css';
import './places.css';
import './treasure.css';
import './chunky.css';
import { h, artImg } from './dom.js';
import { economy } from '../economy/index.js';
import { getCount, setCount } from '../economy/counters.js';
import { applyCalm } from './fx.js';
import * as portal from '../portal/index.js';
import { applySound } from './sfx.js';
import { createHud } from './hud.js';
import { createHints } from './hints.js';
import { haulReveal, catchCard, isSpecial } from './screens/haul.js';
import { lostScreen, lostCard } from './screens/lost.js';
import { treasureChest } from './screens/treasure.js';
import { shopSheet } from './screens/shop.js';
import { rodCard } from './screens/rod-card.js';
import { fishPose } from '../economy/data.js';
import { travelSheet } from './screens/travel.js';
import { logbookSheet } from './screens/logbook.js';
import { settingsSheet } from './screens/settings.js';
import { newTideScreen } from './screens/new-tide.js';
import { tideBoard, welcomeCard } from './screens/tide.js';

export async function startUI({ root, state, events }) {
  const ctx = { state, events, economy, portal, ui: null };
  const soundOn = () => state.profile?.settings?.sound !== false;
  applySound(soundOn());
  events.on('settings:changed', () => applySound(soundOn()));
  applyCalm(state, events);

  const hudLayer = h('div.ui-layer.hud-layer');
  const modalHost = h('div.ui-layer.modal-host');
  root.prepend(hudLayer);
  root.append(modalHost);

  // ------------------------------------------------------------ toasts
  const toasts = h('div.toasts', { 'aria-live': 'polite' });
  function toast(content, kind = '', { art = null, ms = 2200 } = {}) {
    const t = h(`div.toast${kind ? '.toast--' + kind : ''}`);
    const img = artImg(art, 'toast__emblem', { alt: '' });
    if (img) t.append(img);
    t.append(...[content].flat());
    toasts.append(t);
    while (toasts.children.length > 2) toasts.firstChild.remove();
    setTimeout(() => { t.classList.add('is-leaving'); setTimeout(() => t.remove(), 280); }, ms);
  }
  /** A word slammed on the screen for a moment ("Yours!"). */
  function stamp(text) {
    const s = h('div.bigstamp', { 'aria-live': 'polite' }, text);
    root.append(s);
    setTimeout(() => s.remove(), 900);
  }

  // ------------------------------------------------------------ one modal at a time
  let current = null;
  const queue = [];
  function mount(view) {
    current = view;
    const layer = h(`div.modal-layer${view.layerClass ? '.' + view.layerClass : ''}`, { on: { click: (e) => { if (e.target === layer) dismiss(); } } }, view.el);
    view.layer = layer;
    modalHost.replaceChildren(layer);
    modalHost.style.pointerEvents = 'auto';
    view.el.setAttribute('tabindex', '-1');
    view.el.focus({ preventScroll: true });
    view.onOpen?.();
  }
  function open(view, { queued = false } = {}) {
    if (current && queued) { queue.push(view); return; }
    const wasOpen = !!current;
    if (current) current.onClose?.();
    mount(view);
    if (!wasOpen) events.emit('ui:modal', { open: true, id: view.id });
  }
  /** Close the open screen. With `view`, only if that view is still the open one. */
  function close(view) {
    if (!current) return;
    if (view && typeof view === 'object' && 'el' in view && view !== current) return;
    const gone = current;
    current = null;
    gone.onClose?.();
    modalHost.replaceChildren();
    modalHost.style.pointerEvents = '';
    if (queue.length) { mount(queue.shift()); return; }
    events.emit('ui:modal', { open: false });
    hud.refresh();
  }
  function dismiss() {
    if (!current) return;
    if (current.dismiss) current.dismiss();
    else close();
  }

  const ui = ctx.ui = {
    toast, stamp, open, close,
    get current() { return current; },
    openShop: (opts) => open(shopSheet(ctx, opts)),
    openTravel: () => open(travelSheet(ctx)),
    openLogbook: () => open(logbookSheet(ctx)),
    openSettings: () => open(settingsSheet(ctx)),
    openTide: () => open(tideBoard(ctx)),
    openNewTide: () => open(newTideScreen(ctx)),
    flyCoins: (rect, n) => hud.flyCoins(rect, n),
    holdCoins: () => hud.hold(),
  };
  const hud = createHud({ state, events, economy, ui });
  hudLayer.append(hud.el, toasts);
  createHints({ state, economy, ui, hud, root: hudLayer.parentElement });
  if (state.test) hudLayer.append(h('div.test-ribbon', 'Test mode'));
  events.on('coins:changed', () => current?.refresh?.());
  events.on('profile:changed', () => current?.refresh?.());

  // ------------------------------------------------------------ the haul
  // The game site decides itself about a break after reveal:closed (src/portal/wire.js).
  events.on('haul:landed', (haul) => {
    hud.hold();
    const closed = { onClosed: () => events.emit('reveal:closed', { count: haul.count }) };
    if (isSpecial(haul)) open(haulReveal(ctx, haul, closed), { queued: true });
    else catchCard(ctx, haul, hud.cards, closed);
  });

  // The pictures for the haul screen come in during the fight, not when they are needed.
  const early = new Map();
  for (const name of ['chain:hunter', 'hook:result']) events.on(name, ({ fishId } = {}) => { if (!fishId || early.has(fishId)) return; const i = new Image(); i.src = fishPose(state, fishId, 'rest'); early.set(fishId, i); });

  // ------------------------------------------------------------ too strong for this rod
  let rodGone = null;
  events.on('rod:needed', (rod) => { rodGone?.(); rodGone = rodCard(ctx, rod, hud.cards); });
  events.on('aim:start', () => { rodGone?.(); rodGone = null; });

  // ------------------------------------------------------------ the chain is lost
  events.on('chain:lost', (lost = {}) => {
    setCount(state.profile, 'lost', getCount(state.profile, 'lost') + 1);
    hud.refresh();
    // canSave already means: an ad is there (fishing asks the portal before it sends this)
    if (lost.canSave) open(lostScreen(ctx, lost));
    else lostCard(lost, hud.cards);
  });

  // ------------------------------------------------------------ everything else that opens by itself
  events.on('treasure:open', ({ tier = 'wood' } = {}) => open(treasureChest(ctx, { tier, onDone: () => events.emit('treasure:closed', { tier }) }), { queued: true }));
  events.on('goal:ready', () => toast('Goal reached!', 'glow'));
  const welcome = () => {
    if (!state.profile.pendingOffline) return;
    if (current?.id === 'offline') current.refresh?.();
    else if (!queue.some((v) => v.id === 'offline')) open(welcomeCard(ctx), { queued: true });
  };
  events.on('offline:ready', welcome);
  events.once('game:ready', () => { window.__loader?.done(); setTimeout(welcome, 700); });

  window.__ui = ui;   // debug hook next to window.__game (tests open screens with it)
  ui.ctx = ctx;
  return ui;
}
