import React, { useEffect, useRef, useState } from 'react';
import { AppState, I18nManager, KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { AppText as Text, AppTextInput as TextInput } from '../components/AppText';
import { ApiClientError, codeSchema, phoneSchema, signupSchema } from '@wehdathub/shared';
import { api } from '../api';
import { track } from '../analytics';
import { useAuth } from '../auth';
import type { Lang } from '@wehdathub/shared';
import { Button } from '../components/Button';
import { SegmentedControl } from '../components/Charts';
import { HeaderWash } from '../components/HeaderWash';
import { Logo } from '../components/Logo';
import { errorText } from '../errors';
import { t } from '../i18n';
import { ChoiceSheet, type ChoiceAsk } from '../components/Sheet';
import { radius, spacing, typeScale, useTheme } from '../theme';
import { sx } from '../sharedStyles';
import { API_BASE_URL } from '../config';

/** Before sign-in there is no saved language: follow the phone (English phones get English, everything else Arabic). */
export function deviceLang(): Lang {
  try { return /^en/i.test(Intl.DateTimeFormat().resolvedOptions().locale) ? 'en' : 'ar'; } catch { return 'ar'; }
}
const TELEGRAM_STORE = Platform.OS === 'ios' ? 'https://apps.apple.com/app/telegram-messenger/id686449807' : 'https://play.google.com/store/apps/details?id=org.telegram.messenger';

type TrialOptions = Awaited<ReturnType<typeof api.trialOptions>>;

/** Friendly text for the signup call: 409 taken/used, 403 closed, 503 channel off; everything else is the shared message. */
function signupError(e: unknown, lang: Lang): string {
  if (e instanceof ApiClientError) {
    if (e.code === 'phone_taken') return t(lang, 'signupTaken');
    if (e.code === 'trial_used') return t(lang, 'trialUsed');
    if (e.code === 'closed') return t(lang, 'signupClosed');
    if (e.code === 'agency') return t(lang, 'needAgency');
    if (e.code === 'referral') return t(lang, 'referralBad');
    if (e.status === 503) return t(lang, 'signupOff');
  }
  return errorText(e, lang);
}

export function LoginScreen() {
  const { colors } = useTheme();
  const signIn = useAuth((s) => s.signIn);
  const [langOverride, setLangOverride] = useState<Lang | null>(null);
  const savedLang = useAuth((s) => s.broker?.lang);
  const LANG = langOverride ?? savedLang ?? deviceLang();
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [step, setStep] = useState<'phone' | 'code'>('phone');
  const [name, setName] = useState('');
  const [agency, setAgency] = useState('');
  const [tier, setTier] = useState<'solo' | 'team'>('solo');
  const [trialOpts, setTrialOpts] = useState<TrialOptions | null>(null);
  const [phone, setPhone] = useState('');
  const [referral, setReferral] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [tgMissing, setTgMissing] = useState(false);
  const [returned, setReturned] = useState(false);
  const [ask, setAsk] = useState<ChoiceAsk | null>(null);
  const codeRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const [message, setMessage] = useState<{ text: (lang: Lang) => string; bad: boolean } | null>(null);

  useEffect(() => {
    let alive = true;
    api.trialOptions().then((o) => {
      if (!alive || !o?.enabled) return;
      setTrialOpts(o);
      if (!o.tiers.solo.enabled && o.tiers.team.enabled) setTier('team');
    }).catch(() => undefined);
    return () => { alive = false; };
  }, []);

  // Coming back from Telegram or WhatsApp: land on the code field.
  useEffect(() => {
    if (step !== 'code') { setReturned(false); return; }
    const sub = AppState.addEventListener('change', (st) => { if (st === 'active') { setReturned(true); codeRef.current?.focus(); } });
    return () => sub.remove();
  }, [step]);

  const canSignup = Boolean(trialOpts?.enabled && (trialOpts.tiers.solo.enabled || trialOpts.tiers.team.enabled));

  const startSignup = async (channel: 'telegram' | 'whatsapp') => {
    const parsed = signupSchema.safeParse({ name, phone, agency: tier === 'team' ? agency : undefined, tier, channel, lang: LANG, referral });
    if (!parsed.success || (tier === 'team' && !agency.trim())) {
      const key = !name.trim() ? 'needName' : !phoneSchema.safeParse(phone).success ? 'badPhone' : tier === 'team' && !agency.trim() ? 'needAgency' : 'referralBad';
      return setMessage({ text: (lang) => t(lang, key), bad: true });
    }
    if (channel === 'telegram' && (await Linking.canOpenURL('tg://').catch(() => true)) === false) {
      setTgMissing(true);
      return setMessage(null);
    }
    setTgMissing(false);
    setBusy(true);
    setMessage(null);
    try {
      const res = await api.signup({
        name: parsed.data.name,
        phone: parsed.data.phone,
        agency: parsed.data.agency,
        tier: parsed.data.tier,
        channel,
        lang: LANG,
        referral: parsed.data.referral,
      });
      track('signup_submitted', { channel });
      await Linking.openURL(res.verifyUrl).catch(() => undefined);
      setStep('code');
      setMessage({ text: (lang) => t(lang, channel === 'whatsapp' ? 'waVerifyHint' : 'tgVerifyHint'), bad: false });
    } catch (e) {
      setMessage({ text: (lang) => signupError(e, lang), bad: true });
    } finally {
      setBusy(false);
    }
  };

  const confirmWhatsAppFallback = () => {
    setAsk({
      title: t(LANG, 'waWarnTitle'),
      body: t(LANG, 'waWarnBody'),
      actions: [{ label: t(LANG, 'waWarnContinue'), variant: 'primary', onPress: () => { startSignup('whatsapp'); } }],
    });
  };

  const requestCode = async () => {
    const p = phoneSchema.safeParse(phone);
    if (!p.success) return setMessage({ text: (lang) => t(lang, 'badPhone'), bad: true });
    setBusy(true);
    setMessage(null);
    try {
      await api.requestCode(p.data);
      setStep('code');
      setMessage({ text: (lang) => t(lang, 'codeSent'), bad: false });
    } catch (e) {
      track('sign_in_failed', { stage: 'request', status: e instanceof ApiClientError ? e.status : 0 });
      setMessage({ text: (lang) => errorText(e, lang), bad: true });
    } finally {
      setBusy(false);
    }
  };

  const verify = async () => {
    const p = phoneSchema.safeParse(phone);
    const c = codeSchema.safeParse(code);
    if (!p.success || !c.success) return setMessage({ text: (lang) => t(lang, 'badCode'), bad: true });
    setBusy(true);
    setMessage(null);
    try {
      const session = await api.verifyCode(p.data, c.data);
      if (mode === 'signup') track('signup_verified');
      await signIn(session);
      if (langOverride && langOverride !== session.broker.lang) {
        api.setLang(langOverride).catch(() => undefined);
        useAuth.getState().setLang(langOverride).catch(() => undefined);
      }
    } catch (e) {
      track('sign_in_failed', { stage: 'verify', status: e instanceof ApiClientError ? e.status : 0 });
      setMessage({ text: (lang) => errorText(e, lang), bad: true });
      setBusy(false);
    }
  };

  // React Native flips textAlign ('left' = start, 'right' = end) when I18nManager.isRTL is true.
  const copyDirection = LANG === 'ar'
    ? { textAlign: (I18nManager.isRTL ? 'left' : 'right') as 'left' | 'right', writingDirection: 'rtl' as const }
    : { textAlign: (I18nManager.isRTL ? 'right' : 'left') as 'left' | 'right', writingDirection: 'ltr' as const };
  const input = [styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.card }];
  return (
    <KeyboardAvoidingView style={[styles.flex, { backgroundColor: colors.bg }]} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <HeaderWash rtl={LANG === 'ar'} fullScreen />
      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        <View style={styles.langRow}>
          <SegmentedControl
            testID="login-lang"
            value={LANG}
            onChange={setLangOverride}
            options={[{ value: 'ar', label: 'العربية' }, { value: 'en', label: 'English' }]}
          />
        </View>
        <Logo lang={LANG} />
        <Text variant="title" style={[styles.title, { color: colors.text }]}>{t(LANG, mode === 'signup' ? 'signupTitle' : 'signIn')}</Text>
        {mode === 'signup' ? (
          <View testID="signup-progress" style={styles.steps}>
            {(['stepDetails', 'stepTelegram', 'stepCode'] as const).map((k, i) => {
              const at = step === 'phone' ? 0 : returned ? 2 : 1;
              return (
                <View key={k} style={styles.stepCell}>
                  <View style={[styles.stepBar, { backgroundColor: i <= at ? colors.primary : colors.border }]} />
                  <Text variant="caption" weight={i === at ? 'bold' : 'regular'} style={{ color: i === at ? colors.text : colors.muted }}>{t(LANG, k)}</Text>
                </View>
              );
            })}
          </View>
        ) : null}
        {step === 'phone' && mode === 'signin' ? (
          <View style={styles.form}>
            <Text style={[styles.label, copyDirection, { color: colors.muted }]}>{t(LANG, 'phoneLabel')}</Text>
            <TextInput testID="phone-input" style={[input, sx.textAlignLeft_writingDirectionLtr]} value={phone} onChangeText={(v) => { setPhone(v); if (message?.bad) setMessage(null); }} onBlur={() => { if (phone.trim() && !phoneSchema.safeParse(phone).success) setMessage({ text: (lang) => t(lang, 'badPhone'), bad: true }); }} keyboardType="phone-pad" autoComplete="tel" textContentType="telephoneNumber" placeholder="01012345678" placeholderTextColor={colors.muted} editable={!busy} />
            <Text style={[styles.hint, copyDirection, { color: colors.muted }]}>{t(LANG, 'phoneHint')}</Text>
            <Button testID="send-code" label={t(LANG, 'sendCode')} onPress={requestCode} loading={busy} />
            {canSignup ? <Button testID="mode-signup" label={t(LANG, 'startTrial')} onPress={() => { setMode('signup'); setMessage(null); track('signup_started'); }} variant="secondary" disabled={busy} /> : null}
          </View>
        ) : step === 'phone' && mode === 'signup' ? (
          <View style={styles.form}>
            {trialOpts?.tiers.solo.enabled && trialOpts?.tiers.team.enabled ? (
              <View style={styles.tierRow}>
                {(['solo', 'team'] as const).map((k) => {
                  const opt = trialOpts.tiers[k];
                  const active = tier === k;
                  return (
                    <Pressable key={k} testID={`tier-${k}`} onPress={() => setTier(k)} style={[styles.tierCard, { borderColor: active ? colors.primary : colors.border, backgroundColor: colors.card }]}>
                      <Text style={[{ color: colors.text }, sx.fontWeight700, copyDirection]}>{t(LANG, k === 'solo' ? 'tierSolo' : 'tierTeam')}</Text>
                      <Text variant="caption" style={[{ color: colors.muted }, copyDirection]}>{t(LANG, 'tierLine').replace('{d}', String(opt.days)).replace('{u}', String(opt.units)).replace('{c}', String(opt.credits))}</Text>
                    </Pressable>
                  );
                })}
              </View>
            ) : null}
            <Text style={[styles.label, copyDirection, { color: colors.muted }]}>{t(LANG, 'yourName')}</Text>
            <TextInput testID="signup-name" style={input} value={name} onChangeText={setName} placeholder={t(LANG, 'yourName')} placeholderTextColor={colors.muted} editable={!busy} />
            {tier === 'team' ? (
              <>
                <Text style={[styles.label, copyDirection, { color: colors.muted }]}>{t(LANG, 'agencyName')}</Text>
                <TextInput testID="signup-agency" style={input} value={agency} onChangeText={setAgency} placeholder={t(LANG, 'agencyName')} placeholderTextColor={colors.muted} editable={!busy} />
              </>
            ) : null}
            <Text style={[styles.label, copyDirection, { color: colors.muted }]}>{t(LANG, 'phoneLabel')}</Text>
            <TextInput testID="phone-input" style={[input, sx.textAlignLeft_writingDirectionLtr]} value={phone} onChangeText={(v) => { setPhone(v); if (message?.bad) setMessage(null); }} keyboardType="phone-pad" autoComplete="tel" textContentType="telephoneNumber" placeholder="01012345678" placeholderTextColor={colors.muted} editable={!busy} />
            <Text style={[styles.label, copyDirection, { color: colors.muted }]}>{t(LANG, 'referralLabel')}</Text>
            <TextInput testID="signup-referral" style={[input, sx.textAlignLeft_writingDirectionLtr]} value={referral} onChangeText={(v) => { setReferral(v); if (message?.bad) setMessage(null); }} autoCapitalize="characters" autoCorrect={false} maxLength={6} placeholder="ABC123" placeholderTextColor={colors.muted} editable={!busy} />
            <View testID="tg-pitch-card" style={[styles.pitchCard, { borderColor: colors.border, backgroundColor: colors.card }]}>
              <Text style={[{ color: colors.text }, sx.fontWeight700, copyDirection]}>{t(LANG, 'tgPitchTitle')}</Text>
              <Text style={[styles.hint, copyDirection, { color: colors.muted }]}>• {t(LANG, 'tgPitch1')}</Text>
              <Text style={[styles.hint, copyDirection, { color: colors.muted }]}>• {t(LANG, 'tgPitch2')}</Text>
              <Text style={[styles.hint, copyDirection, { color: colors.muted }]}>• {t(LANG, 'tgPitch3')}</Text>
            </View>
            {tgMissing ? (
              <View testID="tg-install-hint" style={[styles.pitchCard, { borderColor: colors.border, backgroundColor: colors.card }]}>
                <Text style={[styles.hint, copyDirection, { color: colors.text }]}>{t(LANG, 'tgInstallHint')}</Text>
                <Button testID="tg-install" label={t(LANG, 'tgInstallBtn')} onPress={() => { Linking.openURL(TELEGRAM_STORE).catch(() => undefined); }} variant="secondary" />
              </View>
            ) : null}
            <Text testID="signup-consent" style={[styles.hint, copyDirection, { color: colors.muted }]}>
              {t(LANG, 'consentPre')}{' '}
              <Text style={{ color: colors.primaryText }} onPress={() => { Linking.openURL(`${API_BASE_URL}/terms?lang=${LANG}`).catch(() => undefined); }}>{t(LANG, 'termsLink')}</Text>
              {' '}{t(LANG, 'consentAnd')}{' '}
              <Text style={{ color: colors.primaryText }} onPress={() => { Linking.openURL(`${API_BASE_URL}/privacy?lang=${LANG}`).catch(() => undefined); }}>{t(LANG, 'privacyLink')}</Text>
            </Text>
            <Button testID="signup-telegram" label={t(LANG, 'continueTelegram')} onPress={() => startSignup('telegram')} loading={busy} />
            {trialOpts?.waAvailable ? <Button testID="signup-whatsapp" label={t(LANG, 'tryWhatsappInstead')} onPress={confirmWhatsAppFallback} variant="secondary" disabled={busy} /> : null}
            <Button testID="mode-signin" label={t(LANG, 'haveAccount')} onPress={() => { setMode('signin'); setMessage(null); }} variant="secondary" disabled={busy} />
          </View>
        ) : (
          <View style={styles.form}>
            <Text style={[styles.label, copyDirection, { color: colors.muted }]}>{t(LANG, 'codeLabel')}</Text>
            <TextInput ref={codeRef} autoFocus testID="code-input" style={input} value={code} onChangeText={setCode} keyboardType="number-pad" autoComplete="sms-otp" textContentType="oneTimeCode" maxLength={6} editable={!busy} />
            <Button testID="verify" label={t(LANG, 'verify')} onPress={verify} loading={busy} />
            <Button label={t(LANG, 'resend')} onPress={requestCode} variant="secondary" disabled={busy} />
            <Button label={t(LANG, 'changeNumber')} onPress={() => { setStep('phone'); setCode(''); setMessage(null); }} variant="secondary" disabled={busy} />
          </View>
        )}
        {message ? <Text testID="login-message" accessibilityLiveRegion="polite" style={[styles.message, { color: message.bad ? colors.danger : colors.muted }]}>{message.text(LANG)}</Text> : null}
      </ScrollView>
      <ChoiceSheet ask={ask} onClose={() => setAsk(null)} cancelLabel={t(LANG, 'cancel')} testID="wa-warn-sheet" />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  langRow: { alignItems: 'flex-end', marginBottom: spacing.xs },
  body: { flexGrow: 1, justifyContent: 'center', padding: spacing.xl, gap: spacing.md },
  title: { textAlign: 'center', marginBottom: spacing.md },
  form: { gap: spacing.md },
  label: { fontSize: typeScale.bodySm.fontSize },
  hint: { fontSize: typeScale.bodySm.fontSize },
  input: { minHeight: 52, borderWidth: 1, borderRadius: radius.md, paddingHorizontal: spacing.lg, fontSize: typeScale.heading.fontSize, writingDirection: 'ltr', textAlign: 'left' },
  message: { fontSize: typeScale.body.fontSize, textAlign: 'center' },
  tierRow: { flexDirection: 'row', gap: spacing.sm },
  tierCard: { flex: 1, borderWidth: 1.5, borderRadius: radius.md, padding: spacing.md, gap: 4 },
  steps: { flexDirection: 'row', gap: spacing.sm },
  stepCell: { flex: 1, gap: 4, alignItems: 'center' },
  stepBar: { height: 4, borderRadius: 2, alignSelf: 'stretch' },
  pitchCard: { borderWidth: 1, borderRadius: radius.md, padding: spacing.md, gap: 4 },
});
