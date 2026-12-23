import React, { useEffect, useRef, useState } from 'react';
import { PressableScale } from '../components/PressableScale';
import { useQueryClient } from '@tanstack/react-query';
import { api } from '../api';
import { errorText } from '../errors';
import { ScrollView, StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import type { AssistantFeedbackReason, AssistantQueryResponse, AssistantSuggestion, Lang, UnitStatus } from '@wehdathub/shared';
import { AskResults } from '../components/AskResults';
import { AnswerFooter, AssistantActions, AssistantCards, ChoiceButton, ChoiceRow } from '../components/AssistantCards';
import { AppText as Text } from '../components/AppText';
import { Button } from '../components/Button';
import { ChoiceSheet } from '../components/Sheet';
import { toast } from '../components/Toast';
import { Icon } from '../components/Icon';
import { SectionCard } from '../components/SectionCard';
import { SaveSearchButton } from '../components/SaveSearchButton';
import { SkeletonCard } from '../components/Skeleton';
import { UnitHeroCard, HERO_CARD_WIDTH } from '../components/UnitHeroCard';
import { filtersFromUnderstood, matchReasons, type MatchFilters } from '../matchReasons';
import { track } from '../analytics';
import { enter } from '../motion';
import { t, type StringKey } from '../i18n';
import { radius, spacing, useTheme } from '../theme';
import { UnitNotes } from './FullResults';
import { ReportInline } from './ReportInline';
import { leadLine, SHOWN_UNITS } from './phrasing';
import { useUnitShare } from './useUnitShare';
import type { Turn, TurnSource } from './thread';

type CardProps = Omit<React.ComponentProps<typeof AssistantCards>, 'response' | 'query' | 'ar' | 'embedded' | 'leadLine'>;

export interface TurnHandlers {
  cards: CardProps;
  onSend: (q: string, source: TurnSource, fromAnswer?: Turn) => void;
  onRetry: (id: string) => void;
  onSelect?: (id: string, selection: string) => void;
  /** Search the same words again, e.g. without the ones the server did not know. */
  onSearchAnyway: (id: string) => void;
  onSeeAll: (turn: Turn, status?: UnitStatus) => void;
  onOpenUnit: (code: string) => void;
  onOpenProject: (id: string, name: string) => void;
  onUseFilters: () => void;
  onRate: (id: string, reason: AssistantFeedbackReason) => void;
  onOpenReport: (turn: Turn) => void;
}

const TOO_MANY = 30;
const NARROWING = ['narrowReady', 'narrowCompound', 'narrowCheapest'] as const;

function Dot({ delay, reduced }: { delay: number; reduced: boolean }) {
  const { colors } = useTheme();
  const o = useSharedValue(reduced ? 0.6 : 0.3);
  useEffect(() => {
    if (reduced) return;
    o.value = withDelay(delay, withRepeat(withSequence(withTiming(1, { duration: 400, easing: Easing.inOut(Easing.ease) }), withTiming(0.3, { duration: 400, easing: Easing.inOut(Easing.ease) })), -1));
  }, [delay, o, reduced]);
  const style = useAnimatedStyle(() => ({ opacity: o.value }));
  return <Animated.View style={[styles.dot, { backgroundColor: colors.muted }, style]} />;
}

/** Three dots that pulse in turn; still when the phone asks for reduced motion. */
export function ThinkingBubble({ lang }: { lang: Lang }) {
  const { colors } = useTheme();
  const reduced = useReducedMotion();
  return (
    <View testID="thinking-bubble" accessibilityRole="progressbar" accessibilityLabel={t(lang, 'assistantThinking')} style={[styles.thinking, { backgroundColor: colors.cardSubtle }]}>
      {[0, 160, 320].map((d) => <Dot key={d} delay={d} reduced={reduced} />)}
    </View>
  );
}

/** Renders nothing; counts one clarify prompt shown. */
function ClarifyShown({ kind }: { kind: string }) {
  useEffect(() => { track('clarify_shown', { kind }); }, [kind]);
  return null;
}

function UnitResults({ turn, lang, h }: { turn: Turn; lang: Lang; h: TurnHandlers }) {
  const { colors } = useTheme();
  const share = useUnitShare();
  const r = turn.response!;
  const units = r.units!;
  const hasSuggestions = Boolean(r.suggestions?.length);
  const counts = r.statusCounts ?? units.counts;
  const extra = counts ? (counts.sold ?? 0) + (counts.archived ?? 0) : 0;
  const filters: MatchFilters = { ...filtersFromUnderstood(r.understood), areaQuery: r.nextContext?.areaQuery, maxPrice: r.nextContext?.maxPrice ?? filtersFromUnderstood(r.understood).maxPrice };
  const top = units.items.slice(0, SHOWN_UNITS);
  if (units.status === 'ask') {
    return (
      <View style={styles.block}>
        <ClarifyShown kind="ask" />
        <Text variant="heading" style={{ color: colors.text }}>{t(lang, 'askTitle')}</Text>
        <Text weight="bold" style={{ color: colors.accentInk }}>{[...(units.ask?.terms ?? []), ...(units.ask?.numbers ?? []).map(String)].join(' · ')}</Text>
        <Button label={t(lang, 'askSearchAnyway')} onPress={() => h.onSearchAnyway(turn.id)} />
        <Button label={t(lang, 'askEdit')} variant="secondary" onPress={() => h.cards.onChangeSearch?.(turn.question)} />
      </View>
    );
  }
  if (units.status === 'small_talk' || units.status === 'other') return <Text style={{ color: colors.muted }}>{t(lang, 'searchHint')}</Text>;
  if (units.status === 'listing') return <Text style={{ color: colors.muted }}>{t(lang, 'listingHint')}</Text>;
  return (
    <View style={styles.block}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.carousel}>
        {top.map((u) => (
          <View key={u.id} style={{ width: HERO_CARD_WIDTH }}>
            <UnitHeroCard unit={u} lang={lang} reasons={matchReasons(u, filters, lang)} onPress={h.onOpenUnit} onShare={share.open} />
          </View>
        ))}
      </ScrollView>
      {share.modal}
      <UnitNotes data={units} lang={lang} />
      {units.f && units.total > 0 ? <SaveSearchButton f={units.f} /> : null}
      <Button testID="see-all" variant="secondary" label={t(lang, 'seeAllN').replace('{n}', String(units.total))} onPress={() => h.onSeeAll(turn)} />
      {extra > 0 ? (
        <Button testID="more-statuses" size="sm" variant="secondary" label={t(lang, 'moreStatuses').replace('{sold}', String(counts?.sold ?? 0)).replace('{archived}', String(counts?.archived ?? 0))}
          onPress={() => h.onSeeAll(turn, (counts?.sold ?? 0) > 0 ? 'sold' : 'archived')} />
      ) : null}
      {units.total > TOO_MANY && !hasSuggestions ? (
        <View testID="narrowing-chips">
          {NARROWING.map((k) => <ChoiceRow key={k} label={t(lang, k)} icon="send" chevron={false} onPress={() => h.onSend(`${turn.question} ${t(lang, k)}`, 'chip')} />)}
        </View>
      ) : null}
      <AssistantActions response={r} query={turn.question} ar={lang === 'ar'} onPivotPrimary={h.cards.onPivotPrimary} />
    </View>
  );
}

