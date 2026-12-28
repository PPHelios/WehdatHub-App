import React from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { LEAD_STAGES } from '@wehdathub/shared';
import { LeadsScreen } from '../../src/screens/LeadsScreen';
import { readLeadCommand } from '../../src/leadCommand';
import { stageTone } from '../../src/components/LeadCard';
import { api } from '../../src/api';

jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('../../src/api', () => ({ api: { leads: jest.fn(), leadCounts: jest.fn(), leadFilters: jest.fn() } }));
jest.mock('../../src/rights', () => ({ isSoloWorkspace: (ws?: { solo?: boolean; mode?: string } | null) => Boolean(ws?.solo || ws?.mode === 'solo'), useRights: () => ({ manager: true, owners: false }), useRightsState: () => ({ rights: { manager: true }, workspace: null }) }));
jest.mock('../../src/layout', () => ({ ...jest.requireActual('../../src/layout'), useColumns: () => 1, usePicked: (open: (id: string) => void) => ({ pair: false, picked: null, pick: open }) }));
jest.mock('@react-navigation/native', () => ({ useNavigation: () => ({ navigate: jest.fn() }), useRoute: () => ({ params: undefined }) }));
const m = api as unknown as Record<string, jest.Mock>;
const wrap = (ui: React.ReactElement) => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{ui}</QueryClientProvider>);

beforeEach(async () => {
  jest.clearAllMocks();
  await AsyncStorage.clear();
  m.leads.mockResolvedValue({ items: [], more: false, total: 0, offset: 0, limit: 20 });
  m.leadCounts.mockResolvedValue({ counts: { won: 3, contacted: 2 } });
  m.leadFilters.mockResolvedValue({ sources: [], creators: [] });
});

test('a cockpit tile opens the list for this visit only; the saved choice stays cockpit', async () => {
  await AsyncStorage.setItem('wehdathub.leadsViewMode', 'grid');
  await wrap(<LeadsScreen />);
  await waitFor(() => expect(screen.getByTestId('leads-cockpit')).toBeTruthy());
  expect(screen.getByTestId('cockpit-tile-contacted')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('cockpit-tile-won'));
  await waitFor(() => expect(screen.getByTestId('lead-filter-won').props.accessibilityState.selected).toBe(true));
  expect(await AsyncStorage.getItem('wehdathub.leadsViewMode')).toBe('grid');
});

test('the list is not shown before the saved mode is read', async () => {
  await AsyncStorage.setItem('wehdathub.leadsViewMode', 'grid');
  await wrap(<LeadsScreen />);
  expect(screen.queryByTestId('leads-search')).toBeNull();
});

test('every stage has a filter chip', async () => {
  await wrap(<LeadsScreen />);
  await waitFor(() => expect(screen.getByTestId('leads-search')).toBeTruthy());
  for (const s of LEAD_STAGES.filter((x) => x !== 'new')) expect(screen.getByTestId(`lead-filter-${s}`)).toBeTruthy();
});

test('assistant stage words cover the new stages; pills have tones', () => {
  expect(readLeadCommand('move L-1 to reservation')).toMatchObject({ stage: 'reservation' });
  expect(readLeadCommand('انقل L-1 إلى فرصة مستقبلية')).toMatchObject({ stage: 'future_opportunity' });
  expect(readLeadCommand('move L-1 to junk')).toMatchObject({ stage: 'junk' });
  expect(stageTone('junk')).toBe('neutral');
  expect(stageTone('won')).toBe('ok');
  expect(stageTone('future_opportunity')).toBe('accent');
});
