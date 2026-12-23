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
    expect((await screen.findAllByText('15 / 15')).length).toBe(id === 'gallery' ? 1 : 2);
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

async function openFull() {
  await render(<PhotoGallery photos={photos} closeLabel="Close" />);
  await layout('gallery');
  await fireEvent.press(screen.getByTestId('photo-0'));
  await layout('gallery-full');
}
const gesture = (id: string, events: object[]) => act(async () => { fireGestureHandler(getByGestureTestId(id), events as never); });

test('a small picture jumps to its photo, here and on the page behind', async () => {
  await openFull();
  await fireEvent.press(screen.getByTestId('gallery-thumb-3'));
  await waitFor(() => expect(screen.getAllByText('4 / 15')).toHaveLength(2));
});

test('a pinch zooms on both systems: the page then stays put, and a pinch back frees it', async () => {
  await openFull();
  const pinch = (scale: number) => gesture('gallery-pinch', [
    { state: State.BEGAN, scale: 1, focalX: 160, focalY: 300 },
    { state: State.ACTIVE, scale: 1, focalX: 160, focalY: 300 },
    { state: State.ACTIVE, scale, focalX: 160, focalY: 300 },
    { state: State.END, scale, focalX: 160, focalY: 300 },
  ]);
  await pinch(3);
  await waitFor(() => expect(getByGestureTestId('gallery-full-swipe').config.enabled).toBe(false));
  expect(screen.queryByTestId('gallery-thumbs')).toBeNull();
  await pinch(0.2);
  await waitFor(() => expect(getByGestureTestId('gallery-full-swipe').config.enabled).toBe(true));
});

test('pulling the photo down closes it, a small pull does not', async () => {
  await openFull();
  const pull = (translationY: number) => gesture('gallery-pull', [
    { state: State.BEGAN, translationY: 0, velocityY: 0 },
    { state: State.ACTIVE, translationY, velocityY: 0 },
    { state: State.END, translationY, velocityY: 0 },
  ]);
  await pull(40);
  expect(screen.getByTestId('gallery-full')).toBeTruthy();
  await pull(200);
  await waitFor(() => expect(screen.queryByTestId('gallery-full')).toBeNull());
});
