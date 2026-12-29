// Mapa de la Gran Área Metropolitana: todos los estadios y complejos en una sola ciudad, unidos por la Avenida Central.
// Coordenadas «mundo» en metros a lo largo de la avenida (x). El estadio del evento se construye completo en el
// origen y todo lo demás se desplaza (x local = x mundo − desplazamiento del estadio del evento).
export const VENUES = [
  { id: 'fut5', x: -1500, short: 'Fut 5 La Bodega' },
  { id: 'fut7', x: -1150, short: 'Fut 7 El Roble' },
  { id: 'cantera', x: -450, short: 'La Cantera' },
  { id: 'car', x: -100, short: 'Alto Rendimiento' },
  { id: 'llano', x: 250, short: 'El Llano' },
  { id: 'cueva', x: 1100, short: 'La Cueva' },
  { id: 'palmas', x: 1450, short: 'Las Palmas' },
  { id: 'alajuela', x: 1800, short: 'Alajuela' },
  { id: 'irazu', x: 2150, short: 'Irazú' },
  { id: 'cartago', x: 2500, short: 'Cartago' },
  { id: 'fortaleza', x: 2850, short: 'La Fortaleza' },
  { id: 'nacional', x: 3250, short: 'Estadio Nacional' },
];
export const VENUE_X = Object.fromEntries(VENUES.map((v) => [v.id, v.x]));
export const HOME_WX = -800, DOWNTOWN_WX = 650, WX0 = -1760, WX1 = 3460;
export const LOT_HALF = 175; // frente de cada estadio sobre la avenida
// Paradas del bus (la ruta recorre toda la avenida de oeste a este)
export const STOPS_W = [
  { x: -1690, name: 'Desamparados' },
  ...VENUES.map((v) => ({ x: v.x - 48, name: v.short, venue: v.id })),
  { x: HOME_WX + 22, name: 'Barrio Los Ángeles' },
  { x: -620, name: 'Iglesia' },
  { x: 470, name: 'Mercado' },
  { x: DOWNTOWN_WX - 20, name: 'El Centro' },
  { x: 3000, name: 'La Sabana' },
].sort((a, b) => a.x - b.x);
export const world = { shift: 0, id: null };
export function setWorldFor(stadiumId) { world.id = stadiumId; world.shift = VENUE_X[stadiumId] ?? 0; return world.shift; }
export const localX = (wx) => wx - world.shift;
