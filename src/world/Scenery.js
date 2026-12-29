import * as THREE from 'three';
import { seededRandom } from '../core/MathUtil.js';
import { AVE_X1, AVE_XE, AVE_Z, CONN_X } from './Avenue.js';
import { DT } from './Downtown.js';

/*
 * Paisaje lejano del Valle Central: cordillera brumosa (la niebla le da perspectiva aérea)
 * y un valle urbano de casas con techos de zinc y teja, árboles y torres, todo instanciado.
 */
export class Scenery {
  constructor(game, center = new THREE.Vector3(), keepOut = 180) {
    this.group = new THREE.Group(); game.scene.add(this.group);
    const rnd = seededRandom(1234);
    this.game = game;
    this.mountains(rnd);
    this.valley(rnd, center, keepOut, false);
  }
  // Cordillera en dos capas (cerros verdes cercanos y montañas azuladas lejanas) con relieve real:
  // malla con varias filas, crestas y quebradas por ruido, bosque abajo y roca/pasto arriba.
  mountains(rnd) {
    const noise = (x, y) => { let v = 0, f = 1, a = 1; for (let k = 0; k < 4; k++) { v += a * Math.sin(x * f + Math.sin(y * f * 1.7 + k) * 1.3 + k * 2.1) * Math.cos(y * f * 0.8 + k); f *= 2.03; a *= 0.5; } return v; };
    // La ciudad es larga (más de 5 km a lo largo de la avenida): la cordillera la rodea en elipse, centrada en la ciudad
    const azs = Object.values(AVE_Z).length ? Object.values(AVE_Z) : [80], ecx = (AVE_X1 + AVE_XE) / 2, halfLen = (AVE_XE - AVE_X1) / 2, ecz = (Math.min(...azs) + Math.max(...azs)) / 2, zSpan = Math.max(...azs) - Math.min(...azs);
    const haze = new THREE.Color(0xa9b8c6);
    const layer = (R, depth, hBase, hAmp, volcano, cLow, cMid, cTop, seed) => {
      const ekx = Math.max(1, (halfLen + (R > 1500 ? 1100 : 600)) / (R - depth)); // el borde interior queda fuera de la ciudad
      const seg = 360, rows = 9, pos = [], col = [], idx = [], c = new THREE.Color();
      const C0 = new THREE.Color(cLow), C1 = new THREE.Color(cMid), C2 = new THREE.Color(cTop);
      for (let i = 0; i <= seg; i++) {
        const a = (i / seg) * Math.PI * 2;
        let h = 0; for (let k = 1; k <= 6; k++) h += Math.sin(a * k * 1.7 + k * 1.3 + seed + Math.sin(a * k * 0.9) * 0.8) / k;
        const peak = Math.max(25, hBase + h * hAmp + Math.max(0, Math.sin(a - 0.6)) * volcano + (rnd() - 0.5) * 10);
        for (let j = 0; j <= rows; j++) {
          const t = j / rows, r = R - depth * (1 - t) + Math.sin(a * 3.1 + seed) * 120;
          const ridge = noise(a * 11 + seed, t * 2.2) * (0.4 + t * 0.4);
          const y = -20 + (peak + 20) * Math.pow(t * (2 - t), 1.6) * (1 + ridge * 0.08) + (t > 0 && t < 1 ? ridge * 10 : 0); // cimas redondeadas, laderas con quebradas
          pos.push(ecx + Math.cos(a) * r * ekx, y * (0.85 + ekx * 0.25), ecz + Math.sin(a) * (r + zSpan * 0.6));
          const hy = Math.max(0, y) / Math.max(60, peak);
          c.copy(C0).lerp(C1, Math.min(1, hy * 1.6)); if (hy > 0.62) c.lerp(C2, Math.min(1, (hy - 0.62) * 2.4));
          c.multiplyScalar(0.88 + (noise(a * 60 + 3, t * 8) * 0.5 + 0.5) * 0.22); c.lerp(haze, R > 1500 ? 0.45 : 0.28); // perspectiva aérea (sin niebla: están más allá de su alcance)
          col.push(c.r, c.g, c.b);
          if (i < seg && j < rows) { const b0 = i * (rows + 1) + j, b1 = b0 + rows + 1; idx.push(b0, b1, b0 + 1, b1, b1 + 1, b0 + 1); }
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
      const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: false }));
      m.frustumCulled = false; this.group.add(m);
      // De noche las montañas casi no se ven (solo la silueta contra el cielo)
      const mat = m.material, dim = { set v(x) { mat.color.setScalar(x); } };
      this.game?.env.register(dim, 'v', 1, 0.12);
    };
    layer(1750, 380, 170, 85, 300, 0x3a5a44, 0x55705d, 0x8295a0, 0);      // cordillera lejana
    layer(1080, 220, 55, 40, 40, 0x2c4a2a, 0x3f6236, 0x6b7c4a, 2.7);      // cerros cercanos (cafetales y potreros)
  }
  valley(rnd, center, keepOut, night) {
    const N = 3400, houses = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), new THREE.MeshStandardMaterial({ roughness: 0.85 }), N);
    const roofs = new THREE.InstancedMesh(new THREE.ConeGeometry(0.75, 0.45, 4).rotateY(Math.PI / 4).translate(0, 0.22, 0), new THREE.MeshStandardMaterial({ roughness: 0.55, metalness: 0.3 }), N);
    const trees = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshLambertMaterial({ color: 0x3f6b33 }), 1800);
    const d = new THREE.Object3D(), c = new THREE.Color();
    const walls = ['#e9d8a6', '#f4a261', '#a8dadc', '#ffffff', '#d8f3dc', '#ffd6a5', '#cdb4db', '#e0e0e0', '#b5e48c'];
    const roofC = ['#9a3412', '#b45309', '#8d99ae', '#9aa1a8', '#7f1d1d', '#a8adb3'];
    let n = 0, t = 0;
    // Zonas ocupadas por la ciudad: calle y plaza del estadio + la avenida hasta el barrio (con margen)
    const P = this.game.city?.P ?? 97, gz = this.game.city?.gz ?? 63;
    const shells = this.game.city?.venueShells || [];
    const aves = Object.values(AVE_Z), Pc = (AVE_Z.central ?? P + 10) - 10, inX = (x, m) => x > AVE_X1 - 60 - m && x < AVE_XE + 60 + m;
    const busy = (x, z, m = 0) => (inX(x, m) && aves.some((az) => Math.abs(z - az) < 40 + m)) // las avenidas con sus filas de locales
      || (x > DT.west - 10 - m && x < DT.east + 10 + m && z > Pc + 20 - m && z < Pc + DT.north + 10 + m) // El Centro
      || (CONN_X.some((c) => Math.abs(x - c) < 14 + m) && z > Math.min(...aves) - 10 && z < Math.max(...aves) + 10) // calles que unen las avenidas
      || (Math.abs(x) < 190 + m && z > gz - 200 && z < P + 40) // la calle y el estadio del evento
      || shells.some((v) => Math.abs(x - v.x) < v.halfW + 20 + m && z > v.back - 20 - m && z < P) // los demás estadios
      || (Math.abs(x - center.x) < keepOut + 20 && Math.abs(z - center.z) < keepOut); // el estadio del evento
    // Barrios alrededor de toda la ciudad (a lo largo de la avenida, a ambos lados)
    const zLo = Math.min(...aves), zHi = Math.max(...aves);
    const spot = (spread) => { const x = AVE_X1 - 350 + rnd() * (AVE_XE - AVE_X1 + 700), r = rnd(); const z = r < 0.4 ? zLo + rnd() * (zHi - zLo) : r < 0.7 ? zLo - 50 - Math.pow(rnd(), 0.7) * spread : zHi + 50 + Math.pow(rnd(), 0.7) * spread; return [x, z]; }; // también entre las dos avenidas
    let guard = 0;
    while (n < N && guard++ < N * 20) {
      const [x, z] = spot(1000);
      if (busy(x, z, 12)) continue; // la calle, la plaza y la avenida ya existen
      const w = 7 + rnd() * 9, dd = 7 + rnd() * 10, hgt = rnd() < 0.85 ? 3.5 + rnd() * 3 : 9 + rnd() * 22;
      d.position.set(x, 0, z); d.rotation.set(0, Math.round(rnd() * 4) * Math.PI / 2 + (rnd() - 0.5) * 0.2, 0); d.scale.set(w, hgt, dd); d.updateMatrix();
      houses.setMatrixAt(n, d.matrix); c.set(walls[Math.floor(rnd() * walls.length)]); if (night) c.multiplyScalar(0.5); houses.setColorAt(n, c);
      d.position.y = hgt; d.scale.set(w * 1.15, 2 + rnd() * 2, dd * 1.15); d.updateMatrix(); roofs.setMatrixAt(n, d.matrix); c.set(roofC[Math.floor(rnd() * roofC.length)]); roofs.setColorAt(n, c);
      n++;
      const tx = x + (rnd() - 0.5) * 20, tz = z + (rnd() - 0.5) * 20;
      if (t < 1800 && rnd() < 0.7 && !busy(tx, tz, 8)) { const s = 3 + rnd() * 5; d.position.set(tx, s * 0.9, tz); d.rotation.set(0, rnd() * 6, 0); d.scale.set(s, s * 0.8, s); d.updateMatrix(); trees.setMatrixAt(t++, d.matrix); }
    }
    trees.count = t; houses.count = n; roofs.count = n;
    for (const m of [houses, roofs]) { const mat = m.material; this.game.env.register({ set v(x) { mat.color.setScalar(x); } }, 'v', 1, 0.18); }
    { const mat = trees.material, base = mat.color.clone(); this.game.env.register({ set v(x) { mat.color.copy(base).multiplyScalar(x); } }, 'v', 1, 0.15); }
    for (const m of [houses, roofs, trees]) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; m.receiveShadow = false; m.castShadow = false; m.frustumCulled = false; this.group.add(m); }
    // Luces de la ciudad de noche
    {
      const NP = 2400, pos = new Float32Array(NP * 3);
      for (let i = 0; i < NP; i++) { let x, z, k = 0; do { [x, z] = spot(1100); } while (busy(x, z, 10) && k++ < 30); pos.set([x, 2 + rnd() * 8, z], i * 3); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const pts = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffd08a, size: 2.2, sizeAttenuation: false, fog: false }));
      this.group.add(pts); this.game.env.register(pts, 'visible', 0, 1);
    }
  }
  dispose() { this.group.parent?.remove(this.group); }
}
