import React, { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigation, useRoute } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RouteProp } from '@react-navigation/native';
import { ApiClientError } from '@wehdathub/shared';
import { api } from '../api';
import { useAuth } from '../auth';
import { AppText as Text } from '../components/AppText';
import { BusySwitch } from '../components/BusySwitch';
import { Button } from '../components/Button';
import { AppSettings } from '../components/AppSettings';
import { SampleCards } from '../components/SampleCards';
import { sampleStop } from '../sample';
import { Card } from '../components/Card';
import { Chips } from '../components/Chips';
import { DeleteAgencySheet } from '../components/DeleteAgencySheet';
import { ChoiceSheet, type ChoiceAsk } from '../components/Sheet';
import { HubTabs, type HubTabItem } from '../components/HubTabs';
import { toast } from '../components/Toast';
import { APP_BUILD, APP_VERSION } from '../config';
import { syncDirection } from '../direction';
import { clearDraft } from '../draft';
import { errorText } from '../errors';
import { t } from '../i18n';
import { listsStore } from '../lists';
import { isStaging } from '../config';
import { switchServer } from '../switchServer';
import { lockAvailable, useLock } from '../lock';
import { clearLocalBiometric, disableBiometricSignIn, enableBiometricSignIn, getBiometricHint } from '../biometricAuth';
import type { RootStackParams } from '../navigation';
import { usePrefs } from '../prefs';
import { stopPush } from '../push';
import { openStoreSubscriptionManagement } from '../iap';
import { meOptions } from '../queries';
import { openAssistant } from '../searchLink';
import { hasNavApp, useRightsState } from '../rights';
import { radius, spacing, useTheme } from '../theme';
import { NotificationsScreen } from './NotificationsScreen';
import { FxRatesScreen, UsageScreen } from './MoreScreens';
import { ReportScreen } from './InsightsScreens';

export type SettingsHubTab = 'app' | 'business' | 'notifications' | 'plan' | 'money' | 'support';

const ROLE_LABELS: Record<string, { ar: string; en: string }> = {
  owner: { ar: 'مالك', en: 'Owner' },
  manager: { ar: 'مدير', en: 'Manager' },
  team_lead: { ar: 'تيم ليد', en: 'Team lead' },
  broker: { ar: 'بروكر', en: 'Broker' },
  data_entry: { ar: 'مدخل بيانات', en: 'Data entry' },
};

