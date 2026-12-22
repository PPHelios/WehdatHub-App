import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ApiLead } from '@wehdathub/shared';
import { LeadActions } from '../src/components/LeadActions';
import { api } from '../src/api';
import { useAuth } from '../src/auth';

jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('@react-navigation/native', () => ({ useNavigation: () => ({ navigate: jest.fn(), goBack: jest.fn() }) }));
jest.mock('../src/api', () => ({ api: { leadMergePreview: jest.fn(), leadMerge: jest.fn(), leadErase: jest.fn() } }));
const m = api as unknown as Record<string, jest.Mock>;

const side = (ref: string, version: number, broker: string, at: string) => ({
  ref, version, name: 'Sara', stage: 'contacted', assignedBrokerId: `id-${broker}`, assignedBrokerName: broker,
  followUpOpen: true, followUpKind: 'call', followUpNote: null, nextFollowUpAt: at, phones: [],
});
const wrap = () => render(<QueryClientProvider client={new QueryClient()}><LeadActions lead={{ ref: 'L-0001' } as ApiLead} /></QueryClientProvider>);

beforeEach(() => {
  jest.clearAllMocks();
  useAuth.setState({ status: 'signedIn', broker: { id: 'm1', role: 'manager', name: 'Mona', lang: 'en' } as never });
  m.leadMergePreview.mockResolvedValue({ keep: side('L-0001', 3, 'Ali', '2026-12-23T10:00:00Z'), drop: side('L-0002', 5, 'Omar', '2026-12-24T10:00:00Z'), conflicts: ['assignee', 'follow_up'], warnings: [] });
  m.leadMerge.mockResolvedValue({ lead: { ref: 'L-0001' } });
});

test('a merge with two brokers and two follow-ups asks which stays, then sends both choices with the previewed versions', async () => {
  await wrap();
  await fireEvent.press(screen.getByTestId('sec-merge'));
  await fireEvent.changeText(screen.getByTestId('merge-other'), 'L-0002');
  await fireEvent.changeText(screen.getByTestId('merge-confirm'), 'L-0002');
  await fireEvent.press(screen.getByTestId('lead-merge'));
  await fireEvent.press(await screen.findByTestId('merge-assignee-drop'));
  await fireEvent.press(await screen.findByTestId('merge-follow-up-keep'));
  await waitFor(() => expect(m.leadMerge).toHaveBeenCalledWith('L-0001', 'L-0002', 'L-0002', { keepVersion: 3, dropVersion: 5, assigneeChoice: 'drop', followUpChoice: 'keep' }));
});

test('closing the choice cancels the merge', async () => {
  await wrap();
  await fireEvent.press(screen.getByTestId('sec-merge'));
  await fireEvent.changeText(screen.getByTestId('merge-other'), 'L-0002');
  await fireEvent.changeText(screen.getByTestId('merge-confirm'), 'L-0002');
  await fireEvent.press(screen.getByTestId('lead-merge'));
  await screen.findByTestId('merge-assignee-keep');
  await fireEvent.press(screen.getByTestId('lead-erase-sheet-cancel'));
  await new Promise<void>((r) => { setTimeout(() => r(), 20); });
  expect(m.leadMerge).not.toHaveBeenCalled();
});
