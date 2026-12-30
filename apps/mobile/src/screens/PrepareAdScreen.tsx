import React, { useEffect, useMemo, useRef, useState } from 'react';
import { PressableScale } from '../components/PressableScale';
import { Image, Platform, ScrollView, StyleSheet, View } from 'react-native';
import * as RNFS from '@dr.pogodin/react-native-fs';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useNavigation, useRoute } from '@react-navigation/native';
import type { NativeStackNavigationProp, NativeStackScreenProps } from '@react-navigation/native-stack';
import type { AdContact, AdLang, AdOptions, AdPlatform, AdPrice, AdWarning, UnitAd } from '@wehdathub/shared';
import { api } from '../api';
import { currentLang, useAuth } from '../auth';
import { authHeaders } from '../sample';
import { AD_LANGS, AD_PLATFORMS, AD_PRICES, adContactName, adContactsFor, adLangName, adPlatformName, adPriceName, adt } from '../adText';
import { isSoloAccount } from '../soloAccount';
import { AppText as Text } from '../components/AppText';
import { AdWarnings } from '../components/AdWarnings';
import { BusySwitch } from '../components/BusySwitch';
import { Button } from '../components/Button';
import { Chip } from '../components/Chip';
import { Chips } from '../components/Chips';
import { Field } from '../components/Field';
import { ErrorView, Loading } from '../components/StateViews';
import { toast } from '../components/Toast';
import { copy } from '../clipboard';
import { API_BASE_URL } from '../config';
import { errorText } from '../errors';
import { t } from '../i18n';
import { MAX_WIDTH } from '../layout';
import type { RootStackParams } from '../navigation';
import { usePrefs } from '../prefs';
import { sharePhotos } from '../sharePhotos';
import { useDebounced } from '../useDebounced';
import { usage } from '../usage';
import { radius, spacing, useTheme } from '../theme';

/** The editable texts of an ad: `text` for a post; `title_<lang>` and `text_<lang>` per language for a listing. */
const textsOf = (ad: UnitAd): Record<string, string> =>
  ad.format === 'listing' ? Object.fromEntries(ad.parts.flatMap((p) => [[`title_${p.lang}`, p.title ?? ''], [`text_${p.lang}`, p.text]])) : { text: ad.text };

