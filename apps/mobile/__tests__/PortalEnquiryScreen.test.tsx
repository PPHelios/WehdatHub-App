import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { PortalEnquiryScreen } from '../src/screens/PortalEnquiryScreen';
import { api } from '../src/api';

const mockReplace = jest.fn();
const mockParams = { message: 'new enquiry on Nawy', enquiry: { portal: 'Nawy', name: 'Khaled', link: 'https://nawy.com/x/503956661', listingNo: '503956661' } };
jest.mock('@react-navigation/native', () => ({ useNavigation: () => ({ replace: mockReplace }), useRoute: () => ({ params: mockParams }) }));
jest.mock('../src/api', () => ({ api: { team: jest.fn(), readPortalEnquiry: jest.fn(), savePortalEnquiry: jest.fn() } }));
const m = api as unknown as Record<string, jest.Mock>;
const wrap = async (ui: React.ReactElement) => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  qc.setQueryData(['me'], { rights: { team: true, manager: true }, workspace: null });
  return await render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>);
};

beforeEach(() => {
  jest.clearAllMocks();
  m.team.mockResolvedValue({ items: [{ id: 'b1', name: 'Sara', role: 'broker', me: false, away: false, open: 2, overdue: 0, soon: 0 }] });
});

test('shows the parsed enquiry and saves it with phone and broker as a lead', async () => {
  m.savePortalEnquiry.mockResolvedValue({ id: 'e1', deduped: false, assigned: true, leadRef: 'L-0007' });
  await wrap(<PortalEnquiryScreen />);
  expect(screen.getByTestId('pe-listing').props.children).toContain('503956661');
  await fireEvent.changeText(screen.getByTestId('pe-phone'), '01012345678');
  await waitFor(() => expect(screen.getByText('Sara')).toBeTruthy());
  await fireEvent.press(screen.getByText('Sara'));
  await fireEvent.press(screen.getByTestId('pe-save'));
  await waitFor(() => expect(m.savePortalEnquiry).toHaveBeenCalledWith({ message: 'new enquiry on Nawy', phone: '01012345678', brokerId: 'b1' }));
  await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('Lead', { ref: 'L-0007' }));
});

test('a phone without a broker is saved for the broker to be chosen later', async () => {
  m.savePortalEnquiry.mockResolvedValue({ id: 'e1', deduped: false, assigned: true, leadRef: 'L-0008' });
  await wrap(<PortalEnquiryScreen />);
  await fireEvent.changeText(screen.getByTestId('pe-phone'), '01012345678');
  await fireEvent.press(screen.getByTestId('pe-save'));
  await waitFor(() => expect(m.savePortalEnquiry).toHaveBeenCalledWith({ message: 'new enquiry on Nawy', phone: '01012345678', brokerId: undefined }));
});

test('the lead mobile is needed', async () => {
  await wrap(<PortalEnquiryScreen />);
  await fireEvent.press(screen.getByTestId('pe-save'));
  await waitFor(() => expect(screen.getByTestId('pe-error')).toBeTruthy());
  expect(m.savePortalEnquiry).not.toHaveBeenCalled();
});

test('round robin can be picked as the broker', async () => {
  m.savePortalEnquiry.mockResolvedValue({ id: 'e1', deduped: false, assigned: true, leadRef: 'L-0009' });
  await wrap(<PortalEnquiryScreen />);
  await fireEvent.changeText(screen.getByTestId('pe-phone'), '01012345678');
  await fireEvent.press(await screen.findByText('وزّع بالدور'));
  await fireEvent.press(screen.getByTestId('pe-save'));
  await waitFor(() => expect(m.savePortalEnquiry).toHaveBeenCalledWith({ message: 'new enquiry on Nawy', phone: '01012345678', brokerId: 'round_robin' }));
});

test('the enquiry list makes a lead with the phone and an optional broker, and hides the form once assigned', async () => {
  const { PortalScreen } = jest.requireActual('../src/screens/DealsScreens') as typeof import('../src/screens/DealsScreens');
  m.portalEnquiries = jest.fn().mockResolvedValue({ items: [
    { id: 'e1', name: 'Khaled', portal: 'Nawy', unit_code: '', status: 'new' },
    { id: 'e2', name: 'Mona', portal: 'Bayut', unit_code: '', status: 'assigned' },
  ] });
  m.assignEnquiry = jest.fn().mockResolvedValue({ ok: true, outcome: 'created' });
  await wrap(<PortalScreen />);
  await fireEvent.changeText(await screen.findByTestId('enquiry-phone-e1'), '01012345678');
  await fireEvent.press(await screen.findByText('Sara'));
  await fireEvent.press(screen.getByTestId('enquiry-assign-e1'));
  await waitFor(() => expect(m.assignEnquiry).toHaveBeenCalledWith('e1', { phone: '01012345678', brokerId: 'b1' }));
  expect(screen.queryByTestId('enquiry-assign-e2')).toBeNull();
});

test('portal enquiry cards use client_name, omit blank dash, localize status, show lead ref, and hide broker picker in solo', async () => {
  const { PortalScreen } = jest.requireActual('../src/screens/DealsScreens') as typeof import('../src/screens/DealsScreens');
  m.portalEnquiries = jest.fn().mockResolvedValue({ items: [
    { id: 'e1', client_name: null, portal: 'Property Finder', unit_code: '', status: 'new', created_at: '2026-12-28T10:00:00Z' },
    { id: 'e2', client_name: 'Nadia', portal: 'Bayut', unit_code: 'AQP-011', status: 'assigned', lead_ref: 12, assignee_name: 'Karim', merged: true },
  ] });
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  qc.setQueryData(['me'], { workspace: { solo: true, mode: 'solo' } });
  await render(<QueryClientProvider client={qc}><PortalScreen /></QueryClientProvider>);
  expect(await screen.findByText('Property Finder')).toBeTruthy();
  expect(screen.queryByText(/— ·/)).toBeNull();
  expect(screen.queryByText('new')).toBeNull();
  expect(screen.getByText('مستني الرقم')).toBeTruthy();
  expect(screen.queryByText('Nadia · Bayut')).toBeNull();
  expect(screen.queryByTestId('enquiry-broker-e1')).toBeNull();
  await fireEvent.press(screen.getByText('اتحوّلت لليد (1)'));
  expect(await screen.findByText('Nadia · Bayut')).toBeTruthy();
  expect(screen.queryByText('Property Finder')).toBeNull();
  expect(screen.getByText('اتحوّل لليد')).toBeTruthy();
  expect(screen.getByTestId('enquiry-done-e2').props.children).toContain('L-0012');
  expect(screen.getByTestId('enquiry-done-e2').props.children).toContain('اتضاف لليد موجود');
});
