import React from 'react';
import { render, screen, waitFor, fireEvent } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { LibraryScreen } from '../src/screens/MoreScreens';
import { api } from '../src/api';
import { useAuth } from '../src/auth';

const mockNavigate = jest.fn();
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: mockNavigate, goBack: jest.fn() }),
  useRoute: () => ({ params: {} }),
}));
jest.mock('../src/api', () => ({
  api: {
    library: jest.fn(),
    useLibrary: jest.fn(),
  },
}));

const m = api as unknown as Record<string, jest.Mock>;
const wrap = async (ui: React.ReactElement) => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
};

beforeEach(() => {
  jest.clearAllMocks();
  useAuth.setState({ status: 'signedIn', broker: { id: 'b1', name: 'Hany', role: 'owner', lang: 'en' } });
});

test('shows empty state when no published projects exist', async () => {
  m.library.mockResolvedValue({ items: [], pages: 0 });
  await wrap(<LibraryScreen />);
  expect(await screen.findByText('No published projects yet')).toBeTruthy();
  expect(screen.queryByTestId('empty-action')).toBeNull();
});

test('shows no-match empty state and clears search', async () => {
  m.library.mockImplementation(async (q?: string) => (q ? { items: [], pages: 0 } : {
    items: [{ id: 'g1', name: 'Aliva', developer: 'Mountain View', region: 'Mostakbal City', status: 'Selling', unit_types: 'Apartments', area_acres: 638, facts: 'Family community', used: false }],
    pages: 1,
  }));
  await wrap(<LibraryScreen />);
  expect(await screen.findByText('Aliva')).toBeTruthy();

  await fireEvent.changeText(screen.getByTestId('library-search'), 'zzz');
  await waitFor(() => expect(screen.getByText('No matching projects')).toBeTruthy());

  await fireEvent.press(screen.getByTestId('empty-action'));
  await waitFor(() => expect(screen.getByText('Aliva')).toBeTruthy());
});

test('renders rich project cards and handles copy action and copied state', async () => {
  m.library.mockResolvedValue({
    items: [
      { id: 'g1', name: 'Aliva', developer: 'Mountain View', region: 'Mostakbal City', status: 'Selling', unit_types: 'Apartments', area_acres: 638, facts: 'Family community', used: false },
      { id: 'g2', name: 'Badya', developer: 'Palm Hills', region: '6th of October', status: 'New launch', unit_types: 'Villas', area_acres: null, facts: null, used: true },
    ],
    pages: 1,
  });
  m.useLibrary.mockResolvedValue({ ok: true, projectId: 'p-new' });
  await wrap(<LibraryScreen />);

  expect(await screen.findByText('Aliva')).toBeTruthy();
  expect(screen.getByText('Selling')).toBeTruthy();
  expect(screen.getByText('Mountain View · Mostakbal City · Apartments · 638 feddan')).toBeTruthy();
  expect(screen.getByText('Family community')).toBeTruthy();

  expect(screen.getByText('Badya')).toBeTruthy();
  expect(screen.getByText('Palm Hills · 6th of October · Villas')).toBeTruthy();
  expect(screen.getByText('You have a copy')).toBeTruthy();
  expect(screen.queryByTestId('lib-use-g2')).toBeNull();

  await fireEvent.press(screen.getByTestId('lib-use-g1'));
  await waitFor(() => {
    expect(m.useLibrary).toHaveBeenCalledWith('g1');
    expect(mockNavigate).toHaveBeenCalledWith('Project', { id: 'p-new', name: '' });
  });
});
