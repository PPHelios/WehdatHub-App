import React, { useMemo, useState } from 'react';
import { PressableScale } from '../components/PressableScale';
import { dayText } from '../dates';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useQuery, useQueryClient, keepPreviousData } from '@tanstack/react-query';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { AssistantCard, CampaignDetail, CampaignInput, CampaignInsight, CampaignReport, CampaignVerdict, Lang } from '@wehdathub/shared';
import { api } from '../api';
import { currentLang } from '../auth';
import { AppText as Text } from '../components/AppText';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { Chip } from '../components/Chip';
import { Chips } from '../components/Chips';
import { DateField } from '../components/DayPicker';
import { Field } from '../components/Field';
import { KpiTile, UrgencyBadge, type BadgeTone } from '../components/SectionCard';
import { ChoiceSheet, type ChoiceAsk } from '../components/Sheet';
import { ErrorView, Loading } from '../components/StateViews';
import { BarBreakdown } from '../components/charts/BarBreakdown';
import { Share } from '../components/charts/Share';
import { Trend } from '../components/charts/Trend';
import { toast, toastError } from '../components/Toast';
import { errorText } from '../errors';
import { t } from '../i18n';
import type { RootStackParams } from '../navigation';
import { sourceLabel } from '../sourceLabel';
import { spacing, useTheme } from '../theme';

const num = (v: unknown) => (v === null || v === undefined || v === '' ? '—' : Number(v).toLocaleString('en-US'));
const money = (v: number | null | undefined, lang: Lang) => (v === null || v === undefined ? '—' : `${num(v)} ${t(lang, 'egp')}`);
const cairoDay = (d = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
const shiftDay = (ymd: string, by: number) => new Date(Date.parse(`${ymd}T00:00:00Z`) + by * 86400000).toISOString().slice(0, 10);
const isYmd = (s: string) => /^\d{4}-\d\d-\d\d$/.test(s) && new Date(`${s}T00:00:00Z`).toISOString().slice(0, 10) === s;

type Period = '7' | '30' | '90' | 'month' | 'custom';
/** The Cairo day range of a period chip. */
export function periodRange(period: Exclude<Period, 'custom'>, today = cairoDay()): { from: string; to: string } {
  if (period === 'month') return { from: `${today.slice(0, 7)}-01`, to: today };
  return { from: shiftDay(today, -(Number(period) - 1)), to: today };
}

const VERDICT: Record<CampaignVerdict, { key: 'cp_vScale' | 'cp_vKeep' | 'cp_vWatch' | 'cp_vStop' | 'cp_vNew'; tone: BadgeTone }> = {
  scale: { key: 'cp_vScale', tone: 'ok' }, keep: { key: 'cp_vKeep', tone: 'neutral' }, watch: { key: 'cp_vWatch', tone: 'warn' }, stop: { key: 'cp_vStop', tone: 'critical' }, new: { key: 'cp_vNew', tone: 'neutral' },
};
export const verdictBadge = (v: CampaignVerdict, lang: Lang) => <UrgencyBadge testID={`verdict-${v}`} tone={VERDICT[v].tone} label={t(lang, VERDICT[v].key)} />;

const fill = (s: string, vars: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_m, k: string) => String(vars[k] ?? ''));
/** One plain sentence per insight code. */
export function insightText(i: CampaignInsight, lang: Lang): string {
  if (i.kind === 'no_leads') return fill(t(lang, 'cp_iNoLeads'), { name: i.name, spend: money(i.spend, lang) });
  if (i.kind === 'platform_gap') return fill(t(lang, 'cp_iGap'), { dear: sourceLabel(i.dear, lang), cheap: sourceLabel(i.cheap, lang), ratio: i.ratio });
  if (i.kind === 'spend_vs_leads') return fill(t(lang, 'cp_iSkew'), { platform: sourceLabel(i.platform, lang), spend: i.spendShare, leads: i.leadShare });
  return fill(t(lang, 'cp_iNoCampaign'), { share: i.share });
}

