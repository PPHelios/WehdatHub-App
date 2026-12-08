import React from 'react';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ApiClientError, type ApiBroker, type AssistantQueryResponse } from '@wehdathub/shared';
import { api } from '../src/api';
import { useAuth } from '../src/auth';
import { useAssistantThread } from '../src/assistant/useAssistantThread';

jest.mock('../src/api', () => ({ api: { assistantQuery: jest.fn(), search: jest.fn(), ask: jest.fn(), searchCredits: jest.fn(), assistantFeedback: jest.fn(), voiceToText: jest.fn(), assistantCancel: jest.fn() } }));
const mocked = api as unknown as Record<'assistantQuery' | 'search' | 'ask' | 'assistantFeedback' | 'voiceToText' | 'assistantCancel', jest.Mock>;
const KEY = 'wehdathub.thread.v1:b1';

const unit = (id: string) => ({ id, code: id } as never);
const units = (ids: string[], total = 50) => ({ status: 'ok', source: 'parser', total, items: ids.map(unit) });
const answer = (over: Partial<AssistantQueryResponse> = {}): AssistantQueryResponse => ({ intent: 'unit_search', headline: 'h', cards: [], aiUsed: false, units: units(['u1', 'u2']) as never, ...over });
const deferred = <T,>() => { let resolve!: (v: T) => void; let reject!: (e: unknown) => void; const promise = new Promise<T>((a, b) => { resolve = a; reject = b; }); return { promise, resolve, reject }; };
const notFound = () => new ApiClientError(404, 'NOT_FOUND');

const setup = async (brokerId: string | null = 'b1') => {
  const onIntent = jest.fn();
  const onRemember = jest.fn();
  const wrapper = ({ children }: { children: React.ReactNode }) => <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>;
  const hook = await renderHook(() => useAssistantThread({ brokerId, lang: 'en', onIntent, onRemember }), { wrapper });
  return { ...hook, onIntent, onRemember };
};
const ask = (h: Awaited<ReturnType<typeof setup>>, q: string) => act(async () => { h.result.current.send(q, { source: 'text', mode: 'resale' }); });

beforeEach(async () => {
  await AsyncStorage.clear();
  jest.clearAllMocks();
  mocked.search.mockResolvedValue(units(['s1']));
  mocked.assistantFeedback.mockResolvedValue(undefined);
  useAuth.setState({ broker: { id: 'b1', lang: 'en' } as ApiBroker });
});

test('retry of a failed turn asks the same question again on the same turn', async () => {
  mocked.assistantQuery.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(answer());
  const h = await setup();
  await ask(h, 'villa in zayed');
  await waitFor(() => expect(h.result.current.turns[0]?.status).toBe('error'));
  const id = h.result.current.turns[0].id;
  await act(async () => { h.result.current.retry(id); });
  await waitFor(() => expect(h.result.current.turns[0].status).toBe('done'));
  expect(h.result.current.turns).toHaveLength(1);
  expect(h.result.current.turns[0]).toMatchObject({ id, question: 'villa in zayed', error: undefined });
  expect(mocked.assistantQuery.mock.calls.map((c) => c[0].q)).toEqual(['villa in zayed', 'villa in zayed']);
  expect(mocked.assistantQuery.mock.calls[0][0].actionId).toEqual(expect.any(String));
  expect(mocked.assistantQuery.mock.calls[1][0].actionId).toBe(mocked.assistantQuery.mock.calls[0][0].actionId);
});

test('a released text reservation retries once with a new action ID', async () => {
  mocked.assistantQuery.mockRejectedValueOnce(new ApiClientError(408, 'action_released')).mockResolvedValueOnce(answer());
  const h = await setup();
  await ask(h, 'villa');
  await waitFor(() => expect(h.result.current.turns[0]?.status).toBe('done'));
  expect(mocked.assistantQuery).toHaveBeenCalledTimes(2);
  expect(mocked.assistantQuery.mock.calls[1][0].actionId).not.toBe(mocked.assistantQuery.mock.calls[0][0].actionId);
});

