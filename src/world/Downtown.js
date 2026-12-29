import * as THREE from 'three';
import * as TX from '../gfx/Textures.js';
import { stdMat } from '../characters/Humanoid.js';

/*
 * El Centro: barrio de cuadras al norte de la avenida. Calles transversales que cruzan la fila de locales,
 * una calle paralela (Calle Central), edificios altos con volumen real (oficinas, apartamentos, hotel)
 * y un parque. Tres edificios se pueden recorrer por dentro: el centro comercial, el hotel y la torre de Ascenso Total.
 */
// Posiciones locales (se desplazan según dónde quede el Centro respecto del estadio del evento)
const CROSS_BASE = [-480, -300, -110, 80];
export let CROSS_X = CROSS_BASE.slice(); // calles transversales (norte-sur)
export const DT = { west: -505, east: 140, cs0: 86, cs1: 104, north: 132, dx: 0 }; // z relativas a P
export function configureDowntown(dx) { CROSS_X = CROSS_BASE.map((x) => x + dx); DT.west = -505 + dx; DT.east = 140 + dx; DT.dx = dx; }
const ROAD_W = 9, WALK_W = 2.6;

// Fachada de edificio: pisos de 3.4 m con franjas de ventanas y antepechos. lit: ventanas encendidas al azar (noche).
const facadeCache = new Map();
function facadeTex(style, lit) {
  const key = style.key + lit; if (facadeCache.has(key)) return facadeCache.get(key);
  const c = TX.makeCanvas(512, 512), x = c.getContext('2d'), F = 4, B = 4, fh = 512 / F, bw = 512 / B;
  let s = 7 + style.key.length * 13; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  x.fillStyle = lit ? '#000' : style.frame; x.fillRect(0, 0, 512, 512);
  for (let f = 0; f < F; f++) for (let b = 0; b < B; b++) {
    const wx = b * bw + bw * style.gap, wy = f * fh + fh * style.sill, ww = bw * (1 - 2 * style.gap), wh = fh * style.winH;
    if (lit) { if (rnd() < 0.42) { const warm = rnd() < 0.7; x.fillStyle = warm ? `rgba(255,${200 + rnd() * 30 | 0},${130 + rnd() * 40 | 0},1)` : 'rgba(200,225,255,1)'; x.fillRect(wx, wy, ww, wh); } continue; }
    const g = x.createLinearGradient(wx, wy, wx + ww, wy + wh); g.addColorStop(0, style.glass[0]); g.addColorStop(1, style.glass[1]); x.fillStyle = g; x.fillRect(wx, wy, ww, wh);
    x.fillStyle = 'rgba(255,255,255,0.08)'; x.fillRect(wx, wy, ww * 0.35, wh);
    x.strokeStyle = style.mullion; x.lineWidth = 3; x.strokeRect(wx, wy, ww, wh);
    if (style.split) { x.beginPath(); x.moveTo(wx + ww / 2, wy); x.lineTo(wx + ww / 2, wy + wh); x.stroke(); }
    if (style.balcony) { x.fillStyle = style.mullion; x.fillRect(wx - 4, wy + wh - 6, ww + 8, 6); for (let k = wx; k < wx + ww; k += 10) x.fillRect(k, wy + wh * 0.62, 2, wh * 0.38); }
  }
  if (!lit) { const img = x.getImageData(0, 0, 512, 512), d = img.data; for (let i = 0; i < d.length; i += 4) { const n = (Math.random() - 0.5) * 10; d[i] += n; d[i + 1] += n; d[i + 2] += n; } x.putImageData(img, 0, 0); }
  const t = TX.toTex(c, { srgb: true }); facadeCache.set(key, t); return t;
}
const STYLES = [
  { key: 'oficina', frame: '#c9c6bd', glass: ['#3c5468', '#1f2f3c'], mullion: '#8d9196', gap: 0.06, sill: 0.28, winH: 0.6, split: true },
  { key: 'vidrio', frame: '#5d7385', glass: ['#7fa3bf', '#2b4a63'], mullion: '#3a4a56', gap: 0.015, sill: 0.08, winH: 0.86, split: true },
  { key: 'aptos', frame: '#e8dcc6', glass: ['#4a5560', '#2a3038'], mullion: '#6b5d4b', gap: 0.16, sill: 0.3, winH: 0.5, balcony: true },
  { key: 'antiguo', frame: '#d7b98f', glass: ['#3a4148', '#20262b'], mullion: '#7a5a3a', gap: 0.2, sill: 0.25, winH: 0.55, split: true },
  { key: 'moderno', frame: '#efefef', glass: ['#526b7a', '#24343f'], mullion: '#cfd3d6', gap: 0.04, sill: 0.18, winH: 0.7 },
];

