import React from 'react';
import { PressableScale } from './PressableScale';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import type { StyleProp, TextInputProps, ViewStyle } from 'react-native';
import { radius, spacing, typeScale, useTheme } from '../theme';
import { currentLang } from '../auth';
import { t } from '../i18n';
import { AppTextInput } from './AppText';
import { Icon, type IconName } from './Icon';

interface Props extends Omit<TextInputProps, 'style'> {
  icon?: IconName;
  loading?: boolean;
  right?: React.ReactNode;
  elevated?: boolean;
  containerStyle?: StyleProp<ViewStyle>;
}

/** Shared search input with leading icon, optional inline spinner, and optional trailing action. */
export function SearchBar({ icon = 'search', loading, right, elevated, containerStyle, ...inputProps }: Props) {
  const [focused, setFocused] = React.useState(false);
  const { colors, elev } = useTheme();
  return (
    <View style={[styles.wrap, { borderColor: focused ? colors.primaryInk : colors.fieldBorder, backgroundColor: colors.card }, elevated ? elev('md') : undefined, containerStyle]}>
      <Icon name={icon} size={18} color={colors.primaryInk} />
      <AppTextInput
        accessibilityLabel={inputProps.placeholder}
        {...inputProps}
        onFocus={(event) => { setFocused(true); inputProps.onFocus?.(event); }}
        onBlur={(event) => { setFocused(false); inputProps.onBlur?.(event); }}
        placeholderTextColor={colors.muted}
        style={[styles.input, { color: colors.text }]}
      />
      {loading ? <ActivityIndicator color={colors.primaryInk} /> : null}
      {inputProps.value && inputProps.onChangeText && inputProps.editable !== false ? (
        <PressableScale soft accessibilityRole="button" accessibilityLabel={t(currentLang(), 'clearSearch')}
          style={styles.clear} onPress={() => inputProps.onChangeText?.('')}>
          <Icon name="cross" size={18} color={colors.muted} />
        </PressableScale>
      ) : null}
      {right}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 48,
    paddingHorizontal: spacing.md,
    borderWidth: 1,
    borderRadius: radius.md,
  },
  clear: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  input: {
    flex: 1,
    minHeight: 48,
    paddingVertical: spacing.xs,
    fontSize: typeScale.bodySm.fontSize,
  },
});
