import React, { useState } from 'react';
import { ActivityIndicator, Image, RefreshControl, ScrollView, Share, StyleSheet, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { AR_LOCALE, parseMoney, type Lang, type OwnerHealth, type OwnerMonth, type OwnerPayment, type OwnerProblem, type OwnerProblemState } from '@wehdathub/shared';
import { api } from '../../api';
import { currentLang, useAuth } from '../../auth';
import { API_BASE_URL } from '../../config';
import { authHeaders } from '../../sample';
import { AppText as Text } from '../../components/AppText';
import { Button } from '../../components/Button';
import { Sparkline } from '../../components/Charts';
import { useConfirmAction } from '../../components/ConfirmAction';
import { Expandable } from '../../components/Expandable';
import { Field } from '../../components/Field';
import { Sheet } from '../../components/Sheet';
import { Chevron, type IconName } from '../../components/Icon';
import { PressableScale } from '../../components/PressableScale';
import { SectionCard, StatusLine, type BadgeTone } from '../../components/SectionCard';
import { ErrorView, Loading } from '../../components/StateViews';
import { StatusBanner } from '../../components/StatusBanner';
import { Tag } from '../../components/Tag';
import { toast } from '../../components/Toast';
import { dayText, rowDate } from '../../dates';
import { DURATION } from '../../motion';
import { errorText } from '../../errors';
import { t } from '../../i18n';
import { counted, egp, monthText, planName } from '../../ownerDash';
import { labelOf, odt } from '../../ownerDashText';
import { useRightsState } from '../../rights';
import { radius, spacing, useTheme } from '../../theme';

/** What the owner's pages share: the page frame, the owner-only guard, and the pieces shown on more than one page. */

interface PageQuery<T> { isPending: boolean; isError: boolean; error: unknown; data?: T; refetch: () => Promise<unknown> }

/** Pull to refresh that spins only for the pull itself, not for every quiet refetch. */
export function usePull(refetch: () => Promise<unknown>) {
  const [refreshing, setRefreshing] = useState(false);
  const onRefresh = async () => {
    setRefreshing(true);
    try { await refetch(); } finally { setRefreshing(false); }
  };
  return { refreshing, onRefresh };
}

/** A page of cards over one query: placeholders, the error with a retry, pull to refresh, and a line when the numbers shown are old. */
export function OwnerPage<T>({ q, testID, children }: { q: PageQuery<T>; testID?: string; children: (d: T) => React.ReactNode }) {
  const { colors } = useTheme();
  const lang = currentLang();
  const pull = usePull(q.refetch);
  if (q.isPending) return <Loading kind="cards" label={t(lang, 'loading')} />;
  if (q.data === undefined) return <ErrorView message={errorText(q.error, lang, 'server')} retryLabel={t(lang, 'retry')} onRetry={async () => { await q.refetch(); }} />;
  return (
    <ScrollView testID={testID} style={{ backgroundColor: colors.bg }} contentContainerStyle={ownerStyles.page} keyboardShouldPersistTaps="handled" refreshControl={<RefreshControl {...pull} />}>
      {q.isError ? <StatusBanner tone="warn" message={odt(lang, 'stale')} /> : null}
      {children(q.data)}
    </ScrollView>
  );
}

/** A page only the platform owner sees. For anyone else nothing is asked of the server (which would refuse anyway). */
export function ownerOnly<P extends object>(Screen: React.ComponentType<P>): React.ComponentType<P> {
  function OwnerOnly(props: P) {
    const { platformOwner, ready } = useRightsState();
    const lang = currentLang();
    if (!ready) return <Loading kind="cards" label={t(lang, 'loading')} />;
    return platformOwner ? <Screen {...props} /> : <View testID="owner-only" style={ownerStyles.page}><StatusBanner message={odt(lang, 'ownerOnly')} /></View>;
  }
  OwnerOnly.displayName = `OwnerOnly(${Screen.displayName || Screen.name || 'Screen'})`;
  return OwnerOnly;
}

/** navigate() for links that a tile or a row decides, whatever tab or page it is on. */
export function useOwnerNav() {
  const nav = useNavigation();
  return (nav as unknown as { navigate: (name: string, params?: unknown, options?: { pop?: boolean }) => void }).navigate;
}

/** After an action: waits for the page on screen (`page`) and refreshes the owner's other pages behind it. */
export async function refreshPlatform(qc: QueryClient, page: string) {
  const shown = qc.invalidateQueries({ queryKey: ['platform', page] });
  qc.invalidateQueries({ queryKey: ['platform'], predicate: (q) => q.queryKey[1] !== page });
  await shown;
}

const HEALTH: Record<Exclude<OwnerHealth, 'none'>, { tone: BadgeTone; icon: IconName }> = {
  risk: { tone: 'critical', icon: 'alert' }, watch: { tone: 'warn', icon: 'minus' }, new: { tone: 'neutral', icon: 'star' }, good: { tone: 'ok', icon: 'check' },
};
/** Health in words with an icon, never by colour alone. Nothing when the server did not judge the agency. */
export function HealthPill({ health, lang }: { health: OwnerHealth; lang: Lang }) {
  const look = health === 'none' ? undefined : HEALTH[health];
  return look ? <StatusLine testID={`health-${health}`} label={labelOf(lang, 'health', health)} tone={look.tone} icon={look.icon} /> : null;
}

/** One line of a list inside a card, with a thin line above all but the first. Tappable when it leads somewhere. */
export function LinkRow({ title, detail, value, first, onPress, testID }: { title: string; detail?: string | null; value?: string; first?: boolean; onPress?: () => void; testID?: string }) {
  const { colors } = useTheme();
  const body = (
    <>
      <View style={ownerStyles.grow}>
        <Text variant="body" weight="bold" style={{ color: colors.text }}>{title}</Text>
        {detail ? <Text variant="bodySm" style={{ color: colors.muted }}>{detail}</Text> : null}
      </View>
      {value ? <Text variant="body" weight="bold" style={[ownerStyles.figure, { color: colors.text }]}>{value}</Text> : null}
      {onPress ? <Chevron rtl={currentLang() === 'ar'} color={colors.muted} /> : null}
    </>
  );
  const style = [ownerStyles.row, !first && ownerStyles.sep, { borderTopColor: colors.border }];
  return onPress
    ? <PressableScale soft testID={testID} accessibilityRole="button" accessibilityLabel={[title, value, detail].filter(Boolean).join(', ')} onPress={onPress} style={style}>{body}</PressableScale>
    : <View testID={testID} style={style}>{body}</View>;
}

export const Muted = ({ children, testID }: { children: React.ReactNode; testID?: string }) => {
  const { colors } = useTheme();
  return <Text testID={testID} variant="bodySm" style={{ color: colors.muted }}>{children}</Text>;
};

/** One line of a figure over time, spoken as "from … to …" since a drawing says nothing to a screen reader. */
export function TrendLine({ label, points, format, lang, id }: { label: string; points: { at: string; v: number }[]; format: (v: number) => string; lang: Lang; id: string }) {
  const { colors } = useTheme();
  if (!points.length) return null;
  const a = points[0];
  const b = points[points.length - 1];
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={odt(lang, 'trendSpoken', { s: label, a: format(a.v), b: a.at, c: format(b.v), d: b.at })} style={ownerStyles.tight}>
      <View style={ownerStyles.between}>
        <Text variant="bodySm" style={[ownerStyles.grow, { color: colors.muted }]}>{label}</Text>
        <Text variant="bodySm" weight="bold" style={{ color: colors.text }}>{format(b.v)}</Text>
      </View>
      <Sparkline values={points.map((p) => p.v)} stroke={colors.primary} fillId={`owner-${id}`} dot />
      <View style={[ownerStyles.between, ownerStyles.timeline]}>
        <Text variant="micro" style={{ color: colors.muted }}>{a.at}</Text>
        <Text variant="micro" style={{ color: colors.muted }}>{b.at}</Text>
      </View>
    </View>
  );
}

