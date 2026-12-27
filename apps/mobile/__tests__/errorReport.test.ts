const mockReport = jest.fn((_body: unknown) => Promise.resolve());
const mockState = { status: 'signedOut' as 'loading' | 'signedOut' | 'signedIn', token: null as string | null };

jest.mock('../src/api', () => ({ api: { reportClientError: (body: unknown) => mockReport(body) } }));
jest.mock('../src/auth', () => ({ useAuth: { getState: () => mockState } }));
jest.mock('../src/hotUpdater', () => ({ fixLabel: () => 'v3' }));

import { installErrorReporting, reportError } from '../src/errorReport';

beforeEach(() => {
  mockReport.mockClear();
  mockState.status = 'signedOut';
  mockState.token = null;
});

test('does not send client error reports when signed out or without a token', () => {
  reportError(new Error('pre-login boom'), 'login');
  expect(mockReport).not.toHaveBeenCalled();

  mockState.status = 'signedIn';
  mockState.token = null;
  reportError(new Error('pre-login boom'), 'login');
  expect(mockReport).not.toHaveBeenCalled();
});

test('sends error reports once signed in and deduplicates consecutive repeats', () => {
  mockState.status = 'signedIn';
  mockState.token = 'tok-123';
  reportError(new Error('pre-login boom'), 'login');
  reportError(new Error('pre-login boom'), 'login');
  expect(mockReport).toHaveBeenCalledTimes(1);
  expect(mockReport).toHaveBeenCalledWith(expect.objectContaining({
    message: 'pre-login boom',
    screen: 'login',
  }));
});

test('installErrorReporting returns a cleanup function that restores the previous handler', () => {
  const prev = jest.fn();
  let current: (e: Error, fatal?: boolean) => void = prev;
  const g = globalThis as { ErrorUtils?: { getGlobalHandler(): (e: Error, fatal?: boolean) => void; setGlobalHandler(h: (e: Error, fatal?: boolean) => void): void } };
  const orig = g.ErrorUtils;
  g.ErrorUtils = {
    getGlobalHandler: () => current,
    setGlobalHandler: (h) => { current = h; },
  };
  try {
    const cleanup = installErrorReporting();
    expect(current).not.toBe(prev);
    cleanup?.();
    expect(current).toBe(prev);
  } finally {
    g.ErrorUtils = orig;
  }
});
