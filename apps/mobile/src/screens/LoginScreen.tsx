import React, { useCallback, useEffect, useRef, useState } from 'react';
import { metaSignedUp } from '@wehdathub/meta-events';
import { PressableScale } from '../components/PressableScale';
import { AppState, BackHandler, I18nManager, KeyboardAvoidingView, Linking, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated from 'react-native-reanimated';
import { introPending, markIntroSeen } from '../firstVisit';
import { enter } from '../motion';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppText as Text, AppTextInput as TextInput } from '../components/AppText';
import { ApiClientError, SIGNUP_SOURCES, codeSchema, phoneSchema, signupSchema } from '@wehdathub/shared';
import { api } from '../api';
import { reportSignupStart } from '../usage';
import { track } from '../analytics';
import { SAVED_LANG_KEY, useAuth } from '../auth';
import { getBiometricHint, markBiometricPrompted, signInWithBiometric, useBiometricOffer, wasBiometricPrompted } from '../biometricAuth';
import { lockAvailable } from '../lock';
import type { Lang, LoginResult, SignupSource, WaStatus } from '@wehdathub/shared';
import { Button } from '../components/Button';
import { SegmentedControl } from '../components/Charts';
import { Chips } from '../components/Chips';
import { HeaderWash } from '../components/HeaderWash';
import { Logo } from '../components/Logo';
import { errorText } from '../errors';
import { t } from '../i18n';
import type { StringKey } from '../i18n';
import { radius, spacing, typeScale, useTheme } from '../theme';
import { sx } from '../sharedStyles';
import { API_BASE_URL } from '../config';
import { labelOf, odt } from '../ownerDashText';
import { toastError } from '../components/Toast';

/** How long a person waits for a code before the screen says why it may be missing. */
const NO_CODE_MS = 30000;

/** Before sign-in there is no saved language: follow the phone (English phones get English, everything else Arabic). */
export function deviceLang(): Lang {
  try { return /^en/i.test(Intl.DateTimeFormat().resolvedOptions().locale) ? 'en' : 'ar'; } catch { return 'ar'; }
}

/** React Native flips textAlign ('left' = start, 'right' = end) when I18nManager.isRTL is true. */
function copyDirectionFor(lang: Lang) {
  return lang === 'ar'
    ? { textAlign: (I18nManager.isRTL ? 'left' : 'right') as 'left' | 'right', writingDirection: 'rtl' as const }
    : { textAlign: (I18nManager.isRTL ? 'right' : 'left') as 'left' | 'right', writingDirection: 'ltr' as const };
}
/** "How did you hear about us?": a friend's code is typed in its own box, so it is not a choice here. */
const HEARD_FROM = SIGNUP_SOURCES.filter((s) => s !== 'referral');
const TELEGRAM_STORE = Platform.OS === 'ios' ? 'https://apps.apple.com/app/telegram-messenger/id686449807' : 'https://play.google.com/store/apps/details?id=org.telegram.messenger';

type TrialOptions = Awaited<ReturnType<typeof api.trialOptions>>;
type SignupField = 'name' | 'agency' | 'phone' | 'email' | 'referral';

/** Status or verify-error codes that end a WhatsApp request, with what to tell the person. */
const WA_END: Record<string, StringKey> = {
  not_found: 'waNumberNotFound', capped: 'waOff', whatsapp_off: 'waOff', send_failed: 'waSendFailed', too_many: 'waTooMany',
  locked: 'waLocked', expired: 'waExpired', trial_used: 'trialUsed', phone_taken: 'signupTaken', closed: 'signupClosed',
};

/** Friendly text for the signup call: 409 taken/used, 403 closed, 503 channel off; everything else is the shared message. */
function signupError(e: unknown, lang: Lang): string {
  if (e instanceof ApiClientError) {
    if (e.code === 'phone_taken') return t(lang, 'signupTaken');
    if (e.code === 'trial_used') return t(lang, 'trialUsed');
    if (e.code === 'closed') return t(lang, 'signupClosed');
    if (e.code === 'agency') return t(lang, 'needAgency');
    if (e.code === 'email') return t(lang, 'emailBad');
    if (e.code === 'referral') return t(lang, 'referralBad');
    if (e.code === 'whatsapp_off') return t(lang, 'waOff');
    if (e.status === 503) return t(lang, 'signupOff');
  }
  return errorText(e, lang);
}

