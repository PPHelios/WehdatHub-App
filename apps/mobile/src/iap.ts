// Encapsulated RevenueCat (react-native-purchases v11) wrapper.
// Never scatter react-native-purchases imports across screens.
import { Linking, Platform } from 'react-native';
import Purchases, {
  LOG_LEVEL,
  PURCHASES_ERROR_CODE,
  type CustomerInfo,
  type PurchasesPackage,
} from 'react-native-purchases';
import type { Lang, PlanAllowance, RevenueCatPublicKeys, StoreProvider } from '@wehdathub/shared';
import { api } from './api';
import { reportError } from './errorReport';
import { usage } from './usage';

export const SOLO_ENTITLEMENT_ID = 'solo_access';
export const SOLO_PRODUCT_ID = 'wehdathub_solo_monthly';

export type IapActionResult =
  | { status: 'activated' | 'restored'; allowance: PlanAllowance; sandbox: boolean }
  | { status: 'cancelled' | 'pending' | 'already_owned' | 'nothing_to_restore' | 'purchased_sync_pending' | 'identity_mismatch' }
  | { status: 'error'; code: string; message: string };

const STORE_MANAGE_FALLBACK: Record<StoreProvider, string> = {
  app_store: 'https://apps.apple.com/account/subscriptions',
  play_store: 'https://play.google.com/store/account/subscriptions',
};

let configured = false;
let syncPending = false;
let lastActiveState: boolean | null = null;

export const isIapConfigured = (): boolean => configured;
export const isSyncPending = (): boolean => syncPending;
export const setSyncPending = (pending: boolean): void => {
  syncPending = pending;
};

/** Test-only reset hook. */
export function _resetIapForTests(): void {
  configured = false;
  syncPending = false;
  lastActiveState = null;
}

const scrubSecrets = (msg: string): string =>
  String(msg || '').replace(/(appl_|goog_|sk_)[A-Za-z0-9_-]+/g, '$1***');

const isSoloActive = (info: CustomerInfo | null | undefined): boolean =>
  Boolean(info?.entitlements?.active?.[SOLO_ENTITLEMENT_ID]);

/** Configures RevenueCat once per process from server-supplied public keys. */
export function configureIap(keys?: RevenueCatPublicKeys | null): boolean {
  if (configured) return true;
  const apiKey = Platform.OS === 'ios' ? keys?.ios : Platform.OS === 'android' ? keys?.android : undefined;
  if (!apiKey || typeof apiKey !== 'string' || !apiKey.trim()) return false;
  Purchases.configure({ apiKey: apiKey.trim() });
  void Purchases.setLogLevel(__DEV__ ? LOG_LEVEL.DEBUG : LOG_LEVEL.WARN);
  Purchases.setLogHandler((level, message) => {
    if (level === LOG_LEVEL.ERROR) {
      reportError(new Error(scrubSecrets(message)), 'iap');
    }
  });
  Purchases.addShouldPurchasePromoProductListener((deferredPurchase) => {
    if (!configured) return;
    void deferredPurchase()
      .then(async (res) => {
        if (isSoloActive(res?.customerInfo)) {
          await syncWithRetry('post_purchase');
        }
      })
      .catch(() => undefined);
  });
  configured = true;
  return true;
}

/** Syncs the RevenueCat App User ID with the agency UUID when eligible; logs out safely if not. */
export async function syncIapIdentity(opts: { agencyId?: string | null; eligible: boolean }): Promise<boolean> {
  if (!configured) return false;
  const { agencyId, eligible } = opts;
  try {
    if (!eligible || !agencyId) {
      const anon = await Purchases.isAnonymous();
      if (!anon) await Purchases.logOut();
      return false;
    }
    const current = await Purchases.getAppUserID();
    if (current !== agencyId) {
      await Purchases.logIn(agencyId);
    }
    return true;
  } catch (err) {
    reportError(err, 'iap');
    return false;
  }
}

/** Loads the Solo Monthly package from the default offering (supports Play `:monthly` suffix). */
export async function getSoloMonthlyPackage(): Promise<PurchasesPackage | null> {
  if (!configured) return null;
  const t0 = Date.now();
  try {
    const offerings = await Purchases.getOfferings();
    const cur = offerings?.current;
    const pkg =
      cur?.monthly ??
      cur?.availablePackages?.find(
        (p) => String(p.product?.identifier || '').split(':')[0] === SOLO_PRODUCT_ID,
      ) ??
      null;
    usage('iap_offer_loaded', Boolean(pkg), Date.now() - t0, { result: pkg ? 'ok' : 'missing' });
    return pkg;
  } catch (err) {
    usage('iap_offer_loaded', false, Date.now() - t0, { result: 'error', reason: codeOf(err) });
    reportError(err, 'iap');
    return null;
  }
}

