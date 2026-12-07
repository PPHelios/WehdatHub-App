import React, { useRef, useState } from 'react';
import { Pressable, ScrollView, Share, StyleSheet, View } from 'react-native';
import { AR_LOCALE, ApiClientError, ltr, type Lang, type AssistantCard, type AssistantQueryResponse, type BrokerDiscipline, type LeadQueue } from '@wehdathub/shared';
import { api } from '../api';
import { currentLang } from '../auth';
import { looksLikePhone } from './PhoneText';
import { CopyButton } from './CopyButton';
import { errorText } from '../errors';
import { waitDuration } from '../dates';
import { t } from '../i18n';
import { sent, failed } from '../haptics';
import { reminderLine } from '../reminderLine';
import { radius, spacing, useTheme } from '../theme';
import { AppText as Text } from './AppText';
import { Avatar, hidesAvatar, useRoleRing } from './Avatar';
import { Button } from './Button';
import { Chevron, Icon } from './Icon';
import { CardBlock, SectionCard, UrgencyBadge, type BadgeTone } from './SectionCard';
import { BarBreakdown } from './charts/BarBreakdown';
import { Compare } from './charts/Compare';
import { MetricGrid, MetricRow } from './charts/MetricRow';
import { PriceRange } from './charts/PriceRange';
import { Share as ShareChart } from './charts/Share';
import { Trend } from './charts/Trend';
import { UnitCard } from './UnitCard';
import { toast } from './Toast';

const langOf = (isAr: boolean): Lang => (isAr ? 'ar' : 'en');
/** Fills `{key}` placeholders in a translated string. */
const fill = (s: string, vars: Record<string, string | number>): string => s.replace(/\{(\w+)\}/g, (_m, k: string) => String(vars[k] ?? ''));

function disciplineMeta(d: BrokerDiscipline | undefined, lang: Lang): { tone: BadgeTone; label: string } | null {
  if (d === 'consistent') return { tone: 'ok', label: t(lang, 'ac_consistent') };
  if (d === 'lagging') return { tone: 'warn', label: t(lang, 'ac_lagging') };
  if (d === 'silent') return { tone: 'critical', label: t(lang, 'ac_silent48') };
  return null;
}

/** Builds a clean summary safe to share externally — never includes client names or phones. */
function buildShareSummary(response: AssistantQueryResponse, lang: Lang): string {
  const lines: string[] = [response.headline];
  if (response.windowLabel) lines.push(response.windowLabel);
  for (const card of response.cards ?? []) {
    if (card.kind === 'metric_row') {
      for (const item of card.items ?? []) lines.push(`${item.label}: ${item.value}${item.unit ? ` ${item.unit}` : ''}`);
    } else if (card.kind === 'bar_breakdown') {
      lines.push(card.title);
      for (const r of (card.rows ?? []).slice(0, 6)) lines.push(`• ${r.label}: ${r.valueLabel ?? r.count}`);
    } else if (card.kind === 'trend' || card.kind === 'share' || card.kind === 'price_range' || card.kind === 'compare') {
      lines.push(card.summary);
    } else if (card.kind === 'broker_scorecard') {
      const b = card.broker;
      lines.push(`${b.name}: ${b.deals} ${t(lang, 'ac_deals')} · ${b.updates ?? 0} ${t(lang, 'ac_updatesW')} · ${b.noNextStep ?? 0} ${t(lang, 'ac_noStep')}`);
    } else if (card.kind === 'broker_discipline') {
      const s = card.summary;
      lines.push(fill(t(lang, 'ac_shDisc'), { c: s.consistent, l: s.lagging, s: s.silent }));
    } else if (card.kind === 'stuck_leads') {
      lines.push(fill(t(lang, 'ac_shStuck'), { n: card.total, list: card.items.map((i) => i.ref).join(`${t(lang, 'ac_sep')} `) }));
    } else if (card.kind === 'text_answer') {
      lines.push(card.answer ?? '');
    }
  }
  return lines.filter(Boolean).join('\n');
}

