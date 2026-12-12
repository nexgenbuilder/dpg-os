import { expect, it } from "vitest";
import { locateSite, viewport, frame, validPoint } from "./crew-map";
const site = {
  id: "1",
  city: "Moraga",
  property_id: "2",
  status: "ACTIVE",
  revision: 0,
  latitude: null,
  longitude: null,
};
it("keeps demo city references distinct from saved site pins", () => {
  expect(locateSite(site)?.exact).toBe(false);
  expect(locateSite({ ...site, city: "Unknown" })).toBeNull();
  expect(locateSite({ ...site, latitude: 37, longitude: -122 })).toEqual({
    lat: 37,
    lon: -122,
    exact: true,
  });
  expect(validPoint({ lat: NaN, lon: -122 })).toBe(false);
  expect(validPoint({ lat: 0, lon: 0 })).toBe(false);
});
it("fits project pins at mobile and desktop widths and reverses pointer coordinates", () => {
  const points = [
    "Lafayette",
    "Alamo",
    "Orinda",
    "Danville",
    "Pleasanton",
    "Moraga",
    "San Ramon",
    "Walnut Creek",
  ].map((city) => locateSite({ ...site, city })!);
  for (const width of [216, 360, 900]) {
    const { zoom, center } = frame(points, width, 320);
    const v = viewport(center, zoom, width, 320);
    for (const p of points) {
      const { left, top } = v.position(p);
      expect(left).toBeGreaterThan(25);
      expect(left).toBeLessThan(width - 25);
      expect(top).toBeGreaterThan(35);
      expect(top).toBeLessThan(285);
      expect(v.at(left, top).lat).toBeCloseTo(p.lat, 7);
      expect(v.at(left, top).lon).toBeCloseTo(p.lon, 7);
    }
    for (const tile of v.tiles) {
      expect(tile.url).toMatch(/^https:\/\/tile\.openstreetmap\.org\/\d+\/\d+\/\d+\.png$/);
      expect(tile.left).toBeLessThan(width);
      expect(tile.left).toBeGreaterThan(-256);
      expect(tile.top).toBeLessThan(320);
      expect(tile.top).toBeGreaterThan(-256);
    }
  }
});
