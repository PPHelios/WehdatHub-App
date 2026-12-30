import { mapHtml } from '../src/mapHtml';
import { API_BASE_URL } from '../src/config';

test('the map loads Leaflet from the server, not a public CDN', () => {
  const html = mapHtml('https://tiles.example/x.pmtiles', 'en');
  expect(html).not.toMatch(/jsdelivr|unpkg/);
  for (const f of ['leaflet.css', 'leaflet.js', 'protomaps-leaflet.js']) expect(html).toContain(`${API_BASE_URL}/app/static/${f}`);
});

test('the map clusters nearby pins when zoomed out and re-renders on zoomend', () => {
  const html = mapHtml('https://tiles.example/x.pmtiles', 'ar');
  expect(html).toContain('renderPins');
  expect(html).toContain("map.on('zoomend moveend',renderPins)");
  expect(html).toContain('pin cluster');
});
