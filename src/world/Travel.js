import * as THREE from 'three';
import * as TX from '../gfx/Textures.js';
import { clamp, damp, dampAngle, rand, pick, formatMoney } from '../core/MathUtil.js';
import { AVE_X1, AVE_XE, BUS_STOPS, HOME_X, CONN_X, AVE_Z, nearestAve } from './Avenue.js';

/*
 * Transporte desde la casa hasta el estadio (sin pantallas de carga):
 *  - Tu carro: lo manejás vos (W/S o R2/L2, A/D o stick; Espacio pita; E para bajarte).
 *  - Bus: pasa por las paradas de la avenida; subís en la parada (₡350) y te bajás donde querás.
 *  - Taxi y Uber: se piden desde el teléfono; llegan a donde estás y te llevan al estadio (o a tu casa).
 * Mientras viajás, T adelanta el viaje y C cambia entre cámara exterior e interior.
 */
const FARE_BUS = 350;
const DRIVER_LINES = {
  uber: ['¡Buenas! ¿Va para el estadio? Póngase cómodo.', 'Hoy hay un presa terrible por el partido…', '¿Usted es fotógrafo? ¡Qué chiva de trabajo!', 'Yo soy morado de corazón, pero no le diga a nadie 😄', 'Ya casi llegamos. ¡Suerte con las fotos!'],
  taxi: ['¡Pura vida! ¿Para dónde lo llevo?', 'Ese estadio se llena desde temprano, ¿verdad?', 'Yo fui al último clásico… qué ambientazo.', 'Agárrese que aquí cogemos por la de atrás 😂', 'Listo, ya llegamos. ¡Que le vaya bien!'],
};

