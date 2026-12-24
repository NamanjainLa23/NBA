import * as THREE from 'three';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { TGALoader } from 'three/addons/loaders/TGALoader.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

// one atlas per person: body, head, and the see-through hair / lashes sheet
const REGIONS = { body: [0, 0], head: [0.5, 0], opacity: [0, 0.5] };
const quiet = new THREE.LoadingManager();
quiet.setURLModifier((u) => (/\.(tga|png|jpg|psd)$/i.test(u) && !u.startsWith('/_dl/') ? 'data:,' : u));

async function atlas(name) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1024;
  const g = canvas.getContext('2d');
  for (const [part, [x, y]] of Object.entries(REGIONS)) {
    const res = await fetch(`/_dl/avatars/${name}_${part}.tga`);
    if (!res.ok) continue;
    const tga = new TGALoader().parse(await res.arrayBuffer());
    const full = new OffscreenCanvas(tga.width, tga.height);
    const data = new ImageData(new Uint8ClampedArray(tga.data), tga.width, tga.height);
    if (part !== 'opacity') for (let i = 3; i < data.data.length; i += 4) data.data[i] = 255;
    full.getContext('2d').putImageData(data, 0, 0);
    g.imageSmoothingQuality = 'high';
    g.drawImage(full, x * 1024, y * 1024, 512, 512);
  }
  return canvas;
}

window.avatar = async (name) => {
  const root = await new FBXLoader(quiet).loadAsync(`/_dl/avatars/${name}.fbx`);
  let mesh;
  root.traverse((o) => { if (o.isSkinnedMesh) mesh = o; });
  const geometry = mesh.geometry;
  const uv = geometry.attributes.uv;
  const materials = [mesh.material].flat();
  for (const group of geometry.groups) {
    const part = materials[group.materialIndex].name.split('_').pop();
    const [x, y] = REGIONS[part] ?? REGIONS.body;
    for (let i = group.start; i < group.start + group.count; i++) {
      uv.setXY(i, x + THREE.MathUtils.clamp(uv.getX(i), 0, 1) * 0.5, y + (1 - THREE.MathUtils.clamp(uv.getY(i), 0, 1)) * 0.5);
    }
  }
  for (const key of Object.keys(geometry.attributes)) {
    if (!['position', 'normal', 'uv', 'skinIndex', 'skinWeight'].includes(key)) geometry.deleteAttribute(key);
  }
  geometry.clearGroups();
  mesh.geometry = mergeVertices(geometry);
  const map = new THREE.CanvasTexture(await atlas(name));
  map.flipY = false;
  map.colorSpace = THREE.SRGBColorSpace;
  map.userData.mimeType = 'image/webp';
  mesh.material = new THREE.MeshStandardMaterial({ name, map, alphaTest: 0.5, roughness: 0.8 });
  mesh.name = 'skin';
  root.animations = [];
  root.scale.setScalar(0.01); // centimetres to metres
  const glb = await new GLTFExporter().parseAsync(root, { binary: true });
  return new Promise((done) => {
    const r = new FileReader();
    r.onload = () => done(r.result.split(',')[1]);
    r.readAsDataURL(new Blob([glb]));
  });
};

window.clips = async (names) => {
  const out = {};
  const FPS = 15;
  for (const name of names) {
    const fbx = await new FBXLoader(quiet).loadAsync(`/_dl/anims/${name}.fbx`);
    const clip = fbx.animations[0];
    const loco = /walk|run/.test(name);
    const length = loco ? clip.duration : Math.min(6, clip.duration);
    const start = loco ? 0 : Math.max(0, Math.min(clip.duration * 0.25, clip.duration - length));
    const frames = Math.max(2, Math.round(length * FPS));
    const tracks = {};
    for (const track of clip.tracks) {
      const [bone, prop] = track.name.split('.');
      if (/Finger|Lip|Eye|Cheek|Caninus|Brow|Nose|Jaw|Mouth|Tongue|Masseter|Footsteps/.test(bone)) continue;
      if (prop !== 'quaternion' && !(prop === 'position' && (bone === 'Bip01' || bone === 'Bip01_Pelvis'))) continue;
      const sampler = track.createInterpolant();
      const values = [];
      for (let f = 0; f < frames; f++) values.push(...sampler.evaluate(start + (f / frames) * length));
      // walking and running stay on the spot; the game moves them
      if (loco && bone === 'Bip01' && prop === 'position') {
        for (let i = 0; i < values.length; i += 3) { values[i] = values[0]; values[i + 2] = values[2]; }
      }
      tracks[`${bone}.${prop}`] = values.map((v) => +v.toFixed(4));
    }
    out[name] = { duration: +length.toFixed(3), frames, tracks };
  }
  return JSON.stringify(out);
};
window.ready = true;
