import React, { useEffect, useState } from 'react';
import { Screen } from '../components/Screen';
import { InfoRow } from '../components/InfoRow';
import { ScrollView, StyleSheet } from 'react-native';
import { AppText as Text } from '../components/AppText';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigation, useRoute } from '@react-navigation/native';
import type { RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { ApiClientError, contactPhoneSchema } from '@wehdathub/shared';
import type { PortalEnquiryRead } from '@wehdathub/shared';
import { api } from '../api';
import { currentLang } from '../auth';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { Chips } from '../components/Chips';
import { PhoneField } from '../components/PhoneField';
import { Loading } from '../components/StateViews';
import { StatusBanner } from '../components/StatusBanner';
import { toast } from '../components/Toast';
import { errorText } from '../errors';
import { t } from '../i18n';
import { teamOptions } from '../queries';
import { isSoloWorkspace, useRightsState } from '../rights';
import type { RootStackParams } from '../navigation';
import { spacing, useTheme } from '../theme';

/**
 * A portal enquiry (Bayut, Dubizzle, Nawy) pasted or shared in, for managers and the owner: shows what the message states,
 * then keeps it; with the client's phone and a broker it becomes a lead in the same step.
 */
export function PortalEnquiryScreen() {
  const { colors } = useTheme();
  const lang = currentLang();
  const nav = useNavigation<NativeStackNavigationProp<RootStackParams>>();
  const qc = useQueryClient();
  const { message, enquiry: given, reviewItem } = useRoute<RouteProp<RootStackParams, 'PortalEnquiry'>>().params;
  const [enquiry, setEnquiry] = useState<PortalEnquiryRead | null>(given ?? null);
  const [phone, setPhone] = useState('');
  const [brokerId, setBrokerId] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const { rights, workspace } = useRightsState();
  const team = useQuery(teamOptions(!isSoloWorkspace(workspace) && (rights.team || rights.manager || rights.agencyOwner || rights.teamLead)));

  useEffect(() => {
    if (enquiry) return;
    let gone = false;
    api.readPortalEnquiry(message).then((r) => { if (!gone) setEnquiry(r); }).catch((e) => {
      if (!gone) setError(e instanceof ApiClientError && e.status === 422 ? t(lang, 'peNotEnquiry') : errorText(e, lang));
    });
    return () => { gone = true; };
  }, [enquiry, message, lang]);

  const save = async () => {
    setError(null);
    const p = phone.trim();
    if (!p) return setError(t(lang, 'peNeedPhone'));
    if (!contactPhoneSchema.safeParse(p).success) return setError(t(lang, 'badNumber'));
    setSaving(true);
    try {
      const r = await api.savePortalEnquiry({ message, phone: p, brokerId: brokerId || undefined });
      // Saved: it leaves the review list. A failure here only leaves it listed.
      if (reviewItem) await api.reviewDone(reviewItem).then(() => qc.invalidateQueries({ queryKey: ['reviewList'] })).catch(() => undefined);
      await Promise.all([qc.invalidateQueries({ queryKey: ['portal'] }), qc.invalidateQueries({ queryKey: ['leads'] })]);
      toast(r.assigned ? t(lang, 'peSavedLead') : r.deduped ? t(lang, 'peRepeat') : t(lang, 'peSavedOpen'));
      if (r.assigned && r.leadRef) nav.replace('Lead', { ref: r.leadRef });
      else nav.replace('Portal');
    } catch (e) {
      if (e instanceof ApiClientError && (e.code === 'phone_invalid')) setError(t(lang, 'badNumber'));
      else if (e instanceof ApiClientError && e.code === 'not_enquiry') setError(t(lang, 'peNotEnquiry'));
      else setError(errorText(e, lang));
    } finally {
      setSaving(false);
    }
  };

  const brokers = (team.data?.items ?? []).filter((m) => !m.away);
  return (
    <Screen>
      <ScrollView keyboardDismissMode="on-drag" contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {!enquiry && !error ? <Loading label={t(lang, 'peReading')} /> : null}
        {enquiry ? (
          <>
            <Card style={styles.card}>
              <Text testID="pe-portal" variant="heading" style={{ color: colors.text }}>{t(lang, 'pePortal')}: {enquiry.portal}</Text>
              <InfoRow testID="pe-name" label={t(lang, 'peName')} value={enquiry.name} />
              <InfoRow testID="pe-listing" label={t(lang, 'peListing')} value={enquiry.listingNo} />
              <Text testID="pe-link" variant="caption" style={{ color: colors.muted }} numberOfLines={2}>{t(lang, 'peLink')}: {enquiry.link}</Text>
            </Card>
            <PhoneField lang={lang} label={t(lang, 'pePhone')} value={phone} onChangeText={setPhone} testID="pe-phone" required />
            <Text variant="bodySm" weight="bold" style={{ color: colors.text }}>{t(lang, 'peBroker')}</Text>
            {team.isPending ? <Text variant="caption" style={{ color: colors.muted }}>{t(lang, 'loading')}</Text> : null}
            <Chips<string> testID="pe-broker" options={[{ value: 'round_robin', label: t(lang, 'peRoundRobin') }, ...brokers.map((m) => ({ value: m.id, label: m.me ? `${m.name} (${t(lang, 'me')})` : m.name }))]} value={brokerId} onChange={(v) => setBrokerId(v === brokerId ? '' : v)} />
          </>
        ) : null}
        {error ? <StatusBanner testID="pe-error" tone="danger" message={error} /> : null}
        <Button testID="pe-save" label={t(lang, 'peSave')} onPress={save} loading={saving} disabled={saving || !enquiry} />
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, padding: spacing.lg, gap: spacing.md },
  card: { padding: spacing.md, gap: spacing.sm },
});
