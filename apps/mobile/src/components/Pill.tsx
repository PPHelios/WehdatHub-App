import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText as Text } from './AppText';
import { Chip } from './Chip';
import { spacing, typeScale, useTheme } from '../theme';
import { currentLang } from '../auth';
import { copy as copyText, type CopyKind } from '../clipboard';
import { t } from '../i18n';

type Tone = 'primary' | 'accent' | 'neutral' | 'ok' | 'warn' | 'bad';

/**
 * The one small label of the app: a status on a photo, a fact under a title. `solid` pills sit on photos (the text colour made for the fill: readable in light and dark);
 * the others are quiet outlines. `copy`: a long press copies the label (a code), counted as that kind.
 */
export function Pill({ copy, ...props }: { label: string; tone?: Tone; solid?: boolean; testID?: string; copy?: CopyKind }) {
  const body = <PillBody {...props} />;
  if (!copy) return body;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={props.label} accessibilityHint={t(currentLang(), 'cp_hold')} style={styles.hold} onLongPress={() => { copyText(props.label, copy); }}>
      {body}
    </Pressable>
  );
}

function PillBody({ label, tone = 'neutral', solid = false, testID }: { label: string; tone?: Tone; solid?: boolean; testID?: string }) {
  const { colors } = useTheme();
  if (tone === 'primary') return <Chip label={label} testID={testID} selected={solid} style={styles.pill} textStyle={styles.text} />;
  const semantic = tone === 'ok' ? { bg: colors.okSoft, ink: colors.okInk } : tone === 'warn' ? { bg: colors.warnSoft, ink: colors.warnInk } : tone === 'bad' ? { bg: colors.badSoft, ink: colors.badInk } : null;
  if (semantic) return (
    <View testID={testID} style={[styles.pill, { backgroundColor: semantic.bg, borderColor: colors.border }]}>
      <Text style={[styles.text, { color: semantic.ink }]}>{label}</Text>
    </View>
  );
  const main = tone === 'accent' ? colors.accent : colors.muted;
  return (
    <View testID={testID} style={[styles.pill, solid ? { backgroundColor: main, borderColor: main } : { backgroundColor: tone === 'neutral' ? colors.bg : `${main}1F`, borderColor: tone === 'neutral' ? colors.border : `${main}55` }]}>
      <Text style={[styles.text, { color: solid ? (tone === 'accent' ? colors.onAccent : colors.onPrimary) : tone === 'neutral' ? colors.text : tone === 'accent' ? colors.accentText : main }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: { borderWidth: 1, borderRadius: 999, paddingHorizontal: spacing.md, paddingVertical: 3, alignSelf: 'flex-start' },
  hold: { alignSelf: 'flex-start' },
  text: { fontSize: typeScale.bodySm.fontSize, fontWeight: '700', fontVariant: ['tabular-nums'] },
});
