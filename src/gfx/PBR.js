import * as THREE from 'three';

/*
 * PBR procedural: a partir de cada textura de color dibujada en canvas (concreto, asfalto, aceras, paredes,
 * ladrillo, cerámica, zinc, madera) se generan su mapa de normales (relieve) y su mapa de rugosidad,
 * los dos derivados del mismo campo de altura para que el brillo coincida con las grietas, juntas y poros.
 * Con lluvia, las superficies del suelo reciben otro mapa de rugosidad con charcos que reflejan el cielo y las luces.
 */
const KIND = {
  //            relieve  rugosidad base  variación  suelo  metal
  concrete: { h: 3.2, r: 0.9, rv: 0.5, ground: true },
  gravel: { h: 6.5, r: 0.93, rv: 0.35, ground: true },
  asphalt: { h: 4.0, r: 0.86, rv: 0.6, ground: true },
  sidewalk: { h: 3.4, r: 0.88, rv: 0.45, ground: true },
  tile: { h: 2.2, r: 0.42, rv: 0.6, ground: true },
  brick: { h: 4.5, r: 0.86, rv: 0.4, ground: false },
  plaster: { h: 2.0, r: 0.9, rv: 0.35, ground: false },
  metal: { h: 2.5, r: 0.42, rv: 0.8, ground: false, metal: 0.65 },
  wood: { h: 2.4, r: 0.68, rv: 0.5, ground: false },
};
const SIZE = 256;
const cache = new Map();

function hash(x, y) { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); }
function vnoise(x, y, per) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, w = (v) => ((v % per) + per) % per;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash(w(xi), w(yi)), b = hash(w(xi + 1), w(yi)), c = hash(w(xi), w(yi + 1)), d = hash(w(xi + 1), w(yi + 1));
  return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
}

function derive(image, kind) {
  const key = image; if (cache.has(key)) return cache.get(key);
  const K = KIND[kind], N = SIZE;
  const src = document.createElement('canvas'); src.width = src.height = N; const sx = src.getContext('2d', { willReadFrequently: true });
  sx.drawImage(image, 0, 0, N, N);
  const px = sx.getImageData(0, 0, N, N).data, lum = new Float32Array(N * N);
  let mean = 0;
  for (let i = 0; i < N * N; i++) { const l = (px[i * 4] * 0.2126 + px[i * 4 + 1] * 0.7152 + px[i * 4 + 2] * 0.0722) / 255; lum[i] = l; mean += l; }
  mean /= N * N;
  // Altura: luminancia suavizada + micro-ruido (poros, grano)
  const hgt = new Float32Array(N * N), at = (x, y) => lum[((y + N) % N) * N + ((x + N) % N)];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const blur = (at(x, y) * 4 + at(x - 1, y) + at(x + 1, y) + at(x, y - 1) + at(x, y + 1)) / 8;
    hgt[y * N + x] = blur + (hash(x * 1.3, y * 0.7) - 0.5) * 0.06 + (vnoise(x / 16, y / 16, N / 16) - 0.5) * 0.08;
  }
  const H = (x, y) => hgt[((y + N) % N) * N + ((x + N) % N)];
  const nc = document.createElement('canvas'); nc.width = nc.height = N; const nx = nc.getContext('2d'), nimg = nx.createImageData(N, N), nd = nimg.data;
  const mk = () => { const c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d'); return [c, x, x.createImageData(N, N)]; };
  const [rc, rx, rimg] = mk(), [wc, wx, wimg] = mk(), rd = rimg.data, wd = wimg.data;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    // Sobel
    const gx = (H(x + 1, y - 1) + 2 * H(x + 1, y) + H(x + 1, y + 1)) - (H(x - 1, y - 1) + 2 * H(x - 1, y) + H(x - 1, y + 1));
    const gy = (H(x - 1, y + 1) + 2 * H(x, y + 1) + H(x + 1, y + 1)) - (H(x - 1, y - 1) + 2 * H(x, y - 1) + H(x + 1, y - 1));
    let ax = -gx * K.h, ay = -gy * K.h; const l = Math.hypot(ax, ay, 1); ax /= l; ay /= l; const az = 1 / l;
    const i = (y * N + x) * 4;
    nd[i] = (ax * 0.5 + 0.5) * 255; nd[i + 1] = (ay * 0.5 + 0.5) * 255; nd[i + 2] = (az * 0.5 + 0.5) * 255; nd[i + 3] = 255;
    // Rugosidad: grietas y suciedad (zonas oscuras) más rugosas; partes lisas/limpias brillan un poco más
    const d = lum[y * N + x] - mean, n = (vnoise(x / 32, y / 32, N / 32) - 0.5);
    const r = Math.min(1, Math.max(0.05, K.r - d * K.rv + n * 0.12));
    rd[i] = rd[i + 1] = rd[i + 2] = r * 255; rd[i + 3] = 255;
    // Mojado: rugosidad baja en general y charcos (casi espejo) en las partes hundidas
    const puddle = vnoise(x / 64 + 3, y / 64 + 7, N / 64) * 0.7 + vnoise(x / 24, y / 24, N / 24) * 0.3 - (hgt[y * N + x] - mean) * 0.6;
    const wet = puddle > 0.62 ? 0.03 : Math.min(0.5, r * 0.42 + (0.62 - puddle) * 0.25);
    wd[i] = wd[i + 1] = wd[i + 2] = wet * 255; wd[i + 3] = 255;
  }
  nx.putImageData(nimg, 0, 0); rx.putImageData(rimg, 0, 0); wx.putImageData(wimg, 0, 0);
  const out = { normal: nc, rough: rc, wet: wc };
  cache.set(key, out); return out;
}

