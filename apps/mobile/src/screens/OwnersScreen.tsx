import React, { useState } from 'react';
import { PressableScale } from '../components/PressableScale';
import { dayText } from '../dates';
import { looksLikePhone, ltr, type Lang } from '@wehdathub/shared';
import { ScrollView, StyleSheet, View } from 'react-native';
import { AppText as Text } from '../components/AppText';
import { FlashList } from '@shopify/flash-list';
import { useInfiniteQuery, useQuery, useQueryClient, keepPreviousData } from '@tanstack/react-query';
import { useNavigation, useRoute } from '@react-navigation/native';
import type { RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { api } from '../api';
import { currentLang } from '../auth';
import { Button } from '../components/Button';
import { Chip } from '../components/Chip';
import { ContactRow } from '../components/ContactRow';
import { Chevron, Icon } from '../components/Icon';
import { PhoneText } from '../components/PhoneText';
import { Pill } from '../components/Pill';
import { Section } from '../components/Section';
import { TimelineEntry } from '../components/TimelineEntry';
import { Field } from '../components/Field';
import { PhoneField } from '../components/PhoneField';
import { EmptyView, ErrorView, Loading } from '../components/StateViews';
import { errorText } from '../errors';
import type { RootStackParams } from '../navigation';
import { ot } from '../ownerText';
import { useRights } from '../rights';
import { t } from '../i18n';
import { openAssistant } from '../searchLink';
import { UNIT_STATUS, labelOf } from '../unitOptions';
import { useDebounced } from '../useDebounced';
import { ChoiceSheet, type ChoiceAsk } from '../components/Sheet';
import { useColumns } from '../layout';
import { radius, spacing, typeScale, useTheme } from '../theme';
import { toast, toastError } from '../components/Toast';
import { SearchBar } from '../components/SearchBar';

/** Unit owners: the same list and rules as the website (the server decides who sees which owner and phone). */
export function OwnersScreen() {
  const { colors } = useTheme();
  const lang = currentLang();
  const columns = useColumns();
  const nav = useNavigation<NativeStackNavigationProp<RootStackParams>>();
  const rights = useRights();
  const [q, setQ] = useState('');
  const [coldCallUnitless, setColdCallUnitless] = useState(false);
  const openPendingRow = async (rowId: string) => {
    try {
      const prefill = await api.coldCallUnitPrefill(rowId, true);
      if (prefill.listingCode) { nav.navigate('Unit', { code: prefill.listingCode }); return; }
      const f = prefill.unitFields ?? {};
      nav.navigate('AddUnit', {
        fresh: true,
        coldCallRowId: prefill.rowId,
        ...(prefill.notes ? { text: prefill.notes } : {}),
        fields: {
          ...(prefill.ownerPhone ? { owner_phone: prefill.ownerPhone } : {}),
          ...(prefill.ownerName ? { owner_name: prefill.ownerName } : {}),
          ...(prefill.compound ? { compound: prefill.compound } : {}),
          ...(f.property_type ? { property_type: f.property_type } : {}),
          ...(f.area_value != null ? { area_value: String(f.area_value) } : {}),
          ...(f.bedrooms != null ? { bedrooms: String(f.bedrooms) } : {}),
          ...(f.price_value != null ? { price_value: String(f.price_value) } : {}),
          ...(f.currency ? { currency: f.currency } : {}),
        },
      });
    } catch (err) { toast(errorText(err, lang), true); }
  };
  const term = useDebounced(q, 300);
  const list = useInfiniteQuery({
    queryKey: ['owners', term, coldCallUnitless], placeholderData: keepPreviousData,
    initialPageParam: 0,
    queryFn: ({ pageParam }) => api.owners({ q: term, page: pageParam, coldCallUnitless }),
    getNextPageParam: (last, all) => (last.more ? all.length : undefined),
  });
  // Data entry too, where the agency gives them the owners (the server answers 403 otherwise).
  const renames = useQuery({ queryKey: ['ownerRenames'], queryFn: () => api.ownerRenames(), enabled: rights.manager || rights.agencyOwner || rights.dataEntry });
  if (list.isError && !list.data) return <ErrorView message={errorText(list.error, lang)} retryLabel={t(lang, 'retry')} onRetry={async () => { await list.refetch(); }} />;
  const items = list.data?.pages.flatMap((p) => p.items) ?? [];
  return (
    <View style={[styles.flex, { backgroundColor: colors.bg }]}>
      <View style={styles.pad}>
        <SearchBar placeholder={ot(lang, 'search')} value={q} onChangeText={setQ} testID="owner-search" />
        <PressableScale soft
          testID="owners-cc-unitless-filter"
          accessibilityRole="button"
          accessibilityState={{ selected: coldCallUnitless }}
          onPress={() => setColdCallUnitless((v) => !v)}
          style={[styles.filterChip, { borderColor: coldCallUnitless ? colors.primary : colors.border, backgroundColor: coldCallUnitless ? colors.primarySoft : colors.card }]}
        >
          <Text variant="caption" weight="bold" style={{ color: coldCallUnitless ? colors.primaryInk : colors.text }}>
            📞 {t(lang, 'owners_cc_unitless')}
          </Text>
        </PressableScale>
      </View>
      {list.isPending ? <Loading kind="people" label={t(lang, 'loading')} /> : (
        <FlashList
          key={`cols-${columns}`}
          numColumns={columns}
          data={items}
          keyExtractor={(o) => o.id}
          ListHeaderComponent={renames.data?.items.length ? <RenameRequests items={renames.data.items} /> : null}
          onEndReached={() => list.hasNextPage && !list.isFetchingNextPage && list.fetchNextPage()}
          ListEmptyComponent={<EmptyView title={ot(lang, 'none')} icon="owners" actionLabel={t(lang, rights.addUnits ? 'addUnit' : 'askAssistant')} onAction={() => (rights.addUnits ? nav.navigate('AddUnit') : openAssistant(nav))} />}
          renderItem={({ item }) => (
            <PressableScale soft testID={`owner-${item.id}`} accessibilityRole="button" onPress={() => nav.navigate('Owner', { id: item.id, name: item.name || ot(lang, 'noName') })}
              style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <View style={styles.identity}>
                <View style={styles.person}>
                  <Text variant="body" weight="bold" style={{ color: colors.text }} numberOfLines={2}>{item.name ? (looksLikePhone(item.name) ? ltr(item.name) : item.name) : ot(lang, 'noName')}</Text>
                  <View style={styles.chips}>
                    {item.code ? <Pill tone="primary" label={item.code} /> : null}
                    {item.is_private ? <Pill tone="accent" label={ot(lang, 'vip')} /> : null}
                  </View>
                  <Text style={[styles.caption, { color: colors.muted }]}>{lang === 'ar' ? (item.unit_count === 0 ? 'مفيش وحدات' : item.unit_count === 1 ? 'وحدة واحدة' : `${item.unit_count} وحدات`) : `${item.unit_count} ${ot(lang, 'unit')}`}</Text>
                  {item.phones?.length ? <Text style={[styles.caption, { color: colors.muted }]}>{item.phones.map((phone) => item.phones_masked ? phone : ltr(phone.startsWith('+') ? phone : `+${phone}`)).join(' · ')}</Text> : null}
                  {item.flag ? <Text style={[styles.caption, { color: colors.danger }]}>{item.flag}</Text> : null}
                  {rights.addUnits && item.pending_rows?.length ? item.pending_rows.map((p) => (
                    <Button
                      key={p.rowId}
                      testID={`owner-create-unit-row-${p.rowId}`}
                      size="sm"
                      variant="secondary"
                      label={`${t(lang, 'cc_createUnit')} · ${p.sheetTitle}`}
                      onPress={() => openPendingRow(p.rowId)}
                    />
                  )) : item.unit_count === 0 && rights.addUnits ? (
                    <Button
                      testID={`owner-create-unit-${item.id}`}
                      size="sm"
                      variant="secondary"
                      label={t(lang, 'cc_createUnit')}
                      onPress={() => nav.navigate('AddUnit', {
                        fresh: true,
                        fields: {
                          ...(item.name ? { owner_name: item.name } : {}),
                          ...(item.phones?.[0] && !item.phones_masked ? { owner_phone: item.phones[0].startsWith('+') ? item.phones[0] : `+${item.phones[0]}` } : {}),
                        },
                      })}
                    />
                  ) : null}
                </View>
                <Chevron rtl={lang === 'ar'} color={colors.muted} />
              </View>
            </PressableScale>
          )}
        />
      )}
    </View>
  );
}

function RenameRequests({ items }: { items: { id: number; code: string; old_value: string | null; new_value: string }[] }) {
  const { colors } = useTheme();
  const lang = currentLang();
  const qc = useQueryClient();
  const [busy, setBusy] = useState<number | null>(null);
  const decide = async (id: number, ok: boolean) => {
    setBusy(id);
    await api.decideRename(id, ok).catch((e) => toast(errorText(e, lang), true));
    await Promise.all([qc.invalidateQueries({ queryKey: ['ownerRenames'] }), qc.invalidateQueries({ queryKey: ['owners'] })]);
    setBusy(null);
  };
  return (
    <View testID="rename-requests" style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
      <Text variant="body" weight="bold" style={{ color: colors.text }}>📝 {ot(lang, 'renames')} ({items.length})</Text>
      {items.map((r) => (
        <View key={r.id} style={styles.gap}>
          <Text style={{ color: colors.text }}>{r.code} · {r.old_value || '—'} {lang === 'ar' ? '←' : '→'} {r.new_value}</Text>
          <View style={styles.row}>
            <Button testID={`rename-ok-${r.id}`} label={ot(lang, 'approve')} disabled={busy !== null} onPress={() => decide(r.id, true)} />
            <Button label={ot(lang, 'decline')} variant="secondary" disabled={busy !== null} onPress={() => decide(r.id, false)} />
          </View>
        </View>
      ))}
    </View>
  );
}

const OWNER_EVENT_TITLES: Record<string, [string, string]> = {
  created: ['اتسجل المالك', 'Added the owner'],
  edited: ['اتعدلت بيانات المالك', 'Edited owner details'],
  rename_requested: ['اتطلب تغيير الاسم', 'Requested a name change'],
  rename_rejected: ['اترفض تغيير الاسم', 'Declined a name change'],
  phone_requested: ['اتطلب تغيير الموبايل', 'Requested a phone change'],
  phone_rejected: ['اترفض تغيير الموبايل', 'Declined a phone change'],
  note: ['اتعدلت الملاحظات', 'Updated notes'],
  flag: ['اتعدل التنبيه', 'Updated the alert'],
  contact: ['تواصل مع المالك', 'Contacted the owner'],
  unit_linked: ['اتربطت وحدة بالمالك', 'Linked a unit'],
  unit_moved_in: ['اتنقلت وحدة للمالك', 'Moved a unit to this owner'],
  unit_moved_out: ['اتنقلت وحدة من المالك', 'Moved a unit away'],
};

function ownerEventTitle(kind: string, lang: Lang) {
  return OWNER_EVENT_TITLES[kind]?.[lang === 'ar' ? 0 : 1] ?? kind.replace(/_/g, ' ');
}

const CONTACT_TYPES = ['answered', 'no_answer', 'whatsapp', 'meeting', 'follow_up'] as const;
const contactLabel = (type: string, lang: Lang) => ot(lang, `contact_${type}` as Parameters<typeof ot>[1]);

function ownerEventDetail(data: Record<string, unknown> | null | undefined): string | undefined {
  const s = (v: unknown) => (typeof v === 'string' && v ? v : undefined);
  const to = s(data?.phone_to);
  if (to) return ltr(`${s(data?.phone_from) ? `+${s(data?.phone_from)} → ` : ''}+${to}`);
  // In order: the unit code, the new name, the note, the alert.
  return s(data?.code) ?? s(data?.name) ?? s(data?.text) ?? s(data?.to);
}

/** One owner: details, units, history; edit (when allowed), VIP (agency owner), delete (manager). */
export function OwnerScreen() {
  const { colors } = useTheme();
  const lang = currentLang();
  const nav = useNavigation<NativeStackNavigationProp<RootStackParams>>();
  const rights = useRights();
  const qc = useQueryClient();
  const id = useRoute<RouteProp<RootStackParams, 'Owner'>>().params.id;
  const q = useQuery({ queryKey: ['owner', id], queryFn: () => api.owner(id) });
  const [editing, setEditing] = useState(false);
  const [ask, setAsk] = useState<ChoiceAsk | null>(null);
  const [form, setForm] = useState({ name: '', phone: '', flag: '', notes: '' });
  const [msg, setMsg] = useState<string | null>(null);
  const [contact, setContact] = useState<{ type: string; note: string } | null>(null);
  const [vipUnits, setVipUnits] = useState<string[] | null>(null);
  if (q.isPending) return <Loading kind="lines" label={t(lang, 'loading')} />;
  if (q.isError && !q.data) return <ErrorView message={errorText(q.error, lang)} retryLabel={t(lang, 'retry')} onRetry={async () => { await q.refetch(); }} />;
  const { owner, events, lead } = q.data;
  const run = async (fn: () => Promise<unknown>, ok?: string) => {
    setMsg(null);
    try {
      await fn();
      await Promise.all([qc.invalidateQueries({ queryKey: ['owner', id] }), qc.invalidateQueries({ queryKey: ['owners'] })]);
      if (ok) setMsg(ok);
    } catch (e) {
      setMsg(toastError(errorText(e, lang)));
    }
  };
  const startEdit = () => {
    setForm({ name: owner.name ?? '', phone: owner.phones[0] ?? '', flag: owner.flag ?? '', notes: owner.notes ?? '' });
    setEditing(true);
  };
  const save = () => run(async () => {
    const r = await api.editOwner(id, form);
    setEditing(false);
    setMsg(r.nameRequested ? ot(lang, 'renameSent') : ot(lang, 'saved'));
  });
  return (
    <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={styles.pad} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" automaticallyAdjustKeyboardInsets>
      <View testID="owner-profile" style={[styles.panel, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <View style={styles.identity}>
          <View style={styles.person}>
            <Text accessibilityRole="header" variant="heading" style={{ color: colors.text }}>{owner.name ? (looksLikePhone(owner.name) ? ltr(owner.name) : owner.name) : ot(lang, 'noName')}</Text>
            <View style={styles.chips}>
              {owner.code ? <Pill tone="primary" label={owner.code} /> : null}
              {owner.is_private ? <Pill tone="accent" label={ot(lang, 'vip')} /> : null}
            </View>
          </View>
        </View>
        {owner.phones.map((phone, index) => !owner.phones_masked && looksLikePhone(phone)
          ? <ContactRow key={phone} phone={phone} kind="owner" index={index} lang={lang} />
          : <PhoneText key={phone} value={phone} style={[styles.caption, { color: colors.muted }]} />)}
        {owner.flag ? <Text style={[styles.caption, { color: colors.danger }]}>{owner.flag}</Text> : null}
        {owner.notes ? <Text style={{ color: colors.text }}>{owner.notes}</Text> : null}
        {lead ? (
          <PressableScale soft accessibilityRole="button" onPress={() => nav.navigate('Lead', { ref: `L-${String(lead.ref).padStart(4, '0')}` })} style={styles.link}>
            <Icon name="link" color={colors.primaryInk} size={16} />
            <Text style={{ color: colors.primaryInk }}>{ot(lang, 'alsoLead')} · L-{String(lead.ref).padStart(4, '0')}</Text>
          </PressableScale>
        ) : null}
        {!lead && rights.leads && !rights.dataEntry && !owner.phones_masked && owner.phones[0] ? (
          <Button testID="owner-create-lead" variant="secondary" label={ot(lang, 'createLead')} onPress={() => nav.navigate('NewLead', { name: owner.name ?? undefined, phone: `+${owner.phones[0]}` })} />
        ) : null}
      </View>
      {msg ? <Text testID="owner-msg" style={{ color: colors.muted }}>{msg}</Text> : null}
      {owner.last_contacted_at ? <Text testID="owner-last-contact" style={{ color: colors.muted }}>{ot(lang, 'lastContact')}: {dayText(lang, owner.last_contacted_at)}</Text> : null}
      {owner.canEdit && !contact ? <Button testID="owner-contact" variant="secondary" label={ot(lang, 'logContact')} onPress={() => setContact({ type: 'answered', note: '' })} /> : null}
      {contact ? (
        <View style={[styles.panel, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={styles.chips}>
            {CONTACT_TYPES.map((type) => <Chip key={type} testID={`contact-${type}`} label={contactLabel(type, lang)} selected={contact.type === type} onPress={() => setContact({ ...contact, type })} />)}
          </View>
          <Field label={ot(lang, 'contactNote')} value={contact.note} onChangeText={(note) => setContact({ ...contact, note })} />
          <Button testID="owner-contact-save" label={ot(lang, 'save')} onPress={() => run(async () => { await api.logOwnerContact(id, contact); setContact(null); }, ot(lang, 'saved'))} />
          <Button variant="secondary" label={t(lang, 'cancel')} onPress={() => setContact(null)} />
        </View>
      ) : null}
      <View style={[styles.panel, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <Text accessibilityRole="header" variant="body" weight="bold" style={{ color: colors.text }}>{ot(lang, 'units')}</Text>
        <Text testID="owner-summary" style={{ color: colors.muted }}>{['active', 'sold', 'rented'].map((s) => `${labelOf(UNIT_STATUS, s, lang)}: ${owner.units.filter((u) => u.status === s).length}`).join(' · ')}</Text>
        {rights.addUnits && (!owner.is_private || rights.agencyOwner) && !owner.phones_masked && owner.phones[0] ? (
          <Button testID="owner-add-unit" variant="secondary" label={ot(lang, 'addUnit')} onPress={() => nav.navigate('AddUnit', { fresh: true, fields: { owner_name: owner.name ?? '', owner_phone: `+${owner.phones[0]}` } })} />
        ) : null}
        {owner.units.map((u) => {
          const status = labelOf(UNIT_STATUS, u.status, lang);
          return (
            <PressableScale soft key={u.code} accessibilityRole="button" onPress={() => nav.navigate('Unit', { code: u.code })}
              style={[styles.unitRow, { backgroundColor: colors.cardSubtle, borderColor: colors.border }]}>
              <View style={styles.person}>
                {u.compound ? <Text variant="body" weight="bold" style={{ color: colors.text }}>{u.compound}</Text> : null}
                <View style={styles.chips}>
                  <Pill tone="primary" label={u.code} />
                  {status ? <Pill label={status} /> : null}
                  {u.is_private ? <Icon name="lock" color={colors.muted} size={16} /> : null}
                </View>
              </View>
              <Chevron rtl={lang === 'ar'} color={colors.muted} />
            </PressableScale>
          );
        })}
      </View>
      <Section testID="owner-history" title={ot(lang, 'history')}>
        {events.length ? events.map((event, index) => (
          <TimelineEntry key={index} at={event.created_at} actor={event.broker_name} title={ownerEventTitle(event.kind, lang)}
            detail={event.kind === 'contact' ? [contactLabel(String(event.data?.type), lang), event.data?.note].filter(Boolean).join(': ') : ownerEventDetail(event.data)}
            lang={lang} first={index === 0} last={index === events.length - 1} />
        )) : <Text style={[styles.caption, { color: colors.muted }]}>{lang === 'ar' ? 'مفيش نشاط لسه.' : 'No activity yet.'}</Text>}
      </Section>
      {rights.agencyOwner && vipUnits === null ? (
        <Button testID="owner-vip" variant="secondary" label={owner.is_private ? ot(lang, 'vipOff') : ot(lang, 'vipOn')}
          onPress={() => owner.is_private
            ? setAsk({ title: t(lang, 'ownerVipOffAsk'), actions: [{ label: ot(lang, 'vipOff'), testID: 'owner-vip-confirm', onPress: () => { run(() => api.ownerPrivate(id, false, [])).catch(() => {}); } }] })
            : setVipUnits(owner.units.map((u) => u.code))} />
      ) : null}
      {rights.agencyOwner && vipUnits !== null ? (
        <View style={[styles.panel, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={{ color: colors.text }}>{t(lang, 'ownerVipAsk')}</Text>
          <View style={styles.chips}>
            {owner.units.map((u) => (
              <Chip key={u.code} testID={`vip-unit-${u.code}`} label={u.code} selected={vipUnits.includes(u.code)}
                onPress={() => setVipUnits(vipUnits.includes(u.code) ? vipUnits.filter((c) => c !== u.code) : [...vipUnits, u.code])} />
            ))}
          </View>
          <Button testID="owner-vip-confirm" label={ot(lang, 'vipOn')} onPress={() => { const codes = vipUnits; setVipUnits(null); run(() => api.ownerPrivate(id, true, codes)).catch(() => {}); }} />
          <Button variant="secondary" label={t(lang, 'cancel')} onPress={() => setVipUnits(null)} />
        </View>
      ) : null}
      {owner.canEdit && !editing ? <Button testID="owner-edit" variant="secondary" label={ot(lang, 'edit')} onPress={startEdit} /> : null}
      {editing ? (
        <View style={[styles.panel, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Field label={ot(lang, 'name')} value={form.name} onChangeText={(v) => setForm({ ...form, name: v })} testID="owner-name" />
          <PhoneField lang={lang} label={ot(lang, 'phone')} value={form.phone} onChangeText={(v) => setForm({ ...form, phone: v })} />
          <Field label={ot(lang, 'flag')} value={form.flag} onChangeText={(v) => setForm({ ...form, flag: v })} />
          <Field label={ot(lang, 'notes')} value={form.notes} onChangeText={(v) => setForm({ ...form, notes: v })} multiline />
          <Button testID="owner-save" label={ot(lang, 'save')} onPress={save} />
        </View>
      ) : null}
      {owner.canEdit && rights.manager ? (
        <Button testID="owner-delete" variant="danger" label={ot(lang, 'del')} onPress={() => setAsk({ title: ot(lang, 'delAsk'), actions: [{ label: ot(lang, 'del'), variant: 'danger', onPress: () => { run(async () => { await api.deleteOwner(id); nav.goBack(); }).catch(() => {}); } }] })} />
      ) : null}
      <ChoiceSheet ask={ask} onClose={() => setAsk(null)} cancelLabel={t(lang, 'cancel')} testID="owner-delete-sheet" />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  pad: { padding: spacing.lg, gap: spacing.md },
  filterChip: { alignSelf: 'flex-start', paddingHorizontal: spacing.sm, paddingVertical: 6, borderRadius: 999, borderWidth: 1 },
  gap: { gap: spacing.sm },
  row: { flexDirection: 'row', gap: spacing.md },
  card: { marginHorizontal: spacing.lg, marginTop: spacing.sm, borderWidth: 1, borderRadius: radius.card, padding: spacing.md, gap: spacing.xs },
  panel: { borderWidth: 1, borderRadius: radius.card, padding: spacing.md, gap: spacing.sm },
  identity: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  person: { flex: 1, minWidth: 0, gap: spacing.xs },
  chips: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.xs },
  caption: { fontSize: typeScale.caption.fontSize, fontVariant: ['tabular-nums'] },
  link: { flexDirection: 'row', alignItems: 'center', minHeight: 44, gap: spacing.xs },
  unitRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, borderWidth: 1, borderRadius: radius.md, padding: spacing.sm },
});
