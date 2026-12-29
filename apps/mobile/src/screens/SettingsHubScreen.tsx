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
import { sampleStop, useInSample } from '../sample';
import { Card } from '../components/Card';
import { Chips } from '../components/Chips';
import { DeleteAgencySheet } from '../components/DeleteAgencySheet';
import { Field } from '../components/Field';
import { ChoiceSheet, Sheet, type ChoiceAsk } from '../components/Sheet';
import { HubTabs, type HubTabItem } from '../components/HubTabs';
import { toast } from '../components/Toast';
import { syncDirection } from '../direction';
import { clearDraft } from '../draft';
import { errorText } from '../errors';
import { t } from '../i18n';
import { listsStore } from '../lists';
import { lockAvailable, useLock } from '../lock';
import { clearLocalBiometric, disableBiometricSignIn, enableBiometricSignIn, getBiometricHint } from '../biometricAuth';
import type { RootStackParams } from '../navigation';
import { usePrefs } from '../prefs';
import { stopPush } from '../push';
import { openStoreSubscriptionManagement } from '../iap';
import { meOptions } from '../queries';
import { openAssistant } from '../searchLink';
import { hasNavApp, isSoloWorkspace, useRightsState } from '../rights';
import { radius, spacing, useTheme } from '../theme';
import { NotificationsScreen } from './NotificationsScreen';
import { FxRatesScreen, UsageScreen } from './MoreScreens';

