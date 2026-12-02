import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { NotificationLogBox } from '../src/components/NotificationLogBox';
import { shareServerFile } from '../src/shareFile';
import { api } from '../src/api';

const mockOpen = jest.fn().mockResolvedValue({});
jest.mock('react-native-share', () => ({ __esModule: true, default: { open: (...a: unknown[]) => mockOpen(...a) } }));
jest.mock('../src/api', () => ({ api: { notificationLog: jest.fn() } }));
const m = api as unknown as { notificationLog: jest.Mock };

test('a server file goes to the share sheet as a data address, with its name and type', async () => {
  await shareServerFile({ filename: 'client.zip', mime: 'application/zip', base64: 'UEsDBA==' });
  expect(mockOpen).toHaveBeenLastCalledWith({ url: 'data:application/zip;base64,UEsDBA==', filename: 'client', type: 'application/zip', failOnCancel: false });
  await shareServerFile({ filename: 'viewing.ics', mime: 'text/calendar', text: 'BEGIN:VCALENDAR\nEND:VCALENDAR' });
  expect(mockOpen.mock.calls[1][0].url).toBe('data:text/calendar;charset=utf-8,BEGIN%3AVCALENDAR%0AEND%3AVCALENDAR');
});

test('the log loads only when opened, shows who got what, and filters by person', async () => {
  m.notificationLog.mockResolvedValue({ page: 1, more: false, people: [{ id: 'b1', name: 'Mona' }], items: [{ id: 7, kind: 'match', title: 'New match', brokerName: 'Mona', channel: 'telegram', reason: 'quiet_hours', status: 'sent', createdAt: '2026-12-01T10:00:00Z', deliveredAt: null }] });
  await render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><NotificationLogBox /></QueryClientProvider>);
  expect(m.notificationLog).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByTestId('nl-toggle'));
  await waitFor(() => expect(screen.getByTestId('nl-row-7')).toBeTruthy());
  expect(screen.getByText(/Mona · .* · تيليجرام · ساعات الهدوء/)).toBeTruthy();
  await fireEvent.press(screen.getByText('Mona'));
  await waitFor(() => expect(m.notificationLog).toHaveBeenLastCalledWith({ page: 1, person: 'b1' }));
});
