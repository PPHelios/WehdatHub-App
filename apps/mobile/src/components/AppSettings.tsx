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
import { InfoHintButton } from './InfoHintButton';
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
            {!hidesAvatar(me?.role) ? <Text variant="caption" style={{ color: colors.muted, textAlign: 'center' }}>{t(lang, 'avatarHint')}</Text> : null}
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
            <View style={styles.switchGroup}>
              <View style={styles.row}>
                <View style={styles.flex}>
                  <Text style={{ color: colors.text }}>{lang === 'ar' ? 'البروكرز يضيفوا ويعدّلوا الوحدات' : 'Brokers may add and edit units'}</Text>
                  <Text variant="caption" style={{ color: colors.muted }}>{lang === 'ar' ? 'اقفلها عشان الوحدات تبقى للقراءة بس عندهم.' : 'Turn off to make units read-only for brokers.'}</Text>
                </View>
                <InfoHintButton
                  testID="hint-sw-write"
                  title={lang === 'ar' ? 'البروكرز يضيفوا ويعدّلوا الوحدات' : 'Brokers may add and edit units'}
                  body={lang === 'ar'
                    ? 'لما تكون شغالة، البروكرز والتيم ليدز يقدروا يضيفوا وحدات جديدة ويعدّلوا الوحدات. لو قفلتها، الوحدات بتبقى للقراءة بس عندهم. المديرين ومدخل البيانات مش بيتأثروا.'
                    : 'When on, brokers and team leads can add new units and edit existing ones. When off, units are read-only for them. Managers and data entry are not affected.'}
                />
                <BusySwitch testID="sw-write" disabled={busy} value={sw.brokersMayWrite} onValueChange={(v) => setSwitch('brokersMayWrite', v)} />
              </View>
            </View>
          ) : null}
          {typeof sw.dataEntryOwners === 'boolean' ? (
            <View style={styles.switchGroup}>
              <View style={styles.row}>
                <View style={styles.flex}>
                  <Text style={{ color: colors.text }}>{t(lang, 'dataEntryOwnersLabel')}</Text>
                  <Text variant="caption" style={{ color: colors.muted }}>{lang === 'ar' ? 'يشوف ويعدّل بيانات المُلّاك (ماعدا المُلّاك السريين VIP).' : 'View and edit owners (private VIP owners stay hidden).'}</Text>
                </View>
                <InfoHintButton
                  testID="hint-sw-owners"
                  title={t(lang, 'dataEntryOwnersLabel')}
                  body={lang === 'ar'
                    ? 'لو فعّلت الاختيار ده، مدخل البيانات هيقدر يشوف ويعدّل أرقام وبيانات المُلّاك. المُلّاك اللي إنت بتعلّمهم كـ VIP (مُلّاك خاصين/سريين) بيفضلوا مخفيين عنه دايماً.'
                    : 'If enabled, data entry can view and edit owner phone numbers and details. VIP owners (private owners you mark as confidential) always stay hidden.'}
                />
                <BusySwitch testID="sw-owners" disabled={busy} value={sw.dataEntryOwners} onValueChange={(v) => setSwitch('dataEntryOwners', v)} />
              </View>
            </View>
          ) : null}
          {([
            [
              'brokersEditColleagueUnits',
              lang === 'ar' ? 'البروكرز يقدروا يعدّلوا وحدات زمايلهم' : 'Brokers can edit colleagues’ units',
              lang === 'ar' ? 'تعديل أي وحدة في الفريق، مش وحداته بس.' : 'Edit any team unit, not just their own.',
              lang === 'ar'
                ? 'لما تكون شغالة، البروكر يقدر يعدّل تفاصيل أي وحدة في الفريق. لو مقفولة، يعدّل وحداته بس. الاختيار ده بيتقفل تلقائيًا لو قفلت إضافة وتعديل الوحدات للبروكرز.'
                : 'When on, brokers can edit any unit on the team. When off, they can edit only their own. This switch locks automatically if brokers cannot edit units.',
              !sw.brokersMayWrite,
            ],
            [
              'brokersSeeAllLeads',
              lang === 'ar' ? 'البروكرز يشوفوا كل ليدز الشركة' : 'Brokers see all agency leads',
              lang === 'ar' ? 'قراءة بس لباقي الليدز؛ يشتغلوا على الليدز بتاعتهم بس.' : 'Read-only for others’ leads; work only their own.',
              lang === 'ar'
                ? 'لما تكون شغالة، البروكر يشوف كل ليدز الشركة (قراءة بس) ويشتغل على الليدز بتوعه بس. لو قفلتها، كل بروكر يشوف الليدز بتاعته بس. المديرين دايماً بيشوفوا الكل.'
                : 'When on, brokers see every lead read-only and work only their own. When off, each broker sees only their own leads. Managers always see all.',
              false,
            ],
            [
              'brokersWorkSharedLeads',
              lang === 'ar' ? 'البروكرز يقدروا يتابعوا الليدز المشتركين' : 'Brokers can work shared leads',
              lang === 'ar' ? 'متابعة وتحديث ليدز الزملاء مش قراءة بس.' : 'Follow up and update colleagues’ leads.',
              lang === 'ar'
                ? 'لما تكون شغالة، أي بروكر يقدر يتابع ويحدّث ليدز زمايله مش قراءة بس. الاختيار ده بيتقفل تلقائيًا لو قفلت رؤية كل الليدز للبروكرز.'
                : 'When on, brokers can follow up and update colleagues’ leads, not just view them. This switch locks automatically if seeing all leads is turned off.',
              !sw.brokersSeeAllLeads,
            ],
            [
              'dataEntryColdCallUpload',
              lang === 'ar' ? 'مدخل البيانات يقدر يرفع شيتات مكالمات' : 'Allow data entry to upload sheets',
              lang === 'ar' ? 'استيراد شيت جديد من غير توزيع.' : 'Import a new sheet unassigned.',
              lang === 'ar'
                ? 'بيسمح لمدخل البيانات يرفع شيتات مكالمات (Cold Call) جديدة من غير ما يوزّع الأرقام على حد.'
                : 'Lets data entry import new cold call sheets without assigning rows to anyone.',
              false,
            ],
            [
              'dataEntryColdCallAssign',
              lang === 'ar' ? 'مدخل البيانات يقدر يوزّع الأرقام' : 'Allow data entry to assign rows to others',
              lang === 'ar' ? 'للشيتات اللي رفعها بنفسه بس.' : 'Only for sheets they uploaded.',
              lang === 'ar'
                ? 'بيسمح لمدخل البيانات يوزّع الأرقام على البروكرز من الشيتات اللي رفعها بنفسه بس.'
                : 'Lets data entry assign rows to brokers only from sheets they uploaded themselves.',
              false,
            ],
            [
              'dataEntryColdCallManage',
              t(lang, 'iB_as_dataEntryColdCallManage'),
              lang === 'ar' ? 'رفع وإدارة شيتات المكالمات الخاصة بيه.' : 'Upload and manage their own cold call sheets.',
              lang === 'ar'
                ? 'بيسمح لمدخل البيانات يرفع شيتات مكالمات جديدة ويدير الأرقام الموجودة فيها.'
                : 'Lets data entry upload new cold call sheets and manage the rows in them.',
              false,
            ],
          ] as const).map(([key, labelText, shortHint, fullHint, locked]) => typeof sw[key] === 'boolean' && (key !== 'dataEntryColdCallManage' || sw.dataEntryColdCallUpload === undefined) && (
            <View key={key} style={styles.row}>
              <View style={styles.flex}>
                <Text style={{ color: colors.text }}>{labelText}</Text>
                <Text variant="caption" style={{ color: colors.muted }}>{shortHint}</Text>
              </View>
              <InfoHintButton testID={`hint-${key}`} title={labelText} body={fullHint} />
              <BusySwitch testID={key} accessibilityLabel={labelText} disabled={busy || locked} value={sw[key]} onValueChange={(value) => setSwitch(key, value)} />
            </View>
          ))}
        </>
      ) : null}
      {showPermissions && saved.secretDetails ? (
        <View style={[styles.card, { borderColor: colors.border, backgroundColor: colors.card }]} testID="secret-section">
          <View style={styles.row}>
            <Text style={[styles.flex, { color: colors.text }]}>{t(lang, 'secretDetailsTitle')}</Text>
            <InfoHintButton
              testID="hint-secret-details"
              title={t(lang, 'secretDetailsTitle')}
              body={lang === 'ar'
                ? 'التفاصيل السرية هي: اسم ورقم المالك، العمولة، رقم الوحدة، العنوان واللوكيشن. مبتظهرش أبداً على صفحات الليدز. لو مقفولة، أي بروكر يقدر يطلب يشوفها وصاحب الوحدة أو مدير يوافق، وكل طلب بيتسجل.'
                : 'Private details are: owner name and phone, commission, unit number, address and map pin. They never reach client pages. When restricted, another broker can ask for access; the unit’s broker or a manager approves, and every request is logged.'}
            />
          </View>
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
