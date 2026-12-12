import React from 'react';
import { Platform } from 'react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react-native';
import { UsageScreen } from '../src/screens/MoreScreens';
import { api } from '../src/api';

jest.mock('../src/api', () => ({
  api: {
    usage: jest.fn(),
    plan: jest.fn(),
  },
}));

jest.mock('../src/rights', () => ({
  useRights: () => ({ agencyOwner: true, manager: true }),
  useRightsState: () => ({ rights: { agencyOwner: true, manager: true }, ready: true, nav: undefined, workspace: undefined, inviteRoles: undefined }),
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

// Paying is on the website only (Google Play and App Store rules): the store apps show no prices, pay details, pay buttons or mention of payment.
test.each(['ios', 'android'] as const)('%s: the plan page shows the plan but nothing about payment', async (os) => {
  const origOS = Platform.OS;
  Platform.OS = os;
  try {
    await render(wrap(<UsageScreen />));
    expect(await screen.findByTestId('plan-allowance')).toBeTruthy();
    for (const id of ['pay-to-card', 'payment-choices-card', 'billing-delegation-card', 'plan-prices', 'ios-billing-note', 'pay-instapay']) {
      expect(screen.queryByTestId(id)).toBeNull();
    }
    expect(screen.queryByText(/InstaPay|bank|payment|pay|price|renew|upgrade|subscri/i)).toBeNull();
  } finally {
    Platform.OS = origOS;
  }
});
