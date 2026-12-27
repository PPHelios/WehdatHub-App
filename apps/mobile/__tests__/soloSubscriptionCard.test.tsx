import React from 'react';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Linking } from 'react-native';
import type { PlanAllowance } from '@wehdathub/shared';
import type { PurchasesPackage } from 'react-native-purchases';
import { SoloSubscriptionCard } from '../src/components/SoloSubscriptionCard';
import { BusyProvider } from '../src/busy';
import * as iap from '../src/iap';
import { usePlanLock } from '../src/planLock';

jest.mock('../src/auth', () => ({
  currentLang: jest.fn(() => 'en'),
  useAuth: jest.fn((sel: (s: { own: null }) => unknown) => sel({ own: null })),
}));
jest.mock('../src/iap', () => ({
  isIapConfigured: jest.fn(() => true),
  isSyncPending: jest.fn(() => false),
  getSoloMonthlyPackage: jest.fn(),
  purchaseSoloMonthly: jest.fn(),
  restoreSoloPurchases: jest.fn(),
  retryPendingIapSync: jest.fn(),
  openStoreSubscriptionManagement: jest.fn().mockResolvedValue(undefined),
}));
jest.mock('../src/components/Toast', () => ({ toast: jest.fn() }));

const baseAllowance: PlanAllowance = {
  plan: { id: 'trial_team', name: ['تجربة فريق', 'Team Trial'], priceEgp: 0, seats: 5, units: 50, credits: 80, prices: {} },
  source: 'blocked',
  until: null,
  ladder: null,
  credits: { used: 0, limit: 80, plan: 80, bundles: 0, grants: 0 },
  seats: { used: 1, limit: 5 },
  units: { used: 0, limit: 50 },
  store: {
    eligible: true,
    webPaidActive: false,
    provider: null,
    status: null,
    autoRenew: false,
    expiresAt: null,
    billingIssue: false,
    managementUrl: null,
    sandbox: false,
  },
};

const pkg = { identifier: '$rc_monthly', product: { identifier: 'wehdathub_solo_monthly', priceString: 'EGP 299.99' } } as unknown as PurchasesPackage;

const wrap = (node: React.ReactElement, qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })) =>
  render(
    <QueryClientProvider client={qc}>
      <BusyProvider>{node}</BusyProvider>
    </QueryClientProvider>,
  );

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(Linking, 'openURL').mockResolvedValue(true as never);
  (iap.isIapConfigured as jest.Mock).mockReturnValue(true);
  (iap.isSyncPending as jest.Mock).mockReturnValue(false);
  (iap.getSoloMonthlyPackage as jest.Mock).mockResolvedValue(pkg);
});

test('hidden for ineligible multi-seat orgs', async () => {
  const { queryByTestId } = await wrap(
    <SoloSubscriptionCard
      agencyId="ag-1"
      allowance={{
        ...baseAllowance,
        store: { ...baseAllowance.store!, eligible: false, webPaidActive: false, provider: null },
      }}
    />,
  );
  expect(queryByTestId('solo-subscription-card')).toBeNull();
});

test('purchasable state renders live priceString, 3.1.2 disclosure, Restore, and app=1 legal links', async () => {
  const { getByTestId, queryByText } = await wrap(<SoloSubscriptionCard agencyId="ag-1" allowance={baseAllowance} />);
  await waitFor(() => expect(getByTestId('solo-price')).toBeTruthy());
  expect(getByTestId('solo-price').props.children).toContain('EGP 299.99');
  expect(getByTestId('solo-auto-renew-disclosure')).toBeTruthy();
  expect(getByTestId('solo-restore-btn')).toBeTruthy();
  expect(queryByText(/199|website|الموقع/i)).toBeNull();

  await fireEvent.press(getByTestId('solo-terms-link'));
  expect(Linking.openURL).toHaveBeenCalledWith(expect.stringContaining('/terms?lang=en&app=1'));
  await fireEvent.press(getByTestId('solo-privacy-link'));
  expect(Linking.openURL).toHaveBeenCalledWith(expect.stringContaining('/privacy?lang=en&app=1'));
});

