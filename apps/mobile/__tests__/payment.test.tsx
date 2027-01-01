import React from 'react';
import { Linking } from 'react-native';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { PaymentOffer, PaymentSource } from '@wehdathub/shared';
import { compute } from '@wehdathub/shared';
import { api } from '../src/api';
import { paymentPlace } from '../src/navFromServer';
import { screenFor } from '../src/push';
import { localReasons, optionRequest, planForm, toInput, typed } from '../src/paymentForm';
import { rowName, roomsText } from '../src/paymentText';
import { shouldKeep } from '../src/lists';
import { PaymentCalculatorScreen } from '../src/screens/PaymentCalculatorScreen';
import { PaymentOfferScreen } from '../src/screens/PaymentOfferScreen';
import { BudgetFitScreen } from '../src/screens/BudgetFitScreen';
import { HubPages } from '../src/screens/SectionHubScreen';
import { useAuth } from '../src/auth';

const mockNavigate = jest.fn();
let mockParams: Record<string, unknown> = {};
const mockSetOptions = jest.fn();
const mockNav = { navigate: (...a: unknown[]) => mockNavigate(...a), goBack: jest.fn(), setOptions: (o: unknown) => mockSetOptions(o) };
jest.mock('@react-navigation/native', () => ({ ...jest.requireActual('@react-navigation/native'), useNavigation: () => mockNav, useRoute: () => ({ params: mockParams }) }));
jest.mock('../src/api', () => ({ api: { me: jest.fn(), paymentSource: jest.fn(), paymentQuote: jest.fn(), createPaymentOffer: jest.fn(), paymentOffer: jest.fn(), paymentOffers: jest.fn(), sendPaymentOffer: jest.fn(), approvePaymentOffer: jest.fn(), budgetFit: jest.fn() } }));
const m = api as unknown as Record<string, jest.Mock>;

const source: PaymentSource = {
  kind: 'unit', unit: { code: 'A-1', title: 'Flat A', price: 4_000_000, currency: 'EGP', resale: null }, delivery_months: 36, start: '2026-01-15', price_date: '2026-01-01',
  plans: [{ key: 'p1', name: '10% / 8y', approved: true, plan: { down_payment_pct: 10, years: 8, frequency: 'quarterly', maintenance_pct: 8 } }],
  rules: { min_down_payment_pct: 5, max_years: 8 }, fees: [{ key: 'club', label: 'Club', amount: 100_000, due: 'contract' }], can_approve: false, disclaimer: '', disclaimer_short: '',
};
const result = compute({ price: 4_000_000, start: '2026-01-15', deliveryMonths: 36, plan: source.plans[0].plan });
if (!result.ok) throw new Error('fixture');
const offer: PaymentOffer = {
  id: 'o1', kind: 'unit', status: 'ready', reasons: [], title: 'Flat A', code: 'A-1', project_id: null, lead: { ref: 'L-0001', name: 'Mona' }, client_name: null, lang: 'ar', price: 4_000_000, currency: 'EGP',
  price_date: '2026-01-01', options: [{ input: { price: 4_000_000, start: '2026-01-15', deliveryMonths: 36, plan: source.plans[0].plan }, result }], opens: 0, pdfs: 0, showings: 0,
  first_opened_at: null, last_opened_at: null, sent_at: null, created_at: '2026-01-01T10:00:00Z', by: 'Ali', mine: true, can_decide: false, can_send: true, price_changed: null, decline_note: null, disclaimer: '',
};
const clients: QueryClient[] = [];
const show = (node: React.ReactElement) => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity, networkMode: 'always' } } });
  clients.push(client);
  return render(<QueryClientProvider client={client}>{node}</QueryClientProvider>);
};

beforeEach(() => {
  jest.clearAllMocks();
  useAuth.setState({ status: 'signedIn', broker: { id: 'b', name: 'B', role: 'broker', lang: 'en' }, own: null });
  onlineManager.setOnline(true);
  mockParams = { unit: 'A-1' };
  m.me.mockResolvedValue({});
  m.paymentSource.mockResolvedValue(source);
  m.paymentQuote.mockResolvedValue({ results: [], exceptions: [[]] });
});
afterEach(() => clients.splice(0).forEach((c) => c.clear()));

test('typed numbers: Arabic digits, millions and a percent sign', () => {
  expect(typed('٢٫٥ مليون')).toBe(2_500_000);
  expect(typed('10%')).toBe(10);
  expect(typed(' ')).toBeUndefined();
  expect(typed('abc')).toBeNull();
});

