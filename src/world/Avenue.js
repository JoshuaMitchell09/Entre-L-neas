import * as THREE from 'three';
import * as TX from '../gfx/Textures.js';
import { stdMat } from '../characters/Humanoid.js';
import { VENUES, AVENUES, WX0, WX1, HOME_WX, STOPS_W, LOT_HALF, CONNECTORS, CONN_NAMES, world, aveDz } from './WorldMap.js';
import { STADIUMS } from './StadiumConfigs.js';
import { buildVenueShell, clearShellCache } from './VenueShells.js';
import { CROSS_X, DT } from './Downtown.js';

/*
 * Avenidas de la ciudad: la Avenida Central (con el barrio de la casa y El Centro al norte) y la Avenida del Sur,
 * unidas por calles transversales. A lo largo de ellas están los estadios y complejos de fut 5 y fut 7.
 * Materiales compartidos para que el fusionado deje pocos draw calls; árboles y faroles en InstancedMesh.
 */
// Valores en coordenadas locales del nivel (dependen del estadio del evento: ver WorldMap). Son «live bindings».
export let AVE_X0 = -170, AVE_X1 = -790, AVE_XE = 170, HOME_X = -752;
export let BUS_STOPS = [];
export let CONN_X = [];           // x local de las calles que unen las avenidas
export const AVE_Z = {};          // z local del eje de cada avenida (se llena al construir la ciudad)
export function configureAvenue(shift) {
  AVE_X0 = -170; AVE_X1 = WX0 - shift; AVE_XE = WX1 - shift; HOME_X = HOME_WX - shift;
  BUS_STOPS = STOPS_W.map((b) => ({ ...b, x: b.x - shift }));
  CONN_X = CONNECTORS.map((x) => x - shift);
}
configureAvenue(0);
// Avenida más cercana a un punto (para el tráfico, los peatones y bajarse del carro)
export function nearestAve(z) { let best = null; for (const a of AVENUES) { const d = Math.abs(z - AVE_Z[a.id]); if (!best || d < best.d) best = { id: a.id, z: AVE_Z[a.id], d, name: a.name }; } return best; }
const PALETTE = ['#e9d8a6', '#f4a261', '#a8dadc', '#ffb4a2', '#d8f3dc', '#ffd6a5', '#caf0f8', '#e5989b', '#cdb4db', '#b5e48c', '#f1faee', '#d6ccc2'];

