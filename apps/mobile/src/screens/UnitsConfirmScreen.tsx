import React from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { UnitToConfirm } from '@wehdathub/shared';
import { api } from '../api';
import { currentLang } from '../auth';
import { AppText as Text } from '../components/AppText';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { EmptyView, ErrorView, Loading } from '../components/StateViews';
import { toast } from '../components/Toast';
import { errorText } from '../errors';
import { t } from '../i18n';
import type { RootStackParams } from '../navigation';
import { spacing, useTheme } from '../theme';

/** Units to confirm with their owners: answered, waiting and due. */
export function UnitsConfirmScreen() {
  const { colors } = useTheme();
  const lang = currentLang();
  const nav = useNavigation<NativeStackNavigationProp<RootStackParams>>();
  const q = useQuery({ queryKey: ['units-confirm'], queryFn: () => api.unitsToConfirm() });
  const confirm = async (code: string) => {
    try {
      await api.confirmOwnerByPhone(code);
      toast(t(lang, 'ocPhoneDone'));
    } catch (e) {
      toast(errorText(e, lang), true);
    }
    await q.refetch();
  };
  if (q.isPending) return <Loading kind="rows" label={t(lang, 'loading')} />;
  if (!q.data) return <ErrorView message={errorText(q.error, lang)} retryLabel={t(lang, 'retry')} onRetry={async () => { await q.refetch(); }} />;
  const sections: [string, UnitToConfirm[]][] = [['ocAnsweredList', q.data.answered], ['ocWaiting', q.data.waiting], ['ocDue', q.data.due]];
  if (!sections.some(([, rows]) => rows.length)) return <EmptyView icon="units" title={t(lang, 'ocNone')} actionLabel={t(lang, 'openUnits')} onAction={() => nav.goBack()} />;
  return (
    <ScrollView testID="units-confirm-list" style={{ backgroundColor: colors.bg }} contentContainerStyle={styles.pad}>
      {sections.map(([key, rows]) => (rows.length ? (
        <Card key={key}>
          <View style={styles.body}>
            <Text weight="bold" style={{ color: colors.text }}>{`${t(lang, key as 'ocDue')} (${rows.length})`}</Text>
            {rows.map((r) => (
              <Button key={r.code} size="sm" variant="secondary" testID={`confirm-${r.code}`} label={[r.code, r.compound, r.answer ? t(lang, `oc_${r.answer}`) : null].filter(Boolean).join(' · ')} onPress={() => nav.navigate('Unit', { code: r.code })} />
            )).flatMap((open, i) => [open, <Button key={`phone-${rows[i].code}`} size="sm" variant="quiet" icon="phone" testID={`phone-${rows[i].code}`} label={`${t(lang, 'ocPhone')} · ${rows[i].code}`} onPress={() => { void confirm(rows[i].code); }} />])}
          </View>
        </Card>
      ) : null))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  pad: { padding: spacing.lg, gap: spacing.md },
  body: { gap: spacing.sm },
});