/** Follow-up questions in their own card below the answer, as direct-action rows. */
function Suggestions({ items, onSend, intent, lang }: { items: AssistantSuggestion[]; onSend: TurnHandlers['onSend']; intent: string; lang: Lang }) {
  return (
    <SectionCard testID="suggestions" title={t(lang, 'askNext')}>
      {items.map((s, i) => <ChoiceRow key={`${s.q}-${i}`} label={s.label} icon="send" chevron={false} onPress={() => { track('suggestion_tapped', { intent }); onSend(s.q, 'chip'); }} />)}
    </SectionCard>
  );
}

/** "Units or clients?": the two choices as two clear buttons, the first one primary. */
function ClarifyChoice({ items, onSend }: { items: AssistantSuggestion[]; onSend: TurnHandlers['onSend'] }) {
  return (
    <View testID="clarify-choice" style={styles.block}>
      {items.map((s, i) => (
        <Button key={`${s.q}-${i}`} testID={`clarify-choice-${i}`} variant={i === 0 ? 'primary' : 'secondary'} label={s.label} onPress={() => { track('suggestion_tapped', { intent: 'clarify' }); onSend(s.q, 'chip'); }} />
      ))}
    </View>
  );
}

/** A small thumbs-down at the end of an answer: pick why, and the answer is marked as rated. */
function FeedbackButton({ turn, lang, onRate }: { turn: Turn; lang: Lang; onRate: TurnHandlers['onRate'] }) {
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  // Mounted on the first tap, so a thread of answers does not carry a modal each.
  const [used, setUsed] = useState(false);
  const pick = (reason: AssistantFeedbackReason) => () => { onRate(turn.id, reason); toast(t(lang, 'fbThanks')); };
  return (
    <>
      <PressableScale soft testID="answer-thumb-down" accessibilityRole="button" accessibilityLabel={t(lang, turn.rated ? 'fbDone' : 'fbLabel')} accessibilityState={{ disabled: Boolean(turn.rated), selected: Boolean(turn.rated) }}
        disabled={turn.rated} hitSlop={spacing.sm} onPress={() => { setUsed(true); setOpen(true); }} style={styles.thumb}>
        <Icon name="thumb-down" size={18} color={turn.rated ? colors.primaryInk : colors.muted} fill={turn.rated ? colors.primaryInk : undefined} />
      </PressableScale>
      {used ? <ChoiceSheet testID="feedback-sheet" cancelLabel={t(lang, 'cancel')} onClose={() => setOpen(false)}
        ask={open ? { title: t(lang, 'fbTitle'), actions: [
          { label: t(lang, 'fbWrong'), onPress: pick('wrong'), testID: 'feedback-wrong' },
          { label: t(lang, 'fbNotAsked'), onPress: pick('not_asked'), testID: 'feedback-not-asked' },
          { label: t(lang, 'fbOther'), onPress: pick('other'), testID: 'feedback-other' },
        ] } : null} /> : null}
    </>
  );
}

