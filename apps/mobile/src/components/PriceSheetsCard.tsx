import React from 'react';
import { PressableScale } from './PressableScale';
import { StyleSheet, View } from 'react-native';
import { AppText as Text } from './AppText';
import { useQuery } from '@tanstack/react-query';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { Lang } from '@wehdathub/shared';
import { api } from '../api';
import { rowDate } from '../dates';
import { errorText } from '../errors';
import { t } from '../i18n';
import type { RootStackParams } from '../navigation';
import { spacing, useTheme } from '../theme';
import { Card } from './Card';
import { Chevron } from './Icon';
import { Pill } from './Pill';

/** Managers: a project's price sheets. Tap one waiting for review to check the changes and apply or discard it. */
export function PriceSheetsCard({ projectId, lang }: { projectId: string; lang: Lang }) {
  const { colors } = useTheme();
  const nav = useNavigation<NativeStackNavigationProp<RootStackParams>>();
  const q = useQuery({ queryKey: ['price-sheets', projectId], queryFn: () => api.priceSheets(projectId) });
  if (q.isError && !q.data) return <Text accessibilityRole="alert" style={{ color: colors.danger }} onPress={() => q.refetch()}>{errorText(q.error, lang)} · {t(lang, 'retry')}</Text>;
  if (!q.data) return null;
  const { sheets, pricesUpdatedAt, freshness } = q.data;
  return (
    <Card testID="price-sheets">
      <Text variant="heading" weight="bold" style={{ color: colors.text }}>🏷️ {t(lang, 'psSheets')}</Text>
      <Text style={{ color: freshness === 'stale' ? colors.danger : colors.muted }}>
        {pricesUpdatedAt ? `${t(lang, 'psFrom')} ${rowDate(lang, pricesUpdatedAt)}${freshness === 'stale' ? ` · ${t(lang, 'psStale')}` : ''}` : t(lang, 'psNone')}
      </Text>
      {sheets.map((s) => (
        <PressableScale soft key={s.id} testID={`sheet-${s.id}`} accessibilityRole="button" disabled={s.status !== 'preview'} onPress={() => nav.navigate('PriceSheet', { projectId, sheetId: s.id })} style={styles.row}>
          <View style={styles.flex}>
            <Text style={{ color: colors.text }}>{s.fileName ?? '—'}</Text>
            <Text variant="caption" style={{ color: colors.muted }}>{rowDate(lang, s.createdAt)}</Text>
          </View>
          <Pill tone={s.status === 'preview' ? 'warn' : 'ok'} label={t(lang, s.status === 'preview' ? 'psStatus_preview' : 'psStatus_applied')} />
          {s.status === 'preview' ? <Chevron rtl={lang === 'ar'} color={colors.muted} /> : null}
        </PressableScale>
      ))}
      <Text variant="caption" style={{ color: colors.muted }}>{t(lang, 'psUploadWeb')}</Text>
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  flex: { flex: 1 },
});
