import { PALETTE } from '@wehdathub/shared';
import { stageColor, themeFor } from '../src/theme';

// The app's charts use the web's named colours (domain/designTokens.js via tokens.ts), not hand-copied greens.
test.each(['light', 'dark'] as const)('%s charts read the shared chart and stage colours', (scheme) => {
  const { chart, colors } = themeFor(scheme);
  const p = PALETTE[scheme];
  expect(chart.trend).toBe(p['chart-1']);
  expect(chart.prior).toBe(p['chart-3']);
  expect(chart.series.slice(0, 4)).toEqual([p['chart-1'], p['chart-2'], p['chart-3'], p['chart-4']]);
  expect(colors.chartBar).toBe(p['chart-1']);
  expect(stageColor(chart, 'viewing')).toBe(p['stage-viewing']);
  expect(stageColor(chart, 'future_opportunity')).toBe(p['stage-future']);
  expect(stageColor(chart, 'won')).toBe(p['chart-1']);
  expect(stageColor(chart, 'Facebook')).toBeUndefined();
});
