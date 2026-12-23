import React, { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Lang, LeadOffer, LeadStage } from '@wehdathub/shared';
import { api } from '../api';
import { errorText } from '../errors';
import { stageLabel } from '../i18n';
import { newRequestId } from '../leadCommand';
import { spacing, useTheme } from '../theme';
import { sx } from '../sharedStyles';
import { AppText as Text } from './AppText';
import { Button } from './Button';
import { Chips } from './Chips';
import { DateField } from './DayPicker';
import { Expandable } from './Expandable';
import { Field } from './Field';
import { Pill } from './Pill';
import { ErrorView, Loading } from './StateViews';

const STATUS: Record<LeadOffer['status'], [string, string, 'ok' | 'warn' | 'neutral']> = {
  open: ['مفتوح', 'Open', 'ok'], expired: ['المدة خلصت', 'Expired', 'warn'], countered: ['اترد عليه', 'Countered', 'neutral'],
  accepted: ['اتقبل', 'Accepted', 'ok'], declined: ['اترفض', 'Declined', 'neutral'],
};
const EMPTY = { amount: '', by: 'client' as LeadOffer['by'], validUntil: '', deposit: '', unit: '' };

/** The offers on a lead, newest first, with one short form. The stage only moves when the person presses the suggestion (onStage). */
export function LeadOffers({ leadRef, canWork, lang, onStage }: { leadRef: string; canWork: boolean; lang: Lang; onStage: (stage: LeadStage) => void }) {
  const l = (ar: string, en: string) => (lang === 'ar' ? ar : en);
  const { colors } = useTheme();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['lead', leadRef, 'offers'], queryFn: () => api.leadOffers(leadRef) });
  const [form, setForm] = useState<typeof EMPTY | null>(null);
  const saveId = useRef(newRequestId());
  const refresh = () => qc.invalidateQueries({ queryKey: ['lead', leadRef] });
  const save = useMutation({
    mutationFn: (f: typeof EMPTY) => api.addLeadOffer(leadRef, { ...f, requestId: saveId.current }),
    onSuccess: async () => { saveId.current = newRequestId(); setForm(null); await refresh(); },
  });
  const reply = useMutation({ mutationFn: (o: { id: string; status: 'accepted' | 'declined' }) => api.answerLeadOffer(leadRef, o.id, o.status), onSettled: refresh });
  const items = q.data?.items ?? [];
  const suggested = q.data?.suggestStage;
  const set = (part: Partial<typeof EMPTY>) => setForm((f) => ({ ...(f ?? EMPTY), ...part }));
  const failed = save.error ?? reply.error;
  if (q.isPending) return <Loading kind="lines" label={l('بنحمّل', 'Loading')} />;
  if (q.isError) return <ErrorView message={errorText(q.error, lang)} retryLabel={l('جرب تاني', 'Try again')} onRetry={async () => { await q.refetch(); }} />;
  return (
    <View style={styles.box}>
      {items.length ? null : <Text style={{ color: colors.muted }}>{l('سجّل عرض العميل أو رد المالك، وهنفكرك قبل ما يخلص بيوم.', "Record the client's offer or the owner's reply. You'll be reminded a day before it ends.")}</Text>}
      {items.map((o) => {
        const [ar, en, tone] = STATUS[o.status];
        const more = [o.by === 'owner' ? l('المالك', 'Owner') : l('العميل', 'Client'), o.unit, o.depositText ? `${l('عربون', 'Deposit')} ${o.depositText}` : null, o.validUntil ? `${l('لحد', 'Until')} ${o.validUntil}` : null].filter(Boolean).join(' · ');
        return (
          <View key={o.id} testID={`offer-${o.status}`} style={[styles.row, { borderBottomColor: colors.border }]}>
            <View style={styles.head}><Text weight="bold" style={{ color: colors.text }}>{o.amountText}</Text><Pill tone={tone} label={l(ar, en)} /></View>
            <Text variant="caption" style={{ color: colors.muted }}>{more}</Text>
            {canWork && (o.status === 'open' || o.status === 'expired') ? (
              <View style={styles.pair}>
                {(['accepted', 'declined'] as const).map((status) => (
                  <View key={status} style={sx.flex1}>
                    <Button size="sm" variant="secondary" testID={`offer-${status}-${o.id}`} label={l(STATUS[status][0], STATUS[status][1])} disabled={reply.isPending}
                      loading={reply.isPending && reply.variables?.id === o.id && reply.variables.status === status} onPress={() => reply.mutate({ id: o.id, status })} />
                  </View>
                ))}
              </View>
            ) : null}
          </View>
        );
      })}
      {canWork && suggested ? <Button testID="offer-stage" variant="secondary" label={l(`انقل المرحلة: ${stageLabel(lang, suggested)}`, `Move to ${stageLabel(lang, suggested)}`)} onPress={() => onStage(suggested)} /> : null}
      {failed ? <Text testID="offer-error" style={{ color: colors.danger }}>{errorText(failed, lang)}</Text> : null}
      {canWork && !form ? <Button testID="offer-add" variant="secondary" label={items.length ? l('عرض جديد أو رد', 'New offer or reply') : l('سجّل عرض', 'Record an offer')} onPress={() => set({ unit: items[0]?.unit ?? '' })} /> : null}
      <Expandable open={canWork && Boolean(form)}>
        <View style={styles.box}>
          <Field testID="offer-amount" label={l('المبلغ *', 'Amount *')} required value={form?.amount ?? ''} onChangeText={(amount) => set({ amount })} placeholder={l('مثلاً 5 مليون', 'e.g. 5 million')} />
          <Chips<LeadOffer['by']> options={[{ value: 'client', label: l('عرض العميل', "Client's offer") }, { value: 'owner', label: l('عرض المالك', "Owner's offer") }]} value={form?.by ?? 'client'} onChange={(by) => set({ by })} />
          <DateField testID="offer-until" lang={lang} label={l('ساري لحد (اختياري)', 'Valid until (optional)')} value={form?.validUntil ?? ''} onChange={(validUntil) => set({ validUntil })} />
          <Field label={l('العربون (اختياري)', 'Deposit (optional)')} value={form?.deposit ?? ''} onChangeText={(deposit) => set({ deposit })} />
          <Field label={l('كود الوحدة (اختياري)', 'Unit code (optional)')} autoCapitalize="characters" value={form?.unit ?? ''} onChangeText={(unit) => set({ unit })} />
          <View style={styles.pair}>
            <View style={sx.flex1}><Button testID="offer-save" label={l('حفظ العرض', 'Save the offer')} loading={save.isPending} disabled={!form?.amount.trim()} onPress={() => { if (form) save.mutate(form); }} /></View>
            <View style={sx.flex1}><Button variant="secondary" label={l('إلغاء', 'Cancel')} disabled={save.isPending} onPress={() => { setForm(null); save.reset(); }} /></View>
          </View>
        </View>
      </Expandable>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: spacing.sm },
  row: { gap: spacing.xs, paddingBottom: spacing.sm, borderBottomWidth: StyleSheet.hairlineWidth },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  pair: { flexDirection: 'row', gap: spacing.sm },
});
