import React from 'react';
import { StyleSheet, View } from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../theme';

interface Props {
  children: React.ReactNode;
  safeBottom?: boolean;
  style?: StyleProp<ViewStyle>;
}

/** Standard full-screen wrapper with theme background and optional bottom safe inset. */
export function Screen({ children, safeBottom = false, style }: Props) {
  const { colors } = useTheme();
  const { bottom } = useSafeAreaInsets();
  return (
    <View style={[styles.screen, { backgroundColor: colors.bg, paddingBottom: safeBottom ? bottom : 0 }, style]}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
});
