import { track } from '../analytics';
import { PressableScale } from '../components/PressableScale';
import { ActionDock } from '../components/ActionDock';
import { ChoiceSheet, Sheet, type ChoiceAsk } from '../components/Sheet';
import React, { useEffect, useState } from 'react';
import { timed, usage, useScreenLoad } from '../usage';
import { UnitLifecycle } from '../components/UnitLifecycle';
import { UnitPrivateForms } from '../components/UnitPrivateForms';
import { Image, Linking, Modal, ScrollView, Share, StyleSheet, View } from 'react-native';
import { AppText as Text } from '../components/AppText';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigation, useRoute } from '@react-navigation/native';
import type { NativeStackNavigationProp, NativeStackScreenProps } from '@react-navigation/native-stack';
import { ApiClientError, currencyLabel, formatEgp, formatUnitPrice, looksLikePhone } from '@wehdathub/shared';
import type { ApiUnitDetail, UnitStatus } from '@wehdathub/shared';
import { api } from '../api';
import { currentLang, useAuth } from '../auth';
import { API_BASE_URL } from '../config';
import { meOptions } from '../queries';
import { adt } from '../adText';
import { Button } from '../components/Button';
import { Chips } from '../components/Chips';
import { Field } from '../components/Field';
import { OwnerConfirm } from '../components/OwnerConfirm';
import { LeadPicker } from '../components/LeadPicker';
import { useRights } from '../rights';
import { priceNumber } from '../unitRules';
import { py } from '../paymentText';
import type { ApiLead } from '@wehdathub/shared';
import { waNumber } from '../components/ContactRow';
import { ClientLinkModal } from '../components/ClientLinkModal';
import { ShareMessageModal } from '../components/ShareMessageModal';
import { PhotoGallery, useGalleryHeight } from '../components/PhotoGallery';
import { takePhoto } from '../components/SharedPhoto';
import { SmartImage } from '../components/SmartImage';
import { Chevron, Icon } from '../components/Icon';
import type { IconName } from '../components/Icon';
import { MAX_WIDTH, useRoomWidth } from '../layout';
import { DURATION } from '../motion';
import { PhoneText } from '../components/PhoneText';
import { Pill } from '../components/Pill';
import { Chip } from '../components/Chip';
import { PreviousShare, SentLinkHistory, sentLinkFocus } from '../components/SentLinkHistory';
import { Section, SectionGroup } from '../components/Section';
import { sharePhotos } from '../sharePhotos';
import { authHeaders, sampleStop } from '../sample';
import { ErrorView, Loading } from '../components/StateViews';
import { errorText } from '../errors';
import { t } from '../i18n';
import { featureChip } from '../featureLabels';
import { ALL_TYPES, FINISHING, FURNISHING, labelOf } from '../unitOptions';
import { floorFact } from '../unitRules';
import type { RootStackParams } from '../navigation';
import { wantsRtl } from '../direction';
import { radius, spacing, typeScale, useTheme, withAlpha } from '../theme';
import { clientLang } from '../prefs';
import { toast } from '../components/Toast';
import { sendUnitToClient } from '../sendToClient';

type FlyerKind = 'dark' | 'light' | 'nobrand';

