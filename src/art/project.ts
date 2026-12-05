/** The world map's drawing space: an equirectangular sheet from 75°N at the top to 60°S at the bottom. */
export const MAP_W = 1200
export const MAP_H = 600
export const LAT_TOP = 75
export const LAT_BOTTOM = -60

/** Where a place lands on the map, in viewBox units. Latitudes off the sheet stick to its edge. */
export function project(lat: number, lon: number): { x: number; y: number } {
  const inside = Math.min(LAT_TOP, Math.max(LAT_BOTTOM, lat))
  return { x: ((lon + 180) * MAP_W) / 360, y: ((LAT_TOP - inside) * MAP_H) / (LAT_TOP - LAT_BOTTOM) }
}
