import * as THREE from 'three';

/*
 * Atmósfera y efectos procedurales (todo generado por código, sin assets):
 *  - Luz volumétrica: conos de luz de los focos del estadio y de los faroles de la ciudad, con polvo/neblina que se mueve.
 *  - Brillo de las luces: halos de los faroles y destellos de lente (sol de día, torres de focos de noche).
 *  - Reflejos: con el piso mojado, cada luz deja su reflejo alargado en el suelo (como en el asfalto con lluvia).
 *  - Partículas: polvo en los haces, polillas alrededor de los faroles, salpicaduras de lluvia y papelitos en los goles.
 */
const NOISE_GLSL = `
float h3(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float n3(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }`;

// Material del haz: brillante cerca del foco, se desvanece hacia el suelo y en los bordes, con neblina animada.
function beamMaterial(color) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
    uniforms: { uColor: { value: new THREE.Color(color) }, uI: { value: 0 }, uTime: { value: 0 } },
    vertexShader: `varying float vT; varying vec3 vW; varying vec3 vN; varying vec3 vV;
      void main(){ vT = 1.0 - (position.y + 0.5); vec4 w = modelMatrix * vec4(position, 1.0);
        #ifdef USE_INSTANCING
          w = modelMatrix * instanceMatrix * vec4(position, 1.0); vN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
        #else
          vN = normalize(mat3(modelMatrix) * normal);
        #endif
        vW = w.xyz; vV = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform vec3 uColor; uniform float uI, uTime; varying float vT; varying vec3 vW; varying vec3 vN; varying vec3 vV; ${NOISE_GLSL}
      void main(){
        float edge = pow(abs(dot(normalize(vN), vV)), 1.6);          // centro del haz más denso que los bordes
        float along = pow(1.0 - vT, 1.3) * smoothstep(0.0, 0.06, vT) * smoothstep(1.0, 0.65, vT); // fuerte en el foco, se apaga hacia el suelo
        float n = n3(vW * 0.09 + vec3(uTime * 0.05, uTime * 0.02, -uTime * 0.03)) * 0.65 + n3(vW * 0.35 - uTime * 0.04) * 0.35;
        float a = uI * edge * along * (0.55 + n * 0.9);
        float camNear = smoothstep(2.0, 14.0, length(cameraPosition - vW)); // sin «pared» de luz cuando la cámara entra al haz
        gl_FragColor = vec4(uColor * max(a, 0.0) * camNear, 1.0);
      }`,
  });
}
function coneBetween(geo, mat, from, to, radius) {
  const m = new THREE.Mesh(geo, mat), len = from.distanceTo(to);
  m.position.copy(from).lerp(to, 0.5); m.scale.set(radius, len, radius);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), to.clone().sub(from).normalize());
  m.renderOrder = 5; m.frustumCulled = false; return m;
}