export function buildDowntown(city) {
  const g = city.group, col = city.col, P = city.aveZ ? city.aveZ.central - 10 : city.P, env = city.game.env, rnd = city.rnd; // El Centro está al norte de la Avenida Central
  const Z = (dz) => P + dz;
  city.roads ||= []; city.idleSpots ||= []; city.lampHeads ||= [];
  const road = city.carMat('dtRoad', () => new THREE.MeshStandardMaterial({ map: TX.asphaltTexture([4, 20]), roughness: env.wet ? 0.3 : 0.85 }));
  const walkM = city.carMat('dtWalk', () => new THREE.MeshStandardMaterial({ map: TX.sidewalkTexture([2, 20]), roughness: 0.9 }));
  const line = new THREE.MeshBasicMaterial({ color: 0xf2c94c }), white = new THREE.MeshBasicMaterial({ color: 0xeeeeee });
  const box = (w, h, d, m, x, y, z, o) => city.box(w, h, d, m, x, y, z, o);
  // --- Calles transversales: de la avenida hasta la Calle Central ---
  const zA = Z(15.4), zB = Z(DT.cs0 + WALK_W + 0.4);
  for (const cx of CROSS_X) {
    const len = zB - zA;
    const r = city.plane(ROAD_W, len, road, cx, 0.003, (zA + zB) / 2); r.material = road;
    for (const s of [-1, 1]) { box(WALK_W, 0.15, Z(DT.cs0) - Z(20), walkM, cx + s * (ROAD_W / 2 + WALK_W / 2), 0.075, (Z(20) + Z(DT.cs0)) / 2, { cast: false }); col.add(cx + s * (ROAD_W / 2) - (s < 0 ? WALK_W : 0), 0, Z(20), cx + s * (ROAD_W / 2) + (s > 0 ? WALK_W : 0), 0.15, Z(DT.cs0), 'curb'); }
    for (let z = Z(24); z < Z(DT.cs0); z += 6) city.plane(0.15, 3, line, cx, 0.012, z);
    for (let i = 0; i < 6; i++) city.plane(ROAD_W - 1, 0.5, white, cx, 0.013, Z(21.5) + i * 0.9 - 0.4); // paso peatonal en la esquina
    city.roads.push({ x0: cx - ROAD_W / 2 + 0.8, x1: cx + ROAD_W / 2 - 0.8, z0: zA - 1, z1: zB });
  }
  // --- Calle Central (este-oeste) ---
  const cs = (Z(DT.cs0 + WALK_W) + Z(DT.cs1 - WALK_W)) / 2, csW = (DT.cs1 - DT.cs0) - 2 * WALK_W, cx0 = DT.west + 18, cx1 = DT.east - 4;
  city.plane(cx1 - cx0, csW, city.carMat('dtRoadX', () => new THREE.MeshStandardMaterial({ map: TX.asphaltTexture([24, 2]), roughness: env.wet ? 0.3 : 0.85 })), (cx0 + cx1) / 2, 0.004, cs);
  for (let x = cx0 + 2; x < cx1; x += 6) city.plane(3, 0.15, line, x, 0.012, cs);
  const walkX = city.carMat('dtWalkX', () => new THREE.MeshStandardMaterial({ map: TX.sidewalkTexture([30, 1]), roughness: 0.9 }));
  for (const [z0, z1] of [[Z(DT.cs0), Z(DT.cs0 + WALK_W)], [Z(DT.cs1 - WALK_W), Z(DT.cs1)]]) {
    // aceras de la Calle Central con huecos donde llegan las transversales
    let a = cx0;
    for (const xx of [...CROSS_X.filter((c) => c > cx0 && c < cx1), cx1 + ROAD_W]) {
      const b = Math.min(cx1, xx - ROAD_W / 2);
      if (b - a > 0.5 && !(z0 < Z(DT.cs0 + 1) && false)) { box(b - a, 0.15, z1 - z0, walkX, (a + b) / 2, 0.075, (z0 + z1) / 2, { cast: false }); col.add(a, 0, z0, b, 0.15, z1, 'curb'); }
      a = xx + ROAD_W / 2;
    }
  }
  city.roads.push({ x0: cx0 + 1, x1: cx1 - 1, z0: Z(DT.cs0 + WALK_W) + 0.8, z1: Z(DT.cs1 - WALK_W) - 0.8 });
  // --- Faroles (instanciados) ---
  const lamps = [];
  for (const cx of CROSS_X) for (let z = Z(30); z < Z(DT.cs0); z += 22) lamps.push([cx + ROAD_W / 2 + 0.6, z, -1, 'x']);
  for (let x = cx0 + 10; x < cx1; x += 24) { lamps.push([x, Z(DT.cs0 + 0.6), 1, 'z']); lamps.push([x + 12, Z(DT.cs1 - 0.6), -1, 'z']); }
  {
    const poleG = new THREE.CylinderGeometry(0.08, 0.1, 6.5, 6); poleG.translate(0, 3.25, 0);
    const armG = new THREE.BoxGeometry(0.12, 0.1, 1.5); armG.translate(0, 6.4, 0.7);
    const headG = new THREE.BoxGeometry(0.45, 0.16, 0.65); headG.translate(0, 6.3, 1.3);
    const lampM = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffd9a0, emissiveIntensity: 0 }); env.register(lampM, 'emissiveIntensity', 0, 2.5);
    const poleM = stdMat('#3a3f44', 0.5, 0.7), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1), up = new THREE.Vector3(0, 1, 0);
    const ip = new THREE.InstancedMesh(poleG, poleM, lamps.length), ia = new THREE.InstancedMesh(armG, poleM, lamps.length), ih = new THREE.InstancedMesh(headG, lampM, lamps.length);
    lamps.forEach(([x, z, f, ax], i) => {
      const yaw = ax === 'z' ? (f > 0 ? 0 : Math.PI) : -Math.PI / 2;
      m4.compose(new THREE.Vector3(x, 0, z), q.setFromAxisAngle(up, yaw), one); ip.setMatrixAt(i, m4); ia.setMatrixAt(i, m4); ih.setMatrixAt(i, m4);
      const hd = new THREE.Vector3(0, 6.22, 1.3).applyQuaternion(q); city.lampHeads.push(new THREE.Vector3(x + hd.x, 6.22, z + hd.z));
      col.addCentered(x, z, 0.25, 0.25, 6);
    });
    for (const m of [ip, ia, ih]) { m.castShadow = false; m.userData.noMerge = true; g.add(m); }
  }
  // --- Edificios grandes ---
  const lots = [];
  const blocks = [];
  for (let i = 0; i < CROSS_X.length - 1; i++) blocks.push([CROSS_X[i] + ROAD_W / 2 + WALK_W, CROSS_X[i + 1] - ROAD_W / 2 - WALK_W]);
  blocks.push([CROSS_X[CROSS_X.length - 1] + ROAD_W / 2 + WALK_W, DT.east - 1]);
  // Cuadras del sur (entre la parte de atrás de los locales de la avenida y la Calle Central) y del norte
  const southZ0 = Z(32), southZ1 = Z(DT.cs0), northZ0 = Z(DT.cs1), northZ1 = Z(DT.north - 1);
  blocks.forEach(([a, b], bi) => {
    if (bi === 1) { buildPark(city, a, b, southZ0, southZ1); }
    else if (bi === 2) { const w = Math.min(64, b - a - 4); lots.push({ x: (a + b) / 2, z: southZ1 - 15, w, d: 28, floors: 3, facing: 1, style: STYLES[4], enter: 'mall' }); lots.push({ x: (a + b) / 2, z: southZ0 + 11, w: w * 0.9, d: 18, floors: 6, facing: -1, style: STYLES[2] }); }
    else {
      let x = a + 1;
      while (x < b - 10) { const w = Math.min(b - x - 1, 16 + Math.floor(rnd() * 14)); if (w < 12) break; const tall = rnd() < 0.5; lots.push({ x: x + w / 2, z: southZ1 - 12, w: w - 1.5, d: 22, floors: tall ? 7 + Math.floor(rnd() * 6) : 4 + Math.floor(rnd() * 3), facing: 1, style: STYLES[Math.floor(rnd() * STYLES.length)] }); x += w; }
    }
    // norte
    if (bi === 0) { const w = Math.min(40, b - a - 4); lots.push({ x: a + w / 2 + 2, z: northZ0 + 13, w, d: 24, floors: 9, facing: -1, style: STYLES[3], enter: 'hotel' }); let x = a + w + 4; while (x < b - 12) { const ww = Math.min(b - x - 1, 18 + Math.floor(rnd() * 10)); lots.push({ x: x + ww / 2, z: northZ0 + 12, w: ww - 1.5, d: 22, floors: 5 + Math.floor(rnd() * 6), facing: -1, style: STYLES[Math.floor(rnd() * STYLES.length)] }); x += ww; } }
    else if (bi === 2) { const w = 34; lots.push({ x: a + w / 2 + 3, z: northZ0 + 12, w, d: 22, floors: 14, facing: -1, style: STYLES[1], enter: 'office' }); lots.push({ x: b - 14, z: northZ0 + 12, w: 24, d: 22, floors: 8, facing: -1, style: STYLES[0] }); }
    else { let x = a + 1; while (x < b - 12) { const ww = Math.min(b - x - 1, 18 + Math.floor(rnd() * 12)); if (ww < 12) break; lots.push({ x: x + ww / 2, z: northZ0 + 12, w: ww - 1.5, d: 22, floors: 4 + Math.floor(rnd() * 9), facing: -1, style: STYLES[Math.floor(rnd() * STYLES.length)] }); x += ww; } }
  });
  for (const L of lots) tower(city, L);
  // Detrás de las torres del sur: parqueos públicos con carros (llenan el espacio hasta la fila de locales de la avenida)
  const lotM = city.carMat('dtLot', () => new THREE.MeshStandardMaterial({ map: TX.asphaltTexture([6, 3]), roughness: 0.85 })), paint = new THREE.MeshBasicMaterial({ color: 0xeeeeee });
  blocks.forEach(([a, b], bi) => {
    if (bi === 1) return;
    const zTop = bi === 2 ? southZ0 + 2 : southZ1 - 23.5, z0 = southZ0 - 0.5; if (zTop - z0 < 8) return;
    city.plane(b - a, zTop - z0, lotM, (a + b) / 2, 0.006, (z0 + zTop) / 2);
    for (let x = a + 3; x < b - 2; x += 2.8) { city.plane(0.1, 4.6, paint, x - 1.4, 0.01, z0 + 3); if (rnd() < 0.55) { const c = city.makeCar(['#c0c0c0', '#1d3557', '#e63946', '#2a2a2a', '#457b9d', '#8d99ae', '#6a994e'][Math.floor(rnd() * 7)]); c.position.set(x, 0, z0 + 3); c.rotation.y = Math.PI / 2; col.addCentered(x, z0 + 3, 1.9, 4.3, 1.5); } }
    const sgn = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 0.6), new THREE.MeshBasicMaterial({ map: TX.signTexture('🅿 PARQUEO PÚBLICO', '#0b3d91', '#ffffff', 512, 90, 'bold 44px Arial') })); sgn.position.set(a + 2.5, 2.4, zTop - 0.6); g.add(sgn);
    city.box(0.1, 2.2, 0.1, stdMat('#333', 0.5, 0.6), a + 2.5, 1.1, zTop - 0.6, { cast: false });
  });
  // Carros parqueados a lo largo de la Calle Central
  for (let x = cx0 + 8; x < cx1 - 6; x += 7 + rnd() * 9) { if (CROSS_X.some((c) => Math.abs(c - x) < 9)) continue; const side = rnd() < 0.5 ? -1 : 1; const c = city.makeCar(['#c0c0c0', '#1d3557', '#e63946', '#2a2a2a', '#457b9d', '#ffb703'][Math.floor(rnd() * 6)]); c.position.set(x, 0, cs + side * (csW / 2 - 1.3)); c.rotation.y = side > 0 ? Math.PI : 0; col.addCentered(x, c.position.z, 4.3, 1.9, 1.5); }
  // Límites del barrio
  col.add(DT.west - 1, 0, Z(30.5), DT.west, 14, Z(DT.north)); col.add(DT.east, 0, Z(30.5), DT.east + 1, 14, Z(DT.north)); col.add(DT.west, 0, Z(DT.north), DT.east, 14, Z(DT.north + 1));
  const wallM = city.carMat('dtWall', () => new THREE.MeshStandardMaterial({ map: TX.paintedWallTexture('#d8d2c4', 88), roughness: 0.9 }));
  box(0.4, 3, DT.north - 30.5, wallM, DT.west - 0.5, 1.5, Z((30.5 + DT.north) / 2)); box(0.4, 3, DT.north - 30.5, wallM, DT.east + 0.5, 1.5, Z((30.5 + DT.north) / 2));
  city.spots.downtown = new THREE.Vector3(-200 + DT.dx, 0, cs);
}

