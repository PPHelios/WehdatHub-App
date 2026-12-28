import React, { useState } from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { LeadRequestCriteria, SmartAttentionData } from '@wehdathub/shared';
import { LeadRequestFields } from '../src/components/LeadRequestFields';
import { SmartAttentionCard } from '../src/components/SmartAttentionCard';
import { LeasesScreen } from '../src/screens/LeasesScreen';
import { resetForRole } from '../src/queries';
import { priceNumber } from '../src/unitRules';
import { t } from '../src/i18n';
import { api } from '../src/api';

const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({ useRoute: () => ({ params: undefined }), useNavigation: () => ({ navigate: mockNavigate }) }));
jest.mock('../src/api', () => ({ api: { placeBox: jest.fn(), placeSuggest: jest.fn(), previewLeadRequest: jest.fn(), leases: jest.fn() } }));
const m = api as unknown as Record<string, jest.Mock>;

test('a price takes Arabic digits and separators', () => {
  expect(priceNumber('٣٬٥٠٠٬٠٠٠')).toBe(3500000);
  expect(priceNumber('3,500,000')).toBe(3500000);
});

test('the default rate note names no number', () => {
  expect(t('ar', 'requestDefaultFx')).not.toMatch(/\d/);
  expect(t('en', 'requestDefaultFx')).not.toMatch(/\d/);
});

function Request() {
  const [value, setValue] = useState<LeadRequestCriteria>({});
  return <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><LeadRequestFields lang="en" tenant={false} expanded value={value} onChange={setValue} /></QueryClientProvider>;
}

test('a chosen or cleared place is not suggested again, and type chips say what is selected', async () => {
  jest.useFakeTimers();
  m.previewLeadRequest.mockResolvedValue({ empty: true });
  let late: (v: unknown) => void = () => undefined;
  m.placeBox.mockResolvedValueOnce({ items: [{ id: '1', kind: 'compound', name_en: 'Mivida' }] })
    .mockImplementation(() => new Promise((done) => { late = done; }));
  await render(<Request />);
  const chip = () => screen.getByRole('button', { name: 'Any type' });
  expect(chip().props.accessibilityState.selected).toBe(true);
  const place = screen.getByLabelText(t('en', 'requestPlace'));
  await fireEvent.changeText(place, 'Miv');
  await act(async () => { jest.advanceTimersByTime(200); });
  await fireEvent.press(await screen.findByRole('button', { name: /Mivida/ }));
  await act(async () => { jest.advanceTimersByTime(200); });
  expect(m.placeBox).toHaveBeenCalledTimes(1);
  await fireEvent.changeText(place, 'Hyde');
  await act(async () => { jest.advanceTimersByTime(200); });
  await fireEvent.changeText(place, '');
  await act(async () => { late({ items: [{ id: '2', kind: 'compound', name_en: 'Hyde Park' }] }); });
  expect(screen.queryByRole('button', { name: /Hyde Park/ })).toBeNull();
  jest.useRealTimers();
});

test('a lease insight passes its filter; an insight with no screen is plain text', async () => {
  const item = (id: string, screenName: string | null, params = {}) => ({ id, category: 'risk', severity: 'warning', priority: 1, count: null, title: id, detail: '', actionLabel: `open-${id}`, action: { href: null, screen: screenName, params } });
  const items = [item('leases', 'Leases', { soon: true, broker: 'b1' }), item('slow', null)];
  await render(<SmartAttentionCard lang="en" data={{ items, top: items } as unknown as SmartAttentionData} />);
  await fireEvent.press(screen.getByTestId('smart-insight-leases'));
  expect(mockNavigate).toHaveBeenCalledWith('Leases', { soon: true, broker: 'b1' });
  expect(screen.queryByText(/open-slow/)).toBeNull();
});

test('a units insight passes the review filter and scope', async () => {
  const params = { dashboard: 'review', team: 't1', old: true };
  const items = [{ id: 'units', category: 'inventory', severity: 'warning', priority: 1, count: null, title: 'u', detail: '', actionLabel: 'open', action: { href: null, screen: 'UnitsList', params } }];
  await render(<SmartAttentionCard lang="en" data={{ items, top: items } as unknown as SmartAttentionData} />);
  await fireEvent.press(screen.getByTestId('smart-insight-units'));
  expect(mockNavigate).toHaveBeenCalledWith('UnitsList', params);
});

test('after a role change a refused reload shows no old leases', async () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  client.setQueryData(['me'], { broker: {} });
  m.leases.mockResolvedValue({ items: [{ code: 'R-1', end: '2027-01-10', daysLeft: 20, done: false }] });
  await render(<QueryClientProvider client={client}><LeasesScreen /></QueryClientProvider>);
  await screen.findByTestId('lease-R-1');
  m.leases.mockRejectedValue(new Error('forbidden'));
  await act(async () => { await resetForRole(client); });
  await waitFor(() => expect(screen.queryByTestId('lease-R-1')).toBeNull());
  expect(client.getQueryData(['me'])).toBeTruthy();
});