test('the fields become the math input; a typed mistake gives nothing, and limits are named', () => {
  const form = planForm(source, source.plans[0]);
  expect(toInput(form, '', source)).toMatchObject({ price: 4_000_000, plan: { down_payment_pct: 10, years: 8 }, fees: [] });
  expect(toInput({ ...form, years: '1000' }, '', source)).toBeNull();
  const low = toInput({ ...form, downPct: '2', years: '10' }, '3m', source)!;
  expect(localReasons(low, source, 2)).toEqual(['down_payment', 'years', 'price']);
});

test('a plan keeps its own delivery and fees, and the server is told which plan it is', () => {
  const later: PaymentSource = { ...source, plans: [{ ...source.plans[0], delivery_months: 60, fees: ['club'] }] };
  const form = planForm(later, later.plans[0]);
  expect(toInput(form, '', later)).toMatchObject({ deliveryMonths: 60, fees: [{ label: 'Club', amount: 100_000 }] });
  expect(optionRequest(form, '', later)).toMatchObject({ key: 'p1', fees: ['club'] });
});

test('a resale unit with nothing stored for the owner or the frequency is not guessed', () => {
  const resale: PaymentSource = { ...source, plans: [], unit: { ...source.unit!, resale: { to_owner: null as never, remaining: 500_000, installment: 0, frequency: null as never } } };
  const form = planForm(resale);
  expect(form.frequency).toBe('');
  expect(toInput(form, '', resale)).toBeNull();
  expect(toInput({ ...form, resale: { ...form.resale!, toOwner: '1m' } }, '', resale)?.resale).toMatchObject({ to_owner: 1_000_000, frequency: '' });
});

test('words: a studio has one room, an installment has its number', () => {
  expect(roomsText('en', 1)).toBe('1 room');
  expect(roomsText('en', 0)).toBe('');
  expect(rowName('ar', { kind: 'installment', n: 3, month: 9, date: null, amount: 1 })).toBe('قسط 3');
});

test('website payment links open the app screens', () => {
  expect(paymentPlace('https://x.test/app/payment?unit=A-1&lead=L-0001')).toEqual({ name: 'PaymentCalculator', params: { unit: 'A-1', lead: 'L-0001' } });
  expect(screenFor('/app/payment/offers/abc-1')).toEqual({ name: 'PaymentOffer', params: { id: 'abc-1' } });
  expect(screenFor('/app/payment/offers?status=needs_approval')).toEqual({ name: 'PaymentOffers', params: { status: 'needs_approval' } });
  expect(screenFor('/app/payment/fit?lead=L-0001')).toEqual({ name: 'BudgetFit', params: { lead: 'L-0001' } });
  expect(screenFor('/app/units/A-1')).toEqual({ name: 'Unit', params: { code: 'A-1' } });
  expect(shouldKeep(['paymentSource', 'A-1', ''])).toBe(true);
  expect(shouldKeep(['paymentOffers', {}])).toBe(false);
});

test('the calculator follows what is typed, and offers approval outside the limits', async () => {
  await show(<PaymentCalculatorScreen />);
  expect(await screen.findByTestId('bar-down')).toHaveTextContent(/400,000/);
  expect(screen.getByTestId('bar-installment')).toHaveTextContent(/32 × 112,500/);
  expect(screen.getByTestId('payment-disclaimer')).toBeTruthy();
  await fireEvent.changeText(screen.getByTestId('pay-down-pct'), '20');
  expect(screen.getByTestId('bar-down')).toHaveTextContent(/800,000/);
  m.paymentQuote.mockResolvedValue({ results: [], exceptions: [['years']] });
  await fireEvent.changeText(screen.getByTestId('pay-years'), '10');
  expect(await screen.findByTestId('payment-outside')).toBeTruthy();
  expect(screen.getByTestId('pay-send')).toHaveTextContent(/approval|للموافقة/);
});

test('with no signal the loaded source still calculates, and sending waits', async () => {
  await show(<PaymentCalculatorScreen />);
  await screen.findByTestId('bar-down');
  const { act } = require('@testing-library/react-native');
  await act(async () => { onlineManager.setOnline(false); });
  expect(screen.getByTestId('payment-offline')).toBeTruthy();
  await fireEvent.changeText(screen.getByTestId('pay-down-pct'), '50');
  expect(screen.getByTestId('bar-down')).toHaveTextContent(/2,000,000/);
  expect(screen.getByTestId('pay-send').props.accessibilityState.disabled).toBe(true);
});

