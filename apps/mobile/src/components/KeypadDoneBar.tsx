import React, { useMemo } from 'react';
import { KeyboardToolbar } from 'react-native-keyboard-controller';
import type { KeyboardToolbarProps } from 'react-native-keyboard-controller';
import { useAuth } from '../auth';
import { useTheme } from '../theme';

/** Cross-platform toolbar above the keyboard with Previous / Next / Done controls. */
export function KeypadDoneBar() {
  const { colors } = useTheme();
  const lang = useAuth((s) => (s.broker?.lang === 'en' ? 'en' : 'ar'));
  const theme = useMemo<NonNullable<KeyboardToolbarProps['theme']>>(() => {
    const entry = {
      primary: colors.primaryText,
      disabled: colors.muted,
      background: colors.card,
      ripple: colors.border,
    };
    return { light: entry, dark: entry };
  }, [colors.border, colors.card, colors.muted, colors.primaryText]);

  return (
    <KeyboardToolbar theme={theme}>
      <KeyboardToolbar.Prev />
      <KeyboardToolbar.Next />
      <KeyboardToolbar.Done text={lang === 'ar' ? 'تم' : 'Done'} />
    </KeyboardToolbar>
  );
}
