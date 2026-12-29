import * as THREE from 'three';
import { AVE_X1, AVE_XE, HOME_X, AVE_Z, CONN_X } from '../world/Avenue.js';
import { AVENUES, CONN_NAMES } from '../world/WorldMap.js';
import { CROSS_X, DT } from '../world/Downtown.js';

/*
 * GPS del vehículo: minimapa que gira con el rumbo, ruta resaltada hasta el destino (el estadio del evento o la casa)
 * por la red de calles (Avenida Central, transversales del Centro y Calle Central), indicaciones de giro,
 * distancia y tiempo estimado. Aparece al manejar, en el bus o en taxi/Uber (y a pie con la tecla G).
 */
export class GPS {
  constructor(game) {
    this.game = game; this.on = false; this.manual = false; this.t = 0; this.route = null;
    const wrap = (this.el = document.createElement('div')); wrap.className = 'gps'; wrap.style.display = 'none';
    this.banner = document.createElement('div'); this.banner.className = 'gps-banner';
    this.canvas = document.createElement('canvas'); this.canvas.width = this.canvas.height = 300; this.canvas.className = 'gps-map';
    wrap.append(this.banner, this.canvas);
    (game.ui.root || document.body).appendChild(wrap);
    addEventListener('keydown', (e) => { if (e.code === 'KeyG' && game.state === 'play' && !game.ui.screen) { this.manual = !this.manual; } });
  }
  // Red de calles en coordenadas locales: segmentos [x0,z0,x1,z1]
  network() {
    const city = this.game.city; if (!city || AVE_Z.central === undefined) return [];
    const zC = AVE_Z.central, zS = AVE_Z.sur, Pc = zC - 10, cs = Pc + (DT.cs0 + DT.cs1) / 2, segs = [];
    for (const A of AVENUES) {
      const z = AVE_Z[A.id], xs = [AVE_X1 + 4, ...CONN_X, ...(A.id === 'central' ? CROSS_X : []), AVE_XE - 4].filter((x) => x >= AVE_X1 + 4 && x <= AVE_XE - 4).sort((a, b) => a - b);
      for (let i = 0; i < xs.length - 1; i++) if (xs[i + 1] - xs[i] > 0.5) segs.push([xs[i], z, xs[i + 1], z, A.name]);
    }
    CONN_X.forEach((x, i) => segs.push([x, zS, x, zC, CONN_NAMES[i] || 'la calle']));
    for (const x of CROSS_X) segs.push([x, zC, x, cs, 'la transversal']);
    const csX = [DT.west + 18, ...CROSS_X, DT.east - 4].sort((a, b) => a - b);
    for (let i = 0; i < csX.length - 1; i++) segs.push([csX[i], cs, csX[i + 1], cs, 'Calle Central']);
    return segs;
  }
  destination() {
    const g = this.game, city = g.city, st = g.stadium, tr = g.travel; if (!city || !st) return null;
    const home = g.inEvent === false && g.story?.stage === 'done';
    if (home) return { p: new THREE.Vector3(HOME_X, 0, AVE_Z.central - 7), name: 'Tu casa', road: new THREE.Vector3(HOME_X, 0, AVE_Z.central) };
    const pk = city.parking, name = st.cfg.name;
    if (tr?.mode === 'drive' && pk) { const ex = (pk.entrance.x0 + pk.entrance.x1) / 2; return { p: new THREE.Vector3(ex, 0, pk.z1 - 6), name: `${name} · parqueo`, road: new THREE.Vector3(ex, 0, city.P + 10) }; }
    return { p: new THREE.Vector3(-14, 0, city.P + 2.5), name, road: new THREE.Vector3(-14, 0, city.P + 10) };
  }
  // Camino más corto (Dijkstra) por la red, desde el punto de la red más cercano al origen hasta el más cercano al destino
  plan(from, dest) {
    const segs = this.network(); if (!segs.length) return null;
    const snap = (p) => { let best = null; for (let i = 0; i < segs.length; i++) { const [x0, z0, x1, z1] = segs[i], dx = x1 - x0, dz = z1 - z0, L2 = dx * dx + dz * dz; const t = Math.max(0, Math.min(1, ((p.x - x0) * dx + (p.z - z0) * dz) / (L2 || 1))); const q = { x: x0 + dx * t, z: z0 + dz * t }; const d = Math.hypot(p.x - q.x, p.z - q.z); if (!best || d < best.d) best = { i, t, q, d }; } return best; };
    const a = snap(from), b = snap(dest.road);
    // Nodos: extremos de segmentos + puntos de entrada/salida
    const key = (x, z) => `${Math.round(x)}|${Math.round(z)}`, nodes = new Map(), adj = new Map();
    const node = (x, z) => { const k = key(x, z); if (!nodes.has(k)) { nodes.set(k, { x, z, k }); adj.set(k, []); } return k; };
    const link = (k1, k2) => { const n1 = nodes.get(k1), n2 = nodes.get(k2), d = Math.hypot(n1.x - n2.x, n1.z - n2.z); adj.get(k1).push([k2, d]); adj.get(k2).push([k1, d]); };
    segs.forEach(([x0, z0, x1, z1], i) => {
      const pts = [[0, x0, z0], [1, x1, z1]];
      if (a.i === i) pts.push([a.t, a.q.x, a.q.z]); if (b.i === i) pts.push([b.t, b.q.x, b.q.z]);
      pts.sort((p, q) => p[0] - q[0]); for (let j = 0; j < pts.length - 1; j++) { const k1 = node(pts[j][1], pts[j][2]), k2 = node(pts[j + 1][1], pts[j + 1][2]); if (k1 !== k2) link(k1, k2); }
    });
    const s = key(a.q.x, a.q.z), t = key(b.q.x, b.q.z), dist = new Map([[s, 0]]), prev = new Map(), open = new Set([s]);
    while (open.size) {
      let u = null; for (const k of open) if (u === null || dist.get(k) < dist.get(u)) u = k; open.delete(u); if (u === t) break;
      for (const [v, w] of adj.get(u) || []) { const nd = dist.get(u) + w; if (nd < (dist.get(v) ?? Infinity)) { dist.set(v, nd); prev.set(v, u); open.add(v); } }
    }
    const path = []; for (let k = t; k; k = prev.get(k)) { path.unshift(nodes.get(k)); if (k === s) break; }
    if (!path.length || path[0].k !== s) return null;
    const pts = [{ x: from.x, z: from.z }, ...path.map((n) => ({ x: n.x, z: n.z })), { x: dest.p.x, z: dest.p.z }];
    // Tramos muy cortos al inicio (de la acera o el parqueo a la calle) no cuentan como giro
    while (pts.length > 2 && Math.hypot(pts[1].x - pts[0].x, pts[1].z - pts[0].z) < 18) pts.splice(1, 1);
    let len = 0; for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
    return { pts, len };
  }
  update(dt) {
    const g = this.game, tr = g.travel;
    const want = g.state === 'play' && !g.ui.screen && !g.photoMode?.active && g.city && (!!tr?.mode || this.manual);
    if (want !== this.on) { this.on = want; this.el.style.display = want ? 'block' : 'none'; }
    if (!want) return;
    this.t -= dt; if (this.t > 0) return; this.t = 0.12;
    const v = tr?.vehicle, pos = v ? v.pos : g.player.pos;
    const head = v ? new THREE.Vector3(Math.cos(v.yaw), 0, -Math.sin(v.yaw)) : g.camera.getWorldDirection(new THREE.Vector3()).setY(0).normalize();
    const dest = this.destination(); if (!dest) return;
    this.route = this.plan(pos, dest);
    this.draw(pos, head, dest);
    // Indicación
    const R = this.route; if (!R) { this.banner.textContent = 'Recalculando…'; return; }
    const speed = Math.max(4, Math.abs(v?.v || 0)), etaS = R.len / (v ? Math.max(speed, tr.mode === 'bus' ? 11 : 15) : 1.6);
    const fmtD = (d) => (d > 950 ? `${(d / 1000).toFixed(1).replace('.', ',')} km` : `${Math.max(10, Math.round(d / 10) * 10)} m`);
    const fmtT = (s) => (s > 90 ? `${Math.round(s / 60)} min` : `${Math.max(1, Math.round(s))} s`);
    let msg = '', icon = '⬆️';
    if (R.len < 22) { msg = `Llegaste: ${dest.name}`; icon = '🏁'; }
    else {
      // Próximo giro: primer vértice donde cambia la dirección
      let acc = 0, turn = null;
      for (let i = 1; i < R.pts.length - 1; i++) {
        const a = R.pts[i - 1], b = R.pts[i], c = R.pts[i + 1]; acc += Math.hypot(b.x - a.x, b.z - a.z);
        const d1x = b.x - a.x, d1z = b.z - a.z, d2x = c.x - b.x, d2z = c.z - b.z, l1 = Math.hypot(d1x, d1z), l2 = Math.hypot(d2x, d2z);
        if (l1 < 1 || l2 < 1) continue;
        const cos = (d1x * d2x + d1z * d2z) / (l1 * l2); if (cos > 0.85) continue;
        turn = { d: acc, right: d1x * d2z - d1z * d2x > 0, last: i === R.pts.length - 2 }; break;
      }
      if (turn && turn.d < 600) { icon = turn.right ? '↪️' : '↩️'; msg = `En ${fmtD(turn.d)} doblá a la ${turn.right ? 'derecha' : 'izquierda'}${turn.last ? ` hacia ${dest.name}` : ''}`; }
      else msg = `Seguí derecho${turn ? ` ${fmtD(turn.d)}` : ''}`;
    }
    this.banner.innerHTML = `<span class="ic">${icon}</span><span class="tx">${msg}</span><span class="eta">${fmtD(R.len)} · ${fmtT(etaS)}</span>`;
  }
  draw(pos, head, dest) {
    const c = this.canvas, x = c.getContext('2d'), W = c.width, H = c.height, city = this.game.city, P = city.P;
    const zoom = this.game.travel?.mode ? 0.34 - Math.min(0.16, Math.abs(this.game.travel.vehicle?.v || 0) * 0.008) : 0.6;
    const hx = head.x, hz = head.z, rx = -hz, rz = hx;
    const S = (wx, wz) => { const dx = wx - pos.x, dz = wz - pos.z; return [W / 2 + (dx * rx + dz * rz) * zoom, H * 0.62 - (dx * hx + dz * hz) * zoom]; };
    x.save(); x.clearRect(0, 0, W, H); x.beginPath(); x.arc(W / 2, H / 2, W / 2 - 2, 0, Math.PI * 2); x.clip();
    x.fillStyle = '#18212c'; x.fillRect(0, 0, W, H);
    const poly = (pts, fill) => { x.beginPath(); pts.forEach(([a, b], i) => { const [sx, sy] = S(a, b); i ? x.lineTo(sx, sy) : x.moveTo(sx, sy); }); x.closePath(); x.fillStyle = fill; x.fill(); };
    // Manzanas a lo largo de la avenida y del Centro
    for (const A of AVENUES) { const Pa = AVE_Z[A.id] - 10; poly([[AVE_X1, Pa - 13], [AVE_XE, Pa - 13], [AVE_XE, Pa], [AVE_X1, Pa]], '#2a3340'); poly([[AVE_X1, Pa + 20], [AVE_XE, Pa + 20], [AVE_XE, Pa + 31], [AVE_X1, Pa + 31]], '#2a3340'); }
    { const Pc = AVE_Z.central - 10; poly([[DT.west, Pc + 32], [DT.east, Pc + 32], [DT.east, Pc + DT.north], [DT.west, Pc + DT.north]], '#263040'); }
    // Estadios y complejos
    const lbl = (wx, wz, t, col) => { const [sx, sy] = S(wx, wz); if (sx < -40 || sx > W + 40 || sy < -20 || sy > H + 20) return; x.fillStyle = col; x.font = 'bold 12px Arial'; x.textAlign = 'center'; x.fillText(t, sx, sy); };
    for (const v of city.venueShells || []) { poly([[v.x - v.halfW, v.back], [v.x + v.halfW, v.back], [v.x + v.halfW, v.front], [v.x - v.halfW, v.front]], '#33493a'); }
    const st = this.game.stadium; poly([[-95, -70], [95, -70], [95, st.gateZ], [-95, st.gateZ]], '#2f6b45');
    // Calles
    x.lineCap = 'round'; x.lineJoin = 'round';
    for (const [x0, z0, x1, z1] of this.network()) { const [a, b] = S(x0, z0), [cc, d] = S(x1, z1); x.strokeStyle = '#5b6878'; x.lineWidth = 9 * zoom * 2.2 + 2; x.beginPath(); x.moveTo(a, b); x.lineTo(cc, d); x.stroke(); }
    // Ruta
    const R = this.route;
    if (R) { x.strokeStyle = '#2ec4ff'; x.lineWidth = 6; x.shadowColor = '#2ec4ff'; x.shadowBlur = 8; x.beginPath(); R.pts.forEach((p, i) => { const [sx, sy] = S(p.x, p.z); i ? x.lineTo(sx, sy) : x.moveTo(sx, sy); }); x.stroke(); x.shadowBlur = 0; }
    // Rótulos
    for (const v of city.venueShells || []) lbl(v.x, v.front - 20, '⚽ ' + v.short, '#bfe8c8');
    lbl(0, st.gateZ - 30, '⚽ ' + st.cfg.name, '#ffffff'); lbl(HOME_X, AVE_Z.central - 16, '🏠 Casa', '#ffe08a'); lbl((DT.west + DT.east) / 2, AVE_Z.central + 50, '🏙️ El Centro', '#cfd8e6');
    for (const A of AVENUES) lbl(pos.x + 40, AVE_Z[A.id] - 4, A.name, '#9fb3c8');
    // Destino
    const [dx, dy] = S(dest.p.x, dest.p.z); x.fillStyle = '#ff4d6d'; x.beginPath(); x.arc(dx, dy, 7, 0, Math.PI * 2); x.fill(); x.fillStyle = '#fff'; x.font = 'bold 13px Arial'; x.fillText('🏁', dx, dy - 10);
    // Vos (flecha al centro)
    const cx = W / 2, cy = H * 0.62; x.fillStyle = '#ffe14d'; x.strokeStyle = '#000'; x.lineWidth = 2; x.beginPath(); x.moveTo(cx, cy - 13); x.lineTo(cx + 9, cy + 9); x.lineTo(cx, cy + 4); x.lineTo(cx - 9, cy + 9); x.closePath(); x.fill(); x.stroke();
    x.restore();
    x.strokeStyle = 'rgba(255,255,255,.35)'; x.lineWidth = 3; x.beginPath(); x.arc(W / 2, H / 2, W / 2 - 2, 0, Math.PI * 2); x.stroke();
  }
}