function CardBody({
  card,
  ar,
  reassigned,
  nudged,
  nudgedBrokers,
  busyRefs,
  rowErrors,
  onAssign,
  onNudge,
  onNudgeBroker,
  onNudgeAll,
  onBook,
  onOpenQueue,
  onOpenLead,
  onSelectOption,
  onNavigate,
}: {
  card: AssistantCard;
  ar: boolean;
  reassigned: Record<string, string>;
  nudged: Record<string, boolean>;
  nudgedBrokers: Record<string, boolean>;
  busyRefs: Record<string, boolean>;
  rowErrors: Record<string, string>;
  onAssign: (ref: string, brokerId: string, brokerName: string, version?: number) => void;
  onNudge: (ref: string) => void;
  onNudgeBroker?: (id: string) => void;
  onNudgeAll?: (ids: string[]) => void;
  onBook?: (ref: string, at: string) => void;
  onOpenQueue?: (queue: LeadQueue) => void;
  onOpenLead: (ref: string) => void;
  onSelectOption?: (query: string) => void;
  onNavigate?: (screen: string, params?: Record<string, unknown>) => void;
}) {
  const { colors } = useTheme();
  const lang = langOf(ar);
  const locale = lang === 'ar' ? AR_LOCALE : 'en-GB';
  const num = (v: number) => v.toLocaleString(locale);

  if (card.kind === 'broker_scorecard') {
    const b = card.broker;
    const badge = disciplineMeta(b.discipline, lang);
    return (
      <CardBlock testID="card-broker-scorecard" title={b.name}>
        <View style={styles.badgeRow}>
          <Avatar name={b.name} uri={b.avatarUrl} size={40} hidden={b.avatarHidden} />
          {badge ? <UrgencyBadge tone={badge.tone} label={badge.label} /> : null}
          {b.telegramLinked === false ? <UrgencyBadge tone="warn" label={t(lang, 'ac_tgOff')} /> : null}
        </View>
        <MetricGrid items={[
          { key: 'updates', label: t(lang, 'ac_appUpdates'), value: num(b.updates ?? 0), hint: fill(t(lang, 'ac_updates48'), { n: num(b.updates48h ?? 0) }), tone: b.discipline === 'silent' ? 'critical' : b.discipline === 'lagging' ? 'warn' : 'ok' },
          { key: 'open', label: t(lang, 'ac_openLeads'), value: num(b.open ?? 0), hint: b.noNextStep ? `${num(b.noNextStep)} ${t(lang, 'ac_noStep')}` : undefined, tone: b.noNextStep ? 'warn' : 'neutral' },
          { key: 'reply', label: t(lang, 'ac_medianReply'), value: b.responseMin != null ? `${num(b.responseMin)} ${t(lang, 'ac_min')}` : '—' },
          { key: 'missed', label: t(lang, 'ac_dealsMissed'), value: `${num(b.deals)} / ${num(b.missed ?? 0)}`, tone: b.missed ? 'warn' : 'ok' },
        ]} />
      </CardBlock>
    );
  }

  if (card.kind === 'broker_discipline') {
    const s = card.summary;
    return (
      <CardBlock testID="card-broker-discipline" title={t(lang, 'ac_discTitle')}>
        <MetricGrid items={[
          { key: 'consistent', label: t(lang, 'ac_consistent'), value: num(s.consistent), tone: 'ok' },
          { key: 'lagging', label: t(lang, 'ac_lagging'), value: num(s.lagging), tone: s.lagging ? 'warn' : 'neutral' },
          { key: 'silent', label: t(lang, 'ac_silent48'), value: num(s.silent), tone: s.silent ? 'critical' : 'ok' },
        ]} />
        {onNudgeBroker && onNudgeAll && card.rows.filter((b) => b.canNudgeBroker && !nudgedBrokers[b.brokerId ?? b.id]).length > 1 ? (
          <Button testID="assistant-nudge-all" size="sm" variant="secondary" label={t(lang, 'ac_nudgeAll')} onPress={() => onNudgeAll(card.rows.filter((b) => b.canNudgeBroker && !nudgedBrokers[b.brokerId ?? b.id]).map((b) => b.brokerId ?? b.id))} />
        ) : null}
        {card.rows.map((b, idx) => {
          const badge = disciplineMeta(b.discipline, lang);
          const bid = b.brokerId ?? b.id;
          const didNudge = Boolean(nudgedBrokers[bid]);
          return (
            <View key={b.id} style={[styles.rowItem, idx < card.rows.length - 1 && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border }]}>
              <View style={styles.rowTop}>
                <Text variant="bodySm" weight="bold" style={[styles.rowName, { color: colors.text }]}>{b.name}</Text>
                <View style={styles.badgeRow}>
                  {badge ? <UrgencyBadge tone={badge.tone} label={badge.label} /> : null}
                  {b.telegramLinked === false ? <UrgencyBadge tone="warn" label={t(lang, 'ac_tgOff')} /> : null}
                </View>
              </View>
              <Text variant="bodySm" style={{ color: colors.muted }}>
                {[
                  `${num(b.updates48h ?? 0)} ${t(lang, 'ac_upd48')}`,
                  `${num(b.noNextStep ?? 0)} ${t(lang, 'ac_noStep')}`,
                  b.missed ? `${num(b.missed)} ${t(lang, 'ac_missed')}` : null,
                ].filter(Boolean).join(' · ')}
              </Text>
              {b.canNudgeBroker && onNudgeBroker ? (
                <View style={styles.actionsWrap}>
                  <Button testID={`assistant-nudge-broker-${bid}`} size="sm" variant="secondary" disabled={didNudge} label={t(lang, didNudge ? 'ac_nudged' : 'ac_nudge')} onPress={() => { if (!didNudge) onNudgeBroker(bid); }} />
                </View>
              ) : null}
            </View>
          );
        })}
      </CardBlock>
    );
  }

  if (card.kind === 'stuck_leads') {
    return (
      <CardBlock testID="card-stuck-leads" title={card.title || t(lang, 'ac_stuckTitle')} subtitle={`${num(card.total)}`}>
        {card.split ? (
          <Text testID="viewings-split" variant="bodySm" style={{ color: colors.muted }}>{fill(t(lang, 'ac_splitLine'), { b: num(card.split.booked), c: num(card.split.confirmed), p: num(card.split.planned) })}</Text>
        ) : null}
        {card.queue && onOpenQueue ? (
          <Button testID="card-open-list" size="sm" variant="secondary" label={t(lang, 'ac_openList')} onPress={() => onOpenQueue(card.queue as LeadQueue)} />
        ) : null}
        {card.items.length === 0 ? (
          <Text style={{ color: colors.muted }}>{t(lang, 'ac_noneStuck')}</Text>
        ) : card.items.map((item, idx) => {
          const recs = card.queue === 'unassigned' ? card.recommendedBrokers.filter((b) => b.id !== item.assigneeId).slice(0, 2) : [];
          const doneTo = reassigned[item.ref];
          const wasNudged = nudged[item.ref];
          const busy = Boolean(busyRefs[item.ref]);
          const rowError = rowErrors[item.ref];
          const reminded = reminderLine(item.lastAutoReminderAt, lang);
          const vState = item.viewingState;
          const minutes = item.attentionSince ? Math.max(0, Math.floor((Date.now() - Date.parse(item.attentionSince)) / 60000)) : NaN;
          return (
            <View key={item.ref} style={[styles.rowItem, idx < card.items.length - 1 && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border }]}>
              <Pressable accessibilityRole="button" onPress={() => onOpenLead(item.ref)} style={styles.rowTop}>
                <View style={styles.rowWho}>
                  {item.assigneeId ? <Avatar name={item.assignee} uri={item.avatarUrl} size={28} hidden={item.avatarHidden} /> : null}
                  <Text variant="bodySm" weight="bold" style={[styles.rowName, { color: colors.text }]}>{item.ref}{item.name ? ` · ${looksLikePhone(item.name) ? ltr(item.name) : item.name}` : ''}</Text>
                </View>
                <UrgencyBadge tone="warn" label={doneTo ? `→ ${doneTo}` : (item.assignee || t(lang, 'ac_noBroker'))} />
              </Pressable>
              <View style={styles.badgeRow}>
                <Text variant="bodySm" style={{ color: colors.muted }}>{item.stage}</Text>
                {Number.isFinite(minutes) ? <Text testID={`assistant-wait-${item.ref}`} variant="bodySm" style={{ color: colors.muted }}>
                  {fill(t(lang, card.queue === 'overdue' ? 'ac_queueLate' : 'ac_queueWaiting'), { age: waitDuration(minutes, lang) })}
                </Text> : null}
                {vState ? <UrgencyBadge testID={`viewing-state-${item.ref}`} tone={vState === 'planned' ? 'neutral' : 'ok'} label={t(lang, vState === 'booked' ? 'vs_booked' : vState === 'confirmed' ? 'vs_confirmed' : 'vs_planned')} /> : null}
              </View>
              {rowError ? <Text variant="bodySm" testID={`assistant-row-error-${item.ref}`} style={{ color: colors.danger }}>{rowError}</Text> : null}
              <View style={styles.actionsWrap}>
                {card.canAssign && !doneTo && recs.map((b) => (
                  <Button
                    key={b.id}
                    size="sm"
                    variant="secondary"
                    testID={`assistant-reassign-${item.ref}-${b.id}`}
                    disabled={busy}
                    label={`→ ${b.name} (${num(b.open)})`}
                    onPress={() => { if (!busy) onAssign(item.ref, b.id, b.name, item.version); }}
                  />
                ))}
                {item.action?.kind === 'book_viewing' && onBook ? (
                  <Button testID={`assistant-book-${item.ref}`} size="sm" label={t(lang, 'ac_bookIt')} onPress={() => onBook(item.ref, item.action!.at)} />
                ) : null}
                {card.canNudge && item.assigneeId ? (
                  <Button
                    testID={`assistant-nudge-${item.ref}`}
                    size="sm"
                    variant="secondary"
                    disabled={busy || Boolean(wasNudged)}
                    label={t(lang, wasNudged ? 'ac_nudged' : 'ac_askUpdate')}
                    onPress={() => { if (!busy && !wasNudged) onNudge(item.ref); }}
                  />
                ) : null}
                {card.canNudge && item.assigneeId && reminded ? <Text testID={`auto-reminded-${item.ref}`} variant="caption" style={{ color: colors.muted }}>{reminded}</Text> : null}
              </View>
            </View>
          );
        })}
      </CardBlock>
    );
  }

  if (card.kind === 'client_matches') {
    return (
      <CardBlock testID="card-client-matches" title={card.title || undefined} subtitle={`${num(card.total)}`}>
        {card.items.map((item, idx) => (
          <Pressable key={item.ref} testID={`client-match-${item.ref}`} accessibilityRole="button" onPress={() => onOpenLead(item.ref)}
            style={[styles.rowItem, idx < card.items.length - 1 && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border }]}>
            <View style={styles.rowTop}>
              <Text variant="bodySm" weight="bold" style={[styles.rowName, { color: colors.text }]}>{item.name ? (looksLikePhone(item.name) ? ltr(item.name) : item.name) : item.ref}</Text>
              {item.brokerName ? <View style={styles.rowWho}><Avatar name={item.brokerName} uri={item.avatarUrl} size={28} hidden={item.avatarHidden} /><Text variant="caption" style={{ color: colors.muted }}>{item.brokerName}</Text></View> : null}
            </View>
            <Text variant="bodySm" style={{ color: colors.text }}>{item.wants}</Text>
            <Text variant="bodySm" weight="bold" style={{ color: colors.primaryInk }}>{fill(t(lang, 'ac_matchUnits'), { n: num(item.matchCount) })}</Text>
          </Pressable>
        ))}
      </CardBlock>
    );
  }

  if (card.kind === 'metric_row') return <MetricRow card={card} lang={lang} num={num} onNavigate={onNavigate} onOpenLead={onOpenLead} />;
  if (card.kind === 'bar_breakdown') return <BarBreakdown card={card} num={num} onNavigate={onNavigate} />;
  if (card.kind === 'trend') return <Trend card={card} onNavigate={onNavigate} />;
  if (card.kind === 'share') return <ShareChart card={card} num={num} onNavigate={onNavigate} />;
  if (card.kind === 'price_range') return <PriceRange card={card} onNavigate={onNavigate} />;
  if (card.kind === 'compare') return <Compare card={card} onNavigate={onNavigate} />;

  if (card.kind === 'disambiguate') {
    const options = card.options ?? [];
    return (
      <CardBlock
        testID="card-disambiguate"
        title={card.prompt ? fill(t(lang, 'ac_pickFor'), { q: card.prompt }) : t(lang, 'ac_pick')}
      >
        {options.map((opt) => (
          <ChoiceButton key={opt.id} testID={`disambiguate-opt-${opt.id}`} label={opt.label} onPress={() => onSelectOption?.(opt.query)} />
        ))}
      </CardBlock>
    );
  }

  return (
    <CardBlock testID="card-text-answer">
      <Text selectable variant="body" style={{ color: colors.text }}>{card.answer ?? (card as { summary?: string }).summary ?? ''}</Text>
      {card.source === 'local' ? <Text variant="bodySm" style={{ color: colors.muted }}>{t(lang, 'ac_localAnswer')}</Text> : null}
      {card.dataDates ? <Text variant="caption" style={{ color: colors.muted }}>{card.dataDates}</Text> : null}
    </CardBlock>
  );
}

