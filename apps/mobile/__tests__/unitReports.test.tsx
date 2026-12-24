import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { UnitReportsScreen } from '../src/screens/UnitReportsScreen';
import { UnitsScreen } from '../src/screens/UnitsScreen';
import { api } from '../src/api';
import { useAuth } from '../src/auth';

const mockNavigate = jest.fn();
jest.mock('../src/api', () => ({ api: { me: jest.fn(), units: jest.fn(), unitCompounds: jest.fn(), today: jest.fn(), unitReports: jest.fn(), resolveUnitReport: jest.fn() } }));
jest.mock('@react-navigation/native', () => ({ useNavigation: () => ({ navigate: mockNavigate, goBack: jest.fn() }), useRoute: () => ({ params: { dashboard: 'review', broker: 'b1', old: true } }) }));
jest.mock('../src/layout', () => ({ ...jest.requireActual('../src/layout'), useColumns: () => 1, usePicked: (open: (id: string) => void) => ({ pair: false, picked: null, pick: open }) }));
const m = api as unknown as Record<string, jest.Mock>;
const wrap = (el: React.ReactElement) => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{el}</QueryClientProvider>);
const report = { id: 'r1', listing_id: 'u1', code: 'R-1', title: null, kind: 'sold', suggested_price: null, suggested_currency: null, note: null, report_count: 2, reported_by_name: 'Sara' };
const rights = (manager: boolean) => ({ rights: { addUnits: true, editUnits: true, leads: true, search: true, team: false, owners: false, manager, agencyOwner: false, dataEntry: false, teamLead: false } });

beforeEach(() => {
  jest.clearAllMocks();
  useAuth.setState({ status: 'signedIn' });
  m.units.mockResolvedValue({ total: 0, counts: { active: 0, sold: 0, archived: 0 }, limit: 20, offset: 0, items: [] });
  m.unitReports.mockResolvedValue({ total: 1, items: [report] });
});

test('resolving a report removes its row', async () => {
  m.resolveUnitReport.mockResolvedValue({ ok: true });
  await wrap(<UnitReportsScreen />);
  await screen.findByTestId('report-r1');
  m.unitReports.mockResolvedValue({ total: 0, items: [] });
  await fireEvent.press(screen.getByTestId('report-resolve-r1'));
  await waitFor(() => expect(screen.queryByTestId('report-r1')).toBeNull());
  expect(m.resolveUnitReport).toHaveBeenCalledWith('r1', 'resolved');
});

test('a manager sees the reports link and the review list is asked with its scope', async () => {
  m.me.mockResolvedValue(rights(true));
  await wrap(<UnitsScreen />);
  await fireEvent.press(await screen.findByTestId('units-reports'));
  expect(mockNavigate).toHaveBeenCalledWith('UnitReports');
  expect(m.units).toHaveBeenLastCalledWith(expect.objectContaining({ dashboard: 'review', broker: 'b1', old: undefined }));
});

test('a broker does not see the reports link', async () => {
  m.me.mockResolvedValue(rights(false));
  await wrap(<UnitsScreen />);
  await screen.findByTestId('inventory-list');
  expect(screen.queryByTestId('units-reports')).toBeNull();
  expect(m.unitReports).not.toHaveBeenCalled();
});