function ReportUnitCard({ unit }: { unit: ApiUnitDetail }) {
  const lang = currentLang();
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<'price_change' | 'sold' | 'unavailable'>('price_change');
  const [suggestedPrice, setSuggestedPrice] = useState('');
  const [currency, setCurrency] = useState('EGP');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  const submit = async () => {
    if (busy) return;
    if (kind === 'price_change' && !(priceNumber(suggestedPrice) > 0)) {
      toast(lang === 'ar' ? 'اكتب السعر الجديد' : 'Enter the new price', true);
      return;
    }
    setBusy(true);
    try {
      await api.reportUnit(unit.code, {
        kind,
        ...(kind === 'price_change' ? { suggestedPrice: priceNumber(suggestedPrice), suggestedCurrency: currency } : {}),
        ...(note.trim() ? { note: note.trim() } : {}),
      });
      setSent(true);
      setOpen(false);
      toast(lang === 'ar' ? 'اتبلغت الإدارة للمراجعة' : 'Sent for review');
    } catch (e) {
      toast(errorText(e, lang), true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Section testID="report-unit" title={lang === 'ar' ? 'بلّغ عن تغيير سعر أو بيع' : 'Report price change / Sold'}
      value={sent ? <Pill tone="warn" label={lang === 'ar' ? 'قيد المراجعة' : 'Under review'} /> : undefined} open={open} onToggle={setOpen}>
      <Chips<'price_change' | 'sold' | 'unavailable'> options={[
        { value: 'price_change', label: lang === 'ar' ? 'السعر اتغير' : 'Price changed' },
        { value: 'sold', label: lang === 'ar' ? 'اتباعت أو اتأجرت' : 'Sold / Rented' },
        { value: 'unavailable', label: lang === 'ar' ? 'مش متاحة' : 'Unavailable' },
      ]} value={kind} onChange={setKind} />
      {kind === 'price_change' ? <>
        <Field label={lang === 'ar' ? 'السعر الجديد' : 'New price'} value={suggestedPrice} onChangeText={setSuggestedPrice} keyboardType="numeric" />
        <Chips value={currency} options={['EGP', 'USD', 'EUR'].map((c) => ({ value: c, label: c }))} onChange={setCurrency} />
      </> : null}
      <Field label={lang === 'ar' ? 'ملاحظة (اختياري)' : 'Note (optional)'} value={note} onChangeText={setNote} maxLength={500} />
      <Button testID="submit-unit-report" label={lang === 'ar' ? 'ابعت للمراجعة' : 'Send for review'} loading={busy} onPress={submit} />
    </Section>
  );
}

function ColleagueUnitEdit({ unit, edit }: { unit: ApiUnitDetail; edit: NonNullable<ApiUnitDetail['colleagueEdit']> }) {
  const lang = currentLang();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [version, setVersion] = useState(edit.version);
  const [price, setPrice] = useState('');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState(unit.status);
  const [busy, setBusy] = useState(false);
  const start = () => {
    setVersion(edit.version);
    setPrice(unit.price === null ? '' : String(unit.price));
    setDescription(edit.description ?? '');
    setStatus(unit.status);
    setOpen(true);
  };
  const save = async () => {
    const nextPrice = price.trim() === '' ? null : priceNumber(price);
    if (nextPrice !== null && (!Number.isFinite(nextPrice) || nextPrice <= 0)) {
      toast(lang === 'ar' ? 'اكتب سعر صحيح.' : 'Enter a valid price.', true);
      return;
    }
    setBusy(true);
    try {
      await api.editColleagueUnit(unit.code, {
        version,
        ...(nextPrice !== null && nextPrice !== unit.price ? { price: nextPrice } : {}),
        ...(description !== (edit.description ?? '') ? { description } : {}),
        ...(status !== unit.status ? { status } : {}),
      });
      setOpen(false);
      await Promise.all(['unit', 'units'].map((key) => qc.invalidateQueries({ queryKey: [key] })));
    } catch (e) {
      toast(errorText(e, lang, 'unit'), true);
      if (e instanceof ApiClientError && e.status === 409) {
        setOpen(false);
        await qc.invalidateQueries({ queryKey: ['unit', unit.code] });
      }
    } finally {
      setBusy(false);
    }
  };
  if (!open) return <Button testID="edit-colleague-unit" home icon="edit" variant="quiet" label={t(lang, 'editUnit')} onPress={start} />;
  const priceLabel = `${lang === 'ar' ? 'السعر' : 'Price'} (${currencyLabel(unit.currency, lang)})`;
  return <>
    <Field label={priceLabel} value={price} onChangeText={setPrice} keyboardType="decimal-pad" />
    <Field label={lang === 'ar' ? 'الوصف' : 'Description'} value={description} onChangeText={setDescription} multiline />
    <Chips<UnitStatus> options={[
      { value: 'active', label: t(lang, 'stActive') },
      { value: 'sold', label: t(lang, 'stSold') },
      { value: 'archived', label: t(lang, 'stArchived') },
    ]} value={status} onChange={setStatus} />
    <Button testID="save-colleague-unit" label={t(lang, 'save')} onPress={save} loading={busy} />
    <Button label={t(lang, 'cancel')} variant="secondary" onPress={() => setOpen(false)} disabled={busy} />
  </>;
}

export function UnitScreen({ code }: { code?: string } = {}) {
  const { colors } = useTheme();
  const lang = currentLang();
  const nav = useNavigation<NativeStackNavigationProp<RootStackParams>>();
  const routeParams = useRoute<NativeStackScreenProps<RootStackParams, 'Unit'>['route']>().params;
  const [highlightShare, setHighlightShare] = useState(routeParams?.highlight === 'share');
  useEffect(() => {
    if (routeParams?.highlight !== 'share') return undefined;
    setHighlightShare(true);
    const timer = setTimeout(() => setHighlightShare(false), 4500);
    return () => clearTimeout(timer);
  }, [routeParams?.highlight]);
  const routeCode = routeParams?.code;
  const unitCode = code ?? routeCode ?? '';
  const unit = useQuery({ queryKey: ['unit', unitCode], queryFn: () => api.unit(unitCode) });
  useScreenLoad('unit', Boolean(unit.data));
  // Not beside a list (a wide screen passes `code`): the card stays on screen, so there is nothing to fly.
  const [opening] = useState(() => (code ? undefined : takePhoto(`unit:${unitCode}`)));
  const galleryHeight = useGalleryHeight(true);
  const screenWidth = useRoomWidth();
  // The owner's number comes only when the agency's privacy rules let this broker see it; otherwise the buttons stay hidden.
  const contact = useQuery({ queryKey: ['unit', unitCode, 'contact'], queryFn: () => api.unitContact(unitCode), retry: false, enabled: unit.isSuccess });
  const [flyer, setFlyer] = useState<string | null>(null);
  const [flyerSheetOpen, setFlyerSheetOpen] = useState(false);
  // One flyer is made at a time: while one is being made, every flyer button is disabled and only the chosen one spins.
  const [flyerBusy, setFlyerBusy] = useState<FlyerKind | null>(null);
  const [sharingFlyer, setSharingFlyer] = useState(false);
  const [flyerKind, setFlyerKind] = useState<FlyerKind>('dark');
  const makeFlyer = async (kind: FlyerKind) => {
    setFlyerBusy(kind);
    try {
      setFlyer((await timed('flyer_make', () => api.unitFlyer(unitCode, kind === 'light' ? 'light' : 'dark', kind === 'nobrand', clientLang()), { kind })).url);
      setFlyerKind(kind);
    } catch (e) {
      toast(e instanceof ApiClientError && e.status === 503 ? t(lang, 'flyerBusy') : t(lang, 'flyerFailed'), true);
    } finally {
      setFlyerBusy(null);
    }
  };
  const shareFlyer = async () => {
    if (!flyer) return;
    setSharingFlyer(true);
    try {
      if ((await sharePhotos([flyer], '', 'flyer_share', { kind: flyerKind })) === 'failed') toast(t(lang, 'flyerFailed'), true);
    } finally {
      setSharingFlyer(false);
    }
  };
  const [asking, setAsking] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [clientErr, setClientErr] = useState<string | null>(null);
  const rights = useRights();
  const [pickLead, setPickLead] = useState(false);
  const [recipient, setRecipient] = useState<ApiLead | null>(null);
  const [leadSharing, setLeadSharing] = useState(false);
  const previousShare = useQuery({
    queryKey: ['sentLinks', 'previous', unitCode, recipient?.ref],
    queryFn: ({ signal }) => api.sentLinkHistory({ unit: unitCode, leadRef: recipient?.ref, kind: 'unit', sort: 'sent' }, signal),
    enabled: pickLead && Boolean(recipient),
    retry: false,
  }).data?.rows[0];
  const sendToLead = async () => {
    if (!recipient || leadSharing) return;
    setLeadSharing(true);
    try {
      await sendUnitToClient(qc, recipient.ref, unitCode, recipient.lang ?? clientLang());
      setPickLead(false);
      setRecipient(null);
    } catch {
      toast(t(lang, 'linkFailed'), true);
    } finally {
      setLeadSharing(false);
    }
  };
  const [pickClient, setPickClient] = useState(routeParams?.firstLink === true);
  const qc = useQueryClient();
  // 403 "hidden" says whether the person can ask for access, or has already asked.
  const hidden = contact.error instanceof ApiClientError && contact.error.code === 'hidden' ? String(contact.error.extra.access ?? 'ask') : null;
  const requestAccess = async () => {
    setAsking(true);
    try {
      await api.unitAccessRequest(unitCode);
      await qc.invalidateQueries({ queryKey: ['unit', unitCode, 'contact'] });
    } catch {
      toast(t(lang, 'serverError'), true);
    } finally {
      setAsking(false);
    }
  };
  const [msgOpen, setMsgOpen] = useState(false);
  const [askOwnerOpen, setAskOwnerOpen] = useState(false);
  const [more, setMore] = useState<ChoiceAsk | null>(null);
  const ownerConfirm = useQuery({
    queryKey: ['unit', unitCode, 'owner-confirm'],
    queryFn: () => api.ownerConfirm(unitCode),
    retry: false,
    enabled: unit.isSuccess && unit.data.status === 'active' && !unit.data.isPrimary,
  });
  // The agency logo can go on the photos only when the agency has one (GET /me).
  const hasLogo = Boolean(useQuery(meOptions()).data?.agency.logoUrl);
  const sendMessage = async (text: string, logo: boolean) => {
    if (sampleStop()) { setMsgOpen(false); return; }
    const imgs = (unit.data?.images ?? []).slice(0, 6);
    const token = useAuth.getState().token;
    // With the logo the server makes each photo (bearer needed); without it the stored photos go as they are.
    const r = !imgs.length ? 'failed' : logo && hasLogo && token
      ? await sharePhotos(imgs.map((i) => `${API_BASE_URL}/api/v1/units/${encodeURIComponent(unitCode)}/ad/photos/${encodeURIComponent(i.id)}?logo=1`), text, 'unit_share', { logo: true }, authHeaders(token))
      : await sharePhotos(imgs.map((i) => i.url), text, 'unit_share');
    if (r === 'failed') {
      // Pictures failed (logged in sharePhotos): say so, then still send the text.
      if (imgs.length) toast(t(lang, 'shareFailed'), true);
      await Share.share({ message: text }).catch(() => undefined);
    }
    setMsgOpen(false);
  };
  const shareLink = async (to: string) => {
    if (sampleStop()) { setPickClient(false); return; }
    setSharing(true);
    setClientErr(null);
    try {
      const { url } = await timed('client_link', () => api.unitShareLink(unitCode, clientLang(), to || undefined), { kind: to ? 'to_client' : 'open' });
      void qc.invalidateQueries({ queryKey: ['sentLinks'] });
      setPickClient(false);
      const shared = await Share.share({ message: url });
      if (shared.action === Share.sharedAction) track('link_shared');
    } catch (e) {
      if (e instanceof ApiClientError && e.status === 422) setClientErr(t(lang, 'badRecipient'));
      else {
        setPickClient(false);
        toast(t(lang, 'linkFailed'), true);
      }
    } finally {
      setSharing(false);
    }
  };

  const back = !code ? (
    <PressableScale soft testID="unit-back" accessibilityRole="button" accessibilityLabel={t(lang, 'awayBack')} style={[styles.circle, { backgroundColor: withAlpha(colors.mediaBlack, 0.78) }]} onPress={() => nav.goBack()}>
      <Chevron color={colors.onPrimary} rtl={!wantsRtl(lang)} />
    </PressableScale>
  ) : null;
  if (unit.isPending || unit.isError) {
    return (
      <View style={[styles.flex, { backgroundColor: colors.bg }]}>
        {unit.isPending && opening ? (
          // Where the loaded page has it, with back on top, so nothing jumps when the unit arrives.
          <View style={styles.hero}>
            <SmartImage uri={opening.uri} style={{ width: '100%', height: galleryHeight(Math.min(screenWidth, MAX_WIDTH)) }} sharedTag={opening.tag} />
            {back ? <View style={styles.heroActions}>{back}</View> : null}
          </View>
        ) : back ? <View style={styles.loadingBack}>{back}</View> : null}
        {unit.isPending
          ? <Loading kind="cards" label={t(lang, 'loading')} />
          : <ErrorView message={errorText(unit.error, lang, 'unit')} retryLabel={t(lang, 'retry')} onRetry={() => unit.refetch()} />}
      </View>
    );
  }

  const u = unit.data;
  const ar = lang === 'ar';
  const propertyType = labelOf(ALL_TYPES, u.propertyType, lang);
  const finishing = labelOf(FINISHING, u.finishing, lang);
  const furnishing = labelOf(FURNISHING, u.furnishing, lang);
  const compound = (ar ? u.compound || u.compoundEn : u.compoundEn || u.compound);
  const phase = ar ? u.phase || u.phaseEn : u.phaseEn || u.phase;
  const placeName = [...new Set([compound, phase].filter(Boolean))].join(' · ');
  const title = u.title?.trim() || placeName || propertyType || u.code;
  const place = [...new Set([title !== placeName ? placeName : null, u.district, u.city].filter(Boolean))].join(' · ');
  const price = formatUnitPrice(u.price, {
    currency: u.currency,
    lang,
    dealType: u.dealType,
    rentPeriod: u.rentPeriod ?? (u.dealType === 'rent' ? 'monthly' : null),
    fallbackText: u.priceText,
  });
  const floor = floorFact(u, lang);
  const facts: { label: string; value: string | null; icon: IconName }[] = [
    { label: t(lang, 'fBedrooms'), value: u.bedrooms == null ? null : String(u.bedrooms), icon: 'bed' },
    { label: t(lang, 'fBathrooms'), value: u.bathrooms == null ? null : String(u.bathrooms), icon: 'bath' },
    { label: t(lang, 'fArea'), value: u.area == null ? null : `${Math.round(u.area)} ${t(lang, 'areaUnit')}`, icon: 'area' },
    ...(floor ? [{ label: floor.label, value: floor.text, icon: floor.icon }] : []),
  ];
  const availableFacts = facts.filter((fact) => fact.value !== null);
  const hasInstallments = Boolean(u.downPayment || u.installmentYears || u.installmentValue);
  const installmentPill = hasInstallments ? t(lang, 'installmentsPill') : null;
  const deliveryPill = u.isReady === true
    ? t(lang, 'iC_readyMove')
    : u.delivery?.year
      ? (ar ? `استلام ${u.delivery.year}` : `Delivery ${u.delivery.year}`)
      : null;
  const cur = currencyLabel(u.currency, lang);
  const paymentFacts = [
    u.downPayment ? { label: t(lang, 'fDown'), value: `${formatEgp(u.downPayment)} ${cur}` } : null,
    u.installmentValue ? { label: t(lang, 'installmentOne'), value: `${formatEgp(u.installmentValue)} ${cur}` } : null,
    u.installmentYears ? { label: t(lang, 'installmentTerm'), value: `${u.installmentYears} ${t(lang, 'iA_plYrs')}` } : null,
  ].filter((x): x is { label: string; value: string } => x !== null);
  const phone = contact.data?.phone;
  const contactName = contact.data?.name?.trim();
  const nameIsPhone = Boolean(contactName && looksLikePhone(contactName));
  const ownerName = nameIsPhone ? undefined : contactName;
  const ownerNumber = phone || (nameIsPhone ? contactName : undefined);
  const statusLabel = t(lang, u.status === 'sold' ? 'stSold' : u.status === 'archived' ? 'stArchived' : 'stActive');
  const editUnit = () => nav.navigate('AddUnit', { edit: u.code });
  // A sheet opens after the one before it has gone: iPhone cannot show both.
  const afterSheet = (open: () => void) => () => { setTimeout(open, DURATION.base + 50); };
  const active = u.status === 'active';
  const canCalculate = active && u.dealType !== 'rent' && (!u.isResale || hasInstallments);
  const planLabel = u.isResale ? py(lang).plan : py(lang).calculator;
  const openCalculator = () => nav.navigate('PaymentCalculator', { unit: u.code });
  const openMore = () => setMore({ title: t(lang, 'more'), actions: [
    ...(active && !u.isPrimary && ownerConfirm.data?.can ? [{ testID: 'more-ask-owner', label: t(lang, 'ocAsk'), onPress: afterSheet(() => setAskOwnerOpen(true)) }] : []),
    ...(canCalculate ? [{ testID: 'more-calculator', label: planLabel, onPress: openCalculator }] : []),
    ...(active ? [{ testID: 'more-flyer', label: t(lang, 'unitFlyersTitle'), onPress: afterSheet(() => setFlyerSheetOpen(true)) }] : []),
    ...(u.canEdit ? [{ testID: 'more-edit-unit', label: t(lang, 'editUnit'), onPress: editUnit }] : []),
  ] });
  const openClientLink = () => { setClientErr(null); setPickClient(true); };
  return (
    <View style={[styles.flex, { backgroundColor: colors.bg }]}>
    <ScrollView style={styles.flex} contentContainerStyle={styles.body}>
      <View style={[styles.hero, { backgroundColor: colors.cardSubtle }]}>
        {u.images.length ? <PhotoGallery photos={u.images} closeLabel={t(lang, 'closePanel')} hero sharedTag={opening?.tag} /> : (
          <View testID="unit-no-photos" style={styles.noPhotos}>
            <Icon name="units" color={colors.muted} size={36} />
          </View>
        )}
        <View pointerEvents="box-none" style={styles.heroActions}>
          {back ?? <View />}
          <PressableScale soft testID="share-unit" accessibilityRole="button" accessibilityLabel={t(lang, 'shareUnit')} style={[styles.circle, { backgroundColor: withAlpha(colors.mediaBlack, 0.78) }]} onPress={() => setMsgOpen(true)}>
            <Icon name="share" color={colors.onPrimary} size={21} />
          </PressableScale>
        </View>
      </View>
      <View style={[styles.info, { backgroundColor: colors.bg, borderColor: colors.border }]}>
        <View style={styles.section}>
          {price ? <Text variant="display" testID="unit-price" style={{ color: colors.primaryInk, fontVariant: ['tabular-nums'] }}>{price}</Text> : null}
          <Text variant="heading" accessibilityRole="header" testID="unit-place" style={{ color: colors.text }}>{title}</Text>
          {place ? <View style={styles.place}>
            <Icon name="pin" color={colors.primaryInk} size={16} />
            <Text variant="caption" style={[styles.flex, { color: colors.muted }]}>{place}</Text>
          </View> : null}
          {availableFacts.length ? <View testID="unit-facts" style={styles.facts}>
            {availableFacts.map(({ icon, label, value }) => (
              <View key={icon} accessible accessibilityLabel={`${label} ${value}`} style={styles.fact}>
                <Icon name={icon} color={colors.primaryInk} size={18} />
                <Text variant="bodySm" weight="bold" style={{ color: colors.text, fontVariant: ['tabular-nums'] }}>{value}</Text>
              </View>
            ))}
          </View> : null}
          {u.priceComparison?.diffPct != null && (u.priceComparison.diffPct <= -40 || u.priceComparison.diffPct >= 60) ? (
            <View testID="unit-price-warning" style={{ backgroundColor: colors.warnSoft, paddingHorizontal: spacing.sm, paddingVertical: spacing.xs, borderRadius: radius.sm, alignSelf: 'flex-start' }}>
              <Text variant="caption" weight="bold" style={{ color: colors.warnInk }}>
                {ar
                  ? `سعر المتر ${u.priceComparison.diffPct < 0 ? 'أقل' : 'أعلى'} بـ ${Math.abs(u.priceComparison.diffPct)}% من متوسط ${u.priceComparison.place} — راجع السعر`
                  : `Price/m² is ${Math.abs(u.priceComparison.diffPct)}% ${u.priceComparison.diffPct < 0 ? 'below' : 'above'} ${u.priceComparison.place} median — check price`}
              </Text>
            </View>
          ) : null}
          <View style={styles.chips}>
            {u.dealType === 'sale' || u.dealType === 'rent' ? <Pill tone="primary" label={t(lang, u.dealType)} /> : null}
            {propertyType ? <Pill testID="unit-type" tone="primary" label={propertyType} /> : null}
            {finishing ? <Pill testID="unit-finishing" tone="primary" label={finishing} /> : null}
            {furnishing ? <Pill tone="primary" label={furnishing} /> : null}
            {installmentPill ? <Pill testID="unit-installments" tone="primary" label={installmentPill} /> : null}
            {deliveryPill ? <Pill testID="unit-delivery" tone="primary" label={deliveryPill} /> : null}
            {title !== u.code ? <Pill testID="unit-code" label={u.code} copy="unit_code" /> : null}
          </View>
        </View>
        {ownerNumber || ownerName ? (
          <View testID="unit-owner" style={[styles.owner, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={styles.ownerText}>
              <Text variant="bodySm" weight="bold" style={{ color: colors.text }}>{ownerName || t(lang, 'unitOwnerGeneric')}</Text>
              {ownerNumber ? <PhoneText testID="owner-phone" copyable value={ownerNumber} style={[styles.caption, { color: colors.muted }]} /> : null}
            </View>
            {phone ? <>
              <PressableScale soft testID="call-owner" accessibilityRole="button" accessibilityLabel={t(lang, 'callOwner')} style={[styles.circle, { backgroundColor: colors.primarySoft }]} onPress={() => { Linking.openURL(`tel:${phone}`).catch(() => toast(lang === 'ar' ? 'تعذّر فتح تطبيق الاتصال' : 'Could not open the dialer', true)); }}>
                <Icon name="phone" color={colors.primaryInk} size={20} />
              </PressableScale>
              <PressableScale soft testID="whatsapp-owner" accessibilityRole="button" accessibilityLabel={t(lang, 'whatsappOwner')} style={[styles.circle, { backgroundColor: colors.primarySoft }]} onPress={() => { usage('whatsapp_tap', true, undefined, { kind: 'owner' }); Linking.openURL(`https://wa.me/${waNumber(phone)}`).catch(() => undefined); }}>
                <Icon name="chat" color={colors.primaryInk} size={20} />
              </PressableScale>
            </> : null}
          </View>
        ) : null}
        {hidden === 'pending' ? <Text testID="access-pending" style={{ color: colors.muted }}>{t(lang, 'accessPending')}</Text> : null}
        {hidden === 'ask' ? <Button testID="request-access" variant="secondary" label={t(lang, 'requestAccess')} loading={asking} onPress={requestAccess} /> : null}
        {active ? (
          <View
            testID="unit-quick-actions"
            style={[
              styles.quickActions,
              highlightShare && { backgroundColor: colors.primarySoft, borderColor: colors.primary, borderWidth: 1.5, borderRadius: radius.md, padding: spacing.xs },
            ]}
          >
            {!rights.dataEntry ? (
              <View style={styles.quickAction}>
                <Button testID="unit-prepare-ad" home size="sm" variant="secondary" icon="share" label={adt(lang).prepare} onPress={() => nav.navigate('PrepareAd', { code: u.code })} />
              </View>
            ) : null}
            <View style={styles.quickAction}>
              <Button testID="unit-share-whatsapp" home size="sm" variant="secondary" icon="chat" label={t(lang, 'dockWhatsapp')} onPress={() => setMsgOpen(true)} />
            </View>
          </View>
        ) : null}
        <SectionGroup testID="unit-rows">
          {!rights.dataEntry ? <SentLinkHistory key={u.code} unit={u.code} /> : null}
          {active && !u.isPrimary ? <OwnerConfirm code={u.code} mode="pending" /> : null}
          {paymentFacts.length ? <Section testID="sec-payment" title={t(lang, 'unitPayPlan')} value={`${paymentFacts[0].label} ${paymentFacts[0].value}`}>
            <View testID="unit-payment" style={styles.section}>
              {paymentFacts.map(({ label, value }) => (
                <View key={label} style={styles.pair}>
                  <Text variant="bodySm" style={[styles.flex, { color: colors.muted }]}>{label}</Text>
                  <Text variant="bodySm" weight="bold" style={{ color: colors.text, fontVariant: ['tabular-nums'] }}>{value}</Text>
                </View>
              ))}
              {canCalculate ? <Button testID="unit-calculator" home icon="card" variant="secondary" label={planLabel} onPress={openCalculator} /> : null}
            </View>
          </Section> : null}
          {u.features.length ? <Section testID="sec-features" title={t(lang, 'features')} value={String(u.features.length)}>
            <View testID="features" style={styles.chips}>
              {u.features.map((k) => {
                const f = featureChip(k, lang);
                return <Chip key={f.key} label={f.label} style={styles.chip} />;
              })}
            </View>
          </Section> : null}
          {/* A lease can belong to someone who doesn't edit the unit; the server decides who reads it. */}
          <UnitPrivateForms code={u.code} prefill={routeParams?.lease} noLease={u.dealType === 'sale' && !routeParams?.lease} leaseOnly={!(u.canManagePrivate ?? u.canEdit)} />
          {u.internalFiles?.length ? (
            <Section testID="internal-files" title={lang === 'ar' ? 'ملفات داخلية' : 'Internal files'}>
              <Text variant="caption" style={{ color: colors.muted }}>
                {lang === 'ar' ? 'للمدير وصاحب الوحدة بس — مبتتبعتش للعميل' : 'For managers and the listing broker only — never shared with clients'}
              </Text>
              <PhotoGallery photos={u.internalFiles} closeLabel={t(lang, 'closePanel')} />
            </Section>
          ) : null}
          {u.canEdit || u.canDelete || (u.canEditColleague && u.colleagueEdit) ? (
            <Section testID="sec-status" title={t(lang, 'unitStatusTitle')} value={statusLabel}><UnitLifecycle code={u.code} status={u.status} canChangeStatus={Boolean(u.canEdit)} canDelete={Boolean(u.canDelete ?? u.canEdit)}>
              {u.canEdit ? <Button testID="edit-unit" home icon="edit" variant="quiet" label={t(lang, 'editUnit')} onPress={editUnit} /> : null}
              {u.canEditColleague && u.colleagueEdit ? <ColleagueUnitEdit unit={u} edit={u.colleagueEdit} /> : null}
            </UnitLifecycle></Section>
          ) : (!u.isPrimary ? <ReportUnitCard unit={u} /> : null)}
        </SectionGroup>
        {flyer ? (
          <Modal visible transparent animationType="fade" onRequestClose={() => setFlyer(null)}>
            <View style={[styles.flyerBack, { backgroundColor: withAlpha(colors.mediaBlack, 0.85) }]}>
              <Image testID="flyer-image" source={{ uri: flyer }} style={styles.flyerImg} resizeMode="contain" />
              {/* The buttons sit on a solid card so they read on any theme and clear the system navigation bar. */}
              <View style={[styles.flyerButtons, { backgroundColor: colors.bg }]}>
                <Button testID="flyer-share" label={t(lang, 'shareFlyer')} loading={sharingFlyer} disabled={sharingFlyer} onPress={shareFlyer} />
                <Button label={t(lang, 'closePanel')} variant="secondary" onPress={() => setFlyer(null)} />
              </View>
            </View>
          </Modal>
        ) : null}
        <Sheet visible={pickLead} onClose={() => setPickLead(false)} locked={leadSharing} testID="unit-lead-sheet" title={lang === 'ar' ? 'ابعت الوحدة لليد' : 'Send unit to a lead'}>
          <ScrollView keyboardShouldPersistTaps="handled" style={styles.leadSheet} contentContainerStyle={styles.leadModal}>
            {recipient ? <>
              <Text style={{ color: colors.text }}>{[unitCode, recipient.name, recipient.ref, recipient.phones[0] ? '•••' + recipient.phones[0].slice(-4) : null].filter(Boolean).join(' · ')}</Text>
              {previousShare ? <PreviousShare row={previousShare} disabled={leadSharing} onActivity={() => {
                setPickLead(false);
                afterSheet(() => nav.push('SentLinks', { focus: sentLinkFocus(previousShare), unit: unitCode, leadRef: recipient.ref, leadLabel: recipient.name ?? undefined }))();
              }} /> : null}
              <Button testID="unit-confirm-lead-send" label={previousShare ? t(lang, 'linksSendAgain') : lang === 'ar' ? 'افتح واتساب لليد ده' : 'Open WhatsApp for this lead'} loading={leadSharing} onPress={sendToLead} />
              <Button variant="secondary" label={lang === 'ar' ? 'اختار ليد تاني' : 'Choose another lead'} disabled={leadSharing} onPress={() => setRecipient(null)} />
            </> : <LeadPicker onPick={setRecipient} />}
            <Button variant="secondary" label={t(lang, 'cancel')} disabled={leadSharing} onPress={() => setPickLead(false)} />
          </ScrollView>
        </Sheet>
        <Sheet visible={askOwnerOpen} onClose={() => setAskOwnerOpen(false)} testID="ask-owner-sheet" title={t(lang, 'ocAsk')}>
          <View style={styles.section}>
            <OwnerConfirm code={u.code} mode="controls" />
            <Button variant="secondary" label={t(lang, 'cancel')} onPress={() => setAskOwnerOpen(false)} />
          </View>
        </Sheet>
        <Sheet visible={flyerSheetOpen} onClose={() => { if (flyerBusy === null) setFlyerSheetOpen(false); }} locked={flyerBusy !== null} testID="unit-flyer-sheet" title={t(lang, 'unitFlyersTitle')}>
          <View style={styles.section}>
            <Button testID="flyer" home icon="card" variant="secondary" label={t(lang, 'unitFlyerBranded')} loading={flyerBusy === 'dark'} disabled={flyerBusy !== null} onPress={async () => { await makeFlyer('dark'); setFlyerSheetOpen(false); }} />
            <View style={styles.flyerVariants}>
              <View style={styles.flyerOption}><Button size="sm" testID="flyer-light" home icon="sun" variant="quiet" label={t(lang, 'unitFlyerLight')} loading={flyerBusy === 'light'} disabled={flyerBusy !== null} onPress={async () => { await makeFlyer('light'); setFlyerSheetOpen(false); }} /></View>
              <View style={styles.flyerOption}><Button size="sm" testID="flyer-nobrand" home icon="copy" variant="quiet" label={t(lang, 'flyerNoBrand')} loading={flyerBusy === 'nobrand'} disabled={flyerBusy !== null} onPress={async () => { await makeFlyer('nobrand'); setFlyerSheetOpen(false); }} /></View>
            </View>
            <Button variant="secondary" label={t(lang, 'cancel')} disabled={flyerBusy !== null} onPress={() => setFlyerSheetOpen(false)} />
          </View>
        </Sheet>
        <ClientLinkModal headline={routeParams?.firstLink ? t(lang, 'firstLinkHeadline') : undefined} visible={pickClient} busy={sharing} error={clientErr} onSubmit={shareLink} onCancel={() => setPickClient(false)} onPickLead={rights.leads && active ? () => { setPickClient(false); afterSheet(() => { setRecipient(null); setPickLead(true); })(); } : undefined} />
        <ShareMessageModal visible={msgOpen} code={u.code} startLang={clientLang()} lang={lang} hasLogo={hasLogo} onSend={sendMessage} onCancel={() => setMsgOpen(false)} />
        <ChoiceSheet ask={more} onClose={() => setMore(null)} cancelLabel={t(lang, 'cancel')} testID="unit-more-sheet" />
      </View>
    </ScrollView>
    <ActionDock testID="unit-dock">
      {active ? <Button testID="share-link" icon="link" label={t(lang, 'shareLink')} onPress={openClientLink} /> : u.canEdit ? <Button testID="dock-edit-unit" icon="edit" label={t(lang, 'editUnit')} onPress={editUnit} /> : null}
      <Button testID="unit-more" variant="secondary" label={t(lang, 'more')} onPress={openMore} />
    </ActionDock>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  section: { gap: spacing.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  chip: { paddingHorizontal: spacing.md, paddingVertical: spacing.xs + 2 },
  // paddingBottom clears the system navigation bar.
  flyerBack: { flex: 1, justifyContent: 'center', padding: spacing.lg, paddingTop: spacing.xl, paddingBottom: 64, gap: spacing.sm },
  leadSheet: { flexGrow: 0, flexShrink: 1 },
  leadModal: { gap: spacing.md },
  flyerImg: { flex: 1, width: '100%', maxWidth: 420, alignSelf: 'center' },
  flyerButtons: { gap: spacing.sm, padding: spacing.md, borderRadius: radius.lg },
  flyerVariants: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  flyerOption: { flexGrow: 1, flexBasis: 136 },
  body: { flexGrow: 1, alignItems: 'center' },
  hero: { width: '100%', maxWidth: MAX_WIDTH },
  heroActions: { position: 'absolute', top: spacing.md, start: spacing.md, end: spacing.md, flexDirection: 'row', justifyContent: 'space-between' },
  circle: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  loadingBack: { padding: spacing.md, alignItems: 'flex-start' },
  noPhotos: { height: 132, alignItems: 'center', justifyContent: 'center' },
  info: { flexGrow: 1, width: '100%', maxWidth: MAX_WIDTH, marginTop: -20, borderTopWidth: StyleSheet.hairlineWidth, borderTopStartRadius: 24, borderTopEndRadius: 24, padding: spacing.lg, paddingBottom: spacing.xl, gap: spacing.lg },
  pair: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  owner: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: spacing.sm, borderWidth: 1, borderRadius: radius.lg },
  ownerText: { flex: 1, alignItems: 'flex-start' },
  quickActions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  quickAction: { flex: 1, minWidth: 136 },
  place: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  caption: { fontSize: typeScale.caption.fontSize },
  facts: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.lg },
  fact: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
});
