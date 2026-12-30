// Split out of WhatsAppImportScreen: reading, pick, and range phases.
import React from 'react';
import { ScrollView, View } from 'react-native';
import type { Lang } from '@wehdathub/shared';
import { AppText as Text } from '../components/AppText';
import { Button } from '../components/Button';
import { DateField } from '../components/DayPicker';
import { PressableScale } from '../components/PressableScale';
import { useSelectionHighlight } from '../components/SelectionHighlight';
import { dayText } from '../dates';
import { useTheme } from '../theme';
import { countInRange, resolveRange } from '../whatsappImport';
import type { ChatInfo, SinceKind } from '../whatsappImport';
import { fill, wi } from '../whatsappImportText';
import { styles } from './WhatsAppImport.styles';

export type WaStage = 'list' | 'chat' | 'photos' | 'match' | 'codes';
export type RangeErrorKind = 'since' | 'until' | 'order' | null;

const utcDay = (ms: number | null) => (ms === null ? '' : new Date(ms).toISOString().slice(0, 10));

export function ReadingPhase({ W, stage, pct, onCancel }: {
  W: ReturnType<typeof wi>;
  stage: WaStage;
  pct: number;
  onCancel: () => void;
}) {
  const { colors } = useTheme();
  const label = stage === 'list' ? W.stageList : stage === 'chat' ? W.stageChat : stage === 'photos' ? W.stagePhotos : stage === 'match' ? W.stageMatch : W.stageCodes;
  return (
    <View style={[styles.screen, { backgroundColor: colors.bg }, styles.center]}>
      <Text testID="wa-stage" accessibilityLiveRegion="polite" variant="heading" style={{ color: colors.text }}>{label} · {pct}%</Text>
      <Text style={{ color: colors.muted }}>{fill(W.stepOf, { i: ['list', 'chat', 'photos', 'match'].indexOf(stage) + 1 || 5, n: 5 })}</Text>
      <View accessibilityRole="progressbar" accessibilityLabel={W.progressLabel} accessibilityValue={{ min: 0, max: 100, now: pct }} style={[styles.bar, { backgroundColor: colors.border }]}><View testID="wa-bar" style={[styles.barFill, { backgroundColor: colors.chartBar, width: `${pct}%` }]} /></View>
      <Text style={[styles.tc, { color: colors.muted }]}>{W.keepOpen}</Text>
      <Button label={W.cancel} variant="secondary" onPress={onCancel} />
    </View>
  );
}

export function PickPhase({ W, error, onPick }: {
  W: ReturnType<typeof wi>;
  error: string | null;
  onPick: () => void;
}) {
  const { colors } = useTheme();
  return (
    <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={styles.content} keyboardDismissMode="on-drag" keyboardShouldPersistTaps="handled">
      {[W.step1, W.step2, W.step3].map((s, n) => (
        <View key={s} testID={`wa-step-${n + 1}`} accessible accessibilityLabel={`${n + 1}. ${s}`} style={styles.row}>
          <View style={[styles.stepNum, { backgroundColor: colors.primary }]}><Text weight="bold" style={{ color: colors.onPrimary }}>{n + 1}</Text></View>
          <Text style={[styles.flex, { color: colors.text }]}>{s}</Text>
        </View>
      ))}
      <Text variant="caption" style={{ color: colors.muted }}>{W.privacyLine}</Text>
      {error ? <Text accessibilityRole="alert" testID="wa-error" style={{ color: colors.danger }}>{error}</Text> : null}
      <Text variant="caption" style={{ color: colors.muted }}>{W.rulesHint}</Text>
      <Button testID="wa-pick-zip" label={W.pick} onPress={onPick} />
    </ScrollView>
  );
}

export function RangePhase({
  W,
  lang,
  info,
  zipName,
  error,
  kind,
  sinceText,
  untilText,
  lastImportAt,
  rangeError,
  rangeSelection,
  onSelectKind,
  onChangeSince,
  onChangeUntil,
  onRead,
}: {
  W: ReturnType<typeof wi>;
  lang: Lang;
  info: ChatInfo;
  zipName: string;
  error: string | null;
  kind: SinceKind;
  sinceText: string;
  untilText: string;
  lastImportAt: string | null;
  rangeError: RangeErrorKind;
  rangeSelection: ReturnType<typeof useSelectionHighlight>;
  onSelectKind: (k: SinceKind) => void;
  onChangeSince: (v: string) => void;
  onChangeUntil: (v: string) => void;
  onRead: () => void;
}) {
  const { colors, fills } = useTheme();
  const r = resolveRange({ kind, sinceText, untilText }, lastImportAt);
  const inRange = r.ok ? countInRange(info.perDay, r.since, r.until) : null;
  const options: { k: SinceKind; label: string }[] = [
    ...(lastImportAt ? [{ k: 'last' as SinceKind, label: fill(W.sinceLast, { d: dayText(lang, lastImportAt) }) }] : []),
    { k: '7', label: W.days7 }, { k: '30', label: W.days30 }, { k: '90', label: W.days90 }, { k: 'all', label: W.sinceAll }, { k: 'custom', label: W.sinceCustom },
  ];
  const err = rangeError === 'since' ? W.errSince : rangeError === 'until' ? W.errUntil : rangeError === 'order' ? W.errOrder : null;
  return (
    <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={styles.content} keyboardDismissMode="on-drag" keyboardShouldPersistTaps="handled">
      <Text variant="heading" style={{ color: colors.text }}>{W.rangeTitle}</Text>
      {zipName ? <Text style={{ color: colors.muted }} numberOfLines={1}>{zipName}</Text> : null}
      {error ? <Text accessibilityRole="alert" testID="wa-error" style={{ color: colors.danger }}>{error}</Text> : null}
      <Text testID="wa-chat-span" style={{ color: colors.text }}>{fill(W.chatSpan, { a: utcDay(info.firstAt) || '-', b: utcDay(info.lastAt) || '-', n: info.total })}</Text>
      <View style={styles.chips}>
        {rangeSelection.highlight}
        {options.map((o) => (
          <PressableScale soft key={o.k} onLayout={rangeSelection.measure(o.k)} testID={`wa-range-${o.k}`} accessibilityRole="button" accessibilityState={{ selected: kind === o.k }} onPress={() => onSelectKind(o.k)}
            style={[styles.chip, { borderColor: kind === o.k ? colors.primary : colors.border }, kind === o.k && !rangeSelection.highlight && fills.action]}>
            <Text weight={kind === o.k ? 'bold' : 'regular'} style={{ color: kind === o.k ? colors.onPrimary : colors.text }}>{o.label}</Text>
          </PressableScale>
        ))}
      </View>
      {kind === 'custom' ? (
        <View style={styles.gap}>
          <DateField testID="wa-since-input" lang={lang} label={W.sinceInput} value={sinceText} max={untilText || utcDay(info.lastAt)} onChange={onChangeSince} />
          <DateField testID="wa-until-input" lang={lang} label={W.untilInput} value={untilText} min={sinceText} onChange={onChangeUntil} />
        </View>
      ) : null}
      {err ? <Text accessibilityRole="alert" testID="wa-range-error" style={{ color: colors.danger }}>{err}</Text> : null}
      {inRange !== null ? <Text testID="wa-range-count" style={{ color: colors.muted }}>{fill(W.rangeCount, { n: inRange })}</Text> : null}
      <Button testID="wa-range-read" label={inRange !== null ? fill(W.readN, { n: inRange }) : W.read} disabled={inRange === 0} onPress={onRead} />
    </ScrollView>
  );
}