/** The confirm card: what will change, for whom, and buttons named for the action. */
function CommandConfirmation({ actionId, preview, lang, onOpenLead, onNext }: {
  actionId: string; preview: NonNullable<AssistantQueryResponse['preview']>; lang: Lang; onOpenLead?: (ref: string) => void; onNext: (q: string) => void;
}) {
  const { colors } = useTheme();
  const ref = preview.ref ?? preview.name;
  const queries = useQueryClient();
  const inFlight = useRef(false);
  const [pending, setPending] = useState(false);
  const [done, setDone] = useState<'saved' | 'cancelled' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const finish = async (confirm: boolean) => {
    if (inFlight.current || done) return;
    inFlight.current = true;
    setPending(true);
    setError(null);
    try {
      const result = await (confirm ? api.assistantConfirm(actionId) : api.assistantCancel(actionId));
      if (!result.ok) throw new Error(lang === 'ar' ? 'التغيير لسه ما اتأكدش. جرب تاني.' : 'The change is still unconfirmed. Try again.');
      if (!confirm && 'confirmStatus' in result && result.confirmStatus !== 'cancelled') {
        throw new Error(lang === 'ar' ? 'مقدرناش نلغي الطلب. راجع حالة التعديل.' : 'The request could not be cancelled. Check the current status.');
      }
      setDone(confirm ? 'saved' : 'cancelled');
      if (confirm) {
        for (const key of ['leads', 'lead', 'today', 'dashboard']) queries.invalidateQueries({ queryKey: [key] });
      }
    } catch (err) {
      setError(errorText(err, lang));
    } finally {
      inFlight.current = false;
      setPending(false);
    }
  };
  return (
    <View style={styles.block}>
      {preview.title ? (
        <View testID="confirm-summary">
          <Text variant="caption" style={{ color: colors.muted }}>{preview.title}</Text>
          <Text testID="assistant-headline" accessibilityRole="header" variant="heading" style={{ color: colors.text }}>{preview.name}</Text>
          {preview.ref ? <Text variant="caption" style={{ color: colors.muted }}>{preview.ref}</Text> : null}
        </View>
      ) : null}
      {preview.rows?.map((row) => (
        <View key={row.label}>
          <Text variant="caption" style={{ color: colors.muted }}>{row.label}</Text>
          <Text variant="body" weight="bold" style={{ color: colors.text }}>{row.value}</Text>
        </View>
      ))}
      {done ? (
        <>
          <Text testID="helper-done" accessibilityRole="alert" weight="bold" style={{ color: done === 'saved' ? colors.okInk : colors.muted }}>
            {done === 'saved' ? `✓ ${preview.done ?? t(lang, 'rulesSaved')}` : (lang === 'ar' ? 'اتلغى التعديل.' : 'Change cancelled.')}
          </Text>
          {done === 'saved' && preview.next ? <Button testID="helper-next" label={preview.next.label} onPress={() => onNext(preview.next!.q)} /> : null}
          {done === 'saved' && ref && onOpenLead ? <Button testID="helper-open" variant="secondary" label={lang === 'ar' ? 'افتح العميل' : 'Open client'} onPress={() => onOpenLead(ref)} /> : null}
        </>
      ) : (
        <>
          {preview.title ? null : <Text testID="helper-action" weight="bold">{t(lang, `hp_${preview.kind}` as StringKey)}</Text>}
          <Button testID="helper-confirm" disabled={pending} label={preview.confirm ?? t(lang, 'slaConfirm')} onPress={() => { finish(true); }} />
          <Button testID="helper-cancel" disabled={pending} variant="secondary" label={t(lang, 'cancel')} onPress={() => { finish(false); }} />
        </>
      )}
      {error ? <Text accessibilityRole="alert">{error}</Text> : null}
    </View>
  );
}

