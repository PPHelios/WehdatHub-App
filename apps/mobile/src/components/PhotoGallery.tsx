import React, { useEffect, useRef, useState } from 'react';
import { I18nManager, Image, Modal, Platform, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { cancelAnimation, type SharedValue, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { AppText as Text } from './AppText';
import { MAX_WIDTH } from '../layout';
import { spacing, useTheme } from '../theme';

interface Photo { id: string; url: string }

function wrap(value: number, count: number) {
  'worklet';
  return ((value % count) + count) % count;
}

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

function PhotoPager({ photos, index, onChange, renderPhoto, heightForWidth, testID, maxWidth, swipeEnabled = true }: {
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
              {renderPhoto(photo, width, slot % count, slot === activeSlot)}
            </Slide>
          ))}
        </View>
      </GestureDetector>
    </View>
  );
}

export function PhotoGallery({ photos, closeLabel, hero = false }: { photos: Photo[]; closeLabel: string; hero?: boolean }) {
  const [index, setIndex] = useState(0);
  const [full, setFull] = useState<number | null>(null);
  const { colors } = useTheme();
  if (!photos.length) return null;
  return (
    <View>
      <PhotoPager
        photos={photos}
        index={index}
        onChange={setIndex}
        maxWidth={MAX_WIDTH}
        testID="gallery"
        heightForWidth={(width) => Math.round(width * (hero ? 0.76 : 0.72))}
        renderPhoto={(photo, width, photoIndex, active) => (
          <Pressable accessibilityRole="imagebutton" testID={active ? `photo-${photoIndex}` : undefined} onPress={() => setFull(photoIndex)}>
            <Image source={{ uri: photo.url }} style={{ width, height: Math.round(width * (hero ? 0.76 : 0.72)) }} resizeMode="cover" resizeMethod="resize" fadeDuration={0} />
          </Pressable>
        )}
      />
      <Text variant="bodySm" weight="bold" style={[styles.count, { color: colors.onMedia }, hero && styles.heroCount]}>{index + 1} / {photos.length}</Text>
      {photos.length > 1 ? (
        <View style={[styles.dots, hero && styles.heroDots]}>
          {photos.slice(0, 12).map((p, i) => <View key={p.id} style={[styles.dot, i === Math.min(index, 11) && [styles.dotOn, { backgroundColor: colors.onMedia }]]} />)}
        </View>
      ) : null}
      <Modal visible={full !== null} animationType="fade" onRequestClose={() => setFull(null)} statusBarTranslucent>
        {full !== null ? <GestureHandlerRootView style={styles.full}><FullScreen photos={photos} start={full} onClose={() => setFull(null)} closeLabel={closeLabel} /></GestureHandlerRootView> : null}
      </Modal>
    </View>
  );
}

function FullScreen({ photos, start, onClose, closeLabel }: { photos: Photo[]; start: number; onClose: () => void; closeLabel: string }) {
  const { height } = useWindowDimensions();
  const [at, setAt] = useState(start);
  const [zooming, setZooming] = useState(false);
  const { colors } = useTheme();
  return (
    <View style={[styles.full, { backgroundColor: colors.mediaBlack }]}>
      <PhotoPager
        photos={photos}
        index={at}
        onChange={setAt}
        testID="gallery-full"
        heightForWidth={() => height}
        swipeEnabled={!zooming}
        renderPhoto={(photo, width, _, active) => <ZoomPhoto url={photo.url} width={width} height={height} onZoomChange={active ? setZooming : undefined} />}
      />
      <Text variant="body" weight="bold" style={[styles.fullCount, { color: colors.onMedia }]}>{at + 1} / {photos.length}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel={closeLabel} testID="photo-close" onPress={onClose} style={styles.close}>
        <Text variant="heading" style={{ color: colors.onMedia }}>✕</Text>
      </Pressable>
    </View>
  );
}

/** Pinch to zoom on iPhone/iPad; a double tap zooms in and out on both systems. */
function ZoomPhoto({ url, width, height, onZoomChange }: { url: string; width: number; height: number; onZoomChange?: (zooming: boolean) => void }) {
  const [zoomed, setZoomed] = useState(false);
  const [pinched, setPinched] = useState(false);
  const last = useRef(0);
  useEffect(() => { onZoomChange?.(zoomed || pinched); }, [onZoomChange, zoomed, pinched]);
  const onTap = () => {
    const now = Date.now();
    if (now - last.current < 300) setZoomed((z) => !z);
    last.current = now;
  };
  const w = zoomed ? width * 2 : width;
  const h = zoomed ? height * 2 : height;
  const photo = (
    <Pressable onPress={onTap}>
      <Image source={{ uri: url }} style={{ width: w, height: h }} resizeMode="contain" fadeDuration={0} />
    </Pressable>
  );
  // Android's nested scroll views can intercept the pager pan even when disabled.
  if (Platform.OS === 'android' && !zoomed) return photo;
  return (
    <ScrollView
      style={{ width, height }}
      scrollEnabled={zoomed || pinched}
      maximumZoomScale={4}
      minimumZoomScale={1}
      onScroll={(e) => setPinched((e.nativeEvent.zoomScale ?? 1) > 1)}
      scrollEventThrottle={16}
      centerContent
      bouncesZoom
      showsHorizontalScrollIndicator={false}
      showsVerticalScrollIndicator={false}
    >
      <ScrollView horizontal scrollEnabled={zoomed} nestedScrollEnabled showsHorizontalScrollIndicator={false} contentContainerStyle={{ width: w, height: h }}>
        {photo}
      </ScrollView>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  pager: { width: '100%' },
  viewport: { overflow: 'hidden' },
  slide: StyleSheet.absoluteFill,
  count: { position: 'absolute', top: spacing.md, end: spacing.md, backgroundColor: 'rgba(0,0,0,0.55)', paddingHorizontal: spacing.sm, paddingVertical: 2, borderRadius: 999, overflow: 'hidden' },
  heroCount: { top: undefined, bottom: 34 },
  heroDots: { bottom: 34 },
  dots: { position: 'absolute', bottom: spacing.sm, start: 0, end: 0, flexDirection: 'row', justifyContent: 'center', gap: 6 },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.55)' },
  dotOn: { width: 9, height: 9, borderRadius: 5 },
  full: { flex: 1 },
  fullCount: { position: 'absolute', bottom: spacing.xl, alignSelf: 'center' },
  close: { position: 'absolute', top: spacing.xl + 8, end: spacing.lg, width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(0,0,0,0.6)', alignItems: 'center', justifyContent: 'center' },});