// Torre: volumen con fachada de ventanas (encendidas de noche), azotea con equipos, planta baja comercial.
function tower(city, L) {
  const g = city.group, col = city.col, env = city.game.env, H = 4.8 + (L.floors - 1) * 3.4, s = L.style;
  const facMat = city.carMat('fac' + s.key + L.floors + Math.round(L.w), () => {
    const m = new THREE.MeshStandardMaterial({ map: facadeTex(s, false).clone(), emissive: 0xffffff, emissiveMap: facadeTex(s, true).clone(), emissiveIntensity: 0, roughness: s.key === 'vidrio' ? 0.25 : 0.6, metalness: s.key === 'vidrio' ? 0.35 : 0.05 });
    m.map.needsUpdate = true; m.emissiveMap.needsUpdate = true; m.map.repeat.set(Math.max(1, Math.round(L.w / 10)), (H - 4.8) / 13.6); m.emissiveMap.repeat.copy(m.map.repeat); m.map.offset.y = 0; env.register(m, 'emissiveIntensity', 0, 1.1); return m;
  });
  const capM = stdMat(s.frame, 0.8), darkM = stdMat('#2b2f34', 0.6, 0.3);
  const fz = L.z + L.facing * L.d / 2;
  if (!L.enter) {
    // planta baja: vitrinas de locales y columnas
    city.box(L.w, 4.8, L.d, stdMat('#3d444b', 0.35, 0.3), L.x, 2.4, L.z); col.addCentered(L.x, L.z, L.w, L.d, H);
    const shop = new THREE.Mesh(new THREE.PlaneGeometry(L.w - 1, 3.2), city.carMat('dtShopGlass', () => { const m = new THREE.MeshStandardMaterial({ map: TX.windowTexture(false), emissive: 0xffd8a0, emissiveMap: TX.windowTexture(true), emissiveIntensity: 0, roughness: 0.15, metalness: 0.4 }); env.register(m, 'emissiveIntensity', 0, 0.6); return m; }));
    shop.position.set(L.x, 1.8, fz + L.facing * 0.02); if (L.facing < 0) shop.rotation.y = Math.PI; g.add(shop);
    const A = TX.signAtlas('dt', ['BANCO CEIBA', 'FARMACIA SAN RAFAEL', 'ÓPTICA VISIÓN', 'CAFÉ LA ESQUINA', 'SUPER CENTRAL', 'TIENDA GOL TICO', 'LIBRERÍA EL ESTUDIANTE', 'ZAPATERÍA EL PASO'].map((t) => [t, '#1d3557', '#ffffff']), 'bold 54px Arial');
    const sign = new THREE.Mesh(A.geo(Math.abs(Math.round(L.x * 7 + L.z)) % 8, Math.min(12, L.w - 2), 0.9), A.mat);
    sign.position.set(L.x, 4.1, fz + L.facing * 0.05); if (L.facing < 0) sign.rotation.y = Math.PI; g.add(sign);
  }
  // cuerpo de la torre (pisos superiores)
  const by0 = L.enter ? 5.37 : 4.8, body = city.box(L.w, H - by0, L.d, facMat, L.x, by0 + (H - by0) / 2, L.z); body.castShadow = true;
  if (L.enter) col.add(L.x - L.w / 2, 4.6, L.z - L.d / 2, L.x + L.w / 2, H, L.z + L.d / 2, 'nostand');
  // cornisa, azotea, equipos y antena
  city.box(L.w + 0.6, 0.5, L.d + 0.6, capM, L.x, L.enter ? 5.12 : 4.8, L.z, { cast: false }); // en los recorribles, por encima del cielo raso
  city.box(L.w + 0.3, 1, L.d + 0.3, capM, L.x, H + 0.5, L.z);
  for (let k = 0; k < 3; k++) city.box(2 + k, 1.6, 1.8, darkM, L.x + (k - 1) * L.w * 0.25, H + 1.8, L.z + (k % 2 ? 2 : -2));
  if (L.floors >= 9) { city.box(0.2, 8, 0.2, stdMat('#c8c8c8', 0.4, 0.8), L.x + L.w * 0.3, H + 5, L.z); const bl = new THREE.Mesh(new THREE.SphereGeometry(0.25, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff2020 })); bl.position.set(L.x + L.w * 0.3, H + 9, L.z); g.add(bl); }
  if (L.enter) lobby(city, L, H);
}

