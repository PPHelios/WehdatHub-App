import { useEffect, useRef } from 'react';
import { AppState, Platform } from 'react-native';
import { API_BASE_URL, APP_VERSION } from './config';
import { useAuth } from './auth';
import { track } from './analytics';

/**
 * Feature use and timings, sent to the server in small batches (POST /usage-events). Never a name, phone or free text:
 * only an event name, ok/failed, milliseconds and short codes. Sending is quiet and never blocks or breaks the app.
 */
export type UsageEvent = 'ask' | 'search' | 'voice_search' | 'voice_transcript_outcome' | 'search_corrected' | 'route_override' | 'voice_edited' | 'assistant_query_run' | 'assistant_action_tapped' | 'lead_nudge_sent' | 'home_priority_tapped' | 'home_tip_tapped' | 'home_tip_dismissed' | 'open_unit' | 'flyer_make' | 'flyer_share' | 'client_link' | 'call_tap' | 'whatsapp_tap' | 'lead_assign' | 'lead_paste' | 'unit_save' | 'unit_share' | 'photo_upload' | 'screen_slow' | 'share_in' | 'wa_import_share' | 'wa_import_read' | 'wa_import_codes' | 'wa_import_reader' | 'wa_import_add' | 'wa_import_edit' | 'wa_import_bulk' | 'wa_import_discard' | 'copy' | 'ad_open' | 'ad_copy' | 'ad_share' | 'ad_save_photos' | 'ad_settings_save' | 'compound_ad_save' | 'screen_load' | 'iap_offer_loaded' | 'iap_purchase' | 'iap_restore' | 'iap_sync' | 'iap_manage_tap';

/** Which range the person read in the WhatsApp import (sent as the `since_kind` meta key; the server keeps it in its META_KEYS list). */
export type SinceKind = 'last' | '7' | '30' | '90' | 'all' | 'custom';

type Item = { event: UsageEvent; ok: boolean; ms?: number; meta?: Record<string, string | number | boolean> & { since_kind?: SinceKind } };

// Import diagnostics feed the owner's import report. Taps and shares go to Google and to our server.
const IMPORT_STEPS = new Set<UsageEvent>(['wa_import_share', 'wa_import_read', 'wa_import_add']);
const ALSO_GOOGLE = new Set<UsageEvent>(['flyer_share', 'unit_share', 'call_tap', 'whatsapp_tap']);

let queue: Item[] = [];
let queueToken: string | null = null;
const trail: string[] = [];
/** The last few things the person did (names only), sent with a report so we can see what led up to it. */
export const usageTrail = (): string[] => [...trail];
let timer: ReturnType<typeof setTimeout> | null = null;

export function usage(event: UsageEvent, ok = true, ms?: number, meta?: Item['meta']) {
  trail.push(`${event}${ok ? '' : ' (failed)'}`);
  if (trail.length > 10) trail.shift();
  const token = useAuth.getState().token;
  // What is tapped in the sample office is not work on real units or leads.
  if (!token || useAuth.getState().own) return;
  if (event === 'voice_transcript_outcome' && typeof meta?.stage === 'string' && typeof meta.outcome === 'string') {
    void track(event, { stage: meta.stage, outcome: meta.outcome, ok: Number(ok), ...(ms === undefined ? {} : { duration_ms: Math.round(ms) }) });
  }
  if (IMPORT_STEPS.has(event)) track('feature_used', { feature: event, ok: Number(ok) });
  if (ALSO_GOOGLE.has(event)) void track('feature_used', { feature: event, ok: Number(ok), ...(ms === undefined ? {} : { duration_ms: Math.round(ms) }) });
  enqueue(token, event, ok, ms, meta);
}

function enqueue(token: string, event: UsageEvent, ok: boolean, ms?: number, meta?: Item['meta']) {
  if (useAuth.getState().token !== token) return;
  if (queueToken !== token) queue = [];
  queueToken = token;
  queue.push({ event, ok, ms: ms === undefined ? undefined : Math.round(ms), meta: { platform: Platform.OS, app_version: APP_VERSION, ...(meta ?? {}) } });
  if (queue.length >= 20) flushUsage();
  else if (!timer) {
    timer = setTimeout(() => { flushUsage(); }, 30000);
    (timer as unknown as { unref?: () => void })?.unref?.();
  }
}

/** Runs the call, records how long it took and whether it worked, and returns its result (or rethrows its error). */
export async function timed<T>(event: UsageEvent, run: () => Promise<T>, meta?: Item['meta']): Promise<T> {
  const t0 = Date.now();
  try {
    const r = await run();
    usage(event, true, Date.now() - t0, meta);
    return r;
  } catch (e) {
    usage(event, false, Date.now() - t0, meta);
    throw e;
  }
}

let signupStartSent = false;

/** Fires a quiet pre-login beacon once per app session when the user taps "Start free trial"; never blocks or throws. */
export function reportSignupStart() {
  if (signupStartSent) return;
  signupStartSent = true;
  try {
    fetch(`${API_BASE_URL}/api/v1/auth/signup/start`, {
      method: 'POST',
      headers: { 'X-App-Platform': Platform.OS, 'X-App-Version': APP_VERSION }
    }).catch(() => undefined);
  } catch {
    // Never block sign-up.
  }
}

export async function flushUsage() {
  if (timer) clearTimeout(timer);
  timer = null;
  const token = useAuth.getState().token;
  if (token !== queueToken) queue = [];
  if (!token || !queue.length) return;
  const events = queue.splice(0, 20);
  try {
    await fetch(`${API_BASE_URL}/api/v1/usage-events`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}`, 'X-App-Platform': Platform.OS, 'X-App-Version': APP_VERSION },
      body: JSON.stringify({ events })
    });
  } catch {
    // Dropped on purpose: usage numbers must never cost the user anything.
  }
}

/** Sends what is waiting when the app goes to the background. Call once at start. */
export function startUsage() {
  const sub = AppState.addEventListener('change', (s) => {
    if (s !== 'active') flushUsage();
  });
  return () => sub.remove();
}

const APP_STARTED = Date.now();
let startSent = false;

// Every load slower than 3 seconds is sent, and 1 in 10 of the others (the owner board counts those ten times).
function sendLoad(screen: string, ms: number) {
  if (ms > 3000 || Math.random() < 0.1) usage('screen_load', true, ms, { screen });
}

/** Times a main screen from opening it to its data showing; the first one also gives the app's start time. */
export function useScreenLoad(screen: 'home' | 'units' | 'unit' | 'leads' | 'lead', ready: boolean) {
  const opened = useRef(Date.now());
  const done = useRef(false);
  useEffect(() => {
    if (!ready || done.current) return;
    done.current = true;
    sendLoad(screen, Date.now() - opened.current);
    if (!startSent) {
      startSent = true;
      sendLoad('app_start', Date.now() - APP_STARTED);
    }
  }, [ready, screen]);
}
