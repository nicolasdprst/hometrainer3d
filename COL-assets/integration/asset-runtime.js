// Exemples pour COL. À brancher sur les secteurs existants, pas un moteur complet.
import { Box3, Vector3, Quaternion, Matrix4, InstancedMesh, Group, AnimationMixer } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkeleton } from 'three/addons/utils/SkeletonUtils.js';
const assetBase = (import.meta.env?.BASE_URL ?? '/') + 'col-assets/';
const loader = new GLTFLoader();
const cache = new Map();
const up = new Vector3(0, 1, 0);
export async function loadManifest() {
  const r = await fetch(assetBase + 'manifest.json');
  if (!r.ok) throw new Error('Manifest COL: ' + r.status);
  const m = await r.json();
  return new Map(m.assets.map(a => [a.id, a]));
}
export function loadModel(asset, level = 0) {
  const path = asset.lods.find(l => l.level === level)?.path ?? asset.path;
  if (!cache.has(path)) {
    cache.set(path, loader.loadAsync(assetBase + path).catch(error => {
      cache.delete(path); throw error;
    }));
  }
  return cache.get(path);
}
function adjustment(scene) {
  scene.updateMatrixWorld(true);
  const b = new Box3().setFromObject(scene);
  if (b.isEmpty()) throw new Error('Empty asset bounding box');
  const center = b.getCenter(new Vector3());
  return {
    height: Math.max(0.001, b.max.y - b.min.y),
    origin: new Matrix4().makeTranslation(-center.x, -b.min.y, -center.z)
  };
}
export async function makeStaticBatch(asset, placements, level = 0) {
  const { scene } = await loadModel(asset, level);
  const { height, origin } = adjustment(scene);
  const group = new Group();
  const pos = new Vector3(), q = new Quaternion(), scale = new Vector3();
  const transforms = placements.map(p => {
    const s = p.height / height;
    if (!Number.isFinite(s) || s <= 0) throw new Error('Invalid placement height');
    return new Matrix4().compose(pos.set(p.x,p.y,p.z),
      q.setFromAxisAngle(up,p.yaw ?? 0), scale.setScalar(s)).multiply(origin);
  });
  scene.traverse(mesh => {
    if (!mesh.isMesh) return;
    if (mesh.isSkinnedMesh || mesh.morphTargetInfluences?.length)
      throw new Error('Skinned/morph models cannot use this static batch');
    const inst = new InstancedMesh(mesh.geometry, mesh.material, placements.length);
    for (let i=0;i<transforms.length;i++)
      inst.setMatrixAt(i, transforms[i].clone().multiply(mesh.matrixWorld));
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
    inst.castShadow = false; // enable only selected nearby batches
    inst.receiveShadow = true;
    group.add(inst);
  });
  return { group, dispose() {
    group.removeFromParent();
    for (const mesh of group.children) mesh.dispose();
    group.clear(); // geometry/material shared by cache; do not dispose here
  }};
}
export async function makeAnimatedActor(asset, p, clipPattern = /\|Idle$|^Idle$/i) {
  const gltf = await loadModel(asset);
  const model = cloneSkeleton(gltf.scene);
  const { height, origin } = adjustment(model);
  const scale = p.height / height;
  const holder = new Group(), normalizer = new Group();
  normalizer.matrixAutoUpdate = false;
  normalizer.matrix.makeScale(scale,scale,scale).multiply(origin);
  holder.position.set(p.x,p.y,p.z); holder.rotation.y = p.yaw ?? 0;
  normalizer.add(model); holder.add(normalizer);
  const mixer = new AnimationMixer(model);
  const clip = gltf.animations.find(c => clipPattern.test(c.name));
  let action = null;
  if (clip) {
    action = mixer.clipAction(clip).play();
    action.time = ((p.phase ?? 0) % 1) * clip.duration;
  }
  // clip null is intentional for the rigged spectators; use a compatible clip later.
  return { holder, model, mixer, clip, action, dispose() {
    mixer.stopAllAction(); mixer.uncacheRoot(model);
    holder.removeFromParent();
    const skeletons = new Set();
    model.traverse(o => { if (o.isSkinnedMesh) skeletons.add(o.skeleton); });
    for (const skeleton of skeletons) skeleton.dispose();
  }};
}
// At the end of the session ONLY when no asset instances remain:
// await disposeModelCache()
export async function disposeModelCache() {
  const models = await Promise.allSettled([...cache.values()]);
  const geometries = new Set(), materials = new Set(), textures = new Set(), skeletons = new Set();
  for (const result of models) if (result.status === 'fulfilled') {
    result.value.scene.traverse(o => {
      if (!o.isMesh) return;
      geometries.add(o.geometry);
      if (o.isSkinnedMesh) skeletons.add(o.skeleton);
      for (const m of [].concat(o.material)) {
        materials.add(m);
        for (const value of Object.values(m)) if (value?.isTexture) textures.add(value);
      }
    });
  }
  for (const x of skeletons) x.dispose();
  for (const x of geometries) x.dispose();
  for (const x of textures) x.dispose();
  for (const x of materials) x.dispose();
  cache.clear();
}
