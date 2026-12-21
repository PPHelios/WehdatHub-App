import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AppSettings } from '../src/components/AppSettings';
import { api } from '../src/api';

jest.mock('../src/api', () => ({ api: { appSettings: jest.fn(), saveAppSettings: jest.fn(), me: jest.fn(), ownerAlerts: jest.fn(), saveOwnerAlerts: jest.fn() } }));
jest.mock('../src/rights', () => ({ useRights: () => ({ manager: true, agencyOwner: true }) }));
const m = api as unknown as Record<'appSettings' | 'saveAppSettings' | 'me' | 'ownerAlerts' | 'saveOwnerAlerts', jest.Mock>;
const wrap = () => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><AppSettings /></QueryClientProvider>);
const alerts = (on: boolean) => ({ minSeverity: 'low', categories: [{ id: 'errors', severity: 'high', label: { ar: 'أعطال', en: 'App errors' }, on }, { id: 'storage', severity: 'low', label: { ar: 'تخزين', en: 'Storage' }, on }] });

test('the agency owner switches who sees secret details', async () => {
  m.me.mockResolvedValue({ platformOwner: false });
  m.appSettings.mockResolvedValue({ draftStyle: '', quietLine: true, secretDetails: 'restricted', switches: null });
  m.saveAppSettings.mockResolvedValue({ ok: true });
  wrap();
  await waitFor(() => expect(screen.getByTestId('secret-section')).toBeTruthy());
  expect(screen.queryByTestId('owner-alerts')).toBeNull();
  await fireEvent.press(screen.getByText('كل البروكرز'));
  expect(m.saveAppSettings).not.toHaveBeenCalled();
  await fireEvent.press(await screen.findByTestId('secret-all-confirm'));
  await waitFor(() => expect(m.saveAppSettings).toHaveBeenCalledWith({ secretDetails: 'all' }));
});

test('only the platform owner sees the alert switches, and each saves as it changes', async () => {
  m.me.mockResolvedValue({ platformOwner: true });
  m.appSettings.mockResolvedValue({ draftStyle: '', quietLine: true, switches: null });
  m.ownerAlerts.mockResolvedValue(alerts(true));
  m.saveOwnerAlerts.mockResolvedValue(alerts(false));
  wrap();
  await waitFor(() => expect(screen.getByTestId('owner-alert-storage')).toBeTruthy());
  expect(screen.queryByTestId('secret-section')).toBeNull();
  await fireEvent(screen.getByTestId('owner-alert-storage'), 'valueChange', false);
  await waitFor(() => expect(m.saveOwnerAlerts).toHaveBeenCalledWith({ categories: { storage: false } }));
  await waitFor(() => expect(screen.getByTestId('owner-alerts-warning')).toBeTruthy());
});
