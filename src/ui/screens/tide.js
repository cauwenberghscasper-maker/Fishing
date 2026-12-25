// The tide board: three things to come back for, each read in one glance. Today's goal, the seven shells
// of the week, the tide chest. And the welcome card that greets a returning player with what was earned.
import { h, ico, fill, fmt, money, artImg } from '../dom.js';
import { artPath } from '../../economy/data.js';
import { Place, Plate } from '../kit.js';
import { sfx } from '../sfx.js';
import { adLabel } from './haul.js';
import { treasureChest } from './treasure.js';
import { canReward, rewarded } from '../../portal/index.js';

const chestImg = (tier) => h('img', { src: `art/ui/chest_${tier}.webp`, alt: `${tier} chest`, draggable: 'false' });

/** Seven shells; today's glows and is the button that claims it. */
export function weekRow(ctx, onClaim) {
  const s = ctx.economy.streak();
  return h('ol.week', { 'aria-label': `Day ${s.day} of 7` }, s.days.map((d) => {
    const face = [h('span.week__day', `Day ${d.day}`), h('span.week__prize', d.state === 'done' ? ico('check') : d.chest ? chestImg(d.chest) : ico('coin')), h('span.week__coins.t-num', fmt(d.coins))];
    const cls = `is-${d.state}`;
    return h(`li.week__cell.${cls}`, d.state === 'today' && onClaim ? h('button', { type: 'button', 'aria-label': `Claim day ${d.day}: ${fmt(d.coins)} coins`, on: { click: (e) => onClaim(e.currentTarget) } }, face) : h('span', face));
  }));
}

const mmss = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

export function tideBoard(ctx) {
  const { state, economy, ui } = ctx;
  const place = Place({ id: 'tide', art: artPath(state, 'screen.harbour'), sign: 'Today', onClose: () => ui.close() });
  let timer = 0;

  function claimDay(btn) {
    const rect = btn.getBoundingClientRect();
    ui.holdCoins();
    const r = economy.claimStreak();
    ui.flyCoins(rect, r?.coins ?? 0);
    sfx.fanfare(!!r?.chest);
    if (r?.chest) setTimeout(() => ui.open(treasureChest(ctx, { tier: r.chest })), 650);
  }
  function goalRow() {
    const g = economy.goal();
    const share = Math.min(1, g.progress / g.target);
    const label = g.kind === 3 ? [`${g.text} `, money(g.target)] : g.text;
    return h(`section.board.board--goal${g.claimed ? '.is-done' : g.ready ? '.is-ready' : ''}`,
      h('h3', 'Goal'),
      h('div.board__goal', label),
      h('div.bar', { style: { '--v': share }, role: 'meter', 'aria-valuenow': g.progress, 'aria-valuemax': g.target, 'aria-label': 'Progress' }, h('span.t-num', g.claimed ? 'Done' : `${fmt(g.progress)} / ${fmt(g.target)}`)),
      g.claimed ? tick() : g.ready
        ? Plate([ico('hand'), money(g.reward)], (e) => { const rect = e.currentTarget.getBoundingClientRect(); ui.holdCoins(); const r = economy.claimGoal(); ui.flyCoins(rect, r?.coins ?? 0); sfx.fanfare(true); })
        : h('span.board__prize', money(g.reward)));
  }
  /** Same rule on every paper: a gold button = take it now, a green tick = done, grey = later. */
  const tick = () => h('span.board__tick', { role: 'img', 'aria-label': 'Done' }, ico('check'));
  function weekBoard() {
    const s = economy.streak(), today = s.days[s.day - 1];
    return h(`section.board.board--week${s.claimed ? '.is-done' : '.is-ready'}`, h('h3', 'This week'), weekRow(ctx, s.claimed ? null : claimDay),
      s.claimed ? tick() : Plate([ico('hand'), money(today.coins)], (e) => claimDay(e.currentTarget), { label: `Take today's ${fmt(today.coins)} coins` }));
  }
  function chestRow() {
    const c = economy.chest();
    const open = () => { const r = economy.openChest(); if (r) ui.open(treasureChest(ctx, { tier: r.tier })); };
    let action;
    if (c.free) action = Plate([ico('hand'), h('span', 'Open')], open);
    else if (!c.ready) action = h('span.board__wait.t-num', mmss(c.wait));
    else if (!canReward('tide_chest')) action = h('span.board__wait', 'Next one tomorrow');
    else action = Plate(adLabel('Watch ad: open'), async (e) => { const b = e.currentTarget; if (b.disabled) return; b.disabled = true; if (await rewarded('tide_chest')) { open(); } else render(); }, { kind: 'glow', label: 'Watch an ad to open the chest' });
    return h(`section.board.board--chest${c.free ? '.is-ready' : c.ready && canReward('tide_chest') ? '' : '.is-later'}`, h('h3', 'Tide chest'), h('div.board__chest', chestImg(c.tier)), action);
  }
  function crateRow() {
    const c = economy.crate();
    const look = () => ui.open(treasureChest(ctx, { tier: 'mystery' }));   // the odds first, paying comes after
    return h('section.board.board--crate', h('h3', 'Mystery crate'), h('div.board__chest.is-mystery', chestImg('silver')), Plate(money(c.cost), look, { kind: 'wood', label: `Look at the mystery crate, ${fmt(c.cost)} coins` }));
  }
  function render() {
    fill(place.body, h('div.boards', goalRow(),
      weekBoard(), h('div.boards__pair', chestRow(), crateRow())));
  }
  render();
  return {
    id: 'tide', el: place.root, layerClass: 'is-place', refresh: render,
    onOpen: () => { timer = setInterval(() => { const c = economy.chest(); if (!c.free && c.wait >= 0) { const w = place.root.querySelector('.board__wait.t-num'); if (w && c.wait) w.textContent = mmss(c.wait); else if (w) render(); } }, 1000); },
    onClose: () => clearInterval(timer),
  };
}

