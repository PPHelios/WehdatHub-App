import React, { useState } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { spacing, useTheme } from '../theme';
import { AppText as Text } from './AppText';
import { Icon } from './Icon';
import { Sheet } from './Sheet';

export interface HintCopy {
  title: string;
  body: string;
}

/** Tappable help icon (44×44 touch target) that opens a bottom sheet with the full plain-language explanation. */
export function InfoHintButton({ title, body, testID }: HintCopy & { testID?: string }) {
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Pressable
        testID={testID}
        accessibilityRole="button"
        accessibilityLabel={title}
        hitSlop={4}
        onPress={() => setOpen(true)}
        style={styles.btn}
      >
        <Icon name="help" size={18} color={colors.muted} />
      </Pressable>
      <Sheet visible={open} onClose={() => setOpen(false)} title={title} testID={testID ? `${testID}-sheet` : undefined}>
        <Text variant="body" style={[styles.body, { color: colors.text }]}>{body}</Text>
      </Sheet>
    </>
  );
}

const styles = StyleSheet.create({
  btn: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {
    paddingBottom: spacing.md,
    lineHeight: 24,
  },
});
