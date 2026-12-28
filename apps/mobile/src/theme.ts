import { I18nManager, useColorScheme } from 'react-native';
import { COLORS, PALETTE, SHAPE } from '@wehdathub/shared';
import { usePrefs } from './prefs';

/** `xl2` (20) sits between lg and xl; `xxl` (32) is the largest step. */
export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl2: 20, xl: 24, xxl: 32 } as const;
/** Type scale: size + line height (at least 1.5: tighter lines cut the dots under a final Arabic ي on Android); `bold` is the variant's default weight. */
export const typeScale = {
  display: { fontSize: 28, lineHeight: 42, bold: true },
  title: { fontSize: 22, lineHeight: 33, bold: true },
  heading: { fontSize: 18, lineHeight: 27, bold: true },
  body: { fontSize: 16, lineHeight: 24, bold: false },
  bodySm: { fontSize: 14, lineHeight: 21, bold: false },
  caption: { fontSize: 12, lineHeight: 18, bold: false },
  micro: { fontSize: 11, lineHeight: 17, bold: false },
} as const;
export type TypeVariant = keyof typeof typeScale;

export const radius = { sm: 8, md: 12, lg: 16, card: 16 } as const;

/** Elevation steps (same shadows as the website's --shadow-sm / --shadow / --shadow-lg): soft shadow on iOS, `elevation` on Android (needs the card's solid background). Spread into a style. */
export const elevation = {
  sm: { shadowColor: '#0B1320', shadowOpacity: 0.05, shadowRadius: 4, shadowOffset: { width: 0, height: 1 }, elevation: 1 },
  md: { shadowColor: '#0B1320', shadowOpacity: 0.08, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 4 },
  lg: { shadowColor: '#0B1320', shadowOpacity: 0.12, shadowRadius: 20, shadowOffset: { width: 0, height: 8 }, elevation: 8 },
} as const;
/** Older name for the card shadow. */
export const lift = elevation.md;
export type ElevationLevel = keyof typeof elevation;

/** Button sizes (same as the website): small 40, medium 48, large 56. */
export const buttonHeight = { sm: SHAPE['btn-sm'], md: SHAPE['btn-md'], lg: SHAPE['btn-lg'] } as const;
export const buttonRadius = SHAPE['radius-btn'];

export type Scheme = 'light' | 'dark';

/** A #rrggbb colour with an alpha (0-1) as #rrggbbaa. */
export function withAlpha(hex: string, alpha: number) {
  return `${hex}${Math.round(alpha * 255).toString(16).padStart(2, '0')}`;
}

/** `top` at `alpha` over `under`, as an opaque #rrggbb. */
function over(top: string, under: string, alpha: number) {
  return `#${[1, 3, 5].map((i) => Math.round(parseInt(top.slice(i, i + 2), 16) * alpha + parseInt(under.slice(i, i + 2), 16) * (1 - alpha)).toString(16).padStart(2, '0')).join('')}`;
}

/** Page, card and line colours: the same tokens as the website (domain/designTokens.js). */
export const emeraldSurfaces = {
  // The logo gold, the middle stop of the logo's gold bar, in both themes.
  light: { bg: COLORS.light.bg, card: COLORS.light.card, cardSubtle: COLORS.light['card-sub'], border: COLORS.light.line, logoGold: PALETTE.light['logo-gold-2'], headerWash: withAlpha(PALETTE.light['action-1'], 0.14), headerBlob: withAlpha(PALETTE.light['action-1'], 0.12), headerSolid: over(PALETTE.light['action-1'], COLORS.light.bg, 0.14) },
  dark: { bg: COLORS.dark.bg, card: COLORS.dark.card, cardSubtle: COLORS.dark['card-sub'], border: COLORS.dark.line, logoGold: PALETTE.dark['logo-gold-2'], headerWash: withAlpha(COLORS.dark['brand-hi'], 0.42), headerBlob: withAlpha(COLORS.dark['brand-hi'], 0.28), headerSolid: over(COLORS.dark['brand-hi'], COLORS.dark.bg, 0.42) },
} as const;

/**
 * Brand greens, all from the tokens. Light mode leads with the website's mint (mint-ink for text and outlines);
 * dark mode keeps the deep brand green, as the website does.
 */
export const GREEN_PALETTE = {
  primary: PALETTE.light['mint-ink'],
  primaryDark: COLORS.light['brand-strong'],
  primaryLight: PALETTE.light['action-1'],
  primaryOnDark: COLORS.dark['brand-hi'],
  primarySoft: COLORS.light['brand-soft'],
  primarySoftDark: COLORS.dark['brand-soft'],
  primaryLine: COLORS.light['brand-line'],
  primaryLineDark: COLORS.dark['brand-line'],
  primaryInk: COLORS.light['brand-ink'],
  primaryInkDark: COLORS.dark['brand-ink'],
  creditOkLight: PALETTE.light['chart-1'],
  creditOkDark: PALETTE.dark['chart-1'],
  emerald: COLORS.dark.ok,
  amber: COLORS.dark.warn,
  onHeroGold: PALETTE.light['logo-gold-1'],
} as const;