/** A choice that does something when tapped: a bordered button, with the person's photo and role ring when it names a broker. */
export function ChoiceButton({ testID, label, role, avatarUrl, onPress }: { testID?: string; label: string; role?: string | null; avatarUrl?: string | null; onPress: () => void }) {
  const { colors } = useTheme();
  const ring = useRoleRing(role);
  const person = role !== undefined && role !== null;
  return (
    <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={label} onPress={onPress}
      style={({ pressed }) => [styles.choiceButton, { borderColor: colors.border, backgroundColor: colors.card, opacity: pressed ? 0.7 : 1 }]}>
      {person ? <Avatar name={label.split(' · ')[0]} uri={avatarUrl} size={28} ring={ring} hidden={hidesAvatar(role)} /> : null}
      <Text variant="bodySm" weight="bold" style={[styles.choiceLabel, { color: colors.text }]}>{label}</Text>
      <Chevron rtl={currentLang() === 'ar'} color={colors.muted} />
    </Pressable>
  );
}

/** A chooser row: a full-width tap target with a chevron. Used for choices, disambiguation and follow-up questions. */
export function ChoiceRow({ testID, label, onPress }: { testID?: string; label: string; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={label} onPress={onPress}
      style={({ pressed }) => [styles.choiceRow, { borderTopColor: colors.border, opacity: pressed ? 0.7 : 1 }]}>
      <Text variant="bodySm" weight="bold" style={[styles.choiceLabel, { color: colors.text }]}>{label}</Text>
      <Chevron rtl={currentLang() === 'ar'} color={colors.muted} />
    </Pressable>
  );
}

