import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { PressableScale } from '../components/PressableScale';
import { ActivityIndicator, Image, ScrollView, StyleSheet, View } from 'react-native';
import { FlashList } from '@shopify/flash-list';
import { keepPreviousData, useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigation, useRoute } from '@react-navigation/native';
import type { RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { ApiClientError } from '@wehdathub/shared';
import type { AdCompoundFilter, AdCompoundRow, AdCompoundTexts, AdFieldWarnings, AdLogoPosition, AdLogoSize, AdSettings, AdTextKey, Lang } from '@wehdathub/shared';
import { api } from '../api';
import { currentLang, useAuth } from '../auth';
import { authHeaders, sampleStop } from '../sample';
import { pickPhotos } from '../photos';
import {
  AD_COMPOUND_FIELDS, AD_COMPOUND_MAX, AD_FILTERS, AD_OPACITIES, AD_POSITIONS, AD_SIZES, AD_STYLE_TEXTS,
  adBlockName, adCompoundFieldName, adFilterName, adPositionName, adSizeName, adStyleTextName, adt,
} from '../adText';
import { AdWarnings } from '../components/AdWarnings';
import { AppText as Text } from '../components/AppText';
import { BusySwitch } from '../components/BusySwitch';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { Chips } from '../components/Chips';
import { Field } from '../components/Field';
import { HubTabs, type HubTabItem } from '../components/HubTabs';
import { SectionCard, UrgencyBadge } from '../components/SectionCard';
import { ChoiceSheet, type ChoiceAsk } from '../components/Sheet';
import { EmptyView, ErrorView, Loading } from '../components/StateViews';
import { toast } from '../components/Toast';
import { API_BASE_URL } from '../config';
import { errorText } from '../errors';
import { t } from '../i18n';
import { MAX_WIDTH } from '../layout';
import type { RootStackParams } from '../navigation';
import { useDebounced } from '../useDebounced';
import { usage } from '../usage';
import { radius, spacing, useTheme } from '../theme';
import { SearchBar } from '../components/SearchBar';

export type AdsTab = 'compounds' | 'style' | 'logo';
type Nav = NativeStackNavigationProp<RootStackParams>;

const placeName = (c: { name_ar: string | null; name_en: string | null }, lang: Lang) => (lang === 'en' ? c.name_en || c.name_ar : c.name_ar || c.name_en) || '—';
const dirOf = (key: string) => (key.endsWith('_ar') ? 'rtl' : 'ltr');
/** A 422 from a save: its code (`too_long` / `empty`) and the field it names, if any. */
const saveError = (e: unknown) => (e instanceof ApiClientError && e.status === 422 ? { code: e.code, field: typeof e.extra.field === 'string' ? e.extra.field : null } : null);

/** Ads (plan §3.3): the agency's compound texts, ad style and logo. Owner and managers only (the server 404s everyone else). */
export function AdsScreen() {
  const { colors } = useTheme();
  const s = adt(currentLang());
  const route = useRoute<RouteProp<RootStackParams, 'Ads'>>();
  const [tab, setTab] = useState<AdsTab>(route.params?.initialTab ?? 'compounds');
  const tabs: readonly HubTabItem<AdsTab>[] = [
    { id: 'compounds', label: s.tabCompounds, testID: 'ads-tab-compounds' },
    { id: 'style', label: s.tabStyle, testID: 'ads-tab-style' },
    { id: 'logo', label: s.tabLogo, testID: 'ads-tab-logo' },
  ];
  return (
    <View style={[styles.flex, { backgroundColor: colors.bg }]}>
      <HubTabs tabs={tabs} active={tab} onSelect={setTab} testID="ads-tabs" />
      <View style={styles.flex}>
        {tab === 'compounds' ? <CompoundsTab /> : null}
        {tab === 'style' ? <StyleTab /> : null}
        {tab === 'logo' ? <LogoTab /> : null}
      </View>
    </View>
  );
}

function StatusBadge({ c, lang }: { c: AdCompoundRow; lang: Lang }) {
  const s = adt(lang);
  const testID = `ads-status-${c.place_id}`;
  if (c.own && c.updated) return <UrgencyBadge testID={testID} tone="warn" label={s.stUpdated} />;
  if (c.own) return <UrgencyBadge testID={testID} tone="ok" label={s.stOurs} />;
  if (c.ad_ready) return <UrgencyBadge testID={testID} tone="neutral" label={lang === 'ar' ? 'وحدات هب' : 'Wehdat Hub'} />;
  return <UrgencyBadge testID={testID} tone="critical" label={s.stMissing} />;
}

function CompoundsTab() {
  const { colors } = useTheme();
  const lang = currentLang();
  const s = adt(lang);
  const nav = useNavigation<Nav>();
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<AdCompoundFilter>('ours');
  const asked = useDebounced(q.trim(), 300);
  const list = useInfiniteQuery({
    queryKey: ['adCompounds', asked, filter], placeholderData: keepPreviousData, initialPageParam: 1,
    queryFn: ({ pageParam }) => api.adCompounds({ q: asked || undefined, filter, page: pageParam }),
    getNextPageParam: (last) => (last.page < last.pages ? last.page + 1 : undefined),
  });
  const items = useMemo(() => list.data?.pages.flatMap((p) => p.items) ?? [], [list.data]);
  const total = list.data?.pages[0]?.total;
  const renderItem = useCallback(({ item: c }: { item: AdCompoundRow }) => (
    <Card testID={`ads-compound-${c.place_id}`} variant="elevated" style={styles.rowCard} onPress={() => nav.navigate('AdsCompound', { placeId: c.place_id, name: placeName(c, lang) })}>
      <View style={styles.flex}>
        <Text weight="bold" style={{ color: colors.text }}>{placeName(c, lang)}</Text>
        <Text variant="caption" style={{ color: colors.muted }}>{[lang === 'en' ? c.district_en : c.district_ar, c.units ? s.units(c.units) : null].filter(Boolean).join(' · ')}</Text>
      </View>
      <StatusBadge c={c} lang={lang} />
    </Card>
  ), [nav, lang, colors, s]);
  return (
    <FlashList
      testID="ads-compounds"
      style={{ backgroundColor: colors.bg }}
      contentContainerStyle={styles.pad}
      keyboardShouldPersistTaps="handled"
      data={items}
      keyExtractor={(c) => c.place_id}
      renderItem={renderItem}
      onEndReached={() => list.hasNextPage && !list.isFetchingNextPage && list.fetchNextPage()}
      onEndReachedThreshold={0.6}
      ListHeaderComponent={(
        <View style={styles.head}>
          <Text variant="caption" style={{ color: colors.muted }}>{s.adsHint}</Text>
          <SearchBar testID="ads-search" placeholder={s.search} value={q} onChangeText={setQ} maxLength={80} returnKeyType="search" />
          <Chips<AdCompoundFilter> soft testID="ads-filter" value={filter} options={AD_FILTERS.map((f) => ({ value: f, label: adFilterName(f, lang) }))} onChange={setFilter} />
          {total !== undefined ? <Text testID="ads-total" variant="caption" style={{ color: colors.muted }}>{s.total(total)}</Text> : null}
        </View>
      )}
      ListEmptyComponent={list.isPending ? <Loading kind="rows" label={t(lang, 'loading')} />
        : list.isError ? <ErrorView message={errorText(list.error, lang)} retryLabel={t(lang, 'retry')} onRetry={() => list.refetch()} />
          : <Text testID="ads-empty" style={{ color: colors.muted }}>{filter === 'ours' && !asked ? s.noLinked : s.nothing}</Text>}
      ListFooterComponent={list.isFetchingNextPage ? <ActivityIndicator style={styles.pad} color={colors.primaryInk} /> : null}
    />
  );
}

type CompoundForm = Record<keyof AdCompoundTexts | 'hashtags', string>;
const formOf = (t0: (AdCompoundTexts & { hashtags: string[] }) | null): CompoundForm => ({
  short_ar: t0?.short_ar ?? '', short_en: t0?.short_en ?? '', long_ar: t0?.long_ar ?? '', long_en: t0?.long_en ?? '', hashtags: (t0?.hashtags ?? []).join(' '),
});

/** One compound: the WehdatHub text (read only) and our version (edit, copy WehdatHub's in, or go back to it). */
export function AdsCompoundScreen() {
  const { colors } = useTheme();
  const lang = currentLang();
  const s = adt(lang);
  const nav = useNavigation<Nav>();
  const qc = useQueryClient();
  const { placeId } = useRoute<RouteProp<RootStackParams, 'AdsCompound'>>().params;
  const q = useQuery({ queryKey: ['adCompound', placeId], queryFn: () => api.adCompound(placeId) });
  const [form, setForm] = useState<CompoundForm | null>(null);
  const [warnings, setWarnings] = useState<AdFieldWarnings>({});
  const [error, setError] = useState<{ code: string; field: string | null } | null>(null);
  const [ask, setAsk] = useState<ChoiceAsk | null>(null);
  useEffect(() => { if (q.data && !form) setForm(formOf(q.data.own)); }, [q.data, form]);

  const d = q.data;
  if (!d || !form) {
    if (q.isError && !q.data) return <View style={[styles.flex, { backgroundColor: colors.bg }]}><ErrorView message={errorText(q.error, lang)} retryLabel={t(lang, 'retry')} onRetry={() => q.refetch()} /></View>;
    return <View style={[styles.flex, { backgroundColor: colors.bg }]}><Loading kind="rows" label={t(lang, 'loading')} /></View>;
  }
  const lib = d.library;
  const libReady = lib.in_library && lib.ad_ready;
  const refresh = () => Promise.all([qc.invalidateQueries({ queryKey: ['adCompound', placeId] }), qc.invalidateQueries({ queryKey: ['adCompounds'] })]);
  const save = async () => {
    setError(null);
    try {
      const r = await api.saveAdCompound(placeId, form);
      setWarnings(r.warnings);
      usage('compound_ad_save', true, undefined, { result: Object.keys(r.warnings).length ? 'warnings' : 'saved' });
      toast(s.savedOk);
      await refresh();
    } catch (e) {
      const err = saveError(e);
      usage('compound_ad_save', false, undefined, { result: err?.code ?? 'error' });
      if (err) setError(err);
      else toast(errorText(e, lang), true);
    }
  };
  const reset = async () => {
    try {
      await api.resetAdCompound(placeId);
      setForm(formOf(null));
      setWarnings({});
      setError(null);
      await refresh();
    } catch (e) {
      toast(errorText(e, lang), true);
    }
  };
  const errText = error ? (error.code === 'too_long' ? s.tooLong : error.code === 'empty' ? s.empty : errorText(error, lang)) : null;
  const set = (k: keyof CompoundForm) => (v: string) => setForm((f) => (f ? { ...f, [k]: v } : f));

  return (
    <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
      <View style={[styles.info, { backgroundColor: colors.card }]}>
        <Text variant="caption" style={{ color: colors.muted }}>{[lib.name_en, lib.name_ar, lang === 'en' ? lib.developer : lib.developer_ar || lib.developer, lang === 'en' ? lib.district_en : lib.district_ar].filter(Boolean).join(' · ')}</Text>
        {d.libraryUpdated ? <Text testID="ads-lib-updated" accessibilityRole="alert" style={[styles.banner, { backgroundColor: colors.warnSoft, color: colors.warnInk }]}>{s.libUpdated}</Text> : null}
        <AdWarnings lang={lang} title={s.checkTitle} fields={AD_COMPOUND_FIELDS.map((k) => ({ key: k, label: adCompoundFieldName(k, lang), text: form[k], warnings: warnings[k] ?? [] }))} />

        <SectionCard testID="ads-library" title={s.libTitle}>
          {libReady ? (
            <View style={styles.section}>
              {AD_COMPOUND_FIELDS.filter((k) => lib[k]).map((k) => (
                <View key={k}>
                  <Text variant="caption" style={{ color: colors.muted }}>{adCompoundFieldName(k, lang)}</Text>
                  <Text selectable style={{ color: colors.text, writingDirection: dirOf(k) }}>{lib[k]}</Text>
                </View>
              ))}
              {lib.hashtags.length ? <Text selectable variant="bodySm" style={{ color: colors.muted }}>{lib.hashtags.join(' ')}</Text> : null}
              <Button testID="ads-copy-library" variant="secondary" size="sm" label={s.copyToOurs} onPress={() => setForm(formOf(lib))} />
            </View>
          ) : <Text style={{ color: colors.muted }}>{s.libNone}</Text>}
        </SectionCard>

        <SectionCard testID="ads-own" title={s.ownTitle} subtitle={d.own ? s.ownUsed : libReady ? s.libUsed : s.noneUsed}>
          {AD_COMPOUND_FIELDS.map((k) => (
            <View key={k}>
              <Field testID={`ads-field-${k}`} label={`${adCompoundFieldName(k, lang)} (${AD_COMPOUND_MAX[k]})`} multiline maxLength={AD_COMPOUND_MAX[k]} invalid={error?.field === k} value={form[k]} onChangeText={set(k)} />
              {error?.field === k ? <Text testID={`ads-error-${k}`} accessibilityRole="alert" variant="caption" style={{ color: colors.danger }}>{errText}</Text> : null}
            </View>
          ))}
          <Field testID="ads-field-hashtags" label={s.hashtagsField} maxLength={1200} value={form.hashtags} onChangeText={set('hashtags')} />
          <Text variant="caption" style={{ color: colors.muted }}>{s.reviewNote}</Text>
          {error && !AD_COMPOUND_FIELDS.includes(error.field as keyof AdCompoundTexts) ? <Text testID="ads-error" accessibilityRole="alert" style={{ color: colors.danger }}>{errText}</Text> : null}
          <Button testID="ads-save-compound" label={s.saveOurs} onPress={save} />
          {d.own ? <Button testID="ads-reset" variant="quiet" label={s.reset} onPress={() => setAsk({ title: s.resetAsk, actions: [{ label: s.reset, variant: 'danger', testID: 'ads-reset-confirm', onPress: () => { reset(); } }] })} /> : null}
        </SectionCard>

        {d.sampleUnit ? <Button testID="ads-try-ad" variant="secondary" label={s.tryAd(d.sampleUnit)} onPress={() => nav.navigate('PrepareAd', { code: d.sampleUnit as string })} /> : null}
      </View>
      <ChoiceSheet ask={ask} onClose={() => setAsk(null)} cancelLabel={t(lang, 'cancel')} />
    </ScrollView>
  );
}

function StyleTab() {
  const { colors } = useTheme();
  const lang = currentLang();
  const s = adt(lang);
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['adSettings'], queryFn: () => api.adSettings() });
  const [blocks, setBlocks] = useState<AdSettings['blocks'] | null>(null);
  const [texts, setTexts] = useState<Record<string, string>>({});
  const [warnings, setWarnings] = useState<AdFieldWarnings>({});
  const [error, setError] = useState<{ code: string; field: string | null } | null>(null);
  useEffect(() => {
    if (!q.data || blocks) return;
    setBlocks(q.data.blocks);
    setTexts({ ...Object.fromEntries(AD_STYLE_TEXTS.map((k) => [k, q.data.texts[k] ?? ''])), hashtags: q.data.hashtags.join(' ') });
  }, [q.data, blocks]);

  if (!q.data || !blocks) {
    if (q.isError && !q.data) return <ErrorView message={errorText(q.error, lang)} retryLabel={t(lang, 'retry')} onRetry={() => q.refetch()} />;
    return <Loading kind="rows" label={t(lang, 'loading')} />;
  }
  const fixed = q.data.fixedBlocks;
  const limits = q.data.limits;
  const move = (i: number, by: -1 | 1) => setBlocks((b) => {
    if (!b || i + by < 0 || i + by >= b.length) return b;
    const next = [...b];
    [next[i], next[i + by]] = [next[i + by], next[i]];
    return next;
  });
  const save = async () => {
    setError(null);
    try {
      const { hashtags, ...rest } = texts;
      const r = await api.saveAdStyle({ blocks, hashtags, ...rest });
      setWarnings(r.warnings);
      usage('ad_settings_save', true, undefined, { part: 'style', result: Object.keys(r.warnings).length ? 'warnings' : 'saved' });
      toast(s.savedOk);
      await qc.invalidateQueries({ queryKey: ['adSettings'] });
    } catch (e) {
      const err = saveError(e);
      usage('ad_settings_save', false, undefined, { part: 'style', result: err?.code ?? 'error' });
      if (err) setError(err);
      else toast(errorText(e, lang), true);
    }
  };

  return (
    <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
      <View style={[styles.info, { backgroundColor: colors.card }]}>
        <AdWarnings lang={lang} title={s.checkTitle} fields={AD_STYLE_TEXTS.map((k) => ({ key: k, label: adStyleTextName(k, lang), text: texts[k] ?? '', warnings: warnings[k] ?? [] }))} />
        <SectionCard title={s.parts} subtitle={s.partsHint}>
          {blocks.map((b, i) => {
            const name = adBlockName(b.key, lang);
            const isFixed = fixed.includes(b.key);
            return (
              <View key={b.key} testID={`ads-block-${b.key}`} style={styles.row}>
                <Text style={[styles.flex, { color: colors.text }]}>{name}</Text>
                <BusySwitch testID={`ads-block-on-${b.key}`} accessibilityLabel={name} value={isFixed || b.on} disabled={isFixed} onValueChange={(on) => setBlocks((x) => x && x.map((y) => (y.key === b.key ? { ...y, on } : y)))} />
                <PressableScale soft testID={`ads-block-up-${b.key}`} accessibilityRole="button" accessibilityLabel={s.up(name)} disabled={i === 0} onPress={() => move(i, -1)} style={[styles.arrow, { borderColor: colors.border }, i === 0 && styles.dim]}>
                  <Text style={{ color: colors.text }}>▲</Text>
                </PressableScale>
                <PressableScale soft testID={`ads-block-down-${b.key}`} accessibilityRole="button" accessibilityLabel={s.down(name)} disabled={i === blocks.length - 1} onPress={() => move(i, 1)} style={[styles.arrow, { borderColor: colors.border }, i === blocks.length - 1 && styles.dim]}>
                  <Text style={{ color: colors.text }}>▼</Text>
                </PressableScale>
              </View>
            );
          })}
        </SectionCard>
        {AD_STYLE_TEXTS.map((k) => (
          <View key={k}>
            <Field testID={`ads-style-${k}`} label={`${adStyleTextName(k, lang)} (${limits[k]})`} multiline={limits[k] > 150} maxLength={limits[k]} invalid={error?.field === k} value={texts[k] ?? ''} onChangeText={(v) => setTexts((x) => ({ ...x, [k]: v }))} />
            {error?.field === k ? <Text testID={`ads-error-${k}`} accessibilityRole="alert" variant="caption" style={{ color: colors.danger }}>{error.code === 'too_long' ? s.tooLong : errorText(error, lang)}</Text> : null}
          </View>
        ))}
        <Field testID="ads-style-hashtags" label={s.extraTags} maxLength={1200} value={texts.hashtags ?? ''} onChangeText={(v) => setTexts((x) => ({ ...x, hashtags: v }))} />
        {error && !AD_STYLE_TEXTS.includes(error.field as AdTextKey) ? <Text testID="ads-error" accessibilityRole="alert" style={{ color: colors.danger }}>{error.code === 'too_long' ? s.tooLong : errorText(error, lang)}</Text> : null}
        <Button testID="ads-save-style" label={s.saveBtn} onPress={save} />
      </View>
    </ScrollView>
  );
}

