import * as THREE from 'three';
import * as TX from '../gfx/Textures.js';
import { stdMat } from '../characters/Humanoid.js';

/*
 * Los demás estadios de la ciudad (los que no tienen partido hoy), vistos desde la avenida:
 * fachada con el nombre, graderías y techos que se asoman, torres o anillo de luces que se encienden de noche,
 * y una plaza de entrada. Geometría simple y compartida: se ven a lo lejos sin costar mucho.
 */
const M = {};
const mat = (k, f) => (M[k] ||= f());
export function clearShellCache() { for (const k in M) delete M[k]; }

export function buildVenueShell(city, cfg, x) {
  const g = city.group, col = city.col, P = city.P, env = city.game.env;
  if (cfg.pitch) return miniShell(city, cfg, x);
  const big = cfg.capacity > 15000, H = Math.min(26, cfg.facadeH || (big ? 18 : 13)), halfW = Math.min(150, 63.5 + Math.max(cfg.endRows || 0, cfg.eastRows || 0) * (cfg.rowDepth || 0.8) + 8);
  const depth = 87 + ((cfg.nearRows || 0) + (cfg.farRows || 0)) * (cfg.rowDepth || 0.8) + 16, front = P - 30, back = front - depth, cz = (front + back) / 2;
  const facM = mat('fac' + cfg.facade + cfg.facadeBand, () => { const m = new THREE.MeshStandardMaterial({ map: TX.paintedWallTexture(cfg.facade || '#d9d2c3', 61, { band: cfg.facadeBand || '#c8102e' }), roughness: 0.85 }); m.map.repeat.set(8, 1); return m; });
  const conc = mat('conc', () => new THREE.MeshStandardMaterial({ map: TX.concreteTexture('#9a968c', 7, [10, 4]), roughness: 0.9 }));
  // Muros exteriores
  city.box(2 * halfW, H, 1, facM, x, H / 2, front); city.box(2 * halfW, H, 1, facM, x, H / 2, back);
  for (const s of [-1, 1]) city.box(1, H, depth, facM, x + s * halfW, H / 2, cz);
  col.add(x - halfW, 0, back, x + halfW, H, front + 0.5);
  // Graderías que se asoman por encima del muro (planos inclinados) y techos
  const seatC = cfg.seatColors?.[0] || '#c8102e';
  const standM = mat('stand' + seatC, () => new THREE.MeshStandardMaterial({ color: seatC, roughness: 0.7 }));
  for (const [len, dep, ox, oz, ry] of [[2 * halfW - 6, depth * 0.22, 0, front - depth * 0.11 - 1, 0], [2 * halfW - 6, depth * 0.22, 0, back + depth * 0.11 + 1, Math.PI], [depth - 6, halfW * 0.3, halfW - halfW * 0.15 - 1, cz, Math.PI / 2], [depth - 6, halfW * 0.3, -halfW + halfW * 0.15 + 1, cz, -Math.PI / 2]]) {
    const st = new THREE.Mesh(new THREE.PlaneGeometry(len, dep * 1.25), standM); st.position.set(x + ox, H * 0.62, oz); st.rotation.order = 'YXZ'; st.rotation.y = ry + Math.PI; st.rotation.x = -0.62; g.add(st);
  }
  const pitch = new THREE.Mesh(new THREE.PlaneGeometry(105, 68), mat('pitch', () => new THREE.MeshStandardMaterial({ color: 0x3f7a30, roughness: 0.95 }))); pitch.rotation.x = -Math.PI / 2; pitch.position.set(x, 0.05, cz); g.add(pitch);
  if (cfg.roof && cfg.roof !== 'none') {
    const roofM = mat('roof', () => new THREE.MeshStandardMaterial({ color: 0xd8dde2, roughness: 0.55, metalness: 0.4, side: THREE.DoubleSide }));
    if (cfg.roof === 'arcs') { for (const s of [-1, 1]) { const r = new THREE.Mesh(new THREE.CylinderGeometry(depth * 0.32, depth * 0.32, 2 * halfW - 10, 24, 1, true, 0, Math.PI * 0.55), roofM); r.rotation.z = Math.PI / 2; r.position.set(x, H * 0.55, s > 0 ? front - depth * 0.18 : back + depth * 0.18); r.rotation.x = s > 0 ? 0.2 : Math.PI - 0.2; g.add(r); } }
    else { for (const zz of cfg.roof === 'full' ? [front - 10, back + 10] : [front - 10]) city.box(2 * halfW - 10, 0.4, 20, roofM, x, H + 3, zz); }
  }
  // Luces: torres en las esquinas o anillo bajo el techo (se encienden de noche)
  const lampM = mat('lamp', () => { const m = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff4e0, emissiveIntensity: 0 }); env.register(m, 'emissiveIntensity', 0, 2.6); return m; });
  if (cfg.lights === 'towers' || cfg.lights === 'poles') {
    const TH = H + 22;
    for (const sx of [-1, 1]) for (const sz of [front - 6, back + 6]) {
      city.box(1.2, TH, 1.2, stdMat('#9aa1a8', 0.5, 0.7), x + sx * (halfW - 6), TH / 2, sz);
      const head = city.box(7, 4, 0.6, lampM, x + sx * (halfW - 6), TH + 2, sz); head.lookAt(x, 0, cz);
      city.lampHeadsFar.push(new THREE.Vector3(x + sx * (halfW - 6), TH + 2, sz));
    }
  } else { for (const zz of [front - 4, back + 4]) city.box(2 * halfW - 20, 0.5, 1, lampM, x, H + 2.4, zz, { cast: false }); }
  // Nombre en la fachada y plaza de entrada
  const sg = new THREE.Mesh(new THREE.PlaneGeometry(Math.min(70, 2 * halfW - 20), 3.4), new THREE.MeshStandardMaterial({ map: TX.signTexture(cfg.name.toUpperCase(), cfg.facadeBand || '#1d3557', '#ffffff', 2048, 100, '900 66px Arial Black, Arial'), emissive: 0xffffff, emissiveIntensity: 0.1 }));
  sg.material.emissiveMap = sg.material.map; env.register(sg.material, 'emissiveIntensity', 0.1, 0.8); sg.position.set(x, H - 3, front + 0.55); g.add(sg);
  const plaza = mat('plaza', () => new THREE.MeshStandardMaterial({ map: TX.brickTexture([20, 3]), roughness: 0.85, color: 0xd8d0c8 }));
  city.plane(2 * halfW, 29, plaza, x, 0.005, P - 15);
  for (const s of [-1, 1]) { city.box(6, 3, 3, mat('bolet', () => new THREE.MeshStandardMaterial({ map: TX.paintedWallTexture('#c8102e', 5), roughness: 0.8 })), x + s * 26, 1.5, front + 5); col.addCentered(x + s * 26, front + 5, 6, 3, 3); }
  for (const s of [-1, 1]) { city.box(0.4, 2.4, 30, facM, x + s * halfW, 1.2, P - 15); col.addCentered(x + s * halfW, P - 15, 0.4, 30, 2.4); }
  return { x, halfW, front, back };
}