/** Twelve months of money: what came in, and what the paying agencies are worth a month. */
export function MonthTrend({ trend, lang }: { trend: OwnerMonth[]; lang: Lang }) {
  const line = (key: 'monthly' | 'collected') => trend.map((m) => ({ at: monthText(lang, m.month), v: m[key] }));
  return (
    <SectionCard testID="owner-trend" title={odt(lang, 'trend')}>
      {trend.length ? (
        <>
          <TrendLine id="monthly" lang={lang} label={odt(lang, 'trendMonthly')} points={line('monthly')} format={(v) => egp(lang, v)} />
          <TrendLine id="collected" lang={lang} label={odt(lang, 'trendCollected')} points={line('collected')} format={(v) => egp(lang, v)} />
        </>
      ) : <Muted>{odt(lang, 'noData')}</Muted>}
    </SectionCard>
  );
}

/** "Plan · Team · 3 months" */
export function paymentWhat(lang: Lang, p: { kind: string; plan: string | null; months: number | null }): string {
  return [labelOf(lang, 'kind', p.kind), p.plan ? planName(lang, p.plan) : null, p.months ? counted(lang, p.months, 'month') : null].filter(Boolean).join(' · ');
}

/** Payments that wait for the owner. Confirming starts the plan, so it asks who is holding the phone; cancelling starts nothing. */
/** One value asked for in a sheet (an amount, a reason, a count). Nothing is sent here: the value goes on to the confirmation. */
export function AskSheet({ visible, onClose, title, label, initial = '', numeric, lang, onReview }: { visible: boolean; onClose: () => void; title: string; label: string; initial?: string; numeric?: boolean; lang: Lang; onReview: (value: string, n: number) => void }) {
  const [value, setValue] = useState(initial);
  const review = () => {
    const n = numeric ? parseMoney(value) : null;
    if (numeric && (n === null || !Number.isInteger(n) || n < 1)) { toast(odt(lang, 'askBad'), true); return; }
    if (!value.trim()) { toast(odt(lang, 'askReason'), true); return; }
    onClose();
    // iPhone shows one sheet at a time: the question opens once this one is gone.
    setTimeout(() => onReview(value.trim(), n ?? 0), DURATION.base + 50);
  };
  return (
    <Sheet visible={visible} onClose={onClose} title={title} testID="ask-sheet">
      <Field testID="ask-value" label={label} value={value} onChangeText={setValue} keyboardType={numeric ? 'numeric' : 'default'} required />
      <Button testID="ask-review" label={odt(lang, 'review')} onPress={review} />
      <Button testID="ask-cancel" variant="quiet" label={t(lang, 'cancel')} onPress={onClose} />
    </Sheet>
  );
}

