// Small life round the start island: gulls that wheel and rest on the pier, a string of pennants that
// flaps by the stall, a camp fire, and what the season sheds into the wind. Four draw calls in all.
import * as THREE from 'three';

const GULLS = 5;

// One gull as a flat-shaded mesh; aWing tells the shader how far out on the wing a vertex sits.
function gullGeometry() {
  const pos = [], col = [], wing = [];
  const W = [0.98, 0.97, 0.93], G = [0.62, 0.68, 0.74], K = [0.13, 0.14, 0.18], Y = [1.0, 0.66, 0.2];
  const tri = (a, b, c, color, w = [0, 0, 0]) => { pos.push(...a, ...b, ...c); for (let i = 0; i < 3; i++) { col.push(...color); wing.push(w[i]); } };
  const nose = [0, 0.02, 0.34], tail = [0, 0.03, -0.42], top = [0, 0.11, 0.02], low = [0, -0.09, 0.03], l = [-0.09, 0, 0.03], r = [0.09, 0, 0.03];
  for (const [a, b] of [[top, l], [l, low], [low, r], [r, top]]) { tri(nose, a, b, W); tri(tail, b, a, W); }
  tri([-0.035, 0.03, 0.31], [0.035, 0.03, 0.31], [0, 0, 0.45], Y);
  tri([0, 0.03, -0.3], [-0.12, 0.03, -0.55], [0.12, 0.03, -0.55], W);
  for (const s of [-1, 1]) {
    const a = [s * 0.05, 0.05, 0.16], b = [s * 0.05, 0.05, -0.12], c = [s * 0.5, 0.05, 0.19], d = [s * 0.48, 0.05, -0.06], e = [s * 1.02, 0.05, -0.1];
    tri(a, c, b, G, [0, 1, 0]); tri(b, c, d, G, [0, 1, 1]); tri(c, e, d, K, [1, 2.2, 1]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('aWing', new THREE.Float32BufferAttribute(wing, 1));
  return g;
}

export function createLife({ under, surface, island, lighting, season, getView }) {
  const root = new THREE.Group();
  root.name = 'life';
  under.add(root);
  const light = { value: 1 }, clock = { value: 0 }, warm = { value: new THREE.Color(1, 1, 1) };

  // ---- gulls
  const flap = new THREE.InstancedBufferAttribute(new Float32Array(GULLS * 2), 2).setUsage(THREE.DynamicDrawUsage);   // phase, amplitude
  const gullGeo = gullGeometry();
  gullGeo.setAttribute('aFlap', flap);
  const gullMat = new THREE.ShaderMaterial({
    name: 'Gulls', side: THREE.DoubleSide, uniforms: { uLight: light, uWarm: warm },
    vertexShader: /* glsl */`
      attribute vec3 color; attribute float aWing; attribute vec2 aFlap;
      varying vec3 vCol;
      void main() {
        vec3 p = position;
        float a = sin(aFlap.x) * aFlap.y;
        p.y += aWing * 0.3 * a + max(0.0, aWing - 1.0) * 0.16 * sin(aFlap.x - 0.9) * aFlap.y;
        p.x *= 1.0 - 0.14 * aWing * abs(a);
        if (aFlap.y < 0.0) { p.x *= mix(1.0, 0.16, step(0.5, aWing)); p.z -= aWing * 0.12; p.y = position.y; }   // folded
        vCol = color * (0.78 + 0.3 * step(0.0, p.y));
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: 'varying vec3 vCol; uniform float uLight; uniform vec3 uWarm; void main() { gl_FragColor = vec4(vCol * uWarm * uLight * 0.95, 1.0); }',
  });
  const gulls = new THREE.InstancedMesh(gullGeo, gullMat, GULLS);
  gulls.frustumCulled = false;
  gulls.name = 'gulls';
  root.add(gulls);
  const birds = Array.from({ length: GULLS }, (_, i) => ({ a: i * 1.7, r: 9 + i * 3.6, y: 4.6 + i * 1.1, speed: (i % 2 ? -1 : 1) * (0.2 - i * 0.014), phase: i * 2.1, x: 0, z: 0 }));
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), one = new THREE.Vector3(1, 1, 1), at = new THREE.Vector3(), size = new THREE.Vector3();

  function updateGulls(t) {
    birds.forEach((b, i) => {
      const deck = i === 0 ? island.decks[0] : null;
      if (deck) {   // the first one sits on the pier and looks about
        at.set(deck.x0 + deck.ux * (deck.len - 0.35) + deck.uz * 0.72, deck.height + 0.12, deck.z0 + deck.uz * (deck.len - 0.35) - deck.ux * 0.72);
        e.set(0, 2.4 + Math.sin(t * 0.31) * 0.9 + 0.25 * Math.sin(t * 1.9), 0);
        flap.setXY(i, 0, -1);
        size.copy(one).multiplyScalar(0.9);
      } else {
        const a = b.a + t * b.speed;
        const beat = Math.sin(t * 0.23 + b.phase) > -0.1;   // flap a while, glide a while
        at.set(1 + Math.sin(a) * b.r, b.y + Math.sin(t * 0.5 + b.phase) * 0.7, -10 + Math.cos(a) * b.r * 0.75);
        e.set(0, a + (b.speed > 0 ? Math.PI / 2 : -Math.PI / 2), (b.speed > 0 ? -1 : 1) * 0.3);
        flap.setXY(i, t * 8.5 + b.phase, beat ? 1 : 0.16);
        size.copy(one).multiplyScalar(1.15);
      }
      gulls.setMatrixAt(i, m4.compose(at, q.setFromEuler(e), size));
    });
    gulls.instanceMatrix.needsUpdate = true;
    flap.needsUpdate = true;
  }

  // ---- pennants: a rope from the lantern post to the stall, little sailcloth flags along it
  function pennants(from, to, n = 9) {
    const pos = [], col = [], tip = [];
    const colors = ['#e4523b', '#fff1cf', '#1fa79a', '#f4b53f'].map((c) => new THREE.Color(c));
    const p = (k, drop = 0) => [THREE.MathUtils.lerp(from.x, to.x, k), THREE.MathUtils.lerp(from.y, to.y, k) - Math.sin(k * Math.PI) * 0.42 - drop, THREE.MathUtils.lerp(from.z, to.z, k)];
    for (let i = 0; i < n; i++) {
      const c = colors[i % colors.length], k0 = (i + 0.12) / n, k1 = (i + 0.88) / n;
      pos.push(...p(k0), ...p(k1), ...p((k0 + k1) / 2, 0.42));
      for (let j = 0; j < 3; j++) { col.push(c.r, c.g, c.b); tip.push(j === 2 ? 1 : 0, i * 0.8); }
      const rope = [0.35, 0.25, 0.15];
      const a = p(i / n), b = p((i + 1) / n), a2 = [a[0], a[1] - 0.025, a[2]], b2 = [b[0], b[1] - 0.025, b[2]];
      pos.push(...a, ...b, ...a2, ...b, ...b2, ...a2);
      for (let j = 0; j < 6; j++) { col.push(...rope); tip.push(0, 0); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setAttribute('aTip', new THREE.Float32BufferAttribute(tip, 2));
    const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      name: 'Pennants', side: THREE.DoubleSide, uniforms: { uTime: clock, uLight: light, uWarm: warm },
      vertexShader: /* glsl */`
        attribute vec3 color; attribute vec2 aTip; uniform float uTime; varying vec3 vCol;
        void main() {
          vec3 p = position;
          float w = sin(uTime * 3.4 + aTip.y) * 0.6 + sin(uTime * 1.3 + aTip.y * 0.5) * 0.4;
          p.z += aTip.x * (0.1 + 0.13 * w); p.x += aTip.x * 0.06 * w; p.y += aTip.x * 0.05 * w * w;
          vCol = color * (0.92 + aTip.x * 0.16 * w);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: 'varying vec3 vCol; uniform float uLight; uniform vec3 uWarm; void main() { gl_FragColor = vec4(vCol * uWarm * uLight * 0.95, 1.0); }',
    }));
    mesh.name = 'pennants';
    root.add(mesh);
    return mesh;
  }
  const L = island.layout.pennants;
  const flags = L ? pennants(new THREE.Vector3(...L.from), new THREE.Vector3(...L.to)) : null;

  // ---- camp fire: two crossed flames drawn by the shader
  const c = island.layout.camp;
  const fire = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.95), new THREE.ShaderMaterial({
    name: 'CampFire', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: clock },
    vertexShader: /* glsl */`
      varying vec2 vUv;
      void main() { vUv = uv; vec4 mv = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0); mv.xy += position.xy; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: /* glsl */`
      uniform float uTime; varying vec2 vUv;
      void main() {
        vec2 p = vec2((vUv.x - 0.5) * 2.0, vUv.y);
        p.x += (sin(p.y * 7.0 - uTime * 6.0) * 0.16 + sin(p.y * 13.0 - uTime * 9.3) * 0.08) * p.y;
        float tongue = (1.0 - p.y) * (0.72 + 0.12 * sin(uTime * 11.0)) * smoothstep(0.0, 0.16, p.y);
        float f = smoothstep(tongue, tongue * 0.25, abs(p.x)) * step(0.02, tongue);
        vec3 col = mix(vec3(1.5, 0.32, 0.05), vec3(2.2, 1.35, 0.4), smoothstep(0.35, 0.95, f * (1.15 - p.y)));
        gl_FragColor = vec4(col * f, 1.0);
      }`,
  }));
  const fx = c.x + Math.sin(c.rot) * 1.2, fz = c.z + Math.cos(c.rot) * 1.2;
  fire.position.set(fx, island.groundAt(fx, fz) + 0.5, fz);
  fire.name = 'camp-fire';
  surface.add(fire);   // see-through things draw after the water

  // ---- the season in the air: blossom, sun motes, golden leaves, big soft snowflakes
  const AIR = {
    bloom: { color: '#ffc3d8', size: 0.12, fall: 0.35, wind: 0.7, n: 46 },
    calm: { color: '#fff0b0', size: 0.055, fall: -0.05, wind: 0.25, n: 34 },
    run: { color: '#ffa63d', size: 0.14, fall: 0.5, wind: 0.9, n: 40 },
    storm: { color: '#ffffff', size: 0.1, fall: 0.7, wind: 0.8, n: 80 },
  }[season?.id] ?? null;
  let air = null;
  if (AIR) {
    const seed = new Float32Array(AIR.n * 3);
    for (let i = 0; i < seed.length; i++) seed[i] = Math.random();
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(seed, 3));
    air = new THREE.Points(g, new THREE.ShaderMaterial({
      name: 'SeasonAir', transparent: true, depthWrite: false,
      uniforms: { uTime: clock, uAt: { value: new THREE.Vector3() }, uColor: { value: new THREE.Color(AIR.color) }, uLight: light, uSet: { value: new THREE.Vector3(AIR.size, AIR.fall, AIR.wind) }, uPx: { value: 900 } },
      vertexShader: /* glsl */`
        uniform float uTime, uPx; uniform vec3 uAt, uSet; varying float vSpin;
        void main() {
          vec3 box = vec3(16.0, 7.0, 18.0);
          vec3 p = position * box;
          p.x += uTime * uSet.z * (0.7 + position.y * 0.6) + sin(uTime * 0.9 + position.z * 30.0) * 0.5;
          p.y -= uTime * uSet.y * (0.7 + position.x * 0.6);
          p.z += sin(uTime * 0.6 + position.x * 40.0) * 0.6;
          p = mod(p - uAt, box) - box * 0.5 + uAt; p.y = mod(p.y, box.y) + 0.1;
          vSpin = uTime * (1.0 + position.x * 2.0) + position.y * 20.0;
          vec4 mv = viewMatrix * vec4(p, 1.0);
          gl_PointSize = clamp(uSet.x * uPx / -mv.z, 1.5, 26.0) * step(1.5, -mv.z);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */`
        uniform vec3 uColor; uniform float uLight; varying float vSpin;
        void main() {
          vec2 c = gl_PointCoord - 0.5; c = mat2(cos(vSpin), -sin(vSpin), sin(vSpin), cos(vSpin)) * c;
          float a = smoothstep(0.5, 0.36, length(c * vec2(1.0, 1.35 + 0.6 * sin(vSpin * 1.7))));
          gl_FragColor = vec4(uColor * (0.45 + 0.6 * uLight), a * 0.85);
        }`,
    }));
    air.frustumCulled = false;
    air.renderOrder = 30;
    air.name = 'season-air';
    surface.add(air);
  }

  return {
    root,
    gulls,
    flags,
    setPixelScale(px) { if (air) air.material.uniforms.uPx.value = px; },
    update(t) {
      clock.value = t;
      light.value = lighting.light;
      warm.value.copy(lighting.sunColor).lerp(lighting.hemi.color, 0.45);
      updateGulls(t);
      const v = getView();
      if (air) air.material.uniforms.uAt.value.set(v.x, 0, v.z);
    },
  };
}