test('a server 404 never reroutes a question to separately billed unit search', async () => {
  const first = deferred<AssistantQueryResponse>();
  mocked.assistantQuery.mockReturnValueOnce(first.promise).mockResolvedValueOnce(answer());
  const h = await setup();
  await ask(h, 'old question');
  await ask(h, 'new question');
  await act(async () => { first.reject(notFound()); });
  await waitFor(() => expect(h.result.current.turns[0].status).toBe('error'));
  expect(mocked.search).not.toHaveBeenCalledWith('old question', expect.anything());
  mocked.assistantQuery.mockResolvedValueOnce(answer());
  await act(async () => { h.result.current.retry(h.result.current.turns[0].id); });
  await waitFor(() => expect(h.result.current.turns[0].status).toBe('done'));
  expect(mocked.search).not.toHaveBeenCalled();
});

test('an unfamiliar auto question reaches the shared interpreter', async () => {
  mocked.assistantQuery.mockResolvedValueOnce(answer({ intent: 'crm_leads' }));
  const h = await setup();
  const q = 'متبعات متأخرة عندى؟';
  await act(async () => { h.result.current.send(q, { source: 'text', mode: 'auto' }); });
  expect(mocked.assistantQuery).toHaveBeenCalledWith(expect.objectContaining({ q, mode: 'auto' }));
  expect(mocked.search).not.toHaveBeenCalled();
});

test('an edited voice transcript keeps the original helper reservation and waits for approval', async () => {
  mocked.voiceToText.mockResolvedValueOnce({ q: 'lead status' });
  mocked.assistantQuery.mockResolvedValueOnce(answer({ intent: 'crm_leads' }));
  const h = await setup();
  await act(async () => {
    expect(await h.result.current.transcribe({ uri: 'file:///search.m4a', name: 'search.m4a', type: 'audio/m4a' }, 'auto')).toEqual({ text: 'lead status', confirm: true });
  });
  const actionId = mocked.voiceToText.mock.calls[0][1];
  expect(actionId).toEqual(expect.any(String));
  expect(mocked.assistantQuery).not.toHaveBeenCalled();
  await act(async () => { h.result.current.send('my lead status', { source: 'voice', mode: 'auto' }); });
  expect(mocked.assistantQuery).toHaveBeenCalledWith(expect.objectContaining({ q: 'my lead status', actionId, channel: 'voice' }));
});

test('a response that lands after a reset is dropped', async () => {
  const slow = deferred<AssistantQueryResponse>();
  mocked.assistantQuery.mockReturnValueOnce(slow.promise);
  const h = await setup();
  await ask(h, 'villa');
  await act(async () => { h.result.current.reset(); });
  await act(async () => { slow.resolve(answer()); });
  expect(h.result.current.turns).toEqual([]);
});

