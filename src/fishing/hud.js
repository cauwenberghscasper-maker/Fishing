// #hud-fishing: the main button, the toast, the overlay canvas (hudDraw.js) and the fight HUD
// (fightHud.js). Only the theme's names are used for styling (.btn, .toast, --font-*, --c-*).
import { createOverlay } from './hudDraw.js';
import { deviceType } from '../portal/index.js';
import { createFightHud } from './fightHud.js';

function cssVar(name, fallback) {
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return v || fallback;
}

export function createHud({ root, onChoose = () => {} }) {
  root.style.cssText = 'position:absolute;inset:0;pointer-events:none;overflow:hidden;';
  root.innerHTML = `
    <canvas data-role="fx" style="position:absolute;inset:0;width:100%;height:100%;pointer-events:none;"></canvas>
    <button type="button" class="btn btn--primary btn--round" data-role="main"
      style="position:absolute;right:calc(18px + env(safe-area-inset-right));bottom:calc(22px + env(safe-area-inset-bottom));width:92px;height:92px;min-width:44px;min-height:44px;pointer-events:auto;touch-action:none;user-select:none;-webkit-user-select:none;">Cast</button>
    <div class="toast" data-role="toast" role="status" aria-live="polite"
      style="position:absolute;left:50%;top:calc(17% + env(safe-area-inset-top));transform:translateX(-50%);display:none;pointer-events:none;white-space:nowrap;"></div>
  `;
  const main = root.querySelector('[data-role="main"]');
  const toastEl = root.querySelector('[data-role="toast"]');
  if (deviceType() === 'desktop') main.style.visibility = 'hidden';   // Playgama 1.5.4: a PC clicks the water, no touch button; it keeps its place for the hints
  let toastTimer = 0;
  let theme = {};

  function readTheme() {
    theme = {
      paper: cssVar('--c-paper', '#f4e6c6'), ink: cssVar('--c-ink', '#13262a'), glow: cssVar('--c-glow', '#7ff5df'),
      gold: cssVar('--c-gold', '#f2c46a'), danger: cssVar('--c-danger', '#e0614a'), sea: cssVar('--c-sea', '#0e5a54'),
      fontDisplay: cssVar('--font-display', 'serif'), fontNum: cssVar('--font-num', 'serif'), fontBody: cssVar('--font-body', 'serif'),
    };
  }
  readTheme();
  // The theme may land after us: re-read once fonts and styles settle.
  document.fonts?.ready?.then(readTheme);
  setTimeout(readTheme, 1500);

  function buttonCentre() {
    const r = main.getBoundingClientRect();
    const rr = root.getBoundingClientRect();
    return { x: r.left + r.width / 2 - rr.left, y: r.top + r.height / 2 - rr.top, r: r.width / 2 };
  }

  // Painted cast/reel button (Casper 9b.8: the cast button gets custom art). Falls back to the
  // theme button if the art can't load. Label sits on a small painted tag under the object.
  const ART = {
    cast: 'art/hud/cast_idle.webp', castPressed: 'art/hud/cast_pressed.webp', aim: 'art/hud/cast_aim.webp',
    reel: 'art/hud/reel_idle.webp', reelPressed: 'art/hud/reel_pressed.webp', tag: 'art/hud/tag.webp',
  };
  let artOk = false;
  let artKind = 'cast';
  let pressed = false;
  const probe = new Image();
  probe.onload = () => { artOk = true; labelEl.textContent = main.textContent.trim(); for (const src of Object.values(ART)) { const i = new Image(); i.src = src; } paintMain(); };
  probe.src = ART.cast;
  const labelEl = document.createElement('span');
  labelEl.style.cssText = `position:absolute;left:50%;bottom:-14px;transform:translateX(-50%);min-width:84px;text-align:center;box-sizing:border-box;padding:3px 14px 4px 18px;
    background:url(${ART.tag}) center/100% 100% no-repeat;color:#13262a;font:600 13px/1 var(--font-display, serif);
    letter-spacing:0.02em;white-space:nowrap;pointer-events:none;`;
  function paintMain() {
    if (!artOk) return;
    const src = artKind === 'reel' ? (pressed ? ART.reelPressed : ART.reel)
      : artKind === 'aim' ? ART.aim : (pressed ? ART.castPressed : ART.cast);
    main.classList.remove('btn', 'btn--primary', 'btn--round');
    main.style.background = `url(${src}) center/contain no-repeat`;
    main.style.border = 'none';
    main.style.boxShadow = 'none';
    main.style.color = 'transparent';
    main.style.width = main.style.height = '104px';
    main.style.filter = 'drop-shadow(0 6px 8px rgba(0,0,0,0.45))';
    if (labelEl.parentNode !== main) main.append(labelEl);
  }

  // Painted pieces the overlay draws.
  const img = {};
  for (const [k, src] of Object.entries({ ring: 'art/hud/ring_perfect.webp', strike: 'art/hud/prompt_strike.webp', band: 'art/hud/line_band.webp' })) {
    const i = new Image();
    i.onload = () => { img[k] = i; };
    i.src = src;
  }
  const overlay = createOverlay({ canvas: root.querySelector('[data-role="fx"]'), root, theme: () => theme, img, buttonCentre });
  const fight = createFightHud({ root, onChoose });

  return {
    main,
    root,
    fight,
    buttonCentre,
    setMainLabel(text, { hidden = false, ariaLabel, danger = false } = {}) {
      artKind = text === 'Aim' ? 'aim' : ['Reel', 'Hook!', 'Let go!'].includes(text) ? 'reel' : 'cast';
      labelEl.style.color = danger ? theme.danger : theme.ink;
      labelEl.style.fontSize = danger ? '16px' : '13px';
      if (artOk) {
        if (labelEl.textContent !== text) labelEl.textContent = text;
        labelEl.style.display = text ? '' : 'none';
        paintMain();
      } else if (main.textContent !== text) main.textContent = text;
      main.style.display = hidden ? 'none' : '';
      main.setAttribute('aria-label', ariaLabel || text);
    },
    setMainPressed(on) { pressed = !!on; main.setAttribute('aria-pressed', on ? 'true' : 'false'); paintMain(); },
    toast(text, seconds = 1.6) {
      toastEl.textContent = text;
      toastEl.style.display = '';
      toastTimer = seconds;
    },
    clearToast() { toastTimer = 0; toastEl.style.display = 'none'; },
    snapFlash() { fight.snapFlash(); },
    /** Called every frame with what to show on the overlay canvas. */
    draw(frame, realDt) {
      if (toastTimer > 0) {
        toastTimer -= realDt;
        if (toastTimer <= 0) toastEl.style.display = 'none';
      }
      overlay.draw(frame);
    },
  };
}