function codeOf(err: unknown): string {
  const e = err as { code?: string | number; userCancelled?: boolean } | null;
  if (e?.userCancelled) return String(PURCHASES_ERROR_CODE.PURCHASE_CANCELLED_ERROR);
  return String(e?.code ?? 'unknown');
}

/** Complete RevenueCat SDK error mapper (Spec Section 10.2). */
export function mapIapError(err: unknown, lang: Lang): {
  status: 'cancelled' | 'pending' | 'already_owned' | 'nothing_to_restore' | 'error';
  code: string;
  message: string;
  shouldReport: boolean;
} {
  const ar = lang === 'ar';
  const raw = err as { code?: string | number; userCancelled?: boolean } | null;
  const code = String(raw?.code ?? 'unknown');
  const C = PURCHASES_ERROR_CODE;

  if (raw?.userCancelled || code === String(C.PURCHASE_CANCELLED_ERROR)) {
    return { status: 'cancelled', code: String(C.PURCHASE_CANCELLED_ERROR), message: '', shouldReport: false };
  }
  if (code === String(C.PAYMENT_PENDING_ERROR)) {
    return {
      status: 'pending',
      code,
      message: ar
        ? 'عملية الدفع قيد المراجعة من المتجر. هيتفعّل حسابك تلقائيًا بمجرد التأكيد.'
        : 'Payment is pending store approval. Your access will activate automatically once confirmed.',
      shouldReport: false,
    };
  }
  if (code === String(C.PRODUCT_ALREADY_PURCHASED_ERROR)) {
    return {
      status: 'already_owned',
      code,
      message: ar
        ? 'الاشتراك ده موجود بالفعل على حساب المتجر. بنحاول نستعيده...'
        : 'This subscription is already owned on this store account. Restoring now...',
      shouldReport: false,
    };
  }
  if (code === String(C.RECEIPT_ALREADY_IN_USE_ERROR)) {
    return {
      status: 'error',
      code,
      message: ar
        ? 'الاشتراك ده مرتبط بحساب وحدات هب تاني. استخدم «استعادة المشتريات» لنقله أو ادخل بالحساب التاني.'
        : 'This subscription is linked to another Wehdat Hub account. Tap Restore Purchases to transfer it or sign in to that account.',
      shouldReport: false,
    };
  }
  if (code === String(C.NETWORK_ERROR) || code === String(C.OFFLINE_CONNECTION_ERROR)) {
    return {
      status: 'error',
      code,
      message: ar
        ? 'مفيش اتصال بالإنترنت. تأكد من الاتصال وحاول تاني.'
        : 'No internet connection. Check your connection and try again.',
      shouldReport: false,
    };
  }
  if (code === String(C.STORE_PROBLEM_ERROR)) {
    return {
      status: 'error',
      code,
      message: ar
        ? 'فيه مشكلة مؤقتة في متجر التطبيقات. ممكن تكون العملية اتنفذت — اضغط «استعادة المشتريات» قبل ما تحاول تاني.'
        : 'The app store had a temporary problem. You may have been charged — try Restore Purchases before retrying.',
      shouldReport: true,
    };
  }
  if (code === String(C.OPERATION_ALREADY_IN_PROGRESS_ERROR)) {
    return {
      status: 'error',
      code,
      message: ar
        ? 'فيه عملية دفع شغالة بالفعل. استنى ثواني.'
        : 'A purchase is already in progress. Please wait a moment.',
      shouldReport: false,
    };
  }
  if (code === String(C.PURCHASE_NOT_ALLOWED_ERROR)) {
    return {
      status: 'error',
      code,
      message: ar
        ? 'المشتريات داخل التطبيق مقفولة على الجهاز ده (راجع إعدادات القيود أو حساب المتجر).'
        : 'In-app purchases are not allowed on this device (check restrictions or store account settings).',
      shouldReport: false,
    };
  }
  if (code === String(C.PRODUCT_NOT_AVAILABLE_FOR_PURCHASE_ERROR)) {
    return {
      status: 'error',
      code,
      message: ar
        ? 'الاشتراك غير متاح حاليًا في متجر حسابك.'
        : 'This subscription is currently unavailable in your store region.',
      shouldReport: true,
    };
  }
  if (
    code === String(C.PURCHASE_INVALID_ERROR) ||
    code === String(C.INVALID_CREDENTIALS_ERROR) ||
    code === String(C.INVALID_RECEIPT_ERROR) ||
    code === String(C.INVALID_APP_USER_ID_ERROR)
  ) {
    return {
      status: 'error',
      code,
      message: ar
        ? 'تعذّر إتمام العملية حاليًا. تواصل مع الدعم لو المشكلة استمرت.'
        : 'Unable to complete the purchase right now. Contact support if this persists.',
      shouldReport: true,
    };
  }
  if (code === String(C.MISSING_RECEIPT_FILE_ERROR)) {
    return {
      status: 'nothing_to_restore',
      code,
      message: ar
        ? 'لم يُعثر على إيصال مشتريات لهذا الحساب.'
        : 'No purchase receipt was found for this store account.',
      shouldReport: false,
    };
  }
  if (code === String(C.INSUFFICIENT_PERMISSIONS_ERROR)) {
    return {
      status: 'error',
      code,
      message: ar
        ? 'حساب المتجر على الجهاز لا يملك صلاحية الشراء.'
        : 'This store account does not have permission to make purchases.',
      shouldReport: false,
    };
  }
  if (code === String(C.SIGNATURE_VERIFICATION_ERROR)) {
    return {
      status: 'error',
      code,
      message: ar
        ? 'تعذّر التحقق من أمان الاتصال بالمتجر. تأكد من الشبكة وجرب تاني.'
        : 'Could not securely verify store response. Check your network and retry.',
      shouldReport: true,
    };
  }
  return {
    status: 'error',
    code,
    message: ar ? 'حصلت مشكلة غير متوقعة. حاول تاني.' : 'Something went wrong. Please try again.',
    shouldReport: true,
  };
}