type Opacity = (typeof AD_OPACITIES)[number];
type LogoChoice = { position: AdLogoPosition; size: AdLogoSize; opacity: string };

function LogoTab() {
  const { colors } = useTheme();
  const lang = currentLang();
  const s = adt(lang);
  const nav = useNavigation<Nav>();
  const qc = useQueryClient();
  const token = useAuth((a) => a.token);
  const q = useQuery({ queryKey: ['adSettings'], queryFn: () => api.adSettings() });
  const [logo, setLogo] = useState<LogoChoice | null>(null);
  useEffect(() => {
    if (q.data && !logo) setLogo({ position: q.data.logo.position, size: q.data.logo.size, opacity: String(Math.round(q.data.logo.opacity * 100)) });
  }, [q.data, logo]);

  if (!q.data || !logo) {
    if (q.isError && !q.data) return <ErrorView message={errorText(q.error, lang)} retryLabel={t(lang, 'retry')} onRetry={() => q.refetch()} />;
    return <Loading kind="rows" label={t(lang, 'loading')} />;
  }
  // The owner adds or changes the logo here; everyone else is told who can.
  const owner = q.data.canUploadLogo === true;
  const upload = async () => {
    if (sampleStop()) return;
    const [file] = await pickPhotos(1);
    if (!file) return;
    try {
      await api.uploadLogo(file);
      toast(t(lang, 'notifSaved'));
      for (const key of ['adSettings', 'unitAd', 'app-settings', 'me']) qc.invalidateQueries({ queryKey: [key] });
    } catch (e) {
      toast(errorText(e, lang), true);
    }
  };
  if (!q.data.hasLogo) return <EmptyView icon="settings" title={s.noLogoTitle} hint={owner ? s.noLogoHint : s.logoOwnerOnly} actionLabel={owner ? s.addLogo : t(lang, 'awayBack')} onAction={owner ? upload : () => nav.goBack()} />;
  const version = q.data.logoVersion;
  const preview = `${API_BASE_URL}/api/v1/ads/logo-preview?${new URLSearchParams(version ? { ...logo, v: version } : logo).toString()}`;
  const save = async () => {
    try {
      await api.saveAdLogo({ position: logo.position, size: logo.size, opacity: Number(logo.opacity) });
      usage('ad_settings_save', true, undefined, { part: 'logo' });
      toast(s.savedOk);
      qc.invalidateQueries({ queryKey: ['unitAd'] });
      await qc.invalidateQueries({ queryKey: ['adSettings'] });
    } catch (e) {
      usage('ad_settings_save', false, undefined, { part: 'logo' });
      toast(errorText(e, lang), true);
    }
  };
  return (
    <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={styles.body}>
      <View style={[styles.info, { backgroundColor: colors.card }]}>
        <View style={styles.section}>
          <Text variant="caption" style={{ color: colors.muted }}>{s.position}</Text>
          <Chips<AdLogoPosition> testID="ads-logo-position" value={logo.position} options={AD_POSITIONS.map((p) => ({ value: p, label: adPositionName(p, lang) }))} onChange={(position) => setLogo({ ...logo, position })} />
        </View>
        <View style={styles.section}>
          <Text variant="caption" style={{ color: colors.muted }}>{s.size}</Text>
          <Chips<AdLogoSize> testID="ads-logo-size" value={logo.size} options={AD_SIZES.map((z) => ({ value: z, label: adSizeName(z, lang) }))} onChange={(size) => setLogo({ ...logo, size })} />
        </View>
        <View style={styles.section}>
          <Text variant="caption" style={{ color: colors.muted }}>{s.opacity}</Text>
          <Chips<Opacity> testID="ads-logo-opacity" value={(AD_OPACITIES as readonly string[]).includes(logo.opacity) ? (logo.opacity as Opacity) : ''} options={AD_OPACITIES.map((o) => ({ value: o, label: `${o}%` }))} onChange={(opacity) => setLogo({ ...logo, opacity })} />
        </View>
        <Image testID="ads-logo-preview" accessibilityLabel={s.preview} source={{ uri: preview, headers: token ? authHeaders(token) : undefined }} style={[styles.preview, { backgroundColor: colors.cardSubtle }]} resizeMode="contain" />
        <Button testID="ads-save-logo" label={s.saveBtn} onPress={save} />
        {owner ? <Button testID="ads-upload-logo" variant="secondary" label={s.changeLogo} onPress={upload} /> : null}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  pad: { padding: spacing.lg },
  head: { gap: spacing.md, marginBottom: spacing.md },
  rowCard: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.sm, padding: spacing.md },
  body: { flexGrow: 1, alignItems: 'center' },
  info: { flexGrow: 1, width: '100%', maxWidth: MAX_WIDTH, borderTopStartRadius: 24, borderTopEndRadius: 24, padding: spacing.lg, paddingBottom: spacing.xl, gap: spacing.lg },
  section: { gap: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 44 },
  arrow: { width: 44, height: 44, borderWidth: 1, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center' },
  dim: { opacity: 0.4 },
  banner: { padding: spacing.md, borderRadius: radius.md },
  preview: { width: '100%', aspectRatio: 1, borderRadius: radius.md },
});
