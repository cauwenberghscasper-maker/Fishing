// Agent B. Tiny DOM helpers for the UI (no framework).
import { icon } from './icons.js';
import { format as fmt } from '../economy/format.js';

/** h('div.class.other', { attrs, on: {click}, html }, ...children) */
export function h(tag, attrs, ...children) {
  const [name, ...classes] = tag.split('.');
  const el = document.createElement(name || 'div');
  if (classes.length) el.className = classes.join(' ');
  if (attrs && (typeof attrs !== 'object' || attrs instanceof Node || Array.isArray(attrs))) {
    children.unshift(attrs);
    attrs = null;
  }
  for (const [k, v] of Object.entries(attrs ?? {})) {
    if (v == null || v === false) continue;
    if (k === 'on') for (const [ev, fn] of Object.entries(v)) el.addEventListener(ev, fn);
    else if (k === 'html') el.innerHTML = v;
    else if (k === 'class') el.className += (el.className ? ' ' : '') + v;
    else if (k === 'style' && typeof v === 'object') {
      // CSS custom properties (--n …) need setProperty; Object.assign silently drops them
      for (const [sk, sv] of Object.entries(v)) {
        if (sk.startsWith('--')) el.style.setProperty(sk, String(sv));
        else el.style[sk] = sv;
      }
    }
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  append(el, children);
  return el;
}

/** Replace an element's children, skipping null/false (unlike native replaceChildren). */
export function fill(el, ...children) {
  el.replaceChildren();
  append(el, children);
  return el;
}

function append(el, children) {
  for (const c of children.flat(Infinity)) {
    if (c == null || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
}

/** An inline icon as a DOM node. */
export function ico(name) {
  const t = document.createElement('template');
  t.innerHTML = icon(name).trim();
  return t.content.firstChild;
}

/** Coins and counts on screen: K, M, B from 10,000 (economy/format.js). */
export { fmt };

export function fmtKg(w) {
  if (!Number.isFinite(w)) return '–';
  return `${w < 100 ? w.toFixed(2) : w.toFixed(1)} kg`;
}

/** Coin amount: doubloon + tabular number. */
export function money(n, cls = '') {
  return h(`span.money${cls ? '.' + cls : ''}`, ico('coin'), h('span.t-num', fmt(n)));
}

/**
 * A painted artwork from Agent F's registry (art.json), or null when the key is not registered yet,
 * so the caller can leave the slot out. If the file fails to load, the image (or `slot`) removes itself.
 */
export function artImg(path, cls = '', { alt = '', slot = null, eager = true, onShow = null } = {}) {
  if (!path) return null;
  const img = h(`img${cls ? '.' + cls : ''}`, { src: path, alt, loading: eager ? 'eager' : 'lazy', decoding: 'async' });
  // the slot stays invisible until the painting has really arrived: no empty frames while art is in progress
  const target = slot ?? img;
  if (!img.complete || !img.naturalWidth) target.hidden = true;
  img.addEventListener('load', () => { target.hidden = false; onShow?.(); });
  // A dropped connection must not cost a fish its picture (Casper 25 Dec: the last of five was missing): try again, three times.
  let tries = 0;
  img.addEventListener('error', () => { if (++tries > 3 || path.startsWith('data:')) { target.remove(); return; } setTimeout(() => { img.src = `${path}${path.includes('?') ? '&' : '?'}again=${tries}`; }, 350 * tries); });
  return img;
}
