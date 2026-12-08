import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ApiClientError } from '@wehdathub/shared';
import { AddUnitScreen } from '../src/screens/AddUnitScreen';
import { api } from '../src/api';

jest.mock('../src/api', () => ({ api: { unitEditFields: jest.fn(), saveUnitEdit: jest.fn(), unitPhotos: jest.fn(), unit: jest.fn(), reviewUnit: jest.fn().mockResolvedValue({ ok: true, blockers: [], warnings: [], duplicate: null }) } }));
const mockGoBack = jest.fn();
const mockPopTo = jest.fn();
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('@react-navigation/native', () => ({ useNavigation: () => ({ goBack: mockGoBack, popTo: mockPopTo, navigate: jest.fn(), replace: jest.fn() }), useRoute: () => ({ params: { edit: 'A-1' } }) }));
jest.mock('../src/voice', () => ({ ensureMic: jest.fn(), startRecording: jest.fn(), stopRecording: jest.fn(), cancelRecording: jest.fn() }));
const m = api as unknown as Record<string, jest.Mock>;

beforeEach(() => jest.clearAllMocks());

test('when the photos fail after the details saved, a second Save retries only the photos', async () => {
  m.unit.mockResolvedValue({ images: [{ id: 'i1', url: 'https://x.test/1.jpg', position: 0 }] });
  m.unitEditFields.mockResolvedValue({ code: 'A-1', version: 4, fields: { compound: 'Mivida' } });
  m.saveUnitEdit.mockResolvedValue({ code: 'A-1', version: 5 });
  m.unitPhotos.mockRejectedValueOnce(new ApiClientError(500, 'server_error')).mockResolvedValue({ images: [], failed: 0 });
  await render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><AddUnitScreen /></QueryClientProvider>);
  await waitFor(() => expect(screen.getByTestId('photo-remove-0')).toBeTruthy());
  await fireEvent.press(screen.getByTestId('photo-remove-0'));
  await waitFor(() => expect(screen.getByTestId('save-unit')).toBeEnabled());
  await fireEvent.press(screen.getByTestId('save-unit'));
  await waitFor(() => expect(screen.getByTestId('unit-error')).toBeTruthy());
  expect(mockGoBack).not.toHaveBeenCalled();
  await waitFor(() => expect(screen.getByTestId('save-unit')).toBeEnabled());
  await fireEvent.press(screen.getByTestId('save-unit'));
  await waitFor(() => expect(mockGoBack).toHaveBeenCalled());
  expect(m.saveUnitEdit).toHaveBeenCalledTimes(1);
  expect(m.unitPhotos).toHaveBeenCalledTimes(2);
  expect(m.unitPhotos.mock.calls[0][1].saveKey).toEqual(expect.any(String));
  expect(m.unitPhotos.mock.calls[1][1].saveKey).toBe(m.unitPhotos.mock.calls[0][1].saveKey);
});

test('after a rename and photo failure, the next edit and photo retry use the saved code', async () => {
  m.unit.mockResolvedValue({ images: [{ id: 'i1', url: 'https://x.test/1.jpg', position: 0 }] });
  m.unitEditFields.mockResolvedValue({ code: 'A-1', version: 4, fields: { code: 'A-1', compound: 'Mivida' } });
  m.saveUnitEdit.mockResolvedValueOnce({ code: 'B-2', version: 5 }).mockResolvedValueOnce({ code: 'B-2', version: 6 });
  m.unitPhotos.mockRejectedValueOnce(new ApiClientError(500, 'server_error')).mockResolvedValue({ images: [], failed: 0 });
  await render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><AddUnitScreen /></QueryClientProvider>);
  await fireEvent.changeText(await screen.findByTestId('f-code'), 'B-2');
  await fireEvent.press(screen.getByTestId('photo-remove-0'));
  await waitFor(() => expect(screen.getByTestId('save-unit')).toBeEnabled());
  await fireEvent.press(screen.getByTestId('save-unit'));
  await screen.findByTestId('unit-error');
  expect(m.unitPhotos).toHaveBeenNthCalledWith(1, 'B-2', expect.anything());

  await fireEvent.changeText(screen.getByTestId('f-price_value'), '8500000');
  await waitFor(() => expect(screen.getByTestId('save-unit')).toBeEnabled());
  await fireEvent.press(screen.getByTestId('save-unit'));
  await waitFor(() => expect(mockPopTo).toHaveBeenCalledWith('Unit', { code: 'B-2' }));
  expect(m.saveUnitEdit).toHaveBeenNthCalledWith(2, 'B-2', 5, expect.objectContaining({ price_value: '8500000' }), expect.any(String));
  expect(m.saveUnitEdit.mock.calls[0][3]).not.toBe(m.saveUnitEdit.mock.calls[1][3]);
  expect(m.unitPhotos).toHaveBeenNthCalledWith(2, 'B-2', expect.anything());
});
