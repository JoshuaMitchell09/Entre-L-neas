import * as THREE from 'three';
import { NPC, randomFan } from '../npc/NPC.js';
import { TEAMS } from '../football/Teams.js';
import { AVE_X1, AVE_XE, CONN_X, nearestAve } from './Avenue.js';

/*
 * Ciudad viva y fluida:
 *  - Peatones que caminan por las aceras de la avenida cerca del jugador; cuando quedan lejos reaparecen más adelante
 *    (así se ve gente en toda la ciudad sin tener cientos de personajes a la vez).
 *  - Recorte por distancia de los bloques fusionados de la ciudad: lo que está a más de ~1,1 km no se dibuja
 *    (la niebla ya lo esconde) y así el mapa grande corre fluido.
 */
const N_WALKERS = 22;
export class WorldLife {
  constructor(game) { this.game = game; this.walkers = []; this.cullT = 0; this.chunks = []; }
  build() {
    this.clear();
    const g = this.game, city = g.city; if (!city) return;
    const teams = Object.values(TEAMS).filter((t) => !t.youth);
    const P = city.P, n = Math.round(N_WALKERS * Math.max(0.5, g.settings.q.crowd));
    for (let i = 0; i < n; i++) {
      const side = i % 2 ? P + 2.2 : P + 17.8, x = (Math.random() - 0.5) * 300;
      const w = new NPC(g, city.group, { name: 'Peatón', look: randomFan(teams[i % teams.length]), pos: new THREE.Vector3(x, 0, side), speed: 1.1 + Math.random() * 0.6, chatty: 0.15, idle: Math.random() < 0.2 ? 'talk' : 'loco' });
      w.dir = Math.random() < 0.5 ? -1 : 1; w.lane = side + (Math.random() - 0.5) * 1.6; w.route = [new THREE.Vector3(x + w.dir * 400, 0, w.lane)]; w.loop = false;
      this.walkers.push(w);
    }
    // Bloques fusionados de la ciudad, con su centro (para el recorte por distancia)
    this.chunks = [];
    // (además de los bloques fusionados, las piezas sueltas estáticas: torres, letreros, paradas, estadios lejanos…)
    for (const o of city.group.children) {
      if (!(o.isMesh || o.isLine) || o.isSkinnedMesh || o.isInstancedMesh || o.userData.noMerge || !o.geometry) continue;
      o.geometry.computeBoundingSphere(); o.updateMatrixWorld(); const bs = o.geometry.boundingSphere;
      const sc = Math.max(o.scale.x, o.scale.y, o.scale.z);
      this.chunks.push({ o, c: bs.center.clone().applyMatrix4(o.matrixWorld), r: bs.radius * sc });
    }
    for (const v of city.venueShells || []) v.groupCenter = new THREE.Vector3(v.x, 0, (v.front + v.back) / 2);
  }
  clear() { for (const w of this.walkers) w.root.parent?.remove(w.root); this.walkers = []; this.chunks = []; }
  update(dt) {
    const g = this.game, city = g.city; if (!city || !this.walkers.length) return;
    const ref = g.travel?.vehicle?.pos || g.player.pos, P = city.P;
    for (const w of this.walkers) {
      const d = w.pos.x - ref.x;
      // Reaparecer delante cuando quedan lejos (o al final de su caminata)
      if (Math.abs(d) > 170 || Math.abs(w.pos.z - ref.z) > 170 || !w.route) {
        // Reaparece en la acera de la avenida más cercana (o de la calle transversal si vas por una)
        const na = nearestAve(ref.z), cx = CONN_X.reduce((a, c) => (Math.abs(c - ref.x) < Math.abs(a - ref.x) ? c : a), CONN_X[0]);
        const v = g.travel?.vehicle, fx = v ? Math.cos(v.yaw) : 0, fz = v ? -Math.sin(v.yaw) : 0;
        if (na && na.d > 30 && Math.abs(cx - ref.x) < 40) {
          const nz = ref.z + (Math.sign(fz) || (Math.random() < 0.5 ? -1 : 1)) * (50 + Math.random() * 90), sx = cx + (Math.random() < 0.5 ? -5.8 : 5.8) + (Math.random() - 0.5);
          w.pos.set(sx, 0, nz); w.dir = Math.random() < 0.5 ? -1 : 1; w.route = [new THREE.Vector3(sx, 0, nz + w.dir * 300)];
        } else {
          const az = na ? na.z : P + 10, ahead = Math.sign(fx) || (Math.random() < 0.5 ? -1 : 1);
          const nx = Math.min(AVE_XE - 10, Math.max(AVE_X1 + 10, ref.x + ahead * (60 + Math.random() * 100)));
          w.pos.set(nx, 0, (Math.random() < 0.5 ? az - 7.8 : az + 7.8) + (Math.random() - 0.5) * 1.4);
          w.dir = Math.random() < 0.5 ? -1 : 1; w.route = [new THREE.Vector3(nx + w.dir * 400, 0, w.pos.z)];
        }
        w.ri = 0; w.wait = Math.random() < 0.15 ? 3 + Math.random() * 6 : 0;
      }
      const near = Math.abs(w.pos.x - ref.x) < 120 && Math.abs(w.pos.z - ref.z) < 90;
      w.root.visible = near;
      if (near) w.update(dt, g.player.pos);
    }
    // Recorte por distancia (cada medio segundo)
    this.cullT -= dt; if (this.cullT > 0) return; this.cullT = 0.5;
    const cam = g.camera.position, far = g.settings.data.quality === 'bajo' ? 650 : g.settings.data.quality === 'medio' ? 900 : 1150;
    for (const ch of this.chunks) ch.o.visible = ch.c.distanceTo(cam) - ch.r < far;
  }
}