function Answer({ turn, lang, h }: { turn: Turn; lang: Lang; h: TurnHandlers }) {
  const { colors } = useTheme();
  const r = turn.response!;
  const line = leadLine(turn.id, lang, r);
  const unitView = r.intent === 'unit_search' && r.units && r.units.status !== 'none';
  const quickReader = r.units?.source === 'fallback' && /QUOTA|AI_OFF/.test(r.units.aiError ?? '');
  const primary = r.intent === 'primary_answer';
  const projects = r.projects && (r.projects.total_projects > 0 || (r.projects.total_incomplete ?? 0) > 0 || (r.projects.incomplete_projects?.length ?? 0) > 0) ? r.projects : undefined;
  const feedback = <FeedbackButton turn={turn} lang={lang} onRate={h.onRate} />;
  const choices = r.choices?.length && !unitView ? (
    <View testID="answer-choices">
      {r.choices.map((choice) => <ChoiceButton key={choice.id} testID={`answer-choice-${choice.id}`} label={choice.label} role={choice.role} avatarUrl={choice.avatarUrl} onPress={() => h.onSelect?.(turn.id, choice.id)} />)}
    </View>
  ) : null;
  const suggestions = r.clarifyKind !== 'units_or_clients' && r.suggestions?.length
    ? <Suggestions items={r.suggestions} onSend={(q, source) => h.onSend(q, source, turn)} intent={r.intent} lang={lang} />
    : null;
  const followUps = (
    <>
      {choices}
      {r.preview && r.actionId ? <CommandConfirmation actionId={r.actionId} preview={r.preview} lang={lang} onOpenLead={h.cards.onOpenLead} onNext={(q) => h.onSend(q, 'chip', turn)} /> : null}
      {r.clarifyKind === 'units_or_clients' && r.suggestions?.length === 2
        ? <ClarifyChoice items={r.suggestions} onSend={h.onSend} />
        : null}
    </>
  );
  const askResults = primary || projects ? <AskResults showStatus hideAnswerLine={Boolean(projects)} q={turn.question} initial={projects} onOpenProject={(id, name) => h.onOpenProject(id, name)} /> : null;
  const hasFollowUps = Boolean(choices || (r.preview && r.actionId) || (r.clarifyKind === 'units_or_clients' && r.suggestions?.length === 2));
  return (
    <View style={styles.answer}>
      {quickReader ? (
        <View testID="quick-reader-note" style={styles.block}>
          <Text variant="bodySm" style={{ color: colors.muted }}>⚡ {t(lang, 'quickReaderNote')}</Text>
          <Button testID="quick-reader-units" size="sm" variant="secondary" label={t(lang, 'useUnitFilters')} onPress={() => unitView ? h.onSeeAll(turn) : h.onUseFilters()} />
        </View>
      ) : null}
      {unitView ? (
        <>
          <Text testID="assistant-headline" accessibilityRole="header" variant="heading" style={{ color: colors.text }}>{line}</Text>
          <UnitResults turn={turn} lang={lang} h={h} />
          {followUps}
          <AnswerFooter response={r} query={turn.question} lang={lang} unitList onChangeSearch={h.cards.onChangeSearch} footer={feedback} />
          {suggestions}
        </>
      ) : (
        <>
          <AssistantCards
            {...h.cards}
            embedded
            leadLine={line}
            response={r.intent === 'unit_search' ? { ...r, units: undefined } : r.choices?.length ? { ...r, cards: r.cards.filter((card) => card.kind !== 'disambiguate') } : r}
            query={turn.question}
            ar={lang === 'ar'}
            extraFooter={askResults || hasFollowUps ? <>{askResults}{followUps}</> : undefined}
            footer={feedback}
          />
          {suggestions}
        </>
      )}
    </View>
  );
}

