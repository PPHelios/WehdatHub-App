import React from 'react';
import { StyleSheet } from 'react-native';
import { act, render, screen } from '@testing-library/react-native';
import { Logo } from '../src/components/Logo';
import { Splash } from '../src/components/Splash';
import { moveTo, useSplash } from '../src/splash';

beforeEach(() => { jest.useFakeTimers(); useSplash.setState({ playing: true }); });
afterEach(() => { useSplash.setState({ playing: false }); jest.useRealTimers(); });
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
