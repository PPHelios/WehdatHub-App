import React, { useEffect, useState } from 'react';
import { I18nManager, Image, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { cancelAnimation, type SharedValue, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

export interface Photo { id: string; url: string }

function wrap(value: number, count: number) {
  'worklet';
  return ((value % count) + count) % count;
}

const near = (a: number, b: number, count: number) => Math.min(wrap(a - b, count), wrap(b - a, count)) <= 1;

function Slide({ slot, count, page, width, direction, active, children }: {
  slot: number; count: number; page: SharedValue<number>; width: number;
  direction: number; active: boolean; children: React.ReactNode;
}) {
  const position = useAnimatedStyle(() => {
    // A slide changes sides only when it is entirely outside the viewport.
    const distance = wrap(slot - page.value + count / 2, count) - count / 2;
    return { transform: [{ translateX: direction * distance * width }] };
  });
  return (
    <Animated.View
      pointerEvents={active ? 'auto' : 'none'}
      accessibilityElementsHidden={!active}
      importantForAccessibility={active ? 'auto' : 'no-hide-descendants'}
      style={[styles.slide, position]}
    >
      {children}
    </Animated.View>
  );
}

/** Photos side by side that follow the finger and go round at the ends. A change of `index` from outside (a small picture) jumps there. */
export function PhotoPager({ photos, index, onChange, renderPhoto, heightForWidth, testID, maxWidth, swipeEnabled = true }: {
  photos: Photo[];
  index: number;
  onChange: (index: number) => void;
  renderPhoto: (photo: Photo, width: number, index: number, active: boolean) => React.ReactElement;
  heightForWidth: (width: number) => number;
  testID: string;
  maxWidth?: number;
  swipeEnabled?: boolean;
}) {
  const dims = useWindowDimensions();
  const initialWidth = maxWidth ? Math.min(dims.width || 390, maxWidth) : (dims.width || 390);
  const [width, setWidth] = useState(initialWidth);
  const count = photos.length;
  const page = useSharedValue(index);
  const start = useSharedValue(index);
  const settled = useSharedValue(index);
  const direction = I18nManager.isRTL ? -1 : 1;
  // With two photos the same neighbour is needed on both sides of the viewport.
  const slots = count === 2 ? [...photos, ...photos] : photos;
  const [activeSlot, setActiveSlot] = useState(index);

  useEffect(() => {
    if (count < 2) return;
    for (const d of [-1, 1]) Promise.resolve(Image.prefetch(photos[wrap(index + d, count)].url)).catch(() => undefined);
  }, [index, count, photos]);

  useEffect(() => {
    if (wrap(activeSlot, count) === index) return;
    cancelAnimation(page);
    page.value = index;
    settled.value = index;
    setActiveSlot(index);
  }, [index]); // eslint-disable-line react-hooks/exhaustive-deps -- only a new `index` moves the pager; its own swipes set both together

  const showSlot = (slot: number) => {
    setActiveSlot(slot);
    onChange(wrap(slot, count));
  };
  const pan = Gesture.Pan()
    .withTestId(`${testID}-swipe`)
    .enabled(count > 1 && swipeEnabled && width > 0)
    .maxPointers(1)
    .activeOffsetX([-12, 12])
    .failOffsetY([-12, 12])
    .onStart(() => {
      cancelAnimation(page);
      start.value = page.value;
    })
    .onUpdate(({ translationX }) => {
      page.value = Math.max(settled.value - 1, Math.min(settled.value + 1, start.value - direction * translationX / width));
    })
    .onEnd(({ translationX, velocityX }, success) => {
      const move = success && (Math.abs(translationX) >= width / 4 || Math.abs(velocityX) >= 600);
      const swipe = Math.abs(translationX) >= width / 4 ? translationX : velocityX;
      const next = settled.value + (move ? -direction * Math.sign(swipe) : 0);
      page.value = withTiming(next, { duration: 220 }, (finished) => {
        if (!finished) return;
        settled.value = next;
        scheduleOnRN(showSlot, wrap(next, slots.length));
      });
    });

  return (
    <View testID={`${testID}-layout`} style={[styles.pager, { maxWidth }]} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      <GestureDetector gesture={pan}>
        <View testID={testID} style={[styles.viewport, { height: heightForWidth(width) }]}>
          {slots.map((photo, slot) => (
            <Slide key={`${photo.id}-${slot}`} slot={slot} count={slots.length} page={page} width={width} direction={direction} active={slot === activeSlot}>
              {/* Only the open photo and the ones beside it are drawn: a unit can have 60. */}
              {near(slot, activeSlot, slots.length) ? renderPhoto(photo, width, slot % count, slot === activeSlot) : null}
            </Slide>
          ))}
        </View>
      </GestureDetector>
    </View>
  );
}

const styles = StyleSheet.create({
  pager: { width: '100%' },
  viewport: { overflow: 'hidden' },
  slide: StyleSheet.absoluteFill,
});
