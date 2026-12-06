import React from 'react';
import { I18nManager } from 'react-native';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { State } from 'react-native-gesture-handler';
import { fireGestureHandler, getByGestureTestId } from 'react-native-gesture-handler/jest-utils';
import { PhotoGallery } from '../src/components/PhotoGallery';

const photos = Array.from({ length: 15 }, (_, i) => ({ id: String(i), url: `https://x/${i}.jpg` }));
const width = 320;

async function layout(id: string) {
  await fireEvent(screen.getByTestId(`${id}-layout`), 'layout', { nativeEvent: { layout: { width } } });
}

async function swipe(id: string, by: number) {
  const translationX = by * (I18nManager.isRTL ? 1 : -1) * width / 2;
  await act(async () => {
    fireGestureHandler(getByGestureTestId(`${id}-swipe`), [
      { state: State.BEGAN, translationX: 0, velocityX: 0 },
      { state: State.ACTIVE, translationX, velocityX: 0 },
      { state: State.END, translationX, velocityX: 0 },
    ]);
  });
}

afterEach(() => jest.restoreAllMocks());

test('opens the tapped photo full screen and closes the viewer', async () => {
  await render(<PhotoGallery photos={photos} closeLabel="Close" />);
  await layout('gallery');
  await swipe('gallery', 1);
  await fireEvent.press(await screen.findByTestId('photo-1'));
  await layout('gallery-full');
  expect(screen.getAllByText('2 / 15')).toHaveLength(2);
  await fireEvent.press(screen.getByTestId('photo-close'));
  expect(screen.queryByTestId('gallery-full')).toBeNull();
});

test.each([false, true])('wraps in both directions inline and fullscreen (RTL=%s)', async (rtl) => {
  jest.replaceProperty(I18nManager, 'isRTL', rtl);
  await render(<PhotoGallery photos={photos} closeLabel="Close" />);
  await layout('gallery');
  for (const id of ['gallery', 'gallery-full']) {
    if (id === 'gallery-full') {
      await fireEvent.press(screen.getByTestId('photo-0'));
      await layout(id);
    }
    await swipe(id, -1);
    expect(await screen.findByText('15 / 15')).toBeTruthy();
    await swipe(id, 1);
    await waitFor(() => expect(screen.getAllByText('1 / 15')).toHaveLength(id === 'gallery' ? 1 : 2));
  }
});

test('two photos have a neighbour on either side', async () => {
  await render(<PhotoGallery photos={photos.slice(0, 2)} closeLabel="Close" />);
  await layout('gallery');
  await swipe('gallery', -1);
  expect(await screen.findByTestId('photo-1')).toBeTruthy();
  await swipe('gallery', -1);
  expect(await screen.findByTestId('photo-0')).toBeTruthy();
});

test('one photo opens without enabling paging', async () => {
  await render(<PhotoGallery photos={photos.slice(0, 1)} closeLabel="Close" />);
  await layout('gallery');
  expect(getByGestureTestId('gallery-swipe').config.enabled).toBe(false);
  await fireEvent.press(screen.getByTestId('photo-0'));
  await layout('gallery-full');
  expect(getByGestureTestId('gallery-full-swipe').config.enabled).toBe(false);
});

test('renders nothing without photos', async () => {
  await render(<PhotoGallery photos={[]} closeLabel="Close" />);
  expect(screen.queryByTestId('gallery-layout')).toBeNull();
});
