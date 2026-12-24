// The crowd, in three levels of detail:
//   near    animated skeletons
//   middle  posed, simplified copies drawn as InstancedMeshes
//   far     cut-outs photographed from the same people, one InstancedMesh for all
import * as THREE from 'three';
import { MeshoptSimplifier } from 'meshoptimizer';
import { ACTIONS, sexOf, spawn, seatRig, recolor, dye } from './people.js';

const NEAR = 36, MID = 700, NEAR_RANGE = 13, MID_RANGE = 42;
const CELL_W = 48, CELL_H = 104, ATLAS = 4096, VIEW_W = 1.05, VIEW_H = 2.25, FOOT = 0.08;
const NAMES = Object.keys(ACTIONS);
const FIRST = []; // first frame of each action in a person's strip of cells
const FRAMES = NAMES.reduce((n, name) => { FIRST.push(n); return n + ACTIONS[name].frames; }, 0);

// extra looks in home colours, made by re-dyeing a shirt
const DYED = [
  ['Male_Adult_06', 0xfdb927, 340, 20], ['Male_Adult_10', 0x6a2fa0, 340, 20],
  ['Female_Adult_01', 0xfdb927, 300, 360], ['Female_Adult_05', 0x6a2fa0, 300, 20],
];

function bake(actor, name, look, frame) {
  const action = ACTIONS[name];
  const clip = actor.people.clip(...action.clip(actor.sex, look));
  actor.mixer.stopAllAction();
  actor.mixer.clipAction(clip).play();
  actor.mixer.setTime(0);
  seatRig(actor, action.stand);
  actor.mixer.setTime((frame / action.frames) * Math.min(clip.duration, action.stand ? 2.6 : clip.duration));
  actor.root.updateMatrixWorld(true);
  actor.skin.skeleton.update();
  const source = actor.skin.geometry;
  const count = source.attributes.position.count;
  const position = new Float32Array(count * 3), p = new THREE.Vector3();
  for (let i = 0; i < count; i++) {
    actor.skin.getVertexPosition(i, p).applyMatrix4(actor.skin.matrixWorld);
    p.toArray(position, i * 3);
  }
  const hand = actor.bones.Bip01_R_Hand.getWorldPosition(new THREE.Vector3());
  return { position, hand };
}

/** Low-polygon copy of a posed body, without the unused vertices. */
function simplify(source, position, triangles) {
  const uv = source.attributes.uv.array;
  const [index] = MeshoptSimplifier.simplifyWithAttributes(
    new Uint32Array(source.index.array), position, 3, new Float32Array(uv), 2, [0.6, 0.6], null, triangles * 3, 1, ['Permissive'],
  );
  const map = new Map(), pos = [], tex = [];
  const out = index.map((i) => {
    if (!map.has(i)) {
      map.set(i, map.size);
      pos.push(position[i * 3], position[i * 3 + 1], position[i * 3 + 2]);
      tex.push(uv[i * 2], uv[i * 2 + 1]);
    }
    return map.get(i);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(tex, 2));
  g.setIndex(new THREE.BufferAttribute(out, 1));
  g.computeVertexNormals();
  return g;
}

export function propModels() {
  const cup = new THREE.CylinderGeometry(0.042, 0.032, 0.13, 10);
  const popcorn = new THREE.CylinderGeometry(0.085, 0.06, 0.17, 10, 3);
  const paint = (geometry, color) => {
    const colors = [], c = new THREE.Color();
    const p = geometry.attributes.position;
    for (let i = 0; i < p.count; i++) colors.push(...color(c, p.getX(i), p.getY(i), p.getZ(i)).toArray());
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    return geometry;
  };
  paint(cup, (c, x, y) => c.set(y > 0.05 ? 0xffffff : 0xc4202f));
  const tub = popcorn.toNonIndexed();
  paint(tub, (c, x, y, z) => c.set(y > 0.08 ? 0xf6d77a : Math.floor((Math.atan2(z, x) + Math.PI) * 1.9) % 2 ? 0xc4202f : 0xf4f4f4));
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 });
  return { cup: [cup, material], popcorn: [tub, material] };
}

