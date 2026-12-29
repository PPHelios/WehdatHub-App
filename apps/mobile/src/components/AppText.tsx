import React, { createContext, useContext } from 'react';
import { StyleSheet, Text, TextInput } from 'react-native';
import type { TextInputProps, TextProps } from 'react-native';
import { withBrandFont } from '../fonts';
import { typeScale, useTheme } from '../theme';
import type { TypeVariant } from '../theme';

// In RN 0.88 Text and TextInput are function components, so a render patch or defaultProps cannot reach them.
// These wrappers apply the brand font and cap the phone's text-size setting at 1.5x (callers can override).

// Text nested in text inherits its parent's colour, so only the outer one gets the theme default.
const InText = createContext(false);

/** Text in the brand font. Phone text-size settings are followed, capped at 1.5x. `variant` sets size and line height from the type scale; `weight` overrides the variant's default weight. An explicit `style` wins. */
export function AppText({ style, variant, weight, maxFontSizeMultiplier = 1.5, ref, ...rest }: TextProps & { variant?: TypeVariant; weight?: 'regular' | 'bold'; ref?: React.Ref<React.ComponentRef<typeof Text>> }) {
  const { colors } = useTheme();
  const nested = useContext(InText);
  let s: TextProps['style'] = style;
  if (variant) {
    const { fontSize, lineHeight, bold } = typeScale[variant];
    s = [{ fontSize, lineHeight, fontWeight: (weight ? weight === 'bold' : bold) ? '700' : '400' }, style];
  } else if (weight) s = [{ fontWeight: weight === 'bold' ? '700' : '400' }, style];
  // Arabic descenders and dots under a final ي clip when a line has no height of its own.
  const { fontSize, lineHeight } = StyleSheet.flatten(s) ?? {};
  if (!lineHeight && (fontSize || !nested)) s = [s, { lineHeight: Math.ceil((fontSize ?? 14) * 1.5) }];
  // Without a colour of its own, Android draws black text, unreadable in dark mode.
  if (!nested) s = [{ color: colors.text }, s];
  return <InText.Provider value><Text ref={ref} {...rest} maxFontSizeMultiplier={maxFontSizeMultiplier} style={withBrandFont(s)} /></InText.Provider>;
}

/** TextInput in the brand font, with the same text-size cap as AppText. Bundled Readex Pro uses descender -500 so Arabic descenders (ج ح خ ع غ ي) fit cleanly inside inputs. */
export function AppTextInput({ style, maxFontSizeMultiplier = 1.5, ref, ...rest }: TextInputProps & { ref?: React.Ref<React.ComponentRef<typeof TextInput>> }) {
  const flat = StyleSheet.flatten(style) ?? {};
  const hasVertPad = flat.padding !== undefined || flat.paddingVertical !== undefined || flat.paddingTop !== undefined || flat.paddingBottom !== undefined;
  const s = hasVertPad ? style : [{ paddingVertical: 6 }, style];
  return <TextInput ref={ref} {...rest} maxFontSizeMultiplier={maxFontSizeMultiplier} style={withBrandFont(s)} />;
}
