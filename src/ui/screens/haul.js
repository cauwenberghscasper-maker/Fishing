// The haul (docs/MAKEOVER.md): the whole chain comes up in one line, each fish in the jaws of the next,
// the numbers count fish by fish, the multiplier slams in, the coins fly. One big button to go on.
// A haul of one is a quick card that never blocks play (catchCard).
import { h, ico, fill, fmt, fmtKg, money, artImg } from '../dom.js';
import { fishPose, artPath } from '../../economy/data.js';
import { fullName } from '../../economy/rules.js';
import { Plate } from '../kit.js';
import { sfx } from '../sfx.js';
import { buildLine } from '../lineup.js';
import { poseOf, VARIANT_FILTER } from '../fish-poses.js';
import { canReward, rewarded } from '../../portal/index.js';

const NAMES = { 2: 'Double!', 3: 'Triple!', 4: 'Four in a line!', 5: 'Monster chain!' };
export const chainName = (n) => NAMES[n] ?? `Chain of ${n}!`;

export const adLabel = (text, coins = null) => [ico('film'), h('span', text), coins ? money(coins) : null];

/** The one word worth stamping on a fish: a new species beats a record beats a new variant. */
function stampOf(f) {
  if (f.isNew) return ['new', 'New'];
  if (f.isRecord) return ['record', 'Record'];
  if (f.isNewVariant && f.variant !== 'basic') return ['new', 'Rare'];
  return null;
}