/** Percent change against the previous period; null when there is nothing to compare. */
const pct = (cur: number | null, prev: number | null) => (cur === null || prev === null || !prev ? null : Math.round(((cur - prev) / prev) * 100));
const hint = (cur: number | null, prev: number | null) => { const p = pct(cur, prev); return p === null ? undefined : `${p > 0 ? '+' : ''}${p}%`; };
/** KPI tone from the change: "up is good" for leads and deals, "down is good" for costs. */
const tone = (cur: number | null, prev: number | null, good: 'up' | 'down'): BadgeTone => { const p = pct(cur, prev); return !p ? 'neutral' : (p > 0) === (good === 'up') ? 'ok' : 'critical'; };

function trendCard(title: string, points: { label: string; value: number }[], cur: number, prev: number, lang: Lang): AssistantCard {
  const p = pct(cur, prev);
  return {
    kind: 'trend', title, points, direction: p === null || Math.abs(p) < 5 ? 'flat' : p > 0 ? 'rising' : 'falling',
    directionLabel: p === null ? '' : lang === 'ar' ? 'عن الفترة اللي قبلها' : 'vs previous period', changePct: p, summary: `${title}: ${points.map((x) => `${x.label} ${num(x.value)}`).join(', ')}`,
  };
}

function Insights({ list, lang }: { list: CampaignInsight[]; lang: Lang }) {
  const { colors } = useTheme();
  if (!list.length) return null;
  return (
    <Card variant="elevated" style={styles.gap} testID="campaign-insights">
      <Text weight="bold" style={{ color: colors.text }}>{t(lang, 'cp_worth')}</Text>
      {list.map((i) => <Text key={i.kind + JSON.stringify(i)} testID={`insight-${i.kind}`} style={{ color: colors.text }}>• {insightText(i, lang)}</Text>)}
    </Card>
  );
}

function Charts({ r, lang }: { r: CampaignReport; lang: Lang }) {
  const { colors } = useTheme();
  const bucket = (k: string) => (/^\d{4}-\d\d$/.test(k) ? k : k.slice(5));
  const pts = (key: 'spend' | 'leads') => r.series.map((b) => ({ label: bucket(b.key), value: b[key] }));
  const parts = (key: 'spend' | 'leads', title: string): AssistantCard | null => {
    const rows = r.byPlatform.filter((p) => p[key] > 0);
    const total = rows.reduce((a, p) => a + p[key], 0);
    return rows.length < 2 ? null : { kind: 'share', title, total, summary: title, parts: rows.map((p) => ({ key: p.platform, label: sourceLabel(p.platform, lang), value: p[key], pct: Math.round((p[key] / total) * 100) })) };
  };
  const spendShare = parts('spend', t(lang, 'cp_moneyWent'));
  const leadShare = parts('leads', t(lang, 'cp_leadsFrom'));
  const cpl = r.byPlatform.filter((p) => p.perLead).sort((a, b) => (a.perLead ?? 0) - (b.perLead ?? 0));
  const show = (c: AssistantCard | null) => (c && c.kind === 'share' ? <Share card={c} num={num} /> : null);
  return (
    <>
      {r.series.length >= 2 ? (
        <>
          <Trend card={trendCard(t(lang, 'cp_timeSpend'), pts('spend'), r.totals.spend, r.previous.totals.spend, lang) as Extract<AssistantCard, { kind: 'trend' }>} />
          <Trend card={trendCard(t(lang, 'cp_timeLeads'), pts('leads'), r.totals.leads, r.previous.totals.leads, lang) as Extract<AssistantCard, { kind: 'trend' }>} />
        </>
      ) : null}
      {r.byPlatform.length ? <Text accessibilityRole="header" weight="bold" style={{ color: colors.text }}>{t(lang, 'cp_byPlatform')}</Text> : null}
      {!spendShare && !leadShare && cpl.length < 2 ? r.byPlatform.map(p => (
        <Card key={p.platform} testID="platform-summary" style={styles.gap}>
          <Text weight="bold" style={{ color: colors.text }}>{sourceLabel(p.platform, lang)}</Text>
          <Text style={{ color: colors.text }}>{money(p.spend, lang)} · {p.leads} {t(lang, 'cp_leads')} · {p.deals} {t(lang, 'cp_deals')}</Text>
        </Card>
      )) : null}
      {show(spendShare)}
      {show(leadShare)}
      {cpl.length >= 2 ? (
        <BarBreakdown num={num} card={{ kind: 'bar_breakdown', title: t(lang, 'cp_cplByPlatform'), rows: cpl.map((p) => ({ key: p.platform, label: sourceLabel(p.platform, lang), count: p.perLead ?? 0, valueLabel: money(p.perLead, lang) })) }} />
      ) : null}
    </>
  );
}

