import { useColorScheme } from 'react-native';
import { COLORS, SHAPE } from '@wehdathub/shared';
import { usePrefs } from './prefs';

/** `xl2` (20) sits between lg and xl; `xxl` (32) is the largest step. */
export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl2: 20, xl: 24, xxl: 32 } as const;
/** Type scale: size + line height; `bold` is the variant's default weight. */
export const typeScale = {
  display: { fontSize: 28, lineHeight: 36, bold: true },
  title: { fontSize: 22, lineHeight: 30, bold: true },
  heading: { fontSize: 18, lineHeight: 26, bold: true },
  body: { fontSize: 16, lineHeight: 24, bold: false },
  bodySm: { fontSize: 14, lineHeight: 20, bold: false },
  caption: { fontSize: 12, lineHeight: 16, bold: false },
  micro: { fontSize: 11, lineHeight: 14, bold: false },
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

export const emeraldSurfaces = {
  // One logo gold in both themes: 3.2:1 on white, 6:1 on the dark background.
  light: { bg: '#EEF3F1', card: '#FFFFFF', cardSubtle: '#F5F8F6', border: '#DCE5E1', logoGold: '#B8862E', headerWash: 'rgba(15, 82, 62, 0.14)', headerBlob: 'rgba(15, 82, 62, 0.12)' },
  dark: { bg: '#060908', card: '#131A16', cardSubtle: '#1A241F', border: '#28342F', logoGold: '#B8862E', headerWash: 'rgba(15, 82, 62, 0.42)', headerBlob: 'rgba(15, 82, 62, 0.28)' },
} as const;

/** Emerald brand colors. */
export const GREEN_PALETTE = {
  primary: '#0F523E',
  primaryDark: '#0A3428',
  primaryLight: '#166B52',
  primarySoft: COLORS.light['brand-soft'],
  primarySoftDark: COLORS.dark['brand-soft'],
  primaryLine: COLORS.light['brand-line'],
  primaryLineDark: COLORS.dark['brand-line'],
  primaryInk: COLORS.light['brand-ink'],
  primaryInkDark: COLORS.dark['brand-ink'],
  creditOkLight: '#2E8B6E',
  creditOkDark: '#4FB394',
  emerald: COLORS.dark.ok,
  emeraldMint: '#34D399',
  amber: COLORS.dark.warn,
  onHeroGold: '#F8D67A',
  red: '#EF4444',
} as const;

export const greenGradient = {
  backgroundColor: GREEN_PALETTE.primary,
  experimental_backgroundImage: `linear-gradient(145deg, ${GREEN_PALETTE.primaryLight} 0%, ${GREEN_PALETTE.primary} 60%, ${GREEN_PALETTE.primaryDark} 100%)`,
} as const;

export const emeraldHero = {
  backgroundColor: GREEN_PALETTE.primary,
  experimental_backgroundImage: 'linear-gradient(145deg, #0D4434 0%, #15624B 55%, #0A3428 100%)',
} as const;

export const softGreenGradient = {
  light: { backgroundColor: '#0F3F340D', experimental_backgroundImage: 'linear-gradient(145deg, #34D39908 0%, #1A564710 100%)' },
  dark: { backgroundColor: '#34D39918', experimental_backgroundImage: 'linear-gradient(145deg, #34D3991C 0%, #34D3990D 100%)' },
} as const;

export type Scheme = 'light' | 'dark';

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
    colors: {
      ...surfaces,
      text: c.ink,
      primary: GREEN_PALETTE.primary,
      primaryInk: scheme === 'dark' ? GREEN_PALETTE.primaryInkDark : GREEN_PALETTE.primaryInk,
      primarySoft: scheme === 'dark' ? GREEN_PALETTE.primarySoftDark : GREEN_PALETTE.primarySoft,
      requiredField: c['required-field'],
      primaryLine: scheme === 'dark' ? GREEN_PALETTE.primaryLineDark : GREEN_PALETTE.primaryLine,
      primaryHi: GREEN_PALETTE.primaryLight,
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
      chartBar: scheme === 'dark' ? GREEN_PALETTE.emerald : GREEN_PALETTE.primary,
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

export function useTheme() {
  const system = useColorScheme() === 'dark' ? 'dark' : 'light';
  const appearance = usePrefs((s) => s.appearance);
  return themeFor(appearance === 'system' ? system : appearance);
}

export type Theme = ReturnType<typeof useTheme>;
