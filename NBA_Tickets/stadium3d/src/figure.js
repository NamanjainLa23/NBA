// Players, referees, coaches, bench and table crew: individually animated people.
import * as THREE from 'three';
import { spawn, seatRig, recolor, dye } from './people.js';
import { canvasTexture } from './util.js';

const numbers = new Map();
function numberMaterial(n, color) {
  const key = `${n}/${color}`;
  if (!numbers.has(key)) {
    const map = canvasTexture(128, 128, (g) => {
      g.font = 'bold 92px Arial';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillStyle = color;
      g.fillText(String(n), 64, 68);
    });
    numbers.set(key, new THREE.MeshStandardMaterial({ map, transparent: true, depthWrite: false, roughness: 0.8 }));
  }
  return numbers.get(key);
}

const a = new THREE.Vector3(), b = new THREE.Vector3(), want = new THREE.Vector3();
const delta = new THREE.Quaternion(), parent = new THREE.Quaternion();
/** Turn a bone so the limb points along `dir` (in the person's own frame: +z forward). */
function aim(actor, bone, child, dir) {
  const joint = actor.bones[bone];
  joint.updateWorldMatrix(true, true);
  joint.getWorldPosition(a);
  actor.bones[child].getWorldPosition(b);
  want.set(...dir).applyQuaternion(actor.root.getWorldQuaternion(parent)).normalize();
  delta.setFromUnitVectors(b.sub(a).normalize(), want);
  joint.parent.getWorldQuaternion(parent);
  joint.quaternion.premultiply(parent.clone().invert().multiply(delta).multiply(parent));
}
const arm = (actor, side, upper, fore) => {
  aim(actor, `Bip01_${side}_UpperArm`, `Bip01_${side}_Forearm`, upper);
  aim(actor, `Bip01_${side}_Forearm`, `Bip01_${side}_Hand`, fore);
};

export function createFigures(people) {
  const materials = new Map();
  const uniform = (color, tone) => {
    const key = `${color}/${tone}`;
    if (!materials.has(key)) {
      const jersey = dye(color, 185, 265, 0.25);
      materials.set(key, recolor(people.models.Sports_Male_04, (h, s, l, x, y) => {
        const cloth = jersey(h, s, l);
        if (cloth) return cloth;
        // a range of skin tones
        if (h > 5 && h < 40 && s > 0.15 && s < 0.85 && l > 0.2) {
          const c = new THREE.Color().setHSL(h / 360, s, l * tone);
          return [c.r, c.g, c.b].map((v) => Math.round(v * 255));
        }
        return null;
      }));
    }
    return materials.get(key);
  };

  /** look: { model, color, tone, number, ink, height } */
  return function createFigure(look) {
    const material = look.color !== undefined ? uniform(look.color, look.tone ?? 1) : undefined;
    const actor = spawn(people.models[look.model], material);
    const root = new THREE.Group();
    const body = new THREE.Group();
    body.add(actor.root);
    root.add(body);
    const g = look.model.startsWith('Female') ? 'f' : 'm';
    const clips = {
      idle: people.clip(`${g}_idle_neutral_01`),
      walk: people.clip(`${g}_walk_neutral_01`),
      run: people.clip(`${g}_run_neutral`),
      sit: people.clip(`${g}_sit_chair_breathe_01`),
      type: people.clip(`${g}_sit_chair_breathe_01`, `${g}_sit_chair_idle_look_around`),
      cheer: people.clip(`${g}_cheer_01`),
    };
    const actions = {};
    for (const [name, clip] of Object.entries(clips)) {
      actions[name] = actor.mixer.clipAction(clip);
      actions[name].play();
      actions[name].setEffectiveWeight(0);
      actions[name].time = Math.random() * clip.duration;
    }
    const offsets = {};
    for (const name of ['idle', 'sit', 'cheer']) {
      actor.mixer.stopAllAction();
      actions[name].reset().setEffectiveWeight(1).play();
      actor.mixer.update(0);
      seatRig(actor, name !== 'sit');
      offsets[name] = actor.rig.position.clone();
      if (name !== 'sit') offsets[name].z -= 0.14;
    }
    actor.mixer.stopAllAction();
    Object.values(actions).forEach((x) => x.reset().setEffectiveWeight(0).play());

    if (look.number !== undefined) {
      actor.rig.position.copy(offsets.idle);
      actions.idle.setEffectiveWeight(1);
      actor.mixer.update(0);
      actor.root.updateMatrixWorld(true);
      const chest = actor.bones.Bip01_Spine2.getWorldPosition(new THREE.Vector3());
      for (const side of [1, -1]) {
        const print = new THREE.Mesh(new THREE.PlaneGeometry(0.23, 0.23), numberMaterial(look.number, look.ink));
        print.position.set(chest.x, chest.y + 0.01, chest.z + side * 0.155);
        print.rotation.y = side > 0 ? 0 : Math.PI;
        actor.root.add(print);
        actor.root.updateMatrixWorld(true);
        actor.bones.Bip01_Spine2.attach(print);
      }
    }
    root.scale.setScalar((look.height ?? 1.8) / 1.8);

    const weights = { idle: 1, walk: 0, run: 0, sit: 0, type: 0, cheer: 0 };
    let clock = Math.random() * 5, first = true;
    return {
      root,
      /** pose: 'stand' | 'sit' | 'cheer' | 'guard' | 'shoot' | 'dribble' | 'type' */
      pose(name, speed = 0, dt = 0) {
        clock += dt;
        const seated = name === 'sit' || name === 'type';
        const running = THREE.MathUtils.smoothstep(speed, 1.8, 3.6);
        const moving = THREE.MathUtils.smoothstep(speed, 0.15, 0.9);
        const goal = seated || name === 'cheer'
          ? { [name]: 1 }
          : { idle: 1 - moving, walk: moving * (1 - running), run: moving * running };
        const k = first ? 1 : Math.min(1, dt * 7);
        for (const key in weights) {
          weights[key] += ((goal[key] ?? 0) - weights[key]) * k;
          actions[key].setEffectiveWeight(weights[key]);
        }
        actions.walk.timeScale = THREE.MathUtils.clamp(speed / 1.4, 0.6, 1.6);
        actions.run.timeScale = THREE.MathUtils.clamp(speed / 3.8, 0.7, 1.4);
        actor.mixer.update(first ? 0 : dt);
        first = false;
        actor.rig.position.copy(seated ? offsets.sit : name === 'cheer' ? offsets.cheer : offsets.idle);
        body.position.y = 0;

        if (name === 'guard') {
          body.position.y = -0.07;
          for (const [side, s] of [['L', 1], ['R', -1]]) {
            aim(actor, `Bip01_${side}_Thigh`, `Bip01_${side}_Calf`, [s * 0.3, -1, 0.35]);
            aim(actor, `Bip01_${side}_Calf`, `Bip01_${side}_Foot`, [s * 0.05, -1, -0.25]);
            arm(actor, side, [s, -0.35, 0.3], [s * 0.5, 0.15, 0.85]);
          }
        }
        if (name === 'shoot') for (const [side, s] of [['L', 1], ['R', -1]]) arm(actor, side, [s * 0.25, 0.8, 0.55], [-s * 0.1, 1, 0.15]);
        // the right hand is on the -x side of a person facing +z
        if (name === 'dribble') arm(actor, 'R', [-0.3, -0.85, 0.4], [0, -0.35 + Math.sin(clock * 11) * 0.35, 0.95]);
      },
    };
  };
}
