import React, { useRef, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { AR_LOCALE, ApiClientError, type AssistantCard, type AssistantMode, type AssistantQueryResponse, type LeadQueue } from '@wehdathub/shared';
import { api } from '../api';
import { errorText } from '../errors';
import { t } from '../i18n';
import { sent, failed } from '../haptics';
import { useTheme } from '../theme';
import { AppText as Text } from './AppText';
import { Button } from './Button';
import { SegmentedControl } from './Charts';
import { SectionCard } from './SectionCard';
import { BarBreakdown } from './charts/BarBreakdown';
import { TodayDetails } from './TodayDetails';
import { UnitCard } from './UnitCard';
import { toast } from './Toast';
import { langOf, fill, CardBody, AssistantActions, AnswerFooter } from './AssistantCards.parts';
import { styles } from './AssistantCards.styles';

export { ChoiceButton, ChoiceRow, AssistantActions, AnswerFooter } from './AssistantCards.parts';

/** An Arabic line that starts with a Latin name is otherwise laid out left to right. */
const rtlFirst = (text: string, ar: boolean) => (ar && /^[A-Za-z]/.test(text) ? `\u200F${text}` : text);

/** Renders Option B visual accountability/executive/resale assistant responses with inline actions. */
export function AssistantCards({
  response: initialResponse,
  query,
  ar,
  onAssignLead,
  onNudgeLead,
  onNudgeBroker,
  onOpenLead,
  onOpenUnit,
  onPivotPrimary,
  onNavigateLink,
  onOpenQueue,
  onShareSummary,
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
  onOpenLead: (ref: string) => void;
  onOpenUnit: (code: string) => void;
  onPivotPrimary: (q: string, mode?: AssistantMode) => void;
  onNavigateLink: (screen: string, params?: Record<string, unknown>) => void;
  onOpenQueue: (queue: LeadQueue) => void;
  onShareSummary?: () => void;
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

  const [priceType, setPriceType] = useState<'sale' | 'rent'>('sale');
  const hasSaleCards = (response.cards ?? []).some((c) => (c.kind === 'price_range' || c.kind === 'bar_breakdown') && c.listingType === 'sale');
  const hasRentCards = (response.cards ?? []).some((c) => (c.kind === 'price_range' || c.kind === 'bar_breakdown') && c.listingType === 'rent');
  const showPriceSwitch = response.intent === 'crm_prices' && hasSaleCards && hasRentCards;
  const visibleCards = showPriceSwitch
    ? (response.cards ?? []).filter((c) => !('listingType' in c && c.listingType) || c.listingType === priceType)
    : (response.cards ?? []);

  // A broker chart that belongs to a queue row is drawn inside it, not again below.
  const queueRows = new Set(visibleCards.flatMap((c) => (c.kind === 'stuck_leads' && c.queue ? [c.queue as string] : [])));
  const brokerCharts = visibleCards.flatMap((c) => (c.kind === 'bar_breakdown' && c.queue && queueRows.has(c.queue) ? [c] : []));
  // Showing rows carry their own times, and the headline the count: the tiles (kept for the web and older builds) would repeat it.
  const timedShowings = response.intent === 'crm_viewings' && visibleCards.some((c) => c.kind === 'stuck_leads' && c.items.some((i) => i.when));
  const cardsOutside = visibleCards.filter((c) => !(brokerCharts as AssistantCard[]).includes(c) && !(timedShowings && c.kind === 'metric_row'));

  // Several queue rows each open their own list: the same buttons again below would only repeat "show all".
  const inRow = (queue?: unknown) => typeof queue === 'string' && queueRows.size > 1 && queueRows.has(queue);
  const bottomActions = queueActions.filter((a) => !inRow(a.queue));
  // A list button that would open nothing ("… · 0") is not offered.
  const bottomLinks = (response.links ?? []).filter((l) => !(l.screen === 'LeadsList' && (inRow(l.params?.queue) || / · 0$/.test(l.label))));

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

      {/* A unit answer already reads its filters under the headline, in words. */}
      {appliedFilters.length && !(response.units && response.windowLabel) ? (
        <Text testID="assistant-understood" variant="caption" style={{ color: colors.muted }}>{appliedFilters.join(' · ')}</Text>
      ) : null}

      <SectionCard testID="assistant-answer">
        {/* A confirm card says who and what in its own rows. */}
        {response.preview?.title ? null : (
          <View style={styles.headerCopy}>
            <Text variant="heading" testID="assistant-headline" accessibilityRole="header" style={{ color: colors.text }}>{rtlFirst(refresh?.response ? response.headline : leadLine ?? response.headline, ar)}</Text>
            {response.windowLabel ? <Text variant="bodySm" style={{ color: colors.muted }}>{response.windowLabel}</Text> : null}
          </View>
        )}

        {showPriceSwitch ? (
          <View style={styles.priceSwitchWrap}>
            <SegmentedControl testID="price-mode-switch" value={priceType} onChange={setPriceType}
              options={[{ value: 'sale', label: t(lang, 'sale') }, { value: 'rent', label: t(lang, 'rent') }]} />
          </View>
        ) : null}

        {/* "Your day" is Home's own list (filters, call, WhatsApp), for the asker. */}
        {response.widget === 'agenda' ? <TodayDetails part="agenda" scope="me" brief={{ ops: false, units: false, viewing: null }} /> : cardsOutside.map((card, i, all) => {
          const inside = card.kind === 'stuck_leads' && card.queue ? brokerCharts.find((c) => c.queue === card.queue) : undefined;
          const hasBottomQueueLink = card.kind === 'stuck_leads' && Boolean(card.queue && (
            queueActions.some((a) => a.queue === card.queue) ||
            response.links?.some((l) => l.screen === 'LeadsList' && l.params?.queue === card.queue)
          ));
          return (
          <CardBody
            key={`${card.kind}-${i}`}
            card={card}
            ar={ar}
            collapsibleStuck={all.filter((c) => c.kind === 'stuck_leads').length > 1}
            hasBottomQueueLink={hasBottomQueueLink}
            // No title: the row it sits in already names the queue.
            breakdown={inside ? <BarBreakdown card={{ ...inside, title: '' }} num={(v) => v.toLocaleString(ar ? AR_LOCALE : 'en-US')} onNavigate={onNavigateLink} /> : undefined}
            reassigned={reassigned}
            nudged={nudged}
            nudgedBrokers={nudgedBrokers}
            busyRefs={busyRefs}
            rowErrors={rowErrors}
            onAssign={(ref, id, name, version) => { handleAssign(ref, id, name, version); }}
            onNudge={(ref) => { handleNudge(ref); }}
            onNudgeBroker={onNudgeBroker ? (id) => { handleNudgeBroker(id); } : undefined}
            onNudgeAll={onNudgeBroker ? (ids) => { handleNudgeAll(ids); } : undefined}
            onOpenQueue={onOpenQueue}
            onOpenLead={onOpenLead}
            onSelectOption={onSelectOption}
            onNavigate={onNavigateLink}
          />
          );
        })}

        <AssistantActions response={response} query={query} ar={ar} onPivotPrimary={onPivotPrimary} />

        {(bottomActions.length || bottomLinks.length) ? (
          <View style={styles.actions}>
            {bottomActions.map((a, i) => (
              <Button key={`act-${i}`} size="sm" variant="secondary" label={a.label} onPress={() => onOpenQueue(a.queue as LeadQueue)} />
            ))}
            {bottomLinks.map((l, i) => (
              <Button key={`lnk-${i}`} size="sm" variant="secondary" label={l.label} onPress={() => onNavigateLink(l.screen, l.params)} />
            ))}
          </View>
        ) : null}

        {extraFooter}
        {response.intent === 'unit_search' && !response.cards.length && !response.units?.items?.length && !extraFooter && !showPivot ? (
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