/** Sign-ups, credit requests and referral rewards that wait for a yes or no. Hidden when nothing waits. */
export function Approvals({ lang }: { lang: Lang }) {
  const { colors } = useTheme();
  const qc = useQueryClient();
  const { confirm, sheet } = useConfirmAction();
  const q = useQuery({ queryKey: ['platform', 'approvals'], queryFn: ({ signal }) => api.platformApprovals(signal) });
  const d = q.data;
  if (!d) return null;
  const rows = [
    ...d.signups.map((s) => ({ kind: 'signups' as const, id: s.id as string | number, name: s.name, detail: odt(lang, 'approvalSignup', { p: [s.person, s.phone].filter(Boolean).join(' ') }) })),
    ...d.creditRequests.map((r) => ({ kind: 'credit-requests' as const, id: r.id as string | number, name: r.agencyName, detail: odt(lang, 'approvalCredits', { n: r.credits }) })),
    ...d.referrals.map((r) => ({ kind: 'referrals' as const, id: r.id as string | number, name: r.referrerName, detail: odt(lang, 'approvalReferral', { a: r.referrerName, b: r.name ?? '' }) })),
  ];
  if (!rows.length) return null;
  const decide = (row: (typeof rows)[number], decision: 'approve' | 'reject') => confirm({
    title: odt(lang, decision === 'approve' ? 'askApprove' : 'askReject', { a: row.name }), body: row.detail, label: odt(lang, decision), danger: decision === 'reject', identity: true,
    run: async () => {
      const r = await api.platformDecide(row.kind, row.id, decision);
      await refreshPlatform(qc, 'today');
      if (r.url) await Share.share({ message: r.url }); // a new sign-up's start link
      return odt(lang, decision === 'approve' ? 'approveDone' : 'rejectDone');
    },
  });
  return (
    <SectionCard testID="owner-approvals" title={odt(lang, 'approvals')}>
      {rows.map((row, i) => (
        <View key={`${row.kind}-${row.id}`} style={[ownerStyles.gap, i > 0 && ownerStyles.sep, { borderTopColor: colors.border }]}>
          <LinkRow first title={row.name} value="" detail={row.detail} />
          <View style={ownerStyles.buttons}>
            <View style={ownerStyles.button}><Button testID={`approve-${row.id}`} label={odt(lang, 'approve')} onPress={() => decide(row, 'approve')} /></View>
            <View style={ownerStyles.button}><Button testID={`reject-${row.id}`} variant="secondary" label={odt(lang, 'reject')} onPress={() => decide(row, 'reject')} /></View>
          </View>
        </View>
      ))}
      {sheet}
    </SectionCard>
  );
}

