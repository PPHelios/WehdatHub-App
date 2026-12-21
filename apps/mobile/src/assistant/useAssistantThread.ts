import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useQueryClient } from '@tanstack/react-query';
import { ApiClientError, type ApiUnitListItem, type AssistantFeedbackReason, type AssistantContext, type AssistantMode, type AssistantQueryResponse, type HomeAssistantContext, type Lang, type SearchResult, type UnitStatus, type VoiceFile } from '@wehdathub/shared';
import { api } from '../api';
import { errorText } from '../errors';
import { parseSearchIntent, type SearchIntent } from '../searchCapabilities';
import { timed, usage } from '../usage';
import { track, trackFirstQuestion } from '../analytics';
import { useAuth } from '../auth';
import { newRequestId } from '../leadCommand';
import { contextOf, isFreshTurn, persistableTurns, PERSISTED_TURNS, threadReducer, type ReportSpec, type Turn, type TurnSource } from './thread';

const THREAD_KEY = 'wehdathub.thread.v1';
const MAX_PERSISTED_CHARS = 400000;

type SearchParams = { drop: boolean; status: UnitStatus; f?: string | null; market?: 'resale' | 'primary' | null; sort?: string | null };
type Req = { actionId: string; q: string; kind: 'assistant' | 'search'; mode: AssistantMode; context: AssistantContext | null; homeContext?: HomeAssistantContext; search: SearchParams; channel: 'text' | 'voice'; selection?: string };

/** The full list behind "See all": paged results for one query, one status at a time. */
export interface FullList {
  turnId: string;
  q: string;
  params: SearchParams;
  data: SearchResult | null;
  extra: ApiUnitListItem[];
  pending: boolean;
  error: string | null;
  loadingMore: boolean;
  /** The next page failed: the footer offers a retry and scrolling does not ask again by itself. */
  moreError?: string | null;
  done: boolean;
}

const asTurnResponse = (units: SearchResult): AssistantQueryResponse => ({ intent: 'unit_search', headline: '', cards: [], aiUsed: false, units });


