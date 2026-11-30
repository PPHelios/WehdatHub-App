import { StyleSheet } from 'react-native';
import type { StyleProp, TextStyle } from 'react-native';

export const FONT_REGULAR = 'ReadexPro-Regular';
export const FONT_MEDIUM = 'ReadexPro-Medium';
export const FONT_SEMIBOLD = 'ReadexPro-SemiBold';
export const FONT_BOLD = 'ReadexPro-Bold';

/** Adds the brand font to a text style: Maps weights to the bundled Readex Pro faces. A style that names its own font is left alone. */
export function withBrandFont(style: StyleProp<TextStyle>): StyleProp<TextStyle> {
  const flat = StyleSheet.flatten(style) ?? {};
  if (flat.fontFamily) return style;
  const weight = flat.fontWeight === 'bold' ? 700 : Number(flat.fontWeight);
  const fontFamily = weight >= 700 ? FONT_BOLD : weight >= 600 ? FONT_SEMIBOLD : weight >= 500 ? FONT_MEDIUM : FONT_REGULAR;
  return [style, { fontFamily, fontWeight: 'normal' }];
}
