import { configureIap, isSyncPending, retryPendingIapSync, setSyncPending, subscribeCustomerInfoUpdates, syncIapIdentity, _resetIapForTests } from '../src/iap';
import Purchases from 'react-native-purchases';
import { api } from '../src/api';

jest.mock('../src/api', () => ({ api: { iapSync: jest.fn() } }));
jest.mock('../src/errorReport', () => ({ reportError: jest.fn() }));
jest.mock('../src/usage', () => ({ usage: jest.fn() }));

beforeEach(() => {
  jest.clearAllMocks();
  _resetIapForTests();
});

test('IAP lifecycle configures from public keys, syncs identity, handles deferred activation, and retries pending sync', async () => {
  expect(configureIap({ ios: 'appl_life', android: 'goog_life' })).toBe(true);
  (Purchases.getAppUserID as jest.Mock).mockResolvedValueOnce('$RCAnonymousID:abc');
  expect(await syncIapIdentity({ agencyId: 'ag-1', eligible: true })).toBe(true);
  expect(Purchases.logIn).toHaveBeenCalledWith('ag-1');

  const onActive = jest.fn();
  const unsub = subscribeCustomerInfoUpdates(onActive);
  const listener = (Purchases.addCustomerInfoUpdateListener as jest.Mock).mock.calls[0][0];
  listener({ entitlements: { active: {} } });
  listener({ entitlements: { active: { solo_access: {} } } });
  expect(onActive).toHaveBeenCalledTimes(1);
  unsub();

  setSyncPending(true);
  expect(isSyncPending()).toBe(true);
  (api.iapSync as jest.Mock).mockResolvedValueOnce({ ok: true, synced: true, active: true, sandbox: false, status: 'active', allowance: { source: 'paid' } });
  expect((await retryPendingIapSync('en'))?.status).toBe('activated');
  expect(isSyncPending()).toBe(false);
});
