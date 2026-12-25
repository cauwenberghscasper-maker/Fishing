// Where the mouth and the tail sit on every painted fish, so one can hold the next in its jaws.
// All paintings look to the right. Numbers are fractions of the picture, x from the left, y from the
// bottom: [jaw hinge x, mouth y, tail x, tail y, how far the jaws open (0 = holds without opening)].
import * as THREE from 'three';
import { rawAssetEntry } from '../core/assets.js';

const ART = {
  glasswing_sardine: [0.86, 0.47, 0.2, 0.5, 0.8],
  driftback: [0.84, 0.51, 0.18, 0.5, 1],
  compass_flounder: [0.84, 0.47, 0.1, 0.5, 0.8],
  shellback_blenny: [0.86, 0.37, 0.05, 0.45, 0.9],
  kelp_wraith: [0.86, 0.52, 0.1, 0.5, 1],
  seaglass_puffer: [0.85, 0.46, 0.12, 0.5, 1],
  old_mooring: [0.8, 0.45, 0.16, 0.5, 1.1],
  sailcloth_ray: [0.88, 0.47, 0.12, 0.47, 0.9],
  knotted_needlefish: [0.74, 0.58, 0.12, 0.5, 0.6],
  lampfin_gurnard: [0.84, 0.48, 0.17, 0.5, 1],
  oyster_hoarder: [0.84, 0.47, 0.14, 0.5, 1],
  moonwake_ribbonfish: [0.88, 0.57, 0.06, 0.38, 1],
  bottlepost_wrasse: [0.86, 0.62, 0.05, 0.45, 0],
  saltcrust_sole: [0.88, 0.62, 0.14, 0.2, 0.8],
  spindrift_flyingfish: [0.8, 0.34, 0.16, 0.22, 0.6],
  signalflag_tuna: [0.83, 0.47, 0.12, 0.5, 1.1],
  hullback_sunfish: [0.83, 0.45, 0.1, 0.38, 1.1],
  rigging_shark: [0.81, 0.4, 0.12, 0.5, 1.25],
  mossneck: [0.72, 0.87, 0.3, 0.87, 1],
  anchorjaw_leviathan: [0.72, 0.53, 0.14, 0.45, 0.55],
  drowned_lighthouse: [0.8, 0.72, 0.1, 0.5, 0],
  barnacle_rockling: [0.84, 0.43, 0.13, 0.38, 1],
  shingle_skipper: [0.88, 0.68, 0.12, 0.18, 0.8],
  chartline_mackerel: [0.85, 0.48, 0.12, 0.49, 1.1],
  tallow_candlefish: [0.86, 0.37, 0.13, 0.34, 1],
  inkwell_cuttlefin: [0.8, 0.45, 0.06, 0.55, 0],
  bellows_grouper: [0.82, 0.48, 0.14, 0.46, 1.1],
  weathervane_gar: [0.73, 0.66, 0.1, 0.45, 0.6],
  glassfloat_jelly: [0.86, 0.7, 0.1, 0.3, 0],
  reefbeak_parrotfish: [0.85, 0.5, 0.1, 0.5, 1],
  keelback_sawfish: [0.74, 0.49, 0.1, 0.4, 0.7],
  diamond_coelacanth: [0.85, 0.52, 0.14, 0.47, 1.1],
  golden_eel: [0.84, 0.75, 0.06, 0.55, 1.1],
};
// Fish whose usual picture does not hang in a line: another pose does.
const PICTURE = { mossneck: 'assets/fish/mossneck/chain.webp', anchorjaw_leviathan: 'rest', drowned_lighthouse: 'rest' };

const loader = new THREE.TextureLoader();
const cache = new Map();   // fishId -> Promise<{ tex, aspect, art } | null>

/** The painting of a fish with its measurements. Ask early (at the bite) and it is there at the haul. */
export function fishArt(id) {
  if (cache.has(id)) return cache.get(id);
  const e = rawAssetEntry('fish', id);
  const pick = PICTURE[id];
  const url = pick?.includes('/') ? pick : e?.[pick] || e?.preview || e?.rest || e?.hero;
  const job = url ? new Promise((resolve) => {
    const load = (tries) => loader.load(tries ? `${url}?again=${tries}` : url, (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 4;
      const [hx, hy, tx, ty, open] = ART[id] || [0.84, 0.48, 0.12, 0.5, 1];
      resolve({ id, tex, aspect: tex.image.height / tex.image.width, hx, hy, tx, ty, open });
    }, undefined, () => { if (tries < 3) setTimeout(() => load(tries + 1), 350 * (tries + 1)); else { cache.delete(id); resolve(null); } });
    load(0);
  }) : Promise.resolve(null);
  cache.set(id, job);
  return job;
}