describe('See all paging', () => {
  const openList = async () => {
    mocked.assistantQuery.mockResolvedValueOnce(answer());
    const h = await setup();
    await ask(h, 'villa');
    await waitFor(() => expect(h.result.current.turns[0].status).toBe('done'));
    await act(async () => { h.result.current.openFull(h.result.current.turns[0]); });
    expect(h.result.current.full?.done).toBe(false);
    return h;
  };

  test('a second loadMore while one is in flight is ignored and the page is added once', async () => {
    const h = await openList();
    const page = deferred<unknown>();
    mocked.search.mockReturnValueOnce(page.promise);
    // onEndReached can fire twice in one frame, before React re-renders.
    await act(async () => { const { loadMore } = h.result.current; loadMore(); loadMore(); });
    expect(mocked.search).toHaveBeenCalledTimes(1);
    expect(mocked.search).toHaveBeenCalledWith('villa', expect.objectContaining({ offset: 2 }));
    await act(async () => { page.resolve(units(['u3', 'u4'])); });
    await waitFor(() => expect(h.result.current.full?.loadingMore).toBe(false));
    expect(h.result.current.full?.extra.map((u) => u.id)).toEqual(['u3', 'u4']);
  });

  test('repeated rows are not added twice and a page with nothing new ends the list', async () => {
    const h = await openList();
    mocked.search.mockResolvedValueOnce(units(['u2', 'u3']));
    await act(async () => { await h.result.current.loadMore(); });
    expect(h.result.current.full?.extra.map((u) => u.id)).toEqual(['u3']);
    mocked.search.mockResolvedValueOnce(units(['u3']));
    await act(async () => { await h.result.current.loadMore(); });
    expect(h.result.current.full?.done).toBe(true);
    await act(async () => { await h.result.current.loadMore(); });
    expect(mocked.search).toHaveBeenCalledTimes(2);
  });

  test('a failed next page keeps the list open and can be tried again', async () => {
    const h = await openList();
    mocked.search.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(units(['u3']));
    await act(async () => { await h.result.current.loadMore(); });
    expect(h.result.current.full).toMatchObject({ done: false, loadingMore: false, moreError: expect.any(String) });
    await act(async () => { await h.result.current.loadMore(); });
    expect(h.result.current.full?.moreError).toBeNull();
    expect(h.result.current.full?.extra.map((u) => u.id)).toEqual(['u3']);
  });

  test('a page that lands after a reset is dropped', async () => {
    const h = await openList();
    const page = deferred<unknown>();
    mocked.search.mockReturnValueOnce(page.promise);
    await act(async () => { h.result.current.loadMore(); });
    await act(async () => { h.result.current.reset(); });
    await act(async () => { page.resolve(units(['u3'])); });
    expect(h.result.current.full).toBeNull();
  });

  test('a slow status response cannot replace a newer status page', async () => {
    const h = await openList();
    const sold = deferred<unknown>();
    mocked.search.mockReturnValueOnce(sold.promise).mockResolvedValueOnce(units(['archived']));
    await act(async () => { h.result.current.setFullStatus('sold'); });
    await act(async () => { h.result.current.setFullStatus('archived'); });
    await act(async () => { sold.resolve(units(['sold'])); });
    expect(h.result.current.full?.params.status).toBe('archived');
    expect(h.result.current.full?.data?.items.map((u) => u.id)).toEqual(['archived']);
  });
});

describe('saved thread', () => {
  const textAnswer = (text: string) => answer({ units: undefined, cards: [{ kind: 'text_answer', answer: text } as never] });
  const freshId = `${Date.now().toString(36)}-1`;
  const saved = JSON.stringify([{ id: freshId, question: 'saved q', source: 'text', status: 'done', response: textAnswer('a') }]);

  test('restores what was saved', async () => {
    await AsyncStorage.setItem(KEY, saved);
    const h = await setup();
    await waitFor(() => expect(h.result.current.turns.map((x) => x.id)).toEqual([freshId]));
  });

  test('answers saved more than 12 hours ago are not restored', async () => {
    const staleId = `${(Date.now() - 13 * 3_600_000).toString(36)}-1`;
    await AsyncStorage.setItem(KEY, JSON.stringify([{ id: staleId, question: 'old q', source: 'text', status: 'done', response: textAnswer('a') }]));
    const h = await setup();
    await waitFor(() => expect(AsyncStorage.getItem).toHaveBeenCalled());
    expect(h.result.current.turns).toEqual([]);
  });

  test('a restore that lands late does not overwrite a newer question', async () => {
    const read = deferred<string | null>();
    jest.spyOn(AsyncStorage, 'getItem').mockReturnValueOnce(read.promise);
    mocked.assistantQuery.mockResolvedValueOnce(answer());
    const h = await setup();
    await ask(h, 'fresh');
    await waitFor(() => expect(h.result.current.turns[0]?.status).toBe('done'));
    await act(async () => { read.resolve(saved); });
    expect(h.result.current.turns.map((x) => x.question)).toEqual(['fresh']);
  });

  test('only inventory answers are saved; lead answers never reach the phone', async () => {
    mocked.assistantQuery.mockResolvedValueOnce(textAnswer('ok')).mockResolvedValueOnce({ ...textAnswer('Ahmed 0100'), intent: 'lead_lookup' });
    const h = await setup();
    await waitFor(() => expect(AsyncStorage.getItem).toHaveBeenCalled());
    await ask(h, 'zayed');
    await ask(h, 'ahmed lead');
    await waitFor(() => expect(h.result.current.turns.every((x) => x.status === 'done')).toBe(true));
    await waitFor(() => expect(AsyncStorage.setItem).toHaveBeenCalled());
    const stored = JSON.parse(String((AsyncStorage.setItem as jest.Mock).mock.calls.at(-1)![1]));
    expect(stored.map((x: { question: string }) => x.question)).toEqual(['zayed']);
    expect(JSON.stringify(stored)).not.toContain('Ahmed');
  });

  test('signing out removes the saved thread', async () => {
    const store = AsyncStorage as unknown as Record<string, unknown>;
    store.getAllKeys = jest.fn(async () => [KEY, 'other']);
    store.removeMany = jest.fn(async () => undefined);
    await useAuth.getState().signOut();
    expect(store.removeMany).toHaveBeenCalledWith([KEY]);
  });
});

