import React, { useCallback, useEffect, useState } from 'react';
import { PressableScale } from './PressableScale';
import { BackHandler, Keyboard, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, StretchInY, FadeOut, LinearTransition, ReduceMotion } from 'react-native-reanimated';
import { track } from '../analytics';
import { api } from '../api';
import { useAuth } from '../auth';
import { Button } from './Button';
import { CommandExamples } from './CommandExamples';
import { commandExamples } from '../leadCommand';
import { AppText as Text } from './AppText';
import { VoiceBar } from './VoiceBar';
import { radius, spacing, typeScale, useTheme } from '../theme';
import { t } from '../i18n';
import { isSoloAccount } from '../soloAccount';
import { AR_LOCALE } from '@wehdathub/shared';

const LOCALE_AR = AR_LOCALE;
const LOCALE_EN = 'en-GB';
const appear =FadeInDown.duration(220).reduceMotion(ReduceMotion.System);
const reveal = StretchInY.duration(260).reduceMotion(ReduceMotion.System);
const disappear = FadeOut.duration(120).reduceMotion(ReduceMotion.System);
const reorder = LinearTransition.duration(240).reduceMotion(ReduceMotion.System);
const units = ['DEMO-03', 'DEMO-01', 'DEMO-02', 'DEMO-04'];

