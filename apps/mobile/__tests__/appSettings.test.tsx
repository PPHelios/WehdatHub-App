import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AppSettings } from '../src/components/AppSettings';
import { api } from '../src/api';

jest.mock('../src/api', () => ({ api: { appSettings: jest.fn(), saveAppSettings: jest.fn(), uploadLogo: jest.fn(), removeLogo: jest.fn(), saveCodePrefix: jest.fn() } }));
jest.mock('../src/photos', () => ({ pickPhotos: jest.fn(async () => [{ uri: 'file:///l.png', name: 'l.png', type: 'image/png' }]) }));
jest.mock('../src/rights', () => ({ useRights: () => ({ manager: true, agencyOwner: true }) }));
const m = api as unknown as { appSettings: jest.Mock; saveAppSettings: jest.Mock };
const wrap = () => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><AppSettings /></QueryClientProvider>);

test('owner sees the agency switches; each switch saves as it changes, with no Save button', async () => {
  m.appSettings.mockResolvedValue({ draftStyle: 'short', quietLine: true, switches: { brokersMayWrite: true, dataEntryOwners: false } });
  m.saveAppSettings.mockResolvedValue({ ok: true });
  wrap();
  await waitFor(() => expect(screen.getByTestId('sw-write')).toBeTruthy());
  expect(screen.queryByTestId('save-app-settings')).toBeNull();
  await fireEvent(screen.getByTestId('sw-owners'), 'valueChange', true);
  await waitFor(() => expect(m.saveAppSettings).toHaveBeenCalledWith({ switches: { dataEntryOwners: true } }));
});

test('a failed switch save puts the switch back and says so', async () => {
  m.appSettings.mockResolvedValue({ draftStyle: '', quietLine: true, switches: { brokersMayWrite: true, dataEntryOwners: false } });
  m.saveAppSettings.mockRejectedValueOnce(new Error('offline'));
  wrap();
  await waitFor(() => expect(screen.getByTestId('sw-owners')).toBeTruthy());
  await fireEvent(screen.getByTestId('sw-owners'), 'valueChange', true);
  await waitFor(() => expect(screen.getByTestId('sw-owners').props.value).toBe(false));
});

test('the quiet line saves on change and is its own section with a hint', async () => {
  m.appSettings.mockResolvedValue({ draftStyle: '', quietLine: true, switches: null });
  m.saveAppSettings.mockResolvedValue({ ok: true });
  wrap();
  await waitFor(() => expect(screen.getByTestId('quiet-section')).toBeTruthy());
  await fireEvent(screen.getByTestId('quietline-switch'), 'valueChange', false);
  await waitFor(() => expect(m.saveAppSettings).toHaveBeenCalledWith({ quietLine: false }));
});


test('a broker has no agency switches', async () => {
  m.appSettings.mockResolvedValue({ draftStyle: '', quietLine: false, switches: null });
  await wrap();
  await waitFor(() => expect(screen.getByTestId('quietline-switch')).toBeTruthy());
  expect(screen.queryByTestId('sw-write')).toBeNull();
});

test('a manager can choose and upload a logo', async () => {
  m.appSettings.mockResolvedValue({ draftStyle: '', quietLine: true, switches: null });
  (api as unknown as { uploadLogo: jest.Mock }).uploadLogo.mockResolvedValue({ ok: true, url: 'u' });  await wrap();
  await fireEvent.press(await screen.findByTestId('logo-pick'));
  await waitFor(() => expect((api as unknown as { uploadLogo: jest.Mock }).uploadLogo).toHaveBeenCalledWith({ uri: 'file:///l.png', name: 'l.png', type: 'image/png' }));
});

test('there is no follow-up style field (the server does not keep it)', async () => {
  m.appSettings.mockResolvedValue({ draftStyle: 'short', quietLine: true, switches: null });
  const view = await wrap();
  await waitFor(() => expect(view.getByTestId('quietline-switch')).toBeTruthy());
  expect(view.queryByTestId('draft-style')).toBeNull();
});

test('a failed load shows a retry button', async () => {
  m.appSettings.mockRejectedValueOnce(new Error('x'));
  m.appSettings.mockResolvedValue({ draftStyle: '', quietLine: true, switches: null });
  const view = await wrap();
  await fireEvent.press(await view.findByText('حاول تاني'));
  await waitFor(() => expect(view.getByTestId('quietline-switch')).toBeTruthy());
});

test('shows logo preview and asks for confirmation before removing logo', async () => {
  const removeLogo = (api as unknown as { removeLogo: jest.Mock }).removeLogo;
  removeLogo.mockResolvedValue({ ok: true });
  m.appSettings.mockResolvedValue({ draftStyle: '', quietLine: true, logoUrl: 'https://example.com/logo.png', switches: null });
  wrap();
  await waitFor(() => expect(screen.getByTestId('logo-preview')).toBeTruthy());
  await fireEvent.press(screen.getByTestId('logo-remove'));
  expect(removeLogo).not.toHaveBeenCalled();
  await fireEvent.press(await screen.findByTestId('logo-remove-confirm'));
  await waitFor(() => expect(removeLogo).toHaveBeenCalledTimes(1));
});

test('unit code prefix validates English letters and saves valid value', async () => {
  const saveCodePrefix = (api as unknown as { saveCodePrefix: jest.Mock }).saveCodePrefix;
  saveCodePrefix.mockClear();
  saveCodePrefix.mockResolvedValue({ ok: true, codePrefix: 'NH' });
  m.appSettings.mockResolvedValue({ draftStyle: '', quietLine: true, codePrefix: 'OK', switches: null });
  await wrap();
  const input = await screen.findByTestId('code-prefix-input');
  await fireEvent.changeText(input, '12');
  await fireEvent.press(screen.getByTestId('code-prefix-save'));
  expect(await screen.findByTestId('code-prefix-bad')).toBeTruthy();
  expect(saveCodePrefix).not.toHaveBeenCalled();
  await fireEvent.changeText(input, 'nh');
  await fireEvent.press(screen.getByTestId('code-prefix-save'));
  await waitFor(() => expect(saveCodePrefix).toHaveBeenCalledWith('NH'));
});

test('opening secret details to all brokers requires confirmation', async () => {
  m.saveAppSettings.mockClear();
  m.appSettings.mockResolvedValue({ draftStyle: '', quietLine: true, secretDetails: 'restricted', switches: null });
  m.saveAppSettings.mockResolvedValue({ ok: true });
  await wrap();
  await waitFor(() => expect(screen.getByTestId('secret-scope')).toBeTruthy());
  await fireEvent.press(screen.getByText('كل البروكرز'));
  expect(m.saveAppSettings).not.toHaveBeenCalled();
  await fireEvent.press(await screen.findByTestId('secret-all-confirm'));
  await waitFor(() => expect(m.saveAppSettings).toHaveBeenCalledWith({ secretDetails: 'all' }));
});
