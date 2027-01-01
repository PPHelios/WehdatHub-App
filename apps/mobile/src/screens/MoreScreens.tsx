import React, { useState } from 'react';
import { dayText } from '../dates';
import { ScrollView, Share, StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { AppText as Text } from '../components/AppText';
import { BusySwitch } from '../components/BusySwitch';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigation, useRoute } from '@react-navigation/native';
import type { RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { api } from '../api';
import { meOptions, usageOptions } from '../queries';
import { UNLIMITED_UNITS, aiLimitsSchema, fxSchema } from '@wehdathub/shared';
import type { AiUsage, Lang, PlanAllowance } from '@wehdathub/shared';
import { planT } from '../planText';
import { unitWarnPct } from '../planState';
import { currentLang, useAuth } from '../auth';
import { SoloSubscriptionCard } from '../components/SoloSubscriptionCard';
import { Button } from '../components/Button';
import { Chips } from '../components/Chips';
import { Card } from '../components/Card';
import { PressableScale } from '../components/PressableScale';
import { ChoiceSheet } from '../components/Sheet';
import { Field } from '../components/Field';
import { UnitCodePicker } from '../components/UnitCodePicker';
import { GrowBar } from '../components/charts/BarBreakdown';
import { Icon } from '../components/Icon';
import { CopyButton } from '../components/CopyButton';
import { EmptyView, ErrorView, Loading } from '../components/StateViews';
import { Pager } from '../components/ProjectList';
import { useDebounced } from '../useDebounced';
import { errorText } from '../errors';
import { t } from '../i18n';
import { enter, layout } from '../motion';
import { RecordAnswer } from '../components/RecordAnswer';
import { isSoloWorkspace, useRightsState } from '../rights';
import { clientLang } from '../prefs';
import type { RootStackParams } from '../navigation';
import { sampleStop } from '../sample';
import { radius, spacing, useTheme } from '../theme';
import { toast, toastError } from '../components/Toast';

const str = (v: unknown) => (v === null || v === undefined ? '' : String(v));
const num = (v: unknown) => (v === null || v === undefined || v === '' ? '—' : Number(v).toLocaleString('en-US'));
/** "used / limit" kept in that order when the screen is right-to-left (an isolated left-to-right run, so Arabic does not flip it). */
export const ratioText = (used: unknown, limit: unknown) => `⁦${num(used)} / ${num(limit)}⁩`;
/** Fill {name} slots in a translated string. */
const fill = (s: string, v: Record<string, unknown>) => s.replace(/\{(\w+)\}/g, (_, k: string) => str(v[k]));

function Panel({ children, testID }: { children: React.ReactNode; testID?: string }) {
  return <Card variant="elevated" testID={testID} style={styles.panel}>{children}</Card>;
}

function Gate<T>({ q, children }: { q: { isPending: boolean; isError: boolean; error: unknown; data?: T; refetch: () => Promise<unknown> }; children: (d: T) => React.ReactElement }) {
  const lang = currentLang();
  if (q.isPending) return <Loading kind="cards" label={t(lang, 'loading')} />;
  if (!q.data) return <ErrorView message={errorText(q.error, lang)} retryLabel={t(lang, 'retry')} onRetry={async () => { await q.refetch(); }} />;
  return children(q.data);
}

const LIB_STATUS_AR: Record<string, string> = {
  'Off-Plan Launch': 'طرح جديد',
  'Active Handover': 'جاري التسليم',
  Delivering: 'تحت التسليم',
  'Under Construction': 'تحت الإنشاء',
};
const isAsciiHeavy = (s: string) => {
  const letters = s.replace(/[^A-Za-z\u0600-\u06FF]/g, '');
  if (!letters) return false;
  const latin = letters.replace(/[^A-Za-z]/g, '').length;
  return latin / letters.length > 0.6;
};

/** The shared project library: managers search published projects and copy one into their own. */
export function LibraryScreen() {
  const { colors } = useTheme();
  const lang = currentLang();
  const nav = useNavigation<NativeStackNavigationProp<RootStackParams>>();
  const qc = useQueryClient();
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [copyingId, setCopyingId] = useState<string | null>(null);
  const debouncedQ = useDebounced(q.trim(), 350);
  const query = useQuery({
    queryKey: ['library', debouncedQ, page],
    placeholderData: keepPreviousData,
    queryFn: () => api.library(debouncedQ || undefined, page),
  });
  const onSearchChange = (v: string) => { setQ(v); setPage(1); };
  const use = async (id: string) => {
    if (copyingId !== null) return;
    setCopyingId(id);
    try {
      const r = await api.useLibrary(id);
      await qc.invalidateQueries({ queryKey: ['library'] });
      nav.navigate('Project', { id: r.projectId, name: '' });
    } catch (e) {
      toast(errorText(e, lang), true);
    } finally {
      setCopyingId(null);
    }
  };
  return (
    <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={styles.pad} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
      <Text variant="bodySm" style={{ color: colors.muted }}>{t(lang, 'libIntro')}</Text>
      <Field label="" placeholder={t(lang, 'libSearch')} value={q} onChangeText={onSearchChange} testID="library-search" />
      <Gate q={query}>
        {(d) => (
          <View style={styles.gap}>
            {d.items.length === 0 ? (
              debouncedQ ? (
                <EmptyView
                  icon="book"
                  title={t(lang, 'libNoMatchTitle')}
                  hint={t(lang, 'libNoMatchHint')}
                  actionLabel={t(lang, 'libClearSearch')}
                  onAction={() => onSearchChange('')}
                />
              ) : (
                <EmptyView
                  icon="book"
                  title={t(lang, 'libEmptyTitle')}
                  hint={t(lang, 'libEmptyHint')}
                />
              )
            ) : (
              d.items.map((g, i) => {
                const id = str(g.id);
                const rawStatus = str(g.status);
                const status = lang === 'ar' ? (LIB_STATUS_AR[rawStatus] ?? rawStatus) : rawStatus;
                const meta = [
                  str(g.developer),
                  str(g.region),
                  str(g.unit_types),
                  g.area_acres ? `${str(g.area_acres)} ${t(lang, 'libFeddan')}` : '',
                ].filter(Boolean).join(' · ');
                const facts = str(g.facts);
                const imageUrl = str(g.image_url || g.cover_url);
                const metaLtr = lang === 'ar' && isAsciiHeavy(meta);
                const factsLtr = lang === 'ar' && isAsciiHeavy(facts);
                return (
                  <Animated.View key={id} entering={enter(Math.min(i, 8))} layout={layout}>
                    <Panel testID={`lib-${id}`}>
                      {imageUrl ? (
                        <View style={[styles.libPlaceholder, { backgroundColor: colors.primarySoft, borderColor: colors.border }]}>
                          <Icon name="building" size={28} color={colors.primaryInk} />
                        </View>
                      ) : (
                        <View style={[styles.libPlaceholder, { backgroundColor: colors.primarySoft, borderColor: colors.border }]}>
                          <Icon name="building" size={28} color={colors.primaryInk} />
                          <Text variant="caption" weight="bold" style={{ color: colors.primaryInk }} numberOfLines={1}>
                            {str(g.developer) || str(g.name)}
                          </Text>
                        </View>
                      )}
                      <View style={styles.libHead}>
                        <Text variant="body" weight="bold" style={[styles.flex, styles.shrink, { color: colors.text }]}>{str(g.name)}</Text>
                        {status ? (
                          <View style={[styles.libStatus, { backgroundColor: colors.primarySoft }]}>
                            <Text variant="caption" weight="bold" style={{ color: colors.primaryInk }}>{status}</Text>
                          </View>
                        ) : null}
                      </View>
                      {meta ? <Text variant="bodySm" style={{ color: colors.muted, ...(metaLtr ? { textAlign: 'left' as const, writingDirection: 'ltr' as const } : {}) }}>{meta}</Text> : null}
                      {facts ? <Text variant="bodySm" style={{ color: colors.text, ...(factsLtr ? { textAlign: 'left' as const, writingDirection: 'ltr' as const } : {}) }}>{facts}</Text> : null}
                      {g.used ? (
                        <Text variant="bodySm" weight="bold" style={{ color: colors.muted }}>{t(lang, 'mrHaveCopy')}</Text>
                      ) : (
                        <Button
                          testID={`lib-use-${id}`}
                          variant="secondary"
                          label={t(lang, 'mrCopyToMine')}
                          loading={copyingId === id}
                          disabled={copyingId !== null}
                          onPress={() => use(id)}
                        />
                      )}
                    </Panel>
                  </Animated.View>
                );
              })
            )}
            <Pager page={page} pages={d.pages} onPage={setPage} lang={lang} />
          </View>
        )}
      </Gate>
    </ScrollView>
  );
}

const ANSWER_KEY = { like: 'slLike', no: 'slNo', viewing: 'slViewing' } as const;
const REASON_KEY = { price: 'slPrice', installment: 'slInstallment', location: 'slLocation', size: 'slSize', delivery: 'slDelivery', other: 'slOther' } as const;

/** Pick 2-5 unit codes and get a comparison link to send a client. */
export function CompareScreen() {
  const { colors } = useTheme();
  const lang = currentLang();
  const qc = useQueryClient();
  const nav = useNavigation<NativeStackNavigationProp<RootStackParams>>();
  const recent = useQuery({ queryKey: ['recentComparisons'], queryFn: api.recentComparisons });
  const [stopHash, setStopHash] = useState<string | null>(null);
  const stop = async (hash: string) => {
    try {
      await api.revokeLink(hash);
      setUrl(null);
      await Promise.all([['recentComparisons'], ['sentLinks']].map((queryKey) => qc.invalidateQueries({ queryKey })));
      toast(t(lang, 'dlStopped'));
    } catch (e) { toast(errorText(e, lang), true); }
  };
  const params = useRoute<RouteProp<RootStackParams, 'Compare'>>().params;
  const focus = params?.focus;
  const [codes, setCodes] = useState(() => Array.from({ length: 5 }, (_, i) => params?.codes?.[i] ?? ''));
  const [url, setUrl] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const make = async () => {
    if (busy) return; // a second tap while the first is still going would make a second link
    setBusy(true); setMsg(null); setUrl(null);
    try { const r = await api.compare(codes.map((c) => c.trim()).filter(Boolean), clientLang(), params?.lead); setUrl(r.url); await Promise.all([['recentComparisons'], ['sentLinks']].map((queryKey) => qc.invalidateQueries({ queryKey }))); } catch (e) { setMsg(toastError(errorText(e, lang))); } finally { setBusy(false); }
  };
  return (
    <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={styles.pad} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" automaticallyAdjustKeyboardInsets>
      {!focus ? <>
        <Text style={{ color: colors.muted }}>{t(lang, 'slMax')}</Text>
        {codes.map((c, i) => <UnitCodePicker key={i} lang={lang} label={`${t(lang, 'mrCode')} ${i + 1}`} value={c} onChangeText={(v) => setCodes(codes.map((x, j) => (j === i ? v : x)))} testID={`compare-code-${i}`} />)}
        {msg ? <Text testID="compare-msg" style={{ color: colors.danger }}>{msg}</Text> : null}
        {url ? <View style={styles.row}><Text testID="compare-url" selectable style={[styles.flex, { color: colors.text }]}>{url}</Text><CopyButton testID="compare-copy" text={url} kind="compare_link" /></View> : null}
        {url ? <Button testID="compare-send" variant="secondary" label={t(lang, 'shareLink')} onPress={() => { if (!sampleStop()) Share.share({ message: url }).catch(() => {}); }} /> : null}
        <Button testID="compare-make" label={t(lang, 'mrMakeLink')} loading={busy} disabled={busy} onPress={make} />
      </> : null}
      <Gate q={recent}>
        {(d) => {
          const items = focus ? d.items.filter((link) => link.token_hash === focus) : d.items;
          return <Panel>
            <Text weight="bold">{focus ? t(lang, 'linksOpenComparison') : lang === 'ar' ? 'مقارناتك السابقة' : 'Your earlier comparisons'}</Text>
            {items.length ? items.map((link) => <View key={link.token_hash}>
              <View style={styles.row}>
                <Text style={styles.flex}>{link.codes.join(' · ')}{'\n'}{dayText(lang, link.created_at)} · {fill(t(lang, 'dlOpens'), { n: link.open_count })}</Text>
                <Button testID={`compare-stop-${link.token_hash}`} variant="secondary" label={t(lang, 'dlStop')} onPress={() => setStopHash(link.token_hash)} />
              </View>
              <Button testID={`compare-activity-${link.token_hash}`} variant="quiet" label={t(lang, 'linksViewActivity')} onPress={() => nav.navigate('SentLinks', { focus: `compare:${link.token_hash}` })} />
              {link.answers?.length ? <Text testID={`compare-answers-${link.token_hash}`} style={{ color: colors.muted }}>{link.answers.map((x) => `${x.code}: ${t(lang, ANSWER_KEY[x.answer])}${x.reason ? ` (${t(lang, REASON_KEY[x.reason])})` : ''}`).join('\n')}</Text> : null}
              <RecordAnswer id={link.token_hash} codes={link.codes} onSaved={() => { void qc.invalidateQueries({ queryKey: ['recentComparisons'] }); }} />
            </View>) : <Text>{t(lang, focus ? 'linksFocusMissing' : 'ixNone')}</Text>}
          </Panel>;
        }}
      </Gate>
      <ChoiceSheet ask={stopHash ? { title: t(lang, 'dlStopAsk'), actions: [{ label: t(lang, 'dlStop'), testID: 'compare-stop-confirm', variant: 'danger', onPress: () => { stop(stopHash); } }] } : null} onClose={() => setStopHash(null)} cancelLabel={t(lang, 'cancel')} />
    </ScrollView>
  );
}

type Allowance = PlanAllowance;

const SOURCE_LABEL: Record<string, [string, string]> = { pilot: ['تجريبي للشركاء (ببلاش)', 'Pilot (free)'], paid: ['مدفوعة', 'Paid'], trial: ['فترة تجربة', 'Trial'], free: ['مجانية', 'Free'], grace: ['فترة سماح', 'Grace period'], readonly: ['للقراءة بس', 'Read-only'], blocked: ['متوقفة', 'Stopped'] };

/** A used-of-limit bar: brand gold, accent from 80%, red at the limit. */
function Meter({ label, used, limit, testID }: { label: string; used: number; limit: number; testID?: string }) {
  const { colors } = useTheme();
  const pct = limit > 0 && limit < UNLIMITED_UNITS ? Math.min(100, Math.round((used / limit) * 100)) : 0;
  const fillColor = pct >= 100 ? colors.danger : pct >= 80 ? colors.accent : colors.primary;
  return (
    <View testID={testID} style={styles.meter}>
      <View style={styles.meterHead}>
        <Text weight="bold" style={{ color: colors.text }}>{label}</Text>
        <Text style={{ color: colors.muted }}>{limit >= UNLIMITED_UNITS ? `⁦${num(used)} / ${planT(currentLang(), 'unlimited')}⁩` : ratioText(used, limit)}</Text>
      </View>
      <View style={[styles.track, { backgroundColor: colors.border }]}>
        <GrowBar pct={pct} color={fillColor} />
      </View>
    </View>
  );
}

const cairoDate = (v: unknown) => (v ? new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo' }).format(new Date(String(v))) : '');
const daysLeftCairo = (v: unknown) => {
  if (!v) return null;
  const nowDay = new Date(`${cairoDate(new Date())}T00:00:00Z`).getTime();
  const endDay = new Date(`${cairoDate(v)}T00:00:00Z`).getTime();
  return Math.max(0, Math.round((endDay - nowDay) / 86400000));
};

const meters = (a: Allowance, lang: Lang, warn: string, muted: string, showAgencyCredits: boolean, showUnits: boolean, showSeats: boolean) => {
  const extraCredits = a.credits ? (Number(a.credits.bundles) || 0) + (Number(a.credits.grants) || 0) : 0;
  return (
  <>
    {showAgencyCredits && a.credits ? <>
      <Meter testID="meter-credits" label={t(lang, 'mrCredits')} used={a.credits.used} limit={a.credits.limit} />
      <Text style={{ color: muted }}>{num(Math.max(0, a.credits.limit - a.credits.used))} {t(lang, 'mrRemaining')}{extraCredits > 0 ? ` · ${fill(t(lang, 'planExtraCredits'), { n: num(extraCredits) })}` : ''}</Text>
    </> : null}
    {showSeats && a.seats ? <Meter testID="meter-seats" label={t(lang, 'mrUsers')} used={a.seats.used} limit={a.seats.limit} /> : null}
    {showUnits && a.units ? <>
      <Meter testID="meter-units" label={t(lang, 'mrUnitsMeter')} used={a.units.used} limit={a.units.limit} />
      {a.units.limit < UNLIMITED_UNITS ? <Text style={{ color: muted }}>{num(Math.max(0, a.units.limit - a.units.used))} {t(lang, 'mrRemaining')}</Text> : null}
    </> : null}
    {showUnits && unitWarnPct(a.units) !== null ? <Text testID="units-warning" weight="bold" style={{ color: warn }}>{planT(lang, 'unitsWarn', unitWarnPct(a.units)!)}</Text> : null}
  </>
  );
};

/** Plan is part of Usage now (one screen): the old Plan entry opens the same page. */
export function PlanScreen() {
  return <UsageScreen />;
}


/** This month's use: AI credits, the agency's message credits, and your own messages (the agency's for managers). */
/**
 * My AI use (read only; the settings are changed on the website). In the agency's per-person mode it says the person's own
 * limit and use; in the shared-pool mode just the use. Managers also see everyone's use and whether the owner lets them edit.
 */
export function AiUsageCard({ ai, ar, owner = false, onSaved }: { ai: AiUsage; ar: boolean; owner?: boolean; onSaved?: () => void }) {
  const { colors } = useTheme();
  const lang: Lang = ar === true ? 'ar' : 'en';
  const own = ai.mine;
  return (
    <Panel testID="usage-ai">
      <Text variant="body" weight="bold" style={{ color: colors.text }}>{t(lang, 'mrMyAiUse')}</Text>
      {ai.mode === 'per_user' && own.allowance != null ? (
        <>
          <Text testID="ai-own-limit" weight="bold" style={{ color: colors.text }}>
            {fill(t(lang, 'mrAiOwnLimit'), { n: num(own.allowance), u: num(own.used) })}
          </Text>
          <Meter testID="meter-ai-own" label={t(lang, 'mrMyLimit')} used={own.used} limit={own.allowance} />
          {own.remaining != null ? <Text style={{ color: colors.muted }}>{num(own.remaining)} {t(lang, 'mrRemaining')}</Text> : null}
        </>
      ) : ai.mode === 'per_user' ? (
        <Text testID="ai-own-none" style={{ color: colors.muted }}>{fill(t(lang, 'mrAiNoLimit'), { u: num(own.used) })}</Text>
      ) : (
        <Text testID="ai-own-pool" style={[styles.note, { color: colors.text, backgroundColor: colors.bg }]}>{fill(t(lang, 'mrAiPool'), { u: num(own.used) })}</Text>
      )}
      {ai.people ? (
        <View testID="ai-people" style={styles.people}>
          {[...ai.people].sort((x, y) => y.used - x.used).map((p) => {
            const cap = p.allowance ?? Math.max(1, ...ai.people!.map((q) => q.used));
            const pct = cap > 0 ? Math.min(100, Math.round((p.used / cap) * 100)) : 0;
            return (
              <View key={p.id} style={styles.personRow}>
                <View style={[styles.personDot, { backgroundColor: colors.primary }]}>
                  <Text weight="bold" style={{ color: colors.onPrimary }}>{(p.name.trim()[0] || '?').toUpperCase()}</Text>
                </View>
                <View style={styles.personCopy}>
                  <View style={styles.meterHead}>
                    <Text numberOfLines={1} weight="bold" style={[styles.shrink, { color: colors.text }]}>{p.name}</Text>
                    <Text style={{ color: colors.muted }}>{p.allowance != null ? ratioText(p.used, p.allowance) : num(p.used)}</Text>
                  </View>
                  <View style={[styles.thin, { backgroundColor: colors.border, overflow: 'hidden' }]}>
                    <GrowBar pct={pct} color={p.allowance != null && p.used >= p.allowance ? colors.danger : colors.primary} />
                  </View>
                </View>
              </View>
            );
          })}
          {ai.canEdit ? <AiLimitsEditor ai={ai} lang={lang} owner={owner} onSaved={onSaved} /> : (
            <View style={[styles.infoBox, { backgroundColor: colors.bg }]}>
              <Icon name="help" size={18} color={colors.muted} />
              <Text style={[styles.flex, { color: colors.muted }]}>{t(lang, 'mrManagersNotAllowed')}</Text>
            </View>
          )}
        </View>
      ) : null}
    </Panel>
  );
}

/** Owner (or a manager the owner allowed): pick the mode, the usual limit and each person's own limit; the owner also lets managers do this. */
function AiLimitsEditor({ ai, lang, owner, onSaved }: { ai: AiUsage; lang: Lang; owner: boolean; onSaved?: () => void }) {
  const { colors } = useTheme();
  const [mode, setMode] = useState(ai.mode);
  const [def, setDef] = useState(str(ai.defaultCredits));
  const [over, setOver] = useState<Record<string, string>>(() => Object.fromEntries((ai.people ?? []).map((p) => [p.id, str(p.override)])));
  const [bad, setBad] = useState(false);
  const [busy, setBusy] = useState(false);
  const save = async () => {
    const body = { mode, defaultCredits: def, overrides: over };
    if (busy) return;
    if (!aiLimitsSchema.safeParse(body).success) { setBad(true); return; }
    setBad(false); setBusy(true);
    try { await api.saveAiLimits(body); toast(t(lang, 'saved')); onSaved?.(); } catch (e) { toast(errorText(e, lang, 'server'), true); } finally { setBusy(false); }
  };
  const allow = async (v: boolean) => {
    try { await api.setManagersCanEditAi(v); onSaved?.(); } catch (e) { toast(errorText(e, lang, 'server'), true); }
  };
  return (
    <View testID="ai-editor" style={styles.people}>
      <Chips testID="ai-mode" value={mode} onChange={setMode} options={[{ value: 'pool' as const, label: t(lang, 'aiModePool') }, { value: 'per_user' as const, label: t(lang, 'aiModePer') }]} />
      {mode === 'per_user' ? <>
        <Field testID="ai-default" label={t(lang, 'aiDefaultLimit')} value={def} onChangeText={setDef} keyboardType="number-pad" />
        {(ai.people ?? []).map((p) => <Field key={p.id} testID={`ai-over-${p.id}`} label={p.name} placeholder={t(lang, 'aiLimitBlank')} value={over[p.id] ?? ''} onChangeText={(v) => setOver({ ...over, [p.id]: v })} keyboardType="number-pad" />)}
      </> : null}
      {bad ? <Text testID="ai-bad" style={{ color: colors.danger }}>{t(lang, 'fxBad')}</Text> : null}
      <Button testID="ai-save" label={t(lang, 'save')} loading={busy} onPress={save} />
      {owner ? <View style={styles.row}>
        <Text style={styles.flex}>{t(lang, 'aiManagersCan')}</Text>
        <BusySwitch testID="sw-managers-ai" value={ai.managerCanEdit} onValueChange={allow} />
      </View> : null}
    </View>
  );
}

/** Exchange rates (managers): USD, EUR and an optional third currency; says which currencies the units use that have no rate. */
export function FxRatesScreen({ embedded = false }: { embedded?: boolean }) {
  const { colors } = useTheme();
  const lang = currentLang();
  const query = useQuery({ queryKey: ['fx'], queryFn: () => api.fx() });
  return (
    <Gate q={query}>
      {(d) => {
        const form = <FxForm data={d} lang={lang} onSaved={() => { query.refetch(); }} />;
        return embedded ? form : <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={styles.pad} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" automaticallyAdjustKeyboardInsets>{form}</ScrollView>;
      }}
    </Gate>
  );
}

function FxForm({ data, lang, onSaved }: { data: { rates: Record<string, string | null>; missing: string[] }; lang: Lang; onSaved: () => void }) {
  const { colors } = useTheme();
  const [f, setF] = useState({ USD: str(data.rates.USD), EUR: str(data.rates.EUR), referenceCurrency: '', referenceRate: '' });
  const [bad, setBad] = useState(false);
  const [busy, setBusy] = useState(false);
  const save = async () => {
    if (busy) return;
    const r = fxSchema.safeParse(f);
    if (!r.success) { setBad(true); return; }
    setBad(false); setBusy(true);
    try { await api.saveFx(r.data); toast(t(lang, 'saved')); onSaved(); } catch (e) { toast(errorText(e, lang, 'server'), true); } finally { setBusy(false); }
  };
  return (
    <Panel testID="fx-form">
      {data.missing.length ? <Text testID="fx-missing" style={{ color: colors.warn }}>{fill(t(lang, 'fxMissing'), { c: data.missing.join(', ') })}</Text> : null}
      <Field testID="fx-usd" label={t(lang, 'fxUsd')} value={f.USD} onChangeText={(v) => setF({ ...f, USD: v })} keyboardType="decimal-pad" />
      <Field testID="fx-eur" label={t(lang, 'fxEur')} value={f.EUR} onChangeText={(v) => setF({ ...f, EUR: v })} keyboardType="decimal-pad" />
      <Field testID="fx-ref-cur" label={t(lang, 'fxOther')} value={f.referenceCurrency} onChangeText={(v) => setF({ ...f, referenceCurrency: v })} autoCapitalize="characters" maxLength={3} />
      <Field testID="fx-ref-rate" label={t(lang, 'fxOtherRate')} value={f.referenceRate} onChangeText={(v) => setF({ ...f, referenceRate: v })} keyboardType="decimal-pad" />
      {bad ? <Text testID="fx-bad" style={{ color: colors.danger }}>{t(lang, 'fxBad')}</Text> : null}
      <Button testID="fx-save" label={t(lang, 'save')} loading={busy} onPress={save} />
    </Panel>
  );
}

function BillingPermissionsCard({ renew, credits, lang, onSaved }: { renew: boolean; credits: boolean; lang: Lang; onSaved: () => void }) {
  const { colors } = useTheme();
  const [busy, setBusy] = useState(false);
  const save = async (next: Partial<{ managerCanRenewPlan: boolean; managerCanBuyCredits: boolean }>) => {
    setBusy(true);
    try {
      await api.updateBillingPermissions(next);
      toast(t(lang, 'saved'));
      onSaved();
    } catch (e) {
      toast(errorText(e, lang, 'server'), true);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Panel testID="billing-permissions">
      <Text variant="body" weight="bold" style={{ color: colors.text }}>{t(lang, 'billingPermsTitle')}</Text>
      <Text style={{ color: colors.muted }}>{t(lang, 'billingPermsHint')}</Text>
      <Text variant="caption" style={{ color: colors.muted }}>
        {lang === 'ar'
          ? 'المديرين دايماً بيشوفوا استهلاك الباقة والرصيد؛ الاختيارين دول للدفع والتجديد بس.'
          : 'Managers always see plan usage and credits; these two switches control payments and renewals only.'}
      </Text>
      <View style={styles.row}>
        <Text style={[styles.flex, { color: colors.text }]}>{t(lang, 'billingRenewPlan')}</Text>
        <BusySwitch testID="sw-billing-renew" disabled={busy} value={renew} onValueChange={(v) => { save({ managerCanRenewPlan: v }); }} />
      </View>
      <View style={styles.row}>
        <Text style={[styles.flex, { color: colors.text }]}>{t(lang, 'billingBuyCredits')}</Text>
        <BusySwitch testID="sw-billing-credits" disabled={busy} value={credits} onValueChange={(v) => { save({ managerCanBuyCredits: v }); }} />
      </View>
    </Panel>
  );
}

function CreditCostsCard({ actions, lang }: { actions: { action: string; label_ar: string; label_en: string; credits: number }[]; lang: Lang }) {
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  const ar = lang === 'ar';
  return (
    <Panel testID="usage-credit-costs">
      <PressableScale
        testID="usage-credit-costs-toggle"
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen((v) => !v)}
        style={styles.row}
      >
        <Text variant="body" weight="bold" style={{ color: colors.text }}>
          {t(lang, 'creditCostsTitle')}
        </Text>
        <Icon name={open ? 'chevron-up' : 'chevron-down'} size={18} color={colors.muted} />
      </PressableScale>
      {open ? (
        <View style={styles.gap}>
          {actions.map((a) => (
            <View key={a.action} testID={`credit-cost-${a.action}`} style={[styles.row, styles.sep, { borderTopColor: colors.border }]}>
              <Text style={[styles.shrink, { color: colors.text }]}>{ar ? a.label_ar : a.label_en}</Text>
              <Text weight="bold" style={{ color: colors.text }}>
                {num(a.credits)} {t(lang, a.credits === 1 ? 'creditUnitOne' : 'creditUnitMany')}
              </Text>
            </View>
          ))}
        </View>
      ) : null}
    </Panel>
  );
}

/** My usage and limits. Managers and the owner also see the agency's plan (name, source, until). No prices or payment here: paying is on the website only (store rules). */
export function UsageScreen() {
  const { colors } = useTheme();
  const lang = currentLang();
  const li = lang === 'ar' ? 0 : 1;
  const { rights, workspace } = useRightsState();
  const own = useAuth((s) => s.own);
  const meQ = useQuery({ ...meOptions(), enabled: rights.agencyOwner && !own });
  const agencyId = meQ.data?.agency?.id ?? '';
  const isSolo = isSoloWorkspace(workspace);
  const qc = useQueryClient();
  const query = useQuery(usageOptions());
  const planQ = useQuery({ queryKey: ['plan'], queryFn: () => api.plan(), enabled: rights.manager || rights.agencyOwner });
  return (
    <Gate q={query}>
      {(d) => {
        const plan = planQ.data;
        const pa = plan?.allowance as Allowance | undefined;
        const effAllowance = (pa ?? d.allowance) as PlanAllowance;
        const src = pa ? SOURCE_LABEL[pa.source ?? ''] : undefined;
        const showSoloCard = Boolean(
          rights.agencyOwner &&
          !own &&
          agencyId &&
          (effAllowance.store ? effAllowance.store.eligible || effAllowance.store.webPaidActive || effAllowance.store.provider !== null : isSolo),
        );
        return (
          <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={styles.pad}>
            {pa ? (
              <Panel testID="plan-allowance">
                <Text variant="body" weight="bold" style={{ color: colors.text }}>{pa.plan?.name ? pa.plan.name[li] : ''}</Text>
                {src ? <Text style={{ color: colors.muted }}>{src[li]}{pa.until ? ` · ${t(lang, 'mrUntil')} ${cairoDate(pa.until)} (${fill(t(lang, 'planDaysLeft'), { d: num(daysLeftCairo(pa.until)) })})` : ''}</Text> : null}
                {pa.source === 'trial' ? (
                  <Text testID="plan-trial-copy" style={{ color: colors.muted }}>
                    {fill(t(lang, pa.plan.seats === 1 ? 'mrTrialOne' : 'mrTrial'), { s: num(pa.plan.seats), u: num(pa.plan.units), c: num(pa.plan.credits) })}
                  </Text>
                ) : null}
              </Panel>
            ) : planQ.isError && (rights.manager || rights.agencyOwner) ? (
              <Panel testID="plan-error">
                <Text style={{ color: colors.muted }}>{t(lang, 'planLoadFailed')}</Text>
                <Button testID="plan-retry" variant="secondary" label={t(lang, 'retry')} onPress={() => { planQ.refetch(); }} />
              </Panel>
            ) : null}
            <Panel testID="usage-credits">
              {meters(d.allowance, lang, colors.warn, colors.muted, rights.manager || rights.agencyOwner, rights.manager || rights.agencyOwner || isSolo, !isSolo)}
            </Panel>
            {d.creditActions?.length ? <CreditCostsCard actions={d.creditActions} lang={lang} /> : null}
            {showSoloCard ? (
              <SoloSubscriptionCard allowance={effAllowance} agencyId={agencyId} />
            ) : (rights.manager || rights.agencyOwner) && !isSolo ? (
              <Panel testID="plan-org-note">
                <Text style={{ color: colors.muted }}>{planT(lang, 'orgManaged')}</Text>
              </Panel>
            ) : null}
            {d.ai && !isSolo ? <AiUsageCard ai={d.ai} ar={lang === 'ar'} owner={rights.agencyOwner} onSaved={() => { qc.invalidateQueries({ queryKey: ['usage'] }); }} /> : null}
            {rights.agencyOwner && !isSolo && plan ? (
              <BillingPermissionsCard
                renew={Boolean(plan.managerCanRenewPlan)}
                credits={Boolean(plan.managerCanBuyCredits)}
                lang={lang}
                onSaved={() => { qc.invalidateQueries({ queryKey: ['plan'] }); }}
              />
            ) : null}
          </ScrollView>
        );
      }}
    </Gate>
  );
}

const styles = StyleSheet.create({
  meter: { gap: spacing.xs },
  meterHead: { flexDirection: 'row', justifyContent: 'space-between' },
  track: { height: 8, borderRadius: 4, overflow: 'hidden' },
  thin: { height: 6, borderRadius: 3 },
  pad: { padding: spacing.lg, gap: spacing.md },
  gap: { gap: spacing.sm },
  sep: { borderTopWidth: 1, paddingTop: spacing.xs },
  row: { flexDirection: 'row', gap: spacing.md, alignItems: 'center', justifyContent: 'space-between' },
  panel: { padding: spacing.md, gap: spacing.xs },
  libPlaceholder: { height: 96, borderRadius: radius.sm, borderWidth: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.xs, marginBottom: spacing.xs, paddingHorizontal: spacing.md },
  libHead: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: spacing.sm },
  libStatus: { paddingHorizontal: spacing.sm, paddingVertical: 2, borderRadius: radius.sm, alignSelf: 'flex-start' },
  flex: { flex: 1 },
  shrink: { flexShrink: 1 },
  note: { padding: spacing.md, borderRadius: radius.sm, overflow: 'hidden' },
  people: { gap: spacing.sm, marginTop: spacing.xs },
  personRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  personDot: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  personCopy: { flex: 1, gap: 4 },
  infoBox: { flexDirection: 'row', gap: spacing.sm, padding: spacing.md, borderRadius: radius.sm, marginTop: spacing.xs },
});