/** Campaigns: filters, KPIs with change vs the previous period, charts, ranked campaign list (managers). */
export function CampaignsScreen() {
  const { colors } = useTheme();
  const lang = currentLang();
  const nav = useNavigation<NativeStackNavigationProp<RootStackParams>>();
  const [period, setPeriod] = useState<Period>('30');
  const [platforms, setPlatforms] = useState<string[]>([]);
  const [campaignIds, setCampaignIds] = useState<string[]>([]);
  const [showPicks, setShowPicks] = useState(false);
  const [custom, setCustom] = useState(() => periodRange('30'));
  const range = useMemo(() => (period === 'custom' ? custom : periodRange(period)), [period, custom]);
  const q = useQuery({
    queryKey: ['campaigns', 'report', range.from, range.to, platforms, campaignIds], placeholderData: keepPreviousData,
    queryFn: () => api.campaignReport({ ...range, platforms, campaignIds }),
  });
  const all = useQuery({ queryKey: ['campaigns', 'list'], queryFn: () => api.campaigns() });
  const toggle = (list: string[], v: string) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  const periods: { value: Period; label: string }[] = [{ value: '7', label: t(lang, 'cp_7') }, { value: '30', label: t(lang, 'cp_30') }, { value: '90', label: t(lang, 'cp_90') }, { value: 'month', label: t(lang, 'cp_month') }, { value: 'custom', label: t(lang, 'cp_custom') }];
  if (q.isPending) return <Loading kind="cards" label={t(lang, 'loading')} />;
  if (q.isError || !q.data) return <ErrorView message={errorText(q.error, lang)} retryLabel={t(lang, 'retry')} onRetry={async () => { if (platforms.length || campaignIds.length) { setPlatforms([]); setCampaignIds([]); } else await q.refetch(); }} />;
  const r = q.data;
  const tt = r.totals, pv = r.previous.totals;
  const empty = !r.campaigns.length && !tt.leads;
  return (
    <ScrollView testID="campaigns-screen" style={{ backgroundColor: colors.bg }} contentContainerStyle={styles.pad}>
      <Button testID="campaign-new" icon="plus" label={t(lang, 'cp_new')} onPress={() => nav.navigate('CampaignDetail', {})} />
      <Insights list={r.insights} lang={lang} />
      <Chips<Period> testID="campaign-period" options={periods} value={period} onChange={setPeriod} />
      {period === 'custom' ? (
        <View style={styles.pair}>
          <View style={styles.half}><DateField lang={lang} label={t(lang, 'cp_from')} value={custom.from} max={custom.to} onChange={(from) => setCustom((c) => ({ ...c, from }))} testID="campaign-range-from" /></View>
          <View style={styles.half}><DateField lang={lang} label={t(lang, 'cp_to')} value={custom.to} min={custom.from} max={cairoDay()} onChange={(to) => setCustom((c) => ({ ...c, to }))} testID="campaign-range-to" /></View>
        </View>
      ) : null}
      <View style={styles.wrap}>
        {r.platforms.map((p) => <Chip key={p} testID={`platform-${p}`} label={sourceLabel(p, lang)} selected={platforms.includes(p)} appearance="filter" onPress={() => setPlatforms((l) => toggle(l, p))} />)}
      </View>
      {all.data?.items.length ? (
        <>
          <PressableScale soft testID="campaign-picks-toggle" accessibilityRole="button" onPress={() => setShowPicks((s) => !s)}>
            <Text weight="bold" style={{ color: colors.primaryInk }}>{showPicks ? '▾' : '▸'} {t(lang, 'cp_specific')}{campaignIds.length ? ` (${campaignIds.length})` : ''}</Text>
          </PressableScale>
          {showPicks ? <View style={styles.wrap}>{all.data.items.map((c) => <Chip key={c.id} testID={`pick-${c.id}`} label={c.name} selected={campaignIds.includes(c.id)} appearance="filter" onPress={() => setCampaignIds((l) => toggle(l, c.id))} />)}</View> : null}
        </>
      ) : null}
      <View style={styles.kpis}>
        <KpiTile testID="kpi-spend" label={t(lang, 'cp_spend')} value={money(tt.spend, lang)} hint={hint(tt.spend, pv.spend)} />
        <KpiTile testID="kpi-leads" label={t(lang, 'cp_leads')} value={num(tt.leads)} hint={hint(tt.leads, pv.leads)} tone={tone(tt.leads, pv.leads, 'up')} keepZero />
        <KpiTile testID="kpi-cpl" label={t(lang, 'cp_perLead')} value={money(tt.perLead, lang)} hint={hint(tt.perLead, pv.perLead)} tone={tone(tt.perLead, pv.perLead, 'down')} />
        {tt.showings !== undefined ? <>
          <KpiTile testID="kpi-showings" label={t(lang, 'cp_showings')} value={num(tt.showings)} hint={hint(tt.showings, pv.showings ?? 0)} tone={tone(tt.showings, pv.showings ?? 0, 'up')} keepZero />
          <KpiTile testID="kpi-cps" label={t(lang, 'cp_perShowing')} value={money(tt.perShowing ?? null, lang)} hint={hint(tt.perShowing ?? null, pv.perShowing ?? null)} tone={tone(tt.perShowing ?? null, pv.perShowing ?? null, 'down')} />
        </> : null}
        <KpiTile testID="kpi-deals" label={t(lang, 'cp_deals')} value={num(tt.deals)} hint={hint(tt.deals, pv.deals)} tone={tone(tt.deals, pv.deals, 'up')} keepZero />
        <KpiTile testID="kpi-cpd" label={t(lang, 'cp_perDeal')} value={money(tt.perDeal, lang)} hint={hint(tt.perDeal, pv.perDeal)} tone={tone(tt.perDeal, pv.perDeal, 'down')} />
      </View>
      {empty ? <Text testID="campaign-empty" style={{ color: colors.muted }}>{t(lang, 'cp_empty')}</Text> : <Charts r={r} lang={lang} />}
      {r.noCampaign.leads ? <Text testID="campaign-nocampaign" style={{ color: colors.muted }}>{r.noCampaign.leads} {t(lang, 'cp_noCampaign')} ({r.noCampaignShare}%)</Text> : null}
      {r.noCampaign.showings ? <Text testID="showings-nocampaign" style={{ color: colors.muted }}>{r.noCampaign.showings} {t(lang, 'cp_showingsNoCampaign')}</Text> : null}
      {r.campaigns.map((c) => (
        <PressableScale soft key={c.id} testID={`campaign-${c.id}`} accessibilityRole="button" onPress={() => nav.navigate('CampaignDetail', { id: c.id })}>
          <Card variant="elevated" style={styles.gap}>
            <View style={styles.between}>
              <Text weight="bold" style={[styles.grow, { color: colors.text }]}>{c.name}</Text>
              {verdictBadge(c.verdict, lang)}
            </View>
            <Text style={{ color: colors.muted }}>{sourceLabel(c.platform, lang)} · {dayText(lang, c.startDate)} → {c.endDate ? dayText(lang, c.endDate) : '…'}</Text>
            <Text style={{ color: colors.text }}>{money(c.spend, lang)} · {c.leads} {t(lang, 'cp_leads')} · {c.deals} {t(lang, 'cp_deals')}</Text>
            <Text style={{ color: colors.muted }}>{t(lang, 'cp_perLead')} {money(c.perLead, lang)} · {t(lang, 'cp_perDeal')} {money(c.perDeal, lang)}</Text>
            {c.showings !== undefined ? <Text style={{ color: colors.muted }}>{c.showings} {t(lang, 'cp_showings')} · {t(lang, 'cp_perShowing')} {money(c.perShowing ?? null, lang)}</Text> : null}
          </Card>
        </PressableScale>
      ))}
      <Text variant="caption" style={{ color: colors.muted }}>{t(lang, 'cp_note1')}</Text>
    </ScrollView>
  );
}

