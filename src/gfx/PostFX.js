import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';

// Rayos de sol (luz volumétrica en pantalla): desenfoque radial de las zonas brillantes del cielo hacia el sol.
// Se aplica en HDR, antes del tonemapping; los edificios y techos que tapan el sol cortan los rayos.
const GodRaysShader = {
  uniforms: { tDiffuse: { value: null }, uSun: { value: new THREE.Vector2(0.5, 0.5) }, uI: { value: 0 }, uThr: { value: 5.0 }, uTint: { value: new THREE.Color(1, 0.92, 0.78) } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `uniform sampler2D tDiffuse; uniform vec2 uSun; uniform float uI, uThr; uniform vec3 uTint; varying vec2 vUv;
    float hh(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main(){
      vec4 base = texture2D(tDiffuse, vUv);
      if (uI <= 0.001) { gl_FragColor = base; return; }
      vec2 d = (uSun - vUv) / 40.0; vec2 uv = vUv + d * hh(vUv * 900.0); float w = 1.0; vec3 acc = vec3(0.0);
      for (int i = 0; i < 40; i++) { vec3 c = min(texture2D(tDiffuse, uv).rgb, vec3(40.0)); float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); acc += c * smoothstep(uThr, uThr * 2.2, l) * w; w *= 0.965; uv += d; }
      float fall = 1.0 - smoothstep(0.0, 0.7, distance(vUv, uSun));
      vec3 add = acc / 40.0 * uI * uTint * fall; if (any(isnan(add)) || any(isinf(add))) add = vec3(0.0);
      gl_FragColor = vec4(base.rgb + add, base.a);
    }`,
};
// Destello horizontal (anamórfico): las luces muy fuertes dejan una raya azulada a lo ancho, como en el cine.
const StreakShader = {
  uniforms: { tDiffuse: { value: null }, uI: { value: 0 }, uThr: { value: 3.0 }, uPx: { value: 1 / 1280 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uI, uThr, uPx; varying vec2 vUv;
    void main(){
      vec4 base = texture2D(tDiffuse, vUv);
      if (uI <= 0.001) { gl_FragColor = base; return; }
      vec3 acc = vec3(0.0); float wsum = 0.0;
      for (int i = -20; i <= 20; i++) {
        float fi = float(i), w = exp(-abs(fi) * 0.11);
        vec3 c = min(texture2D(tDiffuse, vUv + vec2(fi * uPx * 9.0, 0.0)).rgb, vec3(30.0));
        float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
        acc += c * smoothstep(uThr, uThr * 2.5, l) * w; wsum += w;
      }
      vec3 add = acc / wsum * uI * vec3(0.55, 0.75, 1.25);
      gl_FragColor = vec4(base.rgb + add, base.a);
    }`,
};
// Gotas de lluvia en la lente: gotas procedurales que refractan lo que hay detrás y a veces escurren.
const LensRainShader = {
  uniforms: { tDiffuse: { value: null }, uI: { value: 0 }, uTime: { value: 0 }, uAspect: { value: 1.78 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uI, uTime, uAspect; varying vec2 vUv;
    float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
    vec3 drops(vec2 uv, float scale, float t){
      vec2 g = uv * vec2(uAspect, 1.0) * scale; vec2 id = floor(g); vec2 f = fract(g) - 0.5;
      float n = h21(id), life = fract(t * (0.05 + n * 0.08) + n);
      vec2 c = (vec2(h21(id + 3.1), h21(id + 7.7)) - 0.5) * 0.6; c.y += (n > 0.75 ? -life * 0.6 + 0.3 : 0.0); // algunas escurren
      float r = (0.1 + n * 0.14) * smoothstep(0.0, 0.08, life) * (1.0 - smoothstep(0.75, 1.0, life));
      vec2 d = f - c; float m = smoothstep(r, r * 0.55, length(d)) * step(0.62, n);
      return vec3(d / max(r, 0.001), m);
    }
    void main(){
      if (uI <= 0.001) { gl_FragColor = texture2D(tDiffuse, vUv); return; }
      vec3 a = drops(vUv, 7.0, uTime), b = drops(vUv + 0.37, 13.0, uTime * 1.3);
      // La gota es una lente pequeña: muestra lo de atrás invertido y desenfocado, con un brillo en el borde
      vec2 off = (a.xy * a.z * 0.03 + b.xy * b.z * 0.018) * uI;
      vec3 col = texture2D(tDiffuse, vUv + off).rgb;
      float m = max(a.z, b.z) * uI;
      if (m > 0.01) { vec3 bl = (texture2D(tDiffuse, vUv + off * 1.6 + vec2(0.003, 0.0)).rgb + texture2D(tDiffuse, vUv + off * 1.6 - vec2(0.0, 0.003)).rgb) * 0.5; col = mix(col, bl, 0.6 * m); }
      float rim = max(smoothstep(0.75, 1.0, length(a.xy)) * a.z, smoothstep(0.75, 1.0, length(b.xy)) * b.z);
      col += rim * 0.06 * uI;
      gl_FragColor = vec4(col, 1.0);
    }`,
};
// Corrección de color (después del tonemapping): balance de blancos, exposición fina, contraste, saturación con
// protección de tonos de piel, tono dividido (sombras/luces), curva S, viñeta, aberración cromática y grano.
const GradeShader = {
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uVig: { value: 0.28 }, uGrain: { value: 0.025 }, uCA: { value: 0.0012 }, uLift: { value: new THREE.Vector3(0, 0, 0) }, uSat: { value: 1.06 },
    uTemp: { value: 0 }, uTint: { value: 0 }, uContrast: { value: 1 }, uGamma: { value: 1 }, uGain: { value: 1 }, uShadow: { value: new THREE.Vector3(0, 0, 0) }, uHigh: { value: new THREE.Vector3(0, 0, 0) }, uS: { value: 0.18 }, uVib: { value: 0 }, uOn: { value: 1 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uTime, uVig, uGrain, uCA, uSat, uTemp, uTint, uContrast, uGamma, uGain, uS, uVib, uOn; uniform vec3 uLift, uShadow, uHigh; varying vec2 vUv;
    float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main(){
      vec2 d = vUv - 0.5; float r2 = dot(d, d);
      vec3 c; c.r = texture2D(tDiffuse, vUv + d * uCA * r2 * 8.0).r; c.g = texture2D(tDiffuse, vUv).g; c.b = texture2D(tDiffuse, vUv - d * uCA * r2 * 8.0).b;
      if (uOn > 0.5) {
        c *= vec3(1.0 + uTemp * 0.1, 1.0 + uTint * 0.06, 1.0 - uTemp * 0.1);     // balance de blancos
        c = pow(max(c * uGain, 0.0), vec3(1.0 / uGamma));
        c = (c - 0.5) * uContrast + 0.5;
        float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
        // Vibrancia: satura más lo poco saturado y cuida la piel
        float mx = max(c.r, max(c.g, c.b)), mn = min(c.r, min(c.g, c.b)), sat = mx - mn;
        float skin = smoothstep(0.08, 0.0, abs((c.r - c.g) - 0.12)) * step(c.b, c.g);
        c = mix(vec3(l), c, uSat + uVib * (1.0 - sat) * (1.0 - skin * 0.7));
        // Tono dividido
        c += uShadow * (1.0 - smoothstep(0.0, 0.55, l)) + uHigh * smoothstep(0.45, 1.0, l);
        c = c + uLift * (1.0 - c);
        c = clamp(c, 0.0, 1.0);
        c = mix(c, c * c * (3.0 - 2.0 * c), uS); // curva S
      }
      c *= 1.0 - uVig * smoothstep(0.12, 0.65, r2 * 1.6);
      c += (hash(vUv * 1000.0 + uTime) - 0.5) * uGrain;
      gl_FragColor = vec4(c, 1.0);
    }`,
};
// Estilos de corrección de color (Ajustes → Gráficos)
export const GRADES = {
  natural: { label: 'Natural', temp: 0, tint: 0, contrast: 1.02, gamma: 1, gain: 1, sat: 1.0, vib: 0.08, shadow: [0, 0, 0], high: [0, 0, 0], s: 0.12, vig: 0.18 },
  cine: { label: 'Cine (cálido y contrastado)', temp: 0.22, tint: 0, contrast: 1.07, gamma: 0.97, gain: 0.97, sat: 0.98, vib: 0.15, shadow: [-0.012, 0.006, 0.022], high: [0.025, 0.012, -0.012], s: 0.2, vig: 0.3 },
  tv: { label: 'Transmisión de TV', temp: -0.05, tint: 0.05, contrast: 1.05, gamma: 1.0, gain: 1.0, sat: 1.1, vib: 0.2, shadow: [0, 0, 0.008], high: [0, 0, 0], s: 0.1, vig: 0.08 },
  vivido: { label: 'Vívido', temp: 0.1, tint: 0, contrast: 1.12, gamma: 0.97, gain: 1.0, sat: 1.18, vib: 0.3, shadow: [0, 0, 0.01], high: [0.01, 0.006, 0], s: 0.22, vig: 0.22 },
  retro: { label: 'Película retro', temp: 0.4, tint: -0.1, contrast: 0.95, gamma: 1.05, gain: 0.98, sat: 0.82, vib: 0, shadow: [0.02, 0.01, 0.03], high: [0.04, 0.02, -0.02], s: 0.25, vig: 0.38 },
  off: { label: 'Sin corrección', off: true },
};

export class PostFX {
  constructor(game) {
    this.game = game; this.enabled = false; this.composer = null;
  }
  setup() {
    const g = this.game, q = g.settings.q, r = g.renderer;
    this.composer?.dispose?.();
    this.enabled = q.bloom;
    if (!this.enabled) { this.composer = null; return; }
    const size = r.getSize(new THREE.Vector2());
    const rt = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: q.antialias ? 4 : 0 });
    const c = (this.composer = new EffectComposer(r, rt));
    c.setPixelRatio(r.getPixelRatio()); c.setSize(size.x, size.y);
    this.render = new RenderPass(g.scene, g.camera); c.addPass(this.render);
    this.gtao = null;
    if (q.shadows >= 2) {
      this.gtao = new GTAOPass(g.scene, g.camera, size.x, size.y); this.gtao.blendIntensity = 0.85; c.addPass(this.gtao);
      // Los efectos transparentes (haces de luz, partículas, destellos) no deben generar oclusión ambiental
      const orig = this.gtao.render.bind(this.gtao);
      let key = null, list = [];
      this.gtao.render = (...a) => {
        if (key !== g.stadium) { key = g.stadium; list = []; g.scene.traverse((o) => { if (o.isSprite || o.isPoints || o.isLine || o.isLineSegments || (o.material && o.material.blending === THREE.AdditiveBlending)) list.push(o); }); }
        const at = g.atmos?.group, v = at?.visible, vis = list.map((o) => o.visible);
        if (at) at.visible = false; for (const o of list) o.visible = false;
        orig(...a);
        if (at) at.visible = v; list.forEach((o, i) => { o.visible = vis[i]; });
      };
    }
    this.bloom = new UnrealBloomPass(new THREE.Vector2(size.x, size.y), 0.35, 0.55, 0.88); c.addPass(this.bloom);
    this.rays = new ShaderPass(GodRaysShader); c.addPass(this.rays);
    this.streak = new ShaderPass(StreakShader); c.addPass(this.streak);
    c.addPass(new OutputPass());
    this.lensRain = new ShaderPass(LensRainShader); c.addPass(this.lensRain);
    this.grade = new ShaderPass(GradeShader); c.addPass(this.grade);
    this.configure();
  }
  configure() {
    if (!this.composer) return;
    const env = this.game.env, night = env.time === 'night', sunset = env.time === 'sunset';
    this.bloom.strength = night ? 0.42 : sunset ? 0.26 : 0.18; this.bloom.threshold = night ? 0.9 : 0.96; this.bloom.radius = night ? 0.55 : 0.45;
    const u = this.grade.uniforms, G = GRADES[this.game.settings.data.colorGrade] || GRADES.cine;
    u.uOn.value = G.off ? 0 : 1;
    if (!G.off) {
      // El estilo elegido más un ajuste automático según la hora y el clima
      const tod = night ? { temp: -0.12, lift: [0.0, 0.008, 0.025] } : sunset ? { temp: 0.18, lift: [0.025, 0.01, 0.0] } : { temp: 0, lift: [-0.03, -0.03, -0.022] }; // de día: negro más profundo (quita el aspecto lechoso)
      u.uTemp.value = G.temp + tod.temp + (env.weather !== 'clear' ? -0.1 : 0); u.uTint.value = G.tint;
      u.uContrast.value = G.contrast * (env.weather === 'rain' ? 0.96 : 1); u.uGamma.value = G.gamma; u.uGain.value = G.gain;
      u.uSat.value = G.sat * (env.weather === 'rain' ? 0.9 : sunset ? 1.06 : 1); u.uVib.value = G.vib;
      u.uShadow.value.set(...G.shadow); u.uHigh.value.set(...G.high); u.uS.value = G.s; u.uVig.value = G.vig; u.uLift.value.set(...tod.lift);
    } else u.uVig.value = 0.1;
  }
  resize(w, h, pr) { if (!this.composer) return; this.composer.setPixelRatio(pr); this.composer.setSize(w, h); this.gtao?.setSize?.(w * pr, h * pr); }
  draw(camera) {
    this.drawScene(camera);
    // Franjas de cine (2.39:1) dibujadas en el propio lienzo: salen en las grabaciones
    const lb = this.letterbox || 0;
    if (lb > 0.01) {
      const r = this.game.renderer, s = r.getSize(new THREE.Vector2()), bar = Math.round(Math.max(0, (s.y - s.x / 2.39) / 2) * lb);
      if (bar > 0) {
        const cc = r.getClearColor(new THREE.Color()), ca = r.getClearAlpha(), ac = r.autoClear;
        r.setScissorTest(true); r.setClearColor(0x000000, 1);
        r.setScissor(0, 0, s.x, bar); r.clear(true, false, false);
        r.setScissor(0, s.y - bar, s.x, bar); r.clear(true, false, false);
        r.setScissorTest(false); r.setClearColor(cc, ca); r.autoClear = ac;
      }
    }
  }
  drawScene(camera) {
    if (!this.composer) { this.game.renderer.render(this.game.scene, camera); return; }
    this.render.camera = camera; if (this.gtao) this.gtao.camera = camera;
    this.grade.uniforms.uTime.value = performance.now() * 0.001 % 100;
    // Rayos de sol: posición del sol en pantalla (solo de día y con el sol delante de la cámara)
    const env = this.game.env, ru = this.rays.uniforms, sd = env.sunDir;
    let want = 0;
    if (this.game.settings.data.volumetric !== false && sd && (env.floodFactor || 0) < 0.6 && env.sun.intensity > 0.5) {
      const p = this._sp || (this._sp = new THREE.Vector3()); p.copy(camera.position).addScaledVector(sd, 1000).project(camera);
      const f = this._fw || (this._fw = new THREE.Vector3()); camera.getWorldDirection(f);
      if (f.dot(sd) > 0.05 && p.z < 1) { ru.uSun.value.set(p.x * 0.5 + 0.5, p.y * 0.5 + 0.5); const edge = Math.max(Math.abs(p.x), Math.abs(p.y)); want = (env.weather === 'clear' ? 0.55 : env.weather === 'cloudy' ? 0.3 : 0.12) * (1 - Math.min(1, Math.max(0, edge - 1) / 0.6)) * (env.time === 'sunset' ? 0.9 : 1); }
    }
    ru.uI.value += (want - ru.uI.value) * 0.15; this.rays.enabled = ru.uI.value > 0.003;
    // Capas (para la comparación tipo FARO): permite apagar cada efecto
    const L = this.layers || {};
    if (L.rays === false) this.rays.enabled = false;
    if (this.bloom) this.bloom.enabled = L.bloom !== false;
    // Destello horizontal: de noche con focos encendidos
    const su = this.streak.uniforms, fx = this.game.settings.data.lensflare !== false;
    su.uI.value = L.streak === false || !fx ? 0 : 0.5 * (env.floodFactor || 0) * (env.nightFactor > 0.3 ? 1 : 0.4); su.uPx.value = 1 / Math.max(1, this.composer.renderTarget1.width); this.streak.enabled = su.uI.value > 0.01;
    // Gotas en la lente: con lluvia, a la intemperie (no bajo techo) y sin estar en un interior
    const lr = this.lensRain.uniforms, p = this.game.player, open = env.weather === 'rain' && this.game.state === 'play' && !(p && this.game.stadium && !this.game.stadium.cfg.open && p.pos.z > 43.5 && p.pos.z < this.game.stadium.gateZ);
    if (L.drops === false) lr.uI.value = 0; else lr.uI.value += ((open ? 1 : 0) - lr.uI.value) * 0.05; lr.uTime.value = performance.now() * 0.001; lr.uAspect.value = camera.aspect || 1.78; this.lensRain.enabled = lr.uI.value > 0.01;
    this.grade.uniforms.uOn.value = L.grade === false ? 0 : (GRADES[this.game.settings.data.colorGrade] || GRADES.cine).off ? 0 : 1;
    if (L.grade === false) { this.grade.uniforms.uVig.value = 0; this.grade.uniforms.uGrain.value = 0; } else if (this._gradeOff) { this.grade.uniforms.uGrain.value = 0.025; this.configure(); }
    this._gradeOff = L.grade === false;
    this.composer.render();
  }
}
