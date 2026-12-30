import { track } from '../analytics';
import React, { useEffect, useRef, useState } from 'react';
import { timed } from '../usage';
import { StyleSheet, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { AppText as Text, AppTextInput as TextInput } from '../components/AppText';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigation, useRoute } from '@react-navigation/native';
import type { RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { ApiClientError, PlanLockedError, contactPhoneSchema } from '@wehdathub/shared';
import type { ApiLead } from '@wehdathub/shared';
import { api } from '../api';
import { currentLang, useAuth } from '../auth';
import { usePlanLock } from '../planLock';
import { usePlanState } from '../planState';
import { teamOptions } from '../queries';
import { useRightsState } from '../rights';
import { Button } from '../components/Button';
import { Chips } from '../components/Chips';
import { Field } from '../components/Field';
import { PhoneField } from '../components/PhoneField';
import { LeadRequestFields } from '../components/LeadRequestFields';
import { toast } from '../components/Toast';
import { ChoiceSheet } from '../components/Sheet';
import type { ChoiceAsk } from '../components/Sheet';
import type { LeadRequestCriteria } from '@wehdathub/shared';
import { errorText } from '../errors';
import { t } from '../i18n';
import type { RootStackParams } from '../navigation';
import { radius, spacing, useTheme } from '../theme';
import { sx } from '../sharedStyles';

const KINDS: ApiLead['kind'][] = ['buyer', 'tenant', 'seller', 'landlord'];
/** The "leave unassigned" choice in the assignee chips (a broker id is never this). */
const NO_ASSIGNEE = '__none__';
const KIND_LABEL: Record<ApiLead['kind'], [string, string]> = { buyer: ['مشتري', 'Buyer'], tenant: ['مستأجر', 'Tenant'], seller: ['بائع', 'Seller'], landlord: ['مؤجر', 'Landlord'] };
const isPortalEnquiry = (s: string) =>
  /(?:new\s+enquiry\s+on|استفسار\s+جديد\s+(?:على|من|في))\s+(bayut|dubizzle|nawy|property\s*finder|بيوت|دوبيزل|ناوي|بروبرتي\s*فايندر)(?=\s|$|[.,!])/i.test(s)
  && /https?:\/\/[^\s<>"']+/i.test(s);

export function NewLeadScreen() {
  const { colors } = useTheme();
  const lang = currentLang();
  const nav = useNavigation<NativeStackNavigationProp<RootStackParams>>();
  const qc = useQueryClient();
  const picked = useRoute<RouteProp<RootStackParams, 'NewLead'>>().params;
  // Kept from the first opening: coming back from the contact picker brings new params without it.
  const reviewItem = useRef(picked?.reviewItem).current;
  const phoneRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const planState = usePlanState();
  // Owner and manager (not a solo workspace) choose who gets the new lead before saving.
  const me = useAuth((s) => s.broker);
  const { rights, workspace } = useRightsState();
  const pickAssignee = (rights.manager || rights.agencyOwner) && !(workspace?.solo || workspace?.mode === 'solo');
  const team = useQuery(teamOptions(pickAssignee));
  const campaigns = useQuery({ queryKey: ['campaigns', 'pick'], queryFn: () => api.campaignPick(), staleTime: 60_000 });
  const [campaignId, setCampaignId] = useState('');
  const [assignee, setAssignee] = useState('');
  useEffect(() => {
    if (planState.phase === 'readonly') {
      usePlanLock.getState().show(new PlanLockedError('plan_readonly'));
      if (nav.canGoBack()) nav.goBack();
    }
  }, [planState.phase, nav]);
  const [name, setName] = useState(picked?.name ?? '');
  const [phone, setPhone] = useState(picked?.phone ?? '');
  const [extraPhones, setExtraPhones] = useState<string[]>([]);
  const pastedPhone = useRef<string | undefined>(undefined);
  // Coming back from the contact picker re-uses this mounted screen with new params.
  useEffect(() => {
    if (picked?.phone) {
      setName(picked.name ?? '');
      setPhone(picked.phone);
      setExtraPhones([]);
      pastedPhone.current = undefined;
    }
  }, [picked]);
  const [kind, setKind] = useState<ApiLead['kind']>(picked?.kind ?? 'buyer');
  const [notes, setNotes] = useState(picked?.notes ?? '');
  const [requestCriteria, setRequestCriteria] = useState<LeadRequestCriteria>({});
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [paste, setPaste] = useState(picked?.paste ?? '');
  const [filling, setFilling] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [ask, setAsk] = useState<ChoiceAsk | null>(null);
  // Where to go if the "reopen?" sheet is closed without a choice: the lead is already saved.
  const onDismiss = useRef<(() => void) | null>(null);
  const autoFilled = useRef(false);

  const fill = async () => {
    setFilling(true);
    setMessage(null);
    try {
      const r = await timed('lead_paste', () => api.extractLead(paste.trim()));
      // A portal enquiry (managers and the owner): its own screen, not this form.
      if (r.portal) return nav.replace('PortalEnquiry', { message: paste.trim(), enquiry: r.enquiry, ...(reviewItem ? { reviewItem } : {}) });
      if (r.name) setName(r.name);
      const previousPastedPhone = pastedPhone.current;
      pastedPhone.current = r.phones[0];
      setPhone((current) => r.phones[0] || (current === previousPastedPhone ? '' : current));
      if (r.kind) setKind(r.kind);
      setExtraPhones(r.phones.slice(1, 3));
      const criteria = r.requestCriteria;
      if (criteria) setRequestCriteria((cur) => cur.place || cur.type || cur.budget ? cur : criteria);
      if (r.note) setNotes((cur) => (cur ? `${cur}\n${r.note}` : r.note));
      // The AI was down: only the numbers were found, so say so instead of "filled from the message".
      setNotice(r.aiFailed ? t(lang, 'aiBlocked') : t(lang, 'pasteDone'));
    } catch (e) {
      setMessage(errorText(e, lang));
    } finally {
      setFilling(false);
    }
  };

  useEffect(() => {
    if (autoFilled.current || !picked?.paste?.trim() || !isPortalEnquiry(picked.paste)) return;
    autoFilled.current = true;
    void fill();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const save = async (allowErased = false) => {
    if (saving) return;
    setMessage(null);
    if (![phone, ...extraPhones.filter((p) => p.trim())].every((p) => contactPhoneSchema.safeParse(p.trim()).success)) return setMessage(t(lang, 'badNumber'));
    if (pickAssignee && !assignee) return setMessage(t(lang, 'nl_pickAssignee'));
    setSaving(true);
    try {
      track('lead_save_started');
      const assignTo = assignee === NO_ASSIGNEE ? null : assignee;
      const r = await api.createLead({ phone1: phone.trim(), phone2: extraPhones[0]?.trim() || undefined, phone3: extraPhones[1]?.trim() || undefined, name: name.trim() || undefined, kind, requestCriteria, notes: notes.trim() || undefined, ...(pickAssignee ? { assignTo } : {}), ...(allowErased ? { allowErased: true } : {}), ...(campaignId ? { campaignId } : {}), ...(reviewItem ? { reviewItem } : {}) });
      if (r.outcome === 'created') track('lead_created');
      if (r.outcome === 'merged') {
        toast(r.wasClosed
          ? (r.previousStage === 'won'
            ? (lang === 'ar' ? 'العميل ده اشترى قبل كده — تقدر تضيف له طلب جديد دلوقتي' : 'Returning won client — you can add a new requirement now')
            : (lang === 'ar' ? 'العميل ده كان مقفول قبل كده — راجع المرحلة وحدّد خطوة جديدة' : 'Returning client matched a closed lead — review stage & set a next step'))
          : t(lang, 'leadMerged'));
      }
      for (const key of ['leads', 'today', 'inbox', 'clientRequests', ...(reviewItem ? ['reviewList'] : [])]) await qc.invalidateQueries({ queryKey: [key] });
      if (r.requestError) toast(t(lang, 'requestSaveWarning'), true);
      if (r.outcome === 'merged' && r.wasClosed && r.previousStage !== 'won') {
        const stay = () => { onDismiss.current = null; nav.replace('Lead', { ref: r.lead.ref }); };
        onDismiss.current = stay;
        setAsk({
          title: lang === 'ar' ? 'العميل ده كان مقفول قبل كده، تحب تعيد فتحه؟' : 'This client was closed before. Reopen it?',
          actions: [
            {
              label: lang === 'ar' ? 'افتحه كـ «تم التواصل» وحدّد ميعاد' : 'Reopen as contacted and schedule',
              testID: 'lead-reopen-schedule',
              onPress: async () => {
                onDismiss.current = null;
                try {
                  await api.leadStage(r.lead.ref, r.lead.version, 'contacted');
                  for (const key of ['leads', 'today', 'inbox', 'clientRequests']) await qc.invalidateQueries({ queryKey: [key] });
                  nav.replace('Lead', { ref: r.lead.ref, schedule: 'call' });
                } catch (e) {
                  toast(errorText(e, lang), true);
                  stay();
                }
              },
            },
            { label: lang === 'ar' ? 'سيبه مقفول' : 'Keep it closed', testID: 'lead-stay-closed', onPress: stay },
          ],
        });
        return;
      }
      nav.replace('Lead', { ref: r.lead.ref, ...(r.outcome === 'merged' && r.wasClosed ? { addRequest: true } : {}) });
    } catch (e) {
      if (e instanceof ApiClientError && e.code === 'colleague') return setMessage(t(lang, 'leadColleague'));
      if (e instanceof ApiClientError && e.code === 'erased_before') return setAsk({ title: t(lang, 'erasedAsk'), actions: [{ label: t(lang, 'erasedSave'), testID: 'lead-save-erased', onPress: () => { save(true); } }] });
      if (e instanceof ApiClientError && (e.code === 'phone_invalid' || e.code === 'phone_required')) return setMessage(t(lang, 'badNumber'));
      setMessage(errorText(e, lang));
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={[sx.flex1, { backgroundColor: colors.bg }]}>
      <KeyboardAwareScrollView style={sx.flex1} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" bottomOffset={spacing.xl + 48}>
      <View style={[styles.panel, { borderColor: colors.border, backgroundColor: colors.card }]}>
        <Button testID="from-contacts" size="sm" variant="secondary" label={t(lang, 'fromContacts')} onPress={() => nav.navigate('Contacts')} />
        <Field label={t(lang, 'pasteFrom')} value={paste} onChangeText={setPaste} multiline testID="lead-paste" placeholder={t(lang, 'pasteHint')} />
        <Button testID="lead-fill" size="sm" variant="secondary" label={`${t(lang, 'pasteFill')} (${lang === 'ar' ? '1 رصيد' : '1 credit'})`} onPress={fill} disabled={filling || !paste.trim()} />
        {notice ? <Text style={{ color: colors.primaryInk }}>{notice}</Text> : null}
      </View>
      <View style={[styles.panel, { borderColor: colors.border, backgroundColor: colors.card }]}>
        <Field label={t(lang, 'leadName')} value={name} onChangeText={setName} testID="lead-name" returnKeyType="next" submitBehavior="submit" onSubmitEditing={() => phoneRef.current?.focus()} />
        <PhoneField ref={phoneRef} lang={lang} label={t(lang, 'leadPhone')} value={phone} onChangeText={setPhone} testID="lead-phone" returnKeyType="done" />
        {extraPhones.map((p, i) => <PhoneField lang={lang} key={i} label={`${t(lang, 'leadPhone')} ${i + 2}`} value={p} onChangeText={(value) => setExtraPhones((phones) => phones.map((current, j) => i === j ? value : current))} testID={`lead-phone-${i + 2}`} />)}
        <Chips<ApiLead['kind']> options={KINDS.map((k) => ({ value: k, label: KIND_LABEL[k][lang === 'ar' ? 0 : 1] }))} value={kind} onChange={setKind} />
        {kind === 'buyer' || kind === 'tenant' ? <LeadRequestFields lang={lang} tenant={kind === 'tenant'} expanded value={requestCriteria} onChange={setRequestCriteria} /> : null}
        <Field label={t(lang, 'leadNotes')} value={notes} onChangeText={setNotes} multiline />
        {campaigns.data?.items.length ? <>
          <Text style={{ color: colors.muted }}>{t(lang, 'cp_pick')}</Text>
          <Chips<string> testID="lead-campaign" options={[{ value: '', label: t(lang, 'cp_pickAuto') }, ...campaigns.data.items.map((c) => ({ value: c.id, label: c.name }))]} value={campaignId} onChange={setCampaignId} />
        </> : null}
        {pickAssignee ? <>
          <Text style={{ color: colors.muted }}>{t(lang, 'nl_assignQ')}</Text>
          <Chips<string> testID="lead-assignee" required invalid={Boolean(message) && !assignee} value={assignee}
            onChange={setAssignee}
            options={[
              ...(me?.id ? [{ value: me.id, label: t(lang, 'nl_assignMe') }] : []),
              ...(team.data?.items ?? []).filter((m) => !m.me && !m.away).map((m) => ({ value: m.id, label: m.name })),
              { value: NO_ASSIGNEE, label: t(lang, 'nl_unassigned') },
            ]} />
        </> : null}
      </View>
      {message ? <Text testID="lead-form-message" style={{ color: colors.danger }}>{message}</Text> : null}
      <ChoiceSheet ask={ask} onClose={() => {
        setAsk(null);
        const leave = onDismiss.current;
        // A choice closes the sheet first and then runs, so wait a tick to see whether one was made.
        if (leave) setTimeout(() => { if (onDismiss.current === leave) leave(); }, 0);
      }} cancelLabel={t(lang, 'cancel')} testID="lead-erased-sheet" />
      </KeyboardAwareScrollView>
      <View style={[styles.footer, { backgroundColor: colors.bg, borderTopColor: colors.border }]}>
        <Button testID="lead-save" label={t(lang, 'save')} onPress={() => save()} loading={saving} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.lg, gap: spacing.md },
  footer: { padding: spacing.md, borderTopWidth: 1 },
  panel: { borderRadius: radius.card, borderWidth: 1, padding: spacing.md, gap: spacing.sm },
});