function texFrom(canvas, like) {
  const t = new THREE.CanvasTexture(canvas); t.colorSpace = THREE.NoColorSpace;
  t.wrapS = like.wrapS; t.wrapT = like.wrapT; t.repeat.copy(like.repeat); t.offset.copy(like.offset); t.rotation = like.rotation; t.center.copy(like.center);
  t.anisotropy = like.anisotropy; t.needsUpdate = true; return t;
}

// Recorre la escena y completa los materiales con mapas PBR. wet: con lluvia (charcos en el suelo).
export function applyPBR(root, { wet = false, strength = 1 } = {}) {
  if (!root) return 0;
  const done = new Set(); let n = 0;
  root.traverse((o) => {
    if (!o.isMesh) return;
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      if (!m || done.has(m) || !m.isMeshStandardMaterial) continue;
      done.add(m);
      const kind = m.userData.pbr || m.map?.userData?.pbr; if (!kind || !KIND[kind] || !m.map?.image) continue;
      const K = KIND[kind], U = m.userData;
      if (!U.pbrDry) {
        const D = derive(m.map.image, kind);
        if (!m.normalMap) { m.normalMap = texFrom(D.normal, m.map); m.normalScale = new THREE.Vector2(0.9 * strength, 0.9 * strength); }
        U.pbrDry = texFrom(D.rough, m.map); if (K.ground) U.pbrWet = texFrom(D.wet, m.map);
        U.baseColor = m.color.clone(); U.baseEnv = m.envMapIntensity;
        if (K.metal) m.metalness = Math.max(m.metalness, K.metal);
      }
      const isWet = wet && K.ground;
      const want = isWet ? U.pbrWet : U.pbrDry;
      if (m.roughnessMap !== want) { m.roughnessMap = want; m.needsUpdate = true; }
      m.roughness = 1; m.color.copy(U.baseColor); if (isWet) m.color.multiplyScalar(0.72); m.envMapIntensity = isWet ? 1.4 : U.baseEnv;
      U.pbr = kind; n++;
    }
  });
  return n;
}
