import { h } from './dom.js';
import { CHAPTERS, EPILOGUE } from '../career/Tiers.js';

// Pantalla de capítulo del modo historia (narrativa del camino del fotógrafo).
export function showChapter(ui, n) {
  const C = n === 'epilogo' ? EPILOGUE : CHAPTERS.find((c) => c.n === n);
  if (!C) return Promise.resolve();
  return new Promise((res) => {
    const layer = h('div', { class: 'screen chapter-layer', style: { zIndex: 45 } });
    const close = () => { document.removeEventListener('keydown', onKey, true); layer.classList.add('out'); setTimeout(() => { layer.remove(); res(); }, 350); };
    const onKey = (e) => { if (['Enter', 'Space', 'Escape'].includes(e.code)) { e.preventDefault(); e.stopImmediatePropagation(); close(); } };
    document.addEventListener('keydown', onKey, true);
    const g = ui.game, name = g.playerName && g.playerName !== 'Fotógrafo' ? g.playerName : null;
    layer.append(h('div', { class: 'chapter' },
      h('div', { class: 'ch-img' }, C.img),
      h('div', { class: 'ch-kicker' }, C.kicker), h('div', { class: 'ch-title' }, C.title),
      h('div', { class: 'ch-text' }, ...C.text.map((t) => h('p', {}, t)), ...(() => { const ar = g.career?.arc, b = n === 'epilogo' && g.career?.storyArc?.bestCover(); if (!ar) return [];
        const r = ar.rival || {}; const x = [];
        if (b) x.push(h('p', {}, h('b', {}, `🏆 Foto del año: «${b.head}» (${b.score}/100), publicada en ${b.pub}.`)));
        if (n === 'epilogo') x.push(h('p', { class: 'muted' }, `${ar.covers.length} portadas · ${ar.awards.length} premios · ${r.w || 0}–${r.l || 0} contra Esteban Mora.`));
        else if (n >= 3 && (r.w || r.l)) x.push(h('p', { class: 'muted' }, `Tu duelo con Esteban Mora va ${r.w}–${r.l}.`));
        return x; })()),
      h('div', { class: 'ch-goal' }, h('b', {}, '🎯 Objetivo: '), C.goal),
      h('button', { class: 'btn primary', onclick: close }, name && n === 1 ? `Empezar, ${name} →` : 'Continuar →')));
    ui.root.appendChild(layer);
    g.audio?.ui?.('mission');
    setTimeout(() => layer.querySelector('.btn.primary')?.focus(), 60);
  });
}