/**
 * The fills for strong actions (primary buttons, the selected tab or chip, number badges), the hero card and soft
 * selections. Same as the website: the mint action gradient in light mode, the deep green gradient in dark mode.
 */
export function fillsFor(scheme: Scheme) {
  const action = scheme === 'dark'
    ? { backgroundColor: COLORS.dark.brand, experimental_backgroundImage: `linear-gradient(145deg, ${COLORS.dark['brand-hi']} 0%, ${COLORS.dark.brand} 60%, ${COLORS.dark['brand-strong']} 100%)` }
    : { backgroundColor: PALETTE.light['action-1'], experimental_backgroundImage: `linear-gradient(115deg, ${PALETTE.light['action-1']} 0%, ${PALETTE.light['action-2']} 100%)` };
  const hero = { backgroundColor: COLORS[scheme].brand, experimental_backgroundImage: `linear-gradient(145deg, ${COLORS[scheme]['brand-hi']} 0%, ${COLORS[scheme].brand} 55%, ${COLORS[scheme]['brand-strong']} 100%)` };
  const soft = scheme === 'dark'
    ? { backgroundColor: withAlpha(PALETTE.dark['chart-1'], 0.09), experimental_backgroundImage: `linear-gradient(145deg, ${withAlpha(PALETTE.dark['chart-1'], 0.11)} 0%, ${withAlpha(PALETTE.dark['chart-1'], 0.05)} 100%)` }
    : { backgroundColor: withAlpha(PALETTE.light['action-1'], 0.05), experimental_backgroundImage: `linear-gradient(145deg, ${withAlpha(PALETTE.light['action-1'], 0.03)} 0%, ${withAlpha(PALETTE.light['action-1'], 0.06)} 100%)` };
  return { action, hero, soft } as const;
}


/** Stage keys that have their own colour on the web (ui.css .ui-stage-bars); won uses the trend colour. */
const STAGE_COLOR_KEYS = ['new', 'contacted', 'interested', 'viewing', 'negotiation', 'lost', 'future_opportunity', 'junk', 'won'] as const;

/**
 * Chart colours, the same as the web's: chart-1..4 and a neutral for series, chart-1 for the main bars and the trend,
 * chart-3 for the prior period, and the stage colours for pipeline bars. Bars run light to dark in one colour.
 */
export function chartPalette(scheme: Scheme, rtl = I18nManager.isRTL) {
  const p = PALETTE[scheme];
  const deg = rtl ? '270deg' : '90deg';
  const main = p['chart-1'];
  const bar = (from: number, to: number, angle: string) => ({
    backgroundColor: withAlpha(main, (from + to) / 2),
    experimental_backgroundImage: `linear-gradient(${angle}, ${withAlpha(main, from)} 0%, ${withAlpha(main, to)} 100%)`,
  });
  const base = [p['chart-1'], p['chart-2'], p['chart-3'], p['chart-4'], COLORS[scheme].neutral];
  const stage: Record<string, string> = {
    new: p['stage-new'], contacted: p['stage-contacted'], interested: p['stage-interested'], viewing: p['stage-viewing'],
    negotiation: p['stage-negotiation'], lost: p['stage-lost'], future_opportunity: p['stage-future'], junk: p['stage-junk'], won: main,
  };
  return {
    track: withAlpha(main, scheme === 'dark' ? 0.1 : 0.08),
    barHorizontal: { ...bar(0.3, 0.75, deg), borderEndWidth: 2, borderEndColor: main },
    barHorizontalHighlight: { ...bar(0.55, 1, deg), borderEndWidth: 2, borderEndColor: main },
    segmentLead: bar(0.55, 1, deg),
    barVertical: { ...bar(0.75, 0.3, '180deg'), borderTopWidth: 2, borderTopColor: main },
    barVerticalHighlight: { ...bar(1, 0.55, '180deg'), borderTopWidth: 2, borderTopColor: main },
    svgTop: main,
    svgBottom: main,
    trend: main,
    prior: p['chart-3'],
    // Ten distinct colours: the web's five, then the same five lighter.
    series: [...base, ...base.map((c) => withAlpha(c, 0.55))],
    stage,
  } as const;
}

/** The stage's chart colour, or undefined when the key is not a lead stage. */
export function stageColor(chart: ReturnType<typeof chartPalette>, key: string): string | undefined {
  return (STAGE_COLOR_KEYS as readonly string[]).includes(key) ? chart.stage[key] : undefined;
}

const FILLS = { light: fillsFor('light'), dark: fillsFor('dark') } as const;