async function ensureIdentity(expectedAgencyId: string): Promise<boolean> {
  try {
    const current = await Purchases.getAppUserID();
    if (current === expectedAgencyId) return true;
    await Purchases.logIn(expectedAgencyId);
    return true;
  } catch (err) {
    reportError(err, 'iap');
    return false;
  }
}

async function syncWithRetry(kind: 'post_purchase' | 'retry' | 'listener' | 'foreground', retries = 1): Promise<{ ok: true; allowance: PlanAllowance; active: boolean; sandbox: boolean } | { ok: false; reason: string }> {
  const t0 = Date.now();
  let lastReason = 'sync_failed';
  for (let i = 0; i <= retries; i++) {
    try {
      const res = await api.iapSync();
      if (res.active) {
        syncPending = false;
        usage('iap_sync', true, Date.now() - t0, { kind, result: 'active' });
        return { ok: true, allowance: res.allowance, active: true, sandbox: res.sandbox };
      }
      lastReason = 'not_active_yet';
    } catch (err) {
      const status = (err as { status?: number })?.status;
      lastReason = status ? String(status) : 'network';
      if (i < retries) {
        await new Promise<void>((r) => setTimeout(r, 1500));
        continue;
      }
    }
  }
  usage('iap_sync', false, Date.now() - t0, { kind, reason: lastReason });
  return { ok: false, reason: lastReason };
}

/** Retries server activation silently after a store purchase succeeded offline / during 503. */
export async function retryPendingIapSync(lang: Lang): Promise<IapActionResult | null> {
  if (!syncPending) return null;
  const r = await syncWithRetry('retry', 0);
  if (r.ok && r.active) {
    return { status: 'activated', allowance: r.allowance, sandbox: r.sandbox };
  }
  void lang;
  return { status: 'purchased_sync_pending' };
}