/** Prepare ad (plan §3.2): the server writes the text for the platform; the broker edits it, picks photos, then shares, copies or saves. */
export function PrepareAdScreen() {
  const { colors } = useTheme();
  const lang = currentLang();
  const s = adt(lang);
  const nav = useNavigation<NativeStackNavigationProp<RootStackParams>>();
  const code = useRoute<NativeStackScreenProps<RootStackParams, 'PrepareAd'>['route']>().params.code;
  const prefs = usePrefs((p) => p.adPrefs);
  const setAdPrefs = usePrefs((p) => p.setAdPrefs);
  // The choices asked for; whatever is left out the server fills with the platform's defaults.
  const [choice, setChoice] = useState<Partial<AdOptions>>(() => {
    const platform = prefs.last ?? 'facebook';
    return { platform, ...prefs[platform] };
  });
  const asked = useDebounced(choice, 300);
  const q = useQuery({ queryKey: ['unitAd', code, asked], queryFn: () => api.unitAd(code, asked), placeholderData: keepPreviousData, retry: false });
  const ad = q.data;
  // Once the server has answered the latest choices, its normalized options are the truth (it drops hooks the unit can't back).
  const opts: Partial<AdOptions> = ad && choice === asked && !q.isFetching ? ad.options : { ...ad?.options, ...choice };

  const [texts, setTexts] = useState<Record<string, string>>({});
  const [warnings, setWarnings] = useState<Record<string, AdWarning[]>>({});
  const checked = useRef<Record<string, string>>({});
  const [picked, setPicked] = useState<string[] | null>(null);
  const opened = useRef(false);
  // What the server wrote last, per text: a text that differs from it was edited, and is kept when the options change.
  const written = useRef<Record<string, string>>({});
  const current = useRef(texts);
  current.current = texts;
  const [kept, setKept] = useState(false);
  useEffect(() => {
    if (!ad) return;
    const next = textsOf(ad);
    const before = current.current;
    const mine = Object.keys(next).filter((k) => before[k] !== undefined && before[k] !== written.current[k] && before[k] !== next[k]);
    written.current = { ...written.current, ...next };
    setTexts({ ...before, ...Object.fromEntries(Object.entries(next).filter(([k]) => !mine.includes(k))) });
    setKept(mine.length > 0);
    // A post's warnings come with the text; a listing's (and an edited text's) are checked per title and description below.
    const fresh = ad.format === 'post' && !mine.includes('text');
    checked.current = { ...Object.fromEntries(mine.map((k) => [k, checked.current[k]])), ...(fresh ? { text: ad.text } : {}) };
    setWarnings((w) => ({ ...Object.fromEntries(mine.map((k) => [k, w[k] ?? []])), ...(fresh ? { text: ad.warnings } : {}) }));
    setPicked((p) => (p ?? ad.photos.map((x) => x.id)).filter((id) => ad.photos.some((x) => x.id === id)).slice(0, ad.maxPhotos));
    setAdPrefs(ad.options);
    if (!opened.current) {
      opened.current = true;
      usage('ad_open', true, undefined, { platform: ad.options.platform });
    }
  }, [ad, setAdPrefs]);

  // Warnings refresh 800 ms after typing stops, only for the texts that changed since their last check.
  useEffect(() => {
    const due = Object.entries(texts).filter(([k, v]) => checked.current[k] !== v);
    if (!due.length) return;
    let live = true;
    const id = setTimeout(() => {
      due.forEach(([k, v]) => {
        checked.current[k] = v;
        api.unitAdCheck(code, v).then((r) => { if (live) setWarnings((w) => ({ ...w, [k]: r.warnings })); }).catch(() => undefined);
      });
    }, 800);
    return () => { live = false; clearTimeout(id); };
  }, [texts, code]);

  const pick = <K extends keyof AdOptions>(k: K, v: AdOptions[K]) =>
    setChoice(k === 'platform' ? { platform: v as AdPlatform, ...prefs[v as AdPlatform] } : { ...opts, [k]: v });
  const token = useAuth((a) => a.token);
  const headers = useMemo(() => (token ? authHeaders(token) : undefined), [token]);
  const photoUrl = (url: string) => `${API_BASE_URL}${url}`;
  const [busy, setBusy] = useState<'share' | 'save' | null>(null);

  if (!ad) {
    if (q.isError && !q.data) return <View style={[styles.flex, { backgroundColor: colors.bg }]}><ErrorView message={errorText(q.error, lang)} retryLabel={t(lang, 'retry')} onRetry={() => q.refetch()} /></View>;
    return <View style={[styles.flex, { backgroundColor: colors.bg }]}><Loading kind="rows" label={t(lang, 'loading')} /></View>;
  }

  const platform = opts.platform ?? ad.options.platform;
  const edited = Object.entries(textsOf(ad)).some(([k, v]) => texts[k] !== undefined && texts[k] !== v);
  const meta = { platform, edited };
  // Like the web: a listing shares its first description.
  const mainText = ad.format === 'post' ? texts.text ?? ad.text : texts[`text_${ad.parts[0]?.lang}`] ?? ad.parts[0]?.text ?? '';
  const urls = (picked ?? []).map((id) => ad.photos.find((p) => p.id === id)).filter((p): p is UnitAd['photos'][number] => Boolean(p)).map((p) => photoUrl(p.url));
  const copyPart = (text: string, kind: 'ad_text' | 'ad_title' | 'ad_description', part: string) => {
    copy(text, kind);
    usage('ad_copy', true, undefined, { ...meta, part });
  };
  const toggle = (id: string) => setPicked((p) => {
    const cur = p ?? [];
    if (cur.includes(id)) return cur.filter((x) => x !== id);
    if (cur.length >= ad.maxPhotos) { toast(s.maxPhotos(ad.maxPhotos), true); return cur; }
    return [...cur, id];
  });
  const makeCover = (id: string) => {
    setPicked((p) => {
      const rest = (p ?? []).filter((x) => x !== id);
      return [id, ...rest].slice(0, ad.maxPhotos);
    });
    toast(s.coverSet);
  };
  const share = async () => {
    if (!urls.length) return toast(s.pickOne, true);
    if (mainText.trim()) {
      copy(mainText, 'ad_text');
      toast(s.textCopiedShare);
    }
    setBusy('share');
    try {
      if ((await sharePhotos(urls, mainText, 'ad_share', { ...meta, photos: urls.length }, headers)) === 'failed') toast(t(lang, 'shareFailed'), true);
    } finally {
      setBusy(null);
    }
  };
  // Android saves into Pictures (the gallery finds them); iOS opens the share sheet, where "Save image" puts them in Photos.
  // Android 7–10 may refuse writing to Pictures: then the share sheet is the way, as on iOS.
  const save = async () => {
    if (!urls.length) return toast(s.pickOne, true);
    setBusy('save');
    const viaShare = async () => {
      if ((await sharePhotos(urls, '', 'ad_save_photos', { ...meta, photos: urls.length }, headers)) === 'failed') toast(s.saveFailed, true);
    };
    try {
      if (Platform.OS === 'ios') return await viaShare();
      const t0 = Date.now();
      let noLogo = false;
      try {
        for (let i = 0; i < urls.length; i++) {
          const toFile = `${RNFS.PicturesDirectoryPath}/WehdatHub-${code}-${Date.now()}-${i + 1}.jpg`;
          const begin = (b: { headers?: Record<string, string> }) => {
            if (Object.entries(b.headers ?? {}).some(([k, v]) => k.toLowerCase() === 'x-logo' && v === 'missing')) noLogo = true;
          };
          const r = await RNFS.downloadFile({ fromUrl: urls[i], toFile, headers, begin }).promise;
          if (r.statusCode !== 200) throw new Error(`photo ${r.statusCode}`);
          await RNFS.scanFile(toFile).catch(() => undefined);
        }
        usage('ad_save_photos', true, Date.now() - t0, { ...meta, photos: urls.length });
        toast(noLogo ? `${s.saved} ${s.logoMissing}` : s.saved, noLogo);
      } catch {
        await viaShare();
      }
    } finally {
      setBusy(null);
    }
  };
  const field = (k: string) => ({ value: texts[k] ?? '', onChangeText: (v: string) => setTexts((x) => ({ ...x, [k]: v })), testID: `ad-${k}` });
  const warnFields = ad.format === 'post'
    ? [{ key: 'text', label: s.adTextShort, text: texts.text ?? '', warnings: warnings.text ?? [] }]
    : ad.parts.flatMap((p) => {
      const name = ad.parts.length > 1 ? ` · ${adLangName(p.lang, lang)}` : '';
      return [
        { key: `title_${p.lang}`, label: s.adTitle + name, text: texts[`title_${p.lang}`] ?? '', warnings: warnings[`title_${p.lang}`] ?? [] },
        { key: `text_${p.lang}`, label: s.descShort + name, text: texts[`text_${p.lang}`] ?? '', warnings: warnings[`text_${p.lang}`] ?? [] },
      ];
    });
  const routes = nav.getState?.()?.routeNames ?? [];
  const canEditCompound = ad.canEditAgency && ad.compoundPlaceId && routes.includes('AdsCompound');
  const canEditLogo = ad.canEditAgency && routes.includes('Ads');
  const canEditStyle = ad.canEditAgency && !ad.compoundPlaceId && routes.includes('Ads');

  return (
    <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" automaticallyAdjustKeyboardInsets>
      <View style={[styles.info, { backgroundColor: colors.card }]}>
        <View style={styles.section}>
          <Text variant="bodySm" weight="bold" accessibilityRole="header" style={{ color: colors.text }}>{s.where}</Text>
          <Chips<AdPlatform> testID="ad-platform" animateFilter options={AD_PLATFORMS.map((k) => ({ value: k, label: adPlatformName(k, lang) }))} value={platform} onChange={(v) => pick('platform', v)} />
        </View>
        <View style={styles.section}>
          <Text variant="caption" style={{ color: colors.muted }}>{s.lang}</Text>
          <Chips<AdLang> testID="ad-lang" options={AD_LANGS.map((k) => ({ value: k, label: adLangName(k, lang) }))} value={opts.lang ?? ad.options.lang} onChange={(v) => pick('lang', v)} />
        </View>
        <View style={styles.section}>
          <Text variant="caption" style={{ color: colors.muted }}>{s.price}</Text>
          <Chips<AdPrice> testID="ad-price" options={AD_PRICES.map((k) => ({ value: k, label: adPriceName(k, lang) }))} value={opts.price ?? ad.options.price} onChange={(v) => pick('price', v)} />
        </View>
        <View style={styles.section}>
          <Text variant="caption" style={{ color: colors.muted }}>{s.contact}</Text>
          <Chips<AdContact> testID="ad-contact" options={adContactsFor(isSoloAccount()).map((k) => ({ value: k, label: adContactName(k, lang) }))} value={opts.contact ?? ad.options.contact} onChange={(v) => pick('contact', v)} />
        </View>
        <View style={styles.row}>
          <Text style={[styles.flex, { color: colors.text }]}>{s.logo}</Text>
          <BusySwitch testID="ad-logo" accessibilityLabel={s.logo} value={Boolean(opts.logo)} onValueChange={(v) => pick('logo', v)} />
        </View>
        {opts.logo && !ad.hasLogo ? <Text testID="ad-no-logo" variant="caption" style={{ color: colors.muted }}>{s.noLogo}</Text> : null}
        {canEditLogo && ad.hasLogo ? <Button testID="ad-logo-settings" variant="secondary" size="sm" label={s.logoSettings} onPress={() => nav.navigate('Ads', { initialTab: 'logo' })} /> : null}
        {ad.hooks.length ? (
          <View style={styles.section}>
            <Text variant="caption" style={{ color: colors.muted }}>{s.hooks}</Text>
            <View style={styles.chips}>
              {ad.hooks.map((h) => {
                const on = (opts.hooks ?? []).includes(h.key);
                return <Chip key={h.key} testID={`ad-hook-${h.key}`} label={lang === 'en' ? h.en : h.ar} selected={on} onPress={() => pick('hooks', on ? (opts.hooks ?? []).filter((x) => x !== h.key) : [...(opts.hooks ?? []), h.key])} />;
              })}
            </View>
          </View>
        ) : null}

        {kept && edited ? (
          <View testID="ad-kept" style={styles.section}>
            <Text variant="caption" style={{ color: colors.muted }}>{s.textKept}</Text>
            <Button testID="ad-use-new" variant="quiet" size="sm" label={s.useNewText} onPress={() => { setTexts((x) => ({ ...x, ...textsOf(ad) })); setKept(false); }} />
          </View>
        ) : null}

        <AdWarnings lang={lang} title={s.warnTitle} fields={warnFields} />

        {ad.format === 'post' ? (
          <>
            <Field label={s.adText} multiline {...field('text')} />
            <Button testID="ad-copy-text" variant="secondary" label={s.copyText} disabled={!texts.text?.trim()} onPress={() => copyPart(texts.text ?? '', 'ad_text', 'text')} />
          </>
        ) : ad.parts.map((p) => (
          <View key={p.lang} testID={`ad-part-${p.lang}`} style={styles.section}>
            {ad.parts.length > 1 ? <Text variant="bodySm" weight="bold" accessibilityRole="header" style={{ color: colors.text }}>{adLangName(p.lang, lang)}</Text> : null}
            <Field label={s.adTitle} {...field(`title_${p.lang}`)} />
            <Button testID={`ad-copy-title-${p.lang}`} variant="secondary" size="sm" label={s.copyTitle} onPress={() => copyPart(texts[`title_${p.lang}`] ?? '', 'ad_title', `title_${p.lang}`)} />
            <Field label={s.adDescription} multiline {...field(`text_${p.lang}`)} />
            <Button testID={`ad-copy-description-${p.lang}`} variant="secondary" size="sm" label={s.copyDescription} onPress={() => copyPart(texts[`text_${p.lang}`] ?? '', 'ad_description', `text_${p.lang}`)} />
            <Button testID={`ad-copy-both-${p.lang}`} variant="quiet" size="sm" label={s.copyBoth} onPress={() => {
              const combined = [texts[`title_${p.lang}`]?.trim(), texts[`text_${p.lang}`]?.trim()].filter(Boolean).join('\n\n');
              copyPart(combined, 'ad_description', `both_${p.lang}`);
            }} />
          </View>
        ))}

        {ad.photos.length ? (
          <View style={styles.section}>
            <Text variant="caption" style={{ color: colors.muted }}>{s.photos(ad.maxPhotos)}</Text>
            <View style={styles.grid}>
              {ad.photos.map((p, i) => {
                const n = (picked ?? []).indexOf(p.id);
                return (
                  <PressableScale soft key={p.id} testID={`ad-photo-${p.id}`} accessibilityRole="checkbox" accessibilityState={{ checked: n >= 0 }} accessibilityLabel={n === 0 ? `${s.photo(i + 1)} · ${s.cover}` : s.photo(i + 1)} onPress={() => toggle(p.id)}
                    style={[styles.tile, { borderColor: n >= 0 ? colors.primaryInk : colors.border }]}>
                    <Image source={{ uri: photoUrl(p.url), headers }} style={[styles.img, n < 0 && styles.dim]} />
                    {n >= 0 ? <View style={[styles.badge, { backgroundColor: colors.primaryInk }]}><Text variant="caption" weight="bold" style={{ color: colors.onPrimary }}>{n === 0 ? '★ 1' : String(n + 1)}</Text></View> : null}
                    {n > 0 ? (
                      <PressableScale soft testID={`ad-cover-${p.id}`} accessibilityRole="button" accessibilityLabel={s.makeCover} onPress={() => makeCover(p.id)} style={[styles.coverBtn, { backgroundColor: colors.card }]}>
                        <Text variant="caption" weight="bold" style={{ color: colors.primaryInk }}>{s.makeCover}</Text>
                      </PressableScale>
                    ) : null}
                  </PressableScale>
                );
              })}
            </View>
            <Button testID="ad-share" label={s.share} loading={busy === 'share'} disabled={busy !== null} onPress={share} />
            <Button testID="ad-save" variant="secondary" label={s.save} loading={busy === 'save'} disabled={busy !== null} onPress={save} />
          </View>
        ) : <Text variant="caption" style={{ color: colors.muted }}>{s.noPhotos}</Text>}
        {canEditCompound ? <Button testID="ad-edit-compound" variant="quiet" label={s.editCompound} onPress={() => nav.navigate('AdsCompound', { placeId: ad.compoundPlaceId as string, name: code })} /> : null}
        {canEditStyle ? <Button testID="ad-edit-style" variant="quiet" label={s.editStyle} onPress={() => nav.navigate('Ads', { initialTab: 'style' })} /> : null}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  body: { flexGrow: 1, alignItems: 'center' },
  info: { flexGrow: 1, width: '100%', maxWidth: MAX_WIDTH, borderTopStartRadius: 24, borderTopEndRadius: 24, padding: spacing.lg, paddingBottom: spacing.xl, gap: spacing.lg },
  section: { gap: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 44 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  tile: { width: 96, height: 96, borderWidth: 2, borderRadius: radius.sm, overflow: 'hidden' },
  img: { width: '100%', height: '100%' },
  dim: { opacity: 0.5 },
  badge: { position: 'absolute', top: spacing.xs, start: spacing.xs, borderRadius: radius.sm, paddingHorizontal: spacing.xs + 2, paddingVertical: 1 },
  coverBtn: { position: 'absolute', bottom: spacing.xs, end: spacing.xs, borderRadius: radius.sm, paddingHorizontal: spacing.xs + 2, paddingVertical: 1 },
});