/** Replies with nothing to share: confirm previews, clarifications, a form to open, a cancelled change. */
const nothingToShare = (r: AssistantQueryResponse) => Boolean(
  r.preview || ('awaitingSelection' in r && r.awaitingSelection) || r.clarifyKind || r.route === 'clarify' || r.intent === 'clarify' || r.intent === 'open_form' || r.units?.status === 'ask',
);

/** The server's next-step buttons: search every market, pivot to Primary. Outline buttons, one per line. */
export function AssistantActions({ response, query, ar, onViewAllMarkets, onPivotPrimary }: {
  response: AssistantQueryResponse;
  query: string;
  ar: boolean;
  onViewAllMarkets?: (q: string) => void;
  onPivotPrimary: (q: string) => void;
}) {
  const lang = langOf(ar);
  const pivotAction = response.actions?.find((a) => a.kind === 'pivot_mode');
  const viewAllMarketsAction = response.actions?.find((a): a is Extract<typeof a, { kind: 'view_all_markets' }> => a.kind === 'view_all_markets');
  const showPivot = Boolean(response.suggestPrimary || pivotAction);
  return (
    <>
      {viewAllMarketsAction && onViewAllMarkets ? (
        <Button testID="assistant-view-all-markets" variant="secondary" label={viewAllMarketsAction.label} onPress={() => onViewAllMarkets(query)} />
      ) : null}
      {showPivot ? (
        <Button
          testID="assistant-pivot-primary"
          variant="secondary"
          label={pivotAction?.label || t(lang, 'ac_pivotPrimary')}
          onPress={() => onPivotPrimary(query)}
        />
      ) : null}
    </>
  );
}