export function haulReveal(ctx, haul, { onClosed }) {
  const { state, economy, ui } = ctx;
  const n = haul.fish.length;
  const across = () => window.innerWidth > window.innerHeight;
  let line = null, timers = [], step = -1, ready = false, closing = false, raf = 0;

  const bg = h('div.haul__bg');
  const sea = artImg(artPath(state, 'screen.catch.driftwood_cove'), '', { alt: '' });
  if (sea) bg.append(sea);
  const stage = h('div.haul__stage');
  const title = h('h2.haul__title', chainName(haul.count));
  const sumEl = h('span.t-num', '0');
  const multEl = h('span.haul__mult.t-num', `×${haul.mult}`);
  const totalEl = h('span.haul__total.t-num', '0');
  const sums = h('div.haul__sums', h('span.haul__sum', ico('coin'), sumEl), multEl);
  const total = h('div.haul__pay', ico('coin'), totalEl);
  const actions = h('div.haul__actions');
  const extra = haul.chainRecord ? h('div.haul__best', ico('rosette'), 'Longest chain yet') : null;
  const root = h(`section.haul.haul--${Math.min(5, n)}`, { role: 'dialog', 'aria-modal': 'true', 'aria-label': `${chainName(haul.count)} ${fmt(haul.total)} coins` },
    bg, h('div.haul__rays', { 'aria-hidden': 'true' }), stage, title,
    h('footer.haul__panel', h('div.haul__score', sums, total, extra), actions));

  const at = (ms, fn) => timers.push(setTimeout(fn, ms));
  const kick = () => { stage.classList.remove('is-kick'); void stage.offsetWidth; stage.classList.add('is-kick'); };

  function aim(i, instant = false) {
    const box = { width: stage.clientWidth, height: stage.clientHeight };
    const c = line.camera(i, box);
    line.rig.style.transition = instant ? 'none' : '';
    line.rig.style.transform = `translate(${c.x}px, ${c.y}px) scale(${c.scale})`;
    line.rig.style.setProperty('--inv', String(1 / c.scale));
    // tags sit beside their fish, left and right in turn, never off the screen
    line.tags.forEach((tag, k) => {
      const s = line.tagSpot(k);
      const side = k % 2 ? -1 : 1;
      const room = (across() ? box.height : box.width) / 2;
      const off = Math.min(s.half * c.scale + 26, room - (across() ? 30 : 58)) / c.scale;
      tag.style.left = `${s.x + (across() ? 0 : side * off)}px`;
      tag.style.top = `${s.y + (across() ? side * off : 0)}px`;
    });
  }

  function layout() {
    const was = step;
    line = buildLine(state, haul.fish, { up: !across() });
    root.classList.toggle('is-across', across());
    line.tags = haul.fish.map((f) => {
      const st = stampOf(f);
      return h('div.haul__tag', h('span.t-num', fmt(f.value)), st ? h(`span.haul__stamp.is-${st[0]}`, st[1]) : null);
    });
    line.rig.append(...line.tags);
    fill(stage, line.rig);
    for (let k = 0; k <= was; k++) { line.nodes[k].classList.add('is-in', 'is-still'); line.tags[k].classList.add('is-in'); }
    aim(Math.max(0, was), true);
  }

  function count(el, to, ms, from = 0) {
    const t0 = performance.now();
    cancelAnimationFrame(raf);
    const tick = (t) => {
      const k = Math.min(1, (t - t0) / ms);
      el.textContent = fmt(from + (to - from) * (1 - Math.pow(1 - k, 3)));
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
  }

  let sum = 0;
  function bite(i) {
    step = i;
    aim(i, i === 0);
    line.nodes[i].classList.add('is-in');
    line.tags[i].classList.add('is-in');
    kick();
    if (i) sfx.chomp(); else sfx.splash();
    navigator.vibrate?.(15 + i * 12);
    const next = sum + haul.fish[i].value;
    count(sumEl, next, 260, sum);
    sum = next;
    sfx.tick();
  }

  function slam() {
    root.classList.add('is-mult');
    kick();
    sfx.thud();
    navigator.vibrate?.(40);
    at(260, () => { root.classList.add('is-total'); count(totalEl, haul.total, 520); sfx.coin(); sfx.coin(0.12); sfx.coin(0.24); });
    at(700, () => { sfx.fanfare(n >= 3); finish(); });
  }

  /** Everything on screen, buttons in. Also where a tap during the show jumps to. */
  function finish() {
    if (ready) return;
    ready = true;
    timers.forEach(clearTimeout); timers = [];
    cancelAnimationFrame(raf);
    for (let k = Math.max(0, step + 1); k < n; k++) { line.nodes[k].classList.add('is-in', 'is-still'); line.tags[k].classList.add('is-in'); }
    step = n - 1;
    aim(step);
    sumEl.textContent = fmt(haul.sum);
    totalEl.textContent = fmt(haul.total);
    root.classList.add('is-mult', 'is-total', 'is-ready');
    buttons();
  }

  function buttons() {
    const go = Plate(h('span', 'Fish on!'), () => leave(haul.total), { kind: 'brass', label: 'Go on fishing' });
    go.classList.add('haul__go');
    let double = null;
    if (canReward('double_haul')) {
      double = Plate(adLabel('Double', haul.total), async () => {
        if (closing) return;
        closing = true;
        root.classList.add('is-busy');
        const ok = await rewarded('double_haul');
        ui.ads?.shown();
        root.classList.remove('is-busy');
        closing = false;
        double.remove();
        if (!ok) return;
        economy.grantTreasure({ coins: haul.total });
        haul.total *= 2;
        count(totalEl, haul.total, 600, haul.total / 2);
        root.classList.add('is-doubled');
        kick(); sfx.fanfare(true);
      }, { kind: 'glow', label: `Watch an ad to double it: ${fmt(haul.total)} more coins` });
    }
    fill(actions, double, go);
    go.focus({ preventScroll: true });
  }

  function leave(coins) {
    if (closing) return;
    closing = true;
    const rect = totalEl.getBoundingClientRect();
    ui.close(view);
    ui.flyCoins(rect, coins);
    onClosed?.();
  }

  const onResize = () => { layout(); };
  const view = {
    id: 'haul',
    el: root,
    layerClass: 'is-haul',
    onOpen() {
      layout();
      window.addEventListener('resize', onResize);
      const beat = n > 3 ? 430 : 500;
      haul.fish.forEach((_, i) => at(120 + i * beat, () => bite(i)));
      at(120 + n * beat + 120, slam);
    },
    onClose() { timers.forEach(clearTimeout); cancelAnimationFrame(raf); window.removeEventListener('resize', onResize); },
    dismiss() { if (!ready) finish(); else if (!closing) leave(haul.total); },
  };
  root.addEventListener('pointerdown', (e) => { if (!ready && !e.target.closest('button')) finish(); });
  return view;
}

/** A single fish: a paper tag slides in with the fish on it, pays, and is gone in 1.4 s. Never blocks. */
export function catchCard(ctx, haul, host, { onClosed }) {
  const { state, economy, ui } = ctx;
  const f = haul.fish[0];
  const v = economy.variant(f.variant);
  const p = poseOf(f.fishId);
  const st = stampOf(f);
  const img = artImg(fishPose(state, f.fishId, 'rest'), 'catchcard__fish', { alt: '' });
  if (img) { if (VARIANT_FILTER[f.variant]) img.style.filter = VARIANT_FILTER[f.variant]; if (p.mx < p.tx) img.style.setProperty('--flip', '-1'); }
  const pay = h('span.catchcard__pay', ico('coin'), h('span.t-num', `+${fmt(haul.total)}`));
  const card = h('div.catchcard', { role: 'status' },
    img, h('div.catchcard__text', h('b', fullName(state.data.fish?.[f.fishId]?.name ?? 'Fish', v)), h('span.t-num', fmtKg(f.weight))), pay,
    st ? h(`span.haul__stamp.is-${st[0]}`, st[1]) : null);
  host.replaceChildren(card);
  sfx.splash();
  if (st) setTimeout(() => sfx.thud(), 240);
  const slow = st ? 500 : 0;
  setTimeout(() => ui.flyCoins(pay.getBoundingClientRect(), haul.total), 420);
  setTimeout(() => card.classList.add('is-leaving'), 1150 + slow);
  setTimeout(() => { card.remove(); onClosed?.(); }, 1380 + slow);
  return card;
}