/** Purchases the Solo Monthly package with strict pre-flight identity check and sync retry. */
export async function purchaseSoloMonthly(pkg: PurchasesPackage, expectedAgencyId: string, lang: Lang): Promise<IapActionResult> {
  if (!configured || !expectedAgencyId) return { status: 'identity_mismatch' };
  const t0 = Date.now();
  if (!(await ensureIdentity(expectedAgencyId))) {
    usage('iap_purchase', false, Date.now() - t0, { result: 'error', reason: 'identity_mismatch' });
    return { status: 'identity_mismatch' };
  }
  try {
    await Purchases.purchasePackage(pkg);
    const sync = await syncWithRetry('post_purchase', 1);
    if (sync.ok && sync.active) {
      usage('iap_purchase', true, Date.now() - t0, { result: 'activated' });
      return { status: 'activated', allowance: sync.allowance, sandbox: sync.sandbox };
    }
    syncPending = true;
    usage('iap_purchase', false, Date.now() - t0, { result: 'sync_pending', reason: sync.ok ? 'inactive' : sync.reason });
    return { status: 'purchased_sync_pending' };
  } catch (err) {
    const mapped = mapIapError(err, lang);
    if (mapped.status === 'cancelled') {
      usage('iap_purchase', true, Date.now() - t0, { result: 'cancelled' });
      return { status: 'cancelled' };
    }
    if (mapped.status === 'pending') {
      usage('iap_purchase', true, Date.now() - t0, { result: 'pending' });
      return { status: 'pending' };
    }
    if (mapped.status === 'already_owned') {
      usage('iap_purchase', false, Date.now() - t0, { result: 'error', reason: mapped.code });
      return { status: 'already_owned' };
    }
    usage('iap_purchase', false, Date.now() - t0, { result: 'error', reason: mapped.code });
    if (mapped.shouldReport) reportError(err, 'iap');
    return { status: 'error', code: mapped.code, message: mapped.message };
  }
}

/** Restores store purchases and syncs entitlement state with the server. */
export async function restoreSoloPurchases(expectedAgencyId: string, lang: Lang): Promise<IapActionResult> {
  if (!configured || !expectedAgencyId) return { status: 'identity_mismatch' };
  const t0 = Date.now();
  if (!(await ensureIdentity(expectedAgencyId))) {
    usage('iap_restore', false, Date.now() - t0, { result: 'error', reason: 'identity_mismatch' });
    return { status: 'identity_mismatch' };
  }
  try {
    const info = await Purchases.restorePurchases();
    if (!isSoloActive(info)) {
      usage('iap_restore', true, Date.now() - t0, { result: 'empty' });
      return { status: 'nothing_to_restore' };
    }
    const sync = await syncWithRetry('post_purchase', 1);
    if (sync.ok && sync.active) {
      usage('iap_restore', true, Date.now() - t0, { result: 'restored' });
      return { status: 'restored', allowance: sync.allowance, sandbox: sync.sandbox };
    }
    syncPending = true;
    usage('iap_restore', false, Date.now() - t0, { result: 'sync_pending', reason: sync.ok ? 'inactive' : sync.reason });
    return { status: 'purchased_sync_pending' };
  } catch (err) {
    const mapped = mapIapError(err, lang);
    if (mapped.status === 'nothing_to_restore') {
      usage('iap_restore', true, Date.now() - t0, { result: 'empty' });
      return { status: 'nothing_to_restore' };
    }
    usage('iap_restore', false, Date.now() - t0, { result: 'error', reason: mapped.code });
    if (mapped.shouldReport) reportError(err, 'iap');
    return { status: 'error', code: mapped.code, message: mapped.message };
  }
}

/** Opens Apple App Store or Google Play subscription management safely (allowlisted hosts only). */
export async function openStoreSubscriptionManagement(
  provider?: StoreProvider | null,
  managementUrl?: string | null,
): Promise<void> {
  const targetProvider: StoreProvider = provider ?? (Platform.OS === 'android' ? 'play_store' : 'app_store');
  const candidate = String(managementUrl || '').trim();
  const safe =
    candidate.startsWith('https://apps.apple.com/') || candidate.startsWith('https://play.google.com/')
      ? candidate
      : STORE_MANAGE_FALLBACK[targetProvider];
  usage('iap_manage_tap', true, undefined, { kind: targetProvider });
  await Linking.openURL(safe).catch(() => undefined);
}

/** Fires onActive only on inactive -> active transition for solo_access (e.g. deferred Ask-to-Buy / pending cash). */
export function subscribeCustomerInfoUpdates(onActive: () => void): () => void {
  if (!configured) return () => undefined;
  const listener = (info: CustomerInfo) => {
    const active = isSoloActive(info);
    if (lastActiveState === false && active) {
      onActive();
    }
    lastActiveState = active;
  };
  Purchases.addCustomerInfoUpdateListener(listener);
  return () => {
    Purchases.removeCustomerInfoUpdateListener(listener);
  };
}
