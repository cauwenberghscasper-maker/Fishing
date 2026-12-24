// The line snapped. If the chain can be saved: what was on it, one rewarded button, one plain way out.
// If not: a small card that never blocks (lostCard).
import { h, ico, fill, fmt, money } from '../dom.js';
import { Plate } from '../kit.js';
import { sfx } from '../sfx.js';
import { buildLine } from '../lineup.js';
import { adLabel } from './haul.js';
import { rewarded } from '../../portal/index.js';

const listOf = (lost) => (lost.fish ?? []).map((f) => (typeof f === 'string' ? { fishId: f, variant: 'basic' } : f)).filter((f) => f?.fishId);

export function lostScreen(ctx, lost) {
  const { state, ui, events } = ctx;
  const fish = listOf(lost);
  const stage = h('div.lost__stage');
  let busy = false, answered = false;
  const save = Plate(adLabel('Save the chain'), async () => {
    if (busy || answered) return;
    busy = true;
    root.classList.add('is-busy');
    const ok = await rewarded('save_chain');
    busy = false;
    root.classList.remove('is-busy');
    if (ok) { ui.ads?.shown(); answer('chain:save'); } else { save.remove(); note.hidden = false; }
  }, { kind: 'glow', label: 'Watch an ad to save the chain' });
  const note = h('p.lost__note', { hidden: true }, 'No ad right now');
  const leave = h('button.lost__leave', { type: 'button', on: { click: () => answer('chain:giveup') } }, 'Let it go');
  const root = h('section.lost', { role: 'dialog', 'aria-modal': 'true', 'aria-label': `The line snapped. ${fmt(lost.value ?? 0)} coins on it` },
    h('h2.lost__title', 'Snap!'), stage,
    h('footer.lost__panel', lost.value ? h('div.lost__value', money(lost.value)) : null, note, save, leave));

  function answer(name) {
    if (answered) return;
    answered = true;
    if (name === 'chain:save') sfx.fanfare(true);
    ui.close(view);
    events.emit(name, {});
  }
  function layout() {
    if (!fish.length) return;
    const across = window.innerWidth > window.innerHeight;
    const line = buildLine(state, fish, { up: !across });
    line.nodes.forEach((n) => n.classList.add('is-in', 'is-still'));
    fill(stage, line.rig);
    const c = line.camera(fish.length - 1, { width: stage.clientWidth, height: stage.clientHeight, max: 1.9, lead: 0.2 });
    line.rig.style.transform = `translate(${c.x}px, ${c.y}px) scale(${c.scale})`;
  }
  const view = {
    id: 'lost', el: root, layerClass: 'is-lost',
    onOpen() { layout(); window.addEventListener('resize', layout); sfx.thud(); navigator.vibrate?.([60, 40, 90]); },
    onClose() { window.removeEventListener('resize', layout); if (!answered) { answered = true; events.emit('chain:giveup', {}); } },
    dismiss: () => { if (!busy) answer('chain:giveup'); },
  };
  return view;
}

/** Nothing to save: one line of text that is gone in 1.6 s. */
export function lostCard(lost, host) {
  const n = lost.count ?? 1;
  const card = h('div.catchcard.catchcard--lost', { role: 'status' }, ico('crack'), h('div.catchcard__text', h('b', n > 1 ? 'The chain broke' : 'It got away')));
  host.replaceChildren(card);
  setTimeout(() => card.classList.add('is-leaving'), 1350);
  setTimeout(() => card.remove(), 1600);
}
