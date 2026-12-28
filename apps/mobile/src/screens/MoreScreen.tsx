import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { AppText as Text } from '../components/AppText';
import { BusySwitch } from '../components/BusySwitch';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../api';
import { useAuth } from '../auth';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { Chips } from '../components/Chips';
import { Field } from '../components/Field';
import { AppSettings } from '../components/AppSettings';
import { SampleCards } from '../components/SampleCards';
import { sampleStop } from '../sample';
import { Chevron, Icon, type IconName } from '../components/Icon';
import { Avatar, hidesAvatar } from '../components/Avatar';
import { listsStore } from '../lists';
import { clearDraft } from '../draft';
import { t } from '../i18n';
import { lockAvailable, useLock } from '../lock';
import { disableBiometricSignIn, enableBiometricSignIn, getBiometricHint } from '../biometricAuth';
import { hasNavApp, isSoloWorkspace, useRightsState } from '../rights';
import { meOptions } from '../queries';
import { odt } from '../ownerDashText';
import type { MoreScreenName } from '../roleNav';
import { familyRows, menuRows, moreSections, sectionIcon, sectionTarget } from '../navFromServer';
import { stopPush } from '../push';
import { radius, spacing, useTheme } from '../theme';
import { usePrefs } from '../prefs';
import { APP_BUILD, APP_VERSION, isStaging } from '../config';
import { switchServer } from '../switchServer';
import { fixLabel } from '../hotUpdater';
import { syncDirection } from '../direction';
import { toast } from '../components/Toast';
import { enter, layout } from '../motion';

const ROLE_LABELS: Record<string, { ar: string; en: string }> = {
  owner: { ar: 'مالك', en: 'Owner' },
  manager: { ar: 'مدير', en: 'Manager' },
  team_lead: { ar: 'تيم ليد', en: 'Team lead' },
  broker: { ar: 'بروكر', en: 'Broker' },
  data_entry: { ar: 'مدخل بيانات', en: 'Data entry' },
};

function HubCard({
  title,
  subtitle,
  icon,
  rtl,
  testID,
  index,
  onPress,
}: {
  title: string;
  subtitle: string;
  icon: IconName;
  rtl: boolean;
  testID: string;
  index: number;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  return (
    <Animated.View entering={enter(Math.min(index, 8))} layout={layout}>
      <Card variant="elevated" testID={testID} onPress={onPress} style={styles.hubCard}>
        <View style={[styles.iconCircle, { backgroundColor: colors.primarySoft }]}>
          <Icon name={icon} color={colors.primaryInk} size={22} />
        </View>
        <View style={styles.hubCopy}>
          <Text variant="body" weight="bold" style={{ color: colors.text }}>{title}</Text>
          <Text variant="caption" numberOfLines={2} style={{ color: colors.muted }}>{subtitle}</Text>
        </View>
        <Chevron rtl={rtl} color={colors.muted} />
      </Card>
    </Animated.View>
  );
}

/** One row of a grouped list: 52px min height, chevron flips in RTL, separator drawn by the group. `hint` names the pages inside it. */
function SettingsRow({ label, testID, rtl, last, onPress, icon, hint }: { label: string; icon?: IconName; hint?: string; testID: string; rtl: boolean; last?: boolean; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.setRow, !last && styles.setRowSep, !last && { borderBottomColor: colors.border }, pressed && { backgroundColor: colors.primarySoft }]}
    >
      {icon ? <Icon name={icon} color={colors.primaryInk} size={22} /> : null}
      <View style={styles.hubCopy}>
        <Text variant="body" style={{ color: colors.text }}>{label}</Text>
        {hint ? <Text variant="caption" numberOfLines={1} style={{ color: colors.muted }}>{hint}</Text> : null}
      </View>
      <Chevron rtl={rtl} color={colors.muted} />
    </Pressable>
  );
}

