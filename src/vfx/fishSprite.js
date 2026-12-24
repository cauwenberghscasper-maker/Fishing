// A painted fish as a living strip: it bends along an arc, swims, opens its jaws (the picture is split
// at the mouth and both halves turn round the hinge) and shows teeth and a dark throat. Mutations
// repaint it from `paint` in data/variants-look.json. Two meshes: `maw` is drawn behind the fish it
// holds, `body` in front of it.
import * as THREE from 'three';
import { vfxTexture } from './assets.js';

const grid = (() => {
  const g = new THREE.PlaneGeometry(1, 1, 36, 12);
  const uv = g.attributes.uv;
  // Room round the picture for the open jaws.
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 1.16 - 0.02, uv.getY(i) * 1.8 - 0.4);
  return g;
})();

const vertexShader = /* glsl */`
  uniform vec3 uBase, uRight;
  uniform vec4 uArc;       // start angle, curvature, slide along the arc, time
  uniform vec4 uBody;      // where the tail starts on the arc, length, height, wave size
  uniform vec4 uAxis;      // tail x, tail y, mouth x, mouth y
  varying vec2 vUv;
  varying float vY;
  void main() {
    vUv = uv;
    float s = uBody.x + uv.x * uBody.y + uArc.z;
    float a0 = uArc.x, k = uArc.y;
    float a = s > 0.0 ? a0 - k * s : a0;
    vec2 p = s > 0.0 ? vec2(sin(a0) - sin(a), cos(a) - cos(a0)) / k : s * vec2(cos(a0), sin(a0));
    float axis = mix(uAxis.y, uAxis.w, clamp((uv.x - uAxis.x) / (uAxis.z - uAxis.x), -0.15, 1.15));
    float wave = uBody.w * (sin(s * 2.1 - uArc.w * 5.2) * 0.7 + sin(s * 3.7 - uArc.w * 8.0) * 0.3) * smoothstep(0.0, 1.2, abs(s));
    p += vec2(-sin(a), cos(a)) * ((uv.y - axis) * uBody.z + wave);
    vec3 world = uBase + uRight * p.x + vec3(0.0, p.y, 0.0);
    vY = world.y;
    gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
  }`;

const fragmentShader = /* glsl */`
  uniform sampler2D uMap, uOver;
  uniform vec4 uMouth;     // hinge x, mouth y, how far open (radians), tooth size
  uniform float uAspect, uMaw, uFade, uClip, uShine, uTime, uDark;
  uniform vec3 uGain, uRim, uGlow;
  uniform vec2 uLight;     // direction of the light on the picture
  uniform vec3 uLo, uHi, uOverTint;   // mutation: dark and light end of the repaint, glow of the pattern
  uniform vec4 uPaint;     // repaint amount, pattern amount, pattern scale, rainbow
  varying vec2 vUv;
  varying float vY;
  const float H = 1.5708;
  vec4 pic(vec2 uv) {
    if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) return vec4(0.0);
    return texture2D(uMap, uv);
  }
  void main() {
    if (vY < uClip) discard;
    vec2 q = vec2(vUv.x - uMouth.x, (vUv.y - uMouth.y) * uAspect);
    float r = length(q), th = atan(q.y, q.x), jaw = 1.0 - uMouth.x;
    float up = uMouth.z * 0.5, lo = uMouth.z * 0.5;
    vec2 uv = vUv;
    bool gap = false;
    if (uMouth.z > 0.001 && abs(th) < H) {
      if (th > up) th = (th - up) * H / (H - up);
      else if (th < -lo) th = (th + lo) * H / (H - lo);
      else gap = true;
      if (!gap) uv = uMouth.xy + vec2(cos(th), sin(th) / uAspect) * r;
    }
    vec4 c = gap ? vec4(0.0) : pic(uv);
    vec3 shineOn = vec3(0.0);
    if (gap) {
      // The edge of each jaw at this distance from the hinge: teeth stand on it.
      float jawUp = pic(uMouth.xy + vec2(r, 0.02 / uAspect)).a, jawLo = pic(uMouth.xy + vec2(r, -0.02 / uAspect)).a;
      float along = r / jaw;
      if (uMaw > 0.5) {
        float depth = 1.0 - smoothstep(0.25, 0.95, along);
        c = vec4(mix(vec3(0.3, 0.03, 0.06), vec3(0.05, 0.0, 0.015), depth), min(jawUp, jawLo) * depth);
      } else if (uMouth.w > 0.0) {
        float t = 1.0 - abs(fract(r / (uMouth.w * 0.9)) - 0.5) * 2.0;
        float len = uMouth.w * t * smoothstep(0.12, 0.3, along) * (1.0 - smoothstep(0.86, 0.98, along));
        float tooth = max(step((up - th) * r, len) * step(0.5, jawUp), step((th + lo) * r, len) * step(0.5, jawLo));
        c = vec4(vec3(1.0, 0.96, 0.84) * (0.72 + 0.28 * t), tooth);
      }
    } else if (uMaw > 0.5) c = vec4(0.0);
    else if (uPaint.x + uPaint.y + uPaint.w > 0.0) {
      float l = dot(c.rgb, vec3(0.3, 0.55, 0.15));
      float k = clamp(sqrt(l) * 1.25, 0.0, 1.0);
      c.rgb = mix(c.rgb, mix(uLo, uHi, smoothstep(0.05, 0.85, k)) * (0.55 + 0.75 * k), uPaint.x);
      vec3 o = texture2D(uOver, vec2(uv.x, uv.y * uAspect) * uPaint.z + vec2(uTime * 0.05, 0.0)).rgb;
      shineOn = o * o * uOverTint * uPaint.y;
      if (uPaint.w > 0.0) {
        vec3 rainbow = 0.5 + 0.5 * cos(6.2832 * (uv.x * 1.1 + uv.y * 0.5 - uTime * 0.35 + vec3(0.0, 0.33, 0.67)));
        c.rgb = mix(c.rgb, rainbow * (0.35 + 1.1 * k), uPaint.w);
      }
    }
    c.a *= smoothstep(0.0, 0.3, vY - uClip);   // the sea closes softly round it
    if (c.a < 0.02) discard;
    // Wet and sunlit: a bright edge towards the light and a sheen that runs along the body.
    float edge = gap ? 0.0 : c.a * (1.0 - pic(uv + uLight * vec2(0.014, 0.014 / uAspect)).a);
    float rimAll = gap ? 0.0 : c.a * (1.0 - min(min(pic(uv + vec2(0.012, 0.0)).a, pic(uv - vec2(0.012, 0.0)).a), min(pic(uv + vec2(0.0, 0.012 / uAspect)).a, pic(uv - vec2(0.0, 0.012 / uAspect)).a)));
    float sheen = exp(-pow((vUv.x + (vUv.y - 0.5) * 0.25 - uShine) * 7.0, 2.0)) * (1.0 - uMaw);
    vec3 col = c.rgb * uGain * (1.0 + sheen * 0.9) + uRim * (edge * 0.85 + sheen * 0.07) + shineOn + uGlow * (0.06 + rimAll * 1.5) * (1.0 - uMaw);
    // Before the reveal only the outline shows, lit from behind.
    col = mix(col, vec3(0.004, 0.006, 0.02) + (uRim * 0.35 + uGlow) * rimAll * 1.6, uDark);
    gl_FragColor = vec4(col, c.a * uFade);
  }`;

