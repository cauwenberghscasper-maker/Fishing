// Where the mouth and the tail are in every side-on fish cut-out (assets/fish/<id>/rest.webp), so fish can
// be lined up in each other's jaws. [mouthX, mouthY, tailX, tailY, width/height], all 0..1 of the picture.
const POSES = {
  glasswing_sardine: [0.04, 0.8, 0.84, 0.3, 1.24], driftback: [0.05, 0.64, 0.86, 0.5, 1.3], compass_flounder: [0.96, 0.4, 0.08, 0.68, 1.19],
  shellback_blenny: [0.2, 0.88, 0.92, 0.42, 1.43], kelp_wraith: [0.19, 0.8, 0.93, 0.42, 1.36], seaglass_puffer: [0.04, 0.58, 0.93, 0.36, 1.42],
  old_mooring: [0.87, 0.84, 0.1, 0.28, 2.18], sailcloth_ray: [0.98, 0.02, 0.1, 0.78, 1.47], knotted_needlefish: [0.39, 0.98, 0.6, 0.04, 1.11],
  lampfin_gurnard: [0.95, 0.61, 0.08, 0.43, 1.45], oyster_hoarder: [0.96, 0.64, 0.08, 0.38, 1.81], moonwake_ribbonfish: [0.98, 0.7, 0.07, 0.38, 2.77],
  bottlepost_wrasse: [0.97, 0.37, 0.05, 0.6, 1.8], saltcrust_sole: [0.95, 0.36, 0.1, 0.8, 1.66], spindrift_flyingfish: [0.98, 0.68, 0.1, 0.84, 2.2],
  signalflag_tuna: [0.97, 0.6, 0.08, 0.52, 2.15], hullback_sunfish: [0.97, 0.58, 0.06, 0.78, 1.49], rigging_shark: [0.96, 0.64, 0.08, 0.5, 2.16],
  mossneck: [0.67, 0.1, 0.22, 0.62, 1.51], anchorjaw_leviathan: [0.95, 0.42, 0.07, 0.56, 1.64], drowned_lighthouse: [0.87, 0.06, 0.12, 0.8, 1.67],
  barnacle_rockling: [0.94, 0.54, 0.08, 0.6, 1.89], shingle_skipper: [0.97, 0.24, 0.08, 0.78, 2.04], chartline_mackerel: [0.98, 0.56, 0.07, 0.5, 2.99],
  tallow_candlefish: [0.97, 0.63, 0.08, 0.66, 1.73], inkwell_cuttlefin: [0.93, 0.72, 0.08, 0.46, 2.09], bellows_grouper: [0.97, 0.55, 0.07, 0.6, 2.03],
  weathervane_gar: [0.98, 0.33, 0.07, 0.66, 2.12], glassfloat_jelly: [0.92, 0.16, 0.14, 0.8, 1.55], reefbeak_parrotfish: [0.97, 0.46, 0.08, 0.6, 1.91],
  keelback_sawfish: [0.99, 0.42, 0.08, 0.56, 3.13], diamond_coelacanth: [0.97, 0.42, 0.08, 0.55, 2.76], golden_eel: [0.97, 0.24, 0.08, 0.62, 1.79],
};
const DEFAULT = [0.96, 0.5, 0.06, 0.5, 2];

export const poseOf = (fishId) => {
  const [mx, my, tx, ty, aspect] = POSES[fishId] ?? DEFAULT;
  return { mx, my, tx, ty, aspect };
};

/** Colour treatment of a variant on a flat cut-out. */
export const VARIANT_FILTER = {
  bleached: 'saturate(0.25) brightness(1.3) contrast(0.9)', inkdark: 'brightness(0.6) contrast(1.35) saturate(1.3)', gilded: 'sepia(0.55) saturate(1.8) brightness(1.08)',
  speckled: 'sepia(0.25) contrast(1.15) saturate(0.9)', silverscale: 'grayscale(0.85) brightness(1.22) contrast(1.15)', coralborn: 'sepia(0.35) hue-rotate(-25deg) saturate(2.2)',
  pearlescent: 'saturate(0.55) brightness(1.3) hue-rotate(20deg)', moonlit: 'hue-rotate(195deg) saturate(1.3) brightness(0.95)', prismatic: 'saturate(2.4) hue-rotate(40deg)', ancient: 'sepia(0.7) contrast(1.25) brightness(0.85)',
};
