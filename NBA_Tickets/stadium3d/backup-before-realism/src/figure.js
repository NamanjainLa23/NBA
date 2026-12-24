// A jointed person, used for everyone who moves or wears a uniform.
import * as THREE from 'three';
import { canvasTexture } from './util.js';

const geo = {};
const mats = new Map();
const mat = (color) => mats.get(color) ?? mats.set(color, new THREE.MeshStandardMaterial({ color, roughness: 0.75 })).get(color);
const numbers = new Map();

function numberMaterial(n, color) {
  const key = `${n}/${color}`;
  if (!numbers.has(key)) {
    const map = canvasTexture(64, 64, (g) => {
      g.fillStyle = color;
      g.font = 'bold 46px Arial';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(String(n), 32, 35);
    });
    numbers.set(key, new THREE.MeshStandardMaterial({ map, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
  }
  return numbers.get(key);
}

const stripes = () => mats.get('stripes') ?? mats.set('stripes', new THREE.MeshStandardMaterial({
  map: canvasTexture(128, 8, (g) => {
    for (let i = 0; i < 16; i++) { g.fillStyle = i % 2 ? '#f4f4f4' : '#141414'; g.fillRect(i * 8, 0, 8, 8); }
  }),
})).get('stripes');

/** look: { shirt, legs, skin, hair, shoes, bare (shorts + bare arms), number, ink, referee, height } */
export function createFigure(look) {
  Object.assign(geo, geo.torso ? {} : {
    torso: new THREE.CylinderGeometry(0.21, 0.16, 0.64, 10).scale(1, 1, 0.66),
    hips: new THREE.CylinderGeometry(0.17, 0.16, 0.2, 10).scale(1, 1, 0.72),
    head: new THREE.SphereGeometry(0.12, 12, 10),
    hair: new THREE.SphereGeometry(0.128, 12, 6, 0, Math.PI * 2, 0, Math.PI * 0.52).rotateX(-0.35),
    thigh: new THREE.CylinderGeometry(0.09, 0.07, 0.46, 8).translate(0, -0.23, 0),
    shin: new THREE.CylinderGeometry(0.065, 0.05, 0.44, 8).translate(0, -0.22, 0),
    shoe: new THREE.BoxGeometry(0.12, 0.09, 0.27).translate(0, -0.47, 0.06),
    upper: new THREE.CylinderGeometry(0.06, 0.048, 0.32, 8).translate(0, -0.16, 0),
    fore: new THREE.CylinderGeometry(0.047, 0.035, 0.3, 8).translate(0, -0.15, 0),
    hand: new THREE.SphereGeometry(0.048, 8, 6).translate(0, -0.32, 0),
    print: new THREE.PlaneGeometry(0.26, 0.26),
  });
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const add = (parent, g, material, x = 0, y = 0, z = 0) => {
    const m = new THREE.Mesh(g, material);
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  };
  const skin = mat(look.skin);
  const top = look.referee ? stripes() : mat(look.shirt);
  add(body, geo.hips, mat(look.legs), 0, 1.0);
  add(body, geo.torso, top, 0, 1.35);
  add(body, geo.head, skin, 0, 1.82);
  add(body, geo.hair, mat(look.hair), 0, 1.835, -0.008);
  if (look.number !== undefined) {
    add(body, geo.print, numberMaterial(look.number, look.ink), 0, 1.43, 0.142);
    add(body, geo.print, numberMaterial(look.number, look.ink), 0, 1.43, -0.142).rotation.y = Math.PI;
  }
  const limbs = [-1, 1].map((side) => {
    const hip = new THREE.Group(), knee = new THREE.Group(), shoulder = new THREE.Group(), elbow = new THREE.Group();
    hip.position.set(side * 0.1, 0.98, 0);
    knee.position.y = -0.46;
    body.add(hip);
    hip.add(knee);
    add(hip, geo.thigh, mat(look.legs));
    add(knee, geo.shin, look.bare ? skin : mat(look.legs));
    add(knee, geo.shoe, mat(look.shoes));
    shoulder.position.set(side * 0.255, 1.6, 0);
    elbow.position.y = -0.32;
    body.add(shoulder);
    shoulder.add(elbow);
    add(shoulder, geo.upper, look.bare ? skin : top);
    add(elbow, geo.fore, look.bare || look.referee ? skin : top);
    add(elbow, geo.hand, skin);
    return { side, hip, knee, shoulder, elbow };
  });
  root.scale.setScalar((look.height ?? 1.85) / 1.95);

  let stride = Math.random() * 6;
  return {
    root,
    /** pose: 'stand' | 'sit' | 'cheer' | 'guard' | 'shoot' | 'dribble' | 'type' */
    pose(name, speed = 0, dt = 0) {
      stride += dt * (4 + speed * 1.6);
      const run = Math.min(speed / 4, 1);
      const sit = name === 'sit' || name === 'type';
      body.position.y = sit ? -0.41 : name === 'guard' ? -0.09 : Math.abs(Math.cos(stride)) * 0.05 * run;
      for (const { side, hip, knee, shoulder, elbow } of limbs) {
        const swing = Math.sin(stride) * side * run;
        hip.rotation.set(sit ? -1.57 : swing * 0.75 - (name === 'guard' ? 0.45 : 0), 0, name === 'guard' ? side * 0.16 : 0);
        knee.rotation.x = sit ? 1.57 : (name === 'guard' ? 0.8 : 0.1) + Math.max(0, -Math.cos(stride) * side) * 1.2 * run;
        let lift = -swing * 0.7, spread = side * 0.08, bend = -0.25 - run * 0.9;
        if (name === 'sit') { lift = -0.35; bend = -1.1; }
        if (name === 'type') { lift = -0.55; bend = -1.2 + Math.sin(stride * 3 + side) * 0.08; }
        if (name === 'guard') { lift = -0.35; spread = side * 0.9; bend = -0.4; }
        if (name === 'cheer') { lift = -2.8 + Math.sin(stride * 2) * 0.2; spread = side * 0.25; bend = -0.3; }
        if (name === 'shoot') { lift = -2.5; spread = side * 0.05; bend = -0.6; }
        if (name === 'dribble' && side === 1) { lift = -0.45; bend = -0.8 + Math.sin(stride * 2) * 0.35; }
        shoulder.rotation.set(lift, 0, spread);
        elbow.rotation.x = bend;
      }
    },
  };
}