export function SearchPractice({ onClose, onRunLive }: { onClose: () => void; onRunLive?: (query: string, fillOnly?: boolean) => void }) {
  const { colors } = useTheme();
  const broker = useAuth((s) => s.broker);
  const ar = broker?.lang !== 'en';
  const lang = ar ? 'ar' as const : 'en' as const;
  const number = (value: number) => value.toLocaleString(ar ? LOCALE_AR : LOCALE_EN);
  const solo = isSoloAccount();
  const entry = broker?.role === 'data_entry';
  const team = broker?.role === 'team_lead';
  const owner = !solo && broker?.role === 'owner';
  const manager = ['manager', 'admin'].includes(broker?.role ?? '');
  const [liveData, setLiveData] = useState<{ ready: boolean; leadName?: string }>({ ready: false });
  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        if (entry) {
          const res = await api.overdueUnits?.(0);
          if (active && ((res?.total ?? 0) > 0 || (res?.items?.length ?? 0) > 0)) setLiveData({ ready: true });
        } else if (owner) {
          const res = await api.deals?.(undefined, 0, { summary: true });
          if (active && ((res?.items?.length ?? 0) > 0 || (res?.dealSummary?.deals ?? 0) > 0)) setLiveData({ ready: true });
        } else {
          const res = await api.leads?.();
          const leadName = res?.items?.find((item) => item.name?.trim())?.name?.trim();
          const hasLeads = (res?.total ?? 0) > 0 || (res?.items?.length ?? 0) > 0;
          if (active && hasLeads && (team || manager || leadName)) {
            setLiveData({ ready: true, leadName });
          }
        }
      } catch {
        // Fall back quietly to demo data when the check fails.
      }
    };
    void load();
    return () => { active = false; };
  }, [entry, owner, team, manager]);

  const isLive = liveData.ready;
  const liveLeadName = liveData.leadName;
  const question = entry ? t(lang, 'iB_sp01')
    : team ? t(lang, 'iB_sp02')
      : owner ? t(lang, 'iB_sp03')
        : manager ? t(lang, 'iB_sp04')
          : (isLive && liveLeadName ? t(lang, 'iB_spLiveLeadPrompt').replace('{name}', liveLeadName) : t(lang, 'iB_sp05'));
  const showCommands = !entry && !owner;
  const commands = commandExamples(lang, isLive ? liveLeadName : undefined);
  const [step, setStep] = useState(0);
  const [mode, setMode] = useState<'main' | 'command'>('main');
  const [text, setText] = useState('');
  const [picked, setPicked] = useState<string>();
  const [hint, setHint] = useState(false);
  useEffect(() => { track('practice_started'); }, []);
  useEffect(() => { if (step === 2) track('practice_completed'); }, [step]);
  const leave = useCallback(() => { if (step !== 2) track('practice_skipped'); onClose(); }, [step, onClose]);
  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      leave();
      return true;
    });
    return () => subscription.remove();
  }, [leave]);

  const submit = () => {
    if (step !== 0) return;
    const trimmed = text.trim().toLocaleLowerCase();
    if (trimmed === question.toLocaleLowerCase()) {
      if (isLive && onRunLive) {
        track('practice_completed');
        Keyboard.dismiss();
        onRunLive(question, false);
        return;
      }
      setMode('main');
      Keyboard.dismiss();
      setStep(1);
      return;
    }
    if (showCommands && commands.some((c) => c.toLocaleLowerCase() === trimmed)) {
      if (isLive && onRunLive) {
        track('practice_completed');
        Keyboard.dismiss();
        onRunLive(text.trim(), true);
        return;
      }
      setMode('command');
      setPicked(text.trim());
      Keyboard.dismiss();
      setStep(2);
      return;
    }
    setHint(true);
  };
  const instruction = step === 0
    ? t(lang, 'iB_sp06')
    : step === 2 ? t(lang, 'iB_sp07')
      : entry ? t(lang, 'iB_sp08')
        : team ? t(lang, 'iB_sp09')
          : owner ? t(lang, 'iB_sp10')
            : manager ? t(lang, 'iB_sp11')
            : t(lang, 'iB_sp12');
  const row = (key: string, title: string, onPress?: () => void) => (
    <Animated.View key={key} layout={reorder} entering={appear} exiting={disappear} style={[styles.row, { borderColor: colors.border }]}>
      {onPress ? <PressableScale soft testID={key} accessibilityRole="button" onPress={onPress} style={styles.tap}><Text style={{ color: colors.primaryInk }}>{title}</Text></PressableScale>
        : <Text testID={key} style={{ color: colors.text }}>{title}</Text>}
    </Animated.View>
  );
  const done = (record?: string) => { setPicked(record); setStep(2); };
  return (
    <View testID="search-practice" style={[styles.screen, { backgroundColor: colors.bg }]}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <View
            testID="practice-source-badge"
            accessibilityLabel={t(lang, isLive ? 'iB_spLiveBadge' : 'iB_spDemoBadge')}
            style={[
              styles.badge,
              isLive
                ? { backgroundColor: colors.primarySoft, borderColor: colors.primary }
                : { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <Text variant="bodySm" weight="bold" style={{ color: isLive ? colors.primaryInk : colors.muted }}>
              {t(lang, isLive ? 'iB_spLiveBadge' : 'iB_spDemoBadge')}
            </Text>
          </View>
          <Button label={t(lang, 'iB_sp14')} onPress={leave} variant="secondary" size="sm" testID="practice-exit" />
        </View>
        <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>{t(lang, 'iB_sp15')}</Text>
        <Text variant="bodySm" testID="practice-source-hint" style={{ color: colors.muted }}>
          {t(lang, isLive ? 'iB_spLiveHint' : 'iB_spDemoHint')}
        </Text>
        <Text accessibilityLiveRegion="polite" style={{ color: colors.text }}>{instruction}</Text>
        <View style={[styles.panel, { backgroundColor: colors.card, borderColor: colors.border }]}>
          {step === 0 ? <>
            {row('practice-example', question, () => { setHint(false); setText(question); })}
            {hint ? <Text accessibilityLiveRegion="polite" style={{ color: colors.muted }}>{t(lang, 'iB_sp17')}</Text> : null}
          </> : step === 2 && mode === 'command' ? <>
            {picked ? row('practice-command-picked', picked) : null}
            <Text accessibilityLiveRegion="polite" testID="practice-command-preview" style={{ color: colors.muted }}>{t(lang, 'iB_spCmdPreview')}</Text>
          </> : entry ? <>
            <Text accessibilityLiveRegion="polite" testID="practice-unit-count" style={{ color: colors.text }}>{t(lang, 'iB_sp18')} · {number(step === 1 ? 4 : 3)}</Text>
            {(step === 1 ? units.slice(0, 3) : units.slice(1)).map((unit) => row(unit, unit))}
            {step === 1 ? <Button testID="practice-confirm" label={t(lang, 'iB_sp19')} onPress={() => done()} /> : null}
          </> : team ? (step === 1 ? <>
            {row('practice-broker-sara', t(lang, 'iB_sp20'), () => done('Sara'))}
            {row('practice-broker-omar', t(lang, 'iB_sp21'), () => done('Omar'))}
          </> : <>
            {row('practice-lead-1', picked === 'Sara' ? 'L-0101' : 'L-0103')}
            {picked === 'Sara' ? row('practice-lead-2', 'L-0102') : null}
          </>) : manager ? <>
            <Text accessibilityLiveRegion="polite" testID="practice-unassigned-count" style={{ color: colors.text }}>{t(lang, 'iB_sp22')} · {number(step === 1 ? 1 : 0)}</Text>
            {step === 1 ? row('practice-unassigned-lead', 'L-0104') : null}
            {step === 1 ? <Button testID="practice-assign" label={t(lang, 'iB_sp23')} onPress={() => done()} /> : null}
          </> : owner ? <>
            <View style={styles.chart}>
              {[3, 2, 4].map((count, i) => (
                <PressableScale soft key={i} testID={`practice-bar-${i}`} accessibilityRole="button" accessibilityState={{ selected: picked === String(i) }}
                  accessibilityLabel={t(lang, 'iB_spWeek').replace('{i}', number(i + 1)).replace('{count}', number(count))}
                  onPress={() => done(String(i))} style={styles.column}>
                  <Text style={{ color: colors.text }}>{number(count)}</Text>
                  <Animated.View entering={reveal} style={[styles.bar, { height: count * 20, backgroundColor: picked === String(i) ? colors.primaryInk : colors.primary }]} />
                </PressableScale>
              ))}
            </View>
            {picked !== undefined ? Array.from({ length: [3, 2, 4][Number(picked)] }, (_, i) => row(`practice-deal-${i}`, `D-0${Number(picked) + 1}0${i + 1}`)) : null}
          </> : step === 1 ? <>
            {row('practice-sara-4321', t(lang, 'iB_sp24'), () => done())}
            {row('practice-sara-8765', t(lang, 'iB_sp25'), () => setHint(true))}
            {hint ? <Text accessibilityLiveRegion="polite" style={{ color: colors.muted }}>{t(lang, 'iB_sp26')}</Text> : null}
          </> : <>
            {row('practice-requirements', t(lang, 'iB_sp27'))}
            {row('practice-match', 'DEMO-01')}
          </>}
          {step === 0 && showCommands ? <CommandExamples lang={lang} name={isLive ? liveLeadName : undefined} onPick={(example) => { setHint(false); setText(example); }} /> : null}
          {step === 2 ? <Button label={t(lang, 'iB_sp28')} onPress={onClose} testID="practice-done" /> : null}
        </View>
      </ScrollView>
      <View style={[styles.composer, { borderColor: colors.border, backgroundColor: colors.bg }]}>
        <VoiceBar id="practice" label={t(lang, 'iB_sp29')} value={text}
          onChangeText={(value) => { setHint(false); setText(value); }} onSubmit={submit}
          placeholder={t(lang, 'iB_sp30')} onError={() => undefined} disabled={step !== 0} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: spacing.lg, paddingBottom: spacing.xl, gap: spacing.md },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  badge: { borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.sm, paddingHorizontal: spacing.sm, paddingVertical: spacing.xs },
  title: { fontSize: typeScale.display.fontSize, fontWeight: '800' },
  panel: { borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.card, padding: spacing.lg, gap: spacing.sm },
  row: { minHeight: 44, justifyContent: 'center', borderBottomWidth: StyleSheet.hairlineWidth },
  tap: { minHeight: 44, justifyContent: 'center' },
  composer: { borderTopWidth: StyleSheet.hairlineWidth, padding: spacing.md },
  chart: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-around' },
  column: { width: 64, minHeight: 44, alignItems: 'center', gap: spacing.xs },
  bar: { width: 32, borderRadius: radius.sm },
});
