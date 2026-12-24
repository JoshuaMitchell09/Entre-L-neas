import { clamp } from '../core/MathUtil.js';
import { TIERS, tierOf } from './Tiers.js';

/*
 * Capa narrativa del modo historia (inspirada en los modos carrera de los juegos deportivos y en los juegos de fotografía):
 *  - Portadas: tu mejor foto abre la publicación de la etapa con un titular generado.
 *  - Rival: Esteban Mora, otro fotógrafo que va subiendo al mismo tiempo que vos. Cada cobertura es un duelo.
 *  - Premios: «Foto del mes» cada tres coberturas y la «Foto del año» en el epílogo.
 *  - Crítica del evaluador de la etapa (mentor) y una línea de tiempo con los hitos de tu carrera.
 */
export const PUBLICATIONS = [
  { name: 'LENTE', sub: 'Lo más visto en el barrio', color: '#0f5132', paper: false },
  { name: 'Semillero', sub: 'Boletín de las ligas menores', color: '#4a2370', paper: true },
  { name: 'El Barrio Deportivo', sub: 'La Segunda División como es', color: '#1b4fa0', paper: true },
  { name: 'ASCENSO TOTAL', sub: 'La revista del fútbol tico', color: '#c8102e', paper: true },
  { name: 'ASCENSO TOTAL', sub: 'Edición especial · Copa Centroamericana', color: '#b0205c', paper: true },
  { name: 'EL MARCADOR', sub: 'Edición nacional', color: '#14213d', paper: true },
];
export const RIVAL = { id: 'esteban', name: 'Esteban Mora' };

const pick = (a) => a[Math.floor(Math.random() * a.length)];
const HEAD = {
  gol: ['¡GOLAZO! {h} celebra en {st}', '{h} rompe el cero', 'El grito de gol que hizo temblar {st}', 'Un gol para la historia de {h}'],
  celebracion: ['La fiesta es de {h}', 'Puños al cielo en {st}', 'Así se festeja en {city}', '{h} desata la locura'],
  atajada: ['El muro de {h}', 'Manos de seda: la atajada de la noche', '¡No pasa nada! El portero salva a {h}', 'Vuelo imposible en {st}'],
  remate: ['Disparo y suspenso en {st}', '{h} buscó el arco hasta el final', 'El remate que pudo cambiarlo todo'],
  disputa: ['Duelo sin tregua: {h} vs {a}', 'Garra y sudor en {st}', 'Choque de titanes en {city}'],
  entrada: ['Partido caliente en {st}', 'Nadie dio un balón por perdido', 'Fútbol de fricción: {h} vs {a}'],
  regate: ['La gambeta que levantó a {st}', 'Talento puro en {city}', 'Magia en los pies de {h}'],
  publico: ['{city} se vistió de fiesta', 'Una afición que no se cansa', 'Las gradas de {st}, protagonistas'],
  final: ['¡CAMPEONES! {h} toca el cielo', 'Noche de final en {st}', 'La copa se queda en {city}'],
  _: ['{h} y {a} regalaron un partidazo', 'Noche de fútbol en {st}', 'Lo mejor de {h} vs {a}'],
};

export function freshArc() { return { rival: { w: 0, l: 0, met: false, last: null }, covers: [], awards: [], timeline: [], sinceAward: 0, firsts: {} }; }

