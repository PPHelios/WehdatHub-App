import React, { useState } from 'react';
import { Expandable } from './Expandable';
import { StyleSheet, View } from 'react-native';
import { AppText as Text } from './AppText';
import { useInfiniteQuery } from '@tanstack/react-query';
import { api } from '../api';
import { useAuth } from '../auth';
import { rowDate } from '../dates';
import { t } from '../i18n';
import type { StringKey } from '../i18n';
import { radius, spacing, useTheme } from '../theme';
import { Button } from './Button';
import { Chips } from './Chips';
import { errorText } from '../errors';

const word = (lang: 'ar' | 'en', prefix: 'nlCh_' | 'nlR_', key: string | null) => {
  if (!key) return '—';
  try { return t(lang, `${prefix}${key}` as StringKey) ?? key; } catch { return key; }
};

/** Managers: the agency's notification history (who got which alert, on which channel and why), newest first, filtered by person. */
export function NotificationLogBox() {
  const { colors } = useTheme();
  const lang = useAuth((s) => s.broker?.lang) ?? 'ar';
  const [open, setOpen] = useState(false);
  const [person, setPerson] = useState('');
  const q = useInfiniteQuery({
    queryKey: ['notification-log', person], enabled: open, initialPageParam: 1,
    queryFn: ({ pageParam }) => api.notificationLog({ page: pageParam, person: person || undefined }),
    getNextPageParam: (last) => (last.more ? last.page + 1 : undefined),
  });
  const people = q.data?.pages[0]?.people ?? [];
  const items = q.data?.pages.flatMap((p) => p.items) ?? [];
  return (
    <View testID="notification-log" style={[styles.card, { borderColor: colors.border, backgroundColor: colors.card }]}>
      <Text variant="heading" weight="bold" style={{ color: colors.text }}>📋 {t(lang, 'nlTitle')}</Text>
      <Text style={{ color: colors.muted }}>{t(lang, 'nlHint')}</Text>
      <Button testID="nl-toggle" variant="secondary" label={t(lang, open ? 'nlHide' : 'nlShow')} onPress={() => setOpen(!open)} />
      <Expandable open={open}>
        <View style={styles.body}>
          {people.length ? <Chips<string> soft testID="nl-person" value={person} onChange={setPerson} options={[{ value: '', label: t(lang, 'nlEveryone') }, ...people.map((p) => ({ value: p.id, label: p.name }))]} /> : null}
          {items.map((r) => (
            <View key={r.id} testID={`nl-row-${r.id}`} style={styles.row}>
              <Text weight="bold" style={{ color: colors.text }}>{r.title}</Text>
              <Text variant="caption" style={{ color: colors.muted }}>{r.brokerName} · {rowDate(lang, r.createdAt)} · {word(lang, 'nlCh_', r.channel)} · {word(lang, 'nlR_', r.reason)}</Text>
            </View>
          ))}
          {q.isError ? <View style={styles.row}><Text testID="nl-error" accessibilityRole="alert" style={{ color: colors.danger }}>{errorText(q.error, lang)}</Text><Button testID="nl-retry" size="sm" variant="secondary" label={t(lang, 'retry')} onPress={() => q.refetch()} /></View> : null}
          {q.isSuccess && !items.length ? <Text style={{ color: colors.muted }}>{t(lang, 'nlEmpty')}</Text> : null}
          {q.hasNextPage ? <Button testID="nl-more" size="sm" variant="secondary" label={t(lang, 'nlMore')} loading={q.isFetchingNextPage} onPress={() => { q.fetchNextPage(); }} /> : null}
        </View>
      </Expandable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: radius.card, padding: spacing.md, gap: spacing.sm },
  body: { gap: spacing.sm },
  row: { gap: 2 },
});
