import React, { useEffect, useState } from 'react';
import { startUsage, usage } from './src/usage';
import { markIntroSeen } from './src/firstVisit';
import { AppState, I18nManager, Linking, StatusBar, useColorScheme } from 'react-native';
import { BusyProvider } from './src/busy';
import { ToastHost, toast } from './src/components/Toast';
import { KeypadDoneBar } from './src/components/KeypadDoneBar';
import { KeyboardLift } from './src/components/KeyboardLift';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { QueryClient, focusManager } from '@tanstack/react-query';
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import { DAY, listsBuster, listsStore, shouldKeep } from './src/lists';
import { inSample, leaveSample, realListsOnly, startSample } from './src/sample';
import { TourCard } from './src/components/TourCard';
import { OfflineFrame } from './src/offline';
import { SideSafe } from './src/layout';
import { NextShowing } from './src/components/NextShowing';
import { PlanBlockedGate } from './src/components/PlanBlockedGate';
import { PlanLockSheet } from './src/components/PlanLockSheet';
import { BiometricOfferSheet } from './src/components/BiometricOfferSheet';
import { AppText as Text } from './src/components/AppText';
import { Button } from './src/components/Button';
import { Sheet } from './src/components/Sheet';
import { isOutdated } from '@wehdathub/shared';
import type { ApiBroker, AppConfig, Nav } from '@wehdathub/shared';
import { configOptions, meOptions, resetForRole } from './src/queries';
import { api } from './src/api';
import { useAuth } from './src/auth';
import { LockScreen } from './src/components/LockScreen';
import { UpdateScreen } from './src/components/UpdateScreen';
import { APP_VERSION } from './src/config';
import { loadServer } from './src/server';
import { StagingBar } from './src/components/StagingBar';
import { LOCK_AFTER_MS, useLock } from './src/lock';
import { clearPlaces, usePlaceSync } from './src/placeList';
import { RootNavigation, navigationRef, atRest, onFirstPage, whenNavReady } from './src/navigation';
import { startAppFixes } from './src/appFixes';
import { startAnalytics } from './src/analytics';
import { installErrorReporting } from './src/errorReport';
import notifee from '@notifee/react-native';
import { isOwnerPlace, openPlace } from './src/ownerDash';
import { screenFor, startCrashReports, startFirebase, startPush } from './src/push';
import { configureIap, isSyncPending, retryPendingIapSync, subscribeCustomerInfoUpdates, syncIapIdentity } from './src/iap';
import { usePlanLock } from './src/planLock';
import { isSoloAccount } from './src/soloAccount';
import { callLead, onLeadAlertEvent, takePendingLeadAlert } from './src/leadAlert';
import { watchShares, type SharedItems } from './src/share';
import { hasNavApp } from './src/rights';
import { syncDirection } from './src/direction';
import { usePrefs } from './src/prefs';
import { t } from './src/i18n';
import { sx } from './src/sharedStyles';
import { useSplash } from './src/splash';
import { Splash } from './src/components/Splash';

I18nManager.allowRTL(true);
useSplash.setState({ playing: true });

const queries = new QueryClient({ defaultOptions: {
  // Offline, a call fails and says so (errors.ts) instead of waiting in silence; saved lists stay on screen.
  queries: { retry: 1, staleTime: 30_000, gcTime: DAY, networkMode: 'always' },
  mutations: { networkMode: 'always' },
} });

// Tell TanStack when the app is in the foreground (refetch on focus).
focusManager.setEventListener((handleFocus) => {
  const sub = AppState.addEventListener('change', (st) => handleFocus(st === 'active'));
  return () => sub.remove();
});

/** What arrives from outside is for the real account: the sample office closes first, and the pages are drawn again before it opens. */
function openInRealAccount(go: () => void) {
  const prevId = useAuth.getState().broker?.id;
  leaveSample();
  whenNavReady(go, { afterRemount: prevId !== useAuth.getState().broker?.id });
}

