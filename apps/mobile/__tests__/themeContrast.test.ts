import { themeFor, type Scheme } from '../src/theme';

// WCAG 2.x contrast. Text needs 4.5:1 (AA); the colours used as icons or outlines need 3:1 (non-text).
function channel(v: number) {
  const x = v / 255;
  return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4);
}
function luminance(hex: string) {
  const h = hex.replace('#', '');
  const [r, g, b] = [0, 2, 4].map((i) => channel(parseInt(h.slice(i, i + 2), 16)));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export function contrast(a: string, b: string) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

// Text colours on every surface the screens draw text on. Pairs are read from the theme, so a token change shows here.
const TEXT_ON_SURFACES: [keyof ReturnType<typeof themeFor>['colors'], (keyof ReturnType<typeof themeFor>['colors'])[]][] = [
  ['text', ['bg', 'card', 'cardSubtle', 'field', 'primarySoft', 'okSoft', 'warnSoft', 'badSoft']],
  ['muted', ['bg', 'card', 'cardSubtle', 'field', 'primarySoft', 'okSoft', 'warnSoft', 'badSoft']],
  ['primaryText', ['bg', 'card', 'cardSubtle', 'field', 'primarySoft', 'warnSoft', 'badSoft']],
  ['accentText', ['bg', 'card', 'cardSubtle', 'field', 'primarySoft', 'warnSoft', 'badSoft']],
  ['danger', ['bg', 'card', 'cardSubtle', 'field', 'warnSoft', 'badSoft']],
  ['warnInk', ['bg', 'card', 'cardSubtle', 'warnSoft']],
  ['badInk', ['bg', 'card', 'cardSubtle', 'badSoft']],
  ['okInk', ['bg', 'card', 'cardSubtle', 'okSoft', 'primarySoft']],
  ['primaryInk', ['bg', 'card', 'cardSubtle', 'primarySoft', 'okSoft']],
  ['accentInk', ['bg', 'card', 'cardSubtle', 'primarySoft']],
];

// Text drawn on a filled colour (buttons, badges, the hero card).
const TEXT_ON_FILLS: [keyof ReturnType<typeof themeFor>['colors'], keyof ReturnType<typeof themeFor>['colors']][] = [
  ['onPrimary', 'primary'],
  ['onAccent', 'accent'],
  ['onOk', 'ok'],
  ['onWarn', 'warn'],
  ['onDanger', 'danger'],
  ['onInverse', 'inverse'],
];

// Icons and state colours that must stand out from their surface (3:1).
const NON_TEXT: [keyof ReturnType<typeof themeFor>['colors'], keyof ReturnType<typeof themeFor>['colors']][] = [
  // Action outlines must be visible on the page, on cards and against their own fill.
  ['primaryText', 'bg'], ['primaryText', 'card'], ['primaryText', 'primarySoft'],
  ['muted', 'bg'], ['muted', 'card'], ['muted', 'cardSubtle'],
  ['warnInk', 'bg'], ['warnInk', 'card'], ['warnInk', 'warnSoft'],
  ['badInk', 'bg'], ['badInk', 'card'], ['badInk', 'badSoft'],
  ['creditOk', 'card'],
  ['chartBar', 'card'],
  ['spinner', 'card'],
  ['fieldBorder', 'field'],
  ['fieldBorder', 'card'],
  ['fieldBorder', 'bg'],
];

const schemes: Scheme[] = ['light', 'dark'];

describe.each(schemes)('theme contrast (%s)', (scheme) => {
  const colors = themeFor(scheme).colors as unknown as Record<string, string>;

  it.each(TEXT_ON_SURFACES.flatMap(([text, surfaces]) => surfaces.map((surface) => [text, surface] as const)))(
    '%s text on %s reaches 4.5:1',
    (text, surface) => {
      expect(contrast(colors[text], colors[surface])).toBeGreaterThanOrEqual(4.5);
    },
  );

  it.each(TEXT_ON_FILLS)('%s on %s reaches 4.5:1', (text, fill) => {
    expect(contrast(colors[text], colors[fill])).toBeGreaterThanOrEqual(4.5);
  });

  it.each(NON_TEXT)('%s on %s reaches 3:1', (fg, bg) => {
    expect(contrast(colors[fg], colors[bg])).toBeGreaterThanOrEqual(3);
  });
});

describe('theme tokens', () => {
  it('dark mode text tokens are not the deep brand green or the button blue', () => {
    const dark = themeFor('dark').colors;
    expect(dark.primaryText).not.toBe(dark.primary);
    expect(dark.accentText).not.toBe(dark.accent);
  });

  it('light mode text tokens keep the brand colours', () => {
    const light = themeFor('light').colors;
    expect(light.primaryText).toBe(light.primary);
    expect(light.accentText).toBe(light.accent);
  });
});