test('a thumbs-down is sent once with the reason and marks the turn rated', async () => {
  mocked.assistantQuery.mockResolvedValueOnce(answer({ modeUsed: 'resale' }));
  const h = await setup();
  await ask(h, 'villa');
  await waitFor(() => expect(h.result.current.turns[0].status).toBe('done'));
  const id = h.result.current.turns[0].id;
  await act(async () => { h.result.current.rate(id, 'wrong'); });
  await act(async () => { h.result.current.rate(id, 'other'); });
  expect(h.result.current.turns[0].rated).toBe(true);
  expect(mocked.assistantFeedback).toHaveBeenCalledTimes(1);
  expect(mocked.assistantFeedback).toHaveBeenCalledWith({ q: 'villa', lang: 'en', intent: 'unit_search', route: 'resale', verdict: 'down', reason: 'wrong' });
});

test('a client chooser answer that leads to a broker chooser: the broker tap is sent on the same turn', async () => {
  const clientChoices = [{ id: 'lead-1', label: 'هبة سالم · جديد · L-0101' }, { id: 'lead-2', label: 'هبة سالم · مهتم · L-0102' }];
  const brokerChoices = [{ id: 'lead-1|helper-broker:sara', label: 'Sara · Dina', role: 'broker', avatarUrl: null }];
  mocked.assistantQuery
    .mockResolvedValueOnce(answer({ intent: 'lead_command', choices: clientChoices, awaitingSelection: true } as never))
    .mockResolvedValueOnce(answer({ intent: 'helper_broker_choice', choices: brokerChoices, awaitingSelection: true } as never))
    .mockResolvedValueOnce(answer({ intent: 'lead_command', preview: { kind: 'helper_assign' }, confirmPayload: { kind: 'helper_assign' } } as never));
  const h = await setup();
  await ask(h, 'انقل هبه ل هانا');
  await waitFor(() => expect(h.result.current.turns[0].response?.choices).toHaveLength(2));
  const turnId = h.result.current.turns[0].id;

  await act(async () => { h.result.current.select(turnId, 'lead-1'); });
  await waitFor(() => expect(h.result.current.turns[0].response?.choices?.[0]?.id).toBe('lead-1|helper-broker:sara'));

  await act(async () => { h.result.current.select(turnId, 'lead-1|helper-broker:sara'); });
  await waitFor(() => expect(mocked.assistantQuery).toHaveBeenCalledTimes(3));
  expect(mocked.assistantQuery.mock.calls.map((c) => c[0].selection)).toEqual([undefined, 'lead-1', 'lead-1|helper-broker:sara']);
  expect(new Set(mocked.assistantQuery.mock.calls.map((c) => c[0].actionId)).size).toBe(1);
});
