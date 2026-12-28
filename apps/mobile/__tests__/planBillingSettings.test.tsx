import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { UsageScreen } from '../src/screens/MoreScreens';
import { api } from '../src/api';
import { useAuth } from '../src/auth';

jest.mock('../src/api', () => ({ api: { usage: jest.fn(), plan: jest.fn(), updateBillingPermissions: jest.fn() } }));
const mockWorkspace = { current: { solo: false, mode: 'agency', tier: 'agency', members: 5 } as Record<string, unknown> };
jest.mock('../src/rights', () => ({
  useRightsState: () => ({ rights: { manager: true, agencyOwner: true, team: true }, workspace: mockWorkspace.current, ready: true }),
  isSoloWorkspace: (ws?: { mode?: string; solo?: boolean } | null) => ws?.mode === 'solo' || Boolean(ws?.solo),
}));
jest.mock('@react-navigation/native', () => ({ useNavigation: () => ({ navigate: jest.fn() }) }));

const m = api as unknown as { usage: jest.Mock; plan: jest.Mock; updateBillingPermissions: jest.Mock };
const baseAllowance = {
  plan: { id: 'office', name: ['أوفيس', 'Office'], seats: 15, units: 1000, credits: 500 },
  source: 'paid',
  until: '2026-12-31T23:00:00.000Z', // 2027-01-01 in Africa/Cairo (+02:00)
  credits: { used: 100, limit: 500, plan: 400, bundles: 100, grants: 0 },
  seats: { used: 3, limit: 15 },
  units: { used: 200, limit: 1000 },
};

const wrap = async () => {
  useAuth.setState({ broker: { id: 'b', name: 'Owner', role: 'owner', lang: 'en' } as never } as never);
  return await render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <UsageScreen />
    </QueryClientProvider>,
  );
};

beforeEach(() => {
  jest.clearAllMocks();
  mockWorkspace.current = { solo: false, mode: 'agency', tier: 'agency', members: 5 };
  m.usage.mockResolvedValue({ allowance: baseAllowance });
});

test('formats subscription expiry in Africa/Cairo instead of raw UTC date', async () => {
  m.plan.mockResolvedValue({ allowance: baseAllowance, managerCanRenewPlan: false, managerCanBuyCredits: true });
  await wrap();
  const card = await screen.findByTestId('plan-allowance');
  expect(JSON.stringify(card.toJSON())).toContain('2027-01-01');
  expect(JSON.stringify(card.toJSON())).not.toContain('2026-12-31');
});

test('shows retry panel when plan request fails instead of hiding status', async () => {
  m.plan.mockRejectedValueOnce(new Error('boom'));
  m.plan.mockResolvedValue({ allowance: baseAllowance });
  await wrap();
  const retry = await screen.findByTestId('plan-retry');
  expect(screen.getByTestId('plan-error')).toBeTruthy();
  await fireEvent.press(retry);
  await waitFor(() => expect(screen.getByTestId('plan-allowance')).toBeTruthy());
});

test('agency owner can toggle manager billing permissions', async () => {
  m.plan.mockResolvedValue({ allowance: baseAllowance, managerCanRenewPlan: false, managerCanBuyCredits: true });
  m.updateBillingPermissions.mockResolvedValue({ ok: true, permissions: { managerCanRenewPlan: true, managerCanBuyCredits: true } });
  await wrap();
  const renew = await screen.findByTestId('sw-billing-renew');
  await fireEvent(renew, 'valueChange', true);
  await waitFor(() => expect(m.updateBillingPermissions).toHaveBeenCalledWith({ managerCanRenewPlan: true }));
});

test('solo owner does not see manager billing permissions', async () => {
  mockWorkspace.current = { solo: true, mode: 'solo', tier: 'solo', members: 1 };
  m.plan.mockResolvedValue({ allowance: baseAllowance, managerCanRenewPlan: false, managerCanBuyCredits: false });
  await wrap();
  await screen.findByTestId('plan-allowance');
  expect(screen.queryByTestId('billing-permissions')).toBeNull();
});
