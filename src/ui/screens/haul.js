// The haul (docs/MAKEOVER.md): the whole chain comes up in one line, each fish in the jaws of the next,
// the plain values add up fish by fish, then every factor slams in one by one and the total rolls up.
// The sum on screen is always exactly right: base x every factor shown = total. A tap skips to the end.
// A plain catch of one is a quick card that never blocks play (catchCard).
import { h, ico, fill, fmt, fmtKg, money, artImg } from '../dom.js';
import { fishPose, artPath } from '../../economy/data.js';
import { fullName } from '../../economy/rules.js';
import { formatFull, formatMult, formatOdds } from '../../economy/format.js';
import { Plate } from '../kit.js';
import { sfx } from '../sfx.js';
import { buildLine } from '../lineup.js';
import { poseOf, VARIANT_FILTER } from '../fish-poses.js';
import { coinRain, isCalm } from '../fx.js';
import { canReward, rewarded } from '../../portal/index.js';

const NAMES = { 1: 'What a fish!', 2: 'Double!', 3: 'Triple!', 4: 'Four in a line!', 5: 'Five in a line!' };
export const chainName = (n, monster = false) => (monster ? 'Monster chain!' : NAMES[n]) ?? `Chain of ${n}!`;
export const adLabel = (text, coins = null) => [ico('film'), h('span', text), coins ? money(coins) : null];

const KIND_WORD = { hold: 'Perfect pull', skill: 'Skill', chain: 'Chain', monster: 'Monster', power: 'Power' };
const SIZE_WORD = { big: 'Big', giant: 'Giant', colossal: 'Colossal' };
const wordOf = (state, f) => (f.kind === 'mutation' ? state.data.variants?.[f.id]?.name : f.kind === 'size' ? SIZE_WORD[f.id] : KIND_WORD[f.kind]) ?? f.id;
const colourOf = (state, f) => ({ hold: '#0fa58a', skill: '#0fa58a', chain: '#e2452c', monster: '#7d2fc0', size: '#1f8fd6', power: '#12977f' }[f.kind] ?? state.data.variants?.[f.id]?.accent ?? '#c98a12');

/** Does a catch of one deserve the big screen? Only when something multiplied it by 10 or more. */
export const isSpecial = (haul) => haul.count > 1 || haul.show >= 3 || haul.factors.filter((f) => f.kind !== 'power').reduce((a, f) => a * f.mult, 1) >= 10;

/** The one word worth stamping on a fish. */
function stampOf(f) {
  if (f.isNew) return ['new', 'New'];
  if (f.isRecord) return ['record', 'Record'];
  return null;
}
/** Total for the screen: every digit while they fit, K M B after that. */
const totalText = (n) => (n < 1e9 ? formatFull(n) : fmt(n));