export async function createFans(seats, people, renderer) {
  await MeshoptSimplifier.ready;
  const looks = people.fans.map((name) => ({ name }));
  for (const [name, color, from, to] of DYED) {
    looks.push({ name, material: recolor(people.models[name], dye(color, from, to)) });
  }

  // ---- pose every look once ------------------------------------------------
  const group = new THREE.Group();
  const poses = []; // [look][cell] -> { mid: InstancedMesh, hand }
  for (let l = 0; l < looks.length; l++) {
    const actor = Object.assign(spawn(people.models[looks[l].name], looks[l].material), { people, sex: sexOf(looks[l].name) });
    looks[l].material = actor.skin.material;
    poses.push([]);
    for (const name of NAMES) {
      for (let f = 0; f < ACTIONS[name].frames; f++) {
        const { position, hand } = bake(actor, name, l, f);
        const mid = new THREE.InstancedMesh(simplify(actor.skin.geometry, position, 1300), looks[l].material, MID);
        mid.count = 0;
        mid.frustumCulled = false;
        group.add(mid);
        poses[l].push({ mid, hand });
      }
    }
    await new Promise(requestAnimationFrame);
  }

  // ---- photograph the poses into an atlas of cut-outs -----------------------
  const AZ = 8;
  const columns = Math.floor(ATLAS / CELL_W);
  const rows = Math.ceil((looks.length * FRAMES * AZ) / columns);
  const atlas = new THREE.WebGLRenderTarget(ATLAS, rows * CELL_H, { colorSpace: THREE.SRGBColorSpace, samples: 0 });
  const studio = new THREE.Scene();
  studio.add(new THREE.HemisphereLight(0xffffff, 0x554a44, 2.2));
  const key = new THREE.DirectionalLight(0xfff2e0, 1.4);
  key.position.set(1, 3, 2);
  studio.add(key);
  const lens = new THREE.OrthographicCamera(-VIEW_W / 2, VIEW_W / 2, VIEW_H / 2, -VIEW_H / 2, 0.1, 20);
  const clear = renderer.getClearColor(new THREE.Color()), alpha = renderer.getClearAlpha();
  const tone = renderer.toneMapping;
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.setClearColor(0x2a2320, 0);
  renderer.setRenderTarget(atlas);
  renderer.clear();
  atlas.scissorTest = true;
  poses.forEach((cells, l) => cells.forEach(({ mid }, c) => {
    const body = new THREE.Mesh(mid.geometry, looks[l].material);
    studio.add(body);
    for (let a = 0; a < AZ; a++) {
      const angle = (a / AZ) * Math.PI * 2, lift = 0.33;
      const centre = VIEW_H / 2 - FOOT;
      lens.position.set(Math.sin(angle) * Math.cos(lift) * 5, centre + Math.sin(lift) * 5, Math.cos(angle) * Math.cos(lift) * 5);
      lens.lookAt(0, centre, 0);
      const i = (l * FRAMES + c) * AZ + a;
      const x = (i % columns) * CELL_W, y = Math.floor(i / columns) * CELL_H;
      atlas.viewport.set(x, y, CELL_W, CELL_H);
      atlas.scissor.set(x, y, CELL_W, CELL_H);
      renderer.setRenderTarget(atlas);
      renderer.render(studio, lens);
    }
    studio.remove(body);
  }));
  renderer.setRenderTarget(null);
  renderer.setClearColor(clear, alpha);
  renderer.toneMapping = tone;

  // ---- who sits where -------------------------------------------------------
  let seed = 5;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const seatOf = [];
  seats.forEach((s, i) => { if (s.tier !== 'Bench' && s.tier !== 'Official' && rnd() < 0.95) seatOf.push(i); });
  const n = seatOf.length;
  const fans = seatOf.map((seat) => {
    const s = seats[seat];
    const dyed = rnd() < 0.34;
    const o = new THREE.Object3D();
    o.position.set(s.x, s.y, s.z);
    o.rotation.y = s.yaw + (rnd() - 0.5) * 0.25;
    o.scale.setScalar(0.94 + rnd() * 0.09);
    o.updateMatrix();
    return {
      seat, s, yaw: o.rotation.y, matrix: o.matrix.clone(),
      look: dyed ? people.fans.length + Math.floor(rnd() * DYED.length) : Math.floor(rnd() * people.fans.length),
      action: 0, until: 0, phase: rnd() * 10,
    };
  });

  const quad = new THREE.InstancedBufferGeometry();
  quad.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0], 3));
  quad.setIndex([0, 1, 2, 0, 2, 3]);
  const spot = new Float32Array(n * 4), cell = new Float32Array(n);
  fans.forEach((f, i) => spot.set([f.s.x, f.s.y, f.s.z, f.yaw], i * 4));
  quad.setAttribute('spot', new THREE.InstancedBufferAttribute(spot, 4));
  const cellAttr = new THREE.InstancedBufferAttribute(cell, 1).setUsage(THREE.DynamicDrawUsage);
  quad.setAttribute('cell', cellAttr);
  quad.instanceCount = n;
  const cutouts = new THREE.Mesh(quad, new THREE.ShaderMaterial({
    uniforms: {
      map: { value: atlas.texture }, light: { value: 1 },
      grid: { value: new THREE.Vector4(columns, CELL_W / ATLAS, CELL_H / (rows * CELL_H), AZ) },
    },
    vertexShader: `
      attribute vec4 spot; attribute float cell; uniform vec4 grid; varying vec2 vUv;
      void main() {
        vec3 to = cameraPosition - spot.xyz;
        float turn = (atan(to.x, to.z) - spot.w) / 6.2831853;
        float a = mod(floor(turn * grid.w + 0.5), grid.w);
        float i = cell * grid.w + a;
        vec2 at = vec2(mod(i, grid.x), floor((i + 0.5) / grid.x));
        vUv = (at + vec2(position.x + 0.5, position.y)) * grid.yz;
        float centre = ${(VIEW_H / 2 - FOOT).toFixed(3)};
        vec4 mv = viewMatrix * vec4(spot.xyz + vec3(0.0, centre, 0.0), 1.0);
        mv.xy += vec2(position.x * ${VIEW_W.toFixed(3)}, (position.y - 0.5) * ${VIEW_H.toFixed(3)});
        gl_Position = projectionMatrix * mv;
        if (cell < 0.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      }`,
    fragmentShader: `
      uniform sampler2D map; uniform float light; varying vec2 vUv;
      void main() {
        vec4 c = texture2D(map, vUv);
        if (c.a < 0.45) discard;
        gl_FragColor = vec4(c.rgb * light, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  cutouts.frustumCulled = false;
  group.add(cutouts);

  const props = propModels();
  const held = {};
  for (const [name, [geometry, material]] of Object.entries(props)) {
    held[name] = new THREE.InstancedMesh(geometry, material, MID);
    held[name].count = 0;
    held[name].frustumCulled = false;
    group.add(held[name]);
  }

  // ---- nearest fans: real skeletons ----------------------------------------
  const pool = looks.map(() => []);
  const live = new Map(); // fan index -> actor
  const borrow = (l) => pool[l].pop() ?? (() => {
    const actor = spawn(people.models[looks[l].name], looks[l].material);
    actor.prop = {};
    for (const [name, [geometry, material]] of Object.entries(props)) {
      actor.prop[name] = new THREE.Mesh(geometry, material);
      actor.root.add(actor.prop[name]);
    }
    return actor;
  })();
  const animate = (actor, fan) => {
    const name = NAMES[fan.action], action = ACTIONS[name];
    if (actor.action !== fan.action) {
      const next = actor.mixer.clipAction(people.clip(...action.clip(sexOf(looks[fan.look].name), fan.look)));
      next.reset().play();
      next.time = fan.phase % next.getClip().duration;
      // standing up and sitting down is a cut in position, so only blend within a posture
      if (actor.current && !action.stand && !ACTIONS[NAMES[actor.action]].stand) next.crossFadeFrom(actor.current, 0.35, false);
      else actor.mixer.stopAllAction(), next.play();
      actor.current = next;
      actor.action = fan.action;
      actor.mixer.update(0);
      seatRig(actor, action.stand);
    }
  };

  const gone = new Set();
  let picks = { near: [], mid: [] };
  const forward = new THREE.Vector3(), last = new THREE.Vector3(1e9, 0, 0), dummy = new THREE.Matrix4();

  function choose(camera) {
    camera.getWorldDirection(forward);
    const c = camera.position, candidates = [];
    fans.forEach((f, i) => {
      const dx = f.s.x - c.x, dy = f.s.y + 0.9 - c.y, dz = f.s.z - c.z;
      const d = dx * dx + dy * dy + dz * dz;
      if (d > MID_RANGE * MID_RANGE || gone.has(f.seat)) return;
      const ahead = dx * forward.x + dy * forward.y + dz * forward.z;
      if (ahead < Math.sqrt(d) * 0.45 && d > 9) return; // off screen
      candidates.push([d, i]);
    });
    candidates.sort((a, b) => a[0] - b[0]);
    const near = candidates.slice(0, NEAR).filter(([d]) => d < NEAR_RANGE * NEAR_RANGE).map(([, i]) => i);
    picks = { near, mid: candidates.slice(near.length, near.length + MID).map(([, i]) => i) };
  }

  const frameOf = (f, t) => FIRST[f.action] + (Math.floor(t * ACTIONS[NAMES[f.action]].rate + f.phase) % ACTIONS[NAMES[f.action]].frames);

  function draw(t) {
    fans.forEach((f, i) => { cell[i] = gone.has(f.seat) ? -1 : f.look * FRAMES + frameOf(f, t); });
    const used = [];
    poses.forEach((cells) => cells.forEach(({ mid }) => { mid.count = 0; }));
    Object.values(held).forEach((m) => { m.count = 0; });
    for (const i of picks.mid) {
      const f = fans[i];
      if (gone.has(f.seat)) continue;
      const { mid, hand } = poses[f.look][frameOf(f, t)];
      mid.setMatrixAt(mid.count++, f.matrix);
      used.push(mid);
      cell[i] = -1;
      const prop = ACTIONS[NAMES[f.action]].prop;
      if (prop) {
        dummy.makeTranslation(prop === 'cup' ? hand.x : -0.03, prop === 'cup' ? hand.y + 0.02 : 0.72, prop === 'cup' ? hand.z + 0.03 : 0.2);
        held[prop].setMatrixAt(held[prop].count++, dummy.premultiply(f.matrix));
      }
    }
    used.forEach((m) => { m.instanceMatrix.needsUpdate = true; });
    Object.values(held).forEach((m) => { m.instanceMatrix.needsUpdate = true; });

    const keep = new Set(picks.near.filter((i) => !gone.has(fans[i].seat)));
    for (const [i, actor] of live) {
      if (keep.has(i)) continue;
      group.remove(actor.root);
      pool[fans[i].look].push(actor);
      live.delete(i);
    }
    for (const i of keep) {
      const f = fans[i];
      if (!live.has(i)) {
        const actor = borrow(f.look);
        actor.action = undefined;
        actor.current = null;
        actor.mixer.stopAllAction();
        f.matrix.decompose(actor.root.position, actor.root.quaternion, actor.root.scale);
        group.add(actor.root);
        live.set(i, actor);
      }
      cell[i] = -1;
    }
    cellAttr.needsUpdate = true;
  }

  // ---- behaviour ------------------------------------------------------------
  const IDLE = [['sit', 0.4], ['look', 0.18], ['drink', 0.14], ['eat', 0.16], ['clap', 0.1], ['dance', 0.02]];
  const set = (f, name, t, seconds) => { f.action = NAMES.indexOf(name); f.until = t + seconds; };
  const relax = (f, t) => {
    let r = rnd();
    const [name] = IDLE.find(([, p]) => (r -= p) <= 0) ?? IDLE[0];
    set(f, name, t, 4 + rnd() * 10);
  };
  fans.forEach((f) => { relax(f, 0); f.until = rnd() * 10; });
  let now = 0, due = 0;
  const waiting = []; // reactions ripple through the crowd instead of starting together

  return {
    group,
    count: n,
    seatOf,
    /** kind: 'cheer' | 'boo' | 'dance' */
    react(kind) {
      for (const f of fans) {
        const r = rnd();
        if (kind === 'cheer' && r < 0.85) waiting.push([now + rnd() * 0.6, f, r < 0.6 ? 'cheer' : 'clap', 2 + rnd() * 2.5]);
        if (kind === 'boo' && r < 0.6) waiting.push([now + rnd() * 0.9, f, r < 0.45 ? 'boo' : 'look', 2 + rnd() * 2]);
        if (kind === 'dance' && r < 0.55) waiting.push([now + rnd() * 1.2, f, 'dance', 7 + rnd() * 2]);
      }
    },
    setLight(value) { cutouts.material.uniforms.light.value = value; },
    vacate(seat) {
      gone.clear();
      if (seat !== null) gone.add(seat);
      due = 0;
    },
    /** Seat of the first person the ray passes through, with the distance to them. */
    pick(ray) {
      const p = new THREE.Vector3();
      let best = null;
      for (const f of fans) {
        p.set(f.s.x, f.s.y + 0.95, f.s.z);
        if (ray.distanceSqToPoint(p) > 0.06) continue;
        const distance = ray.origin.distanceTo(p);
        if (!best || distance < best.distance) best = { seat: f.seat, distance };
      }
      return best;
    },
    update(t, dt, camera) {
      now = t;
      if (!group.visible) return;
      const jumped = last.distanceToSquared(camera.position) > 4;
      if (t >= due || jumped) {
        due = t + 0.12;
        for (let i = waiting.length - 1; i >= 0; i--) {
          const [at, f, name, seconds] = waiting[i];
          if (at <= t) { set(f, name, t, seconds); waiting.splice(i, 1); }
        }
        for (const f of fans) if (t > f.until) relax(f, t);
        choose(camera);
        last.copy(camera.position);
        draw(t);
      }
      for (const [i, actor] of live) {
        animate(actor, fans[i]);
        actor.mixer.update(dt);
        const prop = ACTIONS[NAMES[fans[i].action]].prop;
        actor.prop.cup.visible = prop === 'cup';
        actor.prop.popcorn.visible = prop === 'popcorn';
        if (prop === 'cup') {
          actor.root.updateMatrixWorld(true);
          actor.root.worldToLocal(actor.bones.Bip01_R_Hand.getWorldPosition(actor.prop.cup.position)).y += 0.02;
        }
        if (prop === 'popcorn') actor.prop.popcorn.position.set(-0.03, 0.72, 0.2);
      }
    },
  };
}
