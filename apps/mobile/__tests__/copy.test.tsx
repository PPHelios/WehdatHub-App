import React from 'react';
import { Share } from 'react-native';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import Clipboard from '@react-native-clipboard/clipboard';
import { copy } from '../src/clipboard';
import { useAuth } from '../src/auth';
import { flushUsage } from '../src/usage';
import { useToastStore } from '../src/components/Toast';
import { PhoneText } from '../src/components/PhoneText';
import { Pill } from '../src/components/Pill';
import { StatRow } from '../src/components/StatRow';
import { ShareMessageModal } from '../src/components/ShareMessageModal';
import { api } from '../src/api';

jest.mock('../src/api', () => ({ api: { unitMessage: jest.fn() } }));

const setString = Clipboard.setString as jest.Mock;
const fetchMock = jest.fn(async () => ({ ok: true }));
const sentEvents = async () => {
  await flushUsage();
  const call = fetchMock.mock.calls.at(-1) as unknown as [string, { body: string }];
  return { raw: call[1].body, events: JSON.parse(call[1].body).events as { event: string; ok: boolean; meta: Record<string, unknown> }[] };
};

beforeEach(() => {
  jest.clearAllMocks();
  (globalThis as unknown as { fetch: unknown }).fetch = fetchMock;
  useAuth.setState({ token: 't', broker: null } as never);
  useToastStore.setState({ text: null, bad: false, n: 0 });
});

test('copy puts the text on the clipboard, says so and counts the kind without the text', async () => {
  await copy('A-1 · 9,000,000 EGP', 'share_text');
  expect(setString).toHaveBeenCalledWith('A-1 · 9,000,000 EGP');
  expect(useToastStore.getState()).toMatchObject({ text: 'اتنسخ', bad: false });
  const { raw, events } = await sentEvents();
  expect(events.map((e) => [e.event, e.ok, e.meta.kind])).toEqual([['copy', true, 'share_text']]);
  expect(raw).not.toContain('9,000,000');
});

test('a refused copy shows the failure toast', async () => {
  setString.mockImplementationOnce(() => { throw new Error('denied'); });
  await copy('x', 'phone');
  expect(useToastStore.getState()).toMatchObject({ text: 'النسخ ماشتغلش', bad: true });
});

test('a long press on a phone copies it; a masked number does not', async () => {
  await render(<><PhoneText testID="p" copyable value="+201012345678" /><PhoneText testID="m" copyable value="•••5678" /></>);
  await fireEvent(screen.getByTestId('p'), 'longPress');
  expect(setString).toHaveBeenCalledWith('+201012345678');
  expect(screen.getByTestId('m').props.onLongPress).toBeUndefined();
  const { events } = await sentEvents();
  expect(events[0].meta.kind).toBe('phone');
});

test('a long press on a code pill copies the code', async () => {
  await render(<Pill testID="unit-code" tone="primary" label="A-1" copy="unit_code" />);
  await fireEvent(screen.getByTestId('unit-code'), 'longPress');
  expect(setString).toHaveBeenCalledWith('A-1');
});

test('a payment row copies its value', async () => {
  await render(<StatRow testID="pay-instapay" label="InstaPay" value="wehdat@instapay" copy="payment" />);
  await fireEvent.press(screen.getByTestId('pay-instapay-copy'));
  expect(setString).toHaveBeenCalledWith('wehdat@instapay');
  expect(screen.getByTestId('pay-instapay-copy').props.accessibilityLabel).toBe('انسخ InstaPay');
});

test('the client message copies its edited text, and Send still sends it', async () => {
  (api.unitMessage as jest.Mock).mockResolvedValue({ message: 'A-1 · 9,000,000 EGP' });
  const share = jest.spyOn(Share, 'share');
  const onSend = jest.fn();
  await render(<ShareMessageModal visible code="A-1" startLang="ar" lang="ar" onSend={onSend} onCancel={jest.fn()} />);
  await waitFor(() => expect(screen.getByTestId('msg-text').props.value).toBe('A-1 · 9,000,000 EGP'));
  await fireEvent.changeText(screen.getByTestId('msg-text'), 'Edited message');
  await fireEvent.press(screen.getByTestId('msg-copy'));
  expect(setString).toHaveBeenCalledWith('Edited message');
  expect(share).not.toHaveBeenCalled();
  await act(async () => { fireEvent.press(screen.getByTestId('msg-send')); });
  expect(onSend).toHaveBeenCalledWith('Edited message', false);
});
