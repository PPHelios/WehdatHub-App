import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Linking } from 'react-native';
import { extendedEnd } from '../src/components/LeaseActions';
import { LeasesScreen } from '../src/screens/LeasesScreen';
import { api } from '../src/api';
import { useAuth } from '../src/auth';

const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({ useRoute: () => ({ params: undefined }), useNavigation: () => ({ navigate: mockNavigate }) }));
jest.mock('../src/api', () => ({ api: { leases: jest.fn(), unitLeaseContacts: jest.fn(), dismissLease: jest.fn(), extendLease: jest.fn(), leaseAssignees: jest.fn(), assignLeases: jest.fn(), addLeaseNote: jest.fn() } }));
const m = api as unknown as { leases: jest.Mock };

test('the leases list opens the unit lease card', async () => {
  m.leases.mockResolvedValue({ items: [{ code: 'R-1', tenant_name: 'Omar', tenant_ref: 'L-0042', broker_name: 'Sara', rent: 20000, end: '2027-01-10', daysLeft: 58, done: false, doneKind: null }] });
  await render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><LeasesScreen /></QueryClientProvider>);
  await waitFor(() => expect(screen.getByTestId('lease-R-1')).toBeTruthy());
  await fireEvent.press(screen.getByTestId('lease-R-1'));
  expect(mockNavigate).toHaveBeenCalledWith('Unit', { code: 'R-1' });
});

test('a failed lease page keeps the current rows and can be retried', async () => {
  const first = { code: 'R-1', end: '2027-01-10', daysLeft: 58, done: false };
  m.leases.mockClear().mockResolvedValueOnce({ items: [first], nextOffset: 50 })
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce({ items: [{ ...first, code: 'R-2' }], nextOffset: null });
  await render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><LeasesScreen /></QueryClientProvider>);
  await waitFor(() => expect(screen.getByTestId('lease-R-1')).toBeTruthy());
  await fireEvent(screen.getByTestId('leases-list'), 'endReached');
  const retry = await screen.findByRole('button', { name: /Retry|حاول تاني/ });
  expect(screen.getByTestId('lease-R-1')).toBeTruthy();
  await fireEvent.press(retry);
  expect(await screen.findByTestId('lease-R-2')).toBeTruthy();
  expect(m.leases.mock.calls.map((args) => args[2])).toEqual([0, 50, 50]);
});

const lease = { code: 'R-4', startDate: '2026-01-31', months: 1, end: '2026-02-28', daysLeft: -4, canManage: true,
  tenant_name: 'Omar', broker_name: 'Sara', done: false, doneKind: null, rent: null, tenant_ref: null };
async function openLease(action: string) {
  m.leases.mockResolvedValue({ items: [lease] });
  await render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><LeasesScreen /></QueryClientProvider>);
  await fireEvent.press(await screen.findByTestId(`lease-${action}-R-4`));
}

test('extension previews the original day of month, and sends the expected end', async () => {
  expect(extendedEnd(lease, 1)).toBe('2026-03-31');
  expect(extendedEnd(lease, 120)).toBeNull();
  await openLease('manage');
  await fireEvent.press(screen.getByTestId('lease-extend'));
  await fireEvent.changeText(screen.getByTestId('lease-months'), '١');
  expect(screen.getByText(/31\/03\/2026/)).toBeTruthy();
  await fireEvent.press(screen.getByTestId('lease-confirm-extend'));
  expect(api.extendLease).toHaveBeenCalledWith('R-4', '2026-02-28', 1);
});

test('dismissal needs a reason and never deletes the lease', async () => {
  await openLease('manage');
  await fireEvent.press(screen.getByTestId('lease-dismiss'));
  await fireEvent.changeText(screen.getByTestId('lease-note'), '   ');
  await fireEvent.press(screen.getByTestId('lease-confirm-dismiss'));
  expect(api.dismissLease).not.toHaveBeenCalled();
  await fireEvent.changeText(screen.getByTestId('lease-note'), '  Client declined ');
  await fireEvent.press(screen.getByTestId('lease-confirm-dismiss'));
  expect(api.dismissLease).toHaveBeenCalledWith('R-4', '2026-02-28', 'Client declined');
});

test.each(['owner', 'tenant'])('only requests the chosen %s and dials on explicit tap', async party => {
  const dial = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
  (api.unitLeaseContacts as jest.Mock).mockResolvedValue({ [party]: { name: 'A', phone: '01000000000' } });
  await openLease(party);
  expect(api.unitLeaseContacts).toHaveBeenLastCalledWith('R-4', party);
  await fireEvent.press(await screen.findByTestId('lease-call'));
  expect(dial).toHaveBeenCalledWith('tel:+201000000000');
  dial.mockRestore();
});

test('the follow-up note button opens the note box and saves it', async () => {
  (api.unitLeaseContacts as jest.Mock).mockResolvedValue({ tenant: null, notes: [] });
  (api as unknown as { addLeaseNote: jest.Mock }).addLeaseNote.mockResolvedValue({ ok: true });
  await openLease('tenant');
  expect(screen.queryByTestId('lease-lead')).toBeNull();
  await fireEvent.press(await screen.findByTestId('lease-note-open'));
  await fireEvent.changeText(screen.getByTestId('lease-note-text'), 'Will renew');
  await fireEvent.press(screen.getByTestId('lease-note-save'));
  expect((api as unknown as { addLeaseNote: jest.Mock }).addLeaseNote).toHaveBeenCalledWith('R-4', 'Will renew');
});

test('a manager assigns a lease to one person or shares it out', async () => {
  useAuth.setState({ broker: { role: 'owner' } as never });
  m.leases.mockResolvedValue({ items: [{ ...lease, unassigned: true }] });
  (api as unknown as { leaseAssignees: jest.Mock }).leaseAssignees.mockResolvedValue({ items: [{ id: 'b1', name: 'Sara', role: 'broker', away: false, me: false, leases: 3, open_leads: 12 }] });
  (api as unknown as { assignLeases: jest.Mock }).assignLeases.mockResolvedValue({ assigned: 1 });
  await render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><LeasesScreen /></QueryClientProvider>);
  await fireEvent.press(await screen.findByTestId('lease-assign-R-4'));
  await fireEvent.press(await screen.findByTestId('lease-assign-to-b1'));
  expect(api.assignLeases).toHaveBeenCalledWith({ codes: ['R-4'], brokerId: 'b1' });
});
