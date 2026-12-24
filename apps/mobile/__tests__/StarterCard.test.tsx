import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { api } from '../src/api';
import { useAuth } from '../src/auth';
import { StarterCard } from '../src/components/StarterCard';
import { useToastStore } from '../src/components/Toast';

const mockStart = jest.fn();
jest.mock('../src/tour', () => ({ useTour: { getState: () => ({ start: mockStart }) } }));
const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({ ...jest.requireActual('@react-navigation/native'), useNavigation: () => ({ navigate: mockNavigate }), useIsFocused: () => true }));
jest.mock('../src/api', () => ({ api: { me: jest.fn(), checklist: jest.fn() } }));

const step = (id: string, target: string, more = {}) => ({ id, label: `Do ${id}`, why: `Why ${id}`, target, done: false, optional: false, seen: false, ...more });
const list = (more = {}) => ({ open: true, done: 1, total: 3, next: 'lead_open', finished: false, steps: [step('unit', 'unit_new', { done: true }), step('lead_open', 'leads', { seen: true }), step('new_one', 'some_new_page'), step('telegram', 'telegram', { optional: true })], ...more });

let qc: QueryClient;
const show = async (checklist: unknown, more: object = {}) => {
  (api.me as jest.Mock).mockResolvedValue({ checklist, ...more });
  qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  await render(<QueryClientProvider client={qc}><StarterCard /></QueryClientProvider>);
  await waitFor(() => expect(api.me).toHaveBeenCalled());
};

beforeEach(() => {
  jest.clearAllMocks();
  (api.checklist as jest.Mock).mockResolvedValue({ ok: true });
  useAuth.setState({ broker: { id: 'b1', name: 'N', role: 'broker', lang: 'en' } as never });
});
afterEach(() => qc.clear());

test("draws the server's steps, explains the next one, and leaves out one this version can't open", async () => {
  await show(list());
  expect(await screen.findByText('1 of 3')).toBeTruthy();
  expect(screen.getByText('Why lead_open')).toBeTruthy();
  expect(screen.queryByText('Why unit')).toBeNull();
  expect(screen.queryByText('Do new_one')).toBeNull();
  expect(screen.getByText('Do telegram (optional)')).toBeTruthy();
});

test('a step opens its screen; one that opening completes is ticked on the server', async () => {
  await show(list());
  await fireEvent.press(await screen.findByTestId('starter-step-unit'));
  expect(mockNavigate).toHaveBeenCalledWith('AddUnit');
  expect(api.checklist).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByTestId('starter-step-lead_open'));
  expect(mockNavigate).toHaveBeenCalledWith('LeadsList');
  expect(api.checklist).toHaveBeenCalledWith('seen', 'lead_open');
});

test('Hide closes it here and on the server', async () => {
  await show(list());
  await fireEvent.press(await screen.findByTestId('starter-dismiss'));
  await waitFor(() => expect(screen.queryByTestId('starter-card')).toBeNull());
  expect(api.checklist).toHaveBeenCalledWith('close');
});

test('finishing says so once and the card goes; an older server shows nothing', async () => {
  await show(list());
  await screen.findByTestId('starter-card');
  (api.me as jest.Mock).mockResolvedValue({ checklist: { ...list({ open: false, finished: true, done: 3 }) } });
  await qc.invalidateQueries({ queryKey: ['me'] });
  await waitFor(() => expect(useToastStore.getState().text).toBe('All set! You finished every step.'));
  expect(screen.queryByTestId('starter-card')).toBeNull();
  await show(undefined);
  expect(screen.queryByTestId('starter-card')).toBeNull();
});

test('the tour button shows only when the sample office is on offer, and the card hides inside it', async () => {
  await show(list());
  await screen.findByTestId('starter-card');
  expect(screen.queryByTestId('starter-tour')).toBeNull();
  await show(list(), { sample: { on: false, available: true } });
  await fireEvent.press(await screen.findByTestId('starter-tour'));
  expect(mockStart).toHaveBeenCalled();
  await act(async () => { useAuth.setState({ own: { broker: useAuth.getState().broker!, agencyName: null } }); });
  expect(screen.queryByTestId('starter-card')).toBeNull();
  useAuth.setState({ own: null });
});