const ERR: Record<string, 'cp_eName' | 'cp_ePlatform' | 'cp_eStart' | 'cp_eEnd' | 'cp_eCost'> = { name: 'cp_eName', platform: 'cp_ePlatform', start_date: 'cp_eStart', end_date: 'cp_eEnd', cost: 'cp_eCost' };

/** Check the form before sending: the same rules the server applies. */
export function campaignFormError(f: { name: string; platform: string; startDate: string; endDate: string; cost: string }): keyof typeof ERR | null {
  if (!f.name.trim() || f.name.trim().length > 80) return 'name';
  if (!f.platform) return 'platform';
  if (!isYmd(f.startDate.trim())) return 'start_date';
  if (!isYmd(f.endDate.trim()) || f.endDate.trim() < f.startDate.trim()) return 'end_date';
  if (!/^\d{1,12}$/.test(f.cost.replace(/[,\s٬]/g, ''))) return 'cost';
  return null;
}

/** One campaign: add (no id) or numbers, edit, latest leads and delete (managers). */
export function CampaignDetailScreen() {
  const lang = currentLang();
  const qc = useQueryClient();
  const nav = useNavigation<NativeStackNavigationProp<RootStackParams>>();
  const id = useRoute<RouteProp<RootStackParams, 'CampaignDetail'>>().params?.id;
  const q = useQuery({ queryKey: ['campaigns', 'detail', id], queryFn: () => api.campaignDetail(id as string), enabled: Boolean(id) });
  const platforms = useQuery({ queryKey: ['campaigns', 'list'], queryFn: () => api.campaigns() });
  if (id && q.isPending) return <Loading kind="cards" label={t(lang, 'loading')} />;
  if (id && (q.isError || !q.data)) return <ErrorView message={errorText(q.error, lang)} retryLabel={t(lang, 'retry')} onRetry={async () => { await q.refetch(); }} />;
  return <CampaignForm key={id ?? 'new'} id={id} d={q.data} platforms={platforms.data?.platforms ?? []} onDone={async () => { await qc.invalidateQueries({ queryKey: ['campaigns'] }); nav.goBack(); }} />;
}

