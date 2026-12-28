import React from 'react';
import { PressableScale } from '../components/PressableScale';
import { StyleSheet, View } from 'react-native';
import { AppText as Text } from '../components/AppText';
import { FlashList } from '@shopify/flash-list';
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigation, useRoute } from '@react-navigation/native';
import type { RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { ApiClientError } from '@wehdathub/shared';
import type { ApiLead, Lang } from '@wehdathub/shared';
import { api } from '../api';
import { meOptions, teamOptions } from '../queries';
import { currentLang } from '../auth';
import { Button } from '../components/Button';
import { Chips } from '../components/Chips';
import { Field } from '../components/Field';
import { Chevron } from '../components/Icon';
import { Avatar, hidesAvatar } from '../components/Avatar';
import { InitialAvatar } from '../components/InitialAvatar';
import { LeadCard } from '../components/LeadCard';
import { Pill } from '../components/Pill';
import { rowDate } from '../dates';
import { ot } from '../ownerText';
import { useRights, useRightsState } from '../rights';
import { EmptyView, ErrorView, Loading } from '../components/StateViews';
import { errorText } from '../errors';
import { t } from '../i18n';
import { openAssistant } from '../searchLink';
import { planT } from '../planText';
import type { RootStackParams } from '../navigation';
import { ChoiceSheet, Sheet, type ChoiceAsk } from '../components/Sheet';
import { radius, spacing, useTheme } from '../theme';
import { toast } from '../components/Toast';
import { CopyButton } from '../components/CopyButton';
import { InfoHintButton } from '../components/InfoHintButton';
import { sx } from '../sharedStyles';

function memberRoleLabel(lang: Lang, role: string) {
  switch (role) {
    case 'owner': return lang === 'ar' ? 'مالك الشركة' : 'Agency owner';
    case 'manager':
    case 'admin': return ot(lang, 'manager');
    case 'broker':
    case 'agent': return ot(lang, 'broker');
    case 'team_lead': return ot(lang, 'teamLead');
    case 'data_entry': return ot(lang, 'dataEntry');
    default: return role;
  }
}

/** The team: each broker with open, overdue and due-today leads. A manager sees everyone, a team lead their own team. */
export function TeamScreen() {
  const { colors } = useTheme();
  const lang = currentLang();
  const nav = useNavigation<NativeStackNavigationProp<RootStackParams>>();
  const qc = useQueryClient();
  const rights = useRights();
  const me = useQuery(meOptions());
  const order = useRoute<RouteProp<RootStackParams, 'Team'>>().params?.order;
  const workspace = me.data?.workspace;
  const [savingStyle, setSavingStyle] = React.useState(false);
  const [view, setView] = React.useState<'active' | 'former'>('active');
  const q = useQuery(teamOptions());
  const canManage = rights.manager || rights.agencyOwner;
  const setStyle = async (style: 'shared' | 'structured') => {
    if (savingStyle) return;
    setSavingStyle(true);
    try {
      await api.setTeamStyle(style);
      await Promise.all(['me', 'app-settings', 'team', 'today', 'dashboard', 'lead', 'leads'].map((key) => qc.invalidateQueries({ queryKey: [key] })));
    } catch (e) {
      toast(errorText(e, lang), true);
    } finally {
      setSavingStyle(false);
    }
  };
  const styleSelector = rights.agencyOwner && workspace?.tier === 'team' ? (
    <View style={styles.controls}>
      <View style={styles.styleHead}>
        <Text testID={workspace.teamWorkflowConfigured === false ? 'team-style-setup' : undefined} style={{ color: colors.muted, flex: 1 }}>
          {workspace.teamWorkflowConfigured === false
            ? (lang === 'ar' ? 'اختار طريقة شغل الفريق عشان تتفعّل.' : 'Choose how your team works to activate it.')
            : (lang === 'ar' ? 'طريقة شغل الفريق:' : 'How the team works:')}
        </Text>
        <InfoHintButton
          testID="hint-team-style"
          title={lang === 'ar' ? 'طريقة شغل الفريق' : 'How the team works'}
          body={lang === 'ar'
            ? '• فريق مشترك: كل البروكرز بيشوفوا كل الوحدات والليدز ويقدروا يشتغلوا عليهم زي بعض.\n• المالك بيدير الصلاحيات: إنت بتتحكم مين يشوف بيانات المُلّاك والليدز ومين يعدّل الوحدات من إعدادات الشركة.'
            : '• Shared team: every broker sees all units and leads and can work on them equally.\n• Owner-managed access: you control who sees owner details and leads and who edits units from Agency settings.'}
        />
      </View>
      <Button testID="team-style-shared" size="sm" variant={workspace.teamWorkflowConfigured !== false && workspace.teamStyle === 'shared' ? 'primary' : 'secondary'} disabled={savingStyle} label={lang === 'ar' ? 'فريق مشترك' : 'Shared team'} onPress={() => setStyle('shared')} />
      <Button testID="team-style-owner" size="sm" variant={workspace.teamWorkflowConfigured !== false && workspace.teamStyle === 'structured' ? 'primary' : 'secondary'} disabled={savingStyle} label={lang === 'ar' ? 'المالك بيدير الصلاحيات' : 'Owner-managed access'} onPress={() => setStyle('structured')} />
    </View>
  ) : null;
  const switcher = canManage ? (
    <View style={styles.toolbar}>
      <Chips<'active' | 'former'> animateFilter testID="team-view" value={view} onChange={setView}
        options={[{ value: 'active', label: t(lang, 'team') }, { value: 'former', label: lang === 'ar' ? 'الموقوفين' : 'Deactivated' }]} />
    </View>
  ) : null;
  if (view === 'former' && canManage) return <FormerList header={switcher} />;
  if (q.isPending) return <Loading kind="people" label={t(lang, 'loading')} />;
  if (q.isError && !q.data) return <ErrorView message={errorText(q.error, lang)} retryLabel={t(lang, 'retry')} onRetry={async () => { await q.refetch(); }} />;
  const items = order === 'overdue' ? [...q.data.items].sort((a, b) => b.overdue - a.overdue)
    : order === 'available' ? q.data.items.filter((item) => !item.away).sort((a, b) => a.open - b.open)
    : q.data.items;
  return (
    <FlashList
      data={items}
      keyExtractor={(m) => m.id}
      refreshing={q.isRefetching}
      onRefresh={() => { q.refetch(); }}
      ListHeaderComponent={<View>
        {order ? <Text style={{ color: colors.muted, padding: spacing.lg }}>{order === 'overdue'
          ? (lang === 'ar' ? 'الأكتر في المتابعات المتأخرة الأول' : 'Most overdue follow-ups first')
          : (lang === 'ar' ? 'البروكرز اللي مش في إجازة، الأقل في الليدز المفتوحين الأول' : 'Brokers who are not away, fewest open leads first')}</Text> : null}
        {canManage ? <View>{switcher}<View style={styles.toolbar}>{styleSelector}<Button testID="team-policy" size="sm" variant="secondary" label={t(lang, 'teamPolicyTitle')} onPress={() => nav.navigate('TeamPolicy')} /><Button testID="team-add" size="sm" label={t(lang, 'invite')} onPress={() => nav.navigate('Invite')} /></View></View> : null}</View>}
      ListEmptyComponent={<EmptyView title={t(lang, 'teamEmpty')} icon="team" actionLabel={t(lang, canManage ? 'invite' : 'askAssistant')} onAction={() => (canManage ? nav.navigate('Invite') : openAssistant(nav))} />}
      renderItem={({ item }) => (
        <PressableScale soft testID={`member-${item.id}`} accessibilityRole="button" onPress={() => nav.navigate('TeamMember', { id: item.id, name: item.name, role: item.role, me: item.me, teamLeadId: item.teamLeadId ?? null, canManage: item.canManage })}
          style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={styles.identity}>
            <Avatar name={item.name} uri={item.avatarUrl} hidden={hidesAvatar(item.role)} />
            <View style={styles.person}>
              <Text variant="body" weight="bold" style={{ color: colors.text }} numberOfLines={2}>{item.name}</Text>
              <View style={styles.chips}>
                {item.role ? <Pill tone="primary" label={memberRoleLabel(lang, item.role)} /> : null}
                {item.away ? <Pill tone="accent" label={t(lang, 'away')} /> : null}
              </View>
            </View>
            <Chevron rtl={lang === 'ar'} color={colors.muted} />
          </View>
          {item.open || item.overdue || item.soon ? <View style={[styles.metrics, { backgroundColor: colors.cardSubtle, borderColor: colors.border }]}>
            {item.open ? <Text variant="caption" weight="bold" style={[styles.metric, { color: colors.primaryInk }]}>{item.open} {t(lang, 'openLeads')}</Text> : null}
            {item.overdue ? <Text variant="caption" weight="bold" style={[styles.metric, { color: colors.danger }]}>{item.overdue} {t(lang, 'overdue')}</Text> : null}
            {item.soon ? <Text variant="caption" weight="bold" style={[styles.metric, { color: colors.muted }]}>{item.soon} {t(lang, 'dueSoon')}</Text> : null}
          </View> : null}
        </PressableScale>
      )}
    />
  );
}

/** What went wrong with reactivating or deleting a member, in words (the shared error text only knows general cases). */
function memberError(e: unknown, lang: 'ar' | 'en'): string {
  const code = e instanceof ApiClientError ? e.code : '';
  if (code === 'has_records') return lang === 'ar' ? 'الحساب ده اتستخدم قبل كده، فمينفعش يتمسح. سيبه موقوف.' : 'This account has been used, so it cannot be deleted. Leave it suspended.';
  if (code === 'number_moved') return lang === 'ar' ? 'الرقم ده بقى مع حد تاني. ابعت دعوة جديدة.' : 'This number is now used elsewhere. Send a new invite.';
  if (code === 'owner') return lang === 'ar' ? 'مينفعش توقف حساب المالك.' : "The owner's account can't be suspended.";
  if (code === 'self') return lang === 'ar' ? 'مينفعش توقف نفسك.' : "You can't deactivate yourself.";
  if (code === 'rank') return lang === 'ar' ? 'المالك بس هو اللي يقدر يتحكم في المديرين، ومحدش يقدر يغيّر حساب المالك.' : "Only the owner can manage managers, and nobody can change the owner's account.";
  if (e instanceof ApiClientError && e.status === 404) return lang === 'ar' ? 'الخدمة دي مش موجودة على السيرفر؛ حدّث السيرفر.' : 'The server does not have this yet; update the server.';
  if (code === 'linked') return lang === 'ar' ? 'تيليجرام بتاعه مربوط بالفعل.' : 'Their Telegram is already linked.';
  if (code === 'no_bot') return lang === 'ar' ? 'بوت تيليجرام لسه مش متظبط. كلّم الدعم.' : "The Telegram bot isn't set up yet. Please contact support.";
  if (code === 'seats') return planT(lang, 'teamSeats');
  return errorText(e, lang);
}

/** After a suspension: how many open leads now wait for someone to take them. */
function suspendedText(n: number, lang: 'ar' | 'en'): string {
  if (lang === 'en') return n ? `Account suspended. ${n} lead${n === 1 ? '' : 's'} need${n === 1 ? 's' : ''} someone.` : 'Account suspended.';
  const leads = n === 1 ? 'ليد واحد محتاج حد يستلمه' : n === 2 ? 'ليدين محتاجين حد يستلمهم' : n <= 10 ? `${n} ليدز محتاجين حد يستلمهم` : `${n} ليد محتاجين حد يستلمهم`;
  return n ? `الحساب اتوقف. ${leads}.` : 'الحساب اتوقف.';
}

/** The deactivated members: bring one back, or delete them for good. */
function FormerList({ header }: { header: React.ReactNode }) {
  const { colors } = useTheme();
  const lang = currentLang();
  const nav = useNavigation<NativeStackNavigationProp<RootStackParams>>();
  const qc = useQueryClient();
  const [ask, setAsk] = React.useState<ChoiceAsk | null>(null);
  const q = useQuery({ queryKey: ['teamFormer'], queryFn: () => api.formerTeam() });
  const done = () => Promise.all([qc.invalidateQueries({ queryKey: ['teamFormer'] }), qc.invalidateQueries({ queryKey: ['team'] })]).catch(() => {});
  const act = async (fn: () => Promise<unknown>) => {
    try { await fn(); } catch (e) { toast(memberError(e, lang), true); return; }
    done();
  };
  if (q.isPending || q.isError) return (
    <>
      {header}
      {q.isPending ? <Loading kind="people" label={t(lang, 'loading')} /> : <ErrorView message={memberError(q.error, lang)} retryLabel={t(lang, 'retry')} onRetry={async () => { await q.refetch(); }} />}
    </>
  );
  return (
    <>
    <FlashList
      data={q.data.items}
      keyExtractor={(m) => m.id}
      refreshing={q.isRefetching}
      onRefresh={() => { q.refetch(); }}
      ListHeaderComponent={<View>{header}</View>}
      ListEmptyComponent={<EmptyView title={lang === 'ar' ? 'مفيش حد موقوف.' : 'Nobody is deactivated.'} icon="team" actionLabel={t(lang, 'invite')} onAction={() => nav.navigate('Invite')} />}
      renderItem={({ item }) => (
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={styles.identity}>
            <InitialAvatar name={item.name} />
            <View style={styles.person}>
              <Text variant="body" weight="bold" style={{ color: colors.text }}>{item.name}</Text>
              {item.role ? <Pill tone="primary" label={memberRoleLabel(lang, item.role)} /> : null}
              {item.deactivatedAt ? <Text style={{ color: colors.muted }}>{rowDate(lang, item.deactivatedAt)}</Text> : null}
              {item.numberMoved ? <Text testID={`number-moved-${item.id}`} variant="bodySm" style={{ color: colors.muted }}>{memberError(new ApiClientError(409, 'number_moved'), lang)}</Text> : null}
            </View>
          </View>
          {item.canManage === false ? null : <View style={styles.controls}>
            <Button size="sm" testID={`undo-deactivate-${item.id}`} variant="secondary" label={lang === 'ar' ? 'رجّعه ومعاه الليدز اللي لسه محدش استلمها' : 'Restore with leads nobody has taken'} onPress={() => { act(() => api.undoDeactivate(item.id)); }} />
            <Button size="sm" testID={`reactivate-${item.id}`} variant="secondary" label={lang === 'ar' ? 'رجّعه' : 'Reactivate'} onPress={() => { act(() => api.reactivate(item.id)); }} />
            <Button testID={`delete-${item.id}`} size="sm" variant="danger" label={t(lang, 'tm_delGood')} onPress={() => setAsk({ title: t(lang, 'tm_delAsk'), body: item.name, actions: [{ label: t(lang, 'tm_delGood'), variant: 'danger', onPress: () => { act(() => api.deleteMember(item.id)); } }] })} />
          </View>}
        </View>
      )}
    />
    <ChoiceSheet ask={ask} onClose={() => setAsk(null)} cancelLabel={t(lang, 'cancel')} testID="member-delete-sheet" />
    </>
  );
}

type MemberRoleName = 'broker' | 'team_lead' | 'manager' | 'data_entry';

/**
 * The role and team of one member, the same choices as the website's Team page: the agency owner moves people between
 * broker, manager and data entry; a manager (or the owner) makes a broker a team lead and puts brokers in a team.
 * The server decides (services/team.js); the choices only hide what it would refuse.
 */
export function MemberRole({ id, role, teamLeadId, run }: { id: string; role: string; teamLeadId: string | null; run: (fn: () => Promise<unknown>) => Promise<void> }) {
  const lang = currentLang();
  const { colors } = useTheme();
  const [ask, setAsk] = React.useState<ChoiceAsk | null>(null);
  const { rights, workspace, inviteRoles } = useRightsState();
  const team = useQuery(teamOptions());
  const owner = rights.agencyOwner;
  const manager = rights.manager || owner;
  const cur = role as MemberRoleName;
  if (!['broker', 'team_lead', 'manager', 'data_entry'].includes(cur)) return null;
  const teamTierOnly = workspace?.tier === 'team';
  const allowTeamLead = Array.isArray(inviteRoles) ? inviteRoles.includes('team_lead') : !teamTierOnly;
  const allowDataEntry = Array.isArray(inviteRoles) ? inviteRoles.includes('data_entry') : !teamTierOnly;
  const choices: { value: MemberRoleName; label: string }[] = [
    { value: 'broker', label: ot(lang, 'broker') },
    ...(allowTeamLead ? [{ value: 'team_lead' as MemberRoleName, label: ot(lang, 'teamLead') }] : []),
    ...(owner ? [{ value: 'manager' as MemberRoleName, label: ot(lang, 'manager') }, ...(allowDataEntry ? [{ value: 'data_entry' as MemberRoleName, label: ot(lang, 'dataEntry') }] : [])] : []),
  ];
  // A manager who is not the owner may only move between broker and team lead.
  if (!owner && !['broker', 'team_lead'].includes(cur)) return null;
  const change = (to: MemberRoleName) => {
    if (to === cur) return;
    run(async () => {
      if (cur === 'team_lead') await api.teamRole(id, false);
      if (to === 'team_lead') {
        if (cur !== 'broker' && cur !== 'team_lead') await api.changeRole(id, 'broker');
        await api.teamRole(id, true);
      } else if (to !== 'broker' || (cur !== 'team_lead' && cur !== 'broker')) {
        await api.changeRole(id, to);
      }
    }).catch(() => {});
  };
  const leads = (team.data?.items ?? []).filter((m) => m.role === 'team_lead' && m.id !== id);
  return (
    <View style={{ gap: spacing.sm }}>
      <Text style={[{ color: colors.text }, sx.fontWeight700]}>{ot(lang, 'role')}</Text>
      <Chips<MemberRoleName> testID="member-role" options={choices} value={cur} onChange={(v) => setAsk({ title: ot(lang, 'roleAsk'), actions: [{ label: ot(lang, 'save'), variant: 'primary', onPress: () => change(v) }] })} />
      <ChoiceSheet ask={ask} onClose={() => setAsk(null)} cancelLabel={t(lang, 'cancel')} testID="member-role-sheet" />
      {manager && cur === 'broker' && leads.length ? (
        <>
          <Text style={[{ color: colors.text }, sx.fontWeight700]}>{ot(lang, 'team')}</Text>
          <Chips<string> testID="member-team" options={[{ value: '', label: ot(lang, 'noTeam') }, ...leads.map((m) => ({ value: m.id, label: m.name }))]} value={teamLeadId ?? ''} onChange={(v) => { run(() => api.setTeam(id, v || null)).catch(() => {}); }} />
        </>
      ) : null}
    </View>
  );
}

/** One broker's leads, newest activity first. */
function BrokerFinanceSettings({ id, onClose }: { id: string; onClose: () => void }) {
  const lang = currentLang();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['broker-finance-settings', id], queryFn: () => api.brokerFinanceSettings(id) });
  const [rate, setRate] = React.useState<string | null>(null);
  const [deals, setDeals] = React.useState<string | null>(null);
  const [commission, setCommission] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState<'rate' | 'target' | 'permission' | null>(null);
  const save = async (kind: 'rate' | 'target' | 'permission') => {
    if (!q.data || busy) return;
    setBusy(kind);
    try {
      if (kind === 'rate') await api.setBrokerCommissionRate(id, rate ?? q.data.rate ?? '');
      else if (kind === 'target') await api.setBrokerTarget(id, { deals: deals ?? String(q.data.deals ?? ''), commission: commission ?? q.data.commission ?? '' });
      else await api.setBrokerMoneyPermission(id, !q.data.canRecordMoney);
      await Promise.all([q.refetch(), qc.invalidateQueries({ queryKey: ['today'] })]);
      toast(t(lang, 'brokerFinanceSaved'));
    } catch (e) {
      toast(errorText(e, lang), true);
    } finally {
      setBusy(null);
    }
  };
  return (
    <Sheet visible onClose={onClose} title={t(lang, 'brokerFinanceSettings')}>
      <View style={styles.financeFields}>
        {q.isPending ? <Loading kind="people" label={t(lang, 'loading')} /> : null}
        {q.isError ? <ErrorView message={errorText(q.error, lang)} retryLabel={t(lang, 'retry')} onRetry={() => q.refetch()} /> : null}
        {q.data ? <>
          <Field label={t(lang, 'brokerEarningsRate')} value={rate ?? q.data.rate ?? ''} onChangeText={setRate} keyboardType="decimal-pad" />
          <Button label={t(lang, 'saveBrokerRate')} loading={busy === 'rate'} disabled={Boolean(busy)} onPress={() => save('rate')} />
          <Field label={t(lang, 'brokerMonthlyDeals')} value={deals ?? String(q.data.deals ?? '')} onChangeText={setDeals} keyboardType="number-pad" />
          <Field label={t(lang, 'brokerMonthlyCredit')} value={commission ?? q.data.commission ?? ''} onChangeText={setCommission} keyboardType="number-pad" />
          <Button label={t(lang, 'saveBrokerTarget')} loading={busy === 'target'} disabled={Boolean(busy)} onPress={() => save('target')} />
          {q.data.canDelegate ? <Button variant="secondary" loading={busy === 'permission'} disabled={Boolean(busy)} onPress={() => save('permission')}
            label={t(lang, q.data.canRecordMoney ? 'disableMoneyPermission' : 'enableMoneyPermission')} /> : null}
        </> : null}
      </View>
    </Sheet>
  );
}

