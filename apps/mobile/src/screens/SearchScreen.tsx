import React, { useCallback, useEffect, useRef, useState } from 'react';
import { PressableScale } from '../components/PressableScale';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { usage } from '../usage';
import { track } from '../analytics';
import { BackHandler, Keyboard, ScrollView, StyleSheet, View } from 'react-native';
import { AppText as Text } from '../components/AppText';
import Animated, { FadeIn, ReduceMotion, useAnimatedScrollHandler, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { useIsFocused, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { AssistantMode, LeadQueue } from '@wehdathub/shared';
import { SearchCreditRings, useSearchCredits } from '../components/SearchCreditRings';
import { currentLang, useAuth } from '../auth';
import { FilterChip } from '../components/FilterChip';
import { ComposerPopover } from '../components/ComposerPopover';
import { Icon } from '../components/Icon';
import { useKeyboardVisible } from '../components/KeyboardLift';
import type { LeadAction } from '../components/SearchLeadAction';
import { SearchShortcuts } from '../components/SearchShortcuts';
import { Sheet } from '../components/Sheet';
import { manyClients, mayBeClientCommand, newRequestId, readLeadCommand } from '../leadCommand';
import { parseSearchIntent } from '../searchCapabilities';
import { forgetHeard } from '../voiceHeard';
import { isHelperCommand, isHelperQuestion, shouldUseAssistantEndpoint } from '../assistant/routing';
import { useRightsState } from '../rights';
import type { SearchIntent } from '../searchCapabilities';
import { SearchPractice } from '../components/SearchPractice';
import type { HomeAssistantContext, HomeScope, HomeWindow } from '@wehdathub/shared';
import { SearchHome, defaultHomeScope } from '../components/SearchHome';
import { HomeRow } from '../components/HomeRow';
import { Button } from '../components/Button';
import { toast } from '../components/Toast';
import { t } from '../i18n';
import type { RootStackParams } from '../navigation';
import { Split, useWide } from '../layout';
import { spacing, useTheme } from '../theme';
import { VoiceBar } from '../components/VoiceBar';
import { CoachMark } from '../components/CoachMark';
import { FullResults } from '../assistant/FullResults';
import { ReportView, type LeadFilters, type ReportKind } from '../assistant/ReportView';
import { ThreadView } from '../assistant/ThreadView';
import type { Turn, TurnSource } from '../assistant/thread';
import { useAssistantThread } from '../assistant/useAssistantThread';
import { sx } from '../sharedStyles';

export { shouldUseAssistantEndpoint } from '../assistant/routing';

const RECENT_KEY = 'wehdathub.recentSearches';

export function SearchScreen({ initialMode, modeStamp }: { initialMode?: AssistantMode; modeStamp?: number } = {}) {
  const { colors } = useTheme();
  const lang = currentLang();
  const nav = useNavigation<NativeStackNavigationProp<RootStackParams>>();
  const ar = lang === 'ar';
  const broker = useAuth((state) => state.broker);
  const recentKey = broker?.id ? `${RECENT_KEY}:${broker.id}` : null;
  const previousIdentity = useRef(recentKey);
  const inSampleOffice = useAuth((s) => s.own !== null);
  const practiceKey = broker?.id && !inSampleOffice ? `search-practice-v1:${broker.id}:${broker.role}` : null;
  const [invitation, setInvitation] = useState<string | null>(null);
  const [practicing, setPracticing] = useState(false);
  const voiceFailedAt = useRef<number | null>(null);
  const micRef = useRef<React.ComponentRef<typeof View>>(null);
  const inputRef = useRef<React.ComponentRef<typeof import('../components/AppText').AppTextInput>>(null);
  const homeScrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const editSearch = (q: string) => {
    setText(q);
    slide.value = withTiming(0, { duration: 150 });
    requestAnimationFrame(() => inputRef.current?.focus());
  };
  useEffect(() => {
    if (!practiceKey) return;
    let active = true;
    AsyncStorage.getItem(practiceKey).then((seen) => {
      if (active && !seen) setInvitation(practiceKey);
    }).catch(() => undefined);
    return () => { active = false; };
  }, [practiceKey]);
  const dismissInvitation = () => {
    setInvitation(null);
    if (practiceKey) AsyncStorage.setItem(practiceKey, '1').catch(() => undefined);
  };
  const startPractice = () => {
    dismissInvitation();
    Keyboard.dismiss();
    setPracticing(true);
  };

  const [mode, setMode] = useState<AssistantMode>(initialMode ?? 'auto');
  const [popoverOpen, setPopoverOpen] = useState(false);
  const [noteOpen, setNoteOpen] = useState(false);
  const credits = useSearchCredits();
  const [submitted, setSubmitted] = useState('');
  const [toolsOpen, setToolsOpen] = useState(false);
  const [action, setAction] = useState<LeadAction>();
  const [report, setReport] = useState<ReportKind | null>(null);
  const { rights, nav: appNav } = useRightsState();
  const [leadFilters, setLeadFilters] = useState<LeadFilters>({});
  const [assignee, setAssignee] = useState<string>();
  const [dealLastMonth, setDealLastMonth] = useState(false);
  const [clarification, setClarification] = useState('');
  const [text, setText] = useState('');
  const [voiceConfirmOrigin, setVoiceConfirmOrigin] = useState<string | null>(null);
  // The search box and mic float at the bottom like a chat app: they slide away on scrolling down and come back on scrolling up.
  const slide = useSharedValue(0);
  const lastY = useSharedValue(0);
  const hidden = useSharedValue(false);
  const reduceMotion = useReducedMotion();
  const keyboardVisible = useKeyboardVisible();
  const keyboardOpen = useSharedValue(false);
  useEffect(() => {
    keyboardOpen.value = keyboardVisible;
    if (keyboardVisible) {
      hidden.value = false;
      slide.value = 0;
    }
  }, [hidden, keyboardOpen, keyboardVisible, slide]);
  // A worklet for the chat lists; Home's plain ScrollView calls it from JS.
  const followScroll = (offset: number) => {
    'worklet';
    const y = Math.max(0, offset);
    const dy = y - lastY.value;
    lastY.value = y;
    if (keyboardOpen.value) return;
    const hide = dy > 6 && y > 60 ? true : dy < -6 || y <= 60 ? false : hidden.value;
    if (hide !== hidden.value) {
      hidden.value = hide;
      slide.value = withTiming(hide ? 220 : 0, { duration: reduceMotion ? 0 : 180 });
    }
  };
  const onScroll = useAnimatedScrollHandler((e) => { followScroll(e.contentOffset.y); });
  const barSlide = useAnimatedStyle(() => ({ transform: [{ translateY: slide.value }] }));

  const clearedRecents = useRef(false);
  const [recent, setRecent] = useState<string[]>([]);
  const rememberRecent = (clean: string) => {
    setRecent((prev) => {
      const next = [clean, ...prev.filter((x) => x !== clean)].slice(0, 3);
      if (recentKey) AsyncStorage.setItem(recentKey, JSON.stringify(next)).catch(() => undefined);
      return next;
    });
  };

  /** Requests that are a report screen, not a chat answer. */
  const showIntent = (intent: SearchIntent, clean = '') => {
    const clarify = (message: string) => { setClarification(message); setReport('clarify'); };
    const denied = () => clarify(t(lang, 'roleDenied'));
    if (intent.kind === 'leads') {
      if (!rights.leads) return denied();
      return thread.addReport(clean, { kind: 'leads', leadFilters: intent.filters });
    }
    if (intent.kind === 'assignee') {
      if (!(rights.manager || rights.agencyOwner || rights.teamLead)) return denied();
      return thread.addReport(clean, { kind: 'leads', assignee: intent.name });
    }
    if (intent.kind === 'deals') {
      return thread.addReport(clean, { kind: 'deals', dealLastMonth: intent.lastMonth });
    }
    return clarify(t(lang, 'clarifySearch'));
  };
  const [homeContext, setHomeContext] = useState<HomeAssistantContext>();
  const [homeWindow, setHomeWindow] = useState<HomeWindow>('week');
  const [homeScope, setHomeScope] = useState<HomeScope>(() => defaultHomeScope(broker?.role));
  const thread = useAssistantThread({ homeContext, brokerId: broker?.id, lang, onIntent: showIntent, onRemember: rememberRecent });
  const { turns, full, busy, transcribing } = thread;
  const wide = useWide();
  const [selectedUnit, setSelectedUnit] = useState<string>();

  /** Another mode starts a new conversation: nothing from the one before is shown or sent. */
  const startFresh = (next: AssistantMode) => {
    thread.reset();
    setReport(null);
    setAction(undefined);
    setSubmitted('');
    setText('');
    setPopoverOpen(false);
    setVoiceConfirmOrigin(null);
    Keyboard.dismiss();
    hidden.value = false;
    slide.value = 0;
    setMode(next);
  };
  const changeMode = (next: AssistantMode) => { if (next !== mode) startFresh(next); };
  // A link such as the old Ask screen's opens this tab already in that mode.
  const linked = useRef(`${initialMode}:${modeStamp}`);
  useEffect(() => {
    const stamp = `${initialMode}:${modeStamp}`;
    if (linked.current === stamp) return;
    linked.current = stamp;
    if (initialMode) startFresh(initialMode);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only a new link resets
  }, [initialMode, modeStamp]);

  const submit = (q: string, source: TurnSource = 'text') => {
    const clean = q.trim();
    if (!clean) return;
    // The server reads the first 500 characters only: hold the send and keep what was typed, instead of cutting it silently.
    if (clean.length > 500) { toast(t(lang, 'queryTooLong').replace('{n}', String(clean.length - 500)), true); return; }
    if (source === 'text' && voiceFailedAt.current !== null) {
      usage('voice_transcript_outcome', true, Date.now() - voiceFailedAt.current, { stage: 'fallback', outcome: 'typed', mode });
      voiceFailedAt.current = null;
    }
    setPopoverOpen(false);
    Keyboard.dismiss();
    setSubmitted(clean);
    hidden.value = false;
    slide.value = 0;
    if (source === 'text') forgetHeard(clean);
    // The typed words leave the composer once the send went through; a failed send keeps them.
    const cleared = () => setText((cur) => (cur.trim() === clean ? '' : cur));
    if (opensCard(clean)) {
      openAction(clean, { command: null });
      cleared();
      return;
    }
    setReport(null);
    thread.send(clean, { source, mode, ...(report === 'leads' || report === 'deals' ? { report } : {}) }).then((ok) => { if (ok) cleared(); });
  };
  // The server previews only explicit note and stage moves (readLeadCommand) and answers questions; every other possible client command opens the card.
  const opensCard = (clean: string) => {
    if (!rights.leads || readLeadCommand(clean) || isHelperQuestion(clean) || isHelperCommand(clean)) return false;
    const intent = parseSearchIntent(clean).kind;
    return mode === 'auto' && (intent === 'search' || intent === 'source') && (manyClients(clean) || mayBeClientCommand(clean, shouldUseAssistantEndpoint(clean, mode)));
  };
  function openAction(clean: string, o: Pick<LeadAction, 'command' | 'forced'>) {
    setSubmitted(clean);
    setAction({ id: newRequestId(), text: clean, ...o });
    setReport('lead-action');
  }
  /** "Search instead" on the card, or the way out of a "which one did you mean". */
  const searchInstead = () => {
    setReport(null);
    thread.send(submitted, { source: 'text', mode, forceSearch: true });
  };
  const sendFrom = (q: string, source: TurnSource, m?: AssistantMode, context?: Parameters<typeof thread.send>[1]['context']) => {
    setText('');
    setSubmitted(q);
    setReport(null);
    thread.send(q, { source, mode: m ?? mode, context });
  };
  /** Quick searches and market buttons: a new conversation in the mode they name. */
  const askFresh = (q: string, next: AssistantMode) => {
    startFresh(next);
    sendFrom(q, 'chip', next, null);
  };
  const fillFresh = (q: string, next: AssistantMode) => {
    startFresh(next);
    setText(q);
  };
  const onVoice = async (file: Parameters<typeof thread.transcribe>[0]) => {
    const heard = await thread.transcribe(file, mode);
    voiceFailedAt.current = heard ? null : Date.now();
    if (!heard) return;
    setText(heard.text);
    if (heard.confirm) { setVoiceConfirmOrigin(heard.text); return; }
    setVoiceConfirmOrigin(null);
    submit(heard.text, 'voice');
  };

  const resetToHome = useCallback(() => {
    voiceFailedAt.current = null;
    Keyboard.dismiss();
    setPracticing(false);
    setText('');
    setSubmitted('');
    setReport(null);
    setToolsOpen(false);
    setAction(undefined);
    setPopoverOpen(false);
    setMode('auto');
    setLeadFilters({});
    setAssignee(undefined);
    setDealLastMonth(false);
    setClarification('');
    hidden.value = false;
    lastY.value = 0;
    slide.value = 0;
    setVoiceConfirmOrigin(null);
    thread.reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reset is stable
  }, [hidden, lastY, slide, thread.reset]);
  const clearChat = () => {
    resetToHome();
    clearedRecents.current = true;
    setRecent([]);
    if (recentKey) AsyncStorage.removeItem(recentKey).catch(() => undefined);
  };
  useEffect(() => {
    let active = true;
    clearedRecents.current = false;
    setRecent([]);
    if (previousIdentity.current !== recentKey) {
      previousIdentity.current = recentKey;
      resetToHome();
    }
    AsyncStorage.removeItem(RECENT_KEY).catch(() => undefined);
    if (recentKey) AsyncStorage.getItem(recentKey).then((raw) => {
      const values = raw ? JSON.parse(raw) : [];
      if (active && !clearedRecents.current && Array.isArray(values)) setRecent(values.filter((value) => typeof value === 'string').slice(0, 3));
    }).catch(() => undefined);
    return () => { active = false; };
  }, [recentKey, resetToHome]);

  const clearDisabled = busy || transcribing || !(submitted || text || report || recent.length || turns.length);
  const atHome = !report && !turns.length && !full;
  const focused = useIsFocused();
  useEffect(() => {
    const addListener = (nav as unknown as { addListener?: (event: string, cb: () => void) => () => void }).addListener;
    if (typeof addListener !== 'function') return undefined;
    // The tab fires tabPress on every press: only a press while already here resets (coming back from another tab keeps the chat).
    return addListener('tabPress', () => { if ((nav as unknown as { isFocused?: () => boolean }).isFocused?.() !== false) resetToHome(); });
  }, [nav, resetToHome]);
  useEffect(() => {
    if (!focused || (!practicing && atHome)) return undefined;
    const sub = BackHandler?.addEventListener?.('hardwareBackPress', () => {
      if (practicing) { Keyboard.dismiss(); setPracticing(false); return true; }
      if (full) { thread.closeFull(); return true; }
      if (report && turns.length) { setReport(null); return true; }
      if (!atHome) { resetToHome(); return true; }
      return false;
    });
    return () => sub?.remove();
  }, [atHome, focused, full, practicing, report, resetToHome, thread, turns.length]);
  const showInvitation = Boolean(invitation && invitation === practiceKey);
  const HOME_REPORT_LABEL = { leads: 'leadsTab', deals: 'closedDeals', dashboard: 'dashboard', ranking: 'brokerRanking' } as const;
  /** A home shortcut answers in the chat like a question would. */
  const openHomeReport = (value: 'leads' | 'deals' | 'dashboard' | 'ranking', queue?: LeadQueue) => {
    setReport(null);
    // The report has no scroll that would bring a hidden search box back.
    hidden.value = false;
    slide.value = 0;
    thread.addReport(t(lang, HOME_REPORT_LABEL[value]), { kind: value, ...(queue ? { leadFilters: { queue } } : {}) });
  };
  /** The full screen for a report shown in the chat. */
  const openFullReport = (turn: Turn) => {
    const r = turn.report;
    if (!r) return;
    setSubmitted(turn.question);
    setLeadFilters(r.leadFilters ?? {});
    setAssignee(r.assignee);
    setDealLastMonth(Boolean(r.dealLastMonth));
    setReport(r.kind);
  };

  if (practicing) return <SearchPractice onClose={() => { Keyboard.dismiss(); setPracticing(false); }} onRunLive={(query, fillOnly) => { Keyboard.dismiss(); setPracticing(false); if (fillOnly) fillFresh(query, 'auto'); else askFresh(query, 'auto'); }} />;

  const home = (
    <SearchHome scrollRef={homeScrollRef} onScrollY={followScroll} onHomeContext={setHomeContext} leadWindow={homeWindow} setLeadWindow={setHomeWindow} scope={homeScope} setScope={setHomeScope} openQueue={(queue) => openHomeReport('leads', queue)} onTryPrompt={(prompt) => askFresh(prompt, 'auto')}
      invitation={showInvitation ? <View style={styles.invitation}>
        <Button label={t(lang, 'tryPractice')} onPress={startPractice} variant="secondary" size="sm" testID="practice-start" />
        <Button label={t(lang, 'skipPractice')} onPress={dismissInvitation} variant="quiet" size="sm" testID="practice-skip" />
      </View> : null}>
      <HomeRow testID="search-tools" title={t(lang, 'searchShortcuts')} icon="search" expanded={toolsOpen} onPress={() => setToolsOpen(true)} />
      {/* Shortcuts open in a sheet over Home, so Home keeps its own height and never jumps. */}
      {toolsOpen ? <Sheet visible onClose={() => setToolsOpen(false)} title={t(lang, 'searchShortcuts')} testID="search-tools-sheet">
        <ScrollView style={styles.toolsSheet} keyboardShouldPersistTaps="handled">
          <SearchShortcuts lang={lang} scope={homeScope} onAsk={(q, next) => { setToolsOpen(false); askFresh(q, next); }} onFill={(q, next) => { setToolsOpen(false); fillFresh(q, next); }} />
          {!showInvitation ? <HomeRow title={t(lang, 'tryPractice')} onPress={() => { setToolsOpen(false); startPractice(); }} icon="help" testID="practice-replay" /> : null}
        </ScrollView>
      </Sheet> : null}
    </SearchHome>
  );

  const voiceErr = thread.voiceError ? <Text testID="voice-error" style={[styles.err, { color: colors.danger }]}>{thread.voiceError}</Text> : null;
  const threadEl = (
    <ThreadView turns={turns} lang={lang} mode={mode} onScroll={onScroll} onSend={sendFrom} onRetry={(id) => { const asked = turns.find((x) => x.id === id)?.question; thread.retry(id).then((ok) => { if (ok && asked) setText((cur) => (cur.trim() === asked ? '' : cur)); }); }} onSelect={thread.select} onSearchAnyway={(id) => thread.retry(id, { drop: true })}
      onSeeAll={thread.openFull} onNewConversation={resetToHome} onPivot={askFresh} onOpenQueue={(queue) => openHomeReport('leads', queue)} onRate={thread.rate} onOpenReport={openFullReport}
      onChangeSearch={editSearch} />
  );
  const mainEl = (
      <Animated.View key={atHome ? 'brief' : 'results'} entering={FadeIn.duration(200).reduceMotion(ReduceMotion.System)} style={styles.flex}>
        {report ? (
          <ReportView report={report} lang={lang} clarification={clarification} canSeeLeads={rights.leads} action={action} leadFilters={leadFilters} assignee={assignee} dealLastMonth={dealLastMonth}
            onShowLeads={() => { setLeadFilters({}); setAssignee(undefined); setReport('leads'); }}
            onSearchInstead={searchInstead}
            onCloseAction={() => { setReport('leads'); setSubmitted(''); setText(''); }} />
        ) : full ? (
          <FullResults full={full} lang={lang} onStatus={thread.setFullStatus} onRetry={thread.rerunFull} onMore={() => thread.loadMore()} onScroll={onScroll}
            selectedCode={wide ? selectedUnit : undefined}
            onOpen={(code) => { track('search_unit_opened'); setSelectedUnit(code); nav.navigate('Unit', { code }); }} />
        ) : turns.length && !wide ? threadEl : home}
      </Animated.View>
  );
  const last = turns[turns.length - 1];
  const canMarkUpdate = rights.leads && !report && last?.status === 'done' && Boolean(last.response?.units)
    // Offered only when the words are about a person; on a plain unit search it covered the results.
    && (readLeadCommand(last.question) !== null || /عميل|ليد|عايز|عاوز|client|lead|wants/i.test(last.question));
  const isUnlimited = Boolean(credits.data?.personal && credits.data.personal.limit === null && (!credits.data.agency || credits.data.agency.limit === null));
  // On Home the voice price waits until the box or a voice note is opened: there it lay over the first card's buttons.
  const costKey = isUnlimited || voiceConfirmOrigin !== null ? null : text.trim() ? 'costTyped' : turns.length || popoverOpen || noteOpen ? 'costVoice' : null;
  const composer = (
      <Animated.View style={[styles.composerStack, { backgroundColor: colors.bg, paddingBottom: keyboardVisible ? 58 : 12 }, barSlide]}>
        <ComposerPopover
          visible={popoverOpen}
          mode={mode}
          onSelectMode={changeMode}
          onRunQuery={(query) => askFresh(query, 'auto')}
          onNavigateSources={() => nav.navigate('Sources', undefined)}
          recent={recent}
          rights={rights}
          nav={appNav}
          role={broker?.role}
          ar={ar}
          onClose={() => setPopoverOpen(false)}
        />
        {voiceConfirmOrigin !== null ? (
          <View testID="voice-confirm-bar" style={[styles.modeChipRow, [{ gap: spacing.xs }, sx.alignItemsCenter_flexWrapWrap]]}>
            <Text variant="caption" style={{ color: colors.muted }}>
              {t(lang, 'sr_voiceConfirm')}
            </Text>
            <Button
              testID="voice-confirm-send"
              size="sm"
              label={t(lang, 'sr_run')}
              onPress={() => {
                usage('voice_edited', true, undefined, { edited: text.trim() !== voiceConfirmOrigin, mode });
                setVoiceConfirmOrigin(null);
                submit(text, 'voice');
              }}
            />
            <Button testID="voice-confirm-dismiss" size="sm" variant="quiet" label={t(lang, 'cancel')} onPress={() => { thread.cancelVoice(); setVoiceConfirmOrigin(null); }} />
          </View>
        ) : null}
        {mode !== 'auto' ? (
          <View testID="mode-lock-chip" style={styles.modeChipRow}>
            <FilterChip
              selected
              removable
              label={t(lang, mode === 'resale' ? 'sr_resale' : mode === 'primary' ? 'sr_primary' : 'sr_reports')}
              testID="mode-lock-clear"
              onPress={() => changeMode('auto')}
            />
          </View>
        ) : null}
        {canMarkUpdate ? (
          <View style={styles.modeChipRow}>
            <Button testID="mark-client-update" size="sm" variant="secondary" label={t(lang, 'slaIsUpdate')} onPress={() => openAction(last.question, { command: readLeadCommand(last.question), forced: true })} />
          </View>
        ) : null}
        {costKey ? <Text testID="send-cost" variant="caption" style={[styles.cost, { color: colors.muted, backgroundColor: colors.bg }]}>{t(lang, costKey)}</Text> : null}
        <View testID="search-composer" style={[styles.barBox, { backgroundColor: colors.card, borderColor: colors.border, shadowColor: colors.shadow }]}>
          <VoiceBar
            compact
            micRef={micRef}
            inputRef={inputRef}
            multiline
            hideLeadingWhenTyping
            actionDecoration={<SearchCreditRings data={credits.data} loading={credits.isPending} error={credits.isError} ar={ar} />}
            leadingAccessory={
              <PressableScale soft
                testID="search-mode-trigger"
                accessibilityRole="button"
                accessibilityLabel={t(lang, 'sr_modesLabel')}
                accessibilityState={{ expanded: popoverOpen }}
                onPress={() => setPopoverOpen((v) => !v)}
                style={styles.modeButton}
              >
                <Icon name="star" size={20} color={colors.primaryInk} />
              </PressableScale>
            }
            accessory={<PressableScale soft testID="search-clear-chat" accessibilityRole="button" accessibilityLabel={t(lang, 'sr_clearChat')}
              accessibilityState={{ disabled: clearDisabled }} disabled={clearDisabled} onPress={clearChat} style={styles.clearButton}>
              <Icon name="trash" size={20} color={clearDisabled ? colors.border : colors.muted} />
            </PressableScale>}
            id="search" label={t(lang, 'mic')} value={text} onChangeText={(v) => { setText(v); if (popoverOpen && v.trim()) setPopoverOpen(false); }}
            placeholder={
              t(lang, mode === 'resale' ? 'sr_phResale' : mode === 'primary' ? 'sr_phPrimary' : mode === 'reports' ? 'sr_phReports' : 'sr_phAuto')
            }
            onSubmit={() => { submit(text, voiceConfirmOrigin !== null ? 'voice' : 'text'); }} onFile={onVoice} onNote={setNoteOpen} onError={(message) => { voiceFailedAt.current = message ? Date.now() : null; thread.setVoiceError(message); }} disabled={transcribing} busy={busy || transcribing} />
        </View>
        <CoachMark id="mic" targetRef={micRef} text={t(lang, 'coachMic')} />
      </Animated.View>
  );
  if (wide) {
    // Tablets: the chat (thread or suggestions, and the composer) is a panel on the end side; Home or the full results fill the rest.
    const results = Boolean(report || full);
    const panel = (
      <View testID="chat-panel" style={[styles.panel, !results && styles.panelFixed, { backgroundColor: colors.bg, borderStartColor: colors.border }]}>
        {voiceErr}
        {turns.length ? threadEl : <View testID="chat-empty" style={styles.chatEmpty} />}
        {composer}
      </View>
    );
    return (
      <View style={[styles.flex, { backgroundColor: colors.bg }]}>
        {results ? <Split list={panel} detail={mainEl} /> : <View style={styles.wideRow}><View style={styles.flex}>{mainEl}</View>{panel}</View>}
      </View>
    );
  }
  return (
    <View style={[styles.flex, styles.composerFrame, { backgroundColor: colors.bg }]}>
      {voiceErr}
      {mainEl}
      {composer}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  wideRow: { flex: 1, flexDirection: 'row' },
  panel: { flex: 1, overflow: 'hidden', borderStartWidth: StyleSheet.hairlineWidth },
  panelFixed: { flex: 0, width: 380 },
  chatEmpty: { flex: 1 },
  invitation: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  toolsSheet: { flexGrow: 0 },
  composerFrame: { overflow: 'hidden' },
  composerStack: { position: 'absolute', start: 0, end: 0, bottom: 0, paddingHorizontal: 22, paddingTop: spacing.xs, paddingBottom: 12 },
  cost: { alignSelf: 'flex-end', paddingHorizontal: spacing.sm },
  modeChipRow: { flexDirection: 'row', marginBottom: spacing.xs },
  barBox: { padding: 4, borderRadius: 26, borderWidth: 1, shadowOpacity: 0.12, shadowRadius: 16, shadowOffset: { width: 0, height: 4 }, elevation: 8 },
  err: { padding: spacing.lg, textAlign: 'center' },
  modeButton: { minWidth: 36, minHeight: 40, alignItems: 'center', justifyContent: 'center' },
  clearButton: { minWidth: 40, minHeight: 40, alignItems: 'center', justifyContent: 'center' },
});