export function SettingsHubScreen() {
  const { colors, elev } = useTheme();
  const { broker, signOut } = useAuth();
  const lang = broker?.lang ?? 'ar';
  const route = useRoute<RouteProp<RootStackParams, 'SettingsHub'>>();
  const stack = useNavigation<NativeStackNavigationProp<RootStackParams>>();
  const [tab, setTab] = useState<SettingsHubTab>(route.params?.initialTab ?? 'app');

  const queries = useQueryClient();
  const { appearance, clientLang, setAppearance, setClientLang } = usePrefs();
  const setLang = useAuth((a) => a.setLang);

  const changeLang = async (l: 'ar' | 'en') => {
    if (sampleStop()) return;
    await api.setLang(l).catch(() => undefined);
    await setLang(l);
    if (syncDirection(l)) toast(t(l, 'restartForLayout'));
  };

  const [busy, setBusy] = useState(false);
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
  const { rights, nav, workspace } = useRightsState();
  const isSolo = workspace?.mode ? workspace.mode === 'solo' : Boolean(workspace?.solo);
  const ts = me.data?.testSwitch ?? null;

  const reopenSteps = async () => {
    try {
      await api.checklist('open');
      await queries.invalidateQueries({ queryKey: ['me'] });
      openAssistant(stack);
    } catch (e) {
      toast(errorText(e, lang), true);
    }
  };

  const switchRole = async (role: string) => {
    await api.testRole(role).catch(() => {});
    await queries.invalidateQueries();
  };
  const switchAct = async (user: string) => {
    await api.testAct(user).catch(() => {});
    await queries.invalidateQueries();
  };

  const [refreshAsk, setRefreshAsk] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const refreshSample = async () => {
    setRefreshAsk(false);
    setRefreshing(true);
    // The whole set is loaded again, which can pass the usual 30 s limit of a write.
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 180_000);
    await api.testRefresh(ctl.signal).catch(() => toast(t(lang, 'refreshSampleFailed')));
    clearTimeout(timer);
    queries.clear();
    await queries.invalidateQueries();
    setRefreshing(false);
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

  const [deleteAsk, setDeleteAsk] = useState<ChoiceAsk | null>(null);
  const owner = rights.agencyOwner;
  const [agencyDelete, setAgencyDelete] = useState(false);
  const confirmDelete = (solo: boolean, requestOnly: boolean, storeProvider?: 'app_store' | 'play_store' | null) => {
    const baseBody = t(lang, requestOnly ? 'deleteAgencyBody' : solo ? 'deleteSoloBody' : 'deleteAccountBody');
    const storeWarn = storeProvider
      ? (lang === 'ar'
        ? `\n\nتنبيه مهم: عندك اشتراك نشط في ${storeProvider === 'play_store' ? 'Google Play' : 'App Store'}. حذف الحساب مش هيلغي الاشتراك تلقائيًا — لازم تلغيه من إعدادات المتجر عشان متتحاسبش تاني.`
        : `\n\nImportant: You have an active ${storeProvider === 'play_store' ? 'Google Play' : 'App Store'} subscription. Deleting your account does not cancel it automatically — cancel it in your store settings to stop future charges.`)
      : '';
    const actions: ChoiceAsk['actions'] = [{
      label: t(lang, requestOnly ? 'deleteAgencyConfirm' : 'deleteAccountConfirm'),
      variant: 'danger',
      testID: 'delete-account-confirm',
      onPress: async () => {
        setBusy(true);
        let scope: 'account' | 'agency' | null = null;
        try {
          scope = (await api.deleteAccount()).scope;
        } catch {
          toast(t(lang, 'deleteAccountFailed'));
        } finally {
          setBusy(false);
        }
        if (scope === 'agency') toast(t(lang, 'deleteAgencyDone'));
        else if (scope === 'account') await out();
      },
    }];
    if (storeProvider) {
      actions.push({
        label: lang === 'ar' ? 'إدارة اشتراك المتجر' : 'Manage store subscription',
        variant: 'secondary',
        testID: 'delete-manage-store-sub',
        onPress: () => { void openStoreSubscriptionManagement(storeProvider); },
      });
    }
    setDeleteAsk({
      title: t(lang, 'deleteAccountTitle'),
      body: baseBody + storeWarn,
      actions,
    });
  };
  // The server says what deleting means now: a one-person account closes at once, an agency with a team needs a code.
  const askDelete = async () => {
    if (sampleStop()) return;
    setBusy(true);
    try {
      const info = await api.deletionInfo();
      if (info?.codeRequired) setAgencyDelete(true);
      else confirmDelete(info?.scope === 'solo', !info && owner, info?.hasActiveStoreSubscription ? (info.storeProvider ?? 'app_store') : null);
    } catch (e) {
      toast(errorText(e, lang));
    } finally {
      setBusy(false);
    }
  };

  const askSignOutAll = () => {
    if (sampleStop()) return;
    setDeleteAsk({
      title: t(lang, 'signOutAllTitle'),
      body: t(lang, 'signOutAllBody'),
      actions: [{
        label: t(lang, 'signOutAll'),
        variant: 'danger',
        testID: 'sign-out-all-confirm',
        onPress: async () => {
          setBusy(true);
          let ended = false;
          try {
            await api.logoutAll();
            await clearLocalBiometric();
            ended = true;
          } catch (e) {
            toast(e instanceof ApiClientError && e.status === 404 ? t(lang, 'updateServer') : t(lang, 'signOutAllFailed'));
          } finally {
            setBusy(false);
          }
          if (ended) await out();
        },
      }],
    });
  };

  const askLeave = () => {
    if (sampleStop()) return;
    setDeleteAsk({
      title: lang === 'ar' ? 'تسيب الفريق؟' : 'Leave the team?',
      body: lang === 'ar' ? 'دخولك للفريق هينتهي فورًا، والليدز المفتوحة بتاعتك هترجع للمدير.' : 'Your access ends at once, and your open leads go back to the manager.',
      actions: [{
        label: lang === 'ar' ? 'أيوه، سيب الفريق' : 'Yes, leave the team',
        variant: 'danger',
        testID: 'leave-team-confirm',
        onPress: async () => {
          setBusy(true);
          let left = false;
          try {
            await api.leaveTeam();
            left = true;
          } catch {
            toast(t(lang, 'deleteAccountFailed'));
          } finally {
            setBusy(false);
          }
          if (left) await out();
        },
      }],
    });
  };

  const showPlanTab = nav ? (hasNavApp(nav, 'Plan') || hasNavApp(nav, 'Usage')) : (rights.manager || rights.agencyOwner);
  const tabs: readonly HubTabItem<SettingsHubTab>[] = [
    { id: 'app', label: t(lang, 'hb_appSettings'), testID: 'hub-tab-app' },
    ...(rights.manager ? [{ id: 'business' as const, label: t(lang, isSolo ? 'hb_business' : 'hb_agency'), testID: 'hub-tab-business' }] : []),
    { id: 'notifications', label: t(lang, 'hb_notif'), testID: 'hub-tab-notifications' },
    ...(showPlanTab ? [{ id: 'plan' as const, label: t(lang, 'hb_plan'), testID: 'hub-tab-plan' }] : []),
    { id: 'support', label: t(lang, 'hb_support'), testID: 'hub-tab-support' },
  ];
  const mappedTab: SettingsHubTab = tab === 'money' ? 'business' : tab;
  const activeTab: SettingsHubTab = tabs.some((x) => x.id === mappedTab) ? mappedTab : 'app';

  return (
    <View style={[styles.flex, { backgroundColor: colors.bg }]}>
      <HubTabs tabs={tabs} active={activeTab} onSelect={setTab} testID="settings-hub-tabs" />
      <View style={styles.flex}>
        {activeTab === 'app' ? (
          <ScrollView contentContainerStyle={styles.pad} style={{ backgroundColor: colors.bg }}>
            <AppSettings section="personal" />
            <View style={[styles.card, elev('md'), { borderColor: colors.border, backgroundColor: colors.card }]} testID="app-settings">
              <Text style={[styles.cardTitle, { color: colors.text }]}>{t(lang, 'appearance')}</Text>
              <Chips
                testID="appearance"
                value={appearance}
                options={[
                  { value: 'system' as const, label: t(lang, 'appSystem') },
                  { value: 'light' as const, label: t(lang, 'appLight') },
                  { value: 'dark' as const, label: t(lang, 'appDark') },
                ]}
                onChange={setAppearance}
              />
              <Text style={[styles.cardTitle, { color: colors.text }]}>{t(lang, 'languageTitle')}</Text>
              <Chips
                testID="app-lang"
                value={lang}
                options={[
                  { value: 'ar' as const, label: 'العربية' },
                  { value: 'en' as const, label: 'English' },
                ]}
                onChange={(l) => { changeLang(l); }}
              />
              <Text style={[styles.cardTitle, { color: colors.text }]}>{t(lang, 'clientLangTitle')}</Text>
              <Chips
                testID="client-lang"
                value={clientLang}
                options={[
                  { value: 'ar' as const, label: 'العربية' },
                  { value: 'en' as const, label: 'English' },
                ]}
                onChange={setClientLang}
              />
              <Text style={{ color: colors.muted }}>{t(lang, 'clientLangHint')}</Text>
            </View>

            {canLock || enabled || bioEnabled ? (
              <View style={[styles.card, elev('sm'), { borderColor: colors.border, backgroundColor: colors.card }]}>
                <View style={styles.switchRow}>
                  <View style={styles.flex}>
                    <Text style={{ color: colors.text }}>{t(lang, 'lockSetting')}</Text>
                    <Text variant="caption" style={{ color: colors.muted }}>{t(lang, 'lockSettingHint')}</Text>
                  </View>
                  <BusySwitch
                    testID="lock-switch"
                    value={enabled}
                    onValueChange={toggleLock}
                    trackColor={{ true: colors.primary, false: colors.border }}
                    thumbColor={enabled ? colors.onPrimary : colors.muted}
                  />
                </View>
                <View style={[styles.switchRow, { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border, paddingTop: spacing.sm }]}>
                  <View style={styles.flex}>
                    <Text style={{ color: colors.text }}>{t(lang, 'bioSetting')}</Text>
                    <Text variant="caption" style={{ color: colors.muted }}>{t(lang, 'bioSettingHint')}</Text>
                  </View>
                  <BusySwitch
                    testID="biometric-signin-switch"
                    value={bioEnabled}
                    onValueChange={toggleBiometric}
                    trackColor={{ true: colors.primary, false: colors.border }}
                    thumbColor={bioEnabled ? colors.onPrimary : colors.muted}
                  />
                </View>
                {lockMsg ? <Text style={{ color: colors.danger, textAlign: lang === 'ar' ? 'right' : 'left' }}>{lockMsg}</Text> : null}
              </View>
            ) : null}

            <View style={{ marginTop: spacing.md }}>
              <Button
                testID="sign-out"
                label={t(lang, 'signOut')}
                onPress={out}
                loading={busy}
                variant="danger"
                size="md"
              />
            </View>
            <View style={{ marginTop: spacing.sm }}>
              <Button testID="sign-out-all" label={t(lang, 'signOutAll')} onPress={askSignOutAll} disabled={busy} variant="secondary" size="md" />
            </View>
            {!owner ? (
              <View style={{ marginTop: spacing.sm }}>
                <Button testID="leave-team" label={lang === 'ar' ? 'سيب الفريق' : 'Leave the team'} onPress={askLeave} disabled={busy} variant="quiet" size="md" />
              </View>
            ) : null}
            <View style={{ marginTop: spacing.sm }}>
              <Button
                testID="delete-account"
                label={t(lang, 'deleteAccount')}
                onPress={askDelete}
                disabled={busy}
                variant="quiet"
                size="md"
              />
            </View>
            <ChoiceSheet ask={deleteAsk} onClose={() => setDeleteAsk(null)} cancelLabel={t(lang, 'cancel')} testID="delete-account-sheet" />
            <DeleteAgencySheet
              visible={agencyDelete}
              lang={lang}
              onClose={() => setAgencyDelete(false)}
              onDone={() => { setAgencyDelete(false); toast(t(lang, 'deleteAgencyConfirmed')); }}
              onSignedOut={out}
            />
          </ScrollView>
        ) : null}

        {activeTab === 'business' ? (
          <ScrollView contentContainerStyle={styles.pad} style={{ backgroundColor: colors.bg }} keyboardShouldPersistTaps="handled">
            <AppSettings section="business" />
            {!isSolo ? <AppSettings section="permissions" /> : null}
            <FxRatesScreen embedded />
          </ScrollView>
        ) : null}

        {activeTab === 'notifications' ? <NotificationsScreen /> : null}

        {activeTab === 'plan' ? <UsageScreen /> : null}

        {activeTab === 'support' ? (
          <ScrollView contentContainerStyle={styles.pad} style={{ backgroundColor: colors.bg }}>
            {me.data?.checklist ? (
              <Card testID="starter-reopen" onPress={() => { void reopenSteps(); }}>
                <Text variant="body" weight="bold" style={{ color: colors.text }}>{t(lang, 'starterTitle')}</Text>
                <Text variant="bodySm" style={{ color: colors.muted }}>{t(lang, 'starterSettings')}</Text>
              </Card>
            ) : null}
            <SampleCards />
            <ReportScreen />
            {ts ? (
              <View style={[styles.card, elev('md'), { borderColor: colors.border, backgroundColor: colors.card, marginTop: spacing.md }]} testID="test-switch">
                <Text variant="bodySm" weight="bold" style={[styles.cardTitle, { color: colors.text }]}>{t(lang, 'hb_testSwitch')}</Text>
                <Chips
                  testID="test-role"
                  value={ts.role}
                  options={ts.roles.map((r) => ({ value: r, label: ROLE_LABELS[r]?.[lang] ?? r }))}
                  onChange={(r) => { switchRole(r); }}
                />
                <Chips testID="test-act" value={ts.actingAs ?? 'me'} options={[{ value: 'me', label: t(lang, 'hb_testMe') }, ...(ts.people ?? []).map((p) => ({ value: p.id, label: p.name }))]} onChange={(u) => { switchAct(u); }} />
                <Chips testID="test-server" value={ts.staging ? 'staging' : 'main'} options={[{ value: 'main', label: t(lang, 'serverMain') }, { value: 'staging', label: t(lang, 'serverStaging') }]} onChange={(v) => { if ((v === 'staging') !== isStaging()) void switchServer(v === 'staging', () => queries.clear()); }} />
                {ts.staging ? <Button testID="test-refresh" size="sm" variant="secondary" label={t(lang, 'refreshSample')} loading={refreshing} onPress={() => setRefreshAsk(true)} /> : null}
                {refreshAsk ? (
                  <>
                    <Text variant="caption" style={{ color: colors.muted }}>{t(lang, 'refreshSampleAsk')}</Text>
                    <Button testID="test-refresh-yes" size="sm" variant="danger" label={t(lang, 'refreshSample')} loading={refreshing} onPress={() => { void refreshSample(); }} />
                  </>
                ) : null}
              </View>
            ) : null}
            <Text testID="app-version" variant="caption" style={[styles.version, { color: colors.muted }]}>
              {t(lang, 'appVersionLabel')}: {APP_VERSION} ({APP_BUILD})
            </Text>
          </ScrollView>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  pad: { padding: spacing.lg, gap: spacing.md },
  card: { borderWidth: 1, borderRadius: radius.card, padding: spacing.md, gap: spacing.sm },
  cardTitle: { marginTop: spacing.xs },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: spacing.xs },
  version: { textAlign: 'center', marginTop: spacing.lg },
});
