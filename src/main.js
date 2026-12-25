// The site first, then the game (Playgama required step 2: nothing of the game loads or shows before Bridge is ready).
import { initPortal, gameReady } from './portal/index.js';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function start() {
  await initPortal();
  // the pictures and letters of the loading screen: only now
  for (const i of document.querySelectorAll('#loader [data-src]')) i.src = i.dataset.src;
  const fonts = document.getElementById('fonts');
  if (fonts) { fonts.rel = 'stylesheet'; fonts.href = fonts.dataset.href; }
  document.documentElement.classList.add('portal-ready'); // the page was hidden until now (style from vite.config.js)
  let game;
  for (let i = 0; !game; i++) {
    try { game = await import('./boot.js'); } catch (e) { if (i === 2) throw e; await wait(800 * (i + 1)); }
  }
  await game.boot();
}

function askRetry(err) {
  console.error('[boot]', err);
  document.documentElement.classList.add('portal-ready');
  if (document.getElementById('boot-error')) return;
  const box = document.createElement('div');
  box.id = 'boot-error';
  box.setAttribute('role', 'alert');
  box.style.cssText = 'position:fixed;inset:0;z-index:9999;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:20px;padding:24px;background:#06262b;color:#f3e6c8;font:500 20px var(--font-body,serif);text-align:center';
  const text = document.createElement('p');
  text.textContent = 'The boat did not leave the harbour. Your progress is safe.';
  const again = document.createElement('button');
  again.textContent = 'Try again';
  again.style.cssText = 'min-width:180px;min-height:56px;border:0;border-radius:10px;background:#e2b04a;color:#2b1a0c;font:700 22px var(--font-body,serif);cursor:pointer';
  again.onclick = () => location.reload();
  box.append(text, again);
  document.body.append(box);
  gameReady(); // or the site's own loading screen would cover the button
}

start().catch(askRetry);
