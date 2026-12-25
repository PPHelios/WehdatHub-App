import React, { useState } from 'react';
import { PressableScale } from './PressableScale';
import { Image, StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { AppText as Text } from './AppText';
import type { StyleProp, ViewStyle } from 'react-native';
import { currentLang } from '../auth';
import { t } from '../i18n';
import { typeScale, useTheme } from '../theme';
import { sx } from '../sharedStyles';

const RETRIES = 2;

/** A photo with a quiet placeholder until it loads, two retries when it fails, then "tap to retry". */
export function SmartImage({ uri, style, testID, sharedTag }: { uri: string; style: StyleProp<ViewStyle>; testID?: string; sharedTag?: string }) {
  const { colors } = useTheme();
  const lang = currentLang();
  const [state, setState] = useState<'loading' | 'ok' | 'failed'>('loading');
  const [attempt, setAttempt] = useState(0);
  // A retry asks for the same picture again with a changed address so a failed answer is not reused.
  const src = attempt > 0 && /^https?:/.test(uri) ? `${uri}${uri.includes('?') ? '&' : '?'}r=${attempt}` : uri;
  const Picture = sharedTag ? Animated.Image : Image;
  const failed = () => {
    if (attempt < RETRIES) setAttempt((a) => a + 1);
    else setState('failed');
  };
  return (
    <View testID={testID} style={[style, styles.box, { backgroundColor: colors.card }]}>
      {state !== 'failed' ? <Picture sharedTransitionTag={sharedTag} testID="smart-image" key={attempt} source={{ uri: src }} style={StyleSheet.absoluteFill} resizeMode="cover" resizeMethod="resize" onLoad={() => setState('ok')} onError={failed} /> : null}
      {state === 'loading' ? <View testID="image-placeholder" pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: colors.cardSubtle }]} /> : null}
      {state === 'failed' ? (
        <PressableScale soft testID="image-retry" accessibilityRole="button" onPress={() => { setAttempt(0); setState('loading'); }} style={[styles.retry, { minHeight: 44, justifyContent: 'center' }]}>
          <Text style={[{ color: colors.muted, fontSize: typeScale.caption.fontSize }, sx.textAlignCenter]}>{t(lang, 'tapRetry')}</Text>
        </PressableScale>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  retry: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 4 },
});