/** The one icon-and-text row at the bottom of an answer: share, copy, edit search, then the caller's footer (thumbs). Nothing to share hides the first three. */
export function AnswerFooter({ response, query, lang, onShareSummary, onChangeSearch, unitList, footer }: {
  response: AssistantQueryResponse;
  query: string;
  lang: Lang;
  onShareSummary?: () => void;
  onChangeSearch?: (q: string) => void;
  /** The unit list: no share, and edit search only when the server sent its own action. */
  unitList?: boolean;
  footer?: React.ReactNode;
}) {
  const { colors } = useTheme();
  const answerable = !nothingToShare(response);
  const canShare = answerable && !unitList;
  const summary = canShare ? buildShareSummary(response, lang) : '';
  const changeSearchAction = response.actions?.find((a): a is Extract<typeof a, { kind: 'change_search' }> => a.kind === 'change_search');
  const canEdit = answerable && Boolean(onChangeSearch) && Boolean(changeSearchAction || (!unitList && query.trim()));
  if (!canShare && !canEdit && !footer) return null;
  return (
    <View style={[styles.footer, { borderTopColor: colors.border }]}>
      {canShare ? (
        <Pressable testID="assistant-share-summary" accessibilityRole="button" accessibilityLabel={t(lang, 'shareSummary')} style={styles.footAction}
          onPress={() => {
            onShareSummary?.();
            Share.share({ message: summary }).catch(() => undefined);
          }}>
          <Icon name="share" size={18} color={colors.primaryInk} />
          <Text variant="caption" weight="bold" style={{ color: colors.primaryInk }}>{t(lang, 'shareSummary')}</Text>
        </Pressable>
      ) : null}
      {canShare ? <CopyButton testID="assistant-copy-summary" text={summary} kind="assistant" /> : null}
      {canEdit ? (
        <Pressable testID="assistant-change-search" accessibilityRole="button" style={styles.footAction}
          onPress={() => onChangeSearch?.(changeSearchAction?.query ?? query)}>
          <Icon name="edit" size={18} color={colors.primaryInk} />
          <Text variant="caption" weight="bold" style={{ color: colors.primaryInk }}>{changeSearchAction?.label || t(lang, 'changeSearch')}</Text>
        </Pressable>
      ) : null}
      {footer ? <View style={styles.footEnd}>{footer}</View> : null}
    </View>
  );
}

