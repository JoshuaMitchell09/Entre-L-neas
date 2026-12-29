// Mapa de la Gran Área Metropolitana: todos los estadios y complejos en una sola ciudad.
// Dos avenidas paralelas (Avenida Central y Avenida del Sur) unidas por calles que las cruzan, y El Centro al norte.
// Coordenadas «mundo» en metros: x a lo largo de las avenidas, z = posición de la avenida (Central en 0, Sur en −520).
// El estadio del evento se construye completo en el origen; todo lo demás se desplaza alrededor de él.
export const AVENUES = [
  { id: 'central', z: 0, name: 'Avenida Central' },
  { id: 'sur', z: -520, name: 'Avenida del Sur' },
];
export const AVE = Object.fromEntries(AVENUES.map((a) => [a.id, a]));
export const VENUES = [
  { id: 'fut5', ave: 'central', x: -1500, short: 'Fut 5 La Bodega' },
  { id: 'fut7', ave: 'central', x: -1100, short: 'Fut 7 El Roble' },
  { id: 'cantera', ave: 'central', x: -400, short: 'La Cantera' },
  { id: 'llano', ave: 'central', x: 150, short: 'El Llano' },
  { id: 'cueva', ave: 'central', x: 800, short: 'La Cueva' },
  { id: 'nacional', ave: 'central', x: 1500, short: 'Estadio Nacional' },
  { id: 'car', ave: 'sur', x: -1300, short: 'Alto Rendimiento' },
  { id: 'palmas', ave: 'sur', x: -650, short: 'Las Palmas' },
  { id: 'alajuela', ave: 'sur', x: 0, short: 'Alajuela' },
  { id: 'irazu', ave: 'sur', x: 650, short: 'Irazú' },
  { id: 'cartago', ave: 'sur', x: 1300, short: 'Cartago' },
  { id: 'fortaleza', ave: 'sur', x: 1950, short: 'La Fortaleza' },
];
export const VENUE = Object.fromEntries(VENUES.map((v) => [v.id, v]));
export const HOME_WX = -760, DOWNTOWN_WX = 500, WX0 = -1760, WX1 = 2300;
export const LOT_HALF = 175; // frente de cada estadio sobre su avenida
// Calles que unen las dos avenidas (pasan entre los estadios de la Avenida Central); las de los extremos cierran el circuito
export const CONNECTORS = [WX0 + 22, -1300, -720, -125, 475, 1150, 1900, WX1 - 22];
export const CONN_NAMES = ['Calle del Oeste', 'Calle 24', 'Calle de la Iglesia', 'Calle 5', 'Calle del Mercado', 'Calle 11', 'Calle de La Sabana', 'Calle del Este'];
// Paradas del bus (con su avenida)
export const STOPS_W = [
  ...VENUES.map((v) => ({ x: v.x - 48, ave: v.ave, name: v.short, venue: v.id })),
  { x: HOME_WX + 22, ave: 'central', name: 'Barrio Los Ángeles' },
  { x: DOWNTOWN_WX - 20, ave: 'central', name: 'El Centro' },
  { x: -1690, ave: 'central', name: 'Desamparados' },
  { x: 350, ave: 'sur', name: 'Mercado del Sur' },
];
export const world = { shift: 0, id: null, ave: 'central', zShift: 0 };
export function setWorldFor(stadiumId) {
  const v = VENUE[stadiumId] || VENUES[4];
  world.id = stadiumId; world.shift = v.x; world.ave = v.ave; world.zShift = AVE[v.ave].z;
  return world.shift;
}
export const localX = (wx) => wx - world.shift;
// Desplazamiento en z de una avenida respecto de la avenida del estadio del evento (la del evento queda en P + 10)
export const aveDz = (aveId) => AVE[aveId].z - world.zShift;
