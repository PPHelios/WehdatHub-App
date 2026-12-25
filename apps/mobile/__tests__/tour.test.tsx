import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { track } from '../src/analytics';
import { useAuth } from '../src/auth';
import { TourCard } from '../src/components/TourCard';
import { meOptions } from '../src/queries';
import { useTour } from '../src/tour';

const mockNavigate = jest.fn();
jest.mock('../src/navigation', () => ({ navigationRef: { isReady: () => true, getRootState: () => ({ routes: [{ name: 'Tabs' }] }), dispatch: jest.fn(), navigate: (...a: unknown[]) => mockNavigate(...a) } }));
jest.mock('../src/analytics', () => ({ track: jest.fn() }));
jest.mock('../src/api', () => ({ api: {} }));

const step = (id: string, target: string) => ({ id, title: `Title ${id}`, text: `About ${id}`, target, href: '' });
const steps = [step('one', 'home'), step('new', 'a_page_this_app_lacks'), step('two', 'calendar'), step('three', 'reports')];
const real = { id: 'b1', name: 'N', role: 'owner', lang: 'en' };
let qc: QueryClient;

const show = async () => {
  qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  qc.setQueryData(meOptions().queryKey, { tour: steps } as never);
  await render(<QueryClientProvider client={qc}><TourCard /></QueryClientProvider>);
};
const press = async (id: string) => { await fireEvent.press(screen.getByTestId(id)); await act(async () => { jest.runOnlyPendingTimers(); }); };

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  useAuth.setState({ status: 'signedIn', broker: { ...real, id: 's1' } as never, own: { broker: real as never, agencyName: null } });
  useTour.setState({ index: 0 });
});
afterEach(() => { qc.clear(); jest.useRealTimers(); });

test('walks the known steps, opening each page, with Back from the second', async () => {
  await show();
  await act(async () => { jest.runOnlyPendingTimers(); });
  expect(screen.getByText('Title one')).toBeTruthy();
  expect(screen.getByText('1 of 3')).toBeTruthy();
  expect(screen.queryByTestId('tour-back')).toBeNull();
  expect(mockNavigate).toHaveBeenLastCalledWith('Tabs', { screen: 'Search' });
  await press('tour-next');
  expect(screen.getByText('Title two')).toBeTruthy();
  expect(mockNavigate).toHaveBeenLastCalledWith('Calendar');
  await press('tour-back');
  expect(screen.getByText('Title one')).toBeTruthy();
  expect(track).toHaveBeenCalledWith('tour_step', { step: 1 });
});

test('Skip hides the card and stays in the sample office', async () => {
  await show();
  await press('tour-skip');
  expect(screen.queryByTestId('tour-card')).toBeNull();
  expect(useAuth.getState().own).not.toBeNull();
});

test('the last step goes back to the real account, or keeps looking', async () => {
  useTour.setState({ index: 2 });
  await show();
  expect(screen.queryByTestId('tour-skip')).toBeNull();
  await press('tour-keep');
  expect(screen.queryByTestId('tour-card')).toBeNull();
  expect(useAuth.getState().own).not.toBeNull();
  await act(async () => { useTour.setState({ index: 2 }); });
  await press('tour-next');
  expect(useAuth.getState()).toMatchObject({ own: null, broker: { id: 'b1' } });
  expect(useTour.getState().index).toBeNull();
  expect(track).toHaveBeenCalledWith('tour_done');
});

test('leaving the sample office ends the tour', async () => {
  await show();
  await act(async () => { useAuth.setState({ own: null, broker: real as never }); });
  expect(useTour.getState().index).toBeNull();
  expect(screen.queryByTestId('tour-card')).toBeNull();
});
