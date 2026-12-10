import React from 'react';
import { AppText as Text } from './AppText';
import type { TextProps } from 'react-native';
import type { TypeVariant } from '../theme';
import { displayPhone, ltr } from '@wehdathub/shared';
import { sx } from '../sharedStyles';
import { currentLang } from '../auth';
import { copy } from '../clipboard';
import { t } from '../i18n';

/** True when a display string (such as a lead name fallback) is a phone number rather than a person's name. */
export function looksLikePhone(value: string | null | undefined): boolean {
  if (!value) return false;
  const trimmed = value.trim();
  return /\d{5,}/.test(trimmed) && /^[\d\s+\-().\u202A\u202C\u2066\u2069]+$/.test(trimmed);
}

/** A phone number that keeps its digit groups in order inside RTL text. `copyable`: a long press copies it (not inside a card that has its own long press). */
export function PhoneText({ value, format, copyable, style, ...props }: { value: string; format?: boolean; copyable?: boolean; variant?: TypeVariant; weight?: 'regular' | 'bold' } & TextProps) {
  const shown = format ? displayPhone(value) : value;
  const hold = copyable && looksLikePhone(value) ? { onLongPress: () => { copy(shown, 'phone'); }, accessibilityHint: t(currentLang(), 'cp_hold'), accessibilityActions: [{ name: 'activate' as const, label: t(currentLang(), 'cp_phone') }], onAccessibilityAction: () => { copy(shown, 'phone'); } } : null;
  return <Text {...props} {...hold} style={[sx.writingDirectionLtr, { fontVariant: ['tabular-nums'] }, style]}>{ltr(shown)}</Text>;
}
