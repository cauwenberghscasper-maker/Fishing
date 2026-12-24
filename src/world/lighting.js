// Sun, sky fill and fog, with a time-of-day blend. Default: golden afternoon like the key art.
import * as THREE from 'three';

// hour, sun azimuth (rad, 0 = north = away from the camera, clockwise), elevation (rad), sun colour and
// intensity, sky/ground fill, water light level, haze (fog and horizon), sky colours, glow round the sun.
// Every hour stays bright enough to play on a phone outdoors, and each has its own mood: fresh morning,
// clear turquoise noon, long golden afternoon, a sun that sets over the sea in view, moonlit blue night.
const KEYS = [
  { h: 0, az: 0.45, el: 0.42, sun: '#b9ccff', si: 1.9, sky: '#7fa8f0', ground: '#4d5f86', hi: 2.9, light: 0.74, fog: '#2c5a86', zen: '#12306a', hor: '#3f7cae', glow: '#dce8ff', exp: 1.3 },
  { h: 5, az: 0.9, el: 0.12, sun: '#ffc09a', si: 2.0, sky: '#c4bfe6', ground: '#8a7470', hi: 2.6, light: 0.86, fog: '#8f9fc4', zen: '#5a78b8', hor: '#ffc4a0', glow: '#ffb48a', exp: 1.18 },
  { h: 7.5, az: 1.35, el: 0.5, sun: '#ffe2b4', si: 3.2, sky: '#bfe6ee', ground: '#b08a5c', hi: 2.2, light: 1.02, fog: '#a4dcdc', zen: '#3aa2e4', hor: '#ffeecb', glow: '#ffe2a6', exp: 1.12 },
  { h: 12, az: 2.6, el: 1.0, sun: '#fff3dc', si: 3.5, sky: '#c4ecf4', ground: '#b8925e', hi: 2.2, light: 1.1, fog: '#97dcdc', zen: '#1f8ee0', hor: '#c8f0f0', glow: '#fff0cc', exp: 1.1 },
  { h: 15, az: 4.35, el: 0.66, sun: '#ffdf9e', si: 3.7, sky: '#bce4ea', ground: '#bc8e54', hi: 2.15, light: 1.08, fog: '#a6dccc', zen: '#2796dc', hor: '#ffe6b4', glow: '#ffdf98', exp: 1.12 },
  { h: 17.6, az: 4.75, el: 0.42, sun: '#ffc873', si: 3.7, sky: '#c6d8d8', ground: '#b88250', hi: 2.15, light: 1.02, fog: '#c4cdb0', zen: '#3a8fcc', hor: '#ffcf86', glow: '#ffc468', exp: 1.12 },
  { h: 19, az: 5.55, el: 0.16, sun: '#ffae78', si: 2.9, sky: '#eab8ac', ground: '#a46c58', hi: 2.4, light: 0.94, fog: '#d99a80', zen: '#6a78b4', hor: '#ffae6c', glow: '#ff8c48', exp: 1.14 },
  { h: 20.4, az: 5.75, el: 0.05, sun: '#ff9690', si: 1.9, sky: '#b4a0de', ground: '#7a6890', hi: 2.8, light: 0.82, fog: '#7a78ae', zen: '#34468e', hor: '#e08a94', glow: '#ff9a78', exp: 1.22 },
  { h: 24, az: 0.45, el: 0.42, sun: '#b9ccff', si: 1.9, sky: '#7fa8f0', ground: '#4d5f86', hi: 2.9, light: 0.74, fog: '#2c5a86', zen: '#12306a', hor: '#3f7cae', glow: '#dce8ff', exp: 1.3 },
];

const MOON_WATER = new THREE.Color(0.34, 0.55, 0.95);
const tone = new THREE.Color();
const tmpA = new THREE.Color();
const tmpB = new THREE.Color();

function lerpKey(hour) {
  const h = ((hour % 24) + 24) % 24;
  let i = 0;
  while (i < KEYS.length - 2 && KEYS[i + 1].h <= h) i++;
  const a = KEYS[i], b = KEYS[i + 1];
  const t = (h - a.h) / (b.h - a.h);
  const mixC = (ka, kb, out) => out.copy(tmpA.set(ka)).lerp(tmpB.set(kb), t);
  let daz = b.az - a.az;
  if (daz > Math.PI) daz -= Math.PI * 2;
  if (daz < -Math.PI) daz += Math.PI * 2;
  return {
    az: a.az + daz * t,
    el: a.el + (b.el - a.el) * t,
    si: a.si + (b.si - a.si) * t,
    hi: a.hi + (b.hi - a.hi) * t,
    exp: (a.exp ?? 1) + ((b.exp ?? 1) - (a.exp ?? 1)) * t,
    light: a.light + (b.light - a.light) * t,
    mixC,
    a, b,
  };
}