function CampaignForm({ id, d, platforms, onDone }: { id?: string; d?: CampaignDetail; platforms: string[]; onDone: () => Promise<void> }) {
  const { colors } = useTheme();
  const lang = currentLang();
  const nav = useNavigation<NativeStackNavigationProp<RootStackParams>>();
  const c = d?.campaign;
  const [name, setName] = useState(c?.name ?? '');
  const [platform, setPlatform] = useState(c?.platform ?? '');
  const [startDate, setStartDate] = useState(c?.startDate ?? cairoDay());
  const [endDate, setEndDate] = useState(c?.endDate ?? '');
  const [cost, setCost] = useState(c ? String(c.cost) : '');
  const [note, setNote] = useState(c?.note ?? '');
  const [message, setMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [ask, setAsk] = useState<ChoiceAsk | null>(null);
  const save = async () => {
    if (saving) return;
    const bad = campaignFormError({ name, platform, startDate, endDate, cost });
    if (bad) return setMessage(t(lang, ERR[bad]));
    const body: CampaignInput = { name: name.trim(), platform, startDate: startDate.trim(), endDate: endDate.trim(), cost: cost.replace(/[,\s٬]/g, ''), note: note.trim() };
    setSaving(true);
    setMessage(null);
    try {
      if (id) await api.updateCampaign(id, body); else await api.createCampaign(body);
      toast(t(lang, 'cp_saved'));
      await onDone();
    } catch (e) {
      setMessage(toastError(errorText(e, lang)));
    } finally {
      setSaving(false);
    }
  };
  const remove = () => setAsk({
    title: t(lang, 'cp_deleteAsk'),
    actions: [{ label: t(lang, 'cp_delete'), variant: 'danger', testID: 'campaign-delete-confirm', onPress: () => { api.deleteCampaign(id as string).then(() => { toast(t(lang, 'cp_deleted')); return onDone(); }).catch((e) => toast(errorText(e, lang), true)); } }],
  });
  return (
    <ScrollView testID="campaign-detail" style={{ backgroundColor: colors.bg }} contentContainerStyle={styles.pad} keyboardShouldPersistTaps="handled">
      {c ? (
        <>
          <View style={styles.between}><Text variant="title" weight="bold" style={[styles.grow, { color: colors.text }]}>{c.name}</Text>{verdictBadge(c.verdict, lang)}</View>
          <View style={styles.kpis}>
            <KpiTile label={t(lang, 'cp_spend')} value={money(c.spend, lang)} />
            <KpiTile label={t(lang, 'cp_leads')} value={num(c.leads)} keepZero />
            <KpiTile label={t(lang, 'cp_perLead')} value={money(c.perLead, lang)} />
            {c.showings !== undefined ? <>
              <KpiTile label={t(lang, 'cp_showings')} value={num(c.showings)} keepZero />
              <KpiTile label={t(lang, 'cp_perShowing')} value={money(c.perShowing ?? null, lang)} />
            </> : null}
            <KpiTile label={t(lang, 'cp_deals')} value={num(c.deals)} keepZero />
            <KpiTile label={t(lang, 'cp_perDeal')} value={money(c.perDeal, lang)} />
          </View>
        </>
      ) : null}
      <Field label={t(lang, 'cp_name')} value={name} onChangeText={setName} maxLength={80} testID="campaign-name" required />
      <Text style={{ color: colors.muted }}>{t(lang, 'cp_platform')}</Text>
      <Chips<string> testID="campaign-platform" options={platforms.map((p) => ({ value: p, label: sourceLabel(p, lang) }))} value={platform} onChange={setPlatform} />
      <DateField lang={lang} label={t(lang, 'cp_from')} value={startDate} onChange={setStartDate} testID="campaign-start" required />
      <DateField lang={lang} label={t(lang, 'cp_to')} value={endDate} onChange={setEndDate} min={startDate} testID="campaign-end" required />
      <Field label={t(lang, 'cp_cost')} value={cost} onChangeText={setCost} keyboardType="numeric" testID="campaign-cost" required />
      <Field label={t(lang, 'cp_note')} value={note} onChangeText={setNote} maxLength={300} testID="campaign-note" />
      {message ? <Text testID="campaign-msg" style={{ color: colors.danger }}>{message}</Text> : null}
      <Button testID="campaign-save" label={t(lang, 'cp_save')} onPress={save} disabled={saving} />
      {c && d ? (
        <>
          <Text weight="bold" style={{ color: colors.text }}>{t(lang, 'cp_latestLeads')}</Text>
          {d.leads.length ? d.leads.map((l) => {
            const ref = `L-${String(l.ref).padStart(4, '0')}`;
            return <PressableScale soft key={l.ref} testID={`campaign-lead-${ref}`} accessibilityRole="button" onPress={() => nav.navigate('Lead', { ref })}><Text style={{ color: colors.primaryInk }}>{ref} · {l.stage} · {l.day}</Text></PressableScale>;
          }) : <Text style={{ color: colors.muted }}>{t(lang, 'cp_noLeads')}</Text>}
          <Button testID="campaign-delete" variant="danger" label={t(lang, 'cp_delete')} onPress={remove} />
        </>
      ) : null}
      <ChoiceSheet ask={ask} onClose={() => setAsk(null)} cancelLabel={t(lang, 'dlKeepEditing')} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  pad: { padding: spacing.md, gap: spacing.md },
  gap: { gap: spacing.xs },
  grow: { flexShrink: 1 },
  pair: { flexDirection: 'row', gap: spacing.sm },
  half: { flex: 1 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm },
  kpis: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