export class StoryArc {
  constructor(career) { this.c = career; }
  get a() { return (this.c.arc ||= freshArc()); }
  mark(icon, text, extra = {}) { this.a.timeline.unshift({ icon, text, day: this.c.day, at: Date.now(), ...extra }); if (this.a.timeline.length > 60) this.a.timeline.length = 60; }
  first(key, icon, text) { if (this.a.firsts[key]) return false; this.a.firsts[key] = true; this.mark(icon, text); return true; }
  headline(photo, ev) {
    const g = this.c.game, tags = photo?.eval?.tags || [];
    const key = ev?.final && tags.some((t) => t === 'gol' || t === 'celebracion') ? 'final' : ['gol', 'celebracion', 'atajada', 'regate', 'remate', 'disputa', 'entrada', 'publico'].find((t) => tags.includes(t)) || '_';
    const st = g.stadium?.cfg || {};
    return pick(HEAD[key]).replaceAll('{h}', g.teamName(ev?.home) || 'El local').replaceAll('{a}', g.teamName(ev?.away) || 'la visita').replaceAll('{st}', st.name ? (/^(Estadio|Complejo|Centro|Fut)/.test(st.name) ? 'el ' + st.name : st.name) : 'el estadio').replaceAll('{city}', st.city || 'la ciudad');
  }
  // Se llama al liquidar una entrega. Devuelve lo que se muestra en la pantalla de resultados.
  afterSettle(photos, scores, ev, res) {
    const c = this.c, g = c.game, t = tierOf(ev), T = TIERS[t], pub = PUBLICATIONS[t], out = { tier: t };
    const name = g.playerName || 'Fotógrafo';
    if (!photos.length) return out;
    let bi = 0; scores.forEach((s, i) => { if (s > scores[bi]) bi = i; });
    const best = photos[bi], bs = scores[bi];
    this.first('first', '📷', `Primera cobertura: ${c.currentEventName()}`);
    if (bs >= 80) this.first('80', '⭐', `Primera foto de 80 o más (${bs}/100)`);
    if (bs >= 90) this.first('90', '🏆', `Primera foto de 90 o más (${bs}/100)`);
    // --- Portada / publicación destacada ---
    const need = 56 + t * 3;
    if (bs >= need) {
      const head = this.headline(best, ev);
      out.cover = { pub, head, photo: best, score: bs, sub: `${g.teamName(ev.home)} vs ${g.teamName(ev.away)} · Foto: ${name}` };
      this.a.covers.unshift({ pub: pub.name, head, score: bs, event: c.currentEventName(), day: c.day, photoId: best.id, tier: t });
      if (this.a.covers.length > 40) this.a.covers.length = 40;
      c.stats.covers = (c.stats.covers || 0) + 1;
      if (!this.first('cover' + t, pub.paper ? '📰' : '🔥', pub.paper ? `Tu primera portada en ${pub.name}: «${head}»` : `Tu foto fue lo más visto de Lente: «${head}»`)) this.mark('📰', `Portada en ${pub.name}: «${head}»`);
      res.lines.push([pub.paper ? `Portada en ${pub.name}` : 'Lo más visto en Lente', 2]); res.rep += 2; c.reputation = clamp(c.reputation + 2, 0, 100); res.newRep = c.reputation;
    }
    // --- Duelo con el rival (desde las ligas menores) ---
    if (t >= 1) {
      const r = this.a.rival;
      const rs = Math.round(clamp(53 + t * 5 + (Math.random() * 22 - 9) + Math.min(8, (r.w - r.l) * 1.5), 35, 96));
      const win = bs > rs; win ? r.w++ : r.l++; r.last = { you: bs, him: rs, win };
      out.duel = { you: bs, him: rs, win, w: r.w, l: r.l };
      const ph = g.phone;
      if (!r.met) {
        r.met = true; this.mark('🤝', `Conociste a ${RIVAL.name}, otro fotógrafo que viene subiendo como vos`);
        ph?.receive(RIVAL.id, `Hola, ${name}. Soy Esteban, el del chaleco gris que estaba en la otra esquina. Vi tus fotos… nada mal. Pero la próxima la portada es mía 😉`);
      } else if (win) ph?.receive(RIVAL.id, pick([`Ok, ok… hoy ganaste vos (${bs} contra mi ${rs}). Disfrutalo, que no se repite.`, `Tu foto de hoy me dolió. Bien jugada.`, `Me robaste la portada. Ya vas a ver la próxima.`]));
      else ph?.receive(RIVAL.id, pick([`Hoy la mía fue mejor (${rs} contra ${bs}) 📸 Suerte para la próxima.`, `¿Viste mi foto? Así se cubre un partido, ${name} 😎`, `Te faltó un pelito. La próxima tal vez.`]));
      if (r.w === 3 && r.l <= r.w) this.first('rival3', '🥊', `Le ganaste tres duelos a ${RIVAL.name}`);
      if (t >= 5 && !this.a.firsts.rivalPeace) { this.first('rivalPeace', '🫱🏽‍🫲🏾', `${RIVAL.name} te felicitó: «Llegamos los dos a la Sele»`); ph?.receive(RIVAL.id, `Quién diría, ${name}: los dos en el Nacional. Fuimos rivales todo el camino, pero aprendí mucho de vos. Nos vemos detrás de la portería 🇨🇷`); }
    }
    // --- Foto del mes (cada tres coberturas, desde que hay publicación) ---
    this.a.sinceAward++;
    if (this.a.sinceAward >= 3) {
      this.a.sinceAward = 0;
      const recent = this.a.covers.filter((x) => c.day - x.day <= 3).sort((x, y) => y.score - x.score)[0];
      if (recent && recent.score >= 72) {
        const prize = Math.round(20000 * Math.max(0.3, T.pay));
        c.money += prize; res.money += prize; c.reputation = clamp(c.reputation + 3, 0, 100); res.rep += 3; res.newRep = c.reputation;
        this.a.awards.unshift({ kind: 'mes', head: recent.head, score: recent.score, day: c.day, prize });
        out.award = { title: 'FOTO DEL MES', head: recent.head, score: recent.score, prize };
        res.lines.push(['Premio «Foto del mes»', 3]);
        this.mark('🏅', `Premio «Foto del mes»: «${recent.head}» (${recent.score}/100)`);
      }
    }
    // --- Crítica del evaluador (mentor de la etapa) ---
    const avg = scores.reduce((x, y) => x + y, 0) / scores.length, weak = scores.filter((s) => s < 45).length;
    const fit = ev.assignment && photos.some((p, i) => scores[i] >= 50 && (p.eval.tags || []).some((x) => ev.assignment.tags.includes(x)));
    let q;
    if (bs >= 85) q = pick(['Esa foto es de las que se enmarcan. Así se trabaja.', 'Me quedé viendo tu mejor foto un buen rato. Excelente.', 'Con fotos así vas a llegar lejos, en serio.']);
    else if (!fit) q = `Te faltó lo que pedí: «${ev.assignment?.title}». Primero el encargo, después lo demás.`;
    else if (weak >= 3) q = 'Mandaste muchas fotos flojas. Mejor menos y buenas: elegí con más cuidado antes de entregar.';
    else if (photos.length < 4) q = 'Pocas fotos. Necesito variedad: acción, celebración, ambiente y los porteros.';
    else if (avg < 60) q = 'Vas bien, pero cuidá la velocidad de obturación y el enfoque: varias salieron movidas.';
    else q = pick(['Buen trabajo, constante. Ahora buscá la foto que nadie más tenga.', 'Entrega sólida. Anticipá la jugada: el gol se fotografía antes de que pase.', 'Bien. La próxima probá otro ángulo: detrás de la portería o desde abajo.']);
    out.critique = { who: T.evaluator.who, role: T.evaluator.role, color: T.evaluator.color, initials: T.evaluator.initials, text: q };
    return out;
  }
  bestCover() { return this.a.covers.slice().sort((x, y) => y.score - x.score)[0] || null; }
}
