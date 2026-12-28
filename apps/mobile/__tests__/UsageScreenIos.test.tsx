import React from 'react';
import { Platform } from 'react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react-native';
import { UsageScreen } from '../src/screens/MoreScreens';
import { api } from '../src/api';
import { useAuth } from '../src/auth';

jest.mock('../src/api', () => ({
  api: {
    usage: jest.fn(),
    plan: jest.fn(),
  },
}));

jest.mock('../src/rights', () => ({
  useRights: () => ({ agencyOwner: true, manager: true }),
  useRightsState: () => ({ rights: { agencyOwner: true, manager: true }, ready: true, nav: undefined, workspace: undefined, inviteRoles: undefined }),
  isSoloWorkspace: (ws?: { mode?: string; solo?: boolean } | null) => ws?.mode === 'solo' || Boolean(ws?.solo),
}));

const mockedApi = api as jest.Mocked<typeof api>;

function wrap(ui: React.ReactElement) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={qc}>{ui}</QueryClientProvider>;
}

beforeEach(() => {
  jest.clearAllMocks();
  mockedApi.usage.mockResolvedValue({
    allowance: { source: 'trial', units: { used: 3, limit: 50 }, credits: { used: 10, limit: 80 }, seats: { used: 1, limit: 1 } },
    ai: null,
  } as never);
  mockedApi.plan.mockResolvedValue({
    allowance: {
      source: 'trial',
      until: '2026-12-10T00:00:00Z',
      plan: { id: 'trial', name: ['تجربة', 'Trial'], seats: 1, units: 50, credits: 80, prices: {} },
    },
    payTo: { instapay: 'wehdathub@instapay', bank: 'CIB 1234' },
    paymentChoices: [{ kind: 'plan', plan: 'solo', months: 1, amount: 499, name: ['سولو', 'Solo'] }],
    payments: [],
    canPay: true,
    canBuyCredits: true,
  } as never);
});

// Paying is on the website only (Google Play and App Store rules): the store apps show no prices, pay details, pay buttons or checkout cards.
// The existing `billing-permissions` card only toggles manager permissions (no prices, links, or pay buttons) and is explicitly allowed.
test.each([
  ['ios', 'ar'],
  ['ios', 'en'],
  ['android', 'ar'],
  ['android', 'en'],
] as const)('%s (%s): the plan page shows the plan and team permission card, with zero payment cards or details', async (os, lang) => {
  const origOS = Platform.OS;
  Platform.OS = os;
  useAuth.setState({ status: 'signedIn', broker: { id: 'b1', name: 'Owner', role: 'owner', lang } as never });
  try {
    await render(wrap(<UsageScreen />));
    expect(await screen.findByTestId('plan-allowance')).toBeTruthy();
    expect(screen.getByText(lang === 'ar' ? 'تجربة' : 'Trial')).toBeTruthy();
    expect(screen.getByTestId('billing-permissions')).toBeTruthy();
    for (const id of ['pay-to-card', 'payment-choices-card', 'plan-prices', 'pay-instapay', 'ios-billing-note']) {
      expect(screen.queryByTestId(id)).toBeNull();
    }
    expect(screen.queryByText(/InstaPay|CIB|wehdathub@instapay|\b499\b/i)).toBeNull();
  } finally {
    Platform.OS = origOS;
  }
});