export type SettingsHubTab = 'app' | 'business' | 'notifications' | 'plan' | 'money';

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
  const inSample = useInSample();
  const { rights, nav, workspace } = useRightsState();
  const isSolo = isSoloWorkspace(workspace);

  const reopenSteps = async () => {
    try {
      await api.checklist('open');
      await queries.invalidateQueries({ queryKey: ['me'] });
      openAssistant(stack);
    } catch (e) {
      toast(errorText(e, lang), true);
    }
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
  const [typedDelete, setTypedDelete] = useState<{ solo: boolean; requestOnly: boolean; storeProvider: 'app_store' | 'play_store' | null } | null>(null);
  const [deleteWord, setDeleteWord] = useState('');
  const owner = rights.agencyOwner;
  const [agencyDelete, setAgencyDelete] = useState(false);
  const requiredDeleteWord = lang === 'ar' ? 'حذف' : 'DELETE';
  const deleteWordOk = ['DELETE', 'حذف'].includes(deleteWord.trim().toUpperCase());
  const runTypedDelete = async () => {
    if (!typedDelete || !deleteWordOk) return;
    setBusy(true);
    let scope: 'account' | 'agency' | null = null;
    try {
      scope = (await api.deleteAccount()).scope;
    } catch {
      toast(t(lang, 'deleteAccountFailed'));
    } finally {
      setBusy(false);
    }
    setTypedDelete(null);
    setDeleteWord('');
    if (scope === 'agency') toast(t(lang, 'deleteAgencyDone'));
    else if (scope === 'account') await out();
  };
  const confirmDelete = (solo: boolean, requestOnly: boolean, storeProvider?: 'app_store' | 'play_store' | null) => {
    setDeleteWord('');
    setTypedDelete({ solo, requestOnly, storeProvider: storeProvider ?? null });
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

            {!inSample && me.data?.checklist && !me.data.checklist.open && !me.data.checklist.finished ? (
              <Card testID="starter-reopen" onPress={() => { void reopenSteps(); }}>
                <Text variant="body" weight="bold" style={{ color: colors.text }}>{t(lang, 'starterTitle')}</Text>
                <Text variant="bodySm" style={{ color: colors.muted }}>{t(lang, 'starterSettings')}</Text>
              </Card>
            ) : null}
            {!inSample && me.data?.tips?.paused ? (
              <Card testID="tips-reopen" onPress={() => {
                api.tips('reopen').then(() => queries.invalidateQueries({ queryKey: ['me'] })).then(() => toast(lang === 'ar' ? 'نصائح اليوم رجعت على الرئيسية' : 'Daily tips are back on Home')).catch((e) => toast(errorText(e, lang), true));
              }}>
                <Text variant="body" weight="bold" style={{ color: colors.text }}>{lang === 'ar' ? 'نصائح اليوم' : 'Daily tips'}</Text>
                <Text variant="bodySm" style={{ color: colors.muted }}>{lang === 'ar' ? 'رجّع النصائح اليومية على الرئيسية.' : 'Put daily tips back on Home.'}</Text>
              </Card>
            ) : null}

            <View style={{ marginTop: spacing.md }}>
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
                variant="danger"
                size="md"
              />
            </View>
            <ChoiceSheet ask={deleteAsk} onClose={() => setDeleteAsk(null)} cancelLabel={t(lang, 'cancel')} testID="delete-account-sheet" />
            <Sheet
              visible={Boolean(typedDelete)}
              onClose={() => { setTypedDelete(null); setDeleteWord(''); }}
              title={t(lang, 'deleteAccountTitle')}
              testID="delete-confirm-sheet"
            >
              <Text variant="bodySm" style={{ color: colors.muted }}>
                {typedDelete
                  ? t(lang, typedDelete.requestOnly ? 'deleteAgencyBody' : typedDelete.solo ? 'deleteSoloBody' : 'deleteAccountBody')
                  : ''}
                {typedDelete?.storeProvider
                  ? (lang === 'ar'
                    ? `\n\nتنبيه مهم: عندك اشتراك نشط في ${typedDelete.storeProvider === 'play_store' ? 'Google Play' : 'App Store'}. حذف الحساب مش هيلغي الاشتراك تلقائيًا — لازم تلغيه من إعدادات المتجر عشان متتحاسبش تاني.`
                    : `\n\nImportant: You have an active ${typedDelete.storeProvider === 'play_store' ? 'Google Play' : 'App Store'} subscription. Deleting your account does not cancel it automatically — cancel it in your store settings to stop future charges.`)
                  : ''}
              </Text>
              <Field
                testID="delete-confirm-input"
                label={lang === 'ar' ? `اكتب «${requiredDeleteWord}» للتأكيد` : `Type ${requiredDeleteWord} to confirm`}
                value={deleteWord}
                onChangeText={setDeleteWord}
                autoCapitalize="characters"
                autoCorrect={false}
                placeholder={requiredDeleteWord}
                editable={!busy}
              />
              {typedDelete?.storeProvider ? (
                <Button
                  testID="delete-manage-store-sub"
                  variant="secondary"
                  label={lang === 'ar' ? 'إدارة اشتراك المتجر' : 'Manage store subscription'}
                  onPress={() => { void openStoreSubscriptionManagement(typedDelete.storeProvider!); }}
                  disabled={busy}
                />
              ) : null}
              <Button
                testID="delete-account-confirm"
                variant="danger"
                label={t(lang, typedDelete?.requestOnly ? 'deleteAgencyConfirm' : 'deleteAccountConfirm')}
                onPress={() => { void runTypedDelete(); }}
                loading={busy}
                disabled={!deleteWordOk || busy}
              />
              <Button testID="delete-confirm-cancel" variant="quiet" label={t(lang, 'cancel')} onPress={() => { setTypedDelete(null); setDeleteWord(''); }} disabled={busy} />
            </Sheet>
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
          <ScrollView contentContainerStyle={styles.pad} style={{ backgroundColor: colors.bg }} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" automaticallyAdjustKeyboardInsets>
            <AppSettings section="business" />
            {!isSolo ? <AppSettings section="permissions" /> : null}
            <FxRatesScreen embedded />
          </ScrollView>
        ) : null}

        {activeTab === 'notifications' ? <NotificationsScreen /> : null}

        {activeTab === 'plan' ? <UsageScreen /> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  pad: { padding: spacing.lg, paddingBottom: 96, gap: spacing.md },
  card: { borderWidth: 1, borderRadius: radius.card, padding: spacing.md, gap: spacing.sm },
  cardTitle: { marginTop: spacing.xs },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: spacing.xs },
});