test('active web-paid Solo hides Subscribe and keeps Restore without mentioning website', async () => {
  const { queryByTestId, getByTestId } = await wrap(
    <SoloSubscriptionCard
      agencyId="ag-1"
      allowance={{
        ...baseAllowance,
        source: 'paid',
        until: '2027-01-27T00:00:00Z',
        store: { ...baseAllowance.store!, eligible: false, webPaidActive: true },
      }}
    />,
  );
  expect(getByTestId('solo-web-active')).toBeTruthy();
  expect(queryByTestId('solo-subscribe-btn')).toBeNull();
  expect(getByTestId('solo-restore-btn')).toBeTruthy();
});

test('active store sub, billing issue, and paused states render Manage button', async () => {
  const { getByTestId, queryByTestId } = await wrap(
    <SoloSubscriptionCard
      agencyId="ag-1"
      allowance={{
        ...baseAllowance,
        source: 'paid',
        store: {
          ...baseAllowance.store!,
          eligible: false,
          provider: 'play_store',
          status: 'paused',
          autoRenew: false,
          billingIssue: true,
          expiresAt: '2027-01-27T00:00:00Z',
        },
      }}
    />,
  );
  expect(getByTestId('solo-billing-issue')).toBeTruthy();
  expect(getByTestId('solo-paused')).toBeTruthy();
  expect(queryByTestId('solo-subscribe-btn')).toBeNull();
  await fireEvent.press(getByTestId('solo-manage-btn'));
  expect(iap.openStoreSubscriptionManagement).toHaveBeenCalledWith('play_store', null);
});

test('subscribe success clears usePlanLock and invalidates queries; purchased_sync_pending offers Retry Activation', async () => {
  const qc = new QueryClient();
  const invSpy = jest.spyOn(qc, 'invalidateQueries');
  usePlanLock.getState().show({ status: 402, code: 'plan_blocked', phase: 'blocked', name: 'PlanLockedError', message: 'blocked' } as never);
  (iap.purchaseSoloMonthly as jest.Mock).mockResolvedValueOnce({ status: 'activated', allowance: { ...baseAllowance, source: 'paid' }, sandbox: true });

  const { getByTestId } = await wrap(<SoloSubscriptionCard agencyId="ag-1" allowance={baseAllowance} />, qc);
  await waitFor(() => expect(getByTestId('solo-subscribe-btn')).toBeTruthy());
  await act(async () => {
    await fireEvent.press(getByTestId('solo-subscribe-btn'));
  });
  await waitFor(() => expect(usePlanLock.getState().error).toBeNull());
  expect(invSpy).toHaveBeenCalledWith({ queryKey: ['usage'] });
  expect(invSpy).toHaveBeenCalledWith({ queryKey: ['plan'] });
  expect(invSpy).toHaveBeenCalledWith({ queryKey: ['me'] });

  // Double-tap guard + purchased_sync_pending retry
  (iap.purchaseSoloMonthly as jest.Mock).mockResolvedValueOnce({ status: 'purchased_sync_pending' });
  await act(async () => {
    await fireEvent.press(getByTestId('solo-subscribe-btn'));
    await fireEvent.press(getByTestId('solo-subscribe-btn'));
  });
  await waitFor(() => expect(getByTestId('solo-sync-pending')).toBeTruthy());
  (iap.retryPendingIapSync as jest.Mock).mockResolvedValueOnce({ status: 'activated', allowance: { ...baseAllowance, source: 'paid' }, sandbox: false });
  await act(async () => {
    await fireEvent.press(getByTestId('solo-retry-sync-btn'));
  });
  await waitFor(() => expect(iap.retryPendingIapSync).toHaveBeenCalledTimes(1));
});
