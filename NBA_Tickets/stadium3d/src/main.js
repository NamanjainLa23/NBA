import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { createArena } from './arena.js';
import { createCourt } from './court.js';
import { createCity } from './city.js';
import { createSeats } from './seats.js';
import { createFans } from './fans.js';
import { loadPeople } from './people.js';
import { createFigures } from './figure.js';
import { createAudio } from './audio.js';
import { createGame } from './game.js';
import { createBooking } from './booking.js';
import { createCamera, enableShadows } from './look.js';

let fans; // the crowd, once its models have loaded
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
document.body.prepend(renderer.domElement);

const scene = new THREE.Scene();
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
const camera = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, 0.3, 4000);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.maxPolarAngle = Math.PI * 0.495;
controls.maxDistance = 900;

const arena = createArena();
const city = createCity();
const seatMap = createSeats();
const court = createCourt();
const booking = createBooking(seatMap);
scene.add(arena.group, court, city.group, seatMap.mesh);
[arena.group, court, seatMap.mesh, city.group].forEach(enableShadows);
arena.roof.traverse((o) => { o.castShadow = false; }); // the arena lights hang inside it
// only the building casts shadows, so the map is redrawn just when the lighting changes
renderer.shadowMap.autoUpdate = false;
const people = await loadPeople();
fans = await createFans(seatMap.seats, people, renderer);
const audio = createAudio();

// what happens on the floor drives the crowd and the speakers
let sinceBreak = 0;
function danceBreak() {
  sinceBreak = 0;
  fans.react('dance');
  audio.play('music');
}
function onGame(event, team) {
  if (event === 'score') {
    const home = team === 0;
    fans.react(home ? 'cheer' : 'boo');
    audio.play(home ? 'cheer' : 'boo');
    audio.play('whistle');
    if (sinceBreak > 45) setTimeout(danceBreak, 3200);
  } else if (event === 'miss') {
    audio.play(team === 0 ? 'ooh' : 'applause');
  } else if (event === 'quarter') {
    audio.play('buzzer');
    setTimeout(danceBreak, 1200);
  } else if (event === 'bounce') audio.play('bounce');
}
const game = createGame(seatMap.seats, createFigures(people), onGame);
scene.add(fans.group, game.group);

// ---- lighting: daylight outside, show lighting inside ----------------------
const hemi = new THREE.HemisphereLight();
const sun = new THREE.DirectionalLight(); // the sun outside, the roof rig inside
sun.castShadow = true;
sun.shadow.mapSize.set(4096, 4096);
sun.shadow.bias = -0.0003;
sun.shadow.normalBias = 0.06;
sun.shadow.radius = 3;
Object.assign(sun.shadow.camera, { left: -130, right: 130, top: 130, bottom: -130, near: 10, far: 600 });
const spots = [[-12, -8], [12, -8], [-12, 8], [12, 8]].map(([x, z]) => {
  const s = new THREE.SpotLight(0xfff4e4, 1, 0, 0.62, 0.8, 0);
  s.position.set(x, 30, z);
  s.target.position.set(x * 0.5, 0, z * 0.3);
  scene.add(s, s.target);
  return s;
});
scene.add(hemi, sun);

// daylight when the building is open to the sky or seen from the street
let outdoors = false;
function light() {
  renderer.shadowMap.needsUpdate = true;
  const day = outdoors || !arena.roof.visible;
  scene.background = new THREE.Color(day ? 0x9fc0dc : 0x05070d);
  scene.fog = day ? new THREE.Fog(0xb4c6d6, 350, 1200) : null;
  hemi.color.set(day ? 0xbfd8ff : 0xdfe6f5);
  hemi.groundColor.set(day ? 0x7a6a55 : 0x3a302c);
  hemi.intensity = day ? 0.7 : 0.7;
  sun.color.set(day ? 0xffe6c2 : 0xfff6ea);
  sun.intensity = day ? 2.9 : 1.2;
  sun.position.set(...(day ? [-110, 190, 120] : [8, 200, 14]));
  scene.environmentIntensity = day ? 0.4 : 0.3;
  spots.forEach((s) => { s.intensity = day ? 0 : 1.3; });
  renderer.toneMappingExposure = day ? 0.8 : 1.0;
  fans?.setLight(day ? 1.0 : 0.62);
}
function mood(isOutdoors) {
  outdoors = isOutdoors;
  light();
}
const lens = createCamera(renderer, scene, camera);