export function haulReveal(ctx, haul, { onClosed }) {
  const { state, economy, ui } = ctx;
  const n = haul.fish.length;
  const across = () => window.innerWidth > window.innerHeight;
  let line = null, timers = [], step = -1, ready = false, closing = false, raf = 0, running = 0;

  const bg = h('div.haul__bg', artImg(artPath(state, 'screen.catch.driftwood_cove'), '', { alt: '' }));
  const stage = h('div.haul__stage');
  const title = h('h2.haul__title', chainName(haul.count, haul.factors.some((f) => f.kind === 'monster')));
  const totalEl = h('span.haul__total.t-num', '0');
  const total = h('div.haul__pay', ico('coin'), totalEl);
  const chips = haul.factors.map((f) => h('span.chip', { style: { '--chip': colourOf(state, f) } }, h('b.t-num', formatMult(f.mult)), h('span', wordOf(state, f))));
  const actions = h('div.haul__actions');
  const badges = h('div.haul__badges',
    haul.trophies ? h('span.haul__best.is-trophy', ico('rosette'), `Trophy! Power ${formatMult(haul.powerAfter)}`) : null,
    haul.chainRecord ? h('span.haul__best', ico('rosette'), 'Longest chain yet') : null);
  const rain = h('div.haul__rain', { 'aria-hidden': 'true' });
  const root = h(`section.haul.haul--${Math.min(5, n)}.haul--show${haul.show}${chips.length > 3 ? '.has-many' : ''}`, { role: 'dialog', 'aria-modal': 'true', 'aria-label': `${chainName(haul.count)} ${fmt(haul.total)} coins` },
    bg, h('div.haul__rays', { 'aria-hidden': 'true' }), stage, rain, title,
    h('footer.haul__panel', h('div.haul__score', h('div.haul__chips', chips), total, badges), actions));

  const at = (ms, fn) => timers.push(setTimeout(fn, ms));
  const kick = (hard = false) => { const c = hard ? 'is-kick-hard' : 'is-kick'; stage.classList.remove('is-kick', 'is-kick-hard'); void stage.offsetWidth; stage.classList.add(c); };

  function aim(i, instant = false) {
    const box = { width: stage.clientWidth, height: stage.clientHeight };
    const under = across() ? 0 : Math.max(0, title.offsetTop + title.offsetHeight - stage.offsetTop);   // the title's place stays free
    const c = line.camera(i, { ...box, lead: Math.min(0.4, Math.max(0.16, (under + 12) / box.height)) });
    line.rig.style.transition = instant ? 'none' : '';
    line.rig.style.transform = `translate(${c.x}px, ${c.y}px) scale(${c.scale})`;
    line.rig.style.setProperty('--inv', String(1 / c.scale));
    // tags sit beside their fish, left and right in turn, never off the screen
    const spots = [];
    line.tags.forEach((tag, k) => {
      const s = line.tagSpot(k);
      const side = k % 2 ? -1 : 1;
      const room = (across() ? box.height : box.width) / 2;
      const off = Math.min(s.half * c.scale + 24, room - (across() ? 34 : 62)) / c.scale;
      spots.push({ tag, side, x: c.x + (s.x + (across() ? 0 : side * off)) * c.scale, y: c.y + (s.y + (across() ? side * off : 0)) * c.scale });
    });
    // from the biggest up: inside the stage and clear of the tag below it on the same side
    for (const side of [1, -1]) {
      let floor = (across() ? box.width : box.height) - (across() ? 60 : 36);
      const mine = spots.filter((s) => s.side === side);
      for (const t of [...mine].reverse()) {
        if (across()) { t.x = Math.max(60, Math.min(floor, t.x)); t.y = Math.max(58, Math.min(box.height - 34, t.y)); } else { t.y = Math.min(floor, t.y); t.x = Math.max(56, Math.min(box.width - 56, t.x)); floor = t.y - 74; }
      }
      if (!across()) { let ceil = under + 44; for (const t of mine) { t.y = Math.max(ceil, t.y); ceil = t.y + 62; } }
    }
    for (const t of spots) { t.tag.style.left = `${(t.x - c.x) / c.scale}px`; t.tag.style.top = `${(t.y - c.y) / c.scale}px`; }
  }

  function layout() {
    const was = step;
    root.classList.toggle('is-across', across());
    line = buildLine(state, haul.fish, { up: !across() });
    line.tags = haul.fish.map((f) => {
      const st = stampOf(f);
      return h('div.haul__tag', h('span.haul__coins.t-num', `+${fmt(f.value)}`), f.odds >= 20 ? h('span.haul__odds', formatOdds(f.odds)) : null, st ? h(`span.haul__stamp.is-${st[0]}`, st[1]) : null);
    });
    line.rig.append(...line.tags);
    fill(stage, line.rig);
    for (let k = 0; k <= was; k++) { line.nodes[k].classList.add('is-in', 'is-still'); line.tags[k].classList.add('is-in'); }
    aim(Math.max(0, was), true);
  }

  /** Roll the number from where it is to `to`. Big jumps roll through every size on the way (K, M, B). */
  function roll(to, ms) {
    const from = Math.max(1, running), t0 = performance.now(), jump = to / from > 50;
    running = to;
    cancelAnimationFrame(raf);
    const tick = (t) => {
      const k = Math.max(0, Math.min(1, (t - t0) / ms)), e = 1 - Math.pow(1 - k, 2.4);
      const v = k === 1 ? to : jump ? from * Math.pow(to / from, e) : from + (to - from) * e;
      setTotal(v);
      sfx.count(k);
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
  }
  function setTotal(v) {
    const text = totalText(v);
    totalEl.textContent = text;
    total.style.setProperty('--fit', String(Math.min(1, 7.2 / text.length)));
  }
  const pop = () => { total.classList.remove('is-pop'); void total.offsetWidth; total.classList.add('is-pop'); };

  function bite(i) {
    step = i;
    aim(i, i === 0);
    line.nodes[i].classList.add('is-in');
    line.tags[i].classList.add('is-in');
    kick();
    if (i) sfx.chomp(); else sfx.splash();
    navigator.vibrate?.(15 + i * 12);
    roll(haul.fish.slice(0, i + 1).reduce((a, f) => a + f.value, 0), 240);
    pop();
  }

  function slam(i) {
    root.classList.add('is-mult');
    chips[i].classList.add('is-in');
    const now = haul.factors.slice(0, i + 1).reduce((a, f) => a * f.mult, haul.base);
    roll(Math.round(now), haul.factors[i].mult >= 50 ? 620 : 300);
    pop();
    kick(haul.factors[i].mult >= 10);
    sfx.slam(i);
    navigator.vibrate?.(30 + Math.min(60, haul.factors[i].mult));
    if (haul.factors[i].mult >= 10) coinRain(rain, 10);
  }

  /** Everything on screen, buttons in. Also where a tap during the show jumps to. */
  function finish(skipped = false) {
    if (ready) return;
    ready = true;
    timers.forEach(clearTimeout); timers = [];
    cancelAnimationFrame(raf);
    for (let k = step + 1; k < n; k++) { line.nodes[k].classList.add('is-in', 'is-still'); line.tags[k].classList.add('is-in'); }
    step = n - 1;
    aim(step);
    chips.forEach((c) => c.classList.add('is-in', ...(skipped ? ['is-still'] : [])));
    running = haul.total;
    setTotal(haul.total);
    root.classList.add('is-mult', 'is-ready');
    sfx.fanfare(haul.show >= 2 || n >= 3);
    coinRain(rain, 12 + haul.show * 14);
    if (!isCalm()) sfx.rain(0.8 + haul.show * 0.4);
    if (haul.trophies) sfx.pop();
    buttons();
    if (step >= 0) aim(step);   // the multipliers and buttons took their room: the line moves up into what is left
  }

  function buttons() {
    const go = Plate(h('span', 'Fish on!'), () => leave(haul.total), { kind: 'brass', label: 'Go on fishing' });
    go.classList.add('haul__go');
    let double = null;
    if (canReward('double_haul')) {
      double = Plate([ico('film'), h('span', 'Watch ad'), h('b.t-num', '×2')], async () => {
        if (closing) return;
        closing = true;
        root.classList.add('is-busy');
        const ok = await rewarded('double_haul');
        root.classList.remove('is-busy');
        closing = false;
        double.remove();
        if (!ok) return;
        economy.grantTreasure({ coins: haul.total });
        haul.total *= 2;
        const chip = h('span.chip.is-in', { style: { '--chip': '#12977f' } }, h('b.t-num', '×2'), h('span', 'Bonus'));
        root.querySelector('.haul__chips').append(chip);
        roll(haul.total, 600); pop(); kick(true);
        sfx.fanfare(true); coinRain(rain, 40);
      }, { kind: 'glow', label: 'Watch an ad to double it' });
      double.classList.add('haul__double');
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

  const onResize = () => layout();
  const view = {
    id: 'haul',
    el: root,
    layerClass: 'is-haul',
    onOpen() {
      layout();
      window.addEventListener('resize', onResize);
      const beat = n > 3 ? 400 : 460, first = 80 + n * beat + 60;
      // many factors go faster, so the whole show stays under about five seconds
      const gap = Math.max(260, Math.min(520, 2600 / Math.max(1, chips.length)));
      haul.fish.forEach((_, i) => at(80 + i * beat, () => bite(i)));
      chips.forEach((_, i) => at(first + i * gap, () => slam(i)));
      at(first + chips.length * gap + (isCalm() ? 60 : 260), () => finish());
    },
    onClose() { timers.forEach(clearTimeout); cancelAnimationFrame(raf); window.removeEventListener('resize', onResize); },
    dismiss() { if (!ready) finish(true); else if (!closing) leave(haul.total); },
  };
  root.addEventListener('pointerdown', (e) => { if (!ready && !e.target.closest('button')) finish(true); });
  return view;
}

/** A single fish: a paper tag slides in with the fish on it, pays, and is gone in 1.4 s. Never blocks. */
export function catchCard(ctx, haul, host, { onClosed }) {
  const { state, economy, ui } = ctx;
  const f = haul.fish[0];
  const p = poseOf(f.fishId);
  const st = stampOf(f);
  const img = artImg(fishPose(state, f.fishId, 'rest'), 'catchcard__fish', { alt: '' });
  if (img) { if (VARIANT_FILTER[f.variant]) img.style.filter = VARIANT_FILTER[f.variant]; if (p.mx < p.tx) img.style.setProperty('--flip', '-1'); }
  const pay = h('span.catchcard__pay', ico('coin'), h('span.t-num', `+${fmt(haul.total)}`));
  const chips = haul.factors.filter((x) => x.kind !== 'power').map((x) => h('span.chip.chip--small.is-in', { style: { '--chip': colourOf(state, x) } }, h('b.t-num', formatMult(x.mult)), h('span', wordOf(state, x))));
  const card = h('div.catchcard', { role: 'status' },
    img, h('div.catchcard__text', h('b', fullName(state.data.fish?.[f.fishId]?.name ?? 'Fish', economy.variant(f.variant))), chips.length ? h('div.catchcard__chips', chips) : h('span.t-num', fmtKg(f.weight))), pay,
    st ? h(`span.haul__stamp.is-${st[0]}`, st[1]) : null);
  host.replaceChildren(card);
  sfx.splash();
  if (st || chips.length) setTimeout(() => sfx.stamp(), 220);
  const slow = st || chips.length ? 450 : 0;
  setTimeout(() => ui.flyCoins(pay.getBoundingClientRect(), haul.total), 380);
  setTimeout(() => card.classList.add('is-leaving'), 1100 + slow);
  setTimeout(() => { card.remove(); onClosed?.(); }, 1330 + slow);
  if (haul.trophies) setTimeout(() => ui.stamp('Trophy!'), 700);
}
