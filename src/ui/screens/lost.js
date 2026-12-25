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
  const save = Plate(adLabel('Watch ad: save it'), async () => {
    if (busy || answered) return;
    busy = true;
    events.emit('chain:saving', {});
    root.classList.add('is-busy');
    const ok = await rewarded('save_chain');
    busy = false;
    root.classList.remove('is-busy');
    if (ok) { answer('chain:save'); } else { save.remove(); note.hidden = false; }
  }, { kind: 'glow', label: 'Watch an ad to save the chain' });
  const note = h('p.lost__note', { hidden: true }, 'No ad right now');
  const leave = Plate('Let it go', () => { if (!busy) answer('chain:giveup'); }, { kind: 'paper' });
  const root = h('section.lost', { role: 'dialog', 'aria-modal': 'true', 'aria-label': `The line snapped. ${fmt(lost.value ?? 0)} coins on it` },
    h('h2.lost__title', 'Snap!'), stage,
    h('footer.lost__panel', lost.value ? h('div.lost__value', money(lost.value)) : null, note, h('div.lost__choice', save, leave)));

  // The thumb was still reeling when the line snapped: lifting it must not press "Let it go". Only a press that starts here counts.
  let armed = false;
  root.addEventListener('pointerdown', () => { armed = true; }, true);
  root.addEventListener('click', (e) => { if (!armed && e.detail) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);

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
  const offOver = events.on('chain:over', () => { if (!answered && !busy) { answered = true; ui.close(view); } });   // waited too long: nothing left to save
  const view = {
    id: 'lost', el: root, layerClass: 'is-lost',
    onOpen() { layout(); window.addEventListener('resize', layout); sfx.thud(); navigator.vibrate?.([60, 40, 90]); },
    onClose() { offOver?.(); window.removeEventListener('resize', layout); if (!answered) { answered = true; events.emit('chain:giveup', {}); } },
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