// Planta baja recorrible (centro comercial, hotel o torre de oficinas): paredes huecas, puerta de vidrio, mobiliario y luz.
function lobby(city, L, H) {
  const g = city.group, col = city.col, env = city.game.env, f = L.facing, h = L.enter === 'mall' ? 4.8 : 4.6;
  const x0 = L.x - L.w / 2, x1 = L.x + L.w / 2, z0 = L.z - L.d / 2, z1 = L.z + L.d / 2, fz = f > 0 ? z1 : z0, bz = f > 0 ? z0 : z1;
  const wallM = stdMat('#e9e6df', 0.8), glass = city.carMat('dtGlass', () => new THREE.MeshStandardMaterial({ color: 0x9fc4d8, roughness: 0.05, metalness: 0.4, transparent: true, opacity: 0.32, envMapIntensity: 1.4 }));
  const floorM = new THREE.MeshStandardMaterial({ map: TX.tileTexture(L.enter === 'hotel' ? '#d9cfc0' : '#e4e1da', L.enter === 'hotel' ? '#c9bba5' : '#d2cec6', [L.w / 4, L.d / 4]), roughness: 0.25 });
  city.plane(L.w, L.d, floorM, L.x, 0.02, L.z);
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(L.w, L.d), new THREE.MeshStandardMaterial({ color: 0xf2f2f0, roughness: 0.9, emissive: 0xfff8ee, emissiveIntensity: 0.18, side: THREE.DoubleSide })); ceil.rotation.x = Math.PI / 2; ceil.position.set(L.x, h - 0.02, L.z); g.add(ceil);
  // paredes (atrás y lados macizos; frente de vidrio con la entrada al centro)
  const W = (w, d, x, z, m = wallM) => { city.box(w, h, d, m, x, h / 2, z, { cast: false }); col.addCentered(x, z, w, d, h + 0.3); };
  W(L.w, 0.3, L.x, bz); W(0.3, L.d, x0, L.z); W(0.3, L.d, x1, L.z);
  const door = 4;
  for (const [a, b] of [[x0, L.x - door / 2], [L.x + door / 2, x1]]) { const m = city.box(b - a, h, 0.08, glass, (a + b) / 2, h / 2, fz, { cast: false }); m.renderOrder = 3; col.add(a, 0, fz - 0.15, b, h + 0.3, fz + 0.15); for (let x = a; x <= b + 0.01; x += 3) city.box(0.12, h, 0.14, stdMat('#4a5056', 0.4, 0.7), x, h / 2, fz, { cast: false }); }
  city.box(door, h - 3, 0.3, wallM, L.x, 3 + (h - 3) / 2, fz, { cast: false });
  // marquesina y nombre sobre la entrada
  const names = { mall: ['CENTRO COMERCIAL PLAZA DEL ESTE', '#b5179e'], hotel: ['HOTEL GRAN SABANA', '#7a5a2a'], office: ['TORRE ASCENSO TOTAL', '#c8102e'] };
  const [nm, nc] = names[L.enter];
  city.box(Math.min(L.w - 2, 16), 0.3, 3, stdMat('#30363c', 0.4, 0.6), L.x, h + 0.1, fz + f * 1.5);
  const sg = new THREE.Mesh(new THREE.PlaneGeometry(Math.min(L.w - 2, 18), 1.4), new THREE.MeshStandardMaterial({ map: TX.signTexture(nm, nc, '#ffffff', 1024, 100, 'bold 54px Arial'), emissive: 0xffffff, emissiveIntensity: 0.15 }));
  sg.material.emissiveMap = sg.material.map; env.register(sg.material, 'emissiveIntensity', 0.15, 0.9); sg.position.set(L.x, h + 1.3, fz + f * 0.05); if (f < 0) sg.rotation.y = Math.PI; g.add(sg);
  // luces del techo (paneles) y dos luces reales (pasan al grupo de luces cercanas)
  const panel = city.carMat('dtPanel', () => new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff6e8, emissiveIntensity: 1.6 }));
  for (let x = x0 + 4; x < x1 - 2; x += 6) for (let z = z0 + 3; z < z1 - 2; z += 6) city.box(1.6, 0.06, 1.6, panel, x, h - 0.08, z, { cast: false });
  for (const dx of [-0.25, 0.25]) { const pl = new THREE.PointLight(0xfff1dc, 22, Math.max(L.w, L.d) * 0.7, 1.4); pl.position.set(L.x + dx * L.w, h - 0.4, L.z); g.add(pl); }
  const inner = (dz) => (f > 0 ? z0 : z1) - f * -dz; // profundidad desde la pared trasera
  const idle = (x, z, yaw, idle = 'loco', name) => city.idleSpots.push({ pos: new THREE.Vector3(x, 0, z), yaw, idle, name });
  const faceIn = f > 0 ? 0 : Math.PI; // mirando hacia la entrada
  if (L.enter === 'mall') {
    // locales a los lados y al fondo: vitrinas iluminadas con nombre
    const shops = [['ZAPATERÍA EL PASO', '#e63946'], ['TIENDA GOL TICO', '#d00000'], ['FOTO CLICK', '#1d3557'], ['HELADOS POPS', '#ff8fab'], ['ÓPTICA VISIÓN', '#2a9d8f'], ['MODA TICA', '#6d597a'], ['ELECTRÓNICA DEL ESTE', '#023047'], ['LIBRERÍA LEHMANN', '#bc6c25']];
    const fronts = Math.floor((L.w - 6) / 8);
    for (let i = 0; i < fronts; i++) {
      const x = x0 + 4 + i * 8 + 3.5, z = (f > 0 ? z0 : z1) + f * 0.3, [sn, scol] = shops[i % shops.length];
      const vit = new THREE.Mesh(new THREE.PlaneGeometry(7, 3), city.carMat('vit', () => new THREE.MeshStandardMaterial({ map: TX.windowTexture(true), emissive: 0xffe2b8, emissiveMap: TX.windowTexture(true), emissiveIntensity: 0.5, roughness: 0.2 })));
      vit.position.set(x, 1.6, z + f * 0.01); if (f < 0) vit.rotation.y = Math.PI; g.add(vit);
      const s = new THREE.Mesh(new THREE.PlaneGeometry(6, 0.6), new THREE.MeshBasicMaterial({ map: TX.signTexture(sn, scol, '#ffffff', 512, 70, 'bold 40px Arial') })); s.position.set(x, 3.5, z + f * 0.02); if (f < 0) s.rotation.y = Math.PI; g.add(s);
    }
    // kiosko central, bancas con jardineras y escaleras eléctricas (decorativas)
    const kx = L.x, kz = L.z;
    city.box(3, 1.1, 3, stdMat('#f4f4f4', 0.5), kx, 0.55, kz); col.addCentered(kx, kz, 3.1, 3.1, 1.1, 0, 'nostand');
    const ks = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 0.5), new THREE.MeshBasicMaterial({ map: TX.signTexture('CAFÉ · GRANIZADOS', '#2b9348', '#fff', 512, 80, 'bold 44px Arial') })); ks.position.set(kx, 1.4, kz + 1.52); g.add(ks);
    for (const dx of [-12, 12]) { city.box(4, 0.5, 1.2, stdMat('#8a5a34', 0.7), L.x + dx, 0.25, L.z); col.addCentered(L.x + dx, L.z, 4, 1.2, 0.5, 0, 'nostand'); const pl = new THREE.Mesh(new THREE.IcosahedronGeometry(0.9, 1), stdMat('#2f6b2a', 0.85)); pl.position.set(L.x + dx, 1.2, L.z); g.add(pl); idle(L.x + dx + 1.2, L.z + 0.9, faceIn, 'sit', 'Cliente'); }
    // Escaleras eléctricas hacia el segundo piso (decorativas): rampa de escalones, barandas de vidrio y pasamanos negro
    for (const sx of [-1, 1]) {
      const ex = L.x + sx * 6, ez = (f > 0 ? z0 : z1) + f * 6.5, grp = new THREE.Group(); grp.position.set(ex, 2.2, ez); grp.rotation.x = -f * 0.52; g.add(grp);
      const step = stdMat('#8e959c', 0.35, 0.8), rail = stdMat('#111', 0.4, 0.3);
      for (let k = 0; k < 16; k++) { const st = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.08, 0.5), step); st.position.set(0, (k % 2) * 0.04, -4 + k * 0.5); grp.add(st); }
      for (const e of [-0.68, 0.68]) { const gl = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.9, 8.4), glass); gl.position.set(e, 0.5, 0); grp.add(gl); const hr = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 8.6), rail); hr.position.set(e, 0.98, 0); grp.add(hr); }
      const side = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.5, 8.6), stdMat('#c9ced3', 0.4, 0.6)); side.position.set(0, -0.3, 0); grp.add(side);
      col.addCentered(ex, ez, 1.6, 8, 4.4);
    }
    // Balcón del segundo piso a lo largo del fondo
    city.box(L.w - 1, 0.25, 4, stdMat('#e9e6df', 0.6), L.x, 4.4, (f > 0 ? z0 : z1) + f * 2.2, { cast: false });
    idle(L.x - 3, L.z + f * 3, faceIn + 0.5, 'talk', 'Cliente'); idle(L.x + 4, L.z - f * 2, faceIn - 2, 'loco', 'Cliente'); idle(x1 - 6, (f > 0 ? z0 : z1) + f * 2.5, faceIn + Math.PI, 'loco', 'Cliente');
  } else if (L.enter === 'hotel') {
    const dz = (f > 0 ? z0 : z1) + f * 3;
    city.box(7, 1.1, 1, stdMat('#5a3a22', 0.5), L.x, 0.55, dz); city.box(7.2, 0.06, 1.2, stdMat('#e8e1d4', 0.3), L.x, 1.13, dz); col.addCentered(L.x, dz, 7, 1, 1.1, 0, 'nostand');
    const bs = new THREE.Mesh(new THREE.PlaneGeometry(5, 0.8), new THREE.MeshBasicMaterial({ map: TX.signTexture('RECEPCIÓN', '#7a5a2a', '#f6e7c8', 512, 80, 'bold 44px Georgia') })); bs.position.set(L.x, 3, (f > 0 ? z0 : z1) + f * 0.2); if (f < 0) bs.rotation.y = Math.PI; g.add(bs);
    idle(L.x, dz - f * 1, faceIn, 'loco', 'Recepcionista');
    const rug = new THREE.Mesh(new THREE.PlaneGeometry(10, 7), stdMat('#7a1f2b', 0.95)); rug.rotation.x = -Math.PI / 2; rug.position.set(L.x, 0.03, L.z + f * 2); g.add(rug);
    for (const sx of [-1, 1]) { city.box(3, 0.45, 1, stdMat('#3d2b1f', 0.8), L.x + sx * 3.5, 0.32, L.z + f * 4); col.addCentered(L.x + sx * 3.5, L.z + f * 4, 3, 1, 0.5, 0, 'nostand'); idle(L.x + sx * 3.5, L.z + f * 4.2, faceIn + Math.PI, 'sit', 'Huésped'); }
    for (const sx of [-1, 1]) { const el = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 2.4), stdMat('#b8bec4', 0.25, 0.9)); el.position.set(x0 + 0.17 + (sx > 0 ? L.w - 0.34 : 0), 1.2, L.z); el.rotation.y = sx > 0 ? -Math.PI / 2 : Math.PI / 2; g.add(el); }
  } else {
    const dz = (f > 0 ? z0 : z1) + f * 3.2;
    const logo = new THREE.Mesh(new THREE.PlaneGeometry(10, 2.4), new THREE.MeshStandardMaterial({ map: TX.signTexture('ASCENSO TOTAL', '#c8102e', '#ffffff', 1024, 240, '900 120px Arial Black, Arial'), emissive: 0xffffff, emissiveIntensity: 0.4 }));
    logo.material.emissiveMap = logo.material.map; logo.position.set(L.x, 2.8, (f > 0 ? z0 : z1) + f * 0.2); if (f < 0) logo.rotation.y = Math.PI; g.add(logo);
    city.box(6, 1.1, 1.1, stdMat('#f4f4f4', 0.4), L.x, 0.55, dz); col.addCentered(L.x, dz, 6, 1.1, 1.1, 0, 'nostand');
    idle(L.x + 1, dz - f * 1, faceIn, 'loco', 'Recepcionista');
    for (let i = 0; i < 4; i++) { const sx = L.x - 6 + i * 4; city.box(1.2, 0.45, 1.2, stdMat('#222', 0.6), sx, 0.25, L.z + f * 5); if (i % 2) idle(sx, L.z + f * 5, faceIn + Math.PI, 'sit', 'Visitante'); }
    for (const sx of [-1, 1]) { const tv = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 1.8), new THREE.MeshStandardMaterial({ map: TX.signTexture(sx < 0 ? 'EN VIVO\nPRIMERA DIVISIÓN' : 'LA FOTO\nDE LA JORNADA', '#0b3d91', '#ffffff', 512, 288, 'bold 40px Arial'), emissive: 0xffffff, emissiveIntensity: 0.5 })); tv.material.emissiveMap = tv.material.map; tv.position.set(sx < 0 ? x0 + 0.17 : x1 - 0.17, 2.2, L.z); tv.rotation.y = sx < 0 ? Math.PI / 2 : -Math.PI / 2; g.add(tv); }
  }
  void inner;
}

