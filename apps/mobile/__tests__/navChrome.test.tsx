import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Linking } from 'react-native';
import { HelpButton } from '../src/components/HelpButton';
import { NotificationBell } from '../src/components/NotificationBell';
import { UnitCard } from '../src/components/UnitCard';
import { api } from '../src/api';

jest.mock('../src/api', () => ({ api: { notificationsUnread: jest.fn() } }));
const m = api as unknown as Record<string, jest.Mock>;
const wrap = (ui: React.ReactElement) => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{ui}</QueryClientProvider>);

test('the bell shows the unread number and opens the inbox', async () => {
  m.notificationsUnread.mockResolvedValue({ unread: 4 });
  const open = jest.fn();
  await wrap(<NotificationBell onPress={open} />);
  await waitFor(() => expect(screen.getByTestId('bell-badge')).toHaveTextContent('4'));
  await fireEvent.press(screen.getByTestId('bell'));
  expect(open).toHaveBeenCalled();
});

test('the "?" opens that screen\'s guide on the website, in the app\'s language', async () => {
  const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined as never);
  await wrap(<HelpButton guide="to-review" />);
  await fireEvent.press(screen.getByTestId('help-to-review'));
  expect(open).toHaveBeenCalledWith(expect.stringMatching(/\/app\/guide\?page=to-review&lang=(ar|en)&app=1$/));
});

test('no unread, no badge', async () => {
  m.notificationsUnread.mockResolvedValue({ unread: 0 });
  await wrap(<NotificationBell onPress={jest.fn()} />);
  await waitFor(() => expect(m.notificationsUnread).toHaveBeenCalled());
  expect(screen.queryByTestId('bell-badge')).toBeNull();
});

test('a unit card shows the photo labels and opens details without a separate edit action', async () => {
  const onOpen = jest.fn();
  const unit = { id: '1', code: 'HP302', dealType: 'sale', compound: 'Hyde Park', price: 13500000, bedrooms: 3, bathrooms: 3, area: 200, photo: 'https://x/p.jpg', mine: true } as never;
  await render(<UnitCard unit={unit} lang="en" onPress={onOpen} />);
  expect(screen.getByTestId('deal-HP302')).toBeTruthy();
  expect(screen.getByText('Hyde Park')).toBeTruthy();
  expect(screen.getByText('HP302')).toBeTruthy();
  expect(screen.getByText(/200/)).toBeTruthy(); // area as a pill
  expect(screen.getByTestId('owner-HP302')).toHaveTextContent('Your unit');
  expect(screen.queryByTestId('edit-HP302')).toBeNull();
  await fireEvent.press(screen.getByText('Hyde Park'));
  expect(onOpen).toHaveBeenCalledWith('HP302');
});

jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

test('the floating bar has one sliding highlight, fills the active icon, and navigates on press', async () => {
  const { FloatingTabBar } = require('../src/components/FloatingTabBar');
  const { Icon } = require('../src/components/Icon');
  const routes = [{ key: 'a', name: 'Today' }, { key: 'b', name: 'Search' }, { key: 'c', name: 'More' }];
  const descriptors = Object.fromEntries(routes.map((r) => [r.key, { options: { title: r.name, tabBarIcon: ({ color, focused }: { color: string; focused: boolean }) => <Icon name="search" color={color} fill={focused ? '#123456' : undefined} /> } }]));
  const navigation = { emit: jest.fn(() => ({ defaultPrevented: false })), navigate: jest.fn() };
  const bar = (index: number) => <FloatingTabBar state={{ index, routes }} descriptors={descriptors} navigation={navigation} />;
  const { rerender } = await render(bar(0));
  await fireEvent(screen.getByTestId('tab-Today'), 'layout', { nativeEvent: { layout: { x: 5, y: 5, width: 100, height: 58 } } });
  await fireEvent(screen.getByTestId('tab-Search'), 'layout', { nativeEvent: { layout: { x: 105, y: 5, width: 100, height: 58 } } });
  await waitFor(() => expect(screen.getByTestId('tab-highlight')).toBeTruthy());
  expect(screen.getAllByTestId('tab-highlight')).toHaveLength(1);
  await fireEvent.press(screen.getByTestId('tab-Search'));
  expect(navigation.emit).toHaveBeenCalledWith(expect.objectContaining({ type: 'tabPress', target: 'b' }));
  expect(navigation.navigate).toHaveBeenCalledWith('Search', undefined);
  // The tab already open is not navigated to again.
  await fireEvent.press(screen.getByTestId('tab-Today'));
  expect(navigation.navigate).toHaveBeenCalledTimes(1);
  const highlight = screen.getByTestId('tab-highlight');
  await rerender(bar(1));
  expect(screen.getByTestId('tab-highlight')).toBe(highlight);
  expect(screen.getByRole('tab', { name: 'Search', selected: true })).toBeTruthy();
});