/** Renders Option B visual accountability/executive/resale assistant responses with inline actions. */
export function AssistantCards({
  response: initialResponse,
  query,
  ar,
  onAssignLead,
  onNudgeLead,
  onNudgeBroker,
  onBookViewing,
  onOpenLead,
  onOpenUnit,
  onPivotPrimary,
  onNavigateLink,
  onOpenQueue,
  onShareSummary,
  onViewAllMarkets,
  onChangeSearch,
  onSelectOption,
  extraFooter,
  footer,
  embedded,
  leadLine,
}: {
  response: AssistantQueryResponse;
  query: string;
  ar: boolean;
  onAssignLead: (ref: string, brokerId: string, version?: number) => Promise<void>;
  onNudgeLead: (ref: string) => Promise<void>;
  onNudgeBroker?: (id: string) => Promise<void>;
  onBookViewing?: (ref: string, at: string) => void;
  onOpenLead: (ref: string) => void;
  onOpenUnit: (code: string) => void;
  onPivotPrimary: (q: string) => void;
  onNavigateLink: (screen: string, params?: Record<string, unknown>) => void;
  onOpenQueue: (queue: LeadQueue) => void;
  onShareSummary?: () => void;
  onViewAllMarkets?: (q: string) => void;
  onChangeSearch?: (q: string) => void;
  onSelectOption?: (query: string) => void;
  /** Rendered inside the answer card, after the actions (choices, follow-ups, confirm). */
  extraFooter?: React.ReactNode;
  /** Rendered at the end of the footer row, after share, copy and edit search (the thumbs). */
  footer?: React.ReactNode;
  /** Inside a chat turn: no own scroll view, and the turn supplies the opening line. */
  embedded?: boolean;
  leadLine?: string;
}) {
  const { colors } = useTheme();
  const lang = langOf(ar);
  const [reassigned, setReassigned] = useState<Record<string, string>>({});
  const [nudged, setNudged] = useState<Record<string, boolean>>({});
  const [nudgedBrokers, setNudgedBrokers] = useState<Record<string, boolean>>({});
  const busyLockRef = useRef<Record<string, boolean>>({});
  const [busyRefs, setBusyRefs] = useState<Record<string, boolean>>({});
  const [rowErrors, setRowErrors] = useState<Record<string, string>>({});
  const [actionError, setActionError] = useState<string | null>(null);
  const [queueRefresh, setQueueRefresh] = useState<{
    source: AssistantQueryResponse;
    response?: AssistantQueryResponse;
    status: 'loading' | 'error' | 'done';
  }>();
  const refreshOrder = useRef(0);
  const [confirmation, setConfirmation] = useState<string | null>(null);
  const refresh = queueRefresh?.source === initialResponse ? queueRefresh : undefined;
  const response = refresh?.response ?? initialResponse;
  const refreshQueues = async () => {
    if (initialResponse.intent !== 'crm_owner_priorities') return;
    const order = ++refreshOrder.current;
    setQueueRefresh((previous) => ({ source: initialResponse, response: previous?.source === initialResponse ? previous.response : undefined, status: 'loading' }));
    try {
      const next = await api.assistantQuery({ q: query, lang, mode: 'reports' });
      if (next.intent !== 'crm_owner_priorities') throw new Error('Queue response unavailable');
      if (refreshOrder.current === order) {
        setQueueRefresh({ source: initialResponse, response: next, status: 'done' });
        setReassigned({});
      }
    } catch {
      if (refreshOrder.current === order) setQueueRefresh((previous) => previous?.source === initialResponse ? { ...previous, status: 'error' } : previous);
    }
  };
  const viewAllMarketsAction = response.actions?.find((a) => a.kind === 'view_all_markets');
  const pivotAction = response.actions?.find((a) => a.kind === 'pivot_mode');
  const showPivot = Boolean(response.suggestPrimary || pivotAction);
  const cardQueues = new Set((response.cards ?? []).flatMap((c) => (c.kind === 'stuck_leads' && c.queue ? [c.queue] : [])));
  const queueActions = (response.actions ?? []).filter((a): a is Extract<typeof a, { kind: 'open_queue' }> => a.kind === 'open_queue' && !cardQueues.has(a.queue));
  const appliedFilters = response.understood?.appliedFilters ?? [];

  const formatActionError = (e: unknown): string => {
    if (e instanceof ApiClientError && e.status === 409) {
      return t(lang, 'ac_conflict');
    }
    return errorText(e, lang);
  };

  const clearRowError = (ref: string) => {
    setRowErrors((prev) => {
      if (!prev[ref]) return prev;
      const next = { ...prev };
      delete next[ref];
      return next;
    });
  };

  const handleAssign = async (ref: string, brokerId: string, brokerName: string, version?: number) => {
    if (busyLockRef.current[ref]) return;
    busyLockRef.current[ref] = true;
    setBusyRefs((prev) => ({ ...prev, [ref]: true }));
    setActionError(null);
    clearRowError(ref);
    try {
      await onAssignLead(ref, brokerId, version);
      setReassigned((prev) => ({ ...prev, [ref]: brokerName }));
      if (initialResponse.intent === 'crm_owner_priorities') {
        setConfirmation(fill(t(lang, 'ac_queueAssigned'), { name: brokerName }));
        await refreshQueues();
      }
    } catch (e) {
      const msg = formatActionError(e);
      setRowErrors((prev) => ({ ...prev, [ref]: msg }));
      setActionError(msg);
    } finally {
      busyLockRef.current[ref] = false;
      setBusyRefs((prev) => ({ ...prev, [ref]: false }));
    }
  };

  const handleNudge = async (ref: string) => {
    if (busyLockRef.current[ref]) return;
    busyLockRef.current[ref] = true;
    setBusyRefs((prev) => ({ ...prev, [ref]: true }));
    setActionError(null);
    clearRowError(ref);
    try {
      await onNudgeLead(ref);
      setNudged((prev) => ({ ...prev, [ref]: true }));
      if (initialResponse.intent === 'crm_owner_priorities') {
        setConfirmation(t(lang, 'ac_nudgeSent'));
        await refreshQueues();
      }
    } catch (e) {
      const msg = formatActionError(e);
      setRowErrors((prev) => ({ ...prev, [ref]: msg }));
      setActionError(msg);
    } finally {
      busyLockRef.current[ref] = false;
      setBusyRefs((prev) => ({ ...prev, [ref]: false }));
    }
  };

  /** One broker nudge: 'sent', 'limited' (429, nudged a moment ago) or 'failed'. */
  const nudgeOne = async (id: string): Promise<'sent' | 'limited' | 'failed'> => {
    try {
      await onNudgeBroker?.(id);
      setNudgedBrokers((prev) => ({ ...prev, [id]: true }));
      return 'sent';
    } catch (e) {
      if (e instanceof ApiClientError && e.status === 429) {
        setNudgedBrokers((prev) => ({ ...prev, [id]: true }));
        return 'limited';
      }
      setActionError(formatActionError(e));
      return 'failed';
    }
  };
  const handleNudgeBroker = async (id: string) => {
    const r = await nudgeOne(id);
    if (r === 'failed') { failed(); return; }
    sent();
    toast(t(lang, r === 'sent' ? 'ac_nudgeSent' : 'ac_alreadyNudged'));
  };
  const handleNudgeAll = async (ids: string[]) => {
    let ok = 0;
    let skipped = 0;
    for (const id of ids) {
      const r = await nudgeOne(id);
      if (r === 'sent') ok += 1; else if (r === 'limited') skipped += 1;
    }
    sent();
    toast(fill(t(lang, 'ac_nudgeAllDone'), { n: ok }) + (skipped ? fill(t(lang, 'ac_nudgeAllSkip'), { k: skipped }) : ''));
  };

  const Root: React.ElementType = embedded ? View : ScrollView;
  const rootProps = embedded ? { style: styles.embedded } : { keyboardShouldPersistTaps: 'handled', contentContainerStyle: styles.container };

  return (
    <Root {...rootProps}>
      {confirmation ? <Text testID="assistant-queue-confirmation" accessibilityLiveRegion="polite" variant="bodySm">{confirmation}</Text> : null}
      {refresh?.status === 'loading' ? <Text accessibilityLiveRegion="polite" variant="bodySm">{t(lang, 'ac_queueRefreshing')}</Text> : null}
      {refresh?.status === 'error' ? (
        <View>
          <Text accessibilityLiveRegion="polite" variant="bodySm">{t(lang, 'ac_queueRefreshFailed')}</Text>
          <Button testID="assistant-queue-retry" size="sm" variant="quiet" label={t(lang, 'retry')} onPress={refreshQueues} />
        </View>
      ) : null}

      {actionError ? <Text testID="assistant-action-error" variant="bodySm" style={{ color: colors.danger }}>{actionError}</Text> : null}

      {appliedFilters.length ? (
        <Text testID="assistant-understood" variant="caption" style={{ color: colors.muted }}>{appliedFilters.join(' · ')}</Text>
      ) : null}

      <SectionCard testID="assistant-answer">
        <View style={styles.headerCopy}>
          <Text variant="heading" testID="assistant-headline" accessibilityRole="header" style={{ color: colors.text }}>{refresh?.response ? response.headline : leadLine ?? response.headline}</Text>
          {response.windowLabel ? <Text variant="bodySm" style={{ color: colors.muted }}>{response.windowLabel}</Text> : null}
        </View>

        {(response.cards ?? []).map((card, i) => (
          <CardBody
            key={`${card.kind}-${i}`}
            card={card}
            ar={ar}
            reassigned={reassigned}
            nudged={nudged}
            nudgedBrokers={nudgedBrokers}
            busyRefs={busyRefs}
            rowErrors={rowErrors}
            onAssign={(ref, id, name, version) => { handleAssign(ref, id, name, version); }}
            onNudge={(ref) => { handleNudge(ref); }}
            onNudgeBroker={onNudgeBroker ? (id) => { handleNudgeBroker(id); } : undefined}
            onNudgeAll={onNudgeBroker ? (ids) => { handleNudgeAll(ids); } : undefined}
            onBook={onBookViewing}
            onOpenQueue={onOpenQueue}
            onOpenLead={onOpenLead}
            onSelectOption={onSelectOption}
            onNavigate={onNavigateLink}
          />
        ))}

        <AssistantActions response={response} query={query} ar={ar} onViewAllMarkets={onViewAllMarkets} onPivotPrimary={onPivotPrimary} />

        {(queueActions.length || response.links?.length) ? (
          <View style={styles.actions}>
            {queueActions.map((a, i) => (
              <Button key={`act-${i}`} variant="secondary" label={a.label} onPress={() => onOpenQueue(a.queue as LeadQueue)} />
            ))}
            {response.links?.map((l, i) => (
              <Button key={`lnk-${i}`} variant="secondary" label={l.label} onPress={() => onNavigateLink(l.screen, l.params)} />
            ))}
          </View>
        ) : null}

        {extraFooter}
        {response.intent === 'unit_search' && !response.cards.length && !response.units?.items?.length && !extraFooter && !viewAllMarketsAction && !showPivot ? (
          <Text style={{ color: colors.muted }}>{t(lang, 'noResults')}</Text>
        ) : null}

        <AnswerFooter response={response} query={query} lang={lang} onShareSummary={onShareSummary} onChangeSearch={onChangeSearch} footer={footer} />
      </SectionCard>

      {response.units?.items?.length ? (
        <View style={styles.unitList}>
          {response.units.items.map((u) => (
            <UnitCard key={u.id} unit={u} lang={lang} onPress={() => onOpenUnit(u.code)} />
          ))}
        </View>
      ) : null}
    </Root>
  );
}

const styles = StyleSheet.create({
  embedded: { gap: spacing.md },
  container: { padding: spacing.lg, paddingBottom: 110, gap: spacing.md },
  headerCopy: { gap: spacing.xs },
  badgeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  rowItem: { paddingVertical: spacing.sm, gap: spacing.xs },
  rowTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm },
  rowWho: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexShrink: 1 },
  rowName: { flexShrink: 1 },
  actionsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, paddingTop: spacing.xs },
  actions: { gap: spacing.sm },
  choiceRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44, paddingVertical: spacing.sm, gap: spacing.sm, borderTopWidth: StyleSheet.hairlineWidth },
  choiceLabel: { flex: 1 },
  choiceButton: { flexDirection: 'row', alignItems: 'center', minHeight: 48, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, gap: spacing.sm, borderWidth: 1, borderRadius: radius.md },
  footer: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.xs, paddingTop: spacing.sm, borderTopWidth: StyleSheet.hairlineWidth },
  footAction: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, minHeight: 44, paddingHorizontal: spacing.xs },
  footEnd: { marginStart: 'auto' },
  unitList: { gap: spacing.sm },
});
