import { Linking } from 'react-native';
import Purchases, { PURCHASES_ERROR_CODE, type PurchasesPackage } from 'react-native-purchases';
import {
  _resetIapForTests,
  configureIap,
  getSoloMonthlyPackage,
  isIapConfigured,
  isSyncPending,
  mapIapError,
  openStoreSubscriptionManagement,
  purchaseSoloMonthly,
  restoreSoloPurchases,
  retryPendingIapSync,
  setSyncPending,
  subscribeCustomerInfoUpdates,
  syncIapIdentity,
} from '../src/iap';
import { api } from '../src/api';

jest.mock('../src/api', () => ({
  api: { iapSync: jest.fn() },
}));
jest.mock('../src/errorReport', () => ({ reportError: jest.fn() }));
jest.mock('../src/usage', () => ({ usage: jest.fn() }));

const mockPkg = { identifier: '$rc_monthly', product: { identifier: 'wehdathub_solo_monthly:monthly', priceString: 'EGP 299.99' } } as unknown as PurchasesPackage;

beforeEach(() => {
  jest.clearAllMocks();
  _resetIapForTests();
  jest.spyOn(Linking, 'openURL').mockResolvedValue(true as never);
});

test('configureIap is idempotent and no-ops without key', () => {
  expect(configureIap(null)).toBe(false);
  expect(isIapConfigured()).toBe(false);
  expect(configureIap({ ios: 'appl_test', android: 'goog_test' })).toBe(true);
  expect(configureIap({ ios: 'appl_other', android: 'goog_other' })).toBe(true);
  expect(Purchases.configure).toHaveBeenCalledTimes(1);
});

test('syncIapIdentity skips logOut when anonymous and logs in only when agency differs', async () => {
  configureIap({ ios: 'appl_test', android: 'goog_test' });
  (Purchases.isAnonymous as jest.Mock).mockResolvedValueOnce(true);
  await syncIapIdentity({ eligible: false });
  expect(Purchases.logOut).not.toHaveBeenCalled();

  (Purchases.isAnonymous as jest.Mock).mockResolvedValueOnce(false);
  await syncIapIdentity({ eligible: false });
  expect(Purchases.logOut).toHaveBeenCalledTimes(1);

  (Purchases.getAppUserID as jest.Mock).mockResolvedValueOnce('$RCAnonymousID:x');
  await syncIapIdentity({ agencyId: 'ag-1', eligible: true });
  expect(Purchases.logIn).toHaveBeenCalledWith('ag-1');
});

test('getSoloMonthlyPackage supports current.monthly and Play :monthly fallback', async () => {
  configureIap({ ios: 'appl_test', android: 'goog_test' });
  (Purchases.getOfferings as jest.Mock).mockResolvedValueOnce({ current: { monthly: null, availablePackages: [mockPkg] } });
  expect(await getSoloMonthlyPackage()).toBe(mockPkg);
});

test('purchaseSoloMonthly guards identity mismatch, activates on sync, and sets purchased_sync_pending on offline sync', async () => {
  configureIap({ ios: 'appl_test', android: 'goog_test' });
  (Purchases.getAppUserID as jest.Mock).mockResolvedValueOnce('$RCAnonymousID:x');
  (Purchases.logIn as jest.Mock).mockRejectedValueOnce(new Error('login fail'));
  expect(await purchaseSoloMonthly(mockPkg, 'ag-1', 'en')).toEqual({ status: 'identity_mismatch' });
  expect(Purchases.purchasePackage).not.toHaveBeenCalled();

  (Purchases.getAppUserID as jest.Mock).mockResolvedValue('ag-1');
  (Purchases.purchasePackage as jest.Mock).mockResolvedValue({ customerInfo: { entitlements: { active: { solo_access: {} } } } });
  (api.iapSync as jest.Mock).mockResolvedValueOnce({ ok: true, synced: true, active: true, sandbox: false, status: 'active', allowance: { source: 'paid' } });
  expect((await purchaseSoloMonthly(mockPkg, 'ag-1', 'en')).status).toBe('activated');

  // Both sync attempts fail -> purchased_sync_pending (NOT error)
  jest.useFakeTimers();
  (api.iapSync as jest.Mock).mockRejectedValue(Object.assign(new Error('503'), { status: 503 }));
  const p = purchaseSoloMonthly(mockPkg, 'ag-1', 'en');
  await jest.advanceTimersByTimeAsync(2000);
  expect(await p).toEqual({ status: 'purchased_sync_pending' });
  expect(isSyncPending()).toBe(true);
  jest.useRealTimers();

  (api.iapSync as jest.Mock).mockResolvedValueOnce({ ok: true, synced: true, active: true, sandbox: false, status: 'active', allowance: { source: 'paid' } });
  expect((await retryPendingIapSync('en'))?.status).toBe('activated');
  expect(isSyncPending()).toBe(false);
  setSyncPending(false);
});

