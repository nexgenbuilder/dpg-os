import type { Database } from "./release-schema";
export type Site = Database["public"]["Views"]["crew_map_sites"]["Row"];
export type Point = { lat: number; lon: number };
// Approximate municipal references for the eight East Bay rehearsal projects.
// Public coordinates from the respective California city pages on Wikipedia.
const cities = new Map<string, [number, number]>([
  ["Alamo", [37.85028, -122.03222]],
  ["Danville", [37.82167, -122]],
  ["Lafayette", [37.88583, -122.11806]],
  ["Moraga", [37.835, -122.12972]],
  ["Orinda", [37.88278, -122.17972]],
  ["Pleasanton", [37.6625, -121.87472]],
  ["San Ramon", [37.78, -121.97806]],
  ["Walnut Creek", [37.90639, -122.065]],
]);
export function validPoint(p: Point) {
  return p.lat >= 36 && p.lat <= 39 && p.lon >= -124 && p.lon <= -120;
}
export function locateSite(s: Site) {
  if (s.latitude !== null && s.longitude !== null) {
    const point = { lat: s.latitude, lon: s.longitude };
    return validPoint(point) ? { ...point, exact: true } : null;
  }
  const center = cities.get(s.city?.trim() ?? "");
  return center ? { lat: center[0], lon: center[1], exact: false } : null;
}
export function projectPoint(p: Point, z: number) {
  const scale = 256 * 2 ** z;
  return {
    x: ((p.lon + 180) / 360) * scale,
    y: ((1 - Math.asinh(Math.tan((p.lat * Math.PI) / 180)) / Math.PI) * scale) / 2,
  };
}
export function unproject(x: number, y: number, z: number) {
  const scale = 256 * 2 ** z;
  return {
    lat: (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / scale))) * 180) / Math.PI,
    lon: (x / scale) * 360 - 180,
  };
}
export function viewport(center: Point, zoom: number, width: number, height: number) {
  const c = projectPoint(center, zoom),
    left = c.x - width / 2,
    top = c.y - height / 2;
  const tiles = [];
  for (let x = Math.floor(left / 256); x * 256 < left + width; x++)
    for (let y = Math.floor(top / 256); y * 256 < top + height; y++)
      tiles.push({
        url: "https://tile.openstreetmap.org/" + zoom + "/" + x + "/" + y + ".png",
        left: x * 256 - left,
        top: y * 256 - top,
      });
  return {
    tiles,
    at: (x: number, y: number) => unproject(x + left, y + top, zoom),
    position: (p: Point) => {
      const pixel = projectPoint(p, zoom);
      return { left: pixel.x - left, top: pixel.y - top };
    },
  };
}
export function frame(points: Point[], width: number, height: number) {
  if (!points.length) return { center: { lat: 37.8, lon: -122 }, zoom: 10 };
  const xs = points.map((p) => projectPoint(p, 0).x),
    ys = points.map((p) => projectPoint(p, 0).y);
  const minX = Math.min(...xs),
    maxX = Math.max(...xs),
    minY = Math.min(...ys),
    maxY = Math.max(...ys);
  let zoom = 14;
  while (
    zoom > 5 &&
    ((maxX - minX) * 2 ** zoom > width - 60 || (maxY - minY) * 2 ** zoom > height - 80)
  )
    zoom--;
  return { center: unproject((minX + maxX) / 2, (minY + maxY) / 2, 0), zoom };
}
