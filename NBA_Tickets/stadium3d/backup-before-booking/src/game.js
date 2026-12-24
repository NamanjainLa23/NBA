// A running game: two sides of five, three referees, benches, coaches and the table crew.
import * as THREE from 'three';

const HOOP_X = 12.72, RIM_Y = 3.05;
const TONES = [1.0, 0.85, 0.68, 0.52, 0.4];
const clamp = THREE.MathUtils.clamp;

export function createGame(seats, createFigure, emit) {
  const group = new THREE.Group();
  let seed = 23;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const pick = (a) => a[Math.floor(rnd() * a.length)];
  const person = (look) => createFigure(look);

  const blob = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.28, depthWrite: false });
  const disc = new THREE.CircleGeometry(0.42, 20).rotateX(-Math.PI / 2);
  const standing = (look, x, z) => {
    const figure = person(look);
    const shadow = new THREE.Mesh(disc, blob);
    shadow.position.y = 0.012;
    figure.root.add(shadow);
    figure.root.position.set(x, 0, z);
    group.add(figure.root);
    return { figure, pos: figure.root.position, goal: new THREE.Vector3(x, 0, z), speed: 0 };
  };

  // home attacks +x, visitors attack -x
  const teams = [
    { dir: 1, shirt: 0xfdb927, ink: '#552583' },
    { dir: -1, shirt: 0x1d8a55, ink: '#ffffff' },
  ];
  const players = teams.flatMap((team, t) => [3, 8, 11, 24, 32].map((number, i) => ({
    ...standing({ model: 'Sports_Male_04', color: team.shirt, tone: pick(TONES), number, ink: team.ink, height: 1.9 + rnd() * 0.2 }, -team.dir * (2 + i), (i - 2) * 2.6),
    team: t, index: i, jitter: new THREE.Vector2(),
  })));
  const refs = [0, 1, 2].map((i) => standing({ model: 'Sports_Male_02', height: 1.82 }, i * 3 - 3, 6.8));

  // everyone with a chair
  const seated = [];
  const bench = { HOME: 0, AWAY: 1 };
  seats.forEach((s) => {
    if (s.tier !== 'Bench' && s.tier !== 'Official') return;
    const team = teams[bench[s.section]];
    const staff = ['Male_Adult_01', 'Female_Adult_03', 'Male_Adult_12', 'Female_Adult_08', 'Male_Adult_09', 'Female_Adult_04'];
    const look = !team ? { model: staff[s.number - 1], height: 1.75 }
      : s.number > 9 ? { model: 'Business_Male_01', height: 1.84 }
        : { model: 'Sports_Male_04', color: team.shirt, tone: pick(TONES), number: 40 + s.number, ink: team.ink, height: 1.96 };
    const figure = person(look);
    figure.root.position.set(s.x, 0, s.z);
    figure.root.rotation.y = s.yaw;
    group.add(figure.root);
    seated.push({ figure, id: s.id, team: bench[s.section], coach: team && s.number > 9 });
  });
  const coaches = teams.map((team, t) => standing({ model: 'Business_Male_01', height: 1.86 }, (t ? 1 : -1) * 7, -8.15));

  // laptops and monitors on the scorer's table
  const screen = new THREE.MeshBasicMaterial({ color: 0x9fd0ff });
  const shell = new THREE.MeshStandardMaterial({ color: 0x15161a, roughness: 0.4 });
  for (let x = -3; x <= 3; x += 1.2) {
    const lid = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.28, 0.03), [shell, shell, shell, shell, shell, screen]);
    lid.position.set(x, 1.05, -8.85);
    lid.rotation.x = 0.15;
    group.add(lid);
  }

  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.125, 16, 12), new THREE.MeshStandardMaterial({ color: 0xd9661f, roughness: 0.65 }));
  const ballShadow = new THREE.Mesh(disc, blob);
  ballShadow.scale.setScalar(0.35);
  group.add(ball, ballShadow);

  // ---- play --------------------------------------------------------------
  const state = { score: [102, 98], quarter: 4, clock: 288 };
  let possession = 0, holder = players[0], flight = null, held = 0, passes = 0, wait = 0;
  let cheer = 0, cheering = -1, now = 0, bounced = 0;
  const hoop = (t) => new THREE.Vector3(teams[t].dir * HOOP_X, RIM_Y, 0);
  const hands = (p) => new THREE.Vector3(p.pos.x, 2.1, p.pos.z);
  // half-court spots: [distance out from the basket, offset across]
  const SPOTS = [[8, 0], [6, 5], [6, -5], [1, 6.4], [1.6, -2.6]];

  const fly = (from, to, duration, arc, done) => { flight = { from, to, duration, arc, done, t: 0 }; holder = null; };
  const take = (player) => {
    if (player.team !== possession) passes = 0;
    possession = player.team;
    holder = player;
    held = 0;
  };
  const inbound = (t) => {
    passes = 0;
    wait = 0.6;
    take(players[t * 5 + Math.floor(rnd() * 2)]);
  };

  function shoot(p) {
    const rim = hoop(p.team);
    const three = Math.hypot(rim.x - p.pos.x, p.pos.z) > 7.2;
    const made = rnd() < (three ? 0.37 : 0.52);
    p.shooting = 0.7;
    emit('shot');
    const aim = made ? rim : rim.clone().add(new THREE.Vector3(-teams[p.team].dir * 0.2, 0.05, (rnd() - 0.5) * 0.4));
    fly(hands(p), aim, 1.15, 2.4, () => {
      if (made) {
        state.score[p.team] += three ? 3 : 2;
        cheer = 2.4;
        cheering = p.team;
        emit('score', p.team);
        fly(rim, new THREE.Vector3(rim.x, 0.12, 0), 0.5, 0, () => inbound(1 - p.team));
      } else {
        emit('miss', p.team);
        const drop = new THREE.Vector3(rim.x - teams[p.team].dir * (1 + rnd() * 3), 1.6, (rnd() - 0.5) * 6);
        fly(aim, drop, 0.7, 1.2, () => take(players.reduce((a, b) => (a.pos.distanceTo(drop) < b.pos.distanceTo(drop) ? a : b))));
      }
    });
  }

  function move(who, dt, top) {
    const dx = who.goal.x - who.pos.x, dz = who.goal.z - who.pos.z;
    const far = Math.hypot(dx, dz);
    const want = Math.min(top, far * 2.2);
    who.speed += (want - who.speed) * Math.min(1, dt * 5);
    if (far > 0.02) {
      const step = Math.min(far, who.speed * dt);
      who.pos.x += (dx / far) * step;
      who.pos.z += (dz / far) * step;
    }
    return far > 0.4 ? Math.atan2(dx, dz) : null;
  }
  const face = (who, yaw, dt) => {
    const r = who.figure.root.rotation;
    r.y += Math.atan2(Math.sin(yaw - r.y), Math.cos(yaw - r.y)) * Math.min(1, dt * 8);
  };
  const towards = (from, to) => Math.atan2(to.x - from.x, to.z - from.z);

  function update(dt) {
    now += dt;
    cheer = Math.max(0, cheer - dt);
    state.clock -= dt;
    if (state.clock <= 0) {
      state.quarter = (state.quarter % 4) + 1;
      state.clock = 720;
      emit('quarter');
      if (state.quarter === 1) state.score = [0, 0]; // next game
    }
    const dir = teams[possession].dir;

    for (const p of players) {
      if (rnd() < dt * 0.5) p.jitter.set((rnd() - 0.5) * 2.6, (rnd() - 0.5) * 2.6);
      if (p.team === possession) {
        const [out, across] = SPOTS[p.index];
        p.goal.set(dir * (HOOP_X - out) + p.jitter.x, 0, across + p.jitter.y);
      } else {
        // man to man, a step towards the basket being defended
        const mark = players[possession * 5 + p.index].pos;
        p.goal.lerpVectors(mark, hoop(possession), 0.18).setY(0);
      }
      p.goal.x = clamp(p.goal.x, -13.8, 13.8);
      p.goal.z = clamp(p.goal.z, -7, 7);
      const heading = move(p, dt, p === holder ? 4.2 : 5.2);
      p.shooting = Math.max(0, (p.shooting ?? 0) - dt);
      face(p, heading !== null && p.speed > 2 ? heading : towards(p.pos, ball.position), dt);
      const pose = p.shooting ? 'shoot' : p === holder ? 'dribble'
        : p.team !== possession && p.speed < 2.5 ? 'guard' : 'stand';
      p.figure.pose(pose, p.speed, dt);
      p.figure.root.children[0].position.y += Math.sin(clamp(p.shooting / 0.7, 0, 1) * Math.PI) * 0.45;
    }

    wait = Math.max(0, wait - dt);
    if (flight) {
      flight.t += dt;
      const k = Math.min(flight.t / flight.duration, 1);
      ball.position.lerpVectors(flight.from, flight.to, k);
      ball.position.y += Math.sin(k * Math.PI) * flight.arc;
      if (k === 1) {
        const { done } = flight;
        flight = null;
        done();
      }
    } else if (holder) {
      held += dt;
      const yaw = holder.figure.root.rotation.y;
      const phase = Math.floor((now * 5.5) / Math.PI);
      if (phase !== bounced) { bounced = phase; emit('bounce'); }
      ball.position.set(
        holder.pos.x + Math.sin(yaw) * 0.45 - Math.cos(yaw) * 0.22,
        0.13 + Math.abs(Math.sin(now * 5.5)) * 0.85,
        holder.pos.z + Math.cos(yaw) * 0.45 + Math.sin(yaw) * 0.22,
      );
      const inRange = holder.pos.x * dir > 3.5;
      if (!wait && held > 1.1 && inRange && rnd() < dt * 2.5) {
        if (passes >= 2 && rnd() < 0.25 + passes * 0.12) shoot(holder);
        else {
          const mates = players.filter((p) => p.team === possession && p !== holder);
          const to = pick(mates);
          passes++;
          const from = new THREE.Vector3(holder.pos.x, 1.35, holder.pos.z);
          fly(from, hands(to).setY(1.35), 0.2 + from.distanceTo(to.pos) / 16, 0.35, () => take(to));
        }
      }
    }
    ballShadow.position.set(ball.position.x, 0.013, ball.position.z);

    // referees: one under the basket, one trailing, one on the far sideline
    const bx = ball.position.x;
    [[dir * 14.9, 4.5], [clamp(bx - dir * 5, -13, 13), -6.9], [clamp(bx, -12, 12), 7]].forEach(([x, z], i) => {
      const r = refs[i];
      r.goal.set(x, 0, z);
      const heading = move(r, dt, 4);
      face(r, heading !== null && r.speed > 1.5 ? heading : towards(r.pos, ball.position), dt);
      r.figure.pose('stand', r.speed, dt);
    });

    coaches.forEach((c, t) => {
      if (rnd() < dt * 0.35) c.goal.x = (t ? 1 : -1) * (5 + rnd() * 6);
      const heading = move(c, dt, 1.4);
      face(c, heading ?? towards(c.pos, ball.position), dt);
      c.figure.pose(cheer && cheering === t ? 'cheer' : 'stand', c.speed, dt);
    });
    for (const s of seated) {
      const up = cheer > 0 && cheering === s.team && !s.coach;
      s.figure.pose(up ? 'cheer' : s.team === undefined ? 'type' : 'sit', 0, dt);
      if (up) s.figure.root.children[0].position.y = 0;
    }
  }

  inbound(0);
  wait = 0;
  update(0);
  return {
    group,
    state,
    update,
    /** Hide whoever sits in this seat (null to show everyone). */
    vacate(id) { seated.forEach((s) => { s.figure.root.visible = s.id !== id; }); },
  };
}
