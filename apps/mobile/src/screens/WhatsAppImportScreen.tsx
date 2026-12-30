import React, { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { PressableScale } from '../components/PressableScale';
import { View } from 'react-native';
import Animated from 'react-native-reanimated';
import { FlashList } from '@shopify/flash-list';
import type { FlashListRef } from '@shopify/flash-list';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText as Text } from '../components/AppText';
import { useNavigation, useRoute } from '@react-navigation/native';
import type { RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { errorCodes, isErrorWithCode, pick, types } from '@react-native-documents/picker';
import { ApiClientError, ChatMatch, PlanLockedError } from '@wehdathub/shared';
import { QueryClientContext } from '@tanstack/react-query';
import { usePlanLock } from '../planLock';
import { usePlanState } from '../planState';
import type { ChatPlanPost, CodeState, ReviewListItem, UnitFields, UploadFile } from '@wehdathub/shared';
import { api } from '../api';
import { currentLang, useAuth } from '../auth';
import { Button } from '../components/Button';
import { enter, layout } from '../motion';
import type { RootStackParams } from '../navigation';
import { toggleKeep } from '../photos';
import { KEEP } from '../whatsappImport';
import { uploadPhoto } from '../photoUpload';
import { withRetries } from '../retry';
import { compressAhead, compressPhotos, inLanes, UPLOAD_LANES } from '../compress';
import { reportError } from '../errorReport';
import { isSoloWorkspace, useRights, useRightsState } from '../rights';
import { newSaveKey, withSaveCheck } from '../saveKey';
import { useSelectionHighlight } from '../components/SelectionHighlight';
import { spacing, useTheme } from '../theme';
import { usage } from '../usage';
import { sendable, withImpliedFeatures } from '../unitRules';
import { applyPlanPatch, buildImportPosts, codeBadge, importCounts, incomplete, keptOf, kindOf, lacksDealType, lacksOwnerPhone, loadAttached, looksLikeZip, missingOf, planPosts, postTime, resolveRange, saveAttached, savable, stagePct, updatePhotoRoom, withDefaultTicks, withImpliedOwner, withPlan, withTextPhoneOnly } from '../whatsappImport';
import type { ChatInfo, CodeBadge, ImportPost, PostKind, SinceKind } from '../whatsappImport';
import { fill, wi } from '../whatsappImportText';
import { applyMemory, diffDecisions, forgetAll, load as loadMemory, record as recordMemory, restore as restoreMemory } from '../whatsappImportMemory';
import type { Memory, Outcome } from '../whatsappImportMemory';
import { ZipImportError, cancelUnpack, cleanUp, openChat, readChat } from '../zipImport';
import { toast } from '../components/Toast';
import { PostCard } from './WhatsAppImport.parts';
import { PickPhase, RangePhase, ReadingPhase, type RangeErrorKind, type WaStage } from './WhatsAppImport.phases';
import { AskSheet, ReviewHeader, type WaAskState, type WaFilter, type WaResultState } from './WhatsAppImport.header';
import { styles } from './WhatsAppImport.styles';

const Gap = () => <View style={styles.sep} />;

type Nav = NativeStackNavigationProp<RootStackParams>;

type Phase = 'pick' | 'range' | 'reading' | 'review';

type Opened = Awaited<ReturnType<typeof openChat>>;

const nonEmpty = (f: UnitFields): UnitFields => Object.fromEntries(Object.entries(f).filter(([, v]) => v !== '' && v !== undefined && v !== null)) as UnitFields;

const utcDay = (ms: number | null) => (ms === null ? '' : new Date(ms).toISOString().slice(0, 10));

/**
 * A WhatsApp "Export chat" zip, read on the phone: the person picks the period, then the posts with their photos, the codes checked
 * against the agency's units, a unit per post that can be added at once or opened in the add-unit screen to edit, pick its 15 photos
 * and put them in order.
 */
export function WhatsAppImportScreen() {
  const { colors, fills } = useTheme();
  const lang = currentLang();
  const W = wi(lang);
  const J = lang === 'en' ? ', ' : '، ';
  const nav = useNavigation<Nav>();
  const insets = useSafeAreaInsets();
  const flashRef = useRef<FlashListRef<{ p: ImportPost; index: number; k: PostKind }>>(null);
  // The bottom bar floats over the list: the list ends at the bar's measured height.
  const [barH, setBarH] = useState(0);
  const [toolsOpen, setToolsOpen] = useState(false);
  const route = useRoute<RouteProp<RootStackParams, 'WhatsAppImport'>>();
  const qc = useContext(QueryClientContext);
  const rights = useRights();
  const solo = isSoloWorkspace(useRightsState().workspace);
  const routeReviewItems = route.params?.reviewItems;
  const allowed = Boolean(routeReviewItems?.length ? rights.addUnits : (rights.manager || rights.agencyOwner || rights.dataEntry));
  const brokerId = String(useAuth.getState().broker?.id ?? 'me');
  const planState = usePlanState();
  useEffect(() => {
    if (planState.phase === 'readonly') {
      usePlanLock.getState().show(new PlanLockedError('plan_readonly'));
      if (nav.canGoBack()) nav.goBack();
    }
  }, [planState.phase, nav]);

  const [zipName, setZipName] = useState<string>(route.params?.zip?.name ?? '');
  const [phase, setPhase] = useState<Phase>('pick');
  const [pct, setPct] = useState(0);
  const [stage, setStage] = useState<WaStage>('list');
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<ChatInfo | null>(null);
  const [lastImportAt, setLastImportAt] = useState<string | null>(null);
  const [kind, setKind] = useState<SinceKind>('30');
  const rangeSelection = useSelectionHighlight(kind, fills.action);
  const [sinceText, setSinceText] = useState('');
  const [untilText, setUntilText] = useState('');
  const [rangeError, setRangeError] = useState<RangeErrorKind>(null);
  const [list, setList] = useState<ImportPost[]>([]);
  const [videos, setVideos] = useState(0);
  const [missing, setMissing] = useState(0);
  const [truncated, setTruncated] = useState<{ shown: number; total: number; date: string } | null>(null);
  const [codes, setCodes] = useState<Record<string, CodeState> | null>(null);
  const [codeStatus, setCodeStatus] = useState<'checking' | 'done' | 'failed'>('checking');
  const [adding, setAdding] = useState(false);
  const [readFailed, setReadFailed] = useState(false);
  const [openText, setOpenText] = useState<Record<string, boolean>>({});
  const [progress, setProgress] = useState(0);
  const [saveTotal, setSaveTotal] = useState(0);
  const [showDiscarded, setShowDiscarded] = useState(false);
  const [result, setResult] = useState<WaResultState>(null);
  // What was decided about this chat's posts in earlier imports (see whatsappImportMemory).
  const [priorSaved, setPriorSaved] = useState<ImportPost[]>([]);
  const [showPrior, setShowPrior] = useState(false);
  const [memCount, setMemCount] = useState(0);
  const [forgotNote, setForgotNote] = useState<'ok' | 'fail' | null>(null);
  const [earlierN, setEarlierN] = useState(0);
  const [moreOpen, setMoreOpen] = useState<Record<string, boolean>>({});
  // The confirm sheet (save, forget, leave): what it says and what its action does.
  const [ask, setAsk] = useState<WaAskState>(null);
  const memory = useRef<Memory>({});
  const noRecord = useRef(false);
  const dir = useRef<string | null>(null);
  const started = useRef(false);
  const stopped = useRef(false);
  const unmounted = useRef(false);
  const opened = useRef<Opened | null>(null);
  const signal = useRef<{ cancelled: boolean }>({ cancelled: false });
  const stageRef = useRef<WaStage>('list');
  const savingRef = useRef(false);
  const loop = useRef<Promise<void> | null>(null);
  const photoFails = useRef<string[]>([]);

  const patchPost = useCallback((id: string, change: Partial<ImportPost>) => setList((l) => l.map((p) => (p.id === id ? { ...p, ...change } : p))), []);
  const setPhotos = useCallback((id: string, fn: (photos: UploadFile[]) => UploadFile[]) => setList((l) => l.map((p) => (p.id === id ? { ...p, photos: fn(p.photos) } : p))), []);
  const goStage = (s: WaStage) => { stageRef.current = s; setStage(s); };

  // The zip stays open while the screen is open. Closing waits for a save in progress (it is told to stop), then removes the photos and the zip copy.
  useEffect(() => () => {
    unmounted.current = true;
    stopped.current = true;
    signal.current.cancelled = true;
    const o = opened.current;
    opened.current = null;
    const d = dir.current;
    (loop.current ?? Promise.resolve()).catch(() => undefined).then(async () => {
      cancelUnpack();
      if (o) await o.close().catch(() => undefined);
      await cleanUp(d);
    });
  }, []);

  const reasonText = (e: unknown) => {
    const r = e instanceof ZipImportError ? e.reason : 'failed';
    return r === 'not_zip' ? W.errNotZip : r === 'password' ? W.errPassword : r === 'too_big' ? W.errBig : r === 'no_space' ? W.errSpace : r === 'no_chat' ? W.errNoChat : r === 'cancelled' ? W.errCancelled : W.errFailed;
  };

  // A zip that arrives (shared from WhatsApp, or picked) is only opened: the person picks the period before anything is read.
  const openZip = useCallback(async (file: UploadFile) => {
    setError(null);
    setZipName(file.name);
    setPhase('reading');
    setPct(0);
    goStage('list');
    stopped.current = false;
    const previous = opened.current;
    opened.current = null;
    if (previous) await previous.close().catch(() => undefined);
    signal.current = { cancelled: false };
    const t0 = Date.now();
    try {
      const o = await openChat(file.uri, { signal: signal.current, onPct: (p: number) => setPct((cur) => Math.max(cur, p)) });
      if (unmounted.current) { await o.close().catch(() => undefined); return; }
      opened.current = o;
      // What the agency decided about this chat before (and when it was last imported) comes from the server.
      const remembered = await loadMemory(o.info.fingerprint);
      memory.current = remembered.decisions;
      noRecord.current = false;
      setInfo(o.info);
      setLastImportAt(remembered.lastImportAt);
      const defaultKind: SinceKind = remembered.lastImportAt
        ? 'last'
        : o.info.lastAt !== null && Date.now() - o.info.lastAt > 30 * 86400 * 1000
          ? 'all'
          : '30';
      setKind(defaultKind);
      setRangeError(null);
      setPhase('range');
    } catch (e) {
      usage('wa_import_read', false, Date.now() - t0, { reason: e instanceof ZipImportError ? e.reason : 'unexpected', stage: stageRef.current });
      if (!(e instanceof ZipImportError)) reportError(e, 'WhatsAppImport.open');
      setPhase('pick');
      setError(reasonText(e));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lang, brokerId]);

  const read = useCallback(async () => {
    const o = opened.current;
    if (!o) return;
    const r = resolveRange({ kind, sinceText, untilText }, lastImportAt);
    if (!r.ok) { setRangeError(r.error); return; }
    setRangeError(null);
    setError(null);
    setPhase('reading');
    setPct(0);
    goStage('list');
    stopped.current = false;
    signal.current = { cancelled: false };
    const d = dir.current;
    dir.current = null;
    await cleanUp(d);
    const t0 = Date.now();
    const sinceKind: SinceKind = kind;
    try {
      const out = await readChat(o, { since: r.since ?? null, until: r.until ?? null, withMedia: true, signal: signal.current, onPct: (p: number, s: 'list' | 'chat' | 'photos' | 'match') => { setPct((cur) => Math.max(cur, p)); goStage(s); } });
      dir.current = out.dir;
      const posts = buildImportPosts(out.posts, out.dir, out.present);
      setVideos(out.skipped);
      const cut = Number((out.stats as { truncated?: number } | undefined)?.truncated ?? 0);
      const lastAt = posts.length ? postTime(posts[posts.length - 1].post, true) : null;
      setTruncated(cut > 0 ? { shown: posts.length, total: posts.length + cut, date: utcDay(lastAt) } : null);
      usage('wa_import_read', true, Date.now() - t0, { posts: posts.length, photos: posts.reduce((n, p) => n + p.photos.length, 0), videos: out.skipped, stage: 'done', since_kind: sinceKind });
      setMissing(out.missing);
      if (!posts.length) { setList([]); setPhase('range'); return setError(W.noPosts); }
      // The codes the posts write are checked once, in one call, before the list opens: update, new or taken.
      goStage('codes');
      setPct(stagePct('codes', 0));
      setCodeStatus('checking');
      const wanted = [...new Set(posts.map((p) => p.post.code).filter(Boolean))] as string[];
      let codeMap: Record<string, CodeState> | null = {};
      let codeState: 'checking' | 'done' | 'failed' = 'done';
      if (wanted.length) {
        const tc = Date.now();
        try {
          const rc = await api.codeCheck(wanted);
          usage('wa_import_codes', true, Date.now() - tc, { count: wanted.length });
          codeMap = rc.codes;
          setCodes(rc.codes);
          setCodeStatus('done');
        } catch {
          usage('wa_import_codes', false, Date.now() - tc, { count: wanted.length });
          codeMap = null;
          codeState = 'failed';
          setCodes(null);
          setCodeStatus('failed');
        }
      } else {
        setCodes({});
        setCodeStatus('done');
      }
      // Every post is read by the server's rules reader (the same one as the website's import: no AI, no credits), so the list
      // shows a summary and what is still missing, and a post that lacks a mandatory field is not added until it is edited.
      const tr = Date.now();
      try {
        const rd = await api.chatRead(posts.map((p) => p.post.text));
        rd.posts.forEach((rp, k) => { if (posts[k]) { posts[k].fields = withTextPhoneOnly(rp.fields, posts[k].post.orig || posts[k].post.text); posts[k].missing = rp.missing; } });
        setReadFailed(false);
        usage('wa_import_reader', true, Date.now() - tr, { posts: posts.length, incomplete: posts.filter(incomplete).length });
      } catch {
        setReadFailed(true);
        usage('wa_import_reader', false, Date.now() - tr, { posts: posts.length });
      }
      // What each post does to the agency's units (new, update, unchanged, another unit's, older...) is the server's plan. A post that
      // could not be planned is an error when it is an update (could not compare), never an update.
      const plans = await planPosts((b) => api.chatPlan(b), posts);
      plans.forEach((a, k) => { posts[k] = withPlan(posts[k], a); });
      setPct(100);
      setResult(null);
      const ticked = withDefaultTicks(posts, posts.map((_, i) => codeBadge(posts, i, codeMap, codeState)));
      const applied = applyMemory(ticked, memory.current);
      setMemCount(Object.keys(memory.current).length);
      setForgotNote(null);
      setShowPrior(false);
      setMoreOpen({});
      setPriorSaved(applied.priorSaved);
      setEarlierN(applied.list.filter((x) => x.discarded).length);
      setList(applied.list);
      setPhase('review');
    } catch (e) {
      // Why it failed (a zip problem, or something unexpected that is also reported as an error) goes to the usage log.
      usage('wa_import_read', false, Date.now() - t0, { reason: e instanceof ZipImportError ? e.reason : 'unexpected', stage: stageRef.current, since_kind: sinceKind });
      if (!(e instanceof ZipImportError)) reportError(e, 'WhatsAppImport.read');
      setPhase('range');
      setError(reasonText(e));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind, sinceText, untilText, lastImportAt, lang]);

  // Fix many posts at once: one deal type for the posts that have none, or one owner phone for the posts that lack it. Each changed
  // post is checked again by the server's review, so what it still misses is shown on its card and it is added only when complete.
  const [ownerAll, setOwnerAll] = useState('');
  const [ownerBad, setOwnerBad] = useState(false);
  const [bulkBusy, setBulkBusy] = useState<'rent' | 'sale' | 'owner' | null>(null);
  const [bulkNote, setBulkNote] = useState<string | null>(null);
  const bulkCount = { deal: list.filter(lacksDealType).length, owner: list.filter(lacksOwnerPhone).length };
  const applyBulk = async (action: 'rent' | 'sale' | 'owner', change: (f: UnitFields) => UnitFields, which: (p: ImportPost) => boolean) => {
    const targets = list.filter(which);
    if (!targets.length) return;
    setBulkBusy(action);
    try {
      for (const p of targets) {
        const fields = change(p.fields ?? {});
        let absent: string[] | undefined = p.missing;
        try {
          // A post whose code is an existing unit is an update: it is reviewed as that unit's edit, so its own code is not "taken".
          const existing = p.post.code && codes?.[p.post.code]?.state === 'update' ? p.post.code : undefined;
          const rv = await api.reviewUnit(sendable(withImpliedFeatures(nonEmpty(fields))), keptOf(p).length, existing);
          absent = missingOf(rv.blockers);
        } catch { /* the card keeps its old list; Edit checks it again */ }
        patchPost(p.id, { fields, missing: absent, note: undefined, ...(p.blocker === 'invalid' ? { blocker: undefined } : {}) });
      }
      setBulkNote(fill(W.bulkDone, { n: targets.length }));
      usage('wa_import_bulk', true, undefined, { posts: targets.length });
    } finally {
      setBulkBusy(null);
    }
  };

  const loadReviewItems = useCallback(async (items: ReviewListItem[]) => {
    setError(null);
    setPhase('reading');
    setPct(stagePct('codes', 0));
    goStage('codes');
    const posts: ImportPost[] = items.map((item, i) => ({
      id: item.id,
      reviewItemId: item.id,
      post: {
        i,
        sender: null,
        at: item.createdAt,
        text: item.text,
        orig: item.text,
        code: ChatMatch.postCode(item.text),
        files: item.photos.map((ph, k) => ({ name: ph.key, i: k, at: item.createdAt })),
        over: 0,
        videos: 0,
        verify: false,
      },
      photos: item.photos.map((ph, k) => ({ uri: ph.url, name: ph.key, type: 'image/jpeg', key: ph.key, ...(k >= KEEP ? { notKept: true } : {}) })),
      picked: true,
      state: 'idle',
    }));
    const wanted = [...new Set(posts.map((p) => p.post.code).filter(Boolean))] as string[];
    let codeMap: Record<string, CodeState> | null = {};
    let codeState: 'checking' | 'done' | 'failed' = 'done';
    setCodeStatus('checking');
    if (wanted.length) {
      try {
        const rc = await api.codeCheck(wanted);
        codeMap = rc.codes;
        setCodes(rc.codes);
        setCodeStatus('done');
      } catch {
        codeMap = null;
        codeState = 'failed';
        setCodes(null);
        setCodeStatus('failed');
      }
    } else {
      setCodes({});
      setCodeStatus('done');
    }
    try {
      const rd = await api.chatRead(posts.map((p) => p.post.text));
      rd.posts.forEach((rp, k) => { if (posts[k]) { posts[k].fields = withTextPhoneOnly(rp.fields, posts[k].post.orig || posts[k].post.text); posts[k].missing = rp.missing; } });
      setReadFailed(false);
    } catch {
      setReadFailed(true);
    }
    const plans = await planPosts((b) => api.chatPlan(b), posts);
    plans.forEach((a, k) => { posts[k] = withPlan(posts[k], a); });
    if (unmounted.current) return;
    setPct(100);
    setResult(null);
    setPriorSaved([]);
    setMemCount(0);
    setForgotNote(null);
    setShowPrior(false);
    setMoreOpen({});
    setEarlierN(0);
    setList(withDefaultTicks(posts, posts.map((_, i) => codeBadge(posts, i, codeMap, codeState))));
    setPhase('review');
  }, []);

  // Forwarded WhatsApp review items open straight in the batch review screen (no zip, no AI credits).
  useEffect(() => {
    if (started.current || !allowed || !routeReviewItems?.length) return;
    started.current = true;
    void loadReviewItems(routeReviewItems);
  }, [allowed, loadReviewItems, routeReviewItems]);

  // A zip shared from WhatsApp is opened at once (the period is chosen next).
  useEffect(() => {
    if (started.current || !allowed || !route.params?.zip) return;
    started.current = true;
    openZip(route.params.zip);
  }, [allowed, openZip, route.params?.zip]);

  // An edited post that was saved in the add-unit screen comes back here marked as added.
  useEffect(() => {
    const s = route.params?.saved;
    if (s) {
      patchPost(s.id, { state: 'saved', savedCode: s.code, note: undefined, missing: undefined });
      if (routeReviewItems?.length) void qc?.invalidateQueries({ queryKey: ['reviewList'] });
      usage('wa_import_edit', true, undefined, { outcome: 'saved' });
    }
  }, [route.params?.saved, patchPost, qc, routeReviewItems?.length]);

  const choose = async () => {
    try {
      const [f] = await pick({ type: [types.zip, types.allFiles] });
      if (!f) return;
      if (!looksLikeZip({ name: f.name, type: f.type })) return setError(W.errNotZip);
      openZip({ uri: f.uri, name: f.name || 'chat.zip', type: 'application/zip' });
    } catch (e) {
      if (!(isErrorWithCode(e) && e.code === errorCodes.OPERATION_CANCELED)) setError(W.errFailed);
    }
  };

  const badges = useMemo(() => list.map((_, i) => codeBadge(list, i, codes, codeStatus)), [list, codes, codeStatus]);
  const listRef = useRef(list);
  listRef.current = list;
  const badgesRef = useRef(badges);
  badgesRef.current = badges;
  // Only the posts still to decide are listed (virtualized: the cards and their photo strips are made for what is on screen).
  // View filter only: it never touches discarded, ticks or what is saved.
  const [filter, setFilter] = useState<WaFilter>('all');
  const filterSelection = useSelectionHighlight(filter, fills.action);
  const [hideUnchanged, setHideUnchanged] = useState(true);
  const viewable = useMemo(() => list.map((p, index) => ({ p, index, k: kindOf(p, badges[index] ?? { kind: 'none' }) })).filter(({ p }) => p.state !== 'saved' && !p.discarded), [list, badges]);
  const viewCounts = useMemo(() => {
    const c = { new: 0, updated: 0, fix: 0, unchanged: 0 };
    viewable.forEach(({ k }) => { if (k === 'new') c.new++; else if (k === 'updated') c.updated++; else if (k === 'unchanged') c.unchanged++; else c.fix++; });
    return c;
  }, [viewable]);
  const kindsShown = [viewCounts.new, viewCounts.updated, viewCounts.fix, viewCounts.unchanged].filter((n) => n > 0).length;
  const rows = useMemo(() => viewable.filter(({ k }) => (k === 'unchanged' ? !hideUnchanged && filter === 'all' : filter === 'all' || (filter === 'fix' ? k === 'error' : k === filter))), [viewable, filter, hideUnchanged]);

  // What the person decides is remembered for the next import of this chat (saved, discarded, unchanged), written after a short pause.
  const flushMem = useRef<(() => void) | null>(null);
  useEffect(() => {
    if (phase !== 'review' || !info || noRecord.current) return undefined;
    const fp = info.fingerprint;
    const decisions = list.flatMap((p, i) => {
      if (!p.pfp) return [];
      const k = kindOf(p, badges[i] ?? { kind: 'none' });
      const outcome: Outcome | null = k === 'saved' ? 'saved' : k === 'discarded' ? 'discarded' : k === 'unchanged' ? 'unchanged' : null;
      return [{ pfp: p.pfp, outcome }];
    });
    const run = () => {
      flushMem.current = null;
      if (noRecord.current) return;
      const r = diffDecisions(memory.current, decisions);
      if (!r.set.length && !r.cleared.length) return;
      memory.current = r.mem;
      setMemCount(Object.keys(r.mem).length);
      (async () => { if (r.cleared.length) await restoreMemory(fp, r.cleared); if (r.set.length) await recordMemory(fp, r.set); })();
    };
    flushMem.current = run;
    const t = setTimeout(run, 700);
    return () => clearTimeout(t);
  }, [list, badges, phase, info]);
  useEffect(() => () => { flushMem.current?.(); }, []);

  const forget = async () => {
    if (!info) return;
    setForgotNote(null);
    const ok = await forgetAll(info.fingerprint);
    if (unmounted.current) return;
    if (!ok) { setForgotNote('fail'); return; }
    noRecord.current = true;
    flushMem.current = null;
    memory.current = {};
    setMemCount(0);
    setForgotNote('ok');
  };
  const confirmForget = () => setAsk({ title: solo ? W.forgetSolo : W.forget, body: solo ? W.forgetBodySolo : W.forgetBody, cancel: W.cancel, go: W.forgetGo, destructive: true, onGo: () => { forget(); } });
  // A post that was imported before comes back to the list (not ticked).
  const bringBack = (id: string) => {
    const p = priorSaved.find((x) => x.id === id);
    if (!p) return;
    setPriorSaved((l) => l.filter((x) => x.id !== id));
    setList((l) => [...l, { ...p, picked: false }].sort((a, b) => a.post.i - b.post.i));
  };

  // The reader could not be reached (a network problem, or a server without it): the list says so and offers to try again.
  // Ticks the person already set are kept; only a post that had no reading yet is ticked when it turns out valid.
  const retryDetails = async () => {
    try {
      const rd = await api.chatRead(list.map((p) => p.post.text));
      const again = await planPosts((b) => api.chatPlan(b), list.map((p, k) => ({ ...p, fields: rd.posts[k] ? withTextPhoneOnly(rd.posts[k].fields, p.post.orig || p.post.text) : p.fields })));
      setList((l) => {
        const next = l.map((p, k) => {
          const r = rd.posts[k];
          if (!r) return p;
          const fields = withTextPhoneOnly(r.fields, p.post.orig || p.post.text);
          return withPlan({ ...p, fields, missing: r.missing }, again[k] ?? p.plan ?? null);
        });
        return next.map((p, k) => {
          if (l[k].fields) return p;
          const kd = kindOf(p, codeBadge(next, k, codes, codeStatus));
          return { ...p, picked: kd === 'new' || kd === 'updated' };
        });
      });
      setReadFailed(false);
    } catch {
      setReadFailed(true);
    }
  };
  // The code check failed (network): try it again (ticks are kept).
  const retryCodes = async () => {
    const wanted = [...new Set(list.map((p) => p.post.code).filter(Boolean))] as string[];
    try {
      const rc = await api.codeCheck(wanted);
      setCodes(rc.codes);
      setCodeStatus('done');
    } catch {
      setCodeStatus('failed');
    }
  };
  // Saved in bulk: ticked, and a valid new or changed unit. Errors, unchanged and discarded units are skipped even when ticked.
  const discard = (p: ImportPost, badge: CodeBadge) => {
    patchPost(p.id, { discarded: true, picked: false });
    usage('wa_import_discard', true, undefined, { kind: badge.kind });
  };
  // A restored post is ticked only when it is a valid new or changed unit.
  const restore = (id: string) => {
    const i = list.findIndex((p) => p.id === id);
    const k = i < 0 ? 'error' : kindOf({ ...list[i], discarded: false }, badges[i]);
    patchPost(id, { discarded: false, picked: k === 'new' || k === 'updated' });
  };
  const restoreAll = () => { setList((l) => l.map((p, i) => (p.discarded ? { ...p, discarded: false, picked: ['new', 'updated'].includes(kindOf({ ...p, discarded: false }, badges[i])) } : p))); setShowDiscarded(false); };
  const discardErrors = () => {
    list.forEach((p, i) => { const k = kindOf(p, badges[i]); if (k === 'error' || k === 'unchanged') discard(p, badges[i]); });
  };
  const selectValid = () => setList((l) => l.map((p, i) => { const k = kindOf(p, badges[i]); return k === 'new' || k === 'updated' ? { ...p, picked: true } : p; }));

  const edit = (p: ImportPost, badge: CodeBadge) => {
    usage('wa_import_edit', true, undefined, { kind: badge.kind, missing: p.missing?.length ?? 0 });
    const ordered = [...keptOf(p), ...p.photos.filter((x) => x.notKept)];
    nav.push('AddUnit', { text: p.post.orig || p.post.text, photos: ordered, fresh: true, noAi: true, fields: p.fields, ...(p.post.code ? { code: p.post.code } : {}), importId: p.id, ...(p.reviewItemId ? { reviewItem: p.reviewItemId } : {}), ...(badge.kind === 'update' ? { edit: badge.code } : {}) });
  };

  /** The post's save key: made once and kept on the post until it is saved, so a retry reuses it. */
  const keyFor = (p: ImportPost) => {
    if (p.saveKey) return p.saveKey;
    const k = newSaveKey();
    patchPost(p.id, { saveKey: k });
    return k;
  };

  /** Uploads the photos through signed links, one key each (each tried 3 times). */
  const uploadAll = async (files: UploadFile[]) => {
    const links = (await api.photoUploadLinks(Math.max(1, Math.min(15, files.length)))).uploads;
    if (links.length < files.length) throw new Error('links');
    const shrunk = compressAhead(files); // shrinking runs ahead 2 at a time (phone memory); sending runs UPLOAD_LANES at a time
    await inLanes(files.length, UPLOAD_LANES, (n) => withRetries(() => uploadPhoto(files[n], links[n], () => undefined, shrunk[n])));
    return links.slice(0, files.length).map((l) => l.key);
  };

  // One post, added without opening it: read, review, upload its 15 photos, save. Anything that needs a person is left for the edit screen.
  const addOne = async (p: ImportPost): Promise<'saved' | 'needs_edit' | 'blocked'> => {
    const fields: UnitFields = withImpliedOwner({ ...nonEmpty(p.fields ?? {}) });
    if (p.post.code && !fields.code) fields.code = p.post.code;
    const body = sendable(withImpliedFeatures(fields));
    const kept = keptOf(p);
    const rv = await api.reviewUnit(body, kept.length);
    if (rv.blockers.length) { patchPost(p.id, { state: 'needs_edit', note: rv.blockers.map((b) => b.label).join(' · ') }); return 'needs_edit'; }
    if (rv.duplicate) { patchPost(p.id, { state: 'needs_edit', note: fill(W.noteDuplicate, { c: rv.duplicate }) }); return 'needs_edit'; }
    const key = keyFor(p);
    let keys: string[] | undefined;
    let legacy: UploadFile[] = [];
    if (kept.length) {
      if (kept.every((f) => f.key)) keys = kept.map((f) => f.key!);
      else {
        try {
          keys = await uploadAll(kept);
        } catch (e) {
          if (e instanceof ApiClientError && (e.status === 404 || e.status === 405)) { keys = undefined; legacy = await compressPhotos(kept); }
          else { patchPost(p.id, { state: 'needs_edit', note: W.noteUploadFailed }); return 'needs_edit'; }
        }
      }
    }
    const chatPost = info?.fingerprint && p.pfp ? { chatFp: info.fingerprint, postFp: p.pfp } : undefined;
    const res = await withSaveCheck(api.createUnit(body, legacy, key, keys, undefined, chatPost, p.reviewItemId), () => api.unitSaveStatus(key));
    if (p.reviewItemId) void qc?.invalidateQueries({ queryKey: ['reviewList'] });
    if ('photosFailed' in res && res.photosFailed > 0) photoFails.current.push(res.code);
    patchPost(p.id, { state: 'saved', savedCode: (res as { code: string }).code, note: undefined, missing: undefined });
    return 'saved';
  };

  // One post for an existing unit that really changes: the stored unit with ONLY the fields the post changed on top (the post's note
  // appended to the stored notes), checked by the form rules, saved as an edit on the version read at the review, then the photos added.
  const addUpdate = async (p: ImportPost, code: string, existingPhotos: number): Promise<'saved' | 'needs_edit'> => {
    const plan = p.plan;
    if (!plan || plan.kind !== 'update' || !plan.existing) return 'needs_edit';
    const done = await loadAttached(brokerId, info?.fingerprint ?? '', code);
    const kept = keptOf(p).filter((f) => !done.includes(f.name)).slice(0, updatePhotoRoom(existingPhotos));
    // The stored unit's form fields with only the plan's patch on top (and the post's note appended to the stored notes).
    const build = async (pl: ChatPlanPost) => sendable(withImpliedFeatures(withImpliedOwner(applyPlanPatch((await api.unitEditFields(code)).fields, pl))));
    const body = await build(plan);
    const rv = await api.reviewUnit(body, kept.length, code);
    if (rv.blockers.length) { patchPost(p.id, { state: 'needs_edit', note: rv.blockers.map((b) => b.label).join(' · ') }); return 'needs_edit'; }
    const key = keyFor(p);
    try {
      await withSaveCheck(api.saveUnitEdit(code, plan.existing.version, body, key), () => api.unitSaveStatus(key));
    } catch (e) {
      if (!(e instanceof ApiClientError && e.status === 409)) throw e;
      // A new plan may have different changes from the ones the broker reviewed.
      const [again] = await planPosts((b) => api.chatPlan(b), [p]);
      const changes = (entry: ChatPlanPost) => JSON.stringify([entry.code, entry.patch, entry.notes_append, entry.changes]);
      if (!again || again.kind !== 'update' || !again.existing || changes(again) !== changes(plan)) {
        const reviewed = withPlan(p, again ?? null);
        patchPost(p.id, { ...reviewed, blocker: again ? reviewed.blocker : 'compare_failed',
          state: 'idle', picked: false, saveKey: undefined, note: W.noteConflict });
        return 'needs_edit';
      }
      const retryBody = await build(again);
      const retryReview = await api.reviewUnit(retryBody, kept.length, code);
      const retryKey = newSaveKey();
      patchPost(p.id, { plan: again, saveKey: retryKey });
      if (retryReview.blockers.length) {
        patchPost(p.id, { state: 'needs_edit', note: retryReview.blockers.map((b) => b.label).join(' · ') });
        return 'needs_edit';
      }
      await withSaveCheck(api.saveUnitEdit(code, again.existing.version, retryBody, retryKey), () => api.unitSaveStatus(retryKey));
    }
    if (kept.length) {
      try {
        const keys = kept.every((f) => f.key) ? kept.map((f) => f.key!) : await uploadAll(kept);
        const photoKey = newSaveKey();
        await withRetries(() => api.unitPhotos(code, { photoKeys: keys, saveKey: photoKey }));
        await saveAttached(brokerId, info?.fingerprint ?? '', code, kept.map((f) => f.name));
      } catch {
        // The unit is saved; its photos can be added from the unit. The result says so (never silent).
        photoFails.current.push(code);
      }
    }
    if (p.reviewItemId) {
      await api.reviewDone(p.reviewItemId).catch(() => undefined);
      void qc?.invalidateQueries({ queryKey: ['reviewList'] });
    }
    patchPost(p.id, { state: 'saved', savedCode: code, note: undefined, missing: undefined });
    return 'saved';
  };

  const addSelected = async () => {
    if (savingRef.current) return;
    const todo = list.map((p, i) => ({ p, b: badges[i] })).filter(({ p, b }) => savable(p, b));
    if (!todo.length) return;
    savingRef.current = true;
    setSaveTotal(todo.length);
    const unchanged = list.map((p, i) => ({ p, b: badges[i] })).filter(({ p, b }) => kindOf(p, b) === 'unchanged').map(({ b }) => (b.kind === 'update' ? b.code : ''));
    const tally = { created: 0, updated: 0, failed: 0 };
    photoFails.current = [];
    setAdding(true);
    setProgress(0);
    stopped.current = false;
    const run = (async () => {
      let done = 0;
      for (const { p: first } of todo) {
        if (stopped.current) break;
        // The latest state of the post (the person may have discarded or unticked it meanwhile).
        const at = listRef.current.findIndex((x) => x.id === first.id);
        const p = listRef.current[at];
        const b = badgesRef.current[at];
        if (!p || !b || !savable(p, b)) { done += 1; if (!unmounted.current) setProgress(done / todo.length); continue; }
        patchPost(p.id, { state: 'working', note: undefined });
        const t0 = Date.now();
        const photos = keptOf(p).length;
        try {
          const r = b.kind === 'update' && p.plan?.kind === 'update' ? await addUpdate(p, b.code, b.photos) : await addOne(p);
          usage('wa_import_add', r === 'saved', Date.now() - t0, { outcome: r, ai: false, photos });
          if (r === 'saved') tally[b.kind === 'update' ? 'updated' : 'created'] += 1; else tally.failed += 1;
          if (r === 'blocked') break;
        } catch (e) {
          usage('wa_import_add', false, Date.now() - t0, { outcome: 'failed', ai: false, photos, reason: e instanceof ApiClientError ? String(e.code || e.status) : 'unexpected' });
          if (!(e instanceof ApiClientError)) reportError(e, 'WhatsAppImport.add');
          tally.failed += 1;
          patchPost(p.id, { state: 'failed', note: e instanceof ApiClientError && e.code === 'plan_limit' ? undefined : W.noteFailed });
          if (e instanceof ApiClientError && e.code === 'plan_limit') { toast(W.planLimit, true); break; }
        }
        done += 1;
        if (!unmounted.current) setProgress(done / todo.length);
      }
    })();
    loop.current = run;
    try { await run; } finally { savingRef.current = false; }
    if (unmounted.current) return;
    setAdding(false);
    setResult({ saved: tally.created + tally.updated, created: tally.created, updated: tally.updated, unchanged: unchanged.filter(Boolean), failed: tally.failed, photosFailed: [...photoFails.current] });
    if (tally.created + tally.updated > 0) toast(fill(W.savedToast, { n: tally.created + tally.updated }));
    // The result card is in the list header: bring it into view.
    flashRef.current?.scrollToOffset({ offset: 0, animated: true });
  };

  // The cards are memoized: every callback below is stable and takes the post's id, so a tick or a note on one card redraws only that card.
  const latest = useRef({ edit, discard });
  latest.current = { edit, discard };
  const onPick = useCallback((id: string) => setList((l) => l.map((p) => (p.id === id ? { ...p, picked: !p.picked } : p))), []);
  const onToggleText = useCallback((id: string) => setOpenText((o) => ({ ...o, [id]: !o[id] })), []);
  const onTogglePhoto = useCallback((id: string, uri: string) => setPhotos(id, (ph) => toggleKeep(ph, uri)), [setPhotos]);
  const onMore = useCallback((id: string) => setMoreOpen((o) => ({ ...o, [id]: true })), []);
  const onEdit = useCallback((id: string) => { const i = listRef.current.findIndex((p) => p.id === id); if (i >= 0) latest.current.edit(listRef.current[i], badgesRef.current[i]); }, []);
  const onDiscard = useCallback((id: string) => { const i = listRef.current.findIndex((p) => p.id === id); if (i >= 0) latest.current.discard(listRef.current[i], badgesRef.current[i]); }, []);
  const renderPost = useCallback(({ item: { p, index }, index: at }: { item: { p: ImportPost; index: number }; index: number }) => (
    <Animated.View layout={layout} entering={enter(Math.min(at, 7))}>
    <PostCard p={p} badge={badges[index]} open={Boolean(openText[p.id])} moreOpen={Boolean(moreOpen[p.id])} locked={p.state === 'working' || adding}
      onPick={onPick} onToggleText={onToggleText} onTogglePhoto={onTogglePhoto} onMore={onMore} onEdit={onEdit} onDiscard={onDiscard} />
    </Animated.View>
  ), [badges, openText, moreOpen, adding, onPick, onToggleText, onTogglePhoto, onMore, onEdit, onDiscard]);
  const listExtra = useMemo(() => [openText, adding, moreOpen, badges, showDiscarded, showPrior, priorSaved, memCount, forgotNote], [openText, adding, moreOpen, badges, showDiscarded, showPrior, priorSaved, memCount, forgotNote]);

  const counts = importCounts(list, badges);
  const canSave = counts.willSave > 0;
  const hasTools = bulkCount.deal + bulkCount.owner > 0 || Boolean(bulkNote) || counts.errors + counts.unchanged > 0 || counts.remaining > 0 || viewCounts.unchanged > 0 || memCount > 0 || Boolean(forgotNote);
  const buttonLabel = counts.willSave === 1 ? W.saveOne : fill(W.saveN, { n: counts.willSave });
  const willSaveLine = `${fill(W.willSave, { n: counts.willSave, a: counts.newCount, b: counts.updated, m: counts.skipped, x: counts.errors, y: counts.unchanged, z: counts.discarded })}${counts.unticked > 0 ? fill(W.willSaveUnticked, { u: counts.unticked }) : ''}`;
  const confirmSave = () => setAsk({ title: W.confirmTitle, body: counts.updated > 0 ? `${willSaveLine}\n${W.overwriteNote}` : willSaveLine, cancel: W.cancel, go: W.confirmGo, onGo: () => { addSelected(); } });

  // Leaving while a save runs, or with units still ticked, asks first (a save in progress stops at the next post).
  const dirty = useRef(false);
  dirty.current = adding || (phase === 'review' && counts.willSave > 0);
  useEffect(() => {
    const sub = (nav as unknown as { addListener?: (ev: string, fn: (e: { preventDefault: () => void; data: { action: never } }) => void) => () => void }).addListener?.('beforeRemove', (e) => {
      if (!dirty.current) return;
      e.preventDefault();
      setAsk({ title: W.leaveTitle, body: W.leaveBody, cancel: W.leaveStay, go: W.leaveGo, destructive: true, onGo: () => { stopped.current = true; nav.dispatch(e.data.action); } });
    });
    return sub;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nav, lang]);

  if (!allowed) {
    return (
      <View style={[styles.screen, { backgroundColor: colors.bg }, styles.center]}>
        <Text style={[styles.tc, { color: colors.text }]}>{W.notAllowed}</Text>
        <Button label={W.addOne} onPress={() => nav.replace('AddUnit')} />
      </View>
    );
  }

  if (phase === 'reading') {
    return <ReadingPhase W={W} stage={stage} pct={pct} onCancel={() => { signal.current.cancelled = true; cancelUnpack(); }} />;
  }

  if (phase === 'pick') {
    return <PickPhase W={W} error={error} onPick={choose} />;
  }

  if (phase === 'range' && info) {
    return (
      <RangePhase
        W={W}
        lang={lang}
        info={info}
        zipName={zipName}
        error={error}
        kind={kind}
        sinceText={sinceText}
        untilText={untilText}
        lastImportAt={lastImportAt}
        rangeError={rangeError}
        rangeSelection={rangeSelection}
        onSelectKind={(k) => { setKind(k); setRangeError(null); }}
        onChangeSince={(v) => { setSinceText(v); setRangeError(null); }}
        onChangeUntil={(v) => { setUntilText(v); setRangeError(null); }}
        onRead={() => read()}
      />
    );
  }

  return (
    <View style={[styles.screen, { backgroundColor: colors.bg }]}>
      <FlashList
        ref={flashRef}
        data={rows}
        keyExtractor={(r) => r.p.id}
        contentContainerStyle={[styles.content, { paddingBottom: barH + spacing.md }]}
        keyboardDismissMode="on-drag" keyboardShouldPersistTaps="handled"
        ItemSeparatorComponent={Gap}
        extraData={listExtra}
        ListHeaderComponent={(
          <ReviewHeader
            W={W}
            lang={lang}
            J={J}
            counts={counts}
            truncated={truncated}
            videos={videos}
            missing={missing}
            codeStatus={codeStatus}
            adding={adding}
            retryCodes={retryCodes}
            hasTools={hasTools}
            toolsOpen={toolsOpen}
            onToggleTools={() => setToolsOpen((v) => !v)}
            bulkCount={bulkCount}
            bulkBusy={bulkBusy}
            applyBulk={applyBulk}
            ownerAll={ownerAll}
            onChangeOwnerAll={(v) => { setOwnerAll(v); setOwnerBad(false); }}
            ownerBad={ownerBad}
            setOwnerBad={setOwnerBad}
            bulkNote={bulkNote}
            discardErrors={discardErrors}
            selectValid={selectValid}
            viewCounts={viewCounts}
            hideUnchanged={hideUnchanged}
            onToggleHideUnchanged={() => setHideUnchanged((v) => !v)}
            memCount={memCount}
            confirmForget={confirmForget}
            forgotNote={forgotNote}
            readFailed={readFailed}
            retryDetails={retryDetails}
            showDiscarded={showDiscarded}
            onToggleDiscarded={() => setShowDiscarded((v) => !v)}
            earlierN={earlierN}
            restoreAll={restoreAll}
            list={list}
            restore={restore}
            result={result}
            kindsShown={kindsShown}
            filterSelection={filterSelection}
            filter={filter}
            setFilter={setFilter}
            onSeeUnits={() => nav.navigate('UnitsList', {})}
            priorSaved={priorSaved}
            showPrior={showPrior}
            onTogglePrior={() => setShowPrior((v) => !v)}
            bringBack={bringBack}
          />
        )}
        renderItem={renderPost}
        ListEmptyComponent={counts.remaining > 0 ? <Text testID="wa-empty-filter" style={[styles.tc, { color: colors.muted }]}>{W.emptyFilter}</Text> : undefined}
        ListFooterComponent={hideUnchanged && filter === 'all' && viewCounts.unchanged > 0 ? (
          <PressableScale soft testID="wa-unchanged-hidden" accessibilityRole="button" style={styles.hit} onPress={() => setHideUnchanged(false)}>
            <Text style={[styles.tc, { color: colors.primaryInk }]}>{fill(W.unchangedHidden, { n: viewCounts.unchanged })}</Text>
          </PressableScale>
        ) : undefined}
      />
      {counts.remaining > 0 || adding ? (
      <View onLayout={(e) => setBarH(e.nativeEvent.layout.height)} style={[styles.bottom, { borderColor: colors.border, backgroundColor: colors.bg, paddingBottom: spacing.md + insets.bottom }]}>
        <Button testID="wa-add" label={buttonLabel} progress={adding ? progress : undefined} disabled={adding || !canSave} onPress={confirmSave} />
        {adding ? <Text style={[styles.tc, { color: colors.muted }]}>{fill(W.savingLine, { d: Math.round(progress * saveTotal), t: saveTotal })} · {W.leaveWarn}</Text> : null}
      </View>
      ) : null}
      <AskSheet ask={ask} onClose={() => setAsk(null)} />
    </View>
  );
}
