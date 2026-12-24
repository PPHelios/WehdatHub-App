import React, { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { AppText as Text } from '../components/AppText';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigation, useRoute } from '@react-navigation/native';
import type { RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { CatalogueUpdate, PriceSheetEntry } from '@wehdathub/shared';
import { api } from '../api';
import { currentLang } from '../auth';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { Field } from '../components/Field';
import { Pill } from '../components/Pill';
import { ErrorView, Loading } from '../components/StateViews';
import { toast } from '../components/Toast';
import { rowDate } from '../dates';
import { errorText } from '../errors';
import { t } from '../i18n';
import type { RootStackParams } from '../navigation';
import { spacing, useTheme } from '../theme';
import type { StringKey } from '../i18n';

const money = (n: number | null) => (n === null ? '—' : n.toLocaleString('en-US'));

/** Managers: type one catalogue change, check the card it becomes (units and an example), then apply it. Applied updates can be undone for 24 hours. */
export function CatalogueUpdatesScreen() {
  const { colors } = useTheme();
  const lang = currentLang();
  const qc = useQueryClient();
  const [text, setText] = useState('');
  const [card, setCard] = useState<CatalogueUpdate | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const list = useQuery({ queryKey: ['catalogue-updates'], queryFn: () => api.catalogueUpdates() });
  const done = () => Promise.all(['catalogue-updates', 'catalogue', 'project', 'units', 'unit'].map((k) => qc.invalidateQueries({ queryKey: [k] })));
  const fail = (e: unknown) => toast(errorText(e, lang), true);
  const read = useMutation({ mutationFn: () => api.readCatalogueUpdate(text.trim()), onSuccess: async (r) => { setCard(r.update); setNote(null); await done(); }, onError: fail });
  const apply = useMutation({ mutationFn: (id: string) => api.applyCatalogueUpdate(id), onSuccess: async (r) => { setCard(r.update); setNote(t(lang, 'cuApplied').replace('{n}', String(r.changed))); setText(''); await done(); }, onError: fail });
  const discard = useMutation({ mutationFn: (id: string) => api.discardCatalogueUpdate(id), onSuccess: async () => { setCard(null); await done(); }, onError: fail });
  const undo = useMutation({ mutationFn: (id: string) => api.undoCatalogueUpdate(id), onSuccess: async (r) => { setCard(null); setNote(t(lang, 'cuUndone').replace('{n}', String(r.restored))); await done(); }, onError: fail });
  const busy = read.isPending || apply.isPending || discard.isPending || undo.isPending;
  const show = (u: CatalogueUpdate) => (
    <Card testID={`update-${u.id}`}>
      <Text variant="body" weight="bold" style={{ color: colors.text }}>{u.title}</Text>
      <Text variant="caption" style={{ color: colors.muted }}>«{u.input}»</Text>
      {u.lines.map((l, i) => <Text key={i} style={{ color: colors.text }}>{l}</Text>)}
      {u.status === 'preview' ? (
        <View style={styles.row}>
          <View style={styles.flex}><Button testID="cu-apply" label={t(lang, 'cuApply')} loading={apply.isPending} disabled={busy} onPress={() => apply.mutate(u.id)} /></View>
          <View style={styles.flex}><Button testID="cu-discard" variant="secondary" label={t(lang, 'cuDiscard')} disabled={busy} onPress={() => discard.mutate(u.id)} /></View>
        </View>
      ) : u.canUndo ? <Button testID="cu-undo" variant="secondary" label={t(lang, 'cuUndo')} disabled={busy} onPress={() => undo.mutate(u.id)} /> : <Pill label={t(lang, `cuStatus_${u.status}` as StringKey)} />}
    </Card>
  );
  return (
    <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
      <Text style={{ color: colors.muted }}>{t(lang, 'cuHint')}</Text>
      <Field testID="cu-text" label={t(lang, 'cuTitle')} value={text} onChangeText={setText} multiline maxLength={1000} />
      <Button testID="cu-read" label={t(lang, 'cuRead')} loading={read.isPending} disabled={busy || !text.trim()} onPress={() => read.mutate()} />
      {note ? <Text testID="cu-note" style={{ color: colors.primaryInk }}>{note}</Text> : null}
      {card ? show(card) : null}
      <Text variant="heading" weight="bold" style={{ color: colors.text }}>{t(lang, 'cuRecent')}</Text>
      {list.isPending ? <Loading kind="rows" label={t(lang, 'loading')} /> : list.isError ? <ErrorView message={errorText(list.error, lang)} retryLabel={t(lang, 'retry')} onRetry={() => { list.refetch(); }} />
        : list.data.items.filter((u) => u.id !== card?.id).length ? list.data.items.filter((u) => u.id !== card?.id).map(show) : <Text style={{ color: colors.muted }}>{t(lang, 'cuEmpty')}</Text>}
    </ScrollView>
  );
}

const group = (entries: PriceSheetEntry[], action: PriceSheetEntry['action']) => entries.filter((e) => e.action === action);

/** Managers: the changes a price sheet would make (new, changed, no longer listed). Apply it, or discard it. Nothing is saved before Apply. */
// Row problems of a price sheet in plain words (same wording as the website).
const ROW_ERRORS: Record<string, { ar: string; en: string }> = {
  price: { ar: 'سعر ناقص أو مش مفهوم', en: 'Missing or unreadable price' },
  area: { ar: 'مساحة مش مفهومة', en: 'Unreadable area' },
  property_type: { ar: 'نوع مش معروف (أو موديل من غير نوع)', en: 'Unknown type (or a model without a type)' },
  status: { ar: 'حالة مش مفهومة (متاحة / اتباعت)', en: 'Unreadable status (available / sold)' },
};

export function PriceSheetScreen() {
  const { colors } = useTheme();
  const lang = currentLang();
  const qc = useQueryClient();
  const nav = useNavigation<NativeStackNavigationProp<RootStackParams>>();
  const { projectId, sheetId } = useRoute<RouteProp<RootStackParams, 'PriceSheet'>>().params;
  const q = useQuery({ queryKey: ['price-sheet', sheetId], queryFn: () => api.priceSheet(projectId, sheetId) });
  const [sold, setSold] = useState<string[]>([]);
  const finish = async (text: string) => {
    await Promise.all(['price-sheets', 'price-sheet', 'project', 'catalogue', 'units'].map((k) => qc.invalidateQueries({ queryKey: [k] })));
    toast(text);
    nav.goBack();
  };
  const apply = useMutation({ mutationFn: () => api.applyPriceSheet(projectId, sheetId, sold), onSuccess: (r) => finish(t(lang, 'psApplied').replace('{c}', String(r.created)).replace('{u}', String(r.updated)).replace('{s}', String(r.sold))), onError: (e) => toast(errorText(e, lang), true) });
  const discard = useMutation({ mutationFn: () => api.discardPriceSheet(projectId, sheetId), onSuccess: () => finish(t(lang, 'psDiscarded')), onError: (e) => toast(errorText(e, lang), true) });
  if (q.isPending) return <Loading kind="rows" label={t(lang, 'loading')} />;
  if (q.isError && !q.data) return <ErrorView message={errorText(q.error, lang)} retryLabel={t(lang, 'retry')} onRetry={() => { q.refetch(); }} />;
  const sheet = q.data.sheet;
  const live = sheet.status === 'preview';
  const s = sheet.summary;
  const line = (e: PriceSheetEntry) => `${e.devCode ?? e.code ?? '—'} · ${e.type ?? ''}${e.bedrooms !== null ? ` · ${e.bedrooms}` : ''}${e.area ? ` · ${e.area}${e.areaTo ? `–${e.areaTo}` : ''} m²` : ''}`;
  const sections: [PriceSheetEntry['action'], StringKey][] = [['new', 'psNew'], ['changed', 'psChanged']];
  return (
    <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={styles.body}>
      {sheet.source === 'ai' ? <Text testID="ps-ai" style={{ color: colors.danger }}>{t(lang, 'psAiNote')}</Text> : null}
      <Text style={{ color: colors.muted }}>{sheet.fileName ?? ''} · {rowDate(lang, sheet.createdAt)}</Text>
      <Text testID="ps-summary" style={{ color: colors.text }}>🆕 {s.new ?? 0} · ✏️ {s.changed ?? 0} · ➖ {s.removed ?? 0} · ✅ {s.same ?? 0} · ⚠️ {(s.invalid ?? 0) + (s.repeated ?? 0)}</Text>
      {sections.map(([action, key]) => group(sheet.entries, action).length ? (
        <Card key={action}>
          <Text variant="body" weight="bold" style={{ color: colors.text }}>{t(lang, key)}</Text>
          {group(sheet.entries, action).map((e, i) => (
            <View key={i} style={styles.item}>
              <Text style={{ color: colors.text }}>{line(e)}</Text>
              <Text testID={`ps-${action}-${e.code ?? e.devCode ?? i}`} style={{ color: colors.primaryInk }}>
                {e.oldPrice !== null ? `${money(e.oldPrice)} → ` : e.priceFrom ? `${lang === 'ar' ? 'من' : 'from'} ` : ''}{money(e.price)}{e.sold ? ` · ${lang === 'ar' ? 'اتباعت' : 'sold'}` : ''}{!e.sold && e.oldStatus === 'sold' ? ` · ${lang === 'ar' ? 'هترجع متاحة' : 'back to available'}` : ''}
              </Text>
            </View>
          ))}
        </Card>
      ) : null)}
      {group(sheet.entries, 'removed').length ? (
        <Card>
          <Text variant="body" weight="bold" style={{ color: colors.text }}>{t(lang, 'psRemoved')}</Text>
          <Text variant="caption" style={{ color: colors.muted }}>{t(lang, 'psRemovedHint')}</Text>
          {group(sheet.entries, 'removed').map((e) => {
            const on = e.listingId !== null && sold.includes(e.listingId);
            return (
              <View key={e.listingId ?? e.code} style={styles.row}>
                <Text style={[styles.flex, { color: colors.text }]}>{line(e)} · {money(e.oldPrice)}</Text>
                <Button testID={`ps-sold-${e.code}`} size="sm" variant={on ? 'primary' : 'secondary'} disabled={!live} label={lang === 'ar' ? 'اتباعت' : 'Sold'} onPress={() => { if (e.listingId) setSold(on ? sold.filter((x) => x !== e.listingId) : [...sold, e.listingId]); }} />
              </View>
            );
          })}
        </Card>
      ) : null}
      {sheet.entries.some((e) => e.action === 'invalid' || e.action === 'repeated') ? (
        <Card>
          <Text variant="body" weight="bold" style={{ color: colors.text }}>⚠️ {t(lang, 'psInvalid')}</Text>
          {sheet.entries.filter((e) => e.action === 'invalid' || e.action === 'repeated').map((e, i) => <Text key={i} style={{ color: colors.muted }}>{t(lang, 'psRow')} {e.row}: {(e.error && ROW_ERRORS[e.error]?.[lang]) || e.error || e.devCode || (e.action === 'repeated' ? (lang === 'ar' ? 'مكرر في الشيت' : 'Repeated in the sheet') : e.action)}</Text>)}
        </Card>
      ) : null}
      {live ? (
        <>
          <Button testID="ps-apply" label={t(lang, 'psApply')} loading={apply.isPending} disabled={discard.isPending} onPress={() => apply.mutate()} />
          <Button testID="ps-discard" variant="secondary" label={t(lang, 'psDiscard')} disabled={apply.isPending} loading={discard.isPending} onPress={() => discard.mutate()} />
        </>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  body: { padding: spacing.lg, gap: spacing.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  item: { gap: 2 },
  flex: { flex: 1 },
});