/** Authenticated preview sheet for an uploaded payment proof screenshot. */
function ProofSheet({ id, name, lang, onClose }: { id: string; name: string; lang: Lang; onClose: () => void }) {
  const { colors } = useTheme();
  const token = useAuth((s) => s.token);
  const [status, setStatus] = useState<'loading' | 'loaded' | 'error'>('loading');
  const uri = `${API_BASE_URL}/api/v1/platform/payments/${encodeURIComponent(id)}/proof`;
  return (
    <Sheet visible onClose={onClose} title={lang === 'ar' ? `إيصال ${name}` : `Receipt · ${name}`} testID="proof-sheet">
      <View style={[ownerStyles.proofBox, { backgroundColor: colors.cardSubtle }]}>
        {status === 'error' ? (
          <Text testID="proof-error" variant="bodySm" style={[ownerStyles.proofError, { color: colors.danger }]}>
            {lang === 'ar' ? 'مقدرناش نعرض الإيصال. جرّب تاني.' : 'Could not load the receipt. Try again.'}
          </Text>
        ) : (
          <>
            <Image
              testID="proof-image"
              accessibilityLabel={lang === 'ar' ? `إيصال تحويل ${name}` : `Transfer receipt for ${name}`}
              source={{ uri, headers: token ? authHeaders(token) : undefined }}
              style={ownerStyles.proofImage}
              resizeMode="contain"
              onLoad={() => setStatus('loaded')}
              onError={() => setStatus('error')}
            />
            {status === 'loading' ? <ActivityIndicator testID="proof-loading" color={colors.primary} style={StyleSheet.absoluteFill} /> : null}
          </>
        )}
      </View>
      <Button testID="proof-close" variant="quiet" label={lang === 'ar' ? 'قفل' : 'Close'} onPress={onClose} />
    </Sheet>
  );
}

