// The sea parts: two walls of water rise on either side of the place where the fish will come out, with a
// dark trench of light between them. One draw call for both walls, one for the trench.
import * as THREE from 'three';
import { vfxTexture } from './assets.js';

export function createParting() {
  const wall = new THREE.PlaneGeometry(1, 1, 36, 10);
  const geo = new THREE.InstancedBufferGeometry();
  geo.index = wall.index;
  geo.setAttribute('position', wall.attributes.position);
  geo.setAttribute('uv', wall.attributes.uv);
  geo.setAttribute('aSide', new THREE.InstancedBufferAttribute(new Float32Array([-1, 1]), 1));
  geo.instanceCount = 2;
  const uniforms = {
    uTime: { value: 0 }, uRise: { value: 0 }, uBase: { value: new THREE.Vector3() }, uSize: { value: new THREE.Vector3(2.2, 3, 14) },   // half gap, height, depth
    uMap: { value: vfxTexture('tx_wave', { repeat: true }) }, uDeep: { value: new THREE.Color('#0a6f86') }, uCrest: { value: new THREE.Color('#d8fff6') }, uGlow: { value: new THREE.Color('#ffd97a') },
  };
  const walls = new THREE.Mesh(geo, new THREE.ShaderMaterial({
    name: 'SeaWalls', uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: /* glsl */`
      attribute float aSide;
      uniform float uTime, uRise; uniform vec3 uBase, uSize;
      varying vec2 vUv; varying float vSide;
      void main() {
        vUv = uv; vSide = aSide;
        float along = uv.x, h = uv.y;
        // Highest beside the fish, lower towards the viewer, with a rolling top that curls inwards.
        float hump = smoothstep(0.0, 0.22, along) * (1.0 - 0.55 * smoothstep(0.35, 1.0, along));
        float top = uSize.y * hump * uRise * (1.0 + 0.1 * sin(along * 17.0 + uTime * 2.2 + aSide) + 0.05 * sin(along * 41.0 - uTime * 3.1));
        float lean = h * h * (0.42 + 0.14 * sin(along * 11.0 + uTime * 1.7)) - h * 0.75;
        vec3 p = uBase;
        p.x += aSide * (uSize.x * (0.8 + along * 0.75) * mix(0.35, 1.0, uRise) - lean * uSize.y * 0.45);
        p.y += h * top - 0.05;
        p.z += mix(-0.6, uSize.z * 0.78, along);
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: /* glsl */`
      uniform sampler2D uMap; uniform float uTime, uRise; uniform vec3 uDeep, uCrest, uGlow;
      varying vec2 vUv; varying float vSide;
      void main() {
        vec3 t = texture2D(uMap, vec2(vUv.x * 2.2 + vSide * 0.3, vUv.y * 0.9 - uTime * 0.55)).rgb;
        float w = dot(t, vec3(0.33));
        float crest = smoothstep(0.72, 0.98, vUv.y + (w - 0.5) * 0.35);
        vec3 col = mix(uDeep * (0.55 + 1.1 * w), t * 1.15, 0.45);
        col += uGlow * pow(1.0 - vUv.y, 2.5) * 0.7;
        col = mix(col, uCrest, crest);
        float a = smoothstep(0.0, 0.22, vUv.y) * (1.0 - smoothstep(0.93, 1.0, vUv.y + (w - 0.5) * 0.12)) * smoothstep(0.0, 0.06, vUv.x) * (1.0 - smoothstep(0.86, 1.0, vUv.x));
        gl_FragColor = vec4(col, a * 0.94 * smoothstep(0.0, 0.25, uRise));
      }`,
  }));
  walls.frustumCulled = false;
  walls.renderOrder = 44;
  const trench = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    name: 'SeaTrench', uniforms, transparent: true, depthWrite: false,
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */`
      uniform float uRise, uTime; uniform vec3 uDeep, uGlow; varying vec2 vUv;
      void main() {
        float x = abs(vUv.x - 0.5) * 2.0, z = vUv.y;
        float heart = exp(-pow(x * 3.4, 2.0)) * exp(-pow((z - 0.8) * 4.0, 2.0));
        vec3 col = uDeep * 0.2 + uGlow * heart * (0.55 + 0.06 * sin(uTime * 7.0));
        float a = (1.0 - smoothstep(0.62, 1.0, x)) * smoothstep(0.0, 0.25, z) * (1.0 - smoothstep(0.86, 1.0, z));
        gl_FragColor = vec4(col, a * 0.75 * uRise);
      }`,
  }));
  trench.renderOrder = 42;
  trench.frustumCulled = false;
  const group = new THREE.Group();
  group.add(trench, walls);
  return {
    group,
    uniforms,
    place(x, y, z, half, height, depth) {
      uniforms.uBase.value.set(x, y, z);
      uniforms.uSize.value.set(half, height, depth);
      trench.position.set(x, y + 0.03, z + depth * 0.28);
      trench.scale.set(half * 2.9, 1, depth);
    },
    update(time, rise, light) {
      uniforms.uTime.value = time;
      uniforms.uRise.value = rise;
      uniforms.uDeep.value.set('#0a7c8e').multiplyScalar(0.5 + 0.6 * light);
      group.visible = rise > 0.01;
    },
    dispose() { group.removeFromParent(); geo.dispose(); trench.geometry.dispose(); walls.material.dispose(); trench.material.dispose(); },
  };
}
