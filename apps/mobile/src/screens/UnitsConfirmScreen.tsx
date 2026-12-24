import React, { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useNavigation, useRoute } from '@react-navigation/native';
import type { RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { UnitToConfirm, UnitToFix } from '@wehdathub/shared';
import { api } from '../api';
import { currentLang } from '../auth';
import { AppText as Text } from '../components/AppText';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { FilterChip } from '../components/FilterChip';
import { HubTabs } from '../components/HubTabs';
import { EmptyView, ErrorView, Loading } from '../components/StateViews';
import { Tag } from '../components/Tag';
import { toast } from '../components/Toast';
import { errorText } from '../errors';
import { t } from '../i18n';
import type { RootStackParams } from '../navigation';
import { spacing, useTheme } from '../theme';
import { ALL_TYPES, labelOf } from '../unitOptions';

type Tab = 'confirm' | 'photos' | 'details';

/** Units that need work: to confirm with their owners (answered, waiting, due), with no photos, or with missing details. */
export function UnitsConfirmScreen() {
  const { colors } = useTheme();
  const lang = currentLang();
  const nav = useNavigation<NativeStackNavigationProp<RootStackParams>>();
  const [tab, setTab] = useState<Tab>(useRoute<RouteProp<RootStackParams, 'UnitsConfirm'>>().params?.initialTab ?? 'confirm');
  const [person, setPerson] = useState<string>();
  const q = useQuery({ queryKey: ['units-confirm', person], queryFn: () => api.unitsToConfirm(person), placeholderData: keepPreviousData });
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
  // An older server sends no fixes: the page stays the plain list to confirm.
  const fixes = q.data.fixes;
  const totals = { confirm: fixes?.confirm ?? sections.reduce((n, [, rows]) => n + rows.length, 0), photos: fixes?.photos.total ?? 0, details: fixes?.details.total ?? 0 };
  const people = fixes?.brokers.filter((b) => b[tab] > 0 || b.id === person) ?? [];
  const fix = (r: UnitToFix) => nav.navigate('AddUnit', { edit: r.code, at: tab === 'photos' ? 'photos' : r.missing[0] === 'location' ? 1 : 2 });
  const list = tab === 'confirm' ? null : fixes?.[tab];
  const none = { confirm: 'ocNone', photos: 'fxNoPhotos', details: 'fxNoDetails' } as const;
  return (
    <View style={[styles.fill, { backgroundColor: colors.bg }]}>
      {fixes ? <HubTabs<Tab> testID="units-fix-tabs" active={tab} onSelect={setTab} tabs={(['confirm', 'photos', 'details'] as const).map((k) => ({ id: k, label: t(lang, ({ confirm: 'ocTitle', photos: 'fxPhotos', details: 'fxDetails' } as const)[k]), count: totals[k], testID: `fix-tab-${k}` }))} /> : null}
      {people.length ? (
        <View><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.people} testID="fix-brokers">
          <FilterChip label={t(lang, 'fxEveryone')} selected={!person} onPress={() => setPerson(undefined)} />
          {people.map((b) => <FilterChip key={b.id} testID={`fix-broker-${b.id}`} label={b.name} count={`(${b[tab]})`} selected={b.id === person} onPress={() => setPerson(b.id === person ? undefined : b.id)} />)}
        </ScrollView></View>
      ) : null}
      {!totals[tab] ? <EmptyView icon="units" title={t(lang, none[tab])} actionLabel={t(lang, 'openUnits')} onAction={() => nav.goBack()} /> : (
        <ScrollView testID="units-confirm-list" contentContainerStyle={styles.pad}>
          {list ? list.rows.map((r) => (
            <Card key={r.code} testID={`fix-${r.code}`}>
              <Text weight="bold" style={{ color: colors.text }}>{[r.code, labelOf(ALL_TYPES, r.property_type ?? '', lang), r.compound].filter(Boolean).join(' · ')}</Text>
              {r.missing.length || r.broker ? <View style={styles.tags}>
                {r.missing.map((k) => <Tag key={k} tone="warn" label={t(lang, `fx_${k}`)} />)}
                {r.broker ? <Tag label={r.broker} /> : null}
              </View> : null}
              <Button testID={`fix-open-${r.code}`} size="sm" variant="secondary" icon={tab === 'photos' ? 'add' : 'edit'} label={t(lang, tab === 'photos' ? 'fxAddPhotos' : 'fxAddDetails')} onPress={() => fix(r)} />
            </Card>
          )) : sections.map(([key, rows]) => (rows.length ? (
            <Card key={key}>
              <View style={styles.body}>
                <Text weight="bold" style={{ color: colors.text }}>{`${t(lang, key as 'ocDue')} (${rows.length})`}</Text>
                {rows.map((r) => (
                  <Button key={r.code} size="sm" variant="secondary" testID={`confirm-${r.code}`} label={[r.code, r.compound, r.answer ? t(lang, `oc_${r.answer}`) : null].filter(Boolean).join(' · ')} onPress={() => nav.navigate('Unit', { code: r.code })} />
                )).flatMap((open, i) => [open, <Button key={`phone-${rows[i].code}`} size="sm" variant="quiet" icon="phone" testID={`phone-${rows[i].code}`} label={`${t(lang, 'ocPhone')} · ${rows[i].code}`} onPress={() => { void confirm(rows[i].code); }} />])}
              </View>
            </Card>
          ) : null))}
          {list && list.total > list.rows.length ? <Text style={{ color: colors.muted }}>{t(lang, 'fxFirst').replace('{n}', String(list.rows.length)).replace('{total}', String(list.total))}</Text> : null}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  pad: { padding: spacing.lg, gap: spacing.md },
  body: { gap: spacing.sm },
  fill: { flex: 1 },
  people: { gap: spacing.sm, paddingHorizontal: spacing.lg, paddingTop: spacing.md },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
