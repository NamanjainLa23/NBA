// Hardwood floor with regulation markings, baskets and courtside furniture.
import * as THREE from 'three';
import { canvasTexture, std, struts } from './util.js';

const FT = 0.3048;
const LEN = 94, WID = 50; // feet

function courtTexture() {
  const s = 20; // pixels per foot
  const apron = 4;
  return canvasTexture((LEN + apron * 2) * s, (WID + apron * 2) * s, (g, w, h) => {
    g.fillStyle = '#3d1a63';
    g.fillRect(0, 0, w, h);
    g.translate(apron * s, apron * s);
    g.scale(s, s);

    // planks
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let y = 0; y < WID; y += 0.5) {
      for (let x = -rnd() * 6; x < LEN; ) {
        const l = 3 + rnd() * 6;
        g.fillStyle = `hsl(${30 + rnd() * 5}, ${50 + rnd() * 12}%, ${52 + rnd() * 13}%)`;
        g.fillRect(Math.max(x, 0), y, Math.min(x + l, LEN) - Math.max(x, 0), 0.5);
        g.fillStyle = 'rgba(110, 60, 20, 0.13)';
        for (let k = 0; k < 3; k++) g.fillRect(Math.max(x, 0), y + rnd() * 0.46, Math.min(l, LEN - Math.max(x, 0)), 0.04);
        x += l;
      }
    }

    g.strokeStyle = '#fff';
    g.lineWidth = 0.22;
    const circle = (x, y, r, a0 = 0, a1 = Math.PI * 2) => {
      g.beginPath();
      g.arc(x, y, r, a0, a1);
      g.stroke();
    };
    for (const end of [0, 1]) {
      g.save();
      if (end) { g.translate(LEN, WID); g.rotate(Math.PI); }
      g.fillStyle = '#552583';
      g.fillRect(0, 17, 19, 16); // paint
      g.strokeRect(0, 17, 19, 16);
      g.strokeRect(0, 19, 19, 12);
      circle(19, 25, 6);
      circle(5.25, 25, 4, -Math.PI / 2, Math.PI / 2); // restricted area
      const a = Math.asin(22 / 23.75);
      g.beginPath();
      g.moveTo(0, 3);
      g.arc(5.25, 25, 23.75, -a, a);
      g.lineTo(0, 47);
      g.stroke();
      g.restore();
    }
    g.strokeRect(0, 0, LEN, WID);
    g.beginPath();
    g.moveTo(47, 0);
    g.lineTo(47, WID);
    g.stroke();
    circle(47, 25, 6);
    lakersLogo(g);

    g.fillStyle = '#fff';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = 'bold 2.8px Arial';
    for (const [x, rot] of [[-2, -Math.PI / 2], [LEN + 2, Math.PI / 2]]) {
      g.save();
      g.translate(x, 25);
      g.rotate(rot);
      g.fillText('LAKERS', 0, 0);
      g.restore();
    }
  });
}

function lakersLogo(g) {
  const gold = '#fdb927', purple = '#552583';
  g.save();
  g.translate(47, 25);
  g.scale(1.3, 1.3);
  g.fillStyle = gold;
  g.strokeStyle = purple;
  g.lineWidth = 0.28;
  g.beginPath();
  g.arc(0, 0, 8, 0, Math.PI * 2);
  g.fill();
  g.stroke();
  // ball seams
  for (const [x0, y0, cx, cy, x1, y1] of [
    [0, -8, 1.6, 0, 0, 8], [-8, 0, 0, -1.6, 8, 0],
    [-5.6, -5.7, -1.5, 0, -5.6, 5.7], [5.6, -5.7, 1.5, 0, 5.6, 5.7],
  ]) {
    g.beginPath();
    g.moveTo(x0, y0);
    g.quadraticCurveTo(cx, cy, x1, y1);
    g.stroke();
  }
  // speed lines
  g.fillStyle = purple;
  for (let i = 0; i < 4; i++) g.fillRect(-13.5 + i * 0.9, -3.4 + i * 1.1, 6, 0.45);
  g.rotate(-0.09);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  for (const [text, size, y] of [['LOS ANGELES', 2.3, -3], ['LAKERS', 6.2, 1.4]]) {
    g.font = `italic 900 ${size}px "Arial Black", Arial`;
    g.lineWidth = size * 0.2;
    g.strokeStyle = '#fff';
    g.strokeText(text, 0, y);
    g.fillStyle = purple;
    g.fillText(text, 0, y);
  }
  g.restore();
}

