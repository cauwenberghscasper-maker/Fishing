// The DOM of the fight: the brass tension dial, the fish's strength, the chain counter (every fish so
// far, each biting the next) and the choice. Fed by session.js; styled in fight-hud.css.
import './fight-hud.css';
import { rawAssetEntry } from '../core/assets.js';

const ART = { dial: 'art/hud/gauge_tension.webp', needle: 'art/hud/gauge_tension_needle.webp', crack: 'art/hud/crack.webp' };
const HAND = '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M15 5c2.600 0 4.200 1.700 4.200 4.200v11.300c.5-1.300 1.600-2 3-2 1.900 0 3.300 1.200 3.500 3 .6-.8 1.600-1.300 2.700-1.300 1.900 0 3.300 1.300 3.500 3.200.6-.6 1.400-.9 2.300-.9 2 0 3.400 1.500 3.400 3.600v7.400c0 6.600-4.300 10.500-10.800 10.500h-2.400c-4 0-6.700-1.600-8.800-5L8.700 28.600c-1-1.700-.6-3.500.8-4.400 1.300-.8 2.800-.4 3.800.9V9.200C10.900 6.700 12.500 5 15 5z" transform="translate(1 0)" fill="#fff6dd" stroke="#182c35" stroke-width="2.400" stroke-linejoin="round"/></svg>';

const fishArt = (id) => { const e = rawAssetEntry('fish', id); return e?.preview || e?.rest || ''; };
const url = (src) => (src ? `url("${new URL(src, document.baseURI).href}")` : 'none');
const short = (n) => (n >= 1e6 ? `${(n / 1e6).toFixed(n >= 1e7 ? 0 : 1)}M` : n >= 1e4 ? `${(n / 1e3).toFixed(n >= 1e5 ? 0 : 1)}k` : String(Math.round(n)));