export function LoginScreen() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const signIn = useAuth((s) => s.signIn);
  const [langOverride, setLangOverride] = useState<Lang | null>(null);
  const savedLang = useAuth((s) => s.broker?.lang);
  const LANG = langOverride ?? savedLang ?? deviceLang();
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [step, setStep] = useState<'phone' | 'code'>('phone');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [agency, setAgency] = useState('');
  const [tier, setTier] = useState<'solo' | 'team'>('solo');
  const [trialOpts, setTrialOpts] = useState<TrialOptions | null>(null);
  const [trialError, setTrialError] = useState(false);
  const [phone, setPhone] = useState('');
  const [referral, setReferral] = useState('');
  const [source, setSource] = useState<SignupSource | ''>('');
  const [showReferral, setShowReferral] = useState(false);
  const [showCreditsInfo, setShowCreditsInfo] = useState(false);
  const [code, setCode] = useState('');
  const [resendIn, setResendIn] = useState(0);
  const [busy, setBusy] = useState(false);
  const [bioBusy, setBioBusy] = useState(false);
  const [bioAvailable, setBioAvailable] = useState(false);
  const anyBusy = busy || bioBusy;
  const [tgMissing, setTgMissing] = useState(false);
  const [returned, setReturned] = useState(false);
  const [activeChannel, setActiveChannel] = useState<'telegram' | 'whatsapp'>('telegram');
  const [verifyUrl, setVerifyUrl] = useState<string | null>(null);
  const [waPollToken, setWaPollToken] = useState<string | null>(null);
  const [waPaused, setWaPaused] = useState(false);
  const [showSignInHint, setShowSignInHint] = useState(false);
  const [late, setLate] = useState(false);
  // First visit: the choices (trial or sign in) before any form; returning visitors go straight to the sign-in form.
  const [intro, setIntro] = useState(false);
  const [fromIntro, setFromIntro] = useState(false);
  const typed = useRef(false);
  const waAttempt = useRef<{ token: string; checking: boolean; failures: number; sent?: boolean; verifying?: boolean; waitUntil?: number } | null>(null);

  const setWaAttempt = useCallback((token: string | null) => {
    waAttempt.current = token ? { token, checking: false, failures: 0 } : null;
    setWaPollToken(token);
    setWaPaused(false);
    if (token) setCode('');
  }, []);
  const codeRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const agencyRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const phoneRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const emailRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const referralRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const [message, setMessage] = useState<{ text: (lang: Lang) => string; bad: boolean } | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<SignupField, StringKey>>>({});
  const clearFieldError = (field: SignupField) => setFieldErrors((prev) => {
    if (!prev[field]) return prev;
    const next = { ...prev };
    delete next[field];
    return next;
  });

  // Restore last chosen/broker language after sign-out so Arabic doesn't flip back to English on EN phones.
  useEffect(() => {
    let alive = true;
    AsyncStorage.getItem(SAVED_LANG_KEY).then((v) => {
      if (alive && (v === 'ar' || v === 'en')) setLangOverride((cur) => cur ?? v);
    }).catch(() => undefined);
    return () => { alive = false; };
  }, []);

  const loadTrialOptions = useCallback(() => {
    setTrialError(false);
    api.trialOptions().then((o) => {
      if (!o) { setTrialOpts(null); return; }
      // Keep trialOpts even when signup is closed so returning users still see waAvailable.
      setTrialOpts(o);
      if (o.enabled && !o.tiers.solo.enabled && o.tiers.team.enabled) setTier('team');
    }).catch(() => setTrialError(true));
  }, []);

  useEffect(() => {
    loadTrialOptions();
    getBiometricHint().then((h) => setBioAvailable(Boolean(h?.enabled))).catch(() => undefined);
  }, [loadTrialOptions]);

  // The flag is read beside everything else and never waited for: a late answer, or one after someone started typing, is ignored.
  useEffect(() => {
    let alive = true;
    const started = Date.now();
    introPending().then((pending) => {
      if (!alive || !pending || typed.current || Date.now() - started > 800) return;
      setIntro(true);
      markIntroSeen();
    }).catch(() => undefined);
    return () => { alive = false; };
  }, []);

  // Back from the first form this visit returns to the choices (Android's back button too).
  const backToIntro = useCallback(() => {
    if (!fromIntro || step !== 'phone' || busy) return false;
    setIntro(true);
    setMode('signin');
    setMessage(null);
    return true;
  }, [fromIntro, step, busy]);
  useEffect(() => {
    if (!fromIntro) return undefined;
    const sub = BackHandler.addEventListener('hardwareBackPress', backToIntro);
    return () => sub.remove();
  }, [fromIntro, backToIntro]);
  const leaveIntro = (to: 'signin' | 'signup') => {
    setIntro(false);
    setFromIntro(true);
    setMode(to);
    setStep('phone');
    setMessage(null);
    if (to === 'signup') { track('signup_started'); reportSignupStart(); }
  };

  useEffect(() => () => { waAttempt.current = null; }, []);

  const finishSignIn = useCallback(async (session: LoginResult, { fromBiometric = false }: { fromBiometric?: boolean } = {}) => {
    const changedLang = Boolean(langOverride && langOverride !== session.broker.lang);
    const effective = changedLang ? { ...session, broker: { ...session.broker, lang: langOverride! } } : session;
    await signIn(effective);
    if (changedLang) api.setLang(langOverride!).catch(() => undefined);
    if (!fromBiometric) {
      Promise.all([lockAvailable(), getBiometricHint(), wasBiometricPrompted()])
        .then(([canLock, hint, prompted]) => {
          if (!canLock || hint?.enabled || prompted) return;
          markBiometricPrompted().catch(() => undefined);
          useBiometricOffer.getState().open();
        })
        .catch(() => undefined);
    }
  }, [signIn, langOverride]);

  const signInBio = useCallback(async () => {
    setBioBusy(true);
    setMessage(null);
    try {
      const res = await signInWithBiometric(t(LANG, 'bioPromptTitle'));
      if (res.ok) {
        await finishSignIn(res.session, { fromBiometric: true });
        return;
      }
      if (res.reason === 'invalid') {
        setBioAvailable(false);
        setMessage({ text: (lang) => t(lang, 'bioInvalid'), bad: true });
      } else if (res.reason === 'error') {
        setMessage({ text: (lang) => errorText(res.error, lang), bad: true });
      }
    } finally {
      setBioBusy(false);
    }
  }, [LANG, finishSignIn]);

  const endWaAttempt = useCallback((status: string) => {
    setWaAttempt(null);
    // WhatsApp may have gone off meanwhile: read again what works, so the buttons follow.
    if (status === 'capped' || status === 'whatsapp_off') loadTrialOptions();
    // No account: back to the number. Everything else keeps the step with "start a new request".
    if (status === 'not_found') {
      setVerifyUrl(null);
      setStep('phone');
    }
    if (status === 'trial_used' || status === 'phone_taken') setShowSignInHint(true);
    setMessage({ text: (lang) => t(lang, WA_END[status]), bad: true });
  }, [setWaAttempt, loadTrialOptions]);

  const checkWaStatus = useCallback(async () => {
    const attempt = waAttempt.current;
    if (!attempt || attempt.token !== waPollToken || attempt.checking || attempt.failures >= 2) return;
    if (attempt.verifying || Date.now() < (attempt.waitUntil ?? 0)) return;
    attempt.checking = true;
    try {
      const { status }: { status: WaStatus } = mode === 'signup' ? await api.signupStatus(attempt.token) : await api.whatsappLoginStatus(attempt.token);
      if (waAttempt.current !== attempt || attempt.verifying) return;
      attempt.failures = 0;
      if (status === 'code_sent') {
        // Say it once, so a re-check on return does not cover a "wrong code" line.
        if (!attempt.sent) setMessage({ text: (lang) => t(lang, 'waCodeSent'), bad: false });
        attempt.sent = true;
      } else if (status === 'mismatch') {
        setMessage({ text: (lang) => t(lang, 'waMismatch'), bad: true });
      } else if (WA_END[status]) {
        endWaAttempt(status);
      }
    } catch (e) {
      if (waAttempt.current !== attempt || attempt.verifying) return;
      if (e instanceof ApiClientError && e.status === 429) {
        attempt.waitUntil = Date.now() + (e.retryAfterSec ?? 60) * 1000;
        return;
      }
      attempt.failures += 1;
      if (attempt.failures >= 2) {
        setWaPaused(true);
        const offline = e instanceof ApiClientError && e.status === 0;
        setMessage({ text: (lang) => (offline ? t(lang, 'waCheckFailed') : errorText(e, lang)), bad: true });
      }
    } finally {
      attempt.checking = false;
    }
  }, [waPollToken, mode, endWaAttempt]);

  useEffect(() => {
    if (step !== 'code' || activeChannel !== 'whatsapp' || !waPollToken || waPaused) return;
    const id = setInterval(() => { if (!waAttempt.current?.sent) checkWaStatus(); }, 5000);
    return () => clearInterval(id);
  }, [step, activeChannel, waPollToken, waPaused, checkWaStatus]);

  // Coming back from Telegram or WhatsApp: focus the code field (Telegram) or check once right away (WhatsApp).
  useEffect(() => {
    if (step !== 'code') { setReturned(false); return; }
    const sub = AppState.addEventListener('change', (st) => {
      if (st !== 'active') return;
      setReturned(true);
      if (activeChannel === 'whatsapp') checkWaStatus();
      else codeRef.current?.focus();
    });
    return () => sub.remove();
  }, [step, activeChannel, checkWaStatus]);

  useEffect(() => {
    setLate(false);
    if (step !== 'code') return undefined;
    const id = setTimeout(() => setLate(true), NO_CODE_MS);
    return () => clearTimeout(id);
  }, [step, activeChannel]);
  useEffect(() => {
    if (resendIn <= 0) return undefined;
    const id = setTimeout(() => setResendIn((s) => Math.max(0, s - 1)), 1000);
    return () => clearTimeout(id);
  }, [resendIn]);

  // What works right now, from the server. Until it answers (or on an older server) Telegram is assumed.
  const waOn = Boolean(trialOpts?.waAvailable);
  const tgOn = trialOpts?.tgAvailable !== false;
  const canSignup = Boolean((waOn || tgOn) && trialOpts?.enabled && (trialOpts.tiers.solo.enabled || trialOpts.tiers.team.enabled));
  const enabledTiers = trialOpts ? (['solo', 'team'] as const).filter((k) => trialOpts.tiers[k].enabled) : [];
  const activeTierOpt = trialOpts?.tiers[tier];

  // Sent back with the typed code; empty on an older server and for a sign-up.
  const codeRequest = useRef<string | undefined>(undefined);

  const startSignup = async (channel: 'telegram' | 'whatsapp') => {
    const parsed = signupSchema.safeParse({ name, phone, email, agency: tier === 'team' ? agency : undefined, tier, channel, lang: LANG, referral });
    const nextErrors: Partial<Record<SignupField, StringKey>> = {};
    if (!name.trim()) nextErrors.name = 'needName';
    if (tier === 'team' && !agency.trim()) nextErrors.agency = 'needAgency';
    if (!phoneSchema.safeParse(phone).success) nextErrors.phone = 'badPhone';
    if (!parsed.success && parsed.error.issues.some((i) => i.path[0] === 'email')) nextErrors.email = 'emailBad';
    if (!parsed.success && parsed.error.issues.some((i) => i.path[0] === 'referral')) nextErrors.referral = 'referralBad';
    if (Object.keys(nextErrors).length > 0 || !parsed.success) {
      const firstKey = nextErrors.name ?? nextErrors.agency ?? nextErrors.phone ?? nextErrors.email ?? nextErrors.referral ?? 'referralBad';
      setFieldErrors(nextErrors);
      toastError(t(LANG, firstKey));
      return setMessage({ text: (lang) => t(lang, firstKey), bad: true });
    }
    setFieldErrors({});
    if (channel === 'telegram' && (await Linking.canOpenURL('tg://').catch(() => true)) === false) {
      setTgMissing(true);
      return setMessage(null);
    }
    setTgMissing(false);
    setBusy(true);
    setMessage(null);
    setShowSignInHint(false);
    try {
      const res = await api.signup({
        name: parsed.data.name,
        phone: parsed.data.phone,
        ...(parsed.data.email ? { email: parsed.data.email } : null),
        agency: parsed.data.agency,
        tier: parsed.data.tier,
        channel,
        lang: LANG,
        referral: parsed.data.referral,
        ...(source ? { source } : null),
      });
      codeRequest.current = undefined;
      track('signup_submitted', { channel });
      setActiveChannel(channel);
      setVerifyUrl(res.verifyUrl);
      setWaAttempt(channel === 'whatsapp' && res.pollToken ? res.pollToken : null);
      await Linking.openURL(res.verifyUrl).catch(() => undefined);
      setStep('code');
      setMessage(channel === 'whatsapp' ? null : { text: (lang) => t(lang, 'tgVerifyHint'), bad: false });
    } catch (e) {
      if (e instanceof ApiClientError && (e.code === 'trial_used' || e.code === 'phone_taken')) {
        setShowSignInHint(true);
      }
      if (e instanceof ApiClientError && (e.code === 'whatsapp_off' || e.code === 'telegram_off')) loadTrialOptions();
      setMessage({ text: (lang) => signupError(e, lang), bad: true });
    } finally {
      setBusy(false);
    }
  };

  const startWaLogin = async () => {
    const p = phoneSchema.safeParse(phone);
    if (!p.success) return setMessage({ text: (lang) => t(lang, 'badPhone'), bad: true });
    setBusy(true);
    setMessage(null);
    try {
      const res = await api.whatsappLoginStart(p.data);
      setActiveChannel('whatsapp');
      setVerifyUrl(res.loginUrl);
      setWaAttempt(res.pollToken);
      await Linking.openURL(res.loginUrl).catch(() => undefined);
      setStep('code');
    } catch (e) {
      const off = e instanceof ApiClientError && e.code === 'whatsapp_off';
      if (off) loadTrialOptions();
      setMessage({ text: (lang) => (off ? t(lang, 'waOff') : errorText(e, lang)), bad: true });
    } finally {
      setBusy(false);
    }
  };

  const requestCode = async () => {
    const p = phoneSchema.safeParse(phone);
    if (!p.success) return setMessage({ text: (lang) => t(lang, 'badPhone'), bad: true });
    setBusy(true);
    setMessage(null);
    try {
      codeRequest.current = (await api.requestCode(p.data))?.requestId;
      setActiveChannel('telegram');
      setWaAttempt(null);
      setVerifyUrl(null);
      setCode('');
      setResendIn(30);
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
      const session = await api.verifyCode(p.data, c.data, codeRequest.current);
      if (mode === 'signup') { track('signup_verified'); metaSignedUp(); }
      await finishSignIn(session);
    } catch (e) {
      track('sign_in_failed', { stage: 'verify', status: e instanceof ApiClientError ? e.status : 0 });
      setMessage({ text: (lang) => errorText(e, lang), bad: true });
      setBusy(false);
    }
  };

  const verifyWa = async () => {
    const attempt = waAttempt.current;
    if (!attempt) return;
    const c = codeSchema.safeParse(code);
    if (!c.success) return setMessage({ text: (lang) => t(lang, 'badCode'), bad: true });
    attempt.verifying = true;
    setBusy(true);
    setMessage(null);
    try {
      const session = mode === 'signup' ? await api.signupVerify(attempt.token, c.data) : await api.whatsappLoginVerify(attempt.token, c.data);
      if (mode === 'signup') { track('signup_verified'); metaSignedUp(); }
      setWaAttempt(null);
      await finishSignIn(session);
    } catch (e) {
      attempt.verifying = false;
      const err = e instanceof ApiClientError ? e : null;
      track('sign_in_failed', { stage: 'verify', status: err?.status ?? 0 });
      // A 429 here is the typing limit, not the daily code limit: the request stays alive.
      if (err && err.status !== 429 && WA_END[err.code]) endWaAttempt(err.code);
      else setMessage({ text: (lang) => (err?.code === 'invalid_code' ? t(lang, 'waWrongCode') : errorText(e, lang)), bad: true });
      setBusy(false);
    }
  };

  const copyDirection = copyDirectionFor(LANG);
  const noCodeCard = (reason: StringKey) => (
    <View testID="no-code-help" style={[styles.pitchCard, { borderColor: colors.border, backgroundColor: colors.card }]}>
      <Text style={[{ color: colors.text }, sx.fontWeight700, copyDirection]}>{t(LANG, 'noCodeTitle')}</Text>
      <Text style={[styles.hint, copyDirection, { color: colors.muted }]}>{t(LANG, reason)}</Text>
    </View>
  );
  const input = [styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.card }];
  return (
    <KeyboardAvoidingView style={[styles.flex, { backgroundColor: colors.bg, paddingTop: insets.top, paddingBottom: insets.bottom }]} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <HeaderWash rtl={LANG === 'ar'} fullScreen />
      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
        <View style={styles.langRow}>
          <SegmentedControl
            testID="login-lang"
            value={LANG}
            onChange={(v) => { setLangOverride(v); AsyncStorage.setItem(SAVED_LANG_KEY, v).catch(() => undefined); }}
            options={[{ value: 'ar', label: 'العربية' }, { value: 'en', label: 'English' }]}
          />
        </View>
        <Logo lang={LANG} landing />
        {intro ? (
          <View testID="intro-choices" style={styles.form}>
            <Animated.View entering={enter(6)}>
              <Text variant="title" accessibilityRole="header" style={[styles.title, { color: colors.text }]}>{t(LANG, 'introHeadline')}</Text>
              <Text style={[styles.introLine, { color: colors.muted }]}>{t(LANG, 'introLine')}</Text>
            </Animated.View>
            <Animated.View entering={enter(8)} style={styles.form}>
              {canSignup ? <Button testID="intro-trial" label={t(LANG, 'introTrial')} onPress={() => leaveIntro('signup')} /> : null}
              <Button testID="intro-signin" label={t(LANG, 'introSignIn')} onPress={() => leaveIntro('signin')} variant={canSignup ? 'secondary' : 'primary'} />
            </Animated.View>
          </View>
        ) : null}
        {intro ? null : <Text variant="title" style={[styles.title, { color: colors.text }]}>{t(LANG, mode === 'signup' ? 'signupTitle' : 'signIn')}</Text>}
        {!intro && mode === 'signup' ? (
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
        {intro ? null : step === 'phone' && mode === 'signin' ? (
          <View style={styles.form}>
            <Text style={[styles.label, copyDirection, { color: colors.muted }]}>{t(LANG, 'phoneLabel')}</Text>
            <TextInput testID="phone-input" style={[input, sx.textAlignLeft_writingDirectionLtr]} value={phone} onChangeText={(v) => { typed.current = true; setPhone(v); if (message?.bad) setMessage(null); }} onBlur={() => { if (phone.trim() && !phoneSchema.safeParse(phone).success) setMessage({ text: (lang) => t(lang, 'badPhone'), bad: true }); }} keyboardType="phone-pad" autoComplete="tel" textContentType="telephoneNumber" returnKeyType="go" onSubmitEditing={() => { if (waOn && !anyBusy) startWaLogin(); else if (tgOn && !anyBusy) requestCode(); }} placeholder="01012345678" placeholderTextColor={colors.muted} editable={!anyBusy} />
            <Text style={[styles.hint, copyDirection, { color: colors.muted }]}>{t(LANG, waOn ? 'phoneHintWa' : tgOn ? 'phoneHint' : 'channelsOff')}</Text>
            {bioAvailable ? <Button testID="signin-biometric" label={t(LANG, 'bioSignInBtn')} onPress={signInBio} loading={bioBusy} disabled={busy} /> : null}
            {waOn ? <Button testID="signin-whatsapp" label={t(LANG, 'waLoginLink')} onPress={startWaLogin} {...(bioAvailable ? { variant: 'secondary' as const, loading: busy, disabled: bioBusy } : { loading: busy, disabled: bioBusy })} /> : null}
            {tgOn ? <Button testID="send-code" label={t(LANG, 'sendCode')} onPress={requestCode} {...(waOn || bioAvailable ? { variant: 'secondary' as const, loading: busy, disabled: bioBusy } : { loading: busy, disabled: bioBusy })} /> : null}
            {canSignup ? <Button testID="mode-signup" label={t(LANG, 'startTrial')} onPress={() => { setMode('signup'); setMessage(null); track('signup_started'); reportSignupStart(); }} variant="secondary" disabled={anyBusy} /> : null}
            {fromIntro ? <Button testID="intro-back" label={t(LANG, 'introBack')} onPress={() => { backToIntro(); }} variant="secondary" disabled={anyBusy} /> : null}
            {trialError ? (
              <View style={[styles.pitchCard, { borderColor: colors.border, backgroundColor: colors.card }]}>
                <Text style={[styles.hint, copyDirection, { color: colors.muted }]}>{t(LANG, 'trialLoadFailed')}</Text>
                <Button testID="trial-retry" label={t(LANG, 'retryLoad')} onPress={loadTrialOptions} variant="secondary" />
              </View>
            ) : null}
          </View>
        ) : step === 'phone' && mode === 'signup' ? (
          <View style={styles.form}>
            {enabledTiers.length > 1 ? (
              <View style={styles.tierRow}>
                {enabledTiers.map((k) => {
                  const opt = trialOpts!.tiers[k];
                  const active = tier === k;
                  return (
                    <PressableScale soft key={k} testID={`tier-${k}`} onPress={() => setTier(k)} style={[styles.tierCard, { borderColor: active ? colors.primary : colors.border, backgroundColor: colors.card }]}>
                      <Text style={[{ color: colors.text }, sx.fontWeight700, copyDirection]}>{t(LANG, k === 'solo' ? 'tierSolo' : 'tierTeam')}</Text>
                      <Text variant="caption" style={[{ color: colors.muted }, copyDirection]}>{t(LANG, 'tierLine').replace('{d}', String(opt.days)).replace('{s}', String(opt.seats)).replace('{u}', String(opt.units)).replace('{c}', String(opt.credits))}</Text>
                    </PressableScale>
                  );
                })}
              </View>
            ) : null}
            {activeTierOpt ? (
              <View testID="trial-summary" style={[styles.pitchCard, { borderColor: colors.border, backgroundColor: colors.card }]}>
                <Text style={[{ color: colors.text }, sx.fontWeight700, copyDirection]}>
                  {t(LANG, 'tierLine').replace('{d}', String(activeTierOpt.days)).replace('{s}', String(activeTierOpt.seats)).replace('{u}', String(activeTierOpt.units)).replace('{c}', String(activeTierOpt.credits))}
                </Text>
                <View style={styles.summaryRow}>
                  <Text style={[styles.hint, { color: colors.muted }]}>✓ {t(LANG, 'noCard')}</Text>
                  <PressableScale soft testID="credits-what" onPress={() => setShowCreditsInfo((v) => !v)} hitSlop={8}>
                    <Text style={[styles.hint, { color: colors.primaryText }]}>{t(LANG, 'creditsWhat')}</Text>
                  </PressableScale>
                </View>
                {showCreditsInfo ? (
                  <Text testID="credits-explain" style={[styles.hint, copyDirection, { color: colors.muted }]}>{t(LANG, tier === 'team' ? 'teamTrialCredits' : 'soloTrialCredits')} {t(LANG, 'creditsExplain')}</Text>
                ) : null}
              </View>
            ) : null}
            <Text style={[styles.label, copyDirection, { color: colors.muted }]}>{t(LANG, 'yourName')}</Text>
            <TextInput testID="signup-name" style={[input, copyDirection, fieldErrors.name && { borderColor: colors.danger }]} value={name} onChangeText={(v) => { setName(v); clearFieldError('name'); if (message?.bad) setMessage(null); }} returnKeyType="next" submitBehavior="submit" onSubmitEditing={() => (tier === 'team' ? agencyRef : phoneRef).current?.focus()} placeholder={t(LANG, 'yourName')} placeholderTextColor={colors.muted} editable={!busy} />
            {fieldErrors.name ? <Text testID="signup-name-error" style={[styles.hint, copyDirection, { color: colors.danger }]}>{t(LANG, fieldErrors.name)}</Text> : null}
            {tier === 'team' ? (
              <>
                <Text style={[styles.label, copyDirection, { color: colors.muted }]}>{t(LANG, 'agencyName')}</Text>
                <TextInput ref={agencyRef} testID="signup-agency" style={[input, copyDirection, fieldErrors.agency && { borderColor: colors.danger }]} value={agency} onChangeText={(v) => { setAgency(v); clearFieldError('agency'); if (message?.bad) setMessage(null); }} returnKeyType="next" submitBehavior="submit" onSubmitEditing={() => phoneRef.current?.focus()} placeholder={t(LANG, 'agencyName')} placeholderTextColor={colors.muted} editable={!busy} />
                {fieldErrors.agency ? <Text testID="signup-agency-error" style={[styles.hint, copyDirection, { color: colors.danger }]}>{t(LANG, fieldErrors.agency)}</Text> : null}
              </>
            ) : null}
            <Text style={[styles.label, copyDirection, { color: colors.muted }]}>{t(LANG, 'phoneLabelSignup')}</Text>
            <TextInput ref={phoneRef} testID="phone-input" style={[input, sx.textAlignLeft_writingDirectionLtr, fieldErrors.phone && { borderColor: colors.danger }]} value={phone} onChangeText={(v) => { typed.current = true; setPhone(v); clearFieldError('phone'); if (message?.bad) setMessage(null); }} keyboardType="phone-pad" autoComplete="tel" textContentType="telephoneNumber" returnKeyType="next" submitBehavior="submit" onSubmitEditing={() => emailRef.current?.focus()} placeholder="01012345678" placeholderTextColor={colors.muted} editable={!busy} />
            {fieldErrors.phone ? <Text testID="signup-phone-error" style={[styles.hint, copyDirection, { color: colors.danger }]}>{t(LANG, fieldErrors.phone)}</Text> : null}
            <Text style={[styles.label, copyDirection, { color: colors.muted }]}>{t(LANG, 'emailLabel')}</Text>
            <TextInput ref={emailRef} testID="signup-email" style={[input, sx.textAlignLeft_writingDirectionLtr, fieldErrors.email && { borderColor: colors.danger }]} value={email} onChangeText={(v) => { setEmail(v); clearFieldError('email'); if (message?.bad) setMessage(null); }} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="email" textContentType="emailAddress" returnKeyType={showReferral ? 'next' : 'done'} submitBehavior={showReferral ? 'submit' : 'blurAndSubmit'} onSubmitEditing={() => { if (showReferral) referralRef.current?.focus(); }} placeholder="name@example.com" placeholderTextColor={colors.muted} editable={!busy} />
            {fieldErrors.email ? <Text testID="signup-email-error" style={[styles.hint, copyDirection, { color: colors.danger }]}>{t(LANG, fieldErrors.email)}</Text> : null}
            <Text style={[styles.hint, copyDirection, { color: colors.muted }]}>{t(LANG, 'emailHint')}</Text>
            {showReferral ? (
              <>
                <Text style={[styles.label, copyDirection, { color: colors.muted }]}>{t(LANG, 'referralLabel')}</Text>
                <TextInput ref={referralRef} testID="signup-referral" style={[input, sx.textAlignLeft_writingDirectionLtr, fieldErrors.referral && { borderColor: colors.danger }]} value={referral} onChangeText={(v) => { setReferral(v); clearFieldError('referral'); if (message?.bad) setMessage(null); }} autoCapitalize="characters" autoCorrect={false} maxLength={6} returnKeyType="done" placeholder="ABC123" placeholderTextColor={colors.muted} editable={!busy} />
                {fieldErrors.referral ? <Text testID="signup-referral-error" style={[styles.hint, copyDirection, { color: colors.danger }]}>{t(LANG, fieldErrors.referral)}</Text> : null}
              </>
            ) : (
              <PressableScale soft testID="referral-toggle" onPress={() => setShowReferral(true)} hitSlop={8}>
                <Text style={[styles.hint, copyDirection, { color: colors.primaryText }]}>{t(LANG, 'referralToggle')}</Text>
              </PressableScale>
            )}
            <Text style={[styles.label, copyDirection, { color: colors.muted }]}>{odt(LANG, 'heardAbout')}</Text>
            <View style={LANG === 'ar' ? styles.flowRtl : styles.flowLtr}>
              <Chips<SignupSource> testID="signup-source" soft value={source} onChange={(v) => setSource(v === source ? '' : v)} disabled={busy} options={HEARD_FROM.map((v) => ({ value: v, label: labelOf(LANG, 'so', v) }))} />
            </View>
            {tgMissing ? (
              <View testID="tg-install-hint" style={[styles.pitchCard, { borderColor: colors.border, backgroundColor: colors.card }]}>
                <Text style={[styles.hint, copyDirection, { color: colors.text }]}>{t(LANG, waOn ? 'tgInstallHint' : 'tgInstallOnly')}</Text>
                <Button testID="tg-install" label={t(LANG, 'tgInstallBtn')} onPress={() => { Linking.openURL(TELEGRAM_STORE).catch(() => undefined); }} variant="secondary" />
              </View>
            ) : null}
            <Text testID="signup-consent" style={[styles.hint, copyDirection, { color: colors.muted }]}>
              {t(LANG, 'consentPre')}{' '}
              <Text style={{ color: colors.primaryText }} onPress={() => { Linking.openURL(`${API_BASE_URL}/terms?lang=${LANG}&app=1`).catch(() => undefined); }}>{t(LANG, 'termsLink')}</Text>
              {' '}{t(LANG, 'consentAnd')}{' '}
              <Text style={{ color: colors.primaryText }} onPress={() => { Linking.openURL(`${API_BASE_URL}/privacy?lang=${LANG}&app=1`).catch(() => undefined); }}>{t(LANG, 'privacyLink')}</Text>
            </Text>
            {waOn && tgOn ? <Text style={[styles.label, copyDirection, { color: colors.text }, sx.fontWeight700]}>{t(LANG, 'verifyMethodLabel')}</Text> : null}
            {waOn ? <Button testID="signup-whatsapp" label={t(LANG, 'continueWhatsapp')} onPress={() => startSignup('whatsapp')} loading={busy} /> : null}
            {tgOn ? <Button testID="signup-telegram" label={t(LANG, 'continueTelegram')} onPress={() => startSignup('telegram')} {...(waOn ? { variant: 'secondary' as const, disabled: busy } : { loading: busy })} /> : null}
            {waOn || tgOn ? null : <Text testID="channels-off" style={[styles.hint, copyDirection, { color: colors.danger }]}>{t(LANG, 'channelsOff')}</Text>}
            <Button testID="mode-signin" label={t(LANG, 'haveAccount')} onPress={() => { setMode('signin'); setFieldErrors({}); setMessage(null); }} variant="secondary" disabled={busy} />
            {fromIntro ? <Button testID="intro-back" label={t(LANG, 'introBack')} onPress={() => { backToIntro(); }} variant="secondary" disabled={busy} /> : null}
          </View>
        ) : activeChannel === 'whatsapp' ? (
          <View style={styles.form}>
            {waPollToken ? (
              <>
                {waPaused ? (
                  <Button testID="wa-check-retry" variant="secondary" disabled={busy} label={t(LANG, 'waCheckAgain')} onPress={() => {
                    if (!waAttempt.current) return;
                    waAttempt.current.failures = 0;
                    setWaPaused(false);
                    setMessage(null);
                    checkWaStatus();
                  }} />
                ) : <Text testID="wa-waiting" style={[styles.message, { color: colors.text }]}>{t(LANG, 'waWaitingHint')}</Text>}
                <Text style={[styles.label, copyDirection, { color: colors.muted }]}>{t(LANG, 'codeLabel')}</Text>
                <TextInput ref={codeRef} testID="code-input" accessibilityLabel={t(LANG, 'codeLabel')} style={input} value={code} onChangeText={setCode} keyboardType="number-pad" autoComplete="sms-otp" textContentType="oneTimeCode" maxLength={6} editable={!busy} />
                <Button testID="verify" label={t(LANG, 'verify')} onPress={verifyWa} loading={busy} />
                {verifyUrl ? <Button testID="reopen-wa" variant="secondary" disabled={busy} label={t(LANG, 'reopenWa')} onPress={() => { Linking.openURL(verifyUrl).catch(() => undefined); }} /> : null}
              </>
            ) : waOn ? (
              <Button testID="wa-retry" label={t(LANG, 'waNewRequest')} onPress={() => (mode === 'signup' ? startSignup('whatsapp') : startWaLogin())} loading={busy} />
            ) : null}
            {late && waPollToken ? noCodeCard('noCodeWhatsapp') : null}
            {tgOn && (late || !waPollToken) ? (
              <Button testID="wa-to-telegram" label={t(LANG, 'keepTelegram')} onPress={() => { setWaAttempt(null); if (mode === 'signup') startSignup('telegram'); else requestCode(); }} variant={waOn ? 'secondary' : 'primary'} disabled={busy} />
            ) : null}
            <Button testID="wa-change-number" label={t(LANG, 'changeNumber')} onPress={() => { setWaAttempt(null); setStep('phone'); setCode(''); setVerifyUrl(null); setActiveChannel('telegram'); setMessage(null); }} variant="secondary" disabled={busy} />
          </View>
        ) : (
          <View style={styles.form}>
            <Text style={[styles.label, copyDirection, { color: colors.muted }]}>{t(LANG, 'codeLabel')}</Text>
            <TextInput ref={codeRef} autoFocus testID="code-input" style={input} value={code} onChangeText={setCode} keyboardType="number-pad" autoComplete="sms-otp" textContentType="oneTimeCode" maxLength={6} editable={!busy} />
            <Button testID="verify" label={t(LANG, 'verify')} onPress={verify} loading={busy} />
            {mode === 'signup' && verifyUrl ? (
              <>
                <Button testID="resend-signup-code" label={resendIn > 0 ? (LANG === 'ar' ? `${t(LANG, 'resend')} (${resendIn} ث)` : `${t(LANG, 'resend')} (${resendIn}s)`) : t(LANG, 'resend')} onPress={requestCode} variant="secondary" disabled={busy || resendIn > 0} />
                <Button testID="reopen-tg" label={t(LANG, 'reopenTg')} onPress={() => { Linking.openURL(verifyUrl).catch(() => undefined); }} variant="secondary" disabled={busy} />
              </>
            ) : (
              <Button label={resendIn > 0 ? (LANG === 'ar' ? `${t(LANG, 'resend')} (${resendIn} ث)` : `${t(LANG, 'resend')} (${resendIn}s)`) : t(LANG, 'resend')} onPress={requestCode} variant="secondary" disabled={busy || resendIn > 0} />
            )}
            {late && mode === 'signin' ? noCodeCard('noCodeTelegram') : null}
            {late && waOn ? <Button testID="tg-to-whatsapp" label={t(LANG, mode === 'signup' ? 'continueWhatsapp' : 'waLoginLink')} onPress={() => (mode === 'signup' ? startSignup('whatsapp') : startWaLogin())} variant="secondary" disabled={busy} /> : null}
            <Button label={t(LANG, 'changeNumber')} onPress={() => { setStep('phone'); setCode(''); setVerifyUrl(null); setWaAttempt(null); setMessage(null); }} variant="secondary" disabled={busy} />
          </View>
        )}
        {message ? <Text testID="login-message" accessibilityLiveRegion="polite" style={[styles.message, { color: message.bad ? colors.danger : colors.muted }]}>{message.text(LANG)}</Text> : null}
        {showSignInHint && mode === 'signup' ? (
          <Button testID="switch-to-signin-recovery" label={t(LANG, 'haveAccount')} onPress={() => { setMode('signin'); setStep('phone'); setShowSignInHint(false); setMessage(null); }} variant="secondary" />
        ) : null}
        {mode === 'signin' && step === 'phone' ? <LoginHelpCard lang={LANG} /> : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function LoginHelpCard({ lang }: { lang: Lang }) {
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  const [helpPhone, setHelpPhone] = useState('');
  const [helpEmail, setHelpEmail] = useState('');
  const [helpBody, setHelpBody] = useState('');
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const helpEmailRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const helpBodyRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const copyDir = copyDirectionFor(lang);

  const submit = async () => {
    setErr(null);
    if (!helpPhone.trim() || !helpBody.trim()) {
      setErr(t(lang, 'loginHelpRequired'));
      return;
    }
    setSending(true);
    try {
      await api.supportCreatePublic({
        phone: helpPhone.trim(),
        email: helpEmail.trim() || undefined,
        body: helpBody.trim(),
        platform: Platform.OS === 'ios' ? 'ios' : 'android',
      });
      setSent(true);
      setHelpBody('');
    } catch (e) {
      setErr(errorText(e, lang));
    } finally {
      setSending(false);
    }
  };

  return (
    <View testID="login-help-card" style={[styles.pitchCard, { borderColor: colors.border, backgroundColor: colors.card }]}>
      <Text style={[styles.hint, copyDir, { color: colors.muted }]}>
        {t(lang, 'loginHelpHint')}
      </Text>
      {sent ? (
        <Text testID="login-help-sent" style={[styles.hint, copyDir, { color: colors.ok }]}>
          {t(lang, 'loginHelpSent')}
        </Text>
      ) : null}
      {err ? <Text style={[styles.hint, copyDir, { color: colors.danger }]}>{err}</Text> : null}
      <Button
        testID="login-help-toggle"
        variant="secondary"
        size="sm"
        label={t(lang, open ? 'loginHelpToggleClose' : 'loginHelpToggleOpen')}
        onPress={() => { setOpen((v) => !v); setErr(null); }}
      />
      {open ? (
        <View style={styles.form}>
          <TextInput
            testID="login-help-phone"
            style={[styles.input, { borderColor: colors.border, color: colors.text, backgroundColor: colors.bg }]}
            value={helpPhone}
            onChangeText={setHelpPhone}
            keyboardType="phone-pad"
            returnKeyType="next"
            submitBehavior="submit"
            onSubmitEditing={() => helpEmailRef.current?.focus()}
            placeholder={t(lang, 'loginHelpPhonePh')}
            placeholderTextColor={colors.muted}
            editable={!sending}
          />
          <TextInput
            ref={helpEmailRef}
            testID="login-help-email"
            style={[styles.input, { borderColor: colors.border, color: colors.text, backgroundColor: colors.bg }]}
            value={helpEmail}
            onChangeText={setHelpEmail}
            keyboardType="email-address"
            autoCapitalize="none"
            returnKeyType="next"
            submitBehavior="submit"
            onSubmitEditing={() => helpBodyRef.current?.focus()}
            placeholder={t(lang, 'loginHelpEmailPh')}
            placeholderTextColor={colors.muted}
            editable={!sending}
          />
          <TextInput
            ref={helpBodyRef}
            testID="login-help-body"
            style={[styles.input, styles.helpTextarea, { borderColor: colors.border, color: colors.text, backgroundColor: colors.bg }, copyDir]}
            value={helpBody}
            onChangeText={setHelpBody}
            multiline
            placeholder={t(lang, 'loginHelpBodyPh')}
            placeholderTextColor={colors.muted}
            editable={!sending}
          />
          <Button testID="login-help-submit" label={t(lang, 'loginHelpSubmit')} loading={sending} disabled={sending} onPress={submit} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flowRtl: { direction: 'rtl' },
  flowLtr: { direction: 'ltr' },
  helpTextarea: { minHeight: 76, textAlignVertical: 'top', paddingVertical: spacing.sm },
  flex: { flex: 1 },
  langRow: { alignItems: 'flex-end', marginBottom: 0 },
  body: { flexGrow: 1, justifyContent: 'center', padding: spacing.lg, paddingTop: spacing.xl, gap: spacing.sm },
  title: { textAlign: 'center', marginBottom: spacing.xs },
  form: { gap: spacing.sm },
  label: { fontSize: typeScale.bodySm.fontSize },
  hint: { fontSize: typeScale.bodySm.fontSize },
  input: { minHeight: 46, borderWidth: 1, borderRadius: radius.md, paddingHorizontal: spacing.md, fontSize: typeScale.heading.fontSize, writingDirection: 'ltr', textAlign: 'left' },
  message: { fontSize: typeScale.body.fontSize, textAlign: 'center' },
  introLine: { fontSize: typeScale.body.fontSize, textAlign: 'center' },
  tierRow: { flexDirection: 'row', gap: spacing.sm },
  tierCard: { flex: 1, borderWidth: 1.5, borderRadius: radius.md, padding: spacing.sm, gap: 2 },
  steps: { flexDirection: 'row', gap: spacing.sm },
  stepCell: { flex: 1, gap: 4, alignItems: 'center' },
  stepBar: { height: 4, borderRadius: 2, alignSelf: 'stretch' },
  pitchCard: { borderWidth: 1, borderRadius: radius.md, padding: spacing.sm, gap: 4 },
  summaryRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' },
});