/** One question and its answer: the broker's bubble, then thinking, an error with Retry, or the answer. */
export function TurnView({ turn, lang, index, handlers }: { turn: Turn; lang: Lang; index: number; handlers: TurnHandlers }) {
  const { colors } = useTheme();
  return (
    <Animated.View entering={enter(Math.min(index, 3))} style={styles.turn}>
      <View testID={`turn-question-${turn.source}`} style={[styles.bubble, { backgroundColor: colors.primary }]}>
        {turn.source === 'voice' ? <View accessibilityLabel={t(lang, 'voiceQuestion')}><Icon name="mic" size={16} color={colors.onPrimary} /></View> : null}
        <Text style={[styles.bubbleText, { color: colors.onPrimary }]}>{turn.question}</Text>
      </View>
      {turn.status === 'pending' ? (
        <View style={styles.answer}><ThinkingBubble lang={lang} /><SkeletonCard /></View>
      ) : turn.status === 'error' ? (
        <View testID="turn-error" style={[styles.error, { backgroundColor: colors.cardSubtle }]}>
          <Text style={{ color: colors.text }}>{t(lang, 'turnError')}</Text>
          {turn.error ? <Text variant="bodySm" style={{ color: colors.muted }}>{turn.error}</Text> : null}
          <Button testID="turn-retry" size="sm" label={t(lang, 'retry')} onPress={() => handlers.onRetry(turn.id)} />
        </View>
      ) : turn.report ? (
        <ReportInline report={turn.report} lang={lang} onOpenFull={() => handlers.onOpenReport(turn)} />
      ) : turn.response ? <Answer turn={turn} lang={lang} h={handlers} /> : null}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  turn: { gap: spacing.md },
  bubble: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: spacing.sm, maxWidth: '85%', borderRadius: radius.lg, paddingHorizontal: spacing.lg, paddingVertical: spacing.md },
  bubbleText: { flexShrink: 1 },
  answer: { gap: spacing.md },
  thumb: { padding: spacing.xs, minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  block: { gap: spacing.md },
  carousel: { gap: spacing.md, paddingEnd: spacing.lg },
  thinking: { alignSelf: 'flex-start', flexDirection: 'row', gap: spacing.xs, borderRadius: radius.lg, paddingHorizontal: spacing.lg, paddingVertical: spacing.md },
  dot: { width: 8, height: 8, borderRadius: 4 },
  error: { gap: spacing.sm, borderRadius: radius.lg, padding: spacing.lg, alignItems: 'flex-start' },
});