export function PendingPayments({ items, lang, page, onAgency }: { items: (Omit<OwnerPayment, 'reference'> & { reference?: string | null })[]; lang: Lang; page: string; onAgency?: (id: string, name: string) => void }) {
  const { colors } = useTheme();
  const qc = useQueryClient();
  const { confirm, sheet } = useConfirmAction();
  const [asking, setAsking] = useState<{ id: string; kind: 'received' | 'reason'; amount: number; name: string } | null>(null);
  const [proof, setProof] = useState<{ id: string; name: string } | null>(null);
  const answer = (value: string, n: number) => {
    if (!asking) return;
    const { id, kind, name } = asking;
    const after = () => refreshPlatform(qc, page);
    if (kind === 'received') {
      const short = n < asking.amount;
      confirm({ title: odt(lang, 'confirmPayAsk', { n: egp(lang, n), a: name }), body: short ? odt(lang, 'shortBy', { n: egp(lang, asking.amount - n) }) : odt(lang, 'confirmPayBody'), label: odt(lang, 'confirmPay'), identity: true, done: odt(lang, 'confirmPayDone'),
        run: async () => { await api.platformConfirmPayment(id, n, short); await after(); } });
    } else {
      confirm({ title: odt(lang, 'askReject', { a: name }), body: value, label: odt(lang, 'rejectPay'), danger: true, done: odt(lang, 'rejectPayDone'),
        run: async () => { await api.platformRejectPayment(id, value); await after(); } });
    }
  };
  return (
    <SectionCard testID="owner-pending" title={odt(lang, 'pending')}>
      {items.length === 0 ? <Muted>{odt(lang, 'noPending')}</Muted> : null}
      {items.map((p, i) => {
        const n = egp(lang, p.amountEgp);
        const after = () => refreshPlatform(qc, page);
        return (
          <View key={p.id} testID={`pending-${p.id}`} style={[ownerStyles.gap, i > 0 && ownerStyles.sep, { borderTopColor: colors.border }]}>
            <LinkRow first title={p.agencyName} value={n} detail={[paymentWhat(lang, p), p.reference ? odt(lang, 'reference', { r: p.reference }) : null, p.reported ? [odt(lang, 'reported'), p.proofRef].filter(Boolean).join(' ') : null, rowDate(lang, p.at)].filter(Boolean).join(' · ')}
              onPress={onAgency ? () => onAgency(p.agencyId, p.agencyName) : undefined} />
            <View style={ownerStyles.buttons}>
              {p.hasImage ? (
                <View style={ownerStyles.button}>
                  <Button testID={`pay-proof-${p.id}`} variant="tonal" label={lang === 'ar' ? 'عرض الإيصال' : 'View receipt'} onPress={() => setProof({ id: p.id, name: p.agencyName })} />
                </View>
              ) : null}
              <View style={ownerStyles.button}>
                <Button testID={`pay-confirm-${p.id}`} label={odt(lang, 'confirmPay')} onPress={() => setAsking({ id: p.id, kind: 'received', amount: p.amountEgp, name: p.agencyName })} />
              </View>
              <View style={ownerStyles.button}>
                <Button testID={`pay-cancel-${p.id}`} variant="secondary" label={odt(lang, 'cancelPay')} onPress={() => confirm({
                  title: odt(lang, 'cancelPayAsk', { n, a: p.agencyName }), body: odt(lang, 'cancelPayBody'), label: odt(lang, 'cancelPay'), danger: true, done: odt(lang, 'cancelPayDone'),
                  run: async () => { await api.platformCancelPayment(p.id); await after(); },
                })} />
              </View>
              <View style={ownerStyles.button}>
                <Button testID={`pay-reject-${p.id}`} variant="secondary" label={odt(lang, 'rejectPay')} onPress={() => setAsking({ id: p.id, kind: 'reason', amount: p.amountEgp, name: p.agencyName })} />
              </View>
            </View>
          </View>
        );
      })}
      {proof ? <ProofSheet key={proof.id} id={proof.id} name={proof.name} lang={lang} onClose={() => setProof(null)} /> : null}
      {asking ? <AskSheet key={`${asking.id}-${asking.kind}`} lang={lang} visible onClose={() => setAsking(null)} numeric={asking.kind === 'received'} initial={asking.kind === 'received' ? String(asking.amount) : ''}
        title={odt(lang, asking.kind === 'received' ? 'confirmPay' : 'rejectPay')} label={odt(lang, asking.kind === 'received' ? 'received' : 'rejectReason')} onReview={answer} /> : null}
      {sheet}
    </SectionCard>
  );
}

const STATE_DONE = { fixed: 'fixedDone', ignored: 'ignoredDone', open: 'reopenedDone' } as const;