export function buildAvenue(city) {
  const g = city.group, col = city.col, rnd = city.rnd, env = city.game.env;
  clearShellCache(); city.lampHeadsFar ||= []; city.roads ||= [];
  const shift = world.shift;
  for (const A of AVENUES) AVE_Z[A.id] = city.P + 10 + aveDz(A.id);
  const zs = AVENUES.map((A) => AVE_Z[A.id]), zMin = Math.min(...zs), zMax = Math.max(...zs);
  city.aveZ = AVE_Z; city.connX = CONN_X;
  // Suelo de toda la ciudad
  const total = AVE_XE - AVE_X1, gcx = (AVE_X1 + AVE_XE) / 2;
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(total + 700, zMax - zMin + 1700), new THREE.MeshStandardMaterial({ color: 0x55703f, roughness: 1 }));
  ground.rotation.x = -Math.PI / 2; ground.position.set(gcx, -0.035, (zMin + zMax) / 2); ground.receiveShadow = true; g.add(ground);
  const line = new THREE.MeshBasicMaterial({ color: 0xf2c94c }), white = new THREE.MeshBasicMaterial({ color: 0xeeeeee });
  const sideW = []; for (let wx = WX0 + 140; wx < WX1 - 100; wx += 230) sideW.push(wx - shift);
  // Materiales compartidos de edificios
  const walls = PALETTE.map((c, i) => new THREE.MeshStandardMaterial({ map: TX.paintedWallTexture(c, 200 + i, { band: TX.shade(c, -40) }), roughness: 0.9 }));
  const winM = new THREE.MeshStandardMaterial({ map: TX.windowTexture(false), roughness: 0.2, metalness: 0.2, emissive: 0xffd28a, emissiveIntensity: 0, emissiveMap: TX.windowTexture(true) }); env.register(winM, 'emissiveIntensity', 0, 0.45);
  const doorM = stdMat('#4a3a2c', 0.6), roofM = new THREE.MeshStandardMaterial({ map: TX.zincRoofTexture([3, 1]), roughness: 0.5, metalness: 0.6 }), gateM = stdMat('#2b2b2b', 0.4, 0.7);
  const SIGNS = [['Pulpería La Amistad', '#2a9d8f'], ['Soda Doña Mari', '#f6d55c'], ['Verdulería El Huerto', '#2b9348'], ['Iglesia de San José', '#6d597a'], ['Mercado Municipal', '#bc6c25'], ['Taller El Pistón', '#495057'], ['Farmacia Santa Ana', '#2b9348'], ['Panadería Mi Tierra', '#bc6c25'], ['Escuela Central', '#1d3557'], ['Bar La Cantina', '#3a5a40'], ['Ferretería El Clavo', '#e76f51'], ['Salón de Belleza Glamour', '#d62828']];
  let si = 0;
  const building = (x, z, w, d, h, facing) => {
    const m = walls[Math.floor(rnd() * walls.length)];
    city.box(w, h, d, m, x, h / 2, z); col.addCentered(x, z, w, d, h);
    const fz = z + facing * (d / 2 + 0.02);
    for (let wx = x - w / 2 + 1.3; wx < x + w / 2 - 1; wx += 2.6) for (let fy = 1.7; fy < h - 0.8; fy += 3) {
      const win = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 1.2), winM); win.position.set(wx, fy, fz); if (facing < 0) win.rotation.y = Math.PI; g.add(win);
    }
    const door = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 2.3), doorM); door.position.set(x + (rnd() - 0.5) * (w - 3), 1.15, fz + facing * 0.01); if (facing < 0) door.rotation.y = Math.PI; g.add(door);
    if (rnd() < 0.35) { const A = TX.signAtlas('ave', SIGNS); const s = new THREE.Mesh(A.geo(si++ % SIGNS.length, Math.min(w - 0.6, 6.5), 0.85), A.mat); s.position.set(x, 3.0, fz + facing * 0.03); if (facing < 0) s.rotation.y = Math.PI; g.add(s); }
    if (h < 6 && rnd() < 0.6) { const e = city.box(w + 0.4, 0.06, 1.4, roofM, x, 3.2, z + facing * (d / 2 + 0.6)); e.rotation.x = facing * 0.15; }
  };
  const sideRoad = city.carMat('aveSideRoad', () => new THREE.MeshStandardMaterial({ map: TX.asphaltTexture([1, 1]), roughness: env.wet ? 0.28 : 0.85 }));
  const trees = [], lamps = [];
  city.venueShells = []; city.busStops = [];
  const wallSegsFor = (SEGS) => (z0, z1, holes) => { for (const [a, b] of SEGS) { let s0 = a; for (const [h0, h1] of holes.filter(([h0, h1]) => h1 > a && h0 < b).sort((p, q) => p[0] - q[0])) { if (h0 > s0) col.add(s0, 0, z0, h0, 12, z1); s0 = Math.max(s0, h1); } if (b > s0) col.add(s0, 0, z0, b, 12, z1); } };
  const connHoles = CONN_X.map((x) => [x - 8, x + 8]);
  // ---------- Cada avenida ----------
  for (const A of AVENUES) {
    const P = AVE_Z[A.id] - 10, central = A.id === 'central', mine = A.id === world.ave;
    // El tramo del estadio del evento (x ±170) lo arma la calle propia del estadio
    const SEGS = mine ? [[AVE_X1, AVE_X0], [170, AVE_XE]] : [[AVE_X1, AVE_XE]];
    const lots = VENUES.filter((v) => v.id !== world.id && v.ave === A.id).map((v) => ({ ...v, lx: v.x - shift }));
    const inLot = (x, m = 0) => lots.some((v) => Math.abs(x - v.lx) < LOT_HALF + m);
    const throughN = central ? CROSS_X : CONN_X, throughS = central ? CONN_X : [];
    const far = (x, list, d) => !list.some((c) => Math.abs(c - x) < d);
    const gapsN = [...sideW.filter((x) => far(x, throughN, 40)), ...throughN];
    const gapsS = [...sideW.filter((x) => !inLot(x, 10) && far(x, throughS, 40) && (!central || Math.abs(x - HOME_X) > 30)), ...throughS];
    for (const [a, b] of SEGS) {
      const len = b - a, cx = (a + b) / 2;
      const road = city.carMat('aveRoad' + Math.round(len), () => new THREE.MeshStandardMaterial({ map: TX.asphaltTexture([len / 11, 3]), roughness: env.wet ? 0.28 : 0.85 }));
      city.plane(len, 12, road, cx, 0, P + 10);
      const walk = city.carMat('aveWalk' + Math.round(len), () => new THREE.MeshStandardMaterial({ map: TX.sidewalkTexture([len / 4.5, 2]), roughness: 0.9 }));
      city.box(len, 0.15, 4, walk, cx, 0.075, P + 2, { cast: false }); city.box(len, 0.15, 4, walk, cx, 0.075, P + 18, { cast: false });
      col.add(a, 0, P, b, 0.15, P + 4, 'curb'); col.add(a, 0, P + 16, b, 0.15, P + 20, 'curb');
      for (let x = a + 3; x < b; x += 6) city.plane(3, 0.15, line, x, 0.012, P + 10);
      city.roads.push({ x0: a + 1, x1: b - 1, z0: P + 4.6, z1: P + 15.4, ave: A.id });
    }
    for (const zx of [...gapsN, ...gapsS]) if (!mine || zx < AVE_X0 || zx > 170) for (let i = 0; i < 8; i++) city.plane(0.6, 11, white, zx - 3.5 + i, 0.013, P + 10);
    // Estadios y complejos de esta avenida
    for (const v of lots) city.venueShells.push({ ...v, ...buildVenueShell(city, STADIUMS[v.id], v.lx, P) });
    // Filas de locales: norte (mira hacia −z) y sur (mira hacia +z), con huecos de calles
    for (const [zc, facing, depth] of [[P + 20.5 + 5, -1, 10], [P - 0.5 - 6, 1, 12]]) {
      const gaps = facing < 0 ? gapsN : gapsS, through = facing < 0 ? throughN : throughS;
      for (const [sa, sb] of SEGS) for (let x = sb; x > sa + 2;) {
        const w = 8 + Math.floor(rnd() * 9), xc = x - w / 2;
        if (facing > 0 && inLot(xc, w / 2)) { x -= w; continue; } // frente de otro estadio
        const nearGap = gaps.some((gx) => Math.abs(xc - gx) < w / 2 + 4);
        const home = central && facing > 0 && Math.abs(xc - HOME_X) < w / 2 + 9;
        const stop = facing > 0 && BUS_STOPS.some((b) => b.ave === A.id && Math.abs(xc - b.x) < 3);
        if (nearGap) { // calle lateral: las que unen avenidas o van al Centro siguen; las demás quedan cerradas al fondo
          const th = through.some((cx) => Math.abs(xc - cx) < w / 2 + 4);
          if (!th) { city.box(8, 3, 0.3, walls[0], xc, 1.5, facing < 0 ? zc + depth / 2 : zc - depth / 2); col.addCentered(xc, facing < 0 ? zc + depth / 2 : zc - depth / 2, 8, 0.3, 3); }
          city.plane(8, depth, sideRoad, xc, 0.002, zc);
        } else if (!home && !stop) {
          const h = rnd() < 0.18 ? 12 + rnd() * 14 : rnd() < 0.3 ? 9 + rnd() * 3 : rnd() < 0.5 ? 6.5 : 4.2;
          building(xc, zc, w - 0.2, depth, h, facing);
        } else if (stop) building(xc, zc, w - 0.2, depth, 4.2, facing);
        x -= w;
      }
    }
    // Cierres en los extremos y detrás de las filas (sin tapar los frentes de los estadios, las transversales ni El Centro)
    for (const ex of [AVE_X1 - 1, AVE_XE + 1]) { city.box(2, 6, 60, walls[1], ex, 3, P + 10); col.add(ex - 1, 0, P - 25, ex + 1, 8, P + 40); }
    const ws = wallSegsFor(SEGS);
    ws(P - 26, P - 24, [...lots.map((v) => [v.lx - LOT_HALF, v.lx + LOT_HALF]), ...(central ? connHoles : [])]);
    ws(P + 36, P + 38, central ? [[DT.west, DT.east]] : connHoles);
    // Árboles y faroles
    const clear = (x) => (central && Math.abs(x - HOME_X) < 16) || BUS_STOPS.some((b) => b.ave === A.id && Math.abs(x - b.x) < 6) || CONN_X.some((c) => Math.abs(x - c) < 8);
    for (const [sa, sb] of SEGS) {
      for (let x = sb - 8; x > sa + 5; x -= 18 + rnd() * 6) { if (!clear(x) && !inLot(x, -20)) trees.push([x, P + 1.4 + rnd() * 0.4, 0.8 + rnd() * 0.4]); if (!clear(x - 9)) trees.push([x - 9, P + 18.6, 0.7 + rnd() * 0.4]); }
      for (let x = sb - 12; x > sa + 5; x -= 28) { if (!clear(x)) lamps.push([x, P + 3.6, 1]); if (!clear(x - 14)) lamps.push([x - 14, P + 16.4, -1]); }
    }
    // Paradas de bus de esta avenida
    for (const b of BUS_STOPS.filter((b) => b.ave === A.id)) {
      const bz = P + 1.8, sign = TX.signTexture(`🚌 PARADA · ${b.name.toUpperCase()}`, '#1d3557', '#ffffff', 768, 96, 'bold 44px Arial');
      city.box(4, 0.08, 1.8, stdMat('#2b2d42', 0.5, 0.5), b.x, 2.6, bz); city.box(4, 2.5, 0.05, city.carMat('stopAd', () => new THREE.MeshStandardMaterial({ map: TX.adTexture('ASCENSO TOTAL', '#0b3d91', '#ffffff', 'Todo el fútbol tico'), roughness: 0.4 })), b.x, 1.3, bz - 0.85);
      for (const sx of [-1.9, 1.9]) city.box(0.08, 2.6, 0.08, stdMat('#2b2d42', 0.5, 0.6), b.x + sx, 1.3, bz + 0.8);
      const sg = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 0.45), new THREE.MeshBasicMaterial({ map: sign })); sg.position.set(b.x, 2.85, bz + 0.92); g.add(sg);
      city.box(2.6, 0.06, 0.45, city.carMat('stopBench', () => new THREE.MeshStandardMaterial({ map: TX.woodTexture(), roughness: 0.7 })), b.x, 0.48, bz - 0.5);
      col.addCentered(b.x, bz - 0.85, 4, 0.2, 2.6);
      city.busStops.push({ ...b, pos: new THREE.Vector3(b.x, 0, P + 2.6), z: P + 10 });
    }
  }
  // ---------- Calles que unen las avenidas ----------
  const zS = AVE_Z.sur, zC = AVE_Z.central, za = Math.min(zS, zC) + 6, zb = Math.max(zS, zC) - 6;
  const cRoad = city.carMat('connRoad', () => new THREE.MeshStandardMaterial({ map: TX.asphaltTexture([1, (zb - za) / 11]), roughness: env.wet ? 0.28 : 0.85 }));
  const cWalk = city.carMat('connWalk', () => new THREE.MeshStandardMaterial({ map: TX.sidewalkTexture([1, (zb - za) / 4.5]), roughness: 0.9 }));
  CONN_X.forEach((cx, i) => {
    city.plane(9, zb - za + 2, cRoad, cx, 0.003, (za + zb) / 2);
    for (const sd of [-1, 1]) { city.box(2.6, 0.15, zb - za - 8, cWalk, cx + sd * 5.8, 0.075, (za + zb) / 2, { cast: false }); col.add(cx + sd * 5.8 - 1.3, 0, za + 4, cx + sd * 5.8 + 1.3, 0.15, zb - 4, 'curb'); }
    for (let z = za + 6; z < zb - 4; z += 6) city.plane(0.15, 3, line, cx, 0.012, z);
    for (let z = za + 14; z < zb - 10; z += 30) { lamps.push([cx + 5.4, z, 0, 'x']); }
    city.roads.push({ x0: cx - 4, x1: cx + 4, z0: za - 6, z1: zb + 6, conn: i });
    // Rótulo de la calle en cada esquina
    const tx = TX.signTexture(CONN_NAMES[i] || 'Calle', '#1b4332', '#ffffff', 512, 80, 'bold 44px Arial');
    for (const zz of [za + 1.5, zb - 1.5]) { const sp = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 0.36), new THREE.MeshBasicMaterial({ map: tx, side: THREE.DoubleSide })); sp.position.set(cx + 6.6, 2.7, zz); sp.rotation.y = Math.PI / 2; g.add(sp); city.box(0.07, 2.8, 0.07, stdMat('#3a3f44', 0.5, 0.7), cx + 6.6, 1.4, zz, { cast: false }); }
  });
  // ---------- Árboles y faroles (instanciados) ----------
  const trunkG = new THREE.CylinderGeometry(0.16, 0.24, 3, 7); trunkG.translate(0, 1.5, 0);
  const crownG = new THREE.IcosahedronGeometry(1.8, 1); crownG.translate(0, 4.0, 0);
  const tTr = new THREE.InstancedMesh(trunkG, stdMat('#6b4f35', 0.9), trees.length), tCr = new THREE.InstancedMesh(crownG, stdMat('#2f6b2a', 0.85), trees.length);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  trees.forEach(([x, z, k], i) => { m4.compose(new THREE.Vector3(x, 0, z), q.setFromAxisAngle(up, rnd() * 6), s.set(k, k, k)); tTr.setMatrixAt(i, m4); tCr.setMatrixAt(i, m4); col.addCentered(x, z, 0.4, 0.4, 3); });
  tTr.castShadow = tCr.castShadow = true; g.add(tTr, tCr);
  const poleG = new THREE.CylinderGeometry(0.08, 0.1, 6, 6); poleG.translate(0, 3, 0);
  const headG = new THREE.BoxGeometry(0.4, 0.15, 0.6); headG.translate(0, 5.9, 1.2);
  const armG = new THREE.BoxGeometry(0.12, 0.1, 1.4); armG.translate(0, 6, 0.65);
  const lampM = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffd9a0, emissiveIntensity: 0 }); env.register(lampM, 'emissiveIntensity', 0, 2.5);
  const lp = new THREE.InstancedMesh(poleG, stdMat('#3a3f44', 0.5, 0.7), lamps.length), la = new THREE.InstancedMesh(armG, stdMat('#3a3f44', 0.5, 0.7), lamps.length), lh = new THREE.InstancedMesh(headG, lampM, lamps.length);
  lamps.forEach(([x, z, f, ax], i) => {
    const yaw = ax === 'x' ? -Math.PI / 2 : f > 0 ? 0 : Math.PI;
    m4.compose(new THREE.Vector3(x, 0, z), q.setFromAxisAngle(up, yaw), s.set(1, 1, 1)); lp.setMatrixAt(i, m4); la.setMatrixAt(i, m4); lh.setMatrixAt(i, m4); col.addCentered(x, z, 0.25, 0.25, 6);
    const hd = new THREE.Vector3(0, 5.82, 1.2).applyQuaternion(q); (city.lampHeads ||= []).push(new THREE.Vector3(x + hd.x, 5.82, z + hd.z));
  });
  g.add(lp, la, lh);
  // ---------- Casa del fotógrafo (Avenida Central): dos pisos, cochera, portón ----------
  const P = AVE_Z.central - 10;
  const hx = HOME_X, hd = 14, hz = P - 4.5 - hd / 2, hw = 13, hh = 6.4;
  const houseM = new THREE.MeshStandardMaterial({ map: TX.paintedWallTexture('#f2e8cf', 77, { band: '#bc6c25' }), roughness: 0.85 });
  city.box(hw, hh, hd, houseM, hx, hh / 2, hz); col.addCentered(hx, hz, hw, hd, hh);
  const roof = new THREE.Mesh(new THREE.ConeGeometry(hw * 0.78, 2.4, 4, 1), stdMat('#9a3b2a', 0.7)); roof.rotation.y = Math.PI / 4; roof.scale.set(1, 1, hd / hw); roof.position.set(hx, hh + 1.2, hz); roof.castShadow = true; g.add(roof);
  const fz = hz + hd / 2 + 0.02;
  const hdoor = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 2.3), stdMat('#5a2e1a', 0.5)); hdoor.position.set(hx - 2.5, 1.15, fz); g.add(hdoor);
  const garage = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 2.5), new THREE.MeshStandardMaterial({ map: TX.zincRoofTexture([1, 3]), roughness: 0.5, metalness: 0.6 })); garage.position.set(hx + 3, 1.25, fz); g.add(garage);
  for (const wx of [hx - 4.8, hx - 0.2]) { const w = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 1.2), winM); w.position.set(wx, 1.7, fz); g.add(w); }
  for (const wx of [hx - 4, hx, hx + 4]) { const w = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 1.2), winM); w.position.set(wx, 4.6, fz); g.add(w); }
  city.box(3.2, 1.2, 0.2, houseM, hx - 4.9, 0.6, P - 0.4); city.box(8.2, 1.2, 0.2, houseM, hx + 2.4, 0.6, P - 0.4);
  col.addCentered(hx - 4.9, P - 0.4, 3.2, 0.2, 1.2); col.addCentered(hx + 2.4, P - 0.4, 8.2, 0.2, 1.2);
  for (const sx of [-1, 1]) { city.box(0.2, 1.2, 4.2, houseM, hx + sx * 6.5, 0.6, P - 2.5); col.addCentered(hx + sx * 6.5, P - 2.5, 0.2, 4.2, 1.2); }
  const lawn = new THREE.Mesh(new THREE.PlaneGeometry(12.8, 3.9), stdMat('#4f7a3a', 1)); lawn.rotation.x = -Math.PI / 2; lawn.position.set(hx, 0.01, P - 2.5); lawn.receiveShadow = true; g.add(lawn);
  const gate = city.box(1.6, 1.4, 0.06, gateM, hx - 2.5, 0.7, P - 0.35); gate.visible = false;
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 0.5), new THREE.MeshBasicMaterial({ map: TX.signTexture('🏠 MI CASA', '#ffffff', '#1d3557', 512, 110, 'bold 56px Arial') })); plate.position.set(hx - 4.8, 1.5, P - 0.28); g.add(plate);
  city.spots.home = new THREE.Vector3(hx - 2.5, 0, P + 1.6);
  city.spots.homeCar = new THREE.Vector3(hx + 4, 0, P + 5.6);
}