// ---- views -----------------------------------------------------------------
const VIEWS = {
  city: { pos: [190, 120, 230], at: [0, 10, 0], roof: true, outdoors: true },
  cutaway: { pos: [0, 108, 92], at: [0, 0, 6], roof: false, outdoors: false },
  inside: { pos: [-36, 23, 37], at: [2, 6, -4], roof: true, outdoors: false },
  courtside: { pos: [-12.5, 2.5, 8.2], at: [5, 1.2, -2], roof: true, outdoors: false },
  game: { pos: [0, 9, 20], at: [0, 0.5, -1], roof: true, outdoors: false },
  basket: { pos: [33, 9.5, 0], at: [0, 4, 0], roof: true, outdoors: false },
  skybox: { pos: [6, 16, 39.4], at: [0, 5, 0], roof: true, outdoors: false },
};

const $ = (id) => document.getElementById(id);
let flight = null;
let seated = null; // { yaw, pitch } while looking from a seat
let selected = null;

function setRoof(on) {
  arena.roof.visible = on;
  $('roof').textContent = on ? 'Remove roof' : 'Close roof';
  light();
}

function show(name, instant = false) {
  const v = VIEWS[name];
  leaveSeat();
  setRoof(v.roof);
  mood(v.outdoors);
  camera.fov = 55;
  camera.updateProjectionMatrix();
  const to = new THREE.Vector3(...v.pos), at = new THREE.Vector3(...v.at);
  // jump when crossing the walls, so the flight never passes through them
  if (instant || v.outdoors || camera.position.length() > 130) {
    camera.position.copy(to);
    controls.target.copy(at);
    flight = null;
  } else {
    flight = { from: camera.position.clone(), fromAt: controls.target.clone(), to, at, start: performance.now() };
  }
  document.querySelectorAll('[data-view]').forEach((b) => b.classList.toggle('on', b.dataset.view === name));
}

function leaveSeat() {
  if (!seated) return;
  seated = null;
  controls.enabled = true;
  seatMap.mesh.setMatrixAt(selected, seatedMatrix);
  seatMap.mesh.instanceMatrix.needsUpdate = true;
  game.vacate(null);
  $('leave').hidden = true;
}

const seatedMatrix = new THREE.Matrix4();
function sitIn(i) {
  leaveSeat();
  select(i);
  const s = seatMap.seats[i];
  setRoof(true);
  mood(false);
  flight = null;
  controls.enabled = false;
  // hide the chair you are sitting in
  seatMap.mesh.getMatrixAt(i, seatedMatrix);
  seatMap.mesh.setMatrixAt(i, new THREE.Matrix4().makeScale(0, 0, 0));
  seatMap.mesh.instanceMatrix.needsUpdate = true;
  game.vacate(s.id);
  camera.position.set(s.x, s.y + 1.2, s.z);
  const dx = -s.x, dy = 1.5 - camera.position.y, dz = -s.z;
  seated = { yaw: Math.atan2(-dx, -dz), pitch: Math.atan2(dy, Math.hypot(dx, dz)) };
  camera.fov = 65;
  camera.updateProjectionMatrix();
  $('leave').hidden = false;
  document.querySelectorAll('[data-view]').forEach((b) => b.classList.remove('on'));
}

// ---- seat picking -----------------------------------------------------------
const label = (s) => `${s.tier} · Section ${s.section} · Row ${s.row} · Seat ${s.number}`;

function select(i) {
  if (selected !== null) seatMap.highlight(selected);
  selected = i;
  fans.vacate(i);
  seatMap.highlight(i, 0xffd23f);
  const s = seatMap.seats[i];
  $('picked').textContent = label(s);
  $('distance').textContent = `${Math.hypot(s.x, s.y, s.z).toFixed(1)} m from centre court · simulated view`;
  $('sit').disabled = false;
  booking.select(s);
  $('f-section').value = s.section;
  $('f-row').value = s.row;
  $('f-number').value = s.number;
}

const ray = new THREE.Raycaster();
const mouse = new THREE.Vector2();
function seatUnder(e) {
  mouse.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
  ray.setFromCamera(mouse, camera);
  const blockers = arena.roof.visible ? [...arena.solids, ...arena.roof.children.slice(0, 2)] : arena.solids;
  const hit = ray.intersectObjects([seatMap.mesh, ...blockers], false)[0];
  const person = fans.group.visible ? fans.pick(ray.ray) : null;
  if (person && (!hit || person.distance < hit.distance + 0.3)) return person.seat;
  if (!hit) return null;
  if (hit.object === seatMap.mesh) return hit.instanceId;
  // Far-off chairs are only a few pixels wide: a near miss on the step snaps to its seat.
  let best = null, bestDistance = 0.6;
  seatMap.seats.forEach((s, i) => {
    const d = Math.hypot(s.x - hit.point.x, s.y + 0.4 - hit.point.y, s.z - hit.point.z);
    if (d < bestDistance) { best = i; bestDistance = d; }
  });
  return best;
}

