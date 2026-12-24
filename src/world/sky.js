// The sky above the sea: painted gradient, a low sun or moon with a warm glow, soft cumulus and the
// blue outlines of far islands on the horizon. One draw call; drawn first, behind everything.
import * as THREE from 'three';
import { GLSL_NOISE } from './glslNoise.js';

export function createSky() {
  const uniforms = {
    uZenith: { value: new THREE.Color('#4fb4d8') },
    uHorizon: { value: new THREE.Color('#ffe2b0') },
    uGlow: { value: new THREE.Color('#ffd08a') },
    uHaze: { value: new THREE.Color('#a8dcd2') },
    uSunDir: { value: new THREE.Vector3(0, 0.4, -1) },
    uNight: { value: 0 },
    uTime: { value: 0 },
    uTurn: { value: 0 },   // the secret show: day turns into a slow whirl of stars
  };
  const material = new THREE.ShaderMaterial({
    name: 'CoveSky',
    uniforms,
    side: THREE.BackSide,
    depthWrite: false,
    depthTest: false,
    fog: false,
    vertexShader: /* glsl */`
      varying vec3 vDir;
      void main() {
        vDir = position;
        gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uZenith, uHorizon, uGlow, uHaze, uSunDir;
      uniform float uNight, uTime, uTurn;
      varying vec3 vDir;
      ${GLSL_NOISE}
      // Outline of one far island: centre, half width (radians), height (sine of the elevation).
      float isle(float az, float at, float w, float h, float rough) {
        float d = (az - at) / w;
        if (abs(d) > 1.0) return 0.0;
        float body = 1.0 - d * d;
        return h * body * (0.72 + 0.5 * vnoise(vec2(az * rough, at * 7.0)) + 0.12 * vnoise(vec2(az * rough * 5.0, 3.0)));
      }
      void main() {
        vec3 d = normalize(vDir);
        float up = d.y;
        vec3 col = mix(uHorizon, uZenith, smoothstep(0.0, 0.34, up));
        // Warm light round the sun, strongest along the horizon.
        float s = max(dot(d, normalize(uSunDir)), 0.0);
        vec2 flatSun = normalize(uSunDir.xz + 1e-4), flatDir = normalize(d.xz + 1e-4);
        float along = max(dot(flatSun, flatDir), 0.0);
        col = mix(col, uGlow, 0.55 * pow(along, 5.0) * (1.0 - smoothstep(0.0, 0.3, up)));
        col += uGlow * (pow(s, 24.0) * 0.35 + pow(s, 260.0) * 1.2);
        col += uGlow * smoothstep(0.99925, 0.9995, s) * (uNight > 0.5 ? 1.6 : 4.0);

        // Cumulus along the horizon, thinner higher up: lit from the sun's side, cool underneath.
        float az = atan(d.x, -d.z);
        vec2 cp = vec2(az * 3.4 + uTime * 0.0025, up * 11.0);
        float shape = fbm3(cp * 1.25 + 4.0) + 0.45 * fbm3(cp * 3.1 - 2.0);
        float band = smoothstep(0.015, 0.075, up) * (1.0 - smoothstep(0.16, 0.42, up));
        float cloud = smoothstep(0.06, 0.26, shape + band * 0.5 - 0.36) * band;
        float lit = smoothstep(-0.25, 0.45, fbm3((cp + vec2(flatSun.x * 0.12, 0.16)) * 1.25 + 4.0) - fbm3(cp * 1.25 + 4.0) + 0.2);
        vec3 cloudCol = mix(mix(uZenith, uHorizon, 0.55) * 0.9, mix(vec3(1.0), uGlow, 0.35) * 1.12, 1.0 - lit * 0.65);
        cloudCol = mix(cloudCol, uZenith * 1.4, uNight * 0.75);
        col = mix(col, cloudCol, cloud * 0.95);

        // Stars.
        if (uNight > 0.01) {
          vec2 g = vec2(az * 46.0, up * 60.0);
          float h = fract(sin(dot(floor(g), vec2(127.1, 311.7))) * 43758.5);
          float tw = 0.6 + 0.4 * sin(uTime * 2.0 + h * 40.0);
          col += vec3(0.9, 0.95, 1.0) * step(0.965, h) * smoothstep(0.35, 0.0, length(fract(g) - 0.5)) * tw * uNight * smoothstep(0.03, 0.14, up) * (1.0 - cloud);
        }

        if (uTurn > 0.01) {
          vec2 c = vec2(az * 1.1, up * 1.5 - 0.62);
          float r = length(c), a = atan(c.y, c.x) + 1.6 / (r + 0.25) - uTime * 0.25;
          float arms = 0.5 + 0.5 * sin(a * 3.0 + r * 5.0);
          float dust = fbm3(vec2(cos(a), sin(a)) * (r * 2.6) + 3.0) * 0.5 + 0.5;
          vec3 whirl = mix(uZenith * 0.5, uGlow * 0.8, arms * dust * smoothstep(1.4, 0.1, r) * 0.75) + uGlow * exp(-r * r * 9.0) * 0.7;
          vec2 g = vec2(a * 9.0, r * 26.0);
          float h = fract(sin(dot(floor(g), vec2(127.1, 311.7))) * 43758.5);
          whirl += vec3(1.0, 0.96, 1.0) * step(0.9, h) * smoothstep(0.4, 0.0, length(fract(g) - 0.5)) * 1.4;
          col = mix(col, whirl, uTurn * smoothstep(-0.02, 0.1, up));
        }

        // Far islands: two layers, paler with distance.
        float far = max(isle(az, -0.42, 0.34, 0.05, 9.0), max(isle(az, 0.95, 0.4, 0.042, 8.0), isle(az, 2.7, 0.5, 0.04, 7.0)));
        float near = max(isle(az, 0.2, 0.17, 0.034, 22.0), max(isle(az, -1.25, 0.26, 0.05, 15.0), isle(az, -2.5, 0.3, 0.04, 14.0)));
        vec3 land = mix(uHaze, uZenith * vec3(0.55, 0.72, 0.85), 0.55);
        col = mix(col, mix(land, uHorizon, 0.45), smoothstep(-0.0012, 0.0012, far - up));
        col = mix(col, mix(land, uHorizon, 0.12), smoothstep(-0.0012, 0.0012, near - up));
        // Sea haze: the horizon melts into the fogged water.
        col = mix(col, uHaze, 1.0 - smoothstep(-0.002, 0.02, up));
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(100, 24, 16), material);
  mesh.name = 'sky';
  mesh.frustumCulled = false;
  mesh.renderOrder = -1000;
  return {
    mesh,
    update(time, lighting) {
      uniforms.uTime.value = time;
      uniforms.uZenith.value.copy(lighting.skyZenith);
      uniforms.uHorizon.value.copy(lighting.skyHorizon);
      uniforms.uGlow.value.copy(lighting.glow);
      uniforms.uHaze.value.copy(lighting.haze);
      uniforms.uSunDir.value.copy(lighting.sunDir);
      uniforms.uNight.value = lighting.night;
      uniforms.uTurn.value = lighting.turn;
    },
  };
}