/** One error or one person's report: who it hit, where and when, the technical part folded, and what to do with it. */
export function ProblemCard({ p, lang, page, onAgency }: { p: OwnerProblem; lang: Lang; page: string; onAgency?: (id: string, name: string) => void }) {
  const { colors } = useTheme();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [reply, setReply] = useState('');
  const report = p.kind === 'report';
  const set = async (state: OwnerProblemState) => {
    try {
      const trimmed = reply.trim();
      if (report && state === 'fixed' && trimmed) await api.platformProblemState(p.key, state, trimmed);
      else await api.platformProblemState(p.key, state);
      toast(odt(lang, STATE_DONE[state]));
      await refreshPlatform(qc, page);
    } catch (e) { toast(errorText(e, lang), true); }
  };
  const action = (state: OwnerProblemState, label: string, main = false) => (
    <View style={ownerStyles.button}><Button testID={`problem-${state}-${p.key}`} variant={main ? 'tonal' : 'secondary'} label={label} onPress={() => set(state)} /></View>
  );
  const who = p.reporter ? [p.reporter.name, p.reporter.agency].filter(Boolean) : [];
  return (
    <SectionCard testID={`problem-${p.key}`}>
      <View style={ownerStyles.tags}>
        {p.cameBack ? <StatusLine label={odt(lang, 'cameBack')} tone="critical" icon="refresh" /> : null}
        {p.state !== 'open' ? <Tag label={labelOf(lang, 'state', p.state)} /> : null}
        {p.isTest ? <Tag label={odt(lang, 'test')} tone="warn" /> : null}
        {p.kind === 'slow' ? <Tag label={odt(lang, 'slowPages')} /> : p.source ? <Tag label={p.source} /> : null}
      </View>
      <Text variant="body" weight="bold" style={{ color: colors.text }}>{p.title}</Text>
      {who.length ? <Muted>{who.length === 2 ? odt(lang, 'byReporter', { a: who[0]!, b: who[1]! }) : who[0]}</Muted> : null}
      {report ? <Muted>{rowDate(lang, p.lastAt)}</Muted> : (
        <>
          <Text variant="bodySm" weight="bold" style={{ color: colors.text }}>{`${counted(lang, p.people, 'person')} · ${counted(lang, p.n, 'time')}`}</Text>
          <Muted>{`${odt(lang, 'since', { d: dayText(lang, p.firstAt) })} · ${odt(lang, 'last', { d: rowDate(lang, p.lastAt) })}`}</Muted>
        </>
      )}
      {p.agencies.length ? (
        <View style={ownerStyles.tags}>
          {p.agencies.map((a) => onAgency
            ? <Button key={a.id} testID={`problem-agency-${a.id}`} size="sm" variant="quiet" label={a.name} onPress={() => onAgency(a.id, a.name)} />
            : <Tag key={a.id} label={a.name} />)}
        </View>
      ) : null}
      {p.stack || p.where || p.versions.length ? (
        <>
          <PressableScale soft testID={`problem-details-${p.key}`} accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen(!open)} style={ownerStyles.row}>
            <Text variant="bodySm" weight="bold" style={[ownerStyles.grow, { color: colors.muted }]}>{odt(lang, 'technical')}</Text>
            <Chevron rtl={lang === 'ar'} expanded={open} color={colors.muted} />
          </PressableScale>
          <Expandable open={open}>
            <View style={ownerStyles.gap}>
              {p.where ? <Muted>{`${odt(lang, 'whereAt')}: ${p.where}`}</Muted> : null}
              {p.versions.length ? <Muted>{`${odt(lang, 'versions')}: ${p.versions.join(', ')}`}</Muted> : null}
              {p.stack ? <Text selectable variant="caption" style={[ownerStyles.code, { color: colors.text, backgroundColor: colors.cardSubtle }]}>{p.stack}</Text> : null}
            </View>
          </Expandable>
        </>
      ) : null}
      {report && p.state === 'open' ? (
        <Field testID={`problem-reply-${p.key}`} label={odt(lang, 'replyField')} value={reply} onChangeText={setReply} maxLength={500} />
      ) : null}
      <View style={ownerStyles.buttons}>
        {p.state === 'open'
          ? <>{action('fixed', odt(lang, report ? 'close' : 'fixed'), true)}{report ? null : action('ignored', odt(lang, 'ignore'))}</>
          : action('open', odt(lang, 'reopen'))}
      </View>
    </SectionCard>
  );
}

const weeks: Partial<Record<Lang, Intl.DateTimeFormat>> = {};
/** "21 Dec" for a chart or a week. */
export function shortDay(lang: Lang, day: string): string {
  const d = new Date(`${String(day).slice(0, 10)}T12:00:00Z`);
  if (Number.isNaN(d.getTime())) return String(day);
  return (weeks[lang] ??= new Intl.DateTimeFormat(lang === 'ar' ? AR_LOCALE : 'en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })).format(d);
}

export const ownerStyles = StyleSheet.create({
  page: { padding: spacing.lg, gap: spacing.md },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 48, paddingVertical: spacing.xs },
  sep: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: spacing.sm },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
  // Charts are drawn left to right in both languages, so the dates under them are too.
  timeline: { direction: 'ltr' },
  tags: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.xs },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  button: { flexGrow: 1, flexBasis: '45%' },
  grow: { flex: 1 },
  gap: { gap: spacing.sm },
  tight: { gap: spacing.xs },
  figure: { flexShrink: 1, fontVariant: ['tabular-nums'] },
  code: { padding: spacing.sm, direction: 'ltr', textAlign: 'left', writingDirection: 'ltr' },
  proofBox: { height: 360, borderRadius: radius.sm, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', padding: spacing.sm },
  proofImage: { width: '100%', height: '100%' },
  proofError: { textAlign: 'center' },
});