// Parque Central: zacate, caminos en cruz, fuente, kiosko y bancas.
function buildPark(city, a, b, z0, z1) {
  const g = city.group, col = city.col, cx = (a + b) / 2, cz = (z0 + z1) / 2, w = b - a, d = z1 - z0;
  const grass = new THREE.MeshStandardMaterial({ color: 0x4f7a35, roughness: 1 }); city.plane(w, d, grass, cx, 0.01, cz);
  const path = city.carMat('dtPath', () => new THREE.MeshStandardMaterial({ map: TX.tileTexture('#c9b79a', '#bba98b', [10, 2]), roughness: 0.8 }));
  city.plane(w, 4, path, cx, 0.02, cz); city.plane(4, d, path, cx, 0.021, cz);
  // fuente
  const stone = stdMat('#b8b2a6', 0.8);
  const ring = new THREE.Mesh(new THREE.CylinderGeometry(4, 4.2, 0.7, 28, 1, true), stone); ring.position.set(cx, 0.35, cz); g.add(ring);
  const water = new THREE.Mesh(new THREE.CircleGeometry(3.9, 28), new THREE.MeshStandardMaterial({ color: 0x3f6f8a, roughness: 0.05, metalness: 0.2 })); water.rotation.x = -Math.PI / 2; water.position.set(cx, 0.55, cz); g.add(water);
  const col2 = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.5, 2.2, 12), stone); col2.position.set(cx, 1.1, cz); g.add(col2);
  col.addCentered(cx, cz, 8.4, 8.4, 0.7, 0, 'nostand');
  // kiosko (glorieta) de un lado
  const kx = cx + w * 0.3, kz = cz - d * 0.22;
  const roof = new THREE.Mesh(new THREE.ConeGeometry(5, 2.2, 8), stdMat('#9a3412', 0.6)); roof.position.set(kx, 4.6, kz); g.add(roof);
  for (let i = 0; i < 8; i++) { const a2 = i / 8 * Math.PI * 2; const p = city.box(0.25, 3.5, 0.25, stdMat('#f4f4f4', 0.5), kx + Math.cos(a2) * 4, 1.75 + 0.3, kz + Math.sin(a2) * 4); col.addCentered(kx + Math.cos(a2) * 4, kz + Math.sin(a2) * 4, 0.3, 0.3, 3.5); }
  const base = new THREE.Mesh(new THREE.CylinderGeometry(4.6, 4.6, 0.3, 8), stdMat('#d6cfc2', 0.8)); base.position.set(kx, 0.15, kz); g.add(base);
  // árboles y bancas
  for (const [dx, dz] of [[-0.35, -0.3], [-0.35, 0.3], [0.35, 0.3], [-0.2, -0.38], [0.15, 0.38], [-0.42, 0], [0.42, 0.1]]) city.tree(cx + dx * w, cz + dz * d, 1.2);
  const bench = city.carMat('dtBench', () => new THREE.MeshStandardMaterial({ map: TX.woodTexture(), roughness: 0.7 }));
  for (const [x, z, yaw] of [[cx - 8, cz - 3.2, 0], [cx + 8, cz - 3.2, 0], [cx - 8, cz + 3.2, Math.PI], [cx + 8, cz + 3.2, Math.PI], [cx - 3.2, cz - 12, Math.PI / 2], [cx + 3.2, cz + 12, -Math.PI / 2]]) {
    const bb = city.box(2, 0.08, 0.5, bench, x, 0.45, z); bb.rotation.y = yaw; col.addCentered(x, z, yaw % Math.PI ? 0.5 : 2, yaw % Math.PI ? 2 : 0.5, 0.5, 0, 'nostand');
    if (Math.random() < 0.55) city.idleSpots.push({ pos: new THREE.Vector3(x, 0, z), yaw: yaw + Math.PI, idle: 'sit', name: 'Vecino' });
  }
  for (const [dx, dz] of [[6, 0], [-6, 1], [0, 7]]) city.idleSpots.push({ pos: new THREE.Vector3(cx + dx, 0, cz + dz), yaw: Math.random() * 6, idle: 'talk', name: 'Vecino' });
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(5, 0.8), new THREE.MeshBasicMaterial({ map: TX.signTexture('PARQUE CENTRAL', '#2f6b2a', '#ffffff', 512, 80, 'bold 46px Georgia') })); sign.position.set(cx, 1.4, z0 + 0.3); g.add(sign);
}
