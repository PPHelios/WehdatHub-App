import React, { useEffect, useState } from 'react';
import { PressableScale } from './PressableScale';
import { Image, StyleSheet, View } from 'react-native';
import { AppText as Text } from './AppText';
import { BusySwitch } from './BusySwitch';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { AppSettingsSwitches } from '@wehdathub/shared';
import { api } from '../api';
import { useAuth } from '../auth';
import { compressPhoto } from '../compress';
import { pickPhotos } from '../photos';
import { useRights } from '../rights';
import { sampleStop } from '../sample';
import { t } from '../i18n';
import { radius, spacing, typeScale, useTheme } from '../theme';
import { Avatar, hidesAvatar } from './Avatar';
import { OwnerAlertsBox } from './OwnerAlertsBox';
import { Chips } from './Chips';
import { ChoiceSheet, type ChoiceAsk } from './Sheet';
import { Field } from './Field';
import { meOptions } from '../queries';
import { Button } from './Button';
import { Icon } from './Icon';
import { toast } from './Toast';
import { ErrorView } from './StateViews';
import { errorText } from '../errors';

type SettingsBody = Parameters<typeof api.saveAppSettings>[0];

export type AppSettingsSection = 'all' | 'personal' | 'business' | 'permissions';

/** Personal defaults and, for managers/owners, business branding and team permissions. Each change saves as it happens. */
export function AppSettings({ section = 'all' }: { section?: AppSettingsSection }) {
  const { colors } = useTheme();
  const lang = useAuth((s) => s.broker?.lang) ?? 'ar';
  const me = useAuth((s) => s.broker);
  const setAvatar = useAuth((s) => s.setAvatar);
  const rights = useRights();
  const qc = useQueryClient();
  const platformOwner = useQuery(meOptions()).data?.platformOwner === true;
  const q = useQuery({ queryKey: ['app-settings'], queryFn: () => api.appSettings() });
  const [quiet, setQuiet] = useState(true);
  const [sw, setSw] = useState<AppSettingsSwitches | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [msgBad, setMsgBad] = useState(false);
  const [logoRemoveAsk, setLogoRemoveAsk] = useState<ChoiceAsk | null>(null);
  const [secretAsk, setSecretAsk] = useState<ChoiceAsk | null>(null);
  const [prefix, setPrefix] = useState('');
  const [prefixBad, setPrefixBad] = useState(false);
  const showPersonal = section === 'all' || section === 'personal';
  const showBusiness = section === 'all' || section === 'business';
  const showPermissions = section === 'all' || section === 'permissions';
  useEffect(() => {
    if (!q.data) return;
    setQuiet(q.data.quietLine);
    setSw(q.data.switches);
    if (q.data.codePrefix !== undefined) setPrefix(q.data.codePrefix);
  }, [q.data]);
  if (q.isError && !q.data) return <ErrorView message={errorText(q.error, lang)} retryLabel={t(lang, 'retry')} onRetry={() => q.refetch()} />;
  if (!q.data) return null;
  const saved = q.data;
  const changeAvatar = async () => {
    if (sampleStop()) return;
    const [file] = await pickPhotos(1);
    if (!file) return;
    try {
      const r = await api.uploadAvatar(await compressPhoto(file, 512));
      await setAvatar(r.avatarUrl);
      toast(t(lang, 'notifSaved'));
    } catch (e) {
      toast(errorText(e, lang), true);
    }
  };
  const removeAvatar = async () => {
    if (sampleStop()) return;
    try {
      await api.deleteAvatar();
      await setAvatar(null);
      toast(t(lang, 'notifSaved'));
    } catch (e) {
      toast(errorText(e, lang), true);
    }
  };
  /** One save. The new value is already on screen; a failure puts `revert`'s value back and says so. */
  const persist = async (body: SettingsBody, revert: () => void) => {
    setBusy(true);
    try {
      await api.saveAppSettings(body);
      for (const key of ['app-settings', 'me', 'unit', 'units', 'lead', 'leads', 'today']) qc.invalidateQueries({ queryKey: [key] });
    } catch (e) {
      revert();
      toast(errorText(e, lang), true);
    } finally {
      setBusy(false);
    }
  };
  const setQuietLine = (value: boolean) => {
    const before = quiet;
    setQuiet(value);
    persist({ quietLine: value }, () => setQuiet(before));
  };
  const setSwitch = (key: keyof AppSettingsSwitches, value: boolean) => {
    const before = sw;
    setSw({ ...before, [key]: value });
    persist({ switches: { [key]: value } as Partial<AppSettingsSwitches> }, () => setSw(before));
  };
  const hasSwitches = sw && Object.values(sw).some((v) => typeof v === 'boolean');
  const confirmRemoveLogo = () => setLogoRemoveAsk({
    title: t(lang, 'logoRemove'),
    body: t(lang, 'logoRemoveAsk'),
    actions: [{
      label: t(lang, 'logoRemove'),
      variant: 'danger',
      testID: 'logo-remove-confirm',
      onPress: async () => {
        try {
          await api.removeLogo();
          qc.invalidateQueries({ queryKey: ['app-settings'] });
          setMsg(t(lang, 'notifSaved'));
          setMsgBad(false);
        } catch (e) {
          setMsg(errorText(e, lang));
          setMsgBad(true);
        }
      },
    }],
  });
  return (
    <View style={styles.box}>
      {showPersonal ? (
        <>
          <View style={styles.avatarBox}>
            <View>
              <Avatar name={me?.name ?? null} uri={me?.avatarUrl} size={96} hidden={hidesAvatar(me?.role)} />
              <PressableScale soft testID="avatar-pick" accessibilityRole="button" accessibilityLabel={t(lang, 'avatarChange')} onPress={changeAvatar} style={[styles.camera, { backgroundColor: colors.primary, borderColor: colors.bg }]}>
                <Icon name="edit" color={colors.onPrimary} size={16} />
              </PressableScale>
            </View>
            {me?.avatarUrl ? <Button testID="avatar-remove" size="sm" variant="secondary" label={t(lang, 'avatarRemove')} onPress={removeAvatar} /> : null}
          </View>
          <Text style={[styles.h, { color: colors.text }]}>⚙️ {t(lang, 'myDefaults')}</Text>
          <View style={[styles.card, { borderColor: colors.border, backgroundColor: colors.card }]} testID="quiet-section">
            <View style={styles.row}>
              <Text style={[styles.flex, { color: colors.text }]}>{t(lang, 'quietLineLabel')}</Text>
              <BusySwitch testID="quietline-switch" accessibilityLabel={t(lang, 'quietLineLabel')} value={quiet} disabled={busy} onValueChange={setQuietLine} />
            </View>
            <Text style={{ color: colors.muted }}>{t(lang, 'quietLineHint')}</Text>
          </View>
        </>
      ) : null}
      {showPermissions && hasSwitches ? (
        <>
          <Text style={[styles.h, { color: colors.text }]}>{t(lang, 'teamPermissionsTitle')}</Text>
          {typeof sw.brokersMayWrite === 'boolean' ? (
            <View style={styles.row}>
              <Text style={[styles.flex, { color: colors.text }]}>{t(lang, 'brokersMayWriteLabel')}</Text>
              <BusySwitch testID="sw-write" disabled={busy} value={sw.brokersMayWrite} onValueChange={(v) => setSwitch('brokersMayWrite', v)} />
            </View>
          ) : null}
          {typeof sw.dataEntryOwners === 'boolean' ? (
            <View style={styles.switchGroup}>
              <View style={styles.row}>
                <Text style={[styles.flex, { color: colors.text }]}>{t(lang, 'dataEntryOwnersLabel')}</Text>
                <BusySwitch testID="sw-owners" disabled={busy} value={sw.dataEntryOwners} onValueChange={(v) => setSwitch('dataEntryOwners', v)} />
              </View>
              <Text style={{ color: colors.muted }}>{t(lang, 'dataEntryOwnersHint')}</Text>
            </View>
          ) : null}
          {([
            ['brokersEditColleagueUnits', 'iB_as_brokersEditColleagueUnits', !sw.brokersMayWrite],
            ['brokersSeeAllLeads', 'iB_as_brokersSeeAllLeads', false],
            ['brokersWorkSharedLeads', 'iB_as_brokersWorkSharedLeads', !sw.brokersSeeAllLeads],
            ['dataEntryColdCallUpload', 'iB_as_dataEntryColdCallUpload', false],
            ['dataEntryColdCallAssign', 'iB_as_dataEntryColdCallAssign', false],
            ['dataEntryColdCallManage', 'iB_as_dataEntryColdCallManage', false],
          ] as const).map(([key, labelKey, locked]) => typeof sw[key] === 'boolean' && (key !== 'dataEntryColdCallManage' || sw.dataEntryColdCallUpload === undefined) && (
            <View key={key} style={styles.row}>
              <Text style={[styles.flex, { color: colors.text }]}>{t(lang, labelKey)}</Text>
              <BusySwitch testID={key} accessibilityLabel={t(lang, labelKey)} disabled={busy || locked} value={sw[key]} onValueChange={(value) => setSwitch(key, value)} />
            </View>
          ))}
        </>
      ) : null}
      {showPermissions && saved.secretDetails ? (
        <View style={[styles.card, { borderColor: colors.border, backgroundColor: colors.card }]} testID="secret-section">
          <Text style={[styles.flex, { color: colors.text }]}>{t(lang, 'secretDetailsTitle')}</Text>
          <Chips<'restricted' | 'all'> testID="secret-scope" disabled={busy} value={saved.secretDetails} onChange={(v) => {
            if (v === saved.secretDetails) return;
            if (v === 'all') {
              setSecretAsk({
                title: t(lang, 'secretAllConfirmTitle'),
                body: t(lang, 'secretAllConfirmBody'),
                actions: [{ label: t(lang, 'secretAllConfirmBtn'), variant: 'danger', testID: 'secret-all-confirm', onPress: () => { persist({ secretDetails: 'all' }, () => undefined); } }],
              });
            } else {
              persist({ secretDetails: v }, () => undefined);
            }
          }}
            options={[{ value: 'restricted', label: t(lang, 'secretRestricted') }, { value: 'all', label: t(lang, 'secretAll') }]} />
          <Text style={{ color: colors.muted }}>{t(lang, 'secretDetailsHint')}</Text>
          <ChoiceSheet ask={secretAsk} onClose={() => setSecretAsk(null)} cancelLabel={t(lang, 'cancel')} testID="secret-confirm-sheet" />
        </View>
      ) : null}
      {showPersonal && platformOwner ? <OwnerAlertsBox /> : null}
      {showBusiness && rights.manager && saved.codePrefix !== undefined ? (
        <View style={[styles.card, { borderColor: colors.border, backgroundColor: colors.card }]} testID="code-prefix-section">
          <Text style={[styles.h, { color: colors.text }]}>{t(lang, 'codePrefixTitle')}</Text>
          <Field testID="code-prefix-input" label={t(lang, 'codePrefixExample').replace(/\{p\}/g, (prefix || 'NH').toUpperCase())} value={prefix} onChangeText={(v) => { setPrefix(v.toUpperCase()); setPrefixBad(false); }} autoCapitalize="characters" maxLength={4} />
          <Text style={{ color: colors.muted }}>{t(lang, 'codePrefixHint')}</Text>
          {prefixBad ? <Text testID="code-prefix-bad" style={{ color: colors.danger }}>{t(lang, 'codePrefixBad')}</Text> : null}
          <Button testID="code-prefix-save" variant="secondary" label={t(lang, 'save')} loading={busy} onPress={async () => {
            const clean = prefix.trim().toUpperCase();
            if (!/^[A-Z]{1,4}$/.test(clean)) { setPrefixBad(true); return; }
            setBusy(true);
            try {
              await api.saveCodePrefix(clean);
              qc.invalidateQueries({ queryKey: ['app-settings'] });
              toast(t(lang, 'notifSaved'));
            } catch (e) {
              toast(errorText(e, lang), true);
            } finally {
              setBusy(false);
            }
          }} />
        </View>
      ) : null}
      {showBusiness && rights.agencyOwner ? (
        <View style={[styles.card, { borderColor: colors.border, backgroundColor: colors.card }]} testID="logo-section">
          <Text style={[styles.h, { color: colors.text }]}>{t(lang, 'logoTitle')}</Text>
          {saved.logoUrl ? (
            <Image testID="logo-preview" source={{ uri: saved.logoUrl }} style={styles.logoPreview} resizeMode="contain" />
          ) : (
            <Text testID="logo-none" style={{ color: colors.muted }}>{t(lang, 'logoNone')}</Text>
          )}
          <Button testID="logo-pick" variant="secondary" label={t(lang, 'logoPick')} onPress={async () => { const [file] = await pickPhotos(1); if (!file) return; try { await api.uploadLogo(file); qc.invalidateQueries({ queryKey: ['app-settings'] }); setMsg(t(lang, 'notifSaved')); setMsgBad(false); } catch (e) { setMsg(errorText(e, lang)); setMsgBad(true); } }} />
          {saved.logoUrl !== null ? <Button testID="logo-remove" variant="secondary" label={t(lang, 'logoRemove')} onPress={confirmRemoveLogo} /> : null}
          <ChoiceSheet ask={logoRemoveAsk} onClose={() => setLogoRemoveAsk(null)} cancelLabel={t(lang, 'cancel')} testID="logo-remove-sheet" />
        </View>
      ) : null}
      {msg ? <Text accessibilityRole={msgBad ? 'alert' : undefined} style={{ color: msgBad ? colors.danger : colors.muted }}>{msg}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: spacing.md, marginTop: spacing.md },
  h: { fontSize: typeScale.heading.fontSize, fontWeight: '700' },
  avatarBox: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
  camera: { position: 'absolute', end: 0, bottom: 0, width: 44, height: 44, borderRadius: 22, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  logoPreview: { width: '100%', height: 64, alignSelf: 'flex-start' },
  card: { borderWidth: 1, borderRadius: radius.card, padding: spacing.md, gap: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  switchGroup: { gap: spacing.xs },
  flex: { flex: 1 },
});
