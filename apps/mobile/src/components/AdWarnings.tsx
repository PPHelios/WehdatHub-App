import React from 'react';
import { StyleSheet, View } from 'react-native';
import type { AdWarning, Lang } from '@wehdathub/shared';
import { adWarnLabel, adWarnHint } from '../adText';
import { radius, spacing, useTheme } from '../theme';
import { AppText as Text } from './AppText';

/** The text cut into plain and flagged pieces (warnings sorted, not overlapping, as the server sends them). */
export function adSegments(text: string, warnings: AdWarning[]): { text: string; kind?: string }[] {
  const out: { text: string; kind?: string }[] = [];
  let at = 0;
  for (const w of warnings) {
    if (w.start < at || w.end > text.length) continue; // stale positions (the text changed since the check)
    if (w.start > at) out.push({ text: text.slice(at, w.start) });
    out.push({ text: text.slice(w.start, w.end), kind: w.kind });
    at = w.end;
  }
  if (at < text.length) out.push({ text: text.slice(at) });
  return out;
}

/** The "check these" card: one line per kind, then each flagged text with its parts marked. A hint only, never a block. */
export function AdWarnings({ lang, title, fields }: { lang: Lang; title: string; fields: { key: string; label: string; text: string; warnings: AdWarning[] }[] }) {
  const { colors } = useTheme();
  const flagged = fields.filter((f) => f.warnings.length);
  if (!flagged.length) return null;
  const kinds = [...new Set(flagged.flatMap((f) => f.warnings.map((w) => w.kind)))];
  return (
    <View testID="ad-warnings" accessibilityRole="alert" style={[styles.card, { backgroundColor: colors.card, borderColor: colors.warnInk }]}>
      <Text weight="bold" style={{ color: colors.warnInk }}>{title}</Text>
      {kinds.map((k) => <Text key={k} variant="bodySm" style={{ color: colors.text }}><Text variant="bodySm" weight="bold">{adWarnLabel(k, lang)}</Text>: {adWarnHint(k, lang)}</Text>)}
      {flagged.map((f) => (
        <View key={f.key} style={styles.field}>
          <Text variant="caption" style={{ color: colors.muted }}>{f.label}</Text>
          <Text variant="bodySm" testID={`ad-marked-${f.key}`} style={{ color: colors.text }}>
            {adSegments(f.text, f.warnings).map((s, i) => (s.kind
              ? <Text key={i} variant="bodySm" testID="ad-mark" style={{ backgroundColor: colors.warnSoft, color: colors.warnInk }} weight="bold">{s.text}</Text>
              : s.text))}
          </Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: radius.md, padding: spacing.md, gap: spacing.xs },
  field: { gap: 2, marginTop: spacing.xs },
});