function hoop(sign) {
  const group = new THREE.Group();
  const baseline = (LEN / 2) * FT;
  const boardX = baseline - 4 * FT;
  const rimX = baseline - 5.25 * FT;
  const pad = std(0x12306e, { roughness: 0.6 });
  const steel = std(0x222831, { metalness: 0.6, roughness: 0.4 });

  const base = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.8, 1.1), pad);
  base.position.set(baseline + 1.6, 0.4, 0);
  group.add(base);
  const v = (x, y) => new THREE.Vector3(x, y, 0);
  group.add(struts([[v(baseline + 1.4, 0.7), v(baseline + 0.8, 2.6)], [v(baseline + 0.8, 2.6), v(boardX + 0.05, 3.3)]], 0.13, steel));

  const glass = new THREE.Mesh(
    new THREE.BoxGeometry(0.05, 3.5 * FT, 6 * FT),
    new THREE.MeshStandardMaterial({ color: 0xcfe8ff, transparent: true, opacity: 0.22, roughness: 0.05, depthWrite: false }),
  );
  glass.position.set(boardX, 3.35, 0);
  group.add(glass);
  const frame = (w, h, y, mat) => {
    const c = (yy, zz) => new THREE.Vector3(boardX - 0.03, yy, zz);
    const p = [c(y - h / 2, -w / 2), c(y - h / 2, w / 2), c(y + h / 2, w / 2), c(y + h / 2, -w / 2)];
    group.add(struts(p.map((q, i) => [q, p[(i + 1) % 4]]), 0.02, mat));
  };
  const white = std(0xffffff, { emissive: 0x555555 });
  frame(6 * FT, 3.5 * FT, 3.35, white);
  frame(24 * 0.0254, 18 * 0.0254, 3.27, white);

  const orange = std(0xff5a1f, { emissive: 0x6a1d00 });
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.2286, 0.018, 8, 28), orange);
  rim.rotation.x = Math.PI / 2;
  rim.position.set(rimX, 10 * FT, 0);
  group.add(rim);
  const net = new THREE.Mesh(
    new THREE.CylinderGeometry(0.225, 0.14, 0.42, 14, 4, true),
    new THREE.MeshBasicMaterial({ color: 0xffffff, wireframe: true }),
  );
  net.position.set(rimX, 10 * FT - 0.22, 0);
  group.add(net);

  group.scale.x = sign;
  return group;
}

export function createCourt() {
  const group = new THREE.Group();

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(56, 42), std(0x3a3f4d, { roughness: 0.9 }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.02;
  group.add(floor);

  const court = new THREE.Mesh(
    new THREE.PlaneGeometry((LEN + 8) * FT, (WID + 8) * FT),
    new THREE.MeshPhysicalMaterial({ map: courtTexture(), roughness: 0.55, clearcoat: 0.6, clearcoatRoughness: 0.32, envMapIntensity: 0.25, color: 0xc9c4bc }),
  );
  court.rotation.x = -Math.PI / 2;
  court.position.y = 0.005;
  group.add(court, hoop(1), hoop(-1));

  const led = canvasTexture(1024, 96, (g, w, h) => {
    g.fillStyle = '#0a2a7a';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#fff';
    g.font = 'bold 56px Arial';
    g.textBaseline = 'middle';
    g.fillText('HARBOR CITY HOOPS  •  GAME NIGHT', 40, h / 2);
  });
  const dark = std(0x101218);
  const table = new THREE.Mesh(new THREE.BoxGeometry(8, 0.9, 0.8), [
    dark, dark, dark, dark, new THREE.MeshBasicMaterial({ map: led }), dark,
  ]);
  table.position.set(0, 0.45, -8.9);
  group.add(table);
  return group;
}