export function createLighting({ scene, palette }) {
  const hemi = new THREE.HemisphereLight(palette.sky, palette.ground, palette.hemiIntensity);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(palette.sun, palette.sunIntensity);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.03;
  const sc = sun.shadow.camera;
  sc.left = -17; sc.right = 17; sc.top = 17; sc.bottom = -17; sc.near = 1; sc.far = 120;
  scene.add(sun);
  scene.add(sun.target);

  scene.fog = new THREE.FogExp2(palette.fog, palette.fogDensity);
  scene.background = new THREE.Color(palette.background);

  const sunDir = new THREE.Vector3();
  const sunColor = new THREE.Color();
  const fogColor = new THREE.Color();
  const skyZenith = new THREE.Color(), skyHorizon = new THREE.Color(), glow = new THREE.Color();
  // The rarity show leans on the whole sky (vfx/showLevels.js): amount, colour, and `turn` for the night of stars.
  const drama = { k: 0, turn: 0, color: new THREE.Color('#ffc02e') };
  let light = 1;
  let hour = 16.5;
  let exposure = 1;

  function apply() {
    const k = lerpKey(hour);
    sunDir.set(Math.sin(k.az) * Math.cos(k.el), Math.sin(k.el), -Math.cos(k.az) * Math.cos(k.el)).normalize();
    k.mixC(k.a.sun, k.b.sun, sun.color);
    sun.intensity = k.si;
    k.mixC(k.a.sky, k.b.sky, hemi.color);
    k.mixC(k.a.ground, k.b.ground, hemi.groundColor);
    hemi.intensity = k.hi;
    k.mixC(k.a.fog, k.b.fog, fogColor);
    k.mixC(k.a.zen, k.b.zen, skyZenith);
    k.mixC(k.a.hor, k.b.hor, skyHorizon);
    k.mixC(k.a.glow, k.b.glow, glow);
    if (drama.k > 0.001) {
      const d = drama.k, c = drama.color;
      skyZenith.lerp(tmpA.copy(c).multiplyScalar(0.09), d * 0.9);
      skyHorizon.lerp(tmpA.copy(c).multiplyScalar(0.6), d * 0.7);
      glow.lerp(c, d * 0.7);
      fogColor.lerp(tmpA.copy(c).multiplyScalar(0.4), d * 0.62);
      hemi.color.lerp(c, d * 0.4);
      hemi.intensity *= 1 - 0.3 * d;
      sun.intensity *= 1 - 0.4 * d;
    }
    scene.fog.color.copy(fogColor);
    scene.background.copy(fogColor);

    light = k.light * (1 - 0.3 * drama.k);
    exposure = k.exp;
    sunColor.copy(sun.color).multiplyScalar(Math.max(0.2, k.si / 3));
  }
  apply();

  const snap = new THREE.Vector3();
  return {
    sun,
    hemi,
    sunDir,
    sunColor,
    skyZenith,
    skyHorizon,
    glow,
    haze: fogColor,
    get light() { return light; },
    get exposure() { return exposure; },
    get hour() { return hour; },
    setHour(h) { hour = ((h % 24) + 24) % 24; apply(); },
    // Night turns the sea moonlit blue instead of only dimming it.
    get waterTone() { return tone.setRGB(1, 1, 1).lerp(MOON_WATER, this.night * 0.85).lerp(tmpA.copy(drama.color).multiplyScalar(0.8), drama.k * 0.6); },
    setDrama(amount, color = null, turn = 0) { drama.k = Math.max(0, Math.min(1, amount)); if (color) drama.color.copy(color); drama.turn = turn * drama.k; },
    get turn() { return drama.turn; },
    // How dark the sky is, 0..1 (stars, moon, lanterns).
    get night() {
      if (hour >= 21 || hour < 4.2) return 1;
      if (hour > 19.6) return (hour - 19.6) / 1.4;
      if (hour < 5.6) return 1 - (hour - 4.2) / 1.4;
      return 0;
    },
    /** How fast the clock runs now: long golden days, a short pretty night. */
    get pace() { return hour >= 20.6 || hour < 4.8 ? 2.4 : hour >= 18 || hour < 7 ? 1 : 0.72; },
    // Night factor 0..1 (fish glow, dusk-only accents).
    get dusk() {
      const h = hour;
      if (h >= 18.5 || h < 5.5) return 1;
      if (h > 17) return (h - 17) / 1.5;
      if (h < 7) return 1 - (h - 5.5) / 1.5;
      return 0;
    },
    // Shadow camera follows the view; snapped to texels so shadows do not shimmer.
    follow(target) {
      const texel = (sc.right - sc.left) / sun.shadow.mapSize.x;
      snap.set(Math.round(target.x / texel) * texel, 0, Math.round(target.z / texel) * texel);
      sun.target.position.copy(snap);
      sun.position.copy(snap).addScaledVector(sunDir, 50);
      sun.target.updateMatrixWorld();
    },
  };
}