export function TeamMemberScreen() {
  const { colors } = useTheme();
  const lang = currentLang();
  const nav = useNavigation<NativeStackNavigationProp<RootStackParams>>();
  const { id, name, role = '', me = false, teamLeadId = null, canManage = true } = useRoute<RouteProp<RootStackParams, 'TeamMember'>>().params;
  const rights = useRights();
  const qc = useQueryClient();
  const [ask, setAsk] = React.useState<ChoiceAsk | null>(null);
  const [financeOpen, setFinanceOpen] = React.useState(false);
  const [link, setLink] = React.useState<string | null>(null);
  const newLink = async () => {
    try { setLink((await api.teamLink(id)).url); } catch (e) { toast(memberError(e, lang), true); }
  };
  const admin = async (fn: () => Promise<unknown>) => {
    try { await fn(); } catch (e) { toast(memberError(e, lang), true); return; }
    // The change is saved; a failed refresh of the list must not read as a failed change.
    qc.invalidateQueries({ queryKey: ['team'] }).catch(() => {});
    qc.invalidateQueries({ queryKey: ['teamFormer'] }).catch(() => {});
    nav.goBack();
  };
  const list = useInfiniteQuery({
    queryKey: ['teamLeads', id],
    initialPageParam: 0,
    queryFn: ({ pageParam }) => api.leads({ broker: id, offset: pageParam }),
    getNextPageParam: (last) => (last.more ? last.offset + last.items.length : undefined),
  });
  if (list.isPending) return <Loading kind="people" label={t(lang, 'loading')} />;
  if (list.isError && !list.data) return <ErrorView message={errorText(list.error, lang)} retryLabel={t(lang, 'retry')} onRetry={async () => { await list.refetch(); }} />;
  const items: ApiLead[] = list.data.pages.flatMap((p) => p.items);
  return (
    <>
    <FlashList
      data={items}
      keyExtractor={(l) => l.ref}
      onEndReached={() => list.hasNextPage && !list.isFetchingNextPage && list.fetchNextPage()}
      onEndReachedThreshold={0.6}
      refreshing={list.isRefetching && !list.isFetchingNextPage}
      onRefresh={() => { list.refetch(); }}
      ListHeaderComponent={
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={styles.identity}>
            <InitialAvatar name={name ?? null} />
            <View style={styles.person}>
              <Text accessibilityRole="header" variant="body" weight="bold" style={{ color: colors.text }}>{name}</Text>
              {role ? <Pill tone="primary" label={memberRoleLabel(lang, role)} /> : null}
            </View>
          </View>
          {rights.manager || rights.agencyOwner ? <Button variant="secondary" label={t(lang, 'brokerFinanceSettings')} onPress={() => setFinanceOpen(true)} /> : null}
          {(rights.manager || rights.agencyOwner) && !me && canManage ? (
            <>
              <MemberRole id={id} role={role} teamLeadId={teamLeadId} run={admin} />
              <Button testID="member-new-link" size="sm" variant="secondary" label={lang === 'ar' ? 'لينك تيليجرام جديد' : 'New Telegram link'} onPress={newLink} />
              {link ? <View style={styles.controls}><Text testID="member-link" selectable style={[{ color: colors.text }, sx.flex1]}>{link}</Text><CopyButton testID="member-link-copy" text={link} kind="invite" /></View> : null}
              <Button testID="member-deactivate" size="sm" variant="danger" label={ot(lang, 'deactivate')} onPress={() => setAsk({ title: ot(lang, 'deactivateAsk'), actions: [{ label: ot(lang, 'deactivate'), variant: 'danger', onPress: () => { admin(async () => { const r = await api.deactivate(id); toast(suspendedText(r.released ?? 0, lang)); }).catch(() => {}); } }] })} />
            </>
          ) : null}
        </View>
      }
      ListEmptyComponent={<EmptyView title={t(lang, 'noLeadsHere')} icon="leads" actionLabel={t(lang, 'leadsTab')} onAction={() => nav.navigate('LeadsList')} />}
      renderItem={({ item }) => (
        <View style={styles.listSlot}><LeadCard lead={item} lang={lang} phoneVisibility="hidden" onPress={() => nav.navigate('Lead', { ref: item.ref })} /></View>
      )}
    />
    <ChoiceSheet ask={ask} onClose={() => setAsk(null)} cancelLabel={t(lang, 'cancel')} testID="member-deactivate-sheet" />
    {financeOpen ? <BrokerFinanceSettings id={id} onClose={() => setFinanceOpen(false)} /> : null}
    </>
  );
}

const styles = StyleSheet.create({
  toolbar: { paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, gap: spacing.sm },
  styleHead: { width: '100%', flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  card: { marginHorizontal: spacing.lg, marginTop: spacing.sm, borderWidth: 1, borderRadius: radius.card, padding: spacing.md, gap: spacing.sm },
  identity: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  person: { flex: 1, minWidth: 0, gap: spacing.xs },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  metrics: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm, borderWidth: 1, borderRadius: radius.md, padding: spacing.sm },
  metric: { fontVariant: ['tabular-nums'], flexGrow: 1 },
  controls: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  financeFields: { gap: spacing.sm },
  listSlot: { marginHorizontal: spacing.lg, marginTop: spacing.sm },
});
