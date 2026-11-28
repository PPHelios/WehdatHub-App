import React from 'react';
import { act, fireEvent, render, waitFor, type RenderResult } from '@testing-library/react-native';
import { ClientLinkModal } from '../src/components/ClientLinkModal';
import { pickContact } from '../src/contacts';

jest.mock('../src/contacts', () => ({ pickContact: jest.fn() }));
const picker = jest.mocked(pickContact);

const renderModal = async (onSubmit = jest.fn()) => render(<ClientLinkModal visible busy={false} error={null} onSubmit={onSubmit} onCancel={jest.fn()} />);
const tap = (getByTestId: RenderResult['getByTestId'], id: string) => act(async () => { fireEvent.press(getByTestId(id)); });

beforeEach(() => {
  jest.clearAllMocks();
});

test('a picked contact fills the number, and the link goes to that number', async () => {
  picker.mockResolvedValueOnce({ name: 'Test Client', phone: '01012345678' });
  const onSubmit = jest.fn();
  const { getByTestId } = await renderModal(onSubmit);
  await tap(getByTestId, 'client-pick-contact');
  await waitFor(() => expect(getByTestId('client-to').props.value).toBe('01012345678'));
  fireEvent.press(getByTestId('client-make'));
  expect(onSubmit).toHaveBeenCalledWith('01012345678');
});

test('cancelling the picker leaves the number that was already there', async () => {
  picker.mockResolvedValueOnce({ name: 'Test Client', phone: '01012345678' }).mockResolvedValueOnce(null);
  const { getByTestId, queryByTestId } = await renderModal();
  await tap(getByTestId, 'client-pick-contact');
  await waitFor(() => expect(getByTestId('client-to').props.value).toBe('01012345678'));
  await tap(getByTestId, 'client-pick-contact');
  expect(picker).toHaveBeenCalledTimes(2);
  expect(getByTestId('client-to').props.value).toBe('01012345678');
  expect(queryByTestId('client-contact-error')).toBeNull();
});

test('a picker error shows a message and keeps the field', async () => {
  picker.mockRejectedValueOnce(new Error('no_picker'));
  const { getByTestId, findByTestId } = await renderModal();
  await tap(getByTestId, 'client-pick-contact');
  expect(await findByTestId('client-contact-error')).toBeTruthy();
  expect(getByTestId('client-to').props.value).toBe('');
});

test('a headline shows only when given (first unit prompt)', async () => {
  const { queryByTestId, getByText, rerender } = await render(<ClientLinkModal visible busy={false} error={null} onSubmit={jest.fn()} onCancel={jest.fn()} />);
  expect(queryByTestId('client-headline')).toBeNull();
  await rerender(<ClientLinkModal headline="Preview and send the client link" visible busy={false} error={null} onSubmit={jest.fn()} onCancel={jest.fn()} />);
  expect(getByText('Preview and send the client link')).toBeTruthy();
});
