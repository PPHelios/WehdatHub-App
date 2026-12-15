import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ViewingForm, viewingInstant } from '../src/components/ViewingForm';
import { currentLang } from '../src/auth';
import { t } from '../src/i18n';
import { api } from '../src/api';

jest.mock('../src/api', () => ({ api: { slots: jest.fn(), setViewing: jest.fn() } }));

const slots = (api as unknown as { slots: jest.Mock }).slots;
const lead = { ref: 'L-0001', name: 'Sara', phones: [], kind: 'buyer', stage: 'new', version: 3 } as never;
const form = (onCall = jest.fn().mockResolvedValue(true)) => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })}>
    <ViewingForm lead={lead} initialKind="call" onCall={onCall} onClose={() => undefined} />
  </QueryClientProvider>,
);

test('the switch saves a call, and hides the showing fields for it', async () => {
  slots.mockResolvedValue({ items: [] });
  const onCall = jest.fn().mockResolvedValue(true);
  await form(onCall);
  expect(screen.queryByTestId('viewing-unit')).toBeNull();
  await fireEvent.press(screen.getByText('17:00'));
  await fireEvent.press(screen.getByTestId('fu-save'));
  await waitFor(() => expect(onCall).toHaveBeenCalledWith(new Date(viewingInstant(1, 17))));
});

test('a taken slot names the client, warns and still allows booking', async () => {
  slots.mockResolvedValue({ items: [{ at: viewingInstant(1, 11), kind: 'showing', leadRef: 'L-0002', leadName: 'Omar' }] });
  await form();
  await fireEvent.press(screen.getByText(t(currentLang(), 'fuViewing')));
  // Tiles carry only the time; the chosen one says who it is with.
  await screen.findByTestId('slot-taken');
  expect(screen.getByTestId('slot-taken')).toHaveTextContent(/Omar/);
  expect(screen.getByText('11:00')).toBeTruthy();
  expect(screen.getByTestId('viewing-save')).toHaveTextContent(t(currentLang(), 'bookAnyway'));
});

test('a call in the hour is shown but does not block', async () => {
  slots.mockResolvedValue({ items: [{ at: viewingInstant(1, 11), kind: 'call', leadRef: 'L-0002', leadName: 'Omar' }] });
  await form();
  await screen.findByTestId('slot-details');
  expect(screen.getByTestId('slot-details')).toHaveTextContent(`${t(currentLang(), 'fuCall')} · Omar`);
  expect(screen.queryByTestId('slot-taken')).toBeNull();
});

test('the day comes from a calendar, and its bookings are asked for', async () => {
  slots.mockResolvedValue({ items: [] });
  const onCall = jest.fn().mockResolvedValue(true);
  await form(onCall);
  expect(screen.queryByTestId('day-1')).toBeNull();
  await fireEvent.press(screen.getByTestId('fu-day'));
  expect(screen.getByTestId('month-prev').props.accessibilityState?.disabled).toBe(true);
  await fireEvent.press(screen.getByTestId('month-next'));
  const day = screen.getAllByTestId(/^day-/)[9];
  const offset = Number(day.props.testID.slice(4));
  await fireEvent.press(day);
  await waitFor(() => expect(slots).toHaveBeenCalledWith(viewingInstant(offset, 0), viewingInstant(offset + 1, 0)));
  await fireEvent.press(screen.getByTestId('fu-save'));
  await waitFor(() => expect(onCall).toHaveBeenCalledWith(new Date(viewingInstant(offset, 11))));
});