export default function App() {
  useEffect(() => installErrorReporting(), []);
  useEffect(() => startUsage(), []);
  useEffect(() => startSample(queries), []);
  const restore = useAuth((s) => s.restore);
  const status = useAuth((s) => s.status);
  const brokerId = useAuth((s) => s.broker?.id);
  const locked = useLock((s) => s.locked);
  const systemScheme = useColorScheme();
  const appearance = usePrefs((s) => s.appearance);
  const scheme = appearance === 'system' ? systemScheme : appearance;
  const opening = useSplash((s) => s.playing);
  const [tooOld, setTooOld] = useState<AppConfig | null>(null);
  const [restartPrompt, setRestartPrompt] = useState(false);

  useEffect(() => {
    useLock.getState().load();
    usePrefs.getState().load();
    // The chosen server first: the saved session and every call below belong to it.
    void loadServer().then(() => {
      restore();
      // The server says the lowest app version it supports. A failure to ask never blocks the app.
      queries.fetchQuery(configOptions).then((c) => isOutdated(APP_VERSION, c.minAppVersion) && setTooOld(c)).catch(() => undefined);
    });
  }, [restore]);

  // The layout direction follows the app language; a change only shows after the app is reopened.
  const lang = useAuth((s) => s.broker?.lang);
  useEffect(() => {
    if (status === 'signedIn' && lang && syncDirection(lang)) setRestartPrompt(true);
    // A restored or new session means this install has been used: the first-visit choices never show again.
    if (status === 'signedIn') markIntroSeen();
  }, [status, lang]);

  // Quick fixes without a store update. Asked again after sign-in: a trial is open by phone number.
  useEffect(() => (status === 'loading' ? undefined : startAppFixes(atRest)), [status]);

  // Lock after 30 seconds in the background.
  useEffect(() => {
    let left: number | null = null;
    const sub = AppState.addEventListener('change', (st) => {
      if (st === 'background' || st === 'inactive') left = left ?? Date.now();
      else {
        if (left !== null && Date.now() - left > LOCK_AFTER_MS) useLock.getState().lock();
        left = null;
        // A phone left open for days still learns that this version is no longer supported.
        queries.fetchQuery({ ...configOptions, staleTime: 0 }).then((c) => isOutdated(APP_VERSION, c.minAppVersion) && setTooOld(c)).catch(() => undefined);
      }
    });
    return () => sub.remove();
  }, []);

  // Every fresh /me carries the current role; what was loaded for the old role is read again.
  useEffect(() => queries.getQueryCache().subscribe((e) => {
    if (e.type !== 'updated' || e.action.type !== 'success' || e.query.queryKey[0] !== 'me') return;
    const fresh = (e.query.state.data as { broker?: ApiBroker } | undefined)?.broker;
    if (fresh) void useAuth.getState().syncRole(fresh).then((changed) => { if (changed) void resetForRole(queries); });
  }), []);

  // Something shared in from another app: text or photos ask what to do with them (the review list), a voice note opens Add unit.
  useEffect(() => {
    if (status !== 'signedIn') return;
    const take = (s: SharedItems) => {
      if (s.tooBig) toast(t(useAuth.getState().broker?.lang === 'en' ? 'en' : 'ar', 'shareTooBig'), true);
      if (s.voicesDropped) toast(useAuth.getState().broker?.lang === 'en' ? `Only the first 2 voice notes are read. Ignored ${s.voicesDropped}.` : `قرينا أول صوتين بس (الحد الأقصى 2). تجاهلنا ${s.voicesDropped}.`, true);
      if (s.duplicatePhotos) toast(useAuth.getState().broker?.lang === 'en' ? `${s.duplicatePhotos} shared photos look like duplicates — review them before saving.` : `في ${s.duplicatePhotos} صور شكلها مكررة — راجعها قبل الحفظ.`, true);
      if (!s.zip && !s.voices?.length && !s.text && !s.photos?.length) return;
      // A WhatsApp chat export (a zip) opens the import screen. An old server without the review list still gets Add unit.
      if (s.zip) { usage('wa_import_share', true); usage('share_in', true, undefined, { kind: 'zip' }); }
      const go = () => (s.zip ? navigationRef.navigate('WhatsAppImport', { zip: s.zip }) : navigationRef.navigate('AddUnit', s));
      const open = (fn: () => void) => whenNavReady(fn);
      const keepOrOpen = () => {
        if (s.zip) return open(go);
        if (s.voices?.length || (!s.text && !s.photos?.length)) { usage('share_in', true, undefined, { kind: s.voices?.length ? 'voice' : 'unit' }); return open(go); }
        const ask = (nav?: Nav) => {
          const toReview = hasNavApp(nav, 'ReviewList');
          usage('share_in', true, undefined, { kind: toReview ? 'review' : 'unit' });
          open(toReview ? () => navigationRef.navigate('ReviewList', { share: s }) : go);
        };
        return queries.fetchQuery(meOptions()).then((m) => ask(m.nav)).catch(() => ask(queries.getQueryData(meOptions().queryKey)?.nav));
      };
      // Text only, shared by a manager or the owner: a portal enquiry (Bayut, Dubizzle, Nawy) opens its own screen.
      const rights = queries.getQueryData(meOptions().queryKey)?.rights;
      const text = s.text;
      if (text && !s.zip && !s.photos?.length && !s.voices?.length && (rights?.manager || rights?.agencyOwner)) {
        api.readPortalEnquiry(text)
          .then((r) => { usage('share_in', true, undefined, { kind: 'portal' }); open(() => navigationRef.navigate('PortalEnquiry', { message: text, enquiry: { portal: r.portal, name: r.name, link: r.link, listingNo: r.listingNo } })); })
          .catch(() => { void keepOrOpen(); });
        return;
      }
      void keepOrOpen();
    };
    return watchShares((s) => {
      if (!inSample()) return take(s);
      // Out of the sample office first, then wait for the real account's navigator before reading /me and navigating.
      const prevId = useAuth.getState().broker?.id;
      leaveSample();
      whenNavReady(() => {
        void queries.fetchQuery(meOptions()).catch(() => undefined).then(() => take(s));
      }, { afterRemount: prevId !== useAuth.getState().broker?.id });
    });
  }, [status]);

  // The live info in the Dynamic Island opens its lead through an app link.
  useEffect(() => {
    if (status !== 'signedIn') return undefined;
    const open = (url?: string | null) => {
      const s = screenFor(url);
      if (!s) return;
      const go = () => openPlace(navigationRef.navigate as never, s);
      whenNavReady(go);
    };
    Linking.getInitialURL().then(open).catch(() => undefined);
    const sub = Linking.addEventListener('url', (e) => open(e.url));
    return () => sub.remove();
  }, [status]);

  // The place list is kept on the phone: checked on sign-in, when the app comes back, and cleared on sign-out.
  useEffect(() => {
    if (status === 'signedOut') {
      clearPlaces().catch(() => undefined);
      // The session ended (e.g. a 401): drop the last person's cached data, as the manual logout does.
      queries.clear();
      listsStore.removeClient();
      return;
    }
  }, [status]);
  usePlaceSync(status === 'signedIn');

  // Crash reporting and Analytics can start before sign-in. Push needs a signed-in broker.
  useEffect(() => {
    if (status === 'loading') return;
    let stop = () => undefined as void;
    let gone = false;
    queries
      .fetchQuery(configOptions)
      .then(async (c) => {
        if (gone) return;
        configureIap(c.revenueCat);
        if (status === 'signedOut') {
          void syncIapIdentity({ eligible: false });
        }
        if (!(await startFirebase(c.firebase)) || gone) return;
        startCrashReports();
        startAnalytics();
        if (status !== 'signedIn') return;
        const markTapped = (nid: string) => openInRealAccount(() => {
          api.notificationRead(nid).then(() => queries.invalidateQueries({ queryKey: ['inbox'] })).catch(() => undefined);
        });
        const off = await startPush((s) => {
          openInRealAccount(() => openPlace(navigationRef.navigate as never, s));
        }, async (text, s) => {
          if (gone) return;
          toast(text);
          // The sample office's pages hold made-up data; the real ones are read again on the way back.
          if (inSample()) return;
          const keys = [['inbox'], ['leads'], ['units'], ['today']];
          if (s?.name === 'Lead') keys.push(['lead', s.params.ref]);
          if (s?.name === 'Unit') keys.push(['unit', s.params.code]);
          if (s?.name === 'Links') keys.push(['sentLinks']);
          if (s && isOwnerPlace(s)) keys.push(['platform']);
          await Promise.all(keys.map((queryKey) => queries.invalidateQueries({ queryKey })));
        }, (nid) => markTapped(nid));
        // A press on a new-lead alert: open the lead, and for Call also open the dialer with its number.
        const actOnAlert = async () => {
          const p = await takePendingLeadAlert();
          if (!p || gone) return;
          if (p.nid) markTapped(p.nid);
          const s = screenFor(p.url) ?? { name: 'Lead' as const, params: { ref: p.ref } };
          openInRealAccount(() => openPlace(navigationRef.navigate as never, s));
          if (p.action === 'call') await callLead(p.ref).catch(() => undefined);
        };
        void actOnAlert();
        const offForeground = notifee.onForegroundEvent(async (e) => { await onLeadAlertEvent(e); await actOnAlert(); });
        const onActive = AppState.addEventListener('change', (st) => { if (st === 'active') void actOnAlert(); });
        const offAll = () => { off(); offForeground(); onActive.remove(); };
        if (gone) offAll();
        else stop = offAll;
      })
      .catch(() => undefined);
    return () => {
      gone = true;
      stop();
    };
  }, [status]);

  // RevenueCat identity sync, deferred-purchase listener, and offline-sync retry on foreground.
  useEffect(() => {
    if (status === 'loading') return;
    let gone = false;
    let unsub = () => undefined as void;
    const syncIdentity = async () => {
      try {
        const c = await queries.fetchQuery(configOptions);
        if (gone) return;
        configureIap(c.revenueCat);
        const own = useAuth.getState().own;
        if (status !== 'signedIn' || own) {
          await syncIapIdentity({ eligible: false });
          return;
        }
        const me = await queries.fetchQuery(meOptions());
        if (gone) return;
        const usageData = await api.usage().catch(() => null);
        const store = usageData?.allowance?.store;
        const eligible = Boolean(
          me.rights?.agencyOwner &&
          !useAuth.getState().own &&
          (store ? store.eligible || store.provider !== null : isSoloAccount()),
        );
        await syncIapIdentity({ agencyId: me.agency?.id ?? null, eligible });
        if (eligible && !gone) {
          unsub = subscribeCustomerInfoUpdates(() => {
            void api.iapSync()
              .then(() => {
                usePlanLock.getState().clear();
                return Promise.all([
                  queries.invalidateQueries({ queryKey: ['usage'] }),
                  queries.invalidateQueries({ queryKey: ['plan'] }),
                  queries.invalidateQueries({ queryKey: ['me'] }),
                ]);
              })
              .catch(() => undefined);
          });
        }
      } catch {
        // Non-blocking: never fail app startup on IAP config/sync issues.
      }
    };
    void syncIdentity();
    const sub = AppState.addEventListener('change', (st) => {
      if (st === 'active' && isSyncPending()) {
        const lang = useAuth.getState().broker?.lang === 'en' ? 'en' : 'ar';
        void retryPendingIapSync(lang).then((r) => {
          if (r?.status === 'activated') {
            usePlanLock.getState().clear();
            void Promise.all([
              queries.invalidateQueries({ queryKey: ['usage'] }),
              queries.invalidateQueries({ queryKey: ['plan'] }),
              queries.invalidateQueries({ queryKey: ['me'] }),
            ]);
          }
        });
      }
    });
    return () => {
      gone = true;
      unsub();
      sub.remove();
    };
  }, [status]);

  return (
    <GestureHandlerRootView style={sx.flex1}>
    <KeyboardProvider>
    <SafeAreaProvider>
      <StatusBar barStyle={scheme === 'dark' && !opening ? 'light-content' : 'dark-content'} />
      {tooOld ? (
        <UpdateScreen config={tooOld} />
      ) : status === 'loading' ? (
        <RootNavigation />
      ) : (
        <PersistQueryClientProvider key={listsBuster(brokerId)} client={queries} persistOptions={{ persister: realListsOnly, maxAge: DAY, buster: listsBuster(brokerId), dehydrateOptions: { shouldDehydrateQuery: (q) => !!brokerId && q.state.status === 'success' && shouldKeep(q.queryKey) } }}>
          <OfflineFrame>
            <SideSafe>
              <BusyProvider>
                <KeyboardLift>
                  <RootNavigation />
                </KeyboardLift>
              </BusyProvider>
            </SideSafe>
          </OfflineFrame>
          <TourCard />
          {locked && status === 'signedIn' ? <LockScreen /> : null}
          <PlanBlockedGate />
          <NextShowing />
          <PlanLockSheet onOpenPlan={() => navigationRef.isReady() && navigationRef.navigate('Plan')} />
          <BiometricOfferSheet />
          <Sheet
            visible={restartPrompt}
            onClose={() => setRestartPrompt(false)}
            title={lang === 'en' ? 'Reopen the app' : 'افتح التطبيق تاني'}
            testID="restart-layout-sheet"
          >
            <Text>{t(lang ?? 'ar', 'restartForLayout')}</Text>
            <Button testID="restart-layout-ok" label={lang === 'en' ? 'Got it' : 'تمام'} onPress={() => setRestartPrompt(false)} />
          </Sheet>
          <StagingBar onMain={() => queries.clear()} />
          <ToastHost />
          <KeypadDoneBar />
        </PersistQueryClientProvider>
      )}
      <Splash blocked={Boolean(tooOld) || (locked && status === 'signedIn')} onSpotScreen={onFirstPage} />
    </SafeAreaProvider>
    </KeyboardProvider>
    </GestureHandlerRootView>
  );
}
