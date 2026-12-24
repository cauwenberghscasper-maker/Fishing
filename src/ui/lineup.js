// The picture this game is about: every fish of the haul in one line, each in the jaws of the next.
// Pure layout (layoutLine) plus the DOM that shows it (buildLine). `up` hangs the line from the top of
// the screen (phones), otherwise it runs left to right with the smallest fish at the right end.
import { h, artImg } from './dom.js';
import { fishPose } from '../economy/data.js';
import { poseOf, VARIANT_FILTER } from './fish-poses.js';

/** How long each fish is drawn, smallest = 1: real proportions, but every fish stays readable. */
export function lengths(fish, behaviour = {}) {
  let prev = 0;
  return fish.map((f, i) => {
    const real = behaviour[f.fishId]?.length ?? 0.8;
    const base = behaviour[fish[0].fishId]?.length ?? 0.8;
    const want = Math.pow(real / base, 0.75) * ({ big: 1.12, giant: 1.3, colossal: 1.7 }[f.size] ?? 1);
    // the longer the line, the gentler the growth: the smallest must stay readable
    const most = fish.length > 3 ? 1.36 : fish.length > 2 ? 1.55 : 1.75;
    const len = i === 0 ? 1 : Math.min(prev * (f.size === 'colossal' ? 1.8 : most), Math.max(prev * 1.22, want));
    prev = len;
    return len;
  });
}

/** Places for the fish, in units where the smallest is 1 long. Axis x runs from the hook to the last tail. */
export function layoutLine(fish, behaviour) {
  const lens = lengths(fish, behaviour);
  let along = 0, side = 0;
  return fish.map((f, i) => {
    const L = lens[i];
    const p = poseOf(f.fishId);
    const flip = p.mx < p.tx;
    // picture width that makes mouth to tail exactly L
    const dx = Math.abs(p.mx - p.tx), dy = (p.my - p.ty) / p.aspect;
    const w = L / Math.hypot(dx, dy);
    // the line wriggles: every fish leans the other way, so more of each one fits on the screen
    const lean = fish.length > 1 ? (i % 2 ? -1 : 1) * 0.3 : 0;
    const mouth = along, off = side, hold = L * (i < fish.length - 1 ? 0.87 : 1);   // the tail end is inside the next mouth
    along += hold * Math.cos(lean);
    side += hold * Math.sin(lean);
    return { mouth, off, lean, len: L * Math.cos(lean), w, hgt: w / p.aspect, angle: Math.atan2(dy, dx), flip, pose: p, thick: Math.min(w / p.aspect, L * 0.75) };
  });
}

/** How far fish i reaches down the axis: its picture may curl past its own tail. */
function endOf(r) {
  const spin = -r.lean - r.angle, sx = r.flip ? -1 : 1;   // axis = the direction from mouth to tail
  let far = r.len;
  for (const [cx, cy] of [[0.08, 0.12], [0.92, 0.12], [0.08, 0.88], [0.92, 0.88]]) {
    const x = (cx - r.pose.mx) * r.w * sx, y = (cy - r.pose.my) * r.hgt;
    far = Math.max(far, -(x * Math.cos(spin) - y * Math.sin(spin)));
  }
  return r.mouth + Math.min(far, r.len * 1.5);
}

export function buildLine(state, fish, { up = true } = {}) {
  const rows = layoutLine(fish, state.data.fishBehaviour ?? {});
  const unit = 100;   // px per length unit inside the rig; the camera scales the rig
  const rig = h(`div.rig${up ? '.rig--up' : '.rig--across'}`);
  const line = h('span.rig__line', { 'aria-hidden': 'true' });
  rig.append(line);
  const nodes = rows.map((r, i) => {
    const f = fish[i];
    const at = r.mouth * unit;
    const x = up ? r.off * unit : -at, y = up ? at : r.off * unit;
    // turn the fish so that tail to mouth points at the hook: up, or to the right
    const face = up ? -Math.PI / 2 : 0;
    const spin = face - r.lean - r.angle;
    const w = r.w * unit, hh = r.hgt * unit;
    const img = artImg(fishPose(state, f.fishId, 'rest'), 'rig__img', { alt: '' });
    const el = h('div.rig__fish', { style: { left: `${x - r.pose.mx * w}px`, top: `${y - r.pose.my * hh}px`, width: `${w}px`, height: `${hh}px`, transformOrigin: `${r.pose.mx * 100}% ${r.pose.my * 100}%`, zIndex: String(i + 1), '--spin': `${spin}rad`, '--flip': r.flip ? '-1' : '1', '--in': up ? '0px, 260px' : '-260px, 0px', '--i': i } }, img);
    if (img && VARIANT_FILTER[f.variant]) img.style.filter = VARIANT_FILTER[f.variant];
    rig.append(el);
    return el;
  });

  /** Camera that shows fish 0..i in a box of `width` x `height` px: { scale, x, y } for the rig. */
  function camera(i, { width, height, max = 2.4, lead = 0.16 }) {
    const long = up ? height : width, wide = up ? width : height;
    const total = endOf(rows[i]) * unit;
    const thick = Math.max(...rows.slice(0, i + 1).map((r) => r.thick)) * unit;
    const scale = Math.min(max, (long * (1 - lead)) / total, (wide * 0.86) / (thick * 1.15));
    // the hook sits near the top edge (or right edge); a short line is centred on the long axis
    const free = Math.max(0, long - total * scale);
    const start = Math.max(long * lead * (up ? 0.92 : 0.6), free * 0.42);
    const mid = rows.slice(0, i + 1).reduce((a, r) => a + r.off * 2 + Math.tan(r.lean) * r.len, 0) / (2 * (i + 1)) * unit * scale;
    return up ? { scale, x: width / 2 - mid, y: start } : { scale, x: width - start, y: height / 2 - mid };
  }
  /** Middle of fish i in rig px, and half its thickness: where its tag goes. */
  const tagSpot = (i) => { const r = rows[i]; const mid = (r.mouth + r.len * 0.5) * unit; const o = (r.off + Math.tan(r.lean) * r.len * 0.5) * unit; return up ? { x: o, y: mid, half: r.thick * unit / 2 } : { x: -mid, y: o, half: r.thick * unit / 2 }; };
  return { rig, nodes, camera, tagSpot, rows };
}
