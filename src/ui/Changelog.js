import { h } from './dom.js';

// Notas de la versión: se muestran al abrir el juego cuando hay una versión nueva (y desde «Novedades» en el menú).
export const VERSION = '0.15.0';
export const AUTHOR = 'MitchellsVisuals';
export const COPYRIGHT = `© ${new Date().getFullYear()} ${AUTHOR}. Todos los derechos reservados.`;

export const CHANGELOG = {
  date: 'Diciembre 2026',
  news: [
    ['🛣️', 'La ciudad ya no es una línea recta', 'Ahora hay dos avenidas paralelas, la Avenida Central y la Avenida del Sur, unidas por ocho calles que las cruzan. Los estadios están repartidos entre las dos: para llegar a Alajuela, Irazú o Cartago hay que doblar y bajar al sur.'],
    ['🚌', 'Rutas por toda la ciudad', 'El bus da la vuelta completa por las dos avenidas y para en cada estadio. El taxi y el Uber te buscan donde estés y te llevan por las calles hasta el estadio, y el GPS marca cada giro.'],
    ['🗺️', 'Una sola ciudad', 'Todos los estadios y los complejos de fut 5 y fut 7 están en el mismo mapa, a lo largo de la Avenida Central (más de 5 km): de Desamparados a La Sabana, pasando por tu barrio, El Centro y cada estadio. Los que no tienen partido se ven desde la calle con sus luces encendidas de noche.'],
    ['🧭', 'GPS', 'Al manejar, en el bus o en taxi/Uber aparece un mapa que gira con el rumbo, con la ruta hasta el estadio, las indicaciones de giro, la distancia y el tiempo. A pie lo abrís con G.'],
    ['🚶', 'Ciudad viva', 'Peatones en las aceras por toda la avenida, mucho más tráfico, gente en el centro comercial y en el parque. El bus recorre toda la ciudad y para en cada estadio.'],
    ['⚡', 'Más fluido', 'Lo que está lejos no se dibuja (la niebla ya lo tapa), los letreros comparten una sola textura y los bloques de la ciudad se agrupan para gastar menos.'],
    ['🏙️', 'El Centro', 'La ciudad ya no es una sola avenida: calles transversales, la Calle Central, cuadras con edificios altos (oficinas, apartamentos, hotel), parqueos públicos y el Parque Central con fuente y kiosko.'],
    ['🚪', 'Edificios que se recorren', 'Entrá al Centro Comercial Plaza del Este, al lobby del Hotel Gran Sabana y a la Torre Ascenso Total.'],
    ['🙂', 'Personajes nuevos', 'Más volumen en el cuerpo, cara definida (ojos con iris, cejas, nariz y labios), pelo que sigue la forma de la cabeza y articulaciones que se doblan suaves. Caminan moviendo la cadera y los hombros, y al estar parados cambian el peso de pie y miran alrededor.'],
    ['⚽', 'Complejo de fut 7 de barrio', 'Portón en la tapia, parqueo de piedra suelta y las canchas de fut 7 y fut 5 al frente, con soda, baños y graderías de cemento.'],
    ['⏭️', 'Saltarse el inicio', 'Al crear la carrera podés empezar desde las mejengas, en la Segunda División o directo en la Primera.'],
    ['🎞️', 'Capas de efectos', 'Ajustes → Gráficos → Comparar capas: el mismo instante en franjas, de la base al color de cine. Además: gotas de lluvia en la lente, destello horizontal en los focos y lluvia que se ilumina en los haces de luz.'],
    ['🔦', 'Luz volumétrica', 'Los focos del estadio y los faroles de la calle proyectan haces de luz con neblina y polvo que se mueve. Con lluvia o nublado los haces se ven más densos. De día, rayos de sol cuando mirás hacia el sol.'],
    ['✨', 'Brillo y destellos', 'Halos en los faroles y destellos de lente (sol y torres de focos), como en una cámara de verdad.'],
    ['💧', 'Reflejos', 'Con lluvia el asfalto, las aceras y el concreto se mojan: charcos que reflejan el cielo y reflejos alargados de cada farol en el piso.'],
    ['🧱', 'Texturas PBR', 'Concreto, asfalto, aceras, paredes, ladrillo, cerámica, zinc y madera ahora tienen relieve y rugosidad: el brillo coincide con las grietas, juntas y poros.'],
    ['🎨', 'Corrección de color', 'Elegí el estilo en Ajustes → Gráficos: Natural, Cine, Transmisión de TV, Vívido o Película retro. Se ajusta solo según la hora y el clima.'],
    ['🎊', 'Efectos procedurales', 'Papelitos que caen de la gradería en los goles de partidos grandes, polillas alrededor de los faroles, salpicaduras de lluvia en el piso y polvo en los haces de luz.'],
    ['🌿', 'Gráficos más realistas', 'Césped con franjas de corte que cambian según el ángulo (como en la tele), manchas y desgaste en las áreas, cielo azul más profundo, cordillera con relieve, cielo nocturno con estrellas, destellos de focos más limpios y público con ropa más variada.'],
    ['📰', 'Portadas con tu foto', 'Tu mejor foto abre la publicación de tu etapa (Lente, Semillero, El Barrio Deportivo, Ascenso Total, El Marcador) con un titular propio.'],
    ['🎯', 'Rival: Esteban Mora', 'Otro fotógrafo que sube al mismo tiempo que vos. Cada cobertura es un duelo, y te escribe al celular cuando gana… o cuando pierde.'],
    ['🏅', 'Premios', '«Foto del mes» cada tres coberturas y la «Foto del año» al final de la historia.'],
    ['📖', 'Tu historia', 'Línea de tiempo con los momentos de tu carrera, tus portadas, premios y el marcador contra tu rival. Y el evaluador de cada etapa te deja una crítica después de cada entrega.'],
    ['📖', 'Modo historia por etapas', 'Empezás tomándole fotos a tus amigos en el fut 7 y el fut 5, escribís correos desde el celular a ligas menores, la Segunda y Ascenso Total, y subís hasta la Selección Nacional. Con capítulos que cuentan el camino del fotógrafo.'],
    ['⚽', 'Fut 5 y fut 7', 'Complejos con canchas sintéticas cercadas con malla y partidos de 5 y 7 por lado.'],
    ['🇨🇷', 'Estadio Nacional y la Selección', 'El último paso de la carrera: cubrir a Costa Rica en eliminatorias.'],
    ['📧', 'Correo en el celular', 'Mandá tu portafolio y esperá la respuesta: a veces es sí y a veces es no.'],
    ['🎵', 'Música y ambiente de estadio', 'Música de inicio nueva y grabaciones reales de la afición: cánticos, festejo de gol, aplausos y el «uuuh» del público. Sonidos de afición de Gregor Quendel (CC BY 4.0).'],
    ['🏟️', 'Segunda División', 'Todos los partidos en el Estadio El Llano: gradería techada a la calle, sintética rayada y postes de luz.'],
    ['⚽', 'Ligas menores', 'Partidos U-17 y U-15 en los complejos La Cantera y Centro de Alto Rendimiento Rojinegro, con canchas de entrenamiento alrededor.'],
    ['📷', 'Segunda cámara', 'Llevá dos cuerpos con lentes distintos y cambiá al instante con T (o L3 en el visor).'],
    ['💰', 'Vender equipo', 'La tienda te compra el equipo que ya no usás a cerca de la mitad de su precio.'],
    ['🎮', 'Menú nuevo', 'Menú principal estilo consola con una cámara réflex 3D sobre el césped del estadio de noche.'],
    ['🏆', 'Copa Centroamericana', 'Acreditación especial de la copa y rivales de toda la región.'],
    ['⭐', 'Fotógrafo oficial', 'Cuando el fotógrafo del club se enferma: acceso a vestuarios, palco VIP y todo el estadio.'],
    ['🅿️', 'Parqueo de prensa', 'Parqueo con aguja para los fotógrafos; la acreditación se recoge adentro.'],
    ['📱', 'Grabar con el celular', 'Videos en horizontal o vertical para presentar tus mejores tomas.'],
  ],
  fixes: [
    'Los partidos ahora tienen solo el árbitro central: se quitaron los asistentes de línea y el fuera de juego.',
    'Se quitaron unos rectángulos grises que aparecían junto a los focos con la calidad Alta (sombreado ambiental).',
    'Los partidos con lluvia ya no muestran un reflejo blanco gigante en el centro de la cancha.',
    'El cielo de día ya no se ve blanco lechoso y las montañas ya no son siluetas planas.',
    'De noche las montañas y las casas lejanas ya no aparecen iluminadas como si fuera de día.',
    'Los destellos de los focos ya no tapan las graderías con un halo gigante.',
    'La memoria de video ya no crece en cada partido: se liberan jugadores, texturas, materiales y esqueletos al cambiar de nivel (antes quedaban ~100 texturas por partido).',
    'Rendimiento: el público usa casi la mitad de triángulos y solo 3 luces puntuales siguen al jugador (antes 11 a la vez).',
    'Los NPC lejanos se animan con menos frecuencia y la pantalla de la cámara no se dibuja con el juego en pausa.',
    'En el modo arcade, un partido anterior ya no puede cerrar antes de tiempo el partido actual.',
    'Salir al menú a mitad de una escena (preparación, seguridad, dron) ya no deja al jugador bloqueado en el siguiente evento.',
    'La entrada de la zona de comidas ahora tiene puerta corrediza de vidrio.',
    'En La Cantera y el Centro de Alto Rendimiento el letrero ya no tapa la puerta.',
    'La foto del carnet ya no se pide al recoger la acreditación (va al crear la carrera) y el botón de guardar la acreditación siempre se ve.',
    'La zona de comidas ya no está en el pasillo de prensa: tiene entrada general desde la calle para el público.',
    'Se quitaron unas franjas amarillas que flotaban en la salida del túnel de prensa.',
    'Las puertas de entrada de Alajuela y Cartago ya no están bloqueadas.',
    'Los focos nocturnos ya no quedan tapados por los techos.',
    'Ya no aparecen casas ni árboles en medio de la avenida.',
    'El carro ya no se sale solo justo después de subirse.',
    'El palco VIP ya no deja caer al jugador a través del piso.',
    'Un carro parqueado ya no bloquea la entrada del parqueo de prensa.',
    'Las fotos publicadas en Lente ya no se ven apelotonadas.',
    'Se quitó el texto «null» que aparecía en la barra de pausa.',
  ],
};