// Recorrido a lo largo de una polilínea [{x,z}], con carril (desplazamiento a un lado de la calle)
function pathLen(pts) { const c = [0]; for (let i = 1; i < pts.length; i++) c.push(c[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z)); return c; }
function pathAt(pts, cum, s, lane = 2.8, out = new THREE.Vector3()) {
  const L = cum[cum.length - 1]; s = Math.max(0, Math.min(L, s));
  let i = 1; while (i < cum.length - 1 && cum[i] < s) i++;
  const a = pts[i - 1], b = pts[i], seg = Math.max(1e-6, cum[i] - cum[i - 1]), t = (s - cum[i - 1]) / seg, dx = (b.x - a.x) / seg, dz = (b.z - a.z) / seg;
  out.set(a.x + (b.x - a.x) * t + dz * lane, 0, a.z + (b.z - a.z) * t - dx * lane);
  return { pos: out, yaw: Math.atan2(-dz, dx) };
}
export class Travel {
  constructor(game) { this.game = game; this.mode = null; this.view = 'out'; this.ff = 1; }
  get P() { return this.game.city.P; }
  laneE() { return this.P + 7.2; }
  // ---------- Preparación del nivel ----------
  setup(withHome) {
    const g = this.game, city = g.city, I = g.interaction;
    this.mode = null; this.ride = null; this.ff = 1; this.vehicle = null;
    this.camPos = new THREE.Vector3(); this.camLook = new THREE.Vector3();
    if (!city) return;
    // Tu carro (parqueado frente a la casa)
    if (!this.car || this.car.obj.parent !== city.group) {
      const obj = city.makeCar('#1d3557'); obj.userData.noMerge = true;
      this.car = { obj, kind: 'car', v: 0, yaw: 0, L: 4.2, pos: new THREE.Vector3() };
    }
    const hc = city.spots.homeCar; this.car.pos.set(hc.x, 0, hc.z); this.car.yaw = 0; this.car.v = 0; this.syncObj(this.car);
    // Bus de la ruta Barrio – Estadio
    if (!this.bus || this.bus.obj.parent !== city.group) {
      const obj = city.makeCar('#f2c500', true); obj.userData.noMerge = true;
      const route = TX.signTexture('BARRIO – ESTADIO', '#000', '#ffb000', 256, 48, 'bold 30px Arial');
      const sg = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 0.4), new THREE.MeshBasicMaterial({ map: route })); sg.position.set(-5.51, 2.7, 0); sg.rotation.y = -Math.PI / 2; obj.add(sg);
      this.bus = { obj, kind: 'bus', v: 0, yaw: 0, L: 11, pos: new THREE.Vector3(), stopIdx: 0, wait: 0, stopped: false };
    }
    // Ruta circular del bus: Avenida Central hacia el este, baja por la calle del Este, Avenida del Sur hacia el oeste
    // y sube por la calle del Oeste. Para en todas las paradas (cada estadio, el barrio, El Centro…)
    const c0 = CONN_X[0], cN = CONN_X[CONN_X.length - 1], zC = AVE_Z.central, zS = AVE_Z.sur;
    this.busPath = [{ x: c0, z: zC }, { x: cN, z: zC }, { x: cN, z: zS }, { x: c0, z: zS }, { x: c0, z: zC }]; this.busCum = pathLen(this.busPath);
    const L1 = cN - c0, L2 = Math.abs(zC - zS);
    this.busStopsS = BUS_STOPS.map((b) => ({ ...b, s: b.ave === 'central' ? b.x - c0 : L1 + L2 + (cN - b.x) })).filter((b) => b.s > 0 && b.s < this.busCum[4]).sort((a, b) => a.s - b.s);
    // El bus aparece un poco antes de tu parada (en la casa) o de la parada del estadio
    const mySt = this.busStopsS.find((b) => (withHome ? /Barrio/.test(b.name) : b.venue === g.stadium?.cfg?.id)) || this.busStopsS[0];
    this.bus.s = Math.max(1, mySt.s - (withHome ? 160 : 240)); this.bus.stopIdx = Math.max(0, this.busStopsS.findIndex((b) => b.s > this.bus.s + 1));
    this.bus.wait = 0; this.bus.stopped = false; this.bus.v = 0; this.placeBus();
    // Interacciones
    I.add({ getPosition: () => this.car.pos.clone().setY(1), position: this.car.pos, radius: 3.4, prompt: () => (this.mode ? null : `<kbd>${g.ui.key('interact')}</kbd>Manejar tu carro`), onInteract: () => this.enter('drive', this.car) });
    I.add({ getPosition: () => this.busDoor(), position: this.bus.pos, radius: 4.2, prompt: () => (!this.mode && this.bus.stopped ? `<kbd>${g.ui.key('interact')}</kbd>Subir al bus (₡${FARE_BUS})` : null), onInteract: () => this.boardBus() });
    I.add({ getPosition: () => (this.ride ? this.ride.pos.clone().setY(1) : new THREE.Vector3(0, -99, 0)), position: new THREE.Vector3(), radius: 4.2, prompt: () => (!this.mode && this.ride?.state === 'waiting' ? `<kbd>${g.ui.key('interact')}</kbd>Subir al ${this.ride.service === 'uber' ? 'Uber' : 'taxi'}` : null), onInteract: () => this.boardRide() });
  }
  placeBus() { const b = this.bus, r = pathAt(this.busPath, this.busCum, b.s, 2.8, b.pos); b.yaw = r.yaw; this.syncObj(b); }
  busDoor() { const b = this.bus, fx = Math.cos(b.yaw), fz = -Math.sin(b.yaw); return b.pos.clone().add(new THREE.Vector3(fx * 3.5 + fz * 1.5, 1, fz * 3.5 - fx * 1.5)); }
  syncObj(v) { v.obj.position.copy(v.pos); v.obj.rotation.y = v.yaw; }
  // ---------- Subir / bajar ----------
  enter(mode, vehicle) {
    if (!vehicle) return; // sin vehículo no hay viaje (evita dejar el modo a medias)
    const g = this.game; if (g.photoMode.active) g.photoMode.exit();
    this.mode = mode; this.vehicle = vehicle; this.view = 'out'; this.ff = 1;
    // La misma pulsación que te subió no debe bajarte: se consume y hay un margen antes de poder bajarse
    g.input.pressed.clear(); g.input.consumePad(); this.grace = 0.6;
    g.player.setCameraEquipped(false); g.audio?.ui('door');
    this.camPos.copy(g.camera.position); this.camLook.copy(vehicle.pos);
    const k = g.ui.key('interact');
    const help = (mode === 'drive' ? `W/S acelerar y frenar · A/D girar · Espacio pitar · ${k} bajarte · C cámara` : `T adelantar el viaje · C cámara · ${k} bajarte en la parada`) + ' · el GPS te guía (G lo muestra también a pie)';
    g.ui.toast(help, 'info', 5000);
  }
  exit() {
    const g = this.game, v = this.vehicle; if (!v) return;
    const pk = g.city.parking, inLot = pk && v.pos.z < pk.z1 && v.pos.x > pk.x0 && v.pos.x < pk.x1 && v.pos.z > pk.z0;
    const na = nearestAve(v.pos.z);
    if (inLot) { const r = new THREE.Vector3(Math.sin(v.yaw), 0, Math.cos(v.yaw)); g.player.place(v.pos.x + r.x * 1.9, v.pos.z + r.z * 1.9, v.yaw + Math.PI / 2); }
    else if (na && na.d < 7.5) g.player.place(v.pos.x, v.pos.z < na.z ? na.z - 7.8 : na.z + 7.8, Math.PI / 2); // a la acera de la avenida
    else { const cx = CONN_X.reduce((a, c) => (Math.abs(c - v.pos.x) < Math.abs(a - v.pos.x) ? c : a), CONN_X[0]); if (Math.abs(cx - v.pos.x) < 6) g.player.place(cx + (v.pos.x < cx ? -5.8 : 5.8), v.pos.z, 0); else g.player.place(v.pos.x + 2.5, v.pos.z, 0); }
    g.follow.yaw = Math.PI / 2; g.follow.snap(g.player);
    this.mode = null; this.vehicle = null; this.ff = 1; g.audio?.ui('door');
    g.input.pressed.clear(); g.input.consumePad(); // que la misma tecla no te vuelva a subir
    if (g.camera.fov !== g.settings.data.fov) { g.camera.fov = g.settings.data.fov; g.camera.updateProjectionMatrix(); }
  }
  boardBus() {
    const g = this.game; if (!this.bus.stopped) return;
    if (g.career.money < FARE_BUS) { g.ui.toast('No te alcanza para el pasaje.', 'warn'); return; }
    g.career.money -= FARE_BUS; g.audio?.ui('cash');
    this.enter('bus', this.bus); this.bus.wait = Math.min(this.bus.wait, 1.5);
    g.ui.toast(`🚌 Pagaste ₡${FARE_BUS}. Ruta Barrio – Estadio. Bajate en la parada que querás con ${g.ui.key('interact')}.`, 'good', 4500);
  }
  // ---------- Taxi y Uber (desde el teléfono) ----------
  rideQuote(service) {
    const g = this.game, p = g.player.pos, P = this.P, toStadium = Math.hypot(p.x, p.z - P) > 140;
    const dest = toStadium ? { p: new THREE.Vector3(-14, 0, P + 6.5), road: new THREE.Vector3(-14, 0, P + 10), name: g.stadium?.cfg?.name } : { p: new THREE.Vector3(HOME_X + 2, 0, AVE_Z.central - 3.5), road: new THREE.Vector3(HOME_X + 2, 0, AVE_Z.central), name: 'tu casa' };
    const plan = g.gps?.plan(p, dest), dist = plan ? plan.len : Math.abs(dest.p.x - p.x);
    return { dest, toStadium, dist, price: Math.round((service === 'uber' ? 900 + dist * 2.6 : 1100 + dist * 3.3) / 50) * 50 };
  }
  requestRide(service) {
    const g = this.game, city = g.city; if (!city || this.ride || this.mode) return false;
    const q = this.rideQuote(service);
    if (g.career.money < q.price) { g.ui.toast('No te alcanza para ese viaje.', 'warn'); return false; }
    const pp = g.player.pos, na = nearestAve(pp.z) || { z: this.P + 10 };
    const color = service === 'taxi' ? '#c8102e' : pick(['#8d99ae', '#2a2a2a', '#f1faee', '#457b9d']);
    const obj = city.makeCar(color); obj.userData.noMerge = true;
    if (service === 'taxi') { const tri = new THREE.Mesh(new THREE.ConeGeometry(0.35, 0.3, 3), new THREE.MeshStandardMaterial({ color: 0xffd400, emissive: 0xffaa00, emissiveIntensity: 0.6 })); tri.position.set(0, 1.65, 0); obj.add(tri); }
    // Sale de un punto de la avenida más cercana y viene hasta donde estás por las calles
    const sx = Math.max(AVE_X1 + 8, Math.min(AVE_XE - 8, pp.x - rand(90, 140)));
    const ride = { obj, kind: service, service, v: 0, yaw: 0, L: 4.2, pos: new THREE.Vector3(sx, 0, na.z), state: 'coming', quote: q, line: 0, lineT: 3, spd: 22, s: 0 };
    this.setRidePath(ride, { p: pp.clone(), road: pp.clone() }); this.ride = ride; this.followRide(ride, 0);
    const eta = Math.round(ride.cum[ride.cum.length - 1] / 12 + 2);
    g.ui.toast(`${service === 'uber' ? '📱 Uber' : '🚕 Taxi'} en camino: llega en ~${eta} s. Esperá en la acera de este lado. Viaje a ${q.toStadium ? 'el estadio' : 'tu casa'}: ${formatMoney(q.price)}.`, 'mission', 6000);
    return true;
  }
  setRidePath(r, dest) {
    const plan = this.game.gps?.plan(r.pos, dest);
    r.path = plan ? plan.pts : [{ x: r.pos.x, z: r.pos.z }, { x: dest.p.x, z: dest.p.z }]; r.cum = pathLen(r.path); r.s = 0;
  }
  followRide(r, ds) { r.s += ds; const L = r.cum[r.cum.length - 1], lane = Math.min(2.8, (L - r.s) * 0.2, r.s * 0.2); const q = pathAt(r.path, r.cum, r.s, lane, r.pos); r.yaw = q.yaw; return L - r.s; }
  boardRide() {
    const g = this.game, r = this.ride; if (!r || r.state !== 'waiting') return;
    g.career.money -= r.quote.price; g.audio?.ui('cash');
    r.state = 'driving'; this.setRidePath(r, r.quote.dest); this.enter('ride', r);
    g.ui.subtitle?.(r.service === 'uber' ? 'Conductor de Uber' : 'Taxista', DRIVER_LINES[r.service][0], 4);
  }
  // ---------- Bucle ----------
  update(dt) {
    const g = this.game, city = g.city; if (!city || !this.car) return;
    const inp = g.input, P = this.P, k = this.ff;
    // Bus: recorre la avenida hacia el este y se detiene en cada parada
    const b = this.bus, S = this.busStopsS || [], nextStop = S[b.stopIdx], LOOP = this.busCum[this.busCum.length - 1];
    if (b.stopped) {
      b.wait -= dt * k;
      if (b.wait <= 0 && !(this.mode === 'bus' && g.ui.screen)) { b.stopped = false; b.stopIdx = (b.stopIdx + 1) % Math.max(1, S.length); }
    } else {
      let target = 15;
      if (nextStop) { let ds = nextStop.s - 2 - b.s; if (ds < -LOOP / 2) ds += LOOP; if (ds < 26) target = Math.max(0, ds * 0.45); if (ds < 0.4) { b.stopped = true; b.v = 0; b.wait = this.mode === 'bus' ? 2.5 : 6; if (this.mode === 'bus') g.ui.toast(`🚏 Parada ${nextStop.name}. ${g.ui.key('interact')} para bajarte.`, 'info', 3500); } }
      for (const c of city.cars) { const dx = c.obj.position.x - b.pos.x, dz = c.obj.position.z - b.pos.z, fx = Math.cos(b.yaw), fz = -Math.sin(b.yaw), ahead = dx * fx + dz * fz, side = Math.abs(dx * fz - dz * fx); if (ahead > 0 && ahead < 14 && side < 1.6) target = Math.min(target, c.v * 0.8); }
      b.v += clamp(target - b.v, -6 * dt * k, 2.2 * dt * k); b.s += b.v * dt * k;
      if (b.s >= LOOP) { b.s -= LOOP; b.stopIdx = 0; }
    }
    this.placeBus();
    // Taxi / Uber
    const r = this.ride;
    if (r) {
      if (r.state === 'coming') {
        const left = r.cum[r.cum.length - 1] - r.s - 4;
        const target = left > 25 ? 16 : left > 0.5 ? Math.max(2.5, left * 0.8) : 0;
        r.v += clamp(target - r.v, -8 * dt, 3 * dt); this.followRide(r, r.v * dt);
        if (left < 0.6) { r.state = 'waiting'; r.v = 0; g.audio?.honk?.(r.pos); g.ui.toast(`${r.service === 'uber' ? 'Tu Uber' : 'El taxi'} llegó. Acercate y presioná ${g.ui.key('interact')}.`, 'good', 3500); }
      } else if (r.state === 'driving') {
        const dx = r.cum[r.cum.length - 1] - r.s;
        const target = dx > 40 ? (r.spd || 13) : dx > 1 ? Math.max(2.5, dx * 0.6) : 0;
        const fx = Math.cos(r.yaw), fz = -Math.sin(r.yaw);
        for (const c of this.game.city.cars) { const ax = c.obj.position.x - r.pos.x, az = c.obj.position.z - r.pos.z, ahead = ax * fx + az * fz; if (ahead > 0 && ahead < 12 && Math.abs(ax * fz - az * fx) < 1.6) r.v = Math.min(r.v, c.v + 1); }
        r.v += clamp(target - r.v, -7 * dt * k, 3 * dt * k); this.followRide(r, r.v * dt * k);
        r.lineT -= dt * k; if (r.lineT <= 0 && r.line < 4) { r.line++; r.lineT = Math.max(9, (r.cum[r.cum.length - 1] - r.s) / 22 / 4); g.ui.subtitle?.(r.service === 'uber' ? 'Conductor de Uber' : 'Taxista', DRIVER_LINES[r.service][r.line], 4.5); }
        if (dx < 1.2) { r.state = 'done'; g.ui.toast(r.quote.toStadium ? '📍 Llegaste al estadio. ¡Buena cobertura!' : '🏠 Llegaste a tu casa.', 'good', 3000); this.exit(); }
      } else if (r.state === 'done') {
        r.v = Math.min(13, r.v + 3 * dt); r.pos.x += Math.cos(r.yaw) * r.v * dt; r.pos.z -= Math.sin(r.yaw) * r.v * dt;
        if (r.pos.distanceTo(g.player.pos) > 160) { r.obj.parent?.remove(r.obj); this.ride = null; }
      }
      if (this.ride) this.syncObj(r);
    }
    // Manejar tu carro
    if (this.mode === 'drive') {
      const c = this.car, pad = inp.pad;
      const thr = (inp.isDown('forward') ? 1 : 0) + (pad ? inp.padTrigger(7) : 0), brk = (inp.isDown('back') ? 1 : 0) + (pad ? inp.padTrigger(6) : 0);
      const steer = clamp((inp.isDown('left') ? 1 : 0) - (inp.isDown('right') ? 1 : 0) - (inp.padAxes?.[0] || 0), -1, 1);
      if (thr > 0.05) c.v += 6.5 * Math.min(1, thr) * dt * (c.v < 0 ? 2 : 1);
      if (brk > 0.05) c.v -= (c.v > 0.3 ? 13 : 4) * Math.min(1, brk) * dt;
      c.v *= 1 - 0.12 * dt; if (!thr && !brk) c.v *= 1 - 0.5 * dt;
      c.v = clamp(c.v, -5, 24);
      const prev = c.pos.clone();
      c.yaw += steer * c.v / 2.6 * Math.tan(0.5) * dt;
      c.pos.x += Math.cos(c.yaw) * c.v * dt; c.pos.z -= Math.sin(c.yaw) * c.v * dt;
      // Mantenerse en la calle; chocar con el tráfico
      const zl = P + 4.6, zh = P + 15.4, pk = city.parking;
      const inRoad = (city.roads || []).some((r) => c.pos.x > r.x0 && c.pos.x < r.x1 && c.pos.z > r.z0 && c.pos.z < r.z1);
      const inDrive = pk && c.pos.x > pk.entrance.x0 + 0.9 && c.pos.x < pk.entrance.x1 - 0.9 && c.pos.z > pk.z1 - 1.5 && c.pos.z < zl + 0.5;
      const inLot = pk && c.pos.x > pk.x0 + 1.2 && c.pos.x < pk.x1 - 1.2 && c.pos.z > pk.z0 + 1.2 && c.pos.z < pk.z1 - 0.4;
      if (!inRoad && !inDrive && !inLot) {
        if (pk && !inRoad && (prev.z >= zl || inDrive) && c.pos.x > pk.entrance.x0 && c.pos.x < pk.entrance.x1) { /* entrando por la rampa */ }
        else { c.pos.copy(prev); c.v *= -0.2; }
      }
      for (const o of [...city.cars.map((x) => x.obj), b.obj, r?.obj].filter(Boolean)) {
        const dx = c.pos.x - o.position.x, dz = c.pos.z - o.position.z, ox = Math.cos(o.rotation.y), oz = -Math.sin(o.rotation.y);
        const along = dx * ox + dz * oz, across = dx * oz - dz * ox, lim = (o.userData.L || 4.2) / 2 + 2.1; // en los ejes del otro vehículo
        if (Math.abs(along) < lim && Math.abs(across) < 1.9) {
          const push = Math.sign(along || 1) * (lim - Math.abs(along)) * 0.6; c.pos.x += ox * push; c.pos.z += oz * push;
          const hard = Math.abs(c.v) > 6; if (hard) { g.audio?.ui('error'); g.input.rumble(0.8, 0.5, 200); }
          c.v = hard ? c.v * -0.2 : Math.min(c.v, 1);
        }
      }
      const fixed = c.pos.clone(); city.col.resolveCircle(fixed, 1.1, 1.4, 0.35); if (fixed.distanceTo(c.pos) > 0.01) { c.pos.copy(fixed); c.v *= 0.7; }
      if (inp.keyPressed('Space') || inp.padTriggerPressed(1)) g.audio?.honk?.(c.pos);
      this.syncObj(c);
    }
    if (!this.mode) return;
    // Bajarse
    const v = this.vehicle;
    this.grace = Math.max(0, (this.grace || 0) - dt);
    if (this.grace <= 0 && (inp.keyPressed(inp.bind('interact')) || inp.padTriggerPressed(0)) && !g.ui.screen) {
      if (this.mode === 'drive' && Math.abs(v.v) < 2) return this.exit();
      if (this.mode === 'bus' && b.stopped) return this.exit();
      if (this.mode === 'ride' && Math.abs(v.v) < 1) return this.exit();
    }
    if (inp.keyPressed('KeyC') || inp.padTriggerPressed(11)) this.view = this.view === 'out' ? 'in' : 'out';
    this.ff = this.mode !== 'drive' && (inp.down.has('KeyT') || inp.padHeld(3)) ? 3 : 1;
    // El fotógrafo viaja con el vehículo
    const p = g.player; p.pos.copy(v.pos); p.root.position.copy(v.pos); p.root.visible = false;
    // Cámara de persecución o interior
    const fwd = new THREE.Vector3(Math.cos(v.yaw), 0, -Math.sin(v.yaw)), right = new THREE.Vector3(Math.sin(v.yaw), 0, Math.cos(v.yaw));
    let want, look;
    if (this.view === 'in') {
      const seat = v.kind === 'bus' ? new THREE.Vector3(1.5, 2.0, -0.6) : new THREE.Vector3(-0.2, 1.25, v.kind === 'car' ? -0.38 : 0.38);
      want = v.pos.clone().addScaledVector(fwd, seat.x).addScaledVector(right, seat.z).setY(seat.y);
      look = want.clone().addScaledVector(fwd, 10).add(new THREE.Vector3(0, -0.3, 0));
      g.camera.position.copy(want); g.camera.lookAt(look);
    } else {
      const back = v.kind === 'bus' ? 14 : 7.5, up = v.kind === 'bus' ? 5 : 2.8;
      want = v.pos.clone().addScaledVector(fwd, -back).add(new THREE.Vector3(0, up, 0));
      look = v.pos.clone().addScaledVector(fwd, 6).add(new THREE.Vector3(0, 1.2, 0));
      for (const a of ['x', 'y', 'z']) { this.camPos[a] = damp(this.camPos[a], want[a], 5, dt); this.camLook[a] = damp(this.camLook[a], look[a], 7, dt); }
      g.camera.position.copy(this.camPos); g.camera.lookAt(this.camLook);
    }
    const fov = 62 + Math.min(10, Math.abs(v.v) * 0.5);
    if (Math.abs(g.camera.fov - fov) > 0.2) { g.camera.fov = fov; g.camera.updateProjectionMatrix(); }
  }
  // Para el teléfono
  status() {
    const g = this.game, b = this.bus, st = this.busStopsS?.[b?.stopIdx ?? 0];
    const eta = st ? Math.max(0, Math.round((st.s - 2 - b.s) / 13 + (b.stopped ? b.wait : 0))) : null;
    return { bus: st ? `Próximo bus a parada ${st.name}: ~${eta} s` : 'El bus terminó la ruta; vuelve a pasar en unos minutos.', ride: this.ride ? (this.ride.state === 'coming' ? 'Tu viaje viene en camino…' : this.ride.state === 'waiting' ? 'Tu viaje te está esperando.' : 'En viaje.') : null };
  }
}
