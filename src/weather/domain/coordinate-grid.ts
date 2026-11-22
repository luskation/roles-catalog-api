import type { GeoPoint } from './forecast';

// 2 casas decimais dão células de cerca de 1,1 km: perto o bastante para a previsão ser a mesma,
// e locais vizinhos passam a dividir a mesma entrada do cache.
const GRID_DECIMALS = 2;
const FACTOR = 10 ** GRID_DECIMALS;

function snap(value: number): number {
  const rounded = Math.round(value * FACTOR) / FACTOR;
  // Math.round(-0.4) dá -0; sem isso, -0.001 e 0.001 cairiam em chaves diferentes.
  return rounded === 0 ? 0 : rounded;
}

export function snapToGrid({ lat, lon }: GeoPoint): GeoPoint {
  return { lat: snap(lat), lon: snap(lon) };
}

// Chave do cache: a coordenada arredondada, sempre com 2 casas ("10.00,20.10").
export function gridKey(point: GeoPoint): string {
  const { lat, lon } = snapToGrid(point);
  return `${lat.toFixed(GRID_DECIMALS)},${lon.toFixed(GRID_DECIMALS)}`;
}
