import React from 'react';
import { StyleSheet } from 'react-native';
import { act, render, screen } from '@testing-library/react-native';
import { Logo } from '../src/components/Logo';
import { Splash } from '../src/components/Splash';
import { useAuth } from '../src/auth';
import { t } from '../src/i18n';
import { moveTo, useSplash } from '../src/splash';

// The frames follow the test's clock.
beforeEach(() => { jest.useFakeTimers(); jest.spyOn(globalThis, 'requestAnimationFrame').mockImplementation((go: (t: number) => void) => setTimeout(() => go(0), 16) as unknown as number); useSplash.setState({ playing: true }); });
afterEach(() => { useSplash.setState({ playing: false }); jest.restoreAllMocks(); jest.useRealTimers(); });
const wait = (ms: number) => act(async () => { await jest.advanceTimersByTimeAsync(ms); });

test('the move puts the big logo exactly on the small one, whichever side it is on', () => {
  const from = { x: 100, y: 300, width: 200, height: 100 };
  expect(moveTo(from, { x: 10, y: 20, width: 40, height: 20 }, 'height')).toEqual({ x: -170, y: -320, scale: 0.2 });
  expect(moveTo(from, { x: 350, y: 20, width: 40, height: 20 }, 'width')).toEqual({ x: 170, y: -320, scale: 0.2 });
});

test('the page logo stays hidden while the opening plays, and shows after it', async () => {
  await render(<Logo bar landing />);
  const shown = () => StyleSheet.flatten(screen.getByTestId('logo', { includeHiddenElements: true }).props.style).opacity;
  expect(shown()).toBe(0);
  await act(async () => { useSplash.setState({ playing: false }); });
  expect(shown()).toBeUndefined();
});

test.each([
  ['the app is locked or too old', true, () => true],
  ['a notification opened another page', false, () => false],
  ['the first page has no logo to land on', false, () => true],
] as [string, boolean, () => boolean][])('it fades away when %s', async (_why, blocked, page) => {
  await render(<Splash blocked={blocked} onSpotScreen={page} />);
  expect(screen.getByTestId('splash')).toBeTruthy();
  await wait(2000);
  expect(screen.queryByTestId('splash')).toBeNull();
});

test('it never keeps the app covered: a page that does not come is shown as it is after a few seconds', async () => {
  await render(<Splash blocked={false} onSpotScreen={() => undefined} />);
  await wait(4000);
  expect(screen.getByTestId('splash')).toBeTruthy();
  await wait(3000);
  expect(screen.queryByTestId('splash')).toBeNull();
});

test('the name waits for the saved language, so it never changes while it shows', async () => {
  useAuth.setState({ status: 'loading' });
  await render(<Splash blocked={false} onSpotScreen={() => undefined} />);
  await wait(1000);
  expect(screen.queryByText(t('ar', 'brandWord'), { includeHiddenElements: true })).toBeNull();
  await act(async () => { useAuth.setState({ status: 'signedOut', broker: null }); });
  expect(screen.getByText(t('ar', 'brandWord'), { includeHiddenElements: true })).toBeTruthy();
});
