import React, { useEffect, useRef, useState } from 'react';
import { FlatList, Image, Modal, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { usePhoneInsets } from '../offline';
import { sideEdges } from '../layout';
import { scheduleOnRN } from 'react-native-worklets';
import { AppText as Text } from './AppText';
import { Icon } from './Icon';
import { PhotoPager, type Photo } from './PhotoPager';
import { PressableScale } from './PressableScale';
import { DURATION, SPRING } from '../motion';
import { radius, spacing, useTheme, withAlpha } from '../theme';

const MAX_ZOOM = 4;
const TAP_ZOOM = 2.5;
const PULL_DISTANCE = 120;
const PULL_VELOCITY = 900;
const THUMB = 52;
const STEP = THUMB + spacing.sm;

function clamp(value: number, edge: number) {
  'worklet';
  return Math.max(-edge, Math.min(edge, value));
}

/**
 * Photos over the whole screen, the same on Android and iPhone: pinch or double tap to zoom, drag to look around, swipe for the next
 * one, tap a small picture to jump, pull down to close. `open` is the photo to start at, null when closed.
 */
export function PhotoViewer({ photos, open, onChange, onClose, closeLabel }: { photos: Photo[]; open: number | null; onChange?: (index: number) => void; onClose: () => void; closeLabel: string }) {
  return (
    <Modal visible={open !== null} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      {open !== null ? <GestureHandlerRootView style={styles.fill}><Viewer photos={photos} start={open} onChange={onChange} onClose={onClose} closeLabel={closeLabel} /></GestureHandlerRootView> : null}
    </Modal>
  );
}

function Viewer({ photos, start, onChange, onClose, closeLabel }: { photos: Photo[]; start: number; onChange?: (index: number) => void; onClose: () => void; closeLabel: string }) {
  const { height, width } = useWindowDimensions();
  const insets = usePhoneInsets();
  const edges = sideEdges(insets);
  const { colors } = useTheme();
  const [at, setAt] = useState(start);
  const [zoomed, setZoomed] = useState(false);
  const thumbs = useRef<React.ComponentRef<typeof FlatList<Photo>>>(null);
  const pulled = useSharedValue(0);
  const show = (index: number) => { setZoomed(false); setAt(index); onChange?.(index); };
  useEffect(() => { thumbs.current?.scrollToOffset({ offset: Math.max(0, at * STEP - (width - STEP) / 2), animated: true }); }, [at, width]);

  const pull = Gesture.Pan()
    .withTestId('gallery-pull')
    .enabled(!zoomed)
    .maxPointers(1)
    .activeOffsetY(14)
    .failOffsetX([-12, 12])
    .onUpdate(({ translationY }) => { pulled.value = Math.max(0, translationY); })
    .onEnd(({ translationY, velocityY }, success) => {
      if (success && (translationY > PULL_DISTANCE || velocityY > PULL_VELOCITY)) {
        pulled.value = withTiming(height, { duration: DURATION.base });
        scheduleOnRN(onClose);
      } else pulled.value = withSpring(0, SPRING);
    });
  const ground = useAnimatedStyle(() => ({ opacity: 1 - Math.min(0.75, pulled.value / 500) }));
  const moved = useAnimatedStyle(() => ({ transform: [{ translateY: pulled.value }, { scale: 1 - Math.min(0.15, pulled.value / 2500) }] }));
  const chrome = useAnimatedStyle(() => ({ opacity: Math.max(0, 1 - pulled.value / 80) }));
  const badge = { backgroundColor: withAlpha(colors.mediaBlack, 0.6) };

  return (
    <View style={styles.fill}>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: colors.mediaBlack }, ground]} />
      <GestureDetector gesture={pull}>
        <Animated.View style={[styles.fill, moved]}>
          <PhotoPager
            photos={photos}
            index={at}
            onChange={show}
            testID="gallery-full"
            heightForWidth={() => height}
            swipeEnabled={!zoomed}
            renderPhoto={(photo, w, _, active) => <ZoomPhoto url={photo.url} width={w} height={height} active={active} onZoomChange={setZoomed} />}
          />
        </Animated.View>
      </GestureDetector>
      <Animated.View pointerEvents="box-none" style={[styles.top, { top: insets.top + spacing.sm, start: spacing.lg + edges.start, end: spacing.lg + edges.end }, chrome]}>
        <Text variant="bodySm" weight="bold" style={[styles.count, badge, { color: colors.onMedia }]}>{at + 1} / {photos.length}</Text>
        <PressableScale soft accessibilityRole="button" accessibilityLabel={closeLabel} testID="photo-close" onPress={onClose} style={[styles.close, badge]}>
          <Icon name="cross" color={colors.onMedia} size={22} />
        </PressableScale>
      </Animated.View>
      {photos.length > 1 && !zoomed ? (
        <Animated.View style={[styles.thumbs, { bottom: insets.bottom + spacing.md }, chrome]}>
          <FlatList
            ref={thumbs}
            testID="gallery-thumbs"
            horizontal
            data={photos}
            keyExtractor={(p) => p.id}
            extraData={at}
            initialNumToRender={10}
            windowSize={5}
            showsHorizontalScrollIndicator={false}
            getItemLayout={(_, index) => ({ length: STEP, offset: STEP * index, index })}
            contentContainerStyle={styles.thumbRow}
            renderItem={({ item, index }) => (
              <PressableScale soft testID={`gallery-thumb-${index}`} accessibilityRole="button" accessibilityLabel={`${index + 1} / ${photos.length}`} accessibilityState={{ selected: index === at }} onPress={() => show(index)}
                style={[styles.thumb, { borderColor: index === at ? colors.onMedia : 'transparent', opacity: index === at ? 1 : 0.55 }]}>
                <Image source={{ uri: item.url }} style={styles.thumbImage} resizeMode="cover" resizeMethod="resize" fadeDuration={0} />
              </PressableScale>
            )}
          />
        </Animated.View>
      ) : null}
    </View>
  );
}