function flareTex(kind) {
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
  if (kind === 'main') { const g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.12, 'rgba(255,245,225,.85)'); g.addColorStop(0.35, 'rgba(255,220,170,.18)'); g.addColorStop(1, 'rgba(255,200,150,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128);
    x.globalCompositeOperation = 'lighter'; for (let k = 0; k < 6; k++) { x.save(); x.translate(64, 64); x.rotate(k * Math.PI / 6 + 0.3); const s = x.createLinearGradient(-64, 0, 64, 0); s.addColorStop(0, 'rgba(255,255,255,0)'); s.addColorStop(0.5, 'rgba(255,250,240,.35)'); s.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = s; x.fillRect(-64, -0.8, 128, 1.6); x.restore(); } }
  else if (kind === 'hex') { x.beginPath(); for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3; x.lineTo(64 + Math.cos(a) * 56, 64 + Math.sin(a) * 56); } x.closePath(); const g = x.createRadialGradient(64, 64, 10, 64, 64, 60); g.addColorStop(0, 'rgba(255,255,255,.08)'); g.addColorStop(0.85, 'rgba(255,255,255,.22)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fill(); }
  else { x.strokeStyle = 'rgba(255,255,255,.35)'; x.lineWidth = 3; x.beginPath(); x.arc(64, 64, 52, 0, Math.PI * 2); x.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
let FLARE = null;
// Destello de lente propio (sprites aditivos): el halo en la luz y «fantasmas» sobre la línea luz → centro de la pantalla.
const GHOSTS = [[0, 1, 'main', 0xffffff], [0.45, 0.16, 'hex', 0x88aaff], [0.65, 0.24, 'hex', 0xffc080], [0.85, 0.36, 'ring', 0x9fffc0], [1.05, 0.12, 'hex', 0xff9fd0], [1.3, 0.2, 'hex', 0x80c0ff]];
function makeFlare(color, scale = 1) {
  FLARE ||= { main: flareTex('main'), hex: flareTex('hex'), ring: flareTex('ring') };
  const grp = new THREE.Group(); grp.userData.flare = { scale, src: new THREE.Vector3() }; grp.renderOrder = 50;
  for (const [d, sz, tex, c] of GHOSTS) {
    const m = new THREE.SpriteMaterial({ map: FLARE[tex], color: d === 0 ? new THREE.Color(color) : new THREE.Color(c), blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false, transparent: true, fog: false, opacity: d === 0 ? 0.9 : 0.5 });
    const sp = new THREE.Sprite(m); sp.userData.g = { d, sz }; sp.renderOrder = 50; sp.frustumCulled = false; grp.add(sp);
  }
  grp.visible = false; return grp;
}
const _ndc = new THREE.Vector3(), _w = new THREE.Vector3();
function placeFlare(f, cam, strength) {
  const F = f.userData.flare; _ndc.copy(F.src).project(cam);
  const on = _ndc.z < 1 && Math.abs(_ndc.x) < 1.15 && Math.abs(_ndc.y) < 1.15 && strength > 0.01;
  f.visible = on; if (!on) return;
  const edge = Math.max(Math.abs(_ndc.x), Math.abs(_ndc.y)), fade = strength * (1 - Math.max(0, edge - 0.85) / 0.3);
  const D = 5, hh = Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2) * D * 2; // alto visible a la distancia D
  for (const sp of f.children) {
    const { d, sz } = sp.userData.g;
    _w.set(_ndc.x * (1 - d * 2), _ndc.y * (1 - d * 2), 0.5).unproject(cam).sub(cam.position).normalize().multiplyScalar(D).add(cam.position);
    sp.position.copy(_w); sp.scale.setScalar(hh * sz * F.scale * 0.5); sp.material.opacity = (d === 0 ? 0.85 : 0.35) * fade;
  }
}

export class Atmos {
  constructor(game) { this.game = game; this.group = new THREE.Group(); this.group.name = 'atmos'; game.scene.add(this.group); this.t = 0; this.confetti = null; this.items = []; game.events.on('match:goal', () => this.onGoal()); }
  get on() { const d = this.game.settings.data; return d.volumetric !== false && d.quality !== 'bajo'; }
  clear() {
    this.group.traverse((o) => { if (!o.isSprite) o.geometry?.dispose?.(); o.material?.dispose?.(); });
    this.group.clear(); this.beams = []; this.cityBeams = null; this.halos = null; this.refl = null; this.dust = null; this.moths = null; this.splash = null; this.confetti = null; this.flares = []; this.sunFlare = null;
  }
  build() {
    this.clear();
    const g = this.game, st = g.stadium, city = g.city, env = g.env;
    this.flareGroup = new THREE.Group(); this.group.add(this.flareGroup);
    const cone = new THREE.CylinderGeometry(0.06, 1, 1, 28, 1, true);
    // --- Haces de los focos del estadio ---
    const lights = st?.lightPositions || [];
    if (lights.length) {
      const fc = env.floodColor || new THREE.Color(0xfff2e0), mat = beamMaterial(fc); this.beamMat = mat;
      const step = Math.max(1, Math.ceil(lights.length / 22));
      for (let i = 0; i < lights.length; i += step) {
        const p = lights[i], mini = st.mini, k = mini ? 0.4 : 0.22;
        const to = new THREE.Vector3(p.x * k, 0, p.z * k), r = Math.min(34, p.distanceTo(to) * (lights.length > 8 ? 0.22 : 0.42));
        this.group.add(coneBetween(cone, mat, p, to, r));
      }
      // Destellos de lente en las torres (máx. 4: los focos agrupados)
      if (lights.length <= 8) { this.flares = lights.slice(0, 4).map((p) => { const f = makeFlare(fc, 0.55); f.userData.flare.src.copy(p); this.flareGroup.add(f); return f; }); }
    }
    // --- Faroles de la ciudad: haz hacia el suelo, halo y reflejo en mojado ---
    const heads = city?.lampHeads || [];
    if (heads.length) {
      const N = heads.length, m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3();
      const cm = beamMaterial(0xffc98a); this.cityBeamMat = cm;
      const ib = new THREE.InstancedMesh(cone, cm, N);
      heads.forEach((p, i) => { m4.compose(new THREE.Vector3(p.x, p.y / 2, p.z), q.identity(), sc.set(3.2, p.y, 3.2)); ib.setMatrixAt(i, m4); });
      ib.frustumCulled = false; ib.renderOrder = 5; this.group.add(ib); this.cityBeams = ib;
      // Halos (puntos grandes con brillo suave)
      const pos = new Float32Array(N * 3); heads.forEach((p, i) => pos.set([p.x, p.y - 0.12, p.z], i * 3));
      const hg = new THREE.BufferGeometry(); hg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const hm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
        uniforms: { uI: { value: 0 }, uScale: { value: 1 } },
        vertexShader: 'uniform float uScale; varying float vD; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); vD = -mv.z; gl_PointSize = clamp(900.0 / vD, 3.0, 140.0) * uScale; gl_Position = projectionMatrix * mv; }',
        fragmentShader: 'uniform float uI; varying float vD; void main(){ vec2 c = gl_PointCoord - 0.5; float r = length(c) * 2.0; float a = exp(-r * r * 9.0) + exp(-r * 3.5) * 0.25; a += max(0.0, 1.0 - abs(c.y) * 60.0) * max(0.0, 1.0 - r) * 0.4; gl_FragColor = vec4(vec3(1.0, 0.82, 0.58) * max(a, 0.0) * uI, 1.0); }' });
      this.halos = new THREE.Points(hg, hm); this.halos.frustumCulled = false; this.group.add(this.halos);
      // Reflejos en el piso mojado: tiras alargadas que siempre apuntan hacia la cámara
      this.refl = this.makeReflections(heads.map((p) => [p, 0xffc98a, 1]));
      // Polillas alrededor de los faroles (procedurales, órbitas con ruido)
      const per = 7, M = Math.min(N, 40) * per, mp = new Float32Array(M * 3), ms = new Float32Array(M);
      for (let i = 0; i < M; i++) { const p = heads[Math.floor(i / per) % N]; mp.set([p.x, p.y - 0.4, p.z], i * 3); ms[i] = Math.random() * 100; }
      const mg = new THREE.BufferGeometry(); mg.setAttribute('position', new THREE.BufferAttribute(mp, 3)); mg.setAttribute('seed', new THREE.BufferAttribute(ms, 1));
      const mm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, uniforms: { uTime: { value: 0 }, uI: { value: 0 } },
        vertexShader: 'attribute float seed; uniform float uTime; void main(){ float t = uTime * (1.2 + fract(seed) * 1.5) + seed; vec3 o = vec3(sin(t) * cos(t * 0.37 + seed), sin(t * 1.7) * 0.4, cos(t * 1.13) * sin(t * 0.21 + seed)) * (0.5 + fract(seed * 7.0) * 0.8); vec4 mv = modelViewMatrix * vec4(position + o, 1.0); gl_PointSize = clamp(40.0 / -mv.z, 1.0, 4.0); gl_Position = projectionMatrix * mv; }',
        fragmentShader: 'uniform float uI; void main(){ gl_FragColor = vec4(vec3(1.0, 0.9, 0.7) * uI, 1.0); }' });
      this.moths = new THREE.Points(mg, mm); this.moths.frustumCulled = false; this.group.add(this.moths);
    }
    // --- Polvo / humedad flotando en el aire del estadio (se ve en los haces) ---
    if (st) {
      const D = 2600, dp = new Float32Array(D * 3), ds = new Float32Array(D), L = st.mini ? 40 : 120, W = st.mini ? 30 : 84;
      for (let i = 0; i < D; i++) { dp.set([(Math.random() - 0.5) * L, Math.random() * 28, (Math.random() - 0.5) * W], i * 3); ds[i] = Math.random() * 100; }
      const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(dp, 3)); dg.setAttribute('seed', new THREE.BufferAttribute(ds, 1));
      const dm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, uniforms: { uTime: { value: 0 }, uI: { value: 0 } },
        vertexShader: 'attribute float seed; uniform float uTime; varying float vA; void main(){ vec3 p = position + vec3(sin(uTime * 0.13 + seed) * 2.0, mod(uTime * (0.08 + fract(seed) * 0.12) + seed, 3.0) - 1.5, cos(uTime * 0.11 + seed * 1.7) * 2.0); vec4 mv = modelViewMatrix * vec4(p, 1.0); vA = smoothstep(60.0, 8.0, -mv.z) * (0.4 + fract(seed * 3.1) * 0.6); gl_PointSize = clamp(55.0 / -mv.z, 1.0, 3.5); gl_Position = projectionMatrix * mv; }',
        fragmentShader: 'uniform float uI; varying float vA; void main(){ float r = length(gl_PointCoord - 0.5); gl_FragColor = vec4(vec3(1.0, 0.97, 0.9) * uI * vA * max(0.0, 1.0 - r * 2.0), 1.0); }' });
      this.dust = new THREE.Points(dg, dm); this.dust.frustumCulled = false; this.group.add(this.dust);
    }
    // --- Salpicaduras de lluvia alrededor de la cámara ---
    if (env.wet) {
      const S = 900, sp = new Float32Array(S * 3), ss = new Float32Array(S);
      for (let i = 0; i < S; i++) { sp.set([(Math.random() - 0.5) * 40, 0.03, (Math.random() - 0.5) * 40], i * 3); ss[i] = Math.random(); }
      const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(sp, 3)); sg.setAttribute('seed', new THREE.BufferAttribute(ss, 1));
      const sm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: false, uniforms: { uTime: { value: 0 }, uC: { value: new THREE.Vector3() }, uI: { value: 0.5 } },
        vertexShader: 'attribute float seed; uniform float uTime; uniform vec3 uC; varying float vP; void main(){ vec3 p = position; p.x = mod(p.x - uC.x + 20.0, 40.0) - 20.0 + uC.x; p.z = mod(p.z - uC.z + 20.0, 40.0) - 20.0 + uC.z; vP = fract(uTime * 2.3 + seed * 13.0); vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_PointSize = clamp((2.0 + vP * 10.0) * 12.0 / -mv.z, 1.0, 9.0); gl_Position = projectionMatrix * mv; }',
        fragmentShader: 'uniform float uI; varying float vP; void main(){ float r = length(gl_PointCoord - 0.5) * 2.0; float ring = smoothstep(0.15, 0.0, abs(r - vP)) * (1.0 - vP); gl_FragColor = vec4(vec3(0.8, 0.85, 0.95), ring * uI); }' });
      this.splash = new THREE.Points(sg, sm); this.splash.frustumCulled = false; this.group.add(this.splash);
    }
    // --- Destello del sol ---
    this.sunFlare = makeFlare(0xfff1d6, 1.1); this.flareGroup.add(this.sunFlare);
    this.update(0);
  }
  // Reflejos de luces en el suelo mojado (cada instancia: centro, color, fuerza)
  makeReflections(list) {
    const N = list.length; if (!N) return null;
    const geo = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
    const ig = new THREE.InstancedBufferGeometry().copy(geo); ig.instanceCount = N;
    const c = new Float32Array(N * 3), col = new Float32Array(N * 3), cc = new THREE.Color();
    list.forEach(([p, color, k], i) => { c.set([p.x, p.y, p.z], i * 3); cc.set(color).multiplyScalar(k); col.set([cc.r, cc.g, cc.b], i * 3); });
    ig.setAttribute('aC', new THREE.InstancedBufferAttribute(c, 3)); ig.setAttribute('aCol', new THREE.InstancedBufferAttribute(col, 3));
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, uniforms: { uI: { value: 0 }, uTime: { value: 0 } },
      vertexShader: `attribute vec3 aC; attribute vec3 aCol; uniform float uTime; varying vec2 vUv; varying vec3 vCol; varying float vF;
        void main(){ vec3 foot = vec3(aC.x, 0.19, aC.z); vec2 d = cameraPosition.xz - foot.xz; float dist = length(d); d /= max(dist, 0.001);
          vec2 side = vec2(-d.y, d.x); float len = clamp(aC.y * 2.2 + dist * 0.18, 3.0, 22.0), w = 0.55 + aC.y * 0.06;
          vec3 p = foot + vec3(side.x, 0.0, side.y) * position.x * w + vec3(d.x, 0.0, d.y) * position.y * len;
          vUv = vec2(position.x + 0.5, position.y); vCol = aCol; vF = smoothstep(90.0, 20.0, dist);
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`,
      fragmentShader: `uniform float uI, uTime; varying vec2 vUv; varying vec3 vCol; varying float vF;
        float hh(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
        void main(){ float x = abs(vUv.x - 0.5) * 2.0; float a = (1.0 - x * x) * pow(1.0 - vUv.y, 1.6) * smoothstep(0.0, 0.08, vUv.y);
          float rip = 0.65 + 0.35 * sin(vUv.y * 60.0 + uTime * 6.0 + hh(floor(vUv * vec2(3.0, 40.0))) * 6.28);
          gl_FragColor = vec4(vCol * max(a, 0.0) * rip * uI * vF, 1.0); }` });
    const mesh = new THREE.Mesh(ig, m); mesh.frustumCulled = false; mesh.renderOrder = 4; this.group.add(mesh); return mesh;
  }
  onGoal() {
    const g = this.game, st = g.stadium; if (!st || st.mini || !this.on) return;
    const ev = g.career?.event; const big = g.arcade || ev?.final || ev?.clasico || ev?.cup || ev?.league === 'seleccion';
    if (!big) return;
    // Papelitos que caen de las graderías detrás de la portería del gol
    const N = 700, geo = new THREE.PlaneGeometry(0.09, 0.06), mat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, fog: true });
    const im = new THREE.InstancedMesh(geo, mat, N), cols = [st.home.colors.primary, st.home.colors.secondary, '#ffffff', '#ffd400'], c = new THREE.Color();
    const P = []; const sx = Math.random() < 0.5 ? -1 : 1;
    for (let i = 0; i < N; i++) { P.push({ p: new THREE.Vector3(sx * (60 + Math.random() * 14), 10 + Math.random() * 12, (Math.random() - 0.5) * 60), v: new THREE.Vector3((Math.random() - 0.5) * 1.5 - sx * 2.5, Math.random() * 2, (Math.random() - 0.5) * 1.5), r: new THREE.Euler(Math.random() * 6, Math.random() * 6, 0), w: 2 + Math.random() * 6 }); im.setColorAt(i, c.set(cols[i % cols.length])); }
    im.frustumCulled = false; this.group.add(im);
    if (this.confetti) { this.group.remove(this.confetti.mesh); this.confetti.mesh.geometry.dispose(); this.confetti.mesh.material.dispose(); }
    this.confetti = { mesh: im, P, t: 0 };
  }
  update(dt) {
    const g = this.game, env = g.env, on = this.on; this.t += dt;
    const ff = env.floodFactor || 0, night = env.nightFactor || 0, wet = env.wet, haze = env.weather === 'rain' ? 1.3 : env.weather === 'cloudy' ? 1.25 : 1;
    this.group.visible = on && this.force !== false;
    if (!on || this.force === false) return;
    if (this.beamMat) { this.beamMat.uniforms.uI.value = 0.075 * ff * haze * (0.35 + night * 0.65); this.beamMat.uniforms.uTime.value = this.t; }
    if (this.cityBeamMat) { this.cityBeamMat.uniforms.uI.value = 0.34 * night * haze; this.cityBeamMat.uniforms.uTime.value = this.t; }
    if (this.halos) this.halos.material.uniforms.uI.value = 0.9 * night;
    if (this.moths) { this.moths.material.uniforms.uI.value = wet ? 0 : 0.8 * night; this.moths.material.uniforms.uTime.value = this.t; }
    if (this.refl) { this.refl.material.uniforms.uI.value = wet ? 0.95 * night : 0; this.refl.material.uniforms.uTime.value = this.t; }
    if (this.dust) { this.dust.material.uniforms.uI.value = 0.55 * ff * haze; this.dust.material.uniforms.uTime.value = this.t; }
    if (this.splash) { this.splash.material.uniforms.uTime.value = this.t; this.splash.material.uniforms.uC.value.copy(g.camera.position); }
    const fl = g.settings.data.lensflare !== false;
    const cam = g.camera;
    if (this.flareGroup) this.flareGroup.visible = this.noFlares !== true;
    for (const f of this.flares || []) placeFlare(f, cam, fl && ff > 0.5 ? 0.8 * (env.weather === 'rain' ? 0.5 : 1) : 0);
    if (this.sunFlare) { const sd = env.sunDir; const up = env.sun.intensity > 0.6 && sd && sd.y > 0.02 && env.weather === 'clear' && ff < 0.5; if (up) this.sunFlare.userData.flare.src.copy(cam.position).addScaledVector(sd, 1500); placeFlare(this.sunFlare, cam, fl && up ? 1 : 0); }
    // Lluvia iluminada por los haces (las 8 luces más cercanas a la cámara)
    const rain = env.rain;
    if (rain) {
      const u = rain.material.uniforms, cp = g.camera.position, st = g.stadium, cand = [];
      for (const p of st?.lightPositions || []) cand.push([p, (this._t1 ||= new THREE.Vector3()).set(p.x * (st.mini ? 0.4 : 0.22), 0, p.z * (st.mini ? 0.4 : 0.22)).clone(), st.mini ? 14 : 22]);
      for (const p of g.city?.lampHeads || []) if (Math.abs(p.x - cp.x) < 60 && Math.abs(p.z - cp.z) < 60) cand.push([p, new THREE.Vector3(p.x, 0, p.z), 3.4]);
      cand.sort((a, b) => a[0].distanceToSquared(cp) - b[0].distanceToSquared(cp));
      for (let i = 0; i < 8; i++) { const c = cand[i]; if (c) { u.uL.value[i].copy(c[0]); u.uT.value[i].copy(c[1]); u.uR.value[i] = c[2]; } else u.uL.value[i].set(0, -999, 0); }
      u.uAmb.value = 1 - night * 0.7; u.uLit.value = night * 1.2 + ff * 0.4;
    }
    // Papelitos
    const C = this.confetti;
    if (C) {
      C.t += dt; const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1);
      C.P.forEach((p, i) => { p.v.y -= 2.2 * dt; p.v.y = Math.max(p.v.y, -1.1); p.v.x += Math.sin(this.t * p.w + i) * dt * 0.8; p.p.addScaledVector(p.v, dt); if (p.p.y < 0.02) { p.p.y = 0.02; p.v.set(0, 0, 0); } else { p.r.x += dt * p.w; p.r.y += dt * p.w * 0.7; }
        m4.compose(p.p, q.setFromEuler(p.r), one); C.mesh.setMatrixAt(i, m4); });
      C.mesh.instanceMatrix.needsUpdate = true;
      if (C.t > 25) { this.group.remove(C.mesh); C.mesh.geometry.dispose(); C.mesh.material.dispose(); this.confetti = null; }
    }
  }
}