// Complejo de fut 5 / fut 7 lejano: tapia con portón, canchas sintéticas, malla y postes de luz.
function miniShell(city, cfg, x) {
  const g = city.group, col = city.col, P = city.P, env = city.game.env;
  const zf = P - 0.6, back = zf - 95;
  const wallM = mat('tapia' + cfg.facadeBand, () => { const m = new THREE.MeshStandardMaterial({ map: TX.paintedWallTexture(cfg.facade || '#eef0ea', 63, { band: cfg.facadeBand || '#0f5132' }), roughness: 0.9 }); m.map.repeat.set(6, 1); return m; });
  for (const [a, b] of [[x - 70, x - 4.2], [x + 4.2, x + 70]]) { city.box(b - a, 2.2, 0.25, wallM, (a + b) / 2, 1.1, zf); col.add(a, 0, zf - 0.15, b, 3, zf + 0.15); }
  for (const s of [-1, 1]) { city.box(0.25, 2.2, zf - back, wallM, x + s * 70, 1.1, (zf + back) / 2); col.addCentered(x + s * 70, (zf + back) / 2, 0.3, zf - back, 3); }
  city.box(140, 2.2, 0.25, wallM, x, 1.1, back); col.add(x - 70, 0, back - 0.15, x + 70, 3, back + 0.15);
  const gravel = mat('gravel', () => new THREE.MeshStandardMaterial({ map: TX.gravelTexture([12, 8]), roughness: 0.95 })); city.plane(140, zf - back, gravel, x, 0.004, (zf + back) / 2);
  const turf = mat('turf', () => new THREE.MeshStandardMaterial({ color: 0x3c8636, roughness: 0.9 }));
  for (const [px, L, W] of [[x - 22, 60, 38], [x + 40, 40, 22]]) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(L, W), turf); p.rotation.x = -Math.PI / 2; p.position.set(px, 0.03, back + 30); g.add(p);
    const fenceM = mat('fence', () => new THREE.MeshStandardMaterial({ color: 0x9aa1a8, transparent: true, opacity: 0.35, side: THREE.DoubleSide, metalness: 0.6 }));
    for (const [w, d, ox, oz] of [[L + 6, 0.05, 0, W / 2 + 3], [L + 6, 0.05, 0, -W / 2 - 3], [0.05, W + 6, L / 2 + 3, 0], [0.05, W + 6, -L / 2 - 3, 0]]) { const f = city.box(w, 4, d, fenceM, px + ox, 2, back + 30 + oz, { cast: false }); f.renderOrder = 2; }
    col.addCentered(px, back + 30, L + 6, W + 6, 4);
  }
  const lampM = mat('lamp', () => { const m = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff4e0, emissiveIntensity: 0 }); env.register(m, 'emissiveIntensity', 0, 2.6); return m; });
  for (const [px, pz] of [[x - 55, back + 8], [x + 10, back + 8], [x - 55, back + 52], [x + 10, back + 52], [x + 62, back + 8], [x + 62, back + 52]]) { city.box(0.5, 13, 0.5, stdMat('#c9c6bd', 0.85), px, 6.5, pz); city.box(3, 1.4, 0.4, lampM, px, 13.5, pz); city.lampHeadsFar.push(new THREE.Vector3(px, 13.5, pz)); }
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(9, 1.5), new THREE.MeshStandardMaterial({ map: TX.signTexture(cfg.name.toUpperCase(), cfg.facadeBand || '#0f5132', '#ffffff', 1024, 120, 'bold 56px Arial'), side: THREE.DoubleSide })); sign.position.set(x, 4.3, zf + 0.05); g.add(sign);
  for (const s of [-1, 1]) city.box(0.12, 5.1, 0.12, stdMat('#2b3036', 0.5, 0.75), x + s * 4.4, 2.55, zf + 0.1, { cast: false });
  return { x, halfW: 70, front: zf, back };
}