export function useAssistantThread({ brokerId, lang, onIntent, onRemember, homeContext }: {
  homeContext?: HomeAssistantContext;
  brokerId?: string | null;
  lang: Lang;
  /** A request that is a report view (leads, deals...) rather than a chat answer. */
  onIntent: (intent: SearchIntent, clean: string) => void;
  onRemember: (clean: string) => void;
}) {
  const queries = useQueryClient();
  const [turns, dispatch] = useReducer(threadReducer, [] as Turn[]);
  const [full, setFull] = useState<FullList | null>(null);
  const [transcribing, setTranscribing] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const generation = useRef(0);
  const reqs = useRef(new Map<string, Req>());
  const seq = useRef(0);
  const turnsRef = useRef(turns);
  turnsRef.current = turns;
  const key = brokerId ? `${THREAD_KEY}:${brokerId}` : null;
  const hydrated = useRef<string | null>(null);
  /** Set once the broker acts, so a slow restore never lands on top of a newer thread. */
  const dirty = useRef(false);
  const moreInFlight = useRef(false);
  const voiceAction = useRef<string | null>(null);
  const refreshCredits = () => {
    queries.invalidateQueries({ queryKey: ['search-credits'] });
    queries.invalidateQueries({ queryKey: ['usage'] });
  };
  const cancelVoice = useCallback(() => {
    const id = voiceAction.current;
    voiceAction.current = null;
    if (id) api.assistantCancel(id).catch(() => undefined);
  }, []);

  /** The one reset: new conversation, the Home tab, back button, and a different signed-in broker. */
  const reset = useCallback(() => {
    cancelVoice();
    generation.current += 1;
    dirty.current = true;
    moreInFlight.current = false;
    reqs.current.clear();
    dispatch({ type: 'reset' });
    setFull(null);
    setTranscribing(false);
    setVoiceError(null);
  }, [cancelVoice]);

  useEffect(() => {
    let active = true;
    reset();
    dirty.current = false;
    hydrated.current = null;
    if (!key) return undefined;
    AsyncStorage.getItem(key).then((raw) => {
      if (!active) return;
      hydrated.current = key;
      if (dirty.current) return;
      const saved: unknown = raw ? JSON.parse(raw) : [];
      if (Array.isArray(saved)) dispatch({ type: 'restore', turns: saved.filter((x): x is Turn => Boolean(x) && typeof x.id === 'string' && x.status === 'done' && Boolean(x.response) && isFreshTurn(x)) });
    }).catch(() => { if (active) hydrated.current = key; });
    return () => { active = false; hydrated.current = null; };
  }, [key, reset]);

  useEffect(() => {
    if (!key || hydrated.current !== key) return;
    let kept = persistableTurns(turns).slice(-PERSISTED_TURNS);
    let json = JSON.stringify(kept);
    while (json.length > MAX_PERSISTED_CHARS && kept.length > 1) { kept = kept.slice(1); json = JSON.stringify(kept); }
    (kept.length ? AsyncStorage.setItem(key, json) : AsyncStorage.removeItem(key)).catch(() => undefined);
  }, [key, turns]);

  /** Resolves true when the server answered, false when the turn failed (it then shows Retry). */
  const execute = async (id: string, renewed = false): Promise<boolean> => {
    const req = reqs.current.get(id);
    if (!req) return false;
    const alive = () => reqs.current.get(id) === req;
    trackFirstQuestion(useAuth.getState().broker?.id);
    const fail = (e: unknown) => { if (alive()) dispatch({ type: 'fail', id, error: errorText(e, lang) }); };
    try {
      if (req.kind === 'search') {
        const { drop, status, f, market, sort } = req.search;
        const started = Date.now();
        track('search_started');
        const units = await timed('search', () => api.search(req.q, { drop, status, ...(f ? { f } : {}), ...(market ? { market } : {}), ...(sort ? { sort } : {}) })).catch((e) => { track('search_run', { outcome: 'error', duration_ms: Date.now() - started }); throw e; });
        track('search_run', { outcome: units.status, duration_ms: Date.now() - started });
        if (alive()) dispatch({ type: 'resolve', id, response: asTurnResponse(units) });
      } else {
        const res = await api.assistantQuery({ q: req.q, mode: req.mode, lang, actionId: req.actionId, channel: req.channel, ...(req.selection ? { selection: req.selection } : {}), ...(req.homeContext ? { homeContext: req.homeContext } : {}), ...(req.context ? { previousContext: req.context } : {}) });
        if (!alive()) return false;
        usage('assistant_query_run', true, undefined, { mode: req.mode });
        if (res.intent === 'unit_search' && res.units && (res.units.items.length > 0 || res.units.status === 'ask' || res.units.status === 'none')) onRemember(req.q);
        dispatch({ type: 'resolve', id, response: res });
      }
      return true;
    } catch (e) {
      if (alive() && !renewed && req.kind === 'assistant' && req.channel === 'text' && !req.selection && e instanceof ApiClientError && e.code === 'action_released') {
        req.actionId = newRequestId();
        return execute(id, true);
      }
      fail(e);
      return false;
    } finally {
      refreshCredits();
    }
  };

  const start = (q: string, source: TurnSource, req: Omit<Req, 'q' | 'context' | 'actionId' | 'channel'>, context = contextOf(turnsRef.current)): Promise<boolean> => {
    const id = `${Date.now().toString(36)}-${(seq.current += 1)}`;
    const actionId = source === 'voice' ? voiceAction.current : null;
    if (actionId) voiceAction.current = null;
    else cancelVoice();
    reqs.current.set(id, { ...req, q, actionId: actionId ?? newRequestId(), channel: source === 'voice' ? 'voice' : 'text', context, homeContext });
    dispatch({ type: 'ask', id, question: q, source });
    return execute(id);
  };

  /** A new question: a chat turn, or a report view through `onIntent`. Resolves true when it was sent (or opened as a report). */
  const send = (q: string, o: { source: TurnSource; mode: AssistantMode; report?: 'leads' | 'deals'; forceSearch?: boolean; context?: AssistantContext | null }): Promise<boolean> => {
    const clean = q.trim();
    if (!clean) return Promise.resolve(false);
    generation.current += 1;
    dirty.current = true;
    setTranscribing(false);
    setVoiceError(null);
    setFull(null);
    const search: SearchParams = { drop: false, status: 'active' };
    const context = o.context === undefined ? contextOf(turnsRef.current) : o.context;
    if (o.report && !o.forceSearch && o.source !== 'voice') {
      onIntent(parseSearchIntent(clean, o.report), clean);
      return Promise.resolve(true);
    }
    return start(o.forceSearch ? `وحدات: ${clean}` : clean, o.source, { kind: 'assistant', mode: o.mode, search }, context);
  };

  /** Asks the same question again; `change` re-runs a unit search differently (for example without the unknown words). */
  const retry = (id: string, change?: Partial<SearchParams>): Promise<boolean> => {
    const req = reqs.current.get(id);
    if (!req) return Promise.resolve(false);
    if (change?.drop && turnsRef.current.find((turn) => turn.id === id)?.response?.choices?.some((choice) => choice.id === 'unit:drop')) req.selection = 'unit:drop';
    else if (change) { req.search = { ...req.search, ...change }; req.kind = 'search'; }
    dispatch({ type: 'retry', id });
    return execute(id);
  };

  const select = (id: string, selection: string) => {
    const req = reqs.current.get(id);
    const turn = turnsRef.current.find((x) => x.id === id);
    // A chooser can follow another (client, then broker): only a pending turn blocks a tap.
    if (!req || turn?.status === 'pending' || !turn?.response?.choices?.some((choice) => choice.id === selection)) return;
    req.selection = selection;
    retry(id);
  };

  /** A report answer: a finished turn with no server call; the thread shows it inline. */
  const addReport = (question: string, report: ReportSpec) => {
    generation.current += 1;
    dirty.current = true;
    setFull(null);
    dispatch({ type: 'report', id: `${Date.now().toString(36)}-${(seq.current += 1)}`, question, report });
  };

  /** Thumbs-down on an answer. The turn is marked rated at once; a failed send is dropped silently. */
  const rate = (id: string, reason: AssistantFeedbackReason) => {
    const turn = turnsRef.current.find((x) => x.id === id);
    const r = turn?.response;
    if (!turn || !r || turn.rated) return;
    dispatch({ type: 'rate', id });
    track('answer_feedback', { intent: r.intent, reason });
    Promise.resolve().then(() => api.assistantFeedback({ q: turn.question, lang, intent: r.intent, ...(r.modeUsed ? { route: r.modeUsed } : {}), verdict: 'down', reason })).catch(() => undefined);
  };

  const fetchFull = (f: FullList, offset?: number) => {
    const { drop, status, f: token, market, sort } = f.params;
    return api.search(f.q, { drop, status, ...(offset ? { offset } : {}), ...(token ? { f: token } : {}), ...(market ? { market } : {}), ...(sort ? { sort } : {}) });
  };
  const loadFull = async (next: FullList) => {
    const gen = generation.current;
    try {
      const data = await timed('search', () => fetchFull(next));
      if (gen === generation.current) setFull((cur) => (cur === next ? { ...cur, data, pending: false, error: null, done: data.items.length >= data.total } : cur));
    } catch (e) {
      if (gen === generation.current) setFull((cur) => (cur === next ? { ...cur, pending: false, error: errorText(e, lang) } : cur));
    } finally { refreshCredits(); }
  };

  /** Opens the full list for a turn, optionally on another status (Sold, Archived). */
  const openFull = (turn: Turn, status?: UnitStatus) => {
    const units = turn.response?.units;
    if (!units) return;
    const req = reqs.current.get(turn.id);
    const market = units.marketLock ?? (req?.mode === 'resale' ? 'resale' : undefined);
    const params: SearchParams = { drop: req?.search.drop ?? false, status: status ?? units.unitStatus ?? 'active', ...(units.f ? { f: units.f } : {}), ...(market ? { market } : {}), ...(units.sort ? { sort: units.sort } : {}) };
    const same = params.status === (units.unitStatus ?? 'active');
    const next: FullList = { turnId: turn.id, q: turn.question, params, data: same ? { ...units, counts: units.counts ?? turn.response?.statusCounts } : null, extra: [], pending: !same, error: null, loadingMore: false, done: same && units.items.length >= units.total };
    setFull(next);
    if (!same) loadFull(next);
  };
  const setFullStatus = (status: UnitStatus) => {
    if (!full) return;
    const next: FullList = { ...full, params: { ...full.params, status }, extra: [], pending: true, loadingMore: false, error: null, moreError: null, done: false };
    setFull(next);
    loadFull(next);
  };
  const rerunFull = () => { if (full) { const next = { ...full, extra: [], pending: true, loadingMore: false, error: null, moreError: null }; setFull(next); loadFull(next); } };
  const loadMore = async () => {
    if (!full || !full.data || full.pending || full.error || full.loadingMore || full.done || moreInFlight.current) return;
    moreInFlight.current = true;
    const gen = generation.current;
    const cur = full;
    const loading = { ...cur, loadingMore: true, moreError: null };
    setFull(loading);
    try {
      const r = await fetchFull(cur, cur.data!.items.length + cur.extra.length);
      if (gen === generation.current) {
        setFull((f) => {
          if (f !== loading) return f;
          const seen = new Set([...(f.data?.items ?? []), ...f.extra].map((u) => u.id));
          const fresh = r.items.filter((u) => !seen.has(u.id));
          return { ...f, loadingMore: false, done: !fresh.length, extra: [...f.extra, ...fresh] };
        });
      }
    } catch (e) {
      if (gen === generation.current) { setFull((f) => (f === loading ? { ...f, loadingMore: false, moreError: errorText(e, lang) } : f)); }
    } finally { moreInFlight.current = false; }
  };

  /** Voice note to text. `confirm` means the words look risky and the broker should check them before they run. */
  const transcribe = async (file: VoiceFile, mode: AssistantMode): Promise<{ text: string; confirm: boolean } | null> => {
    const gen = generation.current;
    const started = Date.now();
    setTranscribing(true);
    setVoiceError(null);
    try {
      cancelVoice();
      const actionId = newRequestId();
      voiceAction.current = actionId;
      const { q } = await api.voiceToText(file, actionId);
      if (gen !== generation.current || voiceAction.current !== actionId) return null;
      const text = (q ?? '').trim();
      usage('voice_transcript_outcome', Boolean(text), Date.now() - started, { stage: 'response', outcome: text ? 'transcribed' : 'empty', mode });
      refreshCredits();
      return { text, confirm: Boolean(text) };
    } catch (e) {
      usage('voice_transcript_outcome', false, Date.now() - started, { stage: 'response', outcome: e instanceof ApiClientError && e.status === 0 ? 'transport_error' : 'server_error', mode });
      if (gen === generation.current) setVoiceError(errorText(e, lang, 'voice'));
      return null;
    } finally {
      if (gen === generation.current) setTranscribing(false);
    }
  };

  const busy = turns.some((x) => x.status === 'pending') || Boolean(full?.pending || full?.loadingMore);
  return { turns, full, busy, transcribing, voiceError, setVoiceError, send, retry, select, reset, addReport, rate, openFull, closeFull: () => setFull(null), setFullStatus, rerunFull, loadMore, transcribe, cancelVoice };
}
