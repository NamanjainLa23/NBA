// Realistic people: Microsoft Rocketbox avatars (MIT) and their motion clips.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';

const LOWER = /^Bip01(_Pelvis|_[LR]_(Thigh|Calf|Foot|Toe0))?$/;
const FANS = ['Male_Adult_01', 'Male_Adult_04', 'Male_Adult_06', 'Male_Adult_09', 'Male_Adult_10', 'Male_Adult_12',
  'Female_Adult_01', 'Female_Adult_03', 'Female_Adult_04', 'Female_Adult_05', 'Female_Adult_08', 'Female_Adult_12'];
const OTHERS = ['Sports_Male_02', 'Sports_Male_04', 'Business_Male_01'];

export async function loadPeople() {
  const loader = new GLTFLoader();
  const base = `${import.meta.env.BASE_URL}people/`;
  const [data, ...files] = await Promise.all([
    fetch(`${base}anims.json`).then((r) => r.json()),
    ...[...FANS, ...OTHERS].map((n) => loader.loadAsync(`${base}${n}.glb`)),
  ]);
  const models = {};
  [...FANS, ...OTHERS].forEach((name, i) => { models[name] = files[i].scene; });

  const cache = new Map();
  /** Clip made of one recording's legs and another's upper body. */
  function clip(lower, upper = lower) {
    const key = `${lower}+${upper}`;
    if (!cache.has(key)) {
      const tracks = [];
      for (const [source, wantLower] of [[data[lower], true], [data[upper], false]]) {
        const times = Float32Array.from({ length: source.frames }, (_, f) => (f / source.frames) * source.duration);
        for (const [name, values] of Object.entries(source.tracks)) {
          const [bone, prop] = name.split('.');
          if (bone === 'MotionExtractionHelper' || LOWER.test(bone) !== wantLower) continue;
          const Track = prop === 'quaternion' ? THREE.QuaternionKeyframeTrack : THREE.VectorKeyframeTrack;
          tracks.push(new Track(name, times, values));
        }
      }
      cache.set(key, new THREE.AnimationClip(key, -1, tracks));
    }
    return cache.get(key);
  }
  return { models, clip, fans: FANS };
}

export const sexOf = (name) => (name.startsWith('Female') ? 'f' : 'm');

/** What a fan can be doing. `stand` = on their feet. */
export const ACTIONS = {
  sit: { frames: 2, rate: 0.7, clip: (g) => [`${g}_sit_chair_breathe_01`] },
  look: { frames: 2, rate: 0.5, clip: (g) => [`${g}_sit_chair_breathe_01`, `${g}_sit_chair_idle_look_around`] },
  clap: { frames: 4, rate: 7, clip: (g) => [`${g}_sit_chair_breathe_01`, `${g}_claphands_01`] },
  drink: { frames: 2, rate: 0.6, clip: (g) => [`${g}_sit_chair_breathe_01`, `${g}_drink_drinking`], prop: 'cup' },
  eat: { frames: 2, rate: 1.4, clip: (g) => [`${g}_sit_chair_breathe_01`, `${g}_drink_drinking`], prop: 'popcorn' },
  cheer: { frames: 4, rate: 4, stand: true, clip: (g, n) => [`${g}_cheer_0${n % 2 ? 4 : 1}`] },
  boo: { frames: 4, rate: 3, stand: true, clip: (g) => [g === 'm' ? 'm_gestic_talk_angry_01' : 'f_gestic_listen_deny_01'] },
  dance: { frames: 4, rate: 3.5, stand: true, clip: (g, n) => [`${g}_dancing_${n % 2 ? 'neutral' : 'cool'}`] },
};

/** A clone of a model that can be animated; `root` stands on the floor facing +Z. */
export function spawn(model, material) {
  const rig = SkeletonUtils.clone(model);
  const root = new THREE.Group();
  root.add(rig);
  const bones = {};
  let skin;
  rig.traverse((o) => {
    if (o.isBone) bones[o.name] = o;
    if (o.isSkinnedMesh) skin = o;
  });
  if (material) skin.material = material;
  skin.frustumCulled = false;
  return { root, rig, bones, skin, mixer: new THREE.AnimationMixer(rig) };
}

const v = new THREE.Vector3();
/** Shift the rig so the pelvis sits on a chair, or the feet stand in front of it. */
export function seatRig(actor, stand) {
  actor.rig.position.set(0, 0, 0);
  actor.root.updateMatrixWorld(true);
  const local = (bone) => actor.root.worldToLocal(actor.bones[bone].getWorldPosition(v.set(0, 0, 0)));
  const pelvis = local('Bip01_Pelvis').clone();
  const floor = Math.min(local('Bip01_L_Toe0').y, local('Bip01_R_Toe0').y) - 0.02;
  if (stand) actor.rig.position.set(-pelvis.x, -floor, 0.14 - pelvis.z);
  else actor.rig.position.set(-pelvis.x, 0.6 - pelvis.y, -0.07 - pelvis.z);
}

/** Recolour parts of a model's texture atlas. `edit(h, s, l)` returns a new colour or null. */
export function recolor(model, edit) {
  let source;
  model.traverse((o) => { if (o.isSkinnedMesh) source = o.material; });
  const image = source.map.image;
  const canvas = document.createElement('canvas');
  canvas.width = image.width;
  canvas.height = image.height;
  const g = canvas.getContext('2d', { willReadFrequently: true });
  g.drawImage(image, 0, 0);
  const pixels = g.getImageData(0, 0, canvas.width, canvas.height);
  const d = pixels.data, c = new THREE.Color(), hsl = {};
  for (let i = 0; i < d.length; i += 4) {
    c.setRGB(d[i] / 255, d[i + 1] / 255, d[i + 2] / 255);
    c.getHSL(hsl);
    const x = (i / 4) % canvas.width, y = Math.floor(i / 4 / canvas.width);
    const next = edit(hsl.h * 360, hsl.s, hsl.l, x / canvas.width, y / canvas.height);
    if (!next) continue;
    d[i] = next[0]; d[i + 1] = next[1]; d[i + 2] = next[2];
  }
  g.putImageData(pixels, 0, 0);
  const material = source.clone();
  material.map = source.map.clone();
  material.map.source = new THREE.TextureSource(canvas);
  material.map.needsUpdate = true;
  return material;
}

/** Repaint cloth of one hue range with a team colour, keeping the folds and shading. */
export const dye = (hex, from, to, minSat = 0.35) => {
  const t = new THREE.Color(hex);
  const rgb = [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];
  return (h, s, l) => {
    const inRange = from <= to ? h >= from && h <= to : h >= from || h <= to;
    if (!t || !inRange || s < minSat || l < 0.06) return null;
    const k = Math.min(1.5, 0.45 + l * 1.5);
    return rgb.map((c) => Math.min(255, c * k));
  };
};
