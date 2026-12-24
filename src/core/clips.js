// The animation clips all four fishers share, packed small (they have one skeleton and used to carry
// four copies of the same tracks). File layout: u32 header length, JSON header, int16 samples.
// Header: { clips: [{ name, dur, n, tracks: [[node, 'r' | 't' | 's', offset, constant]] }] }.
import * as THREE from 'three';

const cache = new Map(); // url -> Promise<AnimationClip[]>

function decode(buffer) {
  const headLen = new DataView(buffer).getUint32(0, true);
  const { clips } = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, headLen)));
  const data = new Int16Array(buffer, 4 + headLen);
  return clips.map(({ name, dur, n, tracks }) => {
    const times = new Float32Array(n);
    for (let i = 0; i < n; i++) times[i] = (i / (n - 1)) * dur;
    const out = tracks.map(([node, kind, at, constant]) => {
      const width = kind === 'r' ? 4 : 3;
      const unit = kind === 'r' ? 32767 : 4096;
      const values = new Float32Array((constant ? 1 : n) * width);
      for (let i = 0; i < values.length; i++) values[i] = data[at + i] / unit;
      const target = THREE.PropertyBinding.sanitizeNodeName(node);
      const t = constant ? times.subarray(0, 1) : times;
      if (kind === 'r') return new THREE.QuaternionKeyframeTrack(`${target}.quaternion`, t, values);
      return new THREE.VectorKeyframeTrack(`${target}.${kind === 't' ? 'position' : 'scale'}`, t, values);
    });
    return new THREE.AnimationClip(name, dur, out);
  });
}

export function loadClips(url) {
  if (!cache.has(url)) {
    cache.set(url, fetch(url).then((r) => {
      if (!r.ok) throw new Error(`${r.status} ${url}`);
      return r.arrayBuffer();
    }).then(decode).catch((err) => {
      console.warn('[clips] not loaded', err);
      return [];
    }));
  }
  return cache.get(url);
}
