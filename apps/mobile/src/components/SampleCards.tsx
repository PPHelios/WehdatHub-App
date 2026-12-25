import React from 'react';
import { currentLang } from '../auth';
import { t } from '../i18n';
import { enterSample, useSampleAvailable } from '../sample';
import { useTheme } from '../theme';
import { useTour } from '../tour';
import { AppText as Text } from './AppText';
import { Card } from './Card';

/** Help's two ways into the sample office: look around, or walk through it again. Nothing when it isn't offered. */
export function SampleCards() {
  const { colors } = useTheme();
  const lang = currentLang();
  const available = useSampleAvailable();
  if (!available) return null;
  return (
    <>
      <Card testID="sample-open" onPress={() => { void enterSample(); }}>
        <Text variant="body" weight="bold" style={{ color: colors.text }}>{t(lang, 'sampleOpen')}</Text>
        <Text variant="bodySm" style={{ color: colors.muted }}>{t(lang, 'sampleOpenHint')}</Text>
      </Card>
      <Card testID="tour-replay" onPress={() => { void useTour.getState().start(); }}>
        <Text variant="body" weight="bold" style={{ color: colors.text }}>{t(lang, 'tourReplay')}</Text>
        <Text variant="bodySm" style={{ color: colors.muted }}>{t(lang, 'tourReplayHint')}</Text>
      </Card>
    </>
  );
}