export function MoreScreen({ onOpen, onOpenSection, mode = 'menu' }: { onOpen?: (screen: MoreScreenName) => void; onOpenSection?: (key: string, title: string, family?: string) => void; mode?: 'menu' | 'settings' } = {}) {
  const { colors } = useTheme();
  const { broker, agencyName, signOut } = useAuth();
  const queries = useQueryClient();
  const { appearance, clientLang, setAppearance, setClientLang } = usePrefs();
  const setLang = useAuth((a) => a.setLang);
  const saveLocalEmail = useAuth((a) => a.setEmail);
  const [emailInput, setEmailInput] = useState(broker?.email ?? '');
  const [emailBusy, setEmailBusy] = useState(false);
  useEffect(() => { setEmailInput(broker?.email ?? ''); }, [broker?.email]);
  const saveEmail = async () => {
    const trimmed = emailInput.trim().toLowerCase();
    if (trimmed && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      toast(t(lang, 'emailBad'), true);
      return;
    }
    setEmailBusy(true);
    try {
      const r = await api.setEmail(trimmed || null);
      await saveLocalEmail(r.email);
      toast(t(lang, 'emailSaved'));
    } catch {
      toast(t(lang, 'emailBad'), true);
    } finally {
      setEmailBusy(false);
    }
  };

  const changeLang = async (l: 'ar' | 'en') => {
    if (sampleStop()) return;
    await api.setLang(l).catch(() => undefined);
    await setLang(l);
    if (syncDirection(l)) toast(t(l, 'restartForLayout'));
  };

  const [busy, setBusy] = useState(false);
  const lang = broker?.lang ?? 'ar';
  const rtl = lang === 'ar';
  const { rights, nav, workspace, platformOwner } = useRightsState();
  const isSolo = isSoloWorkspace(workspace);
  const { enabled, enable, disable } = useLock();
  const [lockMsg, setLockMsg] = useState<string | null>(null);
  const [canLock, setCanLock] = useState(true);
  const [bioEnabled, setBioEnabled] = useState(false);

  useEffect(() => {
    lockAvailable().then(setCanLock);
    getBiometricHint().then((h) => setBioEnabled(Boolean(h?.enabled))).catch(() => undefined);
  }, []);

  const signedIn = useAuth((a) => a.status === 'signedIn');
  const me = useQuery(meOptions(signedIn));
  const ts = me.data?.testSwitch ?? null;

  const switchRole = async (role: string) => {
    await api.testRole(role).catch(() => {});
    await queries.invalidateQueries();
  };
  const switchAct = async (user: string) => {
    await api.testAct(user).catch(() => {});
    await queries.invalidateQueries();
  };

  const toggleLock = async (on: boolean) => {
    setLockMsg(null);
    if (!on) return disable();
    if (!(await enable())) setLockMsg(t(lang, 'lockUnavailable'));
  };

  const toggleBiometric = async (on: boolean) => {
    setLockMsg(null);
    if (!on) {
      await disableBiometricSignIn();
      setBioEnabled(false);
      return;
    }
    const ok = await enableBiometricSignIn(t(lang, 'bioPromptTitle'));
    if (ok) setBioEnabled(true);
    else setLockMsg(t(lang, 'lockUnavailable'));
  };

  const out = async () => {
    setBusy(true);
    try {
      await stopPush();
      await api.logout().catch(() => {});
      queries.clear();
      await listsStore.removeClient();
      await clearDraft();
      await useLock.getState().disable();
      await signOut();
    } finally {
      setBusy(false);
    }
  };

  const [refreshAsk, setRefreshAsk] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const refreshSample = async () => {
    setRefreshAsk(false);
    setRefreshing(true);
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 180_000);
    await api.testRefresh(ctl.signal).catch(() => toast(t(lang, 'refreshSampleFailed')));
    clearTimeout(timer);
    queries.clear();
    await queries.invalidateQueries();
    setRefreshing(false);
  };

  const signOutButton = (
    <Button testID="sign-out" label={t(lang, 'signOut')} onPress={out} loading={busy} variant={mode === 'menu' ? 'danger' : 'secondary'} size={mode === 'menu' ? 'sm' : 'md'} />
  );

  const isManagerOrOwner = Boolean(rights.manager || rights.agencyOwner);
  // The server's menu sections (the same as the website's sidebar), or null for an old server: then the hand-made hubs below.
  const sections = mode === 'menu' ? moreSections(nav, rights)?.filter((s) => s.rows.some((r) => r.id !== 'add')) ?? null : null;
  // A server that folds related pages: one short list, the same rows as the website.
  const rows = mode === 'menu' ? menuRows(nav, rights) : null;
  let hubIndex = 0;
  const hub = (testID: string, title: string, subtitle: string, icon: IconName, target: MoreScreenName) => (
    <HubCard key={testID} testID={testID} title={title} subtitle={subtitle} icon={icon} rtl={rtl} index={hubIndex++} onPress={() => onOpen?.(target)} />
  );

  return (
    <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={[styles.body, { backgroundColor: colors.bg }]}>
      {mode === 'menu' ? (
        <Pressable
          testID="more-profile"
          accessibilityRole="button"
          onPress={() => onOpen?.('SettingsHub')}
          style={({ pressed }) => [
            styles.profile,
            { backgroundColor: colors.primarySoft, borderColor: colors.primaryText },
            pressed && styles.pressed,
          ]}
        >
          <Avatar name={broker?.name ?? null} uri={broker?.avatarUrl} hidden={hidesAvatar(broker?.role)} />
          <View style={styles.profileCopy}>
            <Text variant="body" weight="bold" style={{ color: colors.text }}>{broker?.name}</Text>
            <View style={styles.inline}>
              <Text style={{ color: colors.muted }}>{agencyName ? `${agencyName} · ` : ''}{t(lang, 'mrAccountSettings')}</Text>
              <Icon name="settings" size={14} color={colors.muted} />
            </View>
          </View>
          <Chevron rtl={rtl} color={colors.primaryInk} />
        </Pressable>
      ) : (
        <>
          <Text variant="title" style={{ color: colors.text }}>{broker?.name}</Text>
          {agencyName ? <Text variant="bodySm" style={{ color: colors.muted }}>{t(lang, 'agency')}: {agencyName}</Text> : null}
        </>
      )}

      {mode === 'menu' && platformOwner ? (
        <Card variant="elevated" testID="owner-mode-card" style={styles.group}>
          <SettingsRow testID="more-owner-mode" icon="gauge" label={odt(lang, 'ownerMode')} hint={odt(lang, 'ownerModeHint')} rtl={rtl} last onPress={() => onOpen?.('Platform')} />
        </Card>
      ) : null}

      {rows ? (
        <View>
          <Card variant="elevated" testID="more-rows" style={styles.group}>
            {rows.map((r, i) => (
              <SettingsRow
                key={r.id}
                testID={`more-${r.id}`}
                icon={r.icon}
                label={r.label[lang]}
                hint={(r.id === 'settings' ? r.tabs.filter((x) => x.id !== 'report') : r.tabs).map((x) => x.label[lang]).join(' · ')}
                rtl={rtl}
                last={i === rows.length - 1}
                onPress={() => {
                  if (r.id === 'settings') onOpen?.('SettingsHub');
                  else if (familyRows(nav, rights, r.family).length > 1) onOpenSection?.(r.id, r.label[lang], r.family);
                  else onOpen?.(r.screen);
                }}
              />
            ))}
          </Card>
        </View>
      ) : null}

      {mode === 'menu' && !rows && sections ? (
        <View style={styles.hubContainer}>
          {sections.map((section) => {
            const target = sectionTarget(section);
            const title = section.label[lang];
            const subtitle = section.rows.filter((r) => r.id !== 'add').slice(0, 3).map((r) => r.label[lang]).join(' · ');
            return (
              <HubCard
                key={section.key}
                testID={`hub-${section.key}`}
                title={title}
                subtitle={subtitle}
                icon={sectionIcon(section)}
                rtl={rtl}
                index={hubIndex++}
                onPress={() => ('screen' in target ? onOpen?.(target.screen) : onOpenSection?.(target.section, title))}
              />
            );
          })}
        </View>
      ) : null}

      {mode === 'menu' && !sections ? (
        <View style={styles.hubContainer}>
          {hub('hub-clients', t(lang, 'mrHubClients'), t(lang, 'mrHubClientsSub'), 'leads', 'ClientsHub')}
          {rights.owners ? hub('open-owners', t(lang, 'owners'), t(lang, 'mrHubOwnersSub'), 'owners', 'Owners') : null}
          {(!nav || hasNavApp(nav, 'ColdCalls')) ? hub('hub-cold-calls', t(lang, 'coldCalls'), t(lang, 'cc_hubSub'), 'phone', 'ColdCalls') : null}
          {hub('hub-projects', t(lang, 'mrHubProjects'), t(lang, 'mrHubProjectsSub'), 'units', 'ProjectsHub')}
          {hub('hub-tracking', t(lang, 'mrHubTracking'), t(lang, 'mrHubTrackingSub'), 'link', 'TrackingHub')}
          {hub('hub-deals', t(lang, 'mrHubDeals'), t(lang, 'mrHubDealsSub'), 'deal', 'DealsHub')}

          {isManagerOrOwner && isSolo ? (
            <>
              {hub('hub-mystats', t(lang, 'mrHubStats'), t(lang, 'mrHubStatsSub'), 'chart', 'Dashboard')}
              {(!nav || hasNavApp(nav, 'Portal')) ? hub('hub-portal', t(lang, 'portal'), t(lang, 'mrHubPortalSub'), 'building', 'Portal') : null}
              {(!nav || hasNavApp(nav, 'Plan')) ? hub('hub-plan-teammate', t(lang, 'mrHubPlanTeam'), t(lang, 'mrHubPlanTeamSub'), 'plan', 'Plan') : null}
            </>
          ) : null}

          {isManagerOrOwner && !isSolo ? (
            <>
              {(rights.team || !nav || hasNavApp(nav, 'Team') || hasNavApp(nav, 'LeadRules') || hasNavApp(nav, 'Requests') || hasNavApp(nav, 'Portal'))
                ? hub('hub-admin', t(lang, 'mrHubAdmin'), t(lang, 'mrHubAdminSub'), 'team', 'AdminHub') : null}
              {(!nav || hasNavApp(nav, 'Dashboard') || hasNavApp(nav, 'WinLoss') || hasNavApp(nav, 'Sources') || hasNavApp(nav, 'ActivityLog'))
                ? hub('hub-reports', t(lang, 'mrHubReports'), t(lang, 'mrHubReportsSub'), 'chart', 'ReportsHub') : null}
            </>
          ) : null}

          {isManagerOrOwner && hasNavApp(nav, 'Ads') ? hub('hub-ads', t(lang, 'ads'), t(lang, 'mrHubAdsSub'), 'send', 'Ads') : null}
        </View>
      ) : null}

      {mode === 'settings' ? (
        <>
          <Text testID="settings-me" variant="heading" style={[styles.section, { color: colors.text }]}>{t(lang, 'mrMe')}</Text>
          <AppSettings />
          {(rights.manager || rights.agencyOwner || isSolo) ? (
            <Card variant="elevated" testID="profile-email-card" style={styles.groupPad}>
              <Field testID="profile-email-input" label={t(lang, 'emailLabel')} value={emailInput} onChangeText={setEmailInput} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} placeholder="name@example.com" />
              <Text variant="caption" style={{ color: colors.muted }}>{t(lang, 'emailHint')}</Text>
              <Button testID="profile-email-save" size="sm" variant="secondary" label={t(lang, 'save')} loading={emailBusy} onPress={saveEmail} />
            </Card>
          ) : null}
          <Card variant="elevated" style={styles.group}>
            <SettingsRow testID="settings-open-notifications" label={t(lang, 'notifications')} rtl={rtl} last onPress={() => onOpen?.('Notifications')} />
          </Card>
          <Card variant="elevated" testID="app-settings" style={styles.groupPad}>
            <Text variant="bodySm" weight="bold" style={{ color: colors.text }}>{t(lang, 'appearance')}</Text>
            <Chips testID="appearance" value={appearance} options={[{ value: 'system' as const, label: t(lang, 'appSystem') }, { value: 'light' as const, label: t(lang, 'appLight') }, { value: 'dark' as const, label: t(lang, 'appDark') }]} onChange={setAppearance} />
            <Text variant="bodySm" weight="bold" style={{ color: colors.text }}>{t(lang, 'languageTitle')}</Text>
            <Chips testID="app-lang" value={lang} options={[{ value: 'ar' as const, label: 'العربية' }, { value: 'en' as const, label: 'English' }]} onChange={(l) => { changeLang(l); }} />
            <Text variant="bodySm" weight="bold" style={{ color: colors.text }}>{t(lang, 'clientLangTitle')}</Text>
            <Chips testID="client-lang" value={clientLang} options={[{ value: 'ar' as const, label: 'العربية' }, { value: 'en' as const, label: 'English' }]} onChange={setClientLang} />
            <Text variant="caption" style={{ color: colors.muted }}>{t(lang, 'clientLangHint')}</Text>
          </Card>

          {canLock || enabled || bioEnabled ? (
            <Card variant="elevated" style={styles.group}>
              <View style={[styles.switchRow, styles.setRowSep, { borderBottomColor: colors.border }]}>
                <Text variant="body" style={[styles.flex, { color: colors.text }]}>{t(lang, 'lockSetting')}</Text>
                <BusySwitch testID="lock-switch" value={enabled} onValueChange={toggleLock} trackColor={{ true: colors.primary, false: colors.border }} thumbColor={enabled ? colors.onPrimary : colors.muted} />
              </View>
              <View style={styles.switchRow}>
                <View style={styles.hubCopy}>
                  <Text variant="body" style={{ color: colors.text }}>{t(lang, 'bioSetting')}</Text>
                  <Text variant="caption" style={{ color: colors.muted }}>{t(lang, 'bioSettingHint')}</Text>
                </View>
                <BusySwitch testID="biometric-signin-switch" value={bioEnabled} onValueChange={toggleBiometric} trackColor={{ true: colors.primary, false: colors.border }} thumbColor={bioEnabled ? colors.onPrimary : colors.muted} />
              </View>
            </Card>
          ) : null}
          {lockMsg ? <Text accessibilityLiveRegion="polite" style={[styles.start, { color: colors.danger, textAlign: rtl ? 'right' : 'left' }]}>{lockMsg}</Text> : null}

          {rights.manager || rights.agencyOwner ? (
            <Card variant="elevated" testID="settings-agency" style={styles.group}>
              <View style={styles.groupHead}>
                <Text variant="heading" style={{ color: colors.text }}>{t(lang, 'mrAgencySection')}</Text>
                <Text variant="bodySm" style={{ color: colors.muted }}>{t(lang, 'mrAgencyHint')}</Text>
              </View>
              <SettingsRow testID="settings-open-usage" label={t(lang, 'mrAiPerPerson')} rtl={rtl} last={!rights.team} onPress={() => onOpen?.('Usage')} />
              {rights.team ? <SettingsRow testID="settings-open-team" label={t(lang, 'team')} rtl={rtl} last onPress={() => onOpen?.('Team')} /> : null}
            </Card>
          ) : null}

          {rights.agencyOwner ? (
            <Card variant="elevated" testID="settings-plan" style={styles.group}>
              <View style={styles.groupHead}>
                <Text variant="heading" style={{ color: colors.text }}>{t(lang, 'mrPlanBilling')}</Text>
              </View>
              <SettingsRow testID="settings-open-plan" label={t(lang, 'plan')} rtl={rtl} last onPress={() => onOpen?.('Plan')} />
            </Card>
          ) : null}
        </>
      ) : null}

      {ts && mode === 'settings' ? (
        <Card variant="elevated" testID="test-switch" style={styles.groupPad}>
          <Text variant="bodySm" weight="bold" style={{ color: colors.text }}>{t(lang, 'mrTestSwitch')}</Text>
          <Chips testID="test-role" value={ts.role} options={ts.roles.map((r) => ({ value: r, label: ROLE_LABELS[r]?.[lang] ?? r }))} onChange={(r) => { switchRole(r); }} />
          <Chips testID="test-act" value={ts.actingAs ?? 'me'} options={[{ value: 'me', label: t(lang, 'hb_testMe') }, ...(ts.people ?? []).map((p) => ({ value: p.id, label: p.name }))]} onChange={(u) => { switchAct(u); }} />
        </Card>
      ) : null}

      {ts && mode === 'menu' ? (
        <Card variant="elevated" testID="test-switch" style={styles.groupPad}>
          <Text variant="bodySm" weight="bold" style={{ color: colors.text }}>{t(lang, 'hb_testSwitch')}</Text>
          <Chips testID="test-role" value={ts.role} options={ts.roles.map((r) => ({ value: r, label: ROLE_LABELS[r]?.[lang] ?? r }))} onChange={(r) => { switchRole(r); }} />
          <Chips testID="test-act" value={ts.actingAs ?? 'me'} options={[{ value: 'me', label: t(lang, 'hb_testMe') }, ...(ts.people ?? []).map((p) => ({ value: p.id, label: p.name }))]} onChange={(u) => { switchAct(u); }} />
          <Chips testID="test-server" value={ts.staging ? 'staging' : 'main'} options={[{ value: 'main', label: t(lang, 'serverMain') }, { value: 'staging', label: t(lang, 'serverStaging') }]} onChange={(v) => { if ((v === 'staging') !== isStaging()) void switchServer(v === 'staging', () => queries.clear()); }} />
          {ts.staging ? <Button testID="test-refresh" size="sm" variant="secondary" label={t(lang, 'refreshSample')} loading={refreshing} onPress={() => setRefreshAsk(true)} /> : null}
          {refreshAsk ? (
            <>
              <Text variant="caption" style={{ color: colors.muted }}>{t(lang, 'refreshSampleAsk')}</Text>
              <Button testID="test-refresh-yes" size="sm" variant="danger" label={t(lang, 'refreshSample')} loading={refreshing} onPress={() => { void refreshSample(); }} />
            </>
          ) : null}
        </Card>
      ) : null}

      {mode === 'menu' ? <SampleCards /> : null}

      <View style={styles.footer}>
        {mode === 'menu' ? <Button testID="more-support" size="sm" variant="secondary" label={lang === 'en' ? 'Support & Suggestions' : 'الدعم والاقتراحات'} onPress={() => { const { navigationRef } = require('../navigation') as { navigationRef: { isReady: () => boolean; navigate: (s: string) => void } }; if (navigationRef.isReady()) navigationRef.navigate('Support'); }} /> : null}
        <Text variant="caption" testID="app-version" style={[styles.center, { color: colors.muted }]}>
          {t(lang, 'appVersionLabel')}: {[`${APP_VERSION} (${APP_BUILD})`, fixLabel()].filter(Boolean).join(' · ')}
        </Text>
        {mode === 'menu' ? signOutButton : null}
      </View>
      {mode === 'settings' ? signOutButton : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  body: { padding: spacing.lg, paddingBottom: 96, gap: spacing.md },
  profile: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.card,
    borderWidth: 1,
  },
  pressed: { opacity: 0.9 },
  profileCopy: { flex: 1 },
  inline: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  section: { marginTop: spacing.sm },
  group: { padding: 0, overflow: 'hidden' },
  groupPad: { padding: spacing.md, gap: spacing.sm },
  groupHead: { padding: spacing.md, gap: spacing.xs },
  setRow: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  setRowSep: { borderBottomWidth: StyleSheet.hairlineWidth },
  switchRow: { minHeight: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: spacing.md },
  start: { paddingHorizontal: spacing.xs },
  center: { textAlign: 'center' },
  hubContainer: { gap: spacing.sm },
  hubCard: { flexDirection: 'row', alignItems: 'center', padding: spacing.md, gap: spacing.md },
  iconCircle: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  hubCopy: { flex: 1, gap: 2 },
  footer: { marginTop: spacing.md, gap: spacing.md },
});