/** Every theme colour for one scheme. Pure, so the contrast tests can check each pair. */
export function themeFor(scheme: Scheme) {
  const c = COLORS[scheme];
  const surfaces = emeraldSurfaces[scheme];
  // Use a visible edge on dark surfaces where shadows are hard to see.
  const elev = (level: ElevationLevel = 'md') =>
    scheme === 'dark' ? ({ borderWidth: 1, borderColor: surfaces.border } as const) : elevation[level];
  return {
    scheme,
    elev,
    chart: chartPalette(scheme),
    fills: FILLS[scheme],
    colors: {
      ...surfaces,
      text: c.ink,
      primary: scheme === 'dark' ? GREEN_PALETTE.primaryOnDark : GREEN_PALETTE.primary,
      primaryInk: scheme === 'dark' ? GREEN_PALETTE.primaryInkDark : GREEN_PALETTE.primaryInk,
      primarySoft: scheme === 'dark' ? GREEN_PALETTE.primarySoftDark : GREEN_PALETTE.primarySoft,
      requiredField: c['required-field'],
      primaryLine: scheme === 'dark' ? GREEN_PALETTE.primaryLineDark : GREEN_PALETTE.primaryLine,
      primaryHi: scheme === 'dark' ? COLORS.dark['brand-weak'] : GREEN_PALETTE.primaryLight,
      // Input outline: 3:1 against the field and the page in both modes (WCAG 1.4.11).
      fieldBorder: scheme === 'dark' ? '#647899' : '#7D8AA3',
      // Text and links in the brand green: the deep green is too dark to read on dark surfaces, so dark mode uses the light ink.
      primaryText: scheme === 'dark' ? GREEN_PALETTE.primaryInkDark : GREEN_PALETTE.primary,
      // Text in the accent blue: the button blue is too dark to read on dark surfaces, so dark mode uses the light ink.
      accentText: scheme === 'dark' ? c['accent-ink'] : c.accent,
      // Search-credit ring, healthy: a clear teal-green, a step off the brand green so it reads as its own colour.
      creditOk: scheme === 'dark' ? GREEN_PALETTE.creditOkDark : GREEN_PALETTE.creditOkLight,
      primaryStrong: GREEN_PALETTE.primaryDark,
      onPrimary: c['on-brand'].toUpperCase(),
      chartBar: PALETTE[scheme]['chart-1'],
      spinner: scheme === 'dark' ? GREEN_PALETTE.primaryInkDark : GREEN_PALETTE.primary,
      accent: c.accent,
      accentInk: c['accent-ink'],
      onAccent: c['on-accent'],
      muted: c.muted,
      soft: c.soft,
      field: c.field,
      lineStrong: c['line-strong'],
      shadow: '#000000',
      inverse: c.inverse,
      onInverse: c['on-inverse'],
      ok: c.ok,
      onOk: c['on-ok'],
      okSoft: scheme === 'dark' ? GREEN_PALETTE.primarySoftDark : GREEN_PALETTE.primarySoft,
      okInk: scheme === 'dark' ? GREEN_PALETTE.primaryInkDark : GREEN_PALETTE.primaryInk,
      warn: c.warn,
      onWarn: c['on-warn'],
      warnInk: c['warn-ink'],
      warnSoft: c['warn-soft'],
      badSoft: c['bad-soft'],
      badInk: c['bad-ink'],
      danger: c.bad,
      onDanger: c['on-bad'],
      // Over photos (counters, close button, full-screen backdrop): same in light and dark.
      onMedia: '#FFFFFF',
      mediaBlack: '#000000',
      whatsapp: '#25D366',
      whatsappPressed: '#1EBE5A',
      onWhatsapp: '#06260F',
    },
  };
}

/** Multi-stop jewel palette for the luminous credit ring around the Search button. */
export function creditRingPalette(dark: boolean) {
  return dark
    ? {
        ok: { stops: ['#10b981', '#34d399', '#6ee7b7'] as [string, string, string], glow: '#34d399' },
        warn: { stops: ['#d97706', '#f59e0b', '#fcd34d'] as [string, string, string], glow: '#f59e0b' },
        low: { stops: ['#b91c1c', '#ef4444', '#fca5a5'] as [string, string, string], glow: '#ef4444' },
        trackStart: '#0b100e',
        trackEnd: '#26342e',
        specular: '#ffffff',
      }
    : {
        ok: { stops: ['#0a5c4b', '#0f766e', '#14b8a6'] as [string, string, string], glow: '#14b8a6' },
        warn: { stops: ['#92400e', '#c2610c', '#f59e0b'] as [string, string, string], glow: '#f59e0b' },
        low: { stops: ['#7f1d1d', '#b91c1c', '#e87166'] as [string, string, string], glow: '#dc2626' },
        trackStart: '#bfcfc8',
        trackEnd: '#e8efec',
        specular: '#ffffff',
      };
}

export function useTheme() {
  const system = useColorScheme() === 'dark' ? 'dark' : 'light';
  const appearance = usePrefs((s) => s.appearance);
  return themeFor(appearance === 'system' ? system : appearance);
}

export type Theme = ReturnType<typeof useTheme>;