/** One photo that zooms where the fingers are and never leaves the screen's edges. It goes back to its size when the page turns. */
function ZoomPhoto({ url, width, height, active, onZoomChange }: { url: string; width: number; height: number; active: boolean; onZoomChange: (zoomed: boolean) => void }) {
  const [zoomed, setZoomed] = useState(false);
  const scale = useSharedValue(1);
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const from = useSharedValue({ scale: 1, x: 0, y: 0, fx: 0, fy: 0 });
  const changed = (next: boolean) => { setZoomed(next); onZoomChange(next); };
  useEffect(() => {
    if (active) return;
    scale.value = 1; x.value = 0; y.value = 0;
    setZoomed(false);
  }, [active, scale, x, y]);

  /** Moves to a zoom, kept inside the edges. */
  const settle = (nextScale: number, nextX: number, nextY: number) => {
    'worklet';
    const s = nextScale < 1.05 ? 1 : Math.min(MAX_ZOOM, nextScale);
    scale.value = withTiming(s, { duration: DURATION.base });
    x.value = withTiming(clamp(nextX, (width * (s - 1)) / 2), { duration: DURATION.base });
    y.value = withTiming(clamp(nextY, (height * (s - 1)) / 2), { duration: DURATION.base });
    scheduleOnRN(changed, s > 1);
  };
  const pinch = Gesture.Pinch()
    .withTestId(active ? 'gallery-pinch' : 'gallery-pinch-idle')
    .onStart((e) => { from.value = { scale: scale.value, x: x.value, y: y.value, fx: e.focalX - width / 2, fy: e.focalY - height / 2 }; })
    .onUpdate((e) => {
      const f = from.value;
      const s = Math.max(0.85, Math.min(MAX_ZOOM * 1.15, f.scale * e.scale));
      scale.value = s;
      // The point under the fingers stays under them.
      x.value = e.focalX - width / 2 - (f.fx - f.x) * (s / f.scale);
      y.value = e.focalY - height / 2 - (f.fy - f.y) * (s / f.scale);
    })
    .onEnd(() => settle(scale.value, x.value, y.value));
  const drag = Gesture.Pan()
    .enabled(zoomed)
    .maxPointers(1)
    .onStart(() => { from.value = { ...from.value, x: x.value, y: y.value }; })
    .onUpdate((e) => { x.value = from.value.x + e.translationX; y.value = from.value.y + e.translationY; })
    .onEnd((e) => settle(scale.value, x.value + e.velocityX * 0.08, y.value + e.velocityY * 0.08));
  const doubleTap = Gesture.Tap()
    .withTestId(active ? 'gallery-double-tap' : 'gallery-double-tap-idle')
    .numberOfTaps(2)
    .onEnd((e, success) => {
      if (!success) return;
      if (scale.value > 1) settle(1, 0, 0);
      else settle(TAP_ZOOM, (width / 2 - e.x) * (TAP_ZOOM - 1), (height / 2 - e.y) * (TAP_ZOOM - 1));
    });
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }, { translateY: y.value }, { scale: scale.value }] }));
  // The gestures sit on a still box, so a touch is measured on the screen and not on the zoomed photo.
  return (
    <GestureDetector gesture={Gesture.Simultaneous(drag, pinch, doubleTap)}>
      <View collapsable={false} style={{ width, height }}>
        <Animated.View style={style}><Image source={{ uri: url }} style={{ width, height }} resizeMode="contain" fadeDuration={0} /></Animated.View>
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  top: { position: 'absolute', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  count: { paddingHorizontal: spacing.md, paddingVertical: spacing.xs, borderRadius: radius.lg, overflow: 'hidden', fontVariant: ['tabular-nums'] },
  close: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  thumbs: { position: 'absolute', start: 0, end: 0 },
  thumbRow: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: spacing.lg },
  thumb: { width: THUMB, height: THUMB, marginEnd: spacing.sm, borderWidth: 2, borderRadius: radius.sm, overflow: 'hidden' },
  thumbImage: { width: '100%', height: '100%' },
});
