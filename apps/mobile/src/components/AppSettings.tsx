import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText as Text } from './AppText';
import { BusySwitch } from './BusySwitch';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { AppSettingsSwitches } from '@wehdathub/shared';
import { api } from '../api';
import { useAuth } from '../auth';
import { compressPhoto } from '../compress';
import { pickPhotos } from '../photos';
import { useRights } from '../rights';
import { t } from '../i18n';
import { radius, spacing, typeScale, useTheme } from '../theme';
import { Avatar, hidesAvatar } from './Avatar';
import { OwnerAlertsBox } from './OwnerAlertsBox';
import { Chips } from './Chips';
import { meOptions } from '../queries';
import { Button } from './Button';
import { Field } from './Field';
import { Icon } from './Icon';
import { toast } from './Toast';

type SettingsBody = Parameters<typeof api.saveAppSettings>[0];

/** Draft style and quiet line for everyone, with owner switches selected by the server. Each change saves as it happens. */
export function AppSettings() {
  const { colors } = useTheme();
  const lang = useAuth((s) => s.broker?.lang) ?? 'ar';
  const me = useAuth((s) => s.broker);
  const setAvatar = useAuth((s) => s.setAvatar);
  const rights = useRights();
  const qc = useQueryClient();
  const platformOwner = useQuery(meOptions()).data?.platformOwner === true;
  const q = useQuery({ queryKey: ['app-settings'], queryFn: () => api.appSettings() });
  const [style, setStyle] = useState('');
  const [quiet, setQuiet] = useState(true);
  const [sw, setSw] = useState<AppSettingsSwitches | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => {
    if (!q.data) return;
    setStyle(q.data.draftStyle);
    setQuiet(q.data.quietLine);
    setSw(q.data.switches);
  }, [q.data]);
  if (!q.data) return null;
  const saved = q.data;
  const changeAvatar = async () => {
    const [file] = await pickPhotos(1);
    if (!file) return;
    try {
      const r = await api.uploadAvatar(await compressPhoto(file, 512));
      await setAvatar(r.avatarUrl);
      toast(t(lang, 'notifSaved'));
    } catch {
      toast(t(lang, 'notifSaveFail'), true);
    }
  };
  const removeAvatar = async () => {
    try {
      await api.deleteAvatar();
      await setAvatar(null);
      toast(t(lang, 'notifSaved'));
    } catch {
      toast(t(lang, 'notifSaveFail'), true);
    }
  };
  /** One save. The new value is already on screen; a failure puts `revert`'s value back and says so. */
  const persist = async (body: SettingsBody, revert: () => void) => {
    setBusy(true);
    try {
      await api.saveAppSettings(body);
      for (const key of ['app-settings', 'me', 'unit', 'units', 'lead', 'leads', 'today']) qc.invalidateQueries({ queryKey: [key] });
    } catch {
      revert();
      toast(t(lang, 'notifSaveFail'), true);
    } finally {
      setBusy(false);
    }
  };
  const saveStyle = () => {
    if (style !== saved.draftStyle) persist({ draftStyle: style }, () => setStyle(saved.draftStyle));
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
  return (
    <View style={styles.box}>
      <View style={styles.avatarBox}>
        <View>
          <Avatar name={me?.name ?? null} uri={me?.avatarUrl} size={96} hidden={hidesAvatar(me?.role)} />
          <Pressable testID="avatar-pick" accessibilityRole="button" accessibilityLabel={t(lang, 'avatarChange')} onPress={changeAvatar} style={[styles.camera, { backgroundColor: colors.primary, borderColor: colors.bg }]}>
            <Icon name="edit" color={colors.onPrimary} size={16} />
          </Pressable>
        </View>
        {me?.avatarUrl ? <Button testID="avatar-remove" size="sm" variant="secondary" label={t(lang, 'avatarRemove')} onPress={removeAvatar} /> : null}
      </View>
      <Text style={[styles.h, { color: colors.text }]}>⚙️ {t(lang, 'myDefaults')}</Text>
      <Field label={t(lang, 'draftStyleLabel')} value={style} onChangeText={setStyle} onBlur={saveStyle} multiline testID="draft-style" />
      <View style={[styles.card, { borderColor: colors.border, backgroundColor: colors.card }]} testID="quiet-section">
        <View style={styles.row}>
          <Text style={[styles.flex, { color: colors.text }]}>{t(lang, 'quietLineLabel')}</Text>
          <BusySwitch testID="quietline-switch" accessibilityLabel={t(lang, 'quietLineLabel')} value={quiet} disabled={busy} onValueChange={setQuietLine} />
        </View>
        <Text style={{ color: colors.muted }}>{t(lang, 'quietLineHint')}</Text>
      </View>
      {sw ? (
        <>
          <Text style={[styles.h, { color: colors.text }]}>{t(lang, 'agencySwitches')}</Text>
          {typeof sw.brokersMayWrite === 'boolean' ? (
            <View style={styles.row}>
              <Text style={[styles.flex, { color: colors.text }]}>{t(lang, 'brokersMayWriteLabel')}</Text>
              <BusySwitch testID="sw-write" disabled={busy} value={sw.brokersMayWrite} onValueChange={(v) => setSwitch('brokersMayWrite', v)} />
            </View>
          ) : null}
          {typeof sw.dataEntryOwners === 'boolean' ? (
            <View style={styles.row}>
              <Text style={[styles.flex, { color: colors.text }]}>{t(lang, 'dataEntryOwnersLabel')}</Text>
              <BusySwitch testID="sw-owners" disabled={busy} value={sw.dataEntryOwners} onValueChange={(v) => setSwitch('dataEntryOwners', v)} />
            </View>
          ) : null}
          {([
            ['brokersEditColleagueUnits', 'Can edit colleagues’ units', 'البروكرز يقدروا يعدّلوا وحدات زمايلهم', !sw.brokersMayWrite],
            ['brokersSeeAllLeads', 'Brokers see all shared leads', 'البروكرز يشوفوا كل الليدز المشتركة', false],
            ['brokersWorkSharedLeads', 'Brokers can work shared leads', 'البروكرز يقدروا يتابعوا الليدز المشتركة', !sw.brokersSeeAllLeads],
            ['dataEntryColdCallUpload', 'Allow data entry to upload sheets', 'السماح لإدخال البيانات برفع الشيتات', false],
            ['dataEntryColdCallAssign', 'Allow data entry to assign rows to others', 'السماح لإدخال البيانات بتوزيع الأرقام', false],
            ['dataEntryColdCallManage', 'Data entry can upload & manage cold call sheets', 'إدخال البيانات يرفع ويدير شيتات المكالمات', false],
          ] as const).map(([key, en, ar, locked]) => typeof sw[key] === 'boolean' && (key !== 'dataEntryColdCallManage' || sw.dataEntryColdCallUpload === undefined) && (
            <View key={key} style={styles.row}>
              <Text style={[styles.flex, { color: colors.text }]}>{lang === 'ar' ? ar : en}</Text>
              <BusySwitch testID={key} accessibilityLabel={lang === 'ar' ? ar : en} disabled={busy || locked} value={sw[key]} onValueChange={(value) => setSwitch(key, value)} />
            </View>
          ))}
        </>
      ) : null}
      {saved.secretDetails ? (
        <View style={[styles.card, { borderColor: colors.border, backgroundColor: colors.card }]} testID="secret-section">
          <Text style={[styles.flex, { color: colors.text }]}>{t(lang, 'secretDetailsTitle')}</Text>
          <Chips<'restricted' | 'all'> testID="secret-scope" disabled={busy} value={saved.secretDetails} onChange={(v) => { if (v !== saved.secretDetails) persist({ secretDetails: v }, () => undefined); }}
            options={[{ value: 'restricted', label: t(lang, 'secretRestricted') }, { value: 'all', label: t(lang, 'secretAll') }]} />
          <Text style={{ color: colors.muted }}>{t(lang, 'secretDetailsHint')}</Text>
        </View>
      ) : null}
      {platformOwner ? <OwnerAlertsBox /> : null}
      {rights.manager || rights.agencyOwner ? (
        <>
          <Text style={[styles.h, { color: colors.text }]}>{t(lang, 'logoTitle')}</Text>
          <Button testID="logo-pick" variant="secondary" label={t(lang, 'logoPick')} onPress={async () => { const [file] = await pickPhotos(1); if (!file) return; try { await api.uploadLogo(file); setMsg(t(lang, 'notifSaved')); } catch { setMsg(t(lang, 'notifSaveFail')); } }} />
          <Button testID="logo-remove" variant="secondary" label={t(lang, 'logoRemove')} onPress={async () => { try { await api.removeLogo(); setMsg(t(lang, 'notifSaved')); } catch { setMsg(t(lang, 'notifSaveFail')); } }} />
        </>
      ) : null}
      {msg ? <Text style={{ color: colors.muted }}>{msg}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: spacing.md, marginTop: spacing.md },
  h: { fontSize: typeScale.heading.fontSize, fontWeight: '700' },
  avatarBox: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
  camera: { position: 'absolute', right: 0, bottom: 0, width: 32, height: 32, borderRadius: 16, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  card: { borderWidth: 1, borderRadius: radius.card, padding: spacing.md, gap: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  flex: { flex: 1 },
});
