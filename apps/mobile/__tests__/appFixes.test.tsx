import React from 'react';
import { Text } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

/** Quick fixes: nothing is asked in a build without them, nothing is downloaded while the switch is off, and an urgent one waits for a safe moment. */
const ask = jest.fn();
const updater = { checkForUpdate: jest.fn(), reload: jest.fn(), getReleaseLabel: jest.fn((): number | null => null) };
const init = jest.fn(() => updater);
let back: (s: string) => void = () => undefined;

function load(on: boolean) {
  jest.resetModules();
  jest.doMock('../src/config', () => ({ API_BASE_URL: 'https://x.test', APP_VERSION: '1.0.0', APP_BUILD: '1', APP_FIXES: on }));
  jest.doMock('../src/api', () => ({ api: { appFixes: ask } }));
  jest.doMock('@hot-updater/react-native', () => ({ HotUpdater: { init } }));
  // The screen module set was reset: the listener is caught on the new one.
  jest.spyOn((require('react-native') as typeof import('react-native')).AppState, 'addEventListener').mockImplementation(((_e: string, fn: (s: string) => void) => { back = fn; return { remove: jest.fn() }; }) as never);
  return require('../src/appFixes') as typeof import('../src/appFixes');
}
const settle = () => act(async () => { await Promise.resolve(); await new Promise<void>((r) => { setImmediate(() => r()); }); });

beforeEach(() => jest.clearAllMocks());
afterEach(() => jest.restoreAllMocks());

test('a build without quick fixes asks nothing', async () => {
  load(false).startAppFixes(() => true);
  await settle();
  expect(init).not.toHaveBeenCalled();
  expect(ask).not.toHaveBeenCalled();
});

test('while the switch is off nothing is looked for or downloaded', async () => {
  ask.mockResolvedValue({ open: false });
  load(true).startAppFixes(() => true);
  await settle();
  expect(ask).toHaveBeenCalled();
  expect(updater.checkForUpdate).not.toHaveBeenCalled();
});

test('hotUpdater baseURL follows API_BASE_URL dynamically', () => {
  jest.resetModules();
  const cfg = { API_BASE_URL: 'https://main.test', APP_VERSION: '1.0.0', APP_BUILD: '1', APP_FIXES: true };
  jest.doMock('../src/config', () => cfg);
  jest.doMock('@hot-updater/react-native', () => ({ HotUpdater: { init } }));
  require('../src/hotUpdater');
  expect(init).toHaveBeenCalledTimes(1);
  const { baseURL } = (init.mock.calls[0] as unknown as [{ baseURL: unknown }])[0];
  expect(typeof baseURL).toBe('function');
  expect((baseURL as () => string)()).toBe('https://main.test/app-fixes');
  cfg.API_BASE_URL = 'https://staging.test';
  expect((baseURL as () => string)()).toBe('https://staging.test/app-fixes');
});

test('a fix is downloaded quietly and never restarts the app', async () => {
  const updateBundle = jest.fn().mockResolvedValue(true);
  ask.mockResolvedValue({ open: true });
  updater.checkForUpdate.mockResolvedValue({ updateBundle, shouldForceUpdate: false });
  load(true).startAppFixes(() => true);
  await settle();
  expect(updateBundle).toHaveBeenCalledTimes(1);
  back('active');
  await settle();
  expect(updater.reload).not.toHaveBeenCalled();
  expect(updateBundle).toHaveBeenCalledTimes(1); // not looked for again within the hour
});

test('an urgent fix opens when the app comes back, only while nothing could be lost', async () => {
  let rest = false;
  ask.mockResolvedValue({ open: true });
  updater.checkForUpdate.mockResolvedValue({ updateBundle: jest.fn().mockResolvedValue(true), shouldForceUpdate: true });
  load(true).startAppFixes(() => rest);
  await settle();
  back('active');
  expect(updater.reload).not.toHaveBeenCalled();
  rest = true;
  back('background');
  expect(updater.reload).not.toHaveBeenCalled();
  back('active');
  expect(updater.reload).toHaveBeenCalledTimes(1);
});

describe('a page that breaks', () => {
  const fix = { label: null as string | null };
  let CrashGuard: typeof import('../src/components/CrashGuard').CrashGuard;
  let broken = true;
  const Page = () => { if (broken) throw new Error('boom'); return <Text>ok</Text>; };
  beforeEach(() => {
    jest.resetModules();
    jest.doMock('react', () => React);
    jest.doMock('../src/errorReport', () => ({ reportError: jest.fn() }));
    jest.doMock('../src/hotUpdater', () => ({ fixLabel: () => fix.label }));
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    CrashGuard = require('../src/components/CrashGuard').CrashGuard;
    broken = true;
  });

  test('shows a message and opens again', async () => {
    fix.label = null;
    await render(<CrashGuard><Page /></CrashGuard>);
    expect(screen.getByTestId('crash-screen')).toBeTruthy();
    broken = false;
    await fireEvent.press(screen.getByRole('button'));
    expect(screen.getByText('ok')).toBeTruthy();
  });

  test('a fix that breaks before the app opened is let through, so the phone goes back', async () => {
    fix.label = 'v7';
    await expect((async () => render(<CrashGuard><Page /></CrashGuard>))()).rejects.toThrow('boom');
  });
});