test('restoreSoloPurchases distinguishes empty vs restored', async () => {
  configureIap({ ios: 'appl_test', android: 'goog_test' });
  (Purchases.getAppUserID as jest.Mock).mockResolvedValue('ag-1');
  (Purchases.restorePurchases as jest.Mock).mockResolvedValueOnce({ entitlements: { active: {} } });
  expect(await restoreSoloPurchases('ag-1', 'ar')).toEqual({ status: 'nothing_to_restore' });

  (Purchases.restorePurchases as jest.Mock).mockResolvedValueOnce({ entitlements: { active: { solo_access: {} } } });
  (api.iapSync as jest.Mock).mockResolvedValueOnce({ ok: true, synced: true, active: true, sandbox: false, status: 'active', allowance: { source: 'paid' } });
  expect((await restoreSoloPurchases('ag-1', 'ar')).status).toBe('restored');
});

test('openStoreSubscriptionManagement allowlists Apple/Google hosts and rejects evil URLs', async () => {
  await openStoreSubscriptionManagement('app_store', 'https://evil.example/phish');
  expect(Linking.openURL).toHaveBeenCalledWith('https://apps.apple.com/account/subscriptions');
  await openStoreSubscriptionManagement('play_store', 'https://play.google.com/store/account/subscriptions?sku=x');
  expect(Linking.openURL).toHaveBeenCalledWith('https://play.google.com/store/account/subscriptions?sku=x');
});

test('mapIapError maps every key SDK error code cleanly', () => {
  const C = PURCHASES_ERROR_CODE;
  expect(mapIapError({ code: C.PURCHASE_CANCELLED_ERROR }, 'en')).toMatchObject({ status: 'cancelled', shouldReport: false });
  expect(mapIapError({ code: C.PAYMENT_PENDING_ERROR }, 'ar')).toMatchObject({ status: 'pending', shouldReport: false });
  expect(mapIapError({ code: C.PRODUCT_ALREADY_PURCHASED_ERROR }, 'en')).toMatchObject({ status: 'already_owned' });
  expect(mapIapError({ code: C.RECEIPT_ALREADY_IN_USE_ERROR }, 'en')).toMatchObject({ status: 'error', shouldReport: false });
  expect(mapIapError({ code: C.NETWORK_ERROR }, 'en')).toMatchObject({ status: 'error', shouldReport: false });
  expect(mapIapError({ code: C.OFFLINE_CONNECTION_ERROR }, 'ar')).toMatchObject({ status: 'error', shouldReport: false });
  expect(mapIapError({ code: C.STORE_PROBLEM_ERROR }, 'en')).toMatchObject({ status: 'error', shouldReport: true });
  expect(mapIapError({ code: C.OPERATION_ALREADY_IN_PROGRESS_ERROR }, 'en')).toMatchObject({ status: 'error', shouldReport: false });
  expect(mapIapError({ code: C.PURCHASE_NOT_ALLOWED_ERROR }, 'en')).toMatchObject({ status: 'error', shouldReport: false });
  expect(mapIapError({ code: C.PRODUCT_NOT_AVAILABLE_FOR_PURCHASE_ERROR }, 'en')).toMatchObject({ status: 'error', shouldReport: true });
  expect(mapIapError({ code: C.PURCHASE_INVALID_ERROR }, 'en')).toMatchObject({ status: 'error', shouldReport: true });
  expect(mapIapError({ code: C.INVALID_CREDENTIALS_ERROR }, 'en')).toMatchObject({ status: 'error', shouldReport: true });
  expect(mapIapError({ code: C.MISSING_RECEIPT_FILE_ERROR }, 'en')).toMatchObject({ status: 'nothing_to_restore', shouldReport: false });
  expect(mapIapError({ code: C.INSUFFICIENT_PERMISSIONS_ERROR }, 'en')).toMatchObject({ status: 'error', shouldReport: false });
  expect(mapIapError({ code: C.SIGNATURE_VERIFICATION_ERROR }, 'en')).toMatchObject({ status: 'error', shouldReport: true });
  expect(mapIapError({ code: 'mystery' }, 'ar')).toMatchObject({ status: 'error', shouldReport: true });
});

test('subscribeCustomerInfoUpdates fires only on inactive -> active transition', () => {
  configureIap({ ios: 'appl_test', android: 'goog_test' });
  const cb = jest.fn();
  const unsub = subscribeCustomerInfoUpdates(cb);
  const handler = (Purchases.addCustomerInfoUpdateListener as jest.Mock).mock.calls[0][0];
  handler({ entitlements: { active: {} } });
  expect(cb).not.toHaveBeenCalled();
  handler({ entitlements: { active: { solo_access: {} } } });
  expect(cb).toHaveBeenCalledTimes(1);
  handler({ entitlements: { active: { solo_access: {} } } });
  expect(cb).toHaveBeenCalledTimes(1);
  unsub();
  expect(Purchases.removeCustomerInfoUpdateListener).toHaveBeenCalledWith(handler);
});