let down = null, hover = null;
const canvas = renderer.domElement;
canvas.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY, px: e.clientX, py: e.clientY }; });
addEventListener('pointerup', (e) => {
  if (down && e.target === canvas && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 5) {
    const i = seatUnder(e);
    if (i !== null) select(i);
  }
  down = null;
});
canvas.addEventListener('pointermove', (e) => {
  if (down && seated) {
    seated.yaw += (e.clientX - down.px) * 0.004;
    seated.pitch = THREE.MathUtils.clamp(seated.pitch + (e.clientY - down.py) * 0.004, -1.3, 1.3);
    down.px = e.clientX;
    down.py = e.clientY;
  }
  hover = down ? null : e;
  if (down) $('tip').hidden = true;
});
canvas.addEventListener('wheel', (e) => {
  if (!seated) return;
  camera.fov = THREE.MathUtils.clamp(camera.fov + e.deltaY * 0.03, 20, 80);
  camera.updateProjectionMatrix();
}, { passive: true });

document.querySelectorAll('[data-view]').forEach((b) => b.addEventListener('click', () => show(b.dataset.view)));
$('roof').addEventListener('click', () => setRoof(!arena.roof.visible));
$('fans').addEventListener('click', () => {
  fans.group.visible = !fans.group.visible;
  $('fans').textContent = fans.group.visible ? 'Hide fans' : 'Show fans';
});
$('sound').addEventListener('click', async () => {
  $('sound').textContent = (await audio.toggle()) ? 'Sound off' : 'Sound on';
});
$('dance').addEventListener('click', danceBreak);
let paused = false;
$('pause').addEventListener('click', () => {
  paused = !paused;
  $('pause').textContent = paused ? 'Resume game' : 'Pause game';
});
$('sit').addEventListener('click', () => selected !== null && sitIn(selected));
$('leave').addEventListener('click', () => show('inside'));
$('find').addEventListener('submit', (e) => {
  e.preventDefault();
  const i = seatMap.find($('f-section').value.trim().toUpperCase(), $('f-row').value, $('f-number').value);
  if (i === undefined) {
    $('picked').textContent = 'No such seat';
    $('distance').textContent = 'Sections: 101–124, 201–228, 301–332, S1–S44, CS-A, CS-C';
  } else sitIn(i);
});
$('count').textContent = `${seatMap.seats.length.toLocaleString()} seats · 1 InstancedMesh · ${fans.count.toLocaleString()} fans`;

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  lens.setSize(innerWidth, innerHeight);
});

const startView = new URLSearchParams(location.search).get('view');
show(VIEWS[startView] ? startView : 'inside', true);
window.stadium = { seatMap, show, sitIn, renderer, game, fans, camera, onGame, danceBreak, audio };
$('loading').remove(); // for the console

const timer = new THREE.Timer();
const timerDelta = () => timer.getDelta();
renderer.setAnimationLoop(() => {
  timer.update();
  const t = timer.getElapsed();
  const dt = paused ? 0 : Math.min(timer.getDelta(), 0.05);
  if (dt) {
    game.update(dt);
    sinceBreak += dt;
    audio.ambient(dt, camera.position.length() < 45);
  }
  audio.setVolume(outdoors ? 0.08 : arena.roof.visible ? 0.8 : 0.4);
  arena.showScore(game.state);
  fans.update(t, Math.min(timerDelta(), 0.05), camera);
  arena.animated.forEach((f) => f(t));
  city.animated.forEach((f) => f(t));

  if (flight) {
    const k = Math.min((performance.now() - flight.start) / 1200, 1);
    const e = k * k * (3 - 2 * k);
    camera.position.lerpVectors(flight.from, flight.to, e);
    controls.target.lerpVectors(flight.fromAt, flight.at, e);
    if (k === 1) flight = null;
  }
  if (seated) camera.rotation.set(seated.pitch, seated.yaw, 0, 'YXZ');
  else controls.update();

  if (hover) {
    const i = seatUnder(hover);
    const tip = $('tip');
    tip.hidden = i === null;
    if (i !== null) {
      tip.textContent = label(seatMap.seats[i]);
      tip.style.translate = `${hover.clientX + 14}px ${hover.clientY + 14}px`;
    }
    hover = null;
  }
  lens.render();
});