test("an offer is sent with the server's link", async () => {
  mockParams = { id: 'o1' };
  m.paymentOffer.mockResolvedValue({ offer });
  m.sendPaymentOffer.mockResolvedValue({ url: 'https://x.test/o', message: 'hi', wa_url: 'https://wa.me/?text=hi' });
  const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
  await show(<PaymentOfferScreen />);
  await fireEvent.changeText(await screen.findByTestId('offer-commission'), '2%');
  await fireEvent.press(await screen.findByTestId('offer-whatsapp'));
  await waitFor(() => expect(open).toHaveBeenCalledWith('https://wa.me/?text=hi'));
  expect(m.sendPaymentOffer).toHaveBeenCalledWith('o1', '2%', 'EGP');
  expect(screen.queryByTestId('offer-approve')).toBeNull();
});

test('an offer waiting for approval has no send button, and a manager approves it', async () => {
  mockParams = { id: 'o1' };
  m.paymentOffer.mockResolvedValue({ offer: { ...offer, status: 'needs_approval', reasons: ['years'], can_send: false, can_decide: true } });
  m.approvePaymentOffer.mockResolvedValue({});
  await show(<PaymentOfferScreen />);
  await fireEvent.press(await screen.findByTestId('offer-approve'));
  await waitFor(() => expect(m.approvePaymentOffer).toHaveBeenCalledWith('o1'));
  expect(screen.queryByTestId('offer-whatsapp')).toBeNull();
});

test('the budget search asks once both numbers are typed, and picks go to the comparison', async () => {
  mockParams = { lead: 'L-0001' };
  m.budgetFit.mockResolvedValue({ fits: [{ code: 'A-1', title: 'Flat A', price: 4e6, currency: 'EGP', option: 'p1', result: { down: 4e5, installment: 112500, monthly: 37500, installments: 32, first12: 0 }, over: null }], near: [], total: 1 });
  await show(<BudgetFitScreen />);
  await fireEvent.changeText(screen.getByTestId('fit-down'), '1/0000000');
  expect(screen.getByTestId('fit-down').props.value).toBe('10,000,000');
  await fireEvent.changeText(screen.getByTestId('fit-down'), '500000');
  expect(m.budgetFit).not.toHaveBeenCalled();
  await fireEvent.changeText(screen.getByTestId('fit-installment'), '40000');
  expect(screen.getByTestId('fit-installment').props.value).toBe('40,000');
  await fireEvent.press(await screen.findByTestId('fit-pick-A-1'));
  await fireEvent.press(screen.getByTestId('fit-compare'));
  expect(mockNavigate).toHaveBeenCalledWith('Compare', { codes: ['A-1'], lead: 'L-0001' });
  expect(m.budgetFit.mock.calls[0][0]).toMatchObject({ down: 500000, installment: 40000, frequency: 'monthly', lead: 'L-0001' });
});

test('a resale unit is its fixed plan by name; missing numbers stop the send and say what to do', async () => {
  const unit = { ...source.unit!, resale: { to_owner: null as never, remaining: 0, installment: 250_000, frequency: 'quarterly' as const } };
  m.paymentSource.mockResolvedValue({ ...source, plans: [], unit });
  await show(<PaymentCalculatorScreen />);
  expect(await screen.findByText(/أرقام السداد ناقصة|payment numbers are incomplete/)).toBeTruthy();
  expect(mockSetOptions).toHaveBeenLastCalledWith({ title: expect.stringMatching(/خطة السداد الحالية|Current payment plan/) });
  expect(screen.queryByTestId('pay-down-pct')).toBeNull();
  expect(screen.getByTestId('pay-send')).toBeDisabled();
});

test('the payment offers tab renders the list inline instead of a button', async () => {
  mockParams = { section: 'deals', initialItem: 'payment-offers' };
  m.paymentOffers.mockResolvedValue({ items: [], total: 0, waiting: 0 });
  await show(<HubPages rows={[{ id: 'payment-offers', icon: 'card', screen: 'PaymentOffers', label: { ar: 'خطط السداد للعميل', en: 'Payment plans' } }]} first="payment-offers" testID="section-hub-deals" />);
  expect(await screen.findByTestId('offers-filter')).toBeTruthy();
  expect(screen.queryByTestId('hub-open-payment-offers')).toBeNull();
});

test('a sent payment offer opens its exact link activity', async () => {
  mockParams = { id: 'o1' };
  m.paymentOffer.mockResolvedValue({ offer: { ...offer, sent_at: '2026-12-30T10:00:00Z' } });
  await show(<PaymentOfferScreen />);
  await fireEvent.press(await screen.findByTestId('offer-activity'));
  expect(mockNavigate).toHaveBeenCalledWith('SentLinks', { focus: 'offer:o1' });
});