const SEEN_KEY = 'entrelineas.changelog.seen';
export function changelogSeen() { try { return localStorage.getItem(SEEN_KEY) === VERSION; } catch { return false; } }
function markSeen() { try { localStorage.setItem(SEEN_KEY, VERSION); } catch { /* sin almacenamiento */ } }

// Capa encima de cualquier pantalla (no reemplaza el menú)
export function showChangelog(ui) {
  if (ui.root.querySelector('.changelog-layer')) return;
  const layer = h('div', { class: 'screen changelog-layer', style: { zIndex: 40 } });
  const close = () => { markSeen(); layer.remove(); document.removeEventListener('keydown', onKey, true); };
  const onKey = (e) => { if (['Escape', 'Enter'].includes(e.code)) { e.preventDefault(); e.stopImmediatePropagation(); close(); } };
  document.addEventListener('keydown', onKey, true);
  const C = CHANGELOG;
  layer.append(h('div', { class: 'panel changelog' },
    h('div', { class: 'cl-head' },
      h('div', {}, h('div', { class: 'cl-kicker' }, `VERSIÓN ${VERSION} · ${C.date}`), h('div', { class: 'cl-title' }, 'Novedades y arreglos')),
      h('button', { class: 'cl-x', title: 'Cerrar', onclick: close }, '✕')),
    h('div', { class: 'cl-body' },
      h('div', {}, h('div', { class: 'cl-sec' }, '✨ Nuevo en el juego'),
        h('div', { class: 'cl-news' }, ...C.news.map(([ic, t, d]) => h('div', { class: 'cl-item' }, h('div', { class: 'ic' }, ic), h('div', {}, h('b', {}, t), h('div', { class: 'muted' }, d)))))),
      h('div', {}, h('div', { class: 'cl-sec' }, '🛠️ Errores arreglados'),
        h('ul', { class: 'cl-fixes' }, ...C.fixes.map((f) => h('li', {}, f))))),
    h('div', { class: 'cl-foot' },
      h('div', { class: 'cl-author' }, h('div', { class: 'muted', style: { fontSize: '11px', letterSpacing: '2px' } }, 'UN JUEGO DE'), h('div', { class: 'name' }, AUTHOR), h('div', { class: 'muted', style: { fontSize: '12px' } }, COPYRIGHT)),
      h('button', { class: 'btn primary', onclick: close }, '¡A jugar!'))));
  ui.root.appendChild(layer);
  setTimeout(() => layer.querySelector('.btn.primary')?.focus(), 50);
}
