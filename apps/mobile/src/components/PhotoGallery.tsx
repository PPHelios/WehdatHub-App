import React, { useState } from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { AppText as Text } from './AppText';
import Animated from 'react-native-reanimated';
import { PhotoPager, type Photo } from './PhotoPager';
import { PhotoViewer } from './PhotoViewer';
import { MAX_WIDTH } from '../layout';
import { spacing, useTheme } from '../theme';

/** Photos across the page. A tap opens them full screen, with zoom (PhotoViewer), at the same photo. */
/** The photo's height for a width; on a wide, short screen (a tablet on its side) it leaves room for the price and the facts under it. */
export function useGalleryHeight(hero: boolean) {
  const most = useWindowDimensions().height * 0.45;
  return (width: number) => Math.round(Math.min(width * (hero ? 0.76 : 0.72), most));
}

export function PhotoGallery({ photos, closeLabel, hero = false, sharedTag, maxWidth = MAX_WIDTH }: { photos: Photo[]; closeLabel: string; hero?: boolean; sharedTag?: string; /** The room the page gives, when it has its own padding. */ maxWidth?: number }) {
  const [index, setIndex] = useState(0);
  const [full, setFull] = useState<number | null>(null);
  const { colors } = useTheme();
  const heightFor = useGalleryHeight(hero);
  if (!photos.length) return null;
  return (
    <View>
      <PhotoPager
        photos={photos}
        index={index}
        onChange={setIndex}
        maxWidth={maxWidth}
        testID="gallery"
        heightForWidth={heightFor}
        renderPhoto={(photo, width, photoIndex, active) => (
          <Pressable accessibilityRole="imagebutton" testID={active ? `photo-${photoIndex}` : undefined} onPress={() => setFull(photoIndex)}>
            <Animated.Image sharedTransitionTag={active && photoIndex === 0 ? sharedTag : undefined} source={{ uri: photo.url }} style={{ width, height: heightFor(width) }} resizeMode="cover" resizeMethod="resize" fadeDuration={0} />
          </Pressable>
        )}
      />
      <Text variant="bodySm" weight="bold" style={[styles.count, { color: colors.onMedia }, hero && styles.heroCount]}>{index + 1} / {photos.length}</Text>
      {photos.length > 1 ? (
        <View style={[styles.dots, hero && styles.heroDots]}>
          {photos.slice(0, 12).map((p, i) => <View key={p.id} style={[styles.dot, i === Math.min(index, 11) && [styles.dotOn, { backgroundColor: colors.onMedia }]]} />)}
        </View>
      ) : null}
      <PhotoViewer photos={photos} open={full} onChange={setIndex} onClose={() => setFull(null)} closeLabel={closeLabel} />
    </View>
  );
}

const styles = StyleSheet.create({
  count: { position: 'absolute', top: spacing.md, end: spacing.md, backgroundColor: 'rgba(0,0,0,0.55)', paddingHorizontal: spacing.sm, paddingVertical: 2, borderRadius: 999, overflow: 'hidden' },
  heroCount: { top: undefined, bottom: 34 },
  heroDots: { bottom: 34 },
  dots: { position: 'absolute', bottom: spacing.sm, start: 0, end: 0, flexDirection: 'row', justifyContent: 'center', gap: 6 },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.55)' },
  dotOn: { width: 9, height: 9, borderRadius: 5 },
});