/** Welcome back: what the harbour earned, doubled for an ad if the player wants. */
export function welcomeCard(ctx) {
  const { state, economy, ui } = ctx;
  const po = state.profile.pendingOffline;
  const sum = h('span.t-num', fmt(po?.total ?? 0));
  const pay = h('div.welcome__pay', ico('coin'), sum);
  let done = false;
  function collect(double) {
    if (done) return;
    done = true;
    const rect = pay.getBoundingClientRect();
    ui.holdCoins();
    const r = economy.collectOffline({ double });
    ui.close(view);
    ui.flyCoins(rect, r.ok ? r.total : 0);
  }
  const plain = Plate(h('span', 'Take it'), () => collect(false));
  const double = canReward('idle_double') ? Plate([ico('film'), h('span', 'Watch ad'), h('b.t-num', '×2')], async () => {
    if (done || root.classList.contains('is-busy')) return;
    root.classList.add('is-busy');
    const ok = await rewarded('idle_double');
    root.classList.remove('is-busy');
    if (ok) { sfx.fanfare(true); collect(true); } else double.remove();
  }, { kind: 'glow', label: 'Watch an ad to double it' }) : null;
  const art = artImg(artPath(state, 'npc.shopkeeper'), 'welcome__face', { alt: '' });
  const root = h('article.welcome', { role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Welcome back' },
    art, h('h2.welcome__title', 'Welcome back!'), h('p.welcome__line', 'Your harbour kept working'), pay, h('div.welcome__actions', double, plain));
  const view = {
    id: 'offline', el: root, layerClass: 'is-card',
    refresh: () => { if (!done) sum.textContent = fmt(state.profile.pendingOffline?.total ?? 0); },
    dismiss: () => { if (!root.classList.contains('is-busy')) collect(false); },
  };
  return view;
}
