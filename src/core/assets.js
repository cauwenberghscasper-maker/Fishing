// Asset loader: reads the three manifests (fish: Agent C, world + character: Agent D)
// and loads glTF models on demand. Entries without a model path (status "concept")
// or with a failed load simply do not exist for the game: nothing is shown in their place.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { loadClips } from './clips.js';

const MANIFESTS = {
  fish: 'assets/fish/manifest.json',          // Agent C
  world: 'assets/world/manifest.json',        // Agent D
  character: 'assets/character/manifest.json',// Agent D
  gear: 'assets/gear/manifest.json',          // Agent G (keys like "rod.greenheart")
  boats: 'assets/boats/manifest.json',        // Agent G
};

const loader = new GLTFLoader();
loader.setMeshoptDecoder(MeshoptDecoder);

const manifests = Object.fromEntries(Object.keys(MANIFESTS).map((k) => [k, {}]));
const rawManifests = Object.fromEntries(Object.keys(MANIFESTS).map((k) => [k, {}])); // incl. concept-only entries
const gltfCache = new Map(); // "kind/id" -> Promise<gltf|null>

export async function loadManifests() {
  await Promise.all(Object.entries(MANIFESTS).map(async ([kind, url]) => {
    try {
      const res = await fetch(url);
      if (!res.ok) return;
      const json = await res.json();
      rawManifests[kind] = json || {};
      const usable = {};
      for (const [id, entry] of Object.entries(json || {})) {
        // `planned: true` = the file does not exist yet: treat it like a missing entry.
        if (entry && !entry.planned && typeof entry.path === 'string' && entry.path) usable[id] = entry;
      }
      manifests[kind] = usable;
    } catch (err) {
      console.warn(`[assets] manifest ${url} unreadable`, err);
    }
  }));
  return manifests;
}

export function hasAsset(kind, id) {
  return Boolean(manifests[kind]?.[id]);
}

export function assetEntry(kind, id) {
  return manifests[kind]?.[id] || null;
}

export function assetIds(kind) {
  return Object.keys(manifests[kind] || {});
}

// First id in `candidates` that the manifest has (layout files list fallbacks).
export function pickAsset(kind, candidates) {
  const list = Array.isArray(candidates) ? candidates : [candidates];
  return list.find((id) => hasAsset(kind, id)) || null;
}

// Rods are baked into "rod space" vertex by vertex (fishing/rod.js); packed integers would overflow there.
function toFloats(root) {
  root.traverse((o) => {
    if (!o.isMesh) return;
    for (const [name, at] of Object.entries(o.geometry.attributes)) {
      if (at.array instanceof Float32Array || name === 'color' || name.startsWith('skin')) continue;
      const out = new Float32Array(at.count * at.itemSize);
      for (let i = 0; i < at.count; i++) for (let k = 0; k < at.itemSize; k++) out[i * at.itemSize + k] = at.getComponent(i, k);
      o.geometry.setAttribute(name, new THREE.BufferAttribute(out, at.itemSize));
    }
  });
}

function loadGltf(kind, id) {
  const key = `${kind}/${id}`;
  if (!gltfCache.has(key)) {
    const entry = assetEntry(kind, id);
    const promise = !entry ? Promise.resolve(null) : loader.loadAsync(entry.path).then((gltf) => {
      if (kind === 'gear' || id === 'fishing_rod') toFloats(gltf.scene);
      return gltf;
    }).catch((err) => {
      console.warn(`[assets] ${key} failed to load (${entry.path})`, err);
      return null;
    });
    gltfCache.set(key, promise);
  }
  return gltfCache.get(key);
}

// Everything built for the cove is painted with one atlas (and one net texture). The model files carry
// no copy: a material is known by its name (cove_atlas, cove_atlas_ds, cove_glow, cove_net) and gets the
// shared texture here. One instance per name, so the GPU holds one texture and draws can be merged.
const sharedMaterials = new Map();
const sharedTextures = new Map();

function sharedTexture(file) {
  if (!sharedTextures.has(file)) {
    const tex = new THREE.TextureLoader().load(`assets/world/_shared/${file}`);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.flipY = false;               // glTF convention
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.name = file;
    sharedTextures.set(file, tex);
  }
  return sharedTextures.get(file);
}

function dedupeMaterial(mat) {
  if (!mat?.name?.startsWith('cove_')) return mat;
  const key = `${mat.name}|${mat.vertexColors ? 'vc' : ''}|${mat.side}|${mat.flatShading ? 'f' : ''}`;
  const known = sharedMaterials.get(key);
  if (known) return known;
  const net = mat.name.startsWith('cove_net');
  mat.map = sharedTexture(net ? 'cove_net.webp' : 'cove_atlas.webp');
  if (mat.name.startsWith('cove_glow')) mat.emissiveMap = mat.map;
  // Blended, not cut out: from the camera a mesh is thinner than a pixel, and a cut-out turned it into black noise.
  if (net) { mat.transparent = true; mat.alphaTest = 0.02; mat.depthWrite = false; mat.map.anisotropy = 4; }
  sharedMaterials.set(key, mat);
  return mat;
}

// Returns { scene, animations, entry } with a fresh clone, or null when the asset is missing.
export async function loadModel(kind, id) {
  const gltf = await loadGltf(kind, id);
  if (!gltf) return null;
  const entry = assetEntry(kind, id);
  const scene = cloneSkinned(gltf.scene);
  const scale = Number(entry.scale) || 1;
  if (scale !== 1) scene.scale.multiplyScalar(scale);
  scene.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = entry.castShadow !== false;
    o.receiveShadow = entry.receiveShadow !== false;
    o.material = Array.isArray(o.material) ? o.material.map(dedupeMaterial) : dedupeMaterial(o.material);
  });
  const animations = gltf.animations?.length || !entry.clips ? gltf.animations || [] : await loadClips(entry.clips);
  return { scene, animations, entry };
}

/** Fetch and parse a model ahead of time, so placing it later costs nothing. */
export function preloadModel(kind, id) { return loadGltf(kind, id).then(Boolean); }

// Any entry, also concept-only ones (painted previews / hero poses without a model).
export function rawAssetEntry(kind, id) {
  const e = rawManifests[kind]?.[id];
  return e && !e.planned ? e : null;
}

export function getManifests() {
  return manifests;
}