export function createFightHud({ root, onChoose }) {
  const el = document.createElement('div');
  el.className = 'fh';
  el.innerHTML = `
    <div class="fh__edge"></div>
    <div class="fh__snap"></div>
    <div class="fh__chain" hidden><div class="fh__row"></div><div class="fh__mult"></div></div>
    <div class="fh__gauges" hidden>
      <div class="fh__dial" role="meter" aria-label="Line tension" aria-valuemin="0" aria-valuemax="100"><div class="fh__needle"></div><div class="fh__crack"></div></div>
      <div class="fh__side">
        <div class="meter meter--stamina" role="meter" aria-label="Fish strength" aria-valuemin="0" aria-valuemax="100"><div class="meter__fill"></div></div>
      </div>
    </div>
    <div class="fh__slam" aria-live="polite"></div>
    <div class="fh__cue" hidden></div>
    <div class="fh__choice" hidden>
      <button type="button" class="fh__opt fh__opt--haul" data-choice="haul"><span class="fh__face"><span class="fh__name">Haul in</span><span class="fh__big"><i class="fh__coin"></i><b></b></span></span><span class="fh__key">Space</span></button>
      <button type="button" class="fh__opt fh__opt--leave" data-choice="leave"><span class="fh__face"><i class="fh__lurker"></i><span class="fh__name">Leave it out</span><span class="fh__big"><b></b></span></span><span class="fh__key">E</span></button>
    </div>
    <div class="fh__hand" hidden>${HAND}</div>`;
  root.append(el);
  const $ = (s) => el.querySelector(s);
  const edge = $('.fh__edge'), snap = $('.fh__snap'), chain = $('.fh__chain'), row = $('.fh__row'), mult = $('.fh__mult'), gauges = $('.fh__gauges');
  const dial = $('.fh__dial'), needle = $('.fh__needle'), crack = $('.fh__crack'), stamina = $('.meter--stamina');
  const choice = $('.fh__choice'), haul = $('.fh__opt--haul'), leave = $('.fh__opt--leave'), hand = $('.fh__hand'), cueEl = $('.fh__cue'), slamEl = $('.fh__slam');
  dial.style.backgroundImage = url(ART.dial);
  needle.style.backgroundImage = url(ART.needle);
  crack.style.backgroundImage = snap.style.backgroundImage = url(ART.crack);

  let shown = '', choiceOn = false, openAt = 0;
  for (const b of [haul, leave]) {
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); if (performance.now() - openAt > 180) onChoose(b === leave); });
    b.addEventListener('click', (e) => { if (e.detail === 0) onChoose(b === leave); });   // keyboard / screen reader
    b.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  const setWidth = (m, v) => { m.firstElementChild.style.width = `${Math.round(v * 100)}%`; m.setAttribute('aria-valuenow', String(Math.round(v * 100))); };

  return {
    el,
    showFight(on) { gauges.hidden = !on; if (!on) { edge.style.opacity = '0'; dial.classList.remove('is-red'); crack.style.opacity = '0'; } },
    /** tension 0..1, stamina 0..1, danger 0..1 (how close the line is to going). */
    setFight({ tension, stamina: st, danger }) {
      // Teal and gold are the left half of the painted dial, red the right half.
      const deg = tension < 0.8 ? -90 + (tension / 0.8) * 90 : ((tension - 0.8) / 0.2) * 86;
      needle.style.transform = `rotate(${deg.toFixed(1)}deg)`;
      dial.setAttribute('aria-valuenow', String(Math.round(tension * 100)));
      dial.classList.toggle('is-red', tension > 0.9);
      crack.style.opacity = String(Math.min(1, danger * 1.2));
      edge.style.opacity = String(Math.min(0.85, Math.max(0, (tension - 0.82) * 2.2) + danger * 0.5));
      setWidth(stamina, st);
    },
    /** 'letgo' | 'reel' (only until the player has the hang of it) | null */
    setCue(c, at) {
      if (at) { cueEl.style.left = `${Math.round(at.x)}px`; cueEl.style.top = `${Math.round(at.y - 112)}px`; }
      if (cueEl.dataset.cue === String(c)) return;
      cueEl.dataset.cue = String(c);
      cueEl.hidden = !c;
      cueEl.textContent = c === 'letgo' ? 'Let go!' : c === 'reel' ? 'Hold!' : '';
      cueEl.classList.toggle('is-go', c === 'letgo');
    },
    /** The fish on the line, smallest first. */
    setChain(ids, m) {
      const key = ids.join();
      chain.hidden = ids.length < 2;
      if (key === shown) return;
      const grew = key.startsWith(shown) && ids.length > 1;
      shown = key;
      row.replaceChildren(...ids.map((id, i) => {
        const f = document.createElement('span');
        f.className = `fh__fish${grew && i === ids.length - 1 ? ' is-new' : ''}`;
        f.style.setProperty('--i', String(i));
        f.style.backgroundImage = url(fishArt(id));
        f.style.zIndex = String(i);
        return f;
      }));
      mult.textContent = `x${m}`;
      mult.classList.remove('is-new');
      if (grew) { void mult.offsetWidth; mult.classList.add('is-new'); }
    },
    /** Slam multipliers on the screen, one after the other: [{ big, small, kind, color }]. */
    slam(list) {
      list.forEach((m, i) => {
        const s = document.createElement('div');
        s.className = `fh__hit fh__hit--${m.kind}`;
        s.style.animationDelay = `${i * 800}ms`;
        if (m.color) s.style.setProperty('--hit', m.color);
        const b = document.createElement('b'), t = document.createElement('span');
        b.textContent = m.big; t.textContent = m.small;
        s.append(b, t);
        slamEl.append(s);
        setTimeout(() => s.remove(), 1100 + i * 800);
      });
    },
    /** null hides it. { left, seconds, value, text, nextMult, nudge, nextId, monster } */
    setChoice(c) {
      if (!c) { if (choiceOn) { choiceOn = false; choice.hidden = true; } return; }
      if (!choiceOn) {
        choiceOn = true;
        openAt = performance.now();
        choice.hidden = false;
        choice.classList.toggle('is-nudge', Boolean(c.nudge));
        leave.classList.toggle('is-monster', Boolean(c.monster));
        const v = `+${c.text ?? short(c.value)}`;
        haul.querySelector('b').textContent = v;
        haul.querySelector('.fh__big').classList.toggle('is-long', v.length > 5);
        haul.setAttribute('aria-label', `Haul in for ${Math.round(c.value)} coins`);
        leave.querySelector('b').textContent = `x${c.nextMult}`;
        leave.setAttribute('aria-label', `Leave it out for something bigger, times ${c.nextMult}`);
        leave.querySelector('.fh__lurker').style.backgroundImage = url(fishArt(c.nextId));
      }
      const k = Math.max(0, c.left / c.seconds);
      haul.style.setProperty('--k', k.toFixed(3));
      haul.classList.toggle('is-late', k < 0.34);
    },
    /** The moving hand at a point of the HUD: { x, y, hold } or null. */
    setHand(p) {
      hand.hidden = !p;
      if (!p) return;
      hand.style.transform = `translate(${Math.round(p.x)}px, ${Math.round(p.y)}px)`;
      hand.classList.toggle('is-hold', Boolean(p.hold));
    },
    /** Where the "leave it out" button is, for the hand. */
    leaveCentre() { const r = leave.getBoundingClientRect(), o = root.getBoundingClientRect(); return { x: r.left - o.left + r.width * 0.62, y: r.top - o.top + r.height * 0.62 }; },
    snapFlash() { snap.animate([{ opacity: 0.95 }, { opacity: 0.8, offset: 0.4 }, { opacity: 0 }], { duration: 900 }); },
  };
}
