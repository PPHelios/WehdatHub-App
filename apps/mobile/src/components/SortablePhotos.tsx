import React, { useLayoutEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { cancelAnimation, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import type { SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { AppText as Text } from './AppText';
import type { UploadFile } from '@wehdathub/shared';
import { currentLang } from '../auth';
import { crossCancel } from '../haptics';
import { shiftFor, slotFor } from '../dragSlots';
import { t } from '../i18n';
import { moveKept } from '../photos';
import { radius, spacing, typeScale, useTheme } from '../theme';
import { SmartImage } from './SmartImage';
import { Icon } from './Icon';
import { sx } from '../sharedStyles';

const ROW = 76;

interface Props {
  photos: UploadFile[];
  onChange: (next: UploadFile[]) => void;
  /** Lets the page stop scrolling while a photo is held, so the drag never fights the scroll. */
  onDragging?: (dragging: boolean) => void;
  removeLabel: string;
  /** A failed upload can be tried again. */
  onRetry?: (uri: string) => void;
  /** Picked photos are kept or dropped here (only 15 are kept); the label shows the state. */
  onToggle?: (uri: string) => void;
  keepLabel?: string;
  skipLabel?: string;
}

/** Drag-and-drop photo order: hold the ⋮⋮ handle, move the photo up or down, let go. The first photo is the cover. */
export function SortablePhotos({ photos, onChange, onDragging, removeLabel, onRetry, onToggle, keepLabel, skipLabel }: Props) {
  const { colors } = useTheme();
  const lang = currentLang();
  const [held, setHeld] = useState<number | null>(null);
  // Everything per-frame lives in shared values: the finger, the slot it hovers, and the dragged row's index. React only hears at grab and drop.
  const dy = useSharedValue(0);
  const from = useSharedValue(-1);
  const to = useSharedValue(-1);
  const reduced = useReducedMotion();
  const heldRef = useRef(false);
  const live = useRef({ photos, onChange, onDragging });
  live.current = { photos, onChange, onDragging };

  const order = photos.map((p) => p.uri).join('|'); // upload progress changes `photos` mid-drag; only a reorder may reset the drag
  // The new order is on screen: cancel any in-flight shift and drop offsets atomically so nothing snaps back for a frame.
  useLayoutEffect(() => {
    cancelAnimation(dy);
    from.value = -1;
    to.value = -1;
    dy.value = 0;
    // A photo added or removed mid-drag ends the drag: its finalize no longer matches a row, so release the hold here.
    if (heldRef.current) { heldRef.current = false; setHeld(null); live.current.onDragging?.(false); }
  }, [order, from, to, dy]);

  const begin = (index: number) => {
    heldRef.current = true;
    setHeld(index);
    live.current.onDragging?.(true);
  };
  const finish = (index: number, slot: number) => {
    if (!heldRef.current) return; // the drag already ended (list changed under the finger)
    heldRef.current = false;
    setHeld(null);
    live.current.onDragging?.(false);
    if (slot !== index) live.current.onChange(moveKept(live.current.photos, index, slot));
    else { from.value = -1; to.value = -1; dy.value = 0; }
  };

  // Screen readers move a photo one place at a time (the same move as a drag).
  const stepBy = (index: number, step: number) => {
    const to = index + step;
    if (!step || to < 0 || to >= live.current.photos.length) return;
    live.current.onChange(moveKept(live.current.photos, index, to));
  };

  return (
    <View>
      {photos.map((p, i) => {
        const dragged = held === i;
        return (
          <DragRow
            key={p.uri}
            index={i}
            dy={dy}
            from={from}
            to={to}
            reduced={reduced}
            count={photos.length}
            testID={`photo-row-${i}`}
            style={[
              styles.row,
              { backgroundColor: colors.card, borderColor: dragged ? colors.primary : colors.border },
              p.notKept ? sx.opacity0_55 : null,
            ]}
            onBegin={() => begin(i)}
            onEnd={(slot) => finish(i, slot)}
            handle={(g) => (
            <GestureDetector gesture={g}>
            <View testID={`photo-handle-${i}`} style={styles.handle} accessibilityRole="adjustable" accessibilityLabel={`${t(lang, 'movePhoto')} ${i + 1}`} accessibilityValue={{ text: `${i + 1} / ${photos.length}` }}
              accessibilityActions={[{ name: 'increment', label: t(lang, 'moveLater') }, { name: 'decrement', label: t(lang, 'moveEarlier') }]} onAccessibilityAction={(e) => stepBy(i, e.nativeEvent.actionName === 'increment' ? 1 : e.nativeEvent.actionName === 'decrement' ? -1 : 0)}>
              <Text style={[styles.grip, { color: colors.muted }]}>⋮⋮</Text>
            </View>
            </GestureDetector>
            )}
          >
            <View style={styles.thumbWrap}>
              <SmartImage uri={p.uri} style={styles.thumb} />
              <View style={[styles.badge, { backgroundColor: i === 0 ? colors.primary : colors.cardSubtle }]}>
                <Text style={[styles.badgeText, { color: i === 0 ? colors.onPrimary : colors.text }]}>{i === 0 ? '★ 1' : String(i + 1)}</Text>
              </View>
            </View>
            <View style={styles.status}>
              {p.failed ? (
                <Pressable testID={`photo-retry-${i}`} accessibilityRole="button" accessibilityLabel={t(lang, 'retryPhoto')} onPress={() => onRetry?.(p.uri)} style={styles.action}><Text style={[{ color: colors.danger }, sx.fontWeight700]}>↻</Text></Pressable>
              ) : p.key ? (
                <Text testID={`photo-done-${i}`} accessibilityLabel={t(lang, 'photoUploaded')} style={[{ color: colors.accentText }, sx.fontWeight700]}>✓</Text>
              ) : p.pct !== undefined ? (
                <Text testID={`photo-pct-${i}`} style={[{ color: colors.muted }, sx.fontWeight700]}>{p.pct}%</Text>
              ) : null}
            </View>
            {onToggle && p.type !== 'existing' ? (
              <Pressable testID={`photo-keep-${i}`} accessibilityRole="button" onPress={() => onToggle(p.uri)} style={styles.action}>
                <Text numberOfLines={1} style={{ color: p.notKept ? colors.muted : colors.accentText, fontWeight: '700' }}>{p.notKept ? skipLabel : keepLabel}</Text>
              </Pressable>
            ) : null}
            <Pressable testID={`photo-remove-${i}`} accessibilityRole="button" accessibilityLabel={removeLabel} onPress={() => onChange(photos.filter((_x, j) => j !== i))} style={styles.trashBtn}>
              <Icon name="trash" color={colors.danger} size={18} />
            </Pressable>
          </DragRow>
        );
      })}
    </View>
  );
}

interface DragRowProps {
  index: number;
  dy: SharedValue<number>;
  from: SharedValue<number>;
  to: SharedValue<number>;
  reduced: boolean;
  count: number;
  testID: string;
  style: React.ComponentProps<typeof Animated.View>['style'];
  onBegin: () => void;
  onEnd: (slot: number) => void;
  handle: (g: ReturnType<typeof Gesture.Pan>) => React.ReactNode;
  children: React.ReactNode;
}

const SLIDE_MS = 180;

/** One row. Drag, slide and drop all run on the UI thread; the drop animates from the finger into the slot, then the order is saved. */
function DragRow({ index, dy, from, to, reduced, count, testID, style, onBegin, onEnd, handle, children }: DragRowProps) {
  const ms = reduced ? 0 : SLIDE_MS;
  const pan = Gesture.Pan()
    .minDistance(0)
    .onBegin(() => {
      if (from.value >= 0) return; // another drop is still settling
      dy.value = 0;
      from.value = index;
      to.value = index;
      scheduleOnRN(onBegin);
    })
    .onUpdate((e) => {
      if (from.value !== index) return;
      dy.value = e.translationY;
      const slot = slotFor(index, e.translationY, ROW, count);
      if (slot !== to.value) {
        to.value = slot;
        scheduleOnRN(crossCancel);
      }
    })
    .onFinalize(() => {
      if (from.value !== index) return;
      const slot = to.value;
      dy.value = withTiming((slot - index) * ROW, { duration: ms }, (finished) => {
        if (finished) scheduleOnRN(onEnd, slot);
      });
    });
  const moveStyle = useAnimatedStyle(() => {
    const f = from.value;
    if (f < 0) return { transform: [{ translateY: 0 }, { scale: 1 }], zIndex: 0, elevation: 0, shadowOpacity: 0 };
    if (f === index) {
      return { transform: [{ translateY: dy.value }, { scale: reduced ? 1 : withTiming(1.02, { duration: 120 }) }], zIndex: 10, elevation: 4, shadowOpacity: 0.2 };
    }
    return { transform: [{ translateY: withTiming(shiftFor(index, f, to.value, ROW), { duration: ms }) }, { scale: 1 }], zIndex: 0, elevation: 0, shadowOpacity: 0 };
  });
  return (
    <Animated.View testID={testID} style={[style, styles.lift, moveStyle]}>
      {handle(pan)}
      {children}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  lift: { shadowColor: 'black', shadowRadius: 8, shadowOffset: { width: 0, height: 4 } },
  row: { height: ROW - 8, marginVertical: 4, borderWidth: 1, borderRadius: radius.md, flexDirection: 'row', alignItems: 'center', paddingEnd: spacing.sm, gap: spacing.sm },
  handle: { width: 44, height: '100%', alignItems: 'center', justifyContent: 'center' },
  grip: { fontSize: typeScale.title.fontSize, fontWeight: '800' },
  thumbWrap: { width: 56, height: 56, borderRadius: radius.sm, overflow: 'hidden' },
  thumb: { width: 56, height: 56 },
  badge: { position: 'absolute', bottom: 2, start: 2, borderRadius: 6, paddingHorizontal: 5, paddingVertical: 1 },
  badgeText: { fontSize: typeScale.micro.fontSize, fontWeight: '700', lineHeight: typeScale.micro.lineHeight },
  status: { flex: 1, minWidth: 24, alignItems: 'center', justifyContent: 'center' },
  action: { minHeight: 44, justifyContent: 'center', paddingHorizontal: spacing.sm },
  trashBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
});
