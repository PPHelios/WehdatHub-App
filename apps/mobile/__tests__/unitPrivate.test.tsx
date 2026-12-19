import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { UnitPrivateForms } from '../src/components/UnitPrivateForms';
import { api } from '../src/api';

jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('../src/api', () => ({ api: { unitLease: jest.fn(), saveUnitLease: jest.fn(), saveUnitPrivate: jest.fn(), unitPrivate: jest.fn(), unitLeaseContacts: jest.fn(), unitLeaseDone: jest.fn() } }));
const m = api as unknown as Record<string, jest.Mock>;
const wrap = () => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><UnitPrivateForms code="R-1" /></QueryClientProvider>);

beforeEach(() => { m.unitPrivate.mockResolvedValue({ pin: '30.01, 31.4', unitNo: 'B5', address: '12 Street 9' }); });

test('a rented unit shows the lease form and saves it', async () => {
  m.unitLease.mockResolvedValue({ rent: true, lease: null });
  m.saveUnitLease.mockResolvedValue({ ok: true });
  await wrap();
  await waitFor(() => expect(screen.getByText('عقد الإيجار')).toBeTruthy());
  await fireEvent.press(screen.getByText('عقد الإيجار'));
  await waitFor(() => expect(screen.getByTestId('lease-save')).toBeTruthy());
  await fireEvent.press(screen.getByTestId('lease-save'));
  await waitFor(() => expect(m.saveUnitLease).toHaveBeenCalled());
});

test('a unit for sale has no lease form, only the private details', async () => {
  m.unitLease.mockResolvedValue({ rent: false, lease: null });
  m.saveUnitPrivate.mockResolvedValue({ ok: true });
  await wrap();
  await waitFor(() => expect(screen.getByText('تفاصيل للشركة بس')).toBeTruthy());
  await fireEvent.press(screen.getByText('تفاصيل للشركة بس'));
  await waitFor(() => expect(screen.getByTestId('private-save')).toBeTruthy());
  expect(screen.queryByText('عقد الإيجار')).toBeNull();
  // The form starts with what is saved, so saving one field does not erase the others.
  await waitFor(() => expect(screen.getByDisplayValue('B5')).toBeTruthy());
  expect(screen.getByDisplayValue('12 Street 9')).toBeTruthy();
});

test('an existing lease offers WhatsApp to the tenant and owner and can be marked handled', async () => {
  m.unitLease.mockResolvedValue({ rent: true, lease: { startDate: '2026-01-01', months: 12, rent: 20000, increasePct: null, tenantName: 'Omar', remind: true, done: false } });
  m.unitLeaseContacts.mockResolvedValue({ tenant: { name: 'Omar', ref: 'L-0042', phone: '201000000001' }, owner: { name: 'Hassan', phone: '201000000002' } });
  m.unitLeaseDone.mockResolvedValue({ ok: true });
  await wrap();
  await fireEvent.press(await screen.findByText('عقد الإيجار'));
  await waitFor(() => expect(screen.getByTestId('lease-wa-tenant')).toBeTruthy());
  expect(screen.getByTestId('lease-wa-owner')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('lease-done-leaving'));
  await waitFor(() => expect(m.unitLeaseDone).toHaveBeenCalledWith('R-1', 'leaving'));
});

test('a new deal keeps its prefill when an old lease loads', async () => {
  m.unitLease.mockResolvedValue({ rent: true, lease: { startDate: '2024-01-01', months: 6, rent: 10000, increasePct: null, tenantName: 'Old' } });
  m.unitLeaseContacts.mockResolvedValue({});
  m.saveUnitLease.mockResolvedValue({ ok: true });
  await render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } })}><UnitPrivateForms code="R-1" prefill={{ dealId: 'deal-1', startDate: '2026-01-01', rent: '20000', tenantName: 'New' }} /></QueryClientProvider>);
  await fireEvent.press(await screen.findByText('عقد الإيجار'));
  expect(screen.getByDisplayValue('New')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('lease-save'));
  await waitFor(() => expect(m.saveUnitLease).toHaveBeenCalledWith('R-1', expect.objectContaining({ dealId: 'deal-1', tenantName: 'New', rent: '20000' })));
});

test('after saving, the lease form shows the new copy, not the old one', async () => {
  const lease = { startDate: '2026-01-01', months: 12, rent: 20000, increasePct: null, tenantName: 'Omar', tenantPhone: '', remind: true, done: false };
  m.unitLease.mockReset().mockResolvedValueOnce({ rent: true, lease }).mockResolvedValue({ rent: true, lease: { ...lease, tenantName: 'Sara' } });
  m.unitLeaseContacts.mockReset().mockResolvedValue({});
  m.saveUnitLease.mockResolvedValue({ ok: true });
  await wrap();
  await fireEvent.press(await screen.findByText('عقد الإيجار'));
  await fireEvent.changeText(screen.getByDisplayValue('Omar'), 'Sara');
  await fireEvent.press(screen.getByTestId('lease-save'));
  await waitFor(() => expect(m.unitLease).toHaveBeenCalledTimes(2));
  await waitFor(() => expect(screen.getByDisplayValue('Sara')).toBeTruthy());
  // The WhatsApp numbers are read again too.
  await waitFor(() => expect(m.unitLeaseContacts).toHaveBeenCalledTimes(2));
});