export function createFishSprite(art, { order = 60, look = null } = {}) {
  const uniforms = {
    uMap: { value: art.tex }, uAspect: { value: art.aspect }, uFade: { value: 1 }, uClip: { value: -99 }, uShine: { value: -1 }, uTime: { value: 0 }, uDark: { value: 0 },
    uBase: { value: new THREE.Vector3() }, uRight: { value: new THREE.Vector3(1, 0, 0) },
    uArc: { value: new THREE.Vector4(1.5, 0.1, 0, 0) }, uBody: { value: new THREE.Vector4(0, 1, art.aspect, 0) },
    uAxis: { value: new THREE.Vector4(art.tx, art.ty, art.hx, art.hy) }, uMouth: { value: new THREE.Vector4(art.hx, art.hy, 0, 0) },
    uGain: { value: new THREE.Color(1.3, 1.3, 1.3) }, uRim: { value: new THREE.Color('#fff0c8') }, uGlow: { value: new THREE.Color(0, 0, 0) },
    uLight: { value: new THREE.Vector2(-0.6, 0.8) },
    uOver: { value: null }, uLo: { value: new THREE.Color() }, uHi: { value: new THREE.Color() }, uOverTint: { value: new THREE.Color() }, uPaint: { value: new THREE.Vector4() },
  };
  function setLook(l) {
    const paint = l?.paint;
    uniforms.uPaint.value.set(paint?.amount ?? 0, paint?.pattern ?? 0, paint?.scale ?? 1.6, paint?.rainbow ?? 0);
    uniforms.uOver.value = vfxTexture(paint?.texture || 'ov_gilt', { repeat: true });
    if (!paint) return;
    uniforms.uLo.value.set(paint.lo || '#000000');
    uniforms.uHi.value.set(paint.hi || '#ffffff');
    uniforms.uOverTint.value.set(paint.patternColor || paint.hi || '#ffffff');
    uniforms.uGlow.value.set(paint.glow || l.color || '#000000');
  }
  setLook(look);
  const make = (maw, renderOrder) => {
    const mesh = new THREE.Mesh(grid, new THREE.ShaderMaterial({
      name: 'PaintedFish', uniforms: { ...uniforms, uMaw: { value: maw } }, vertexShader, fragmentShader, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    }));
    mesh.frustumCulled = false;
    mesh.renderOrder = renderOrder;
    return mesh;
  };
  const group = new THREE.Group();
  group.add(make(1, 50), make(0, order));
  return {
    group, art, uniforms, setLook,
    /** Jaws: 0 shut .. 1 as wide as this fish can. */
    setJaws(k, teeth = 0) { uniforms.uMouth.value.z = Math.max(0, k) * art.open; uniforms.uMouth.value.w = teeth; },
    dispose() { group.removeFromParent(); for (const m of group.children) m.material.dispose(); },
  };
}

/** Point on the arc the strips follow, in the picture plane: x to the right, y up, a = direction. */
export function arcPoint(a0, k, s, out = {}) {
  const a = s > 0 ? a0 - k * s : a0;
  out.x = s > 0 ? (Math.sin(a0) - Math.sin(a)) / k : s * Math.cos(a0);
  out.y = s > 0 ? (Math.cos(a) - Math.cos(a0)) / k : s * Math.sin(a0);
  out.a = a;
  return out;
}
