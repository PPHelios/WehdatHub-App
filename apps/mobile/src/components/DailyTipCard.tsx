import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../api';
import { useAuth } from '../auth';
import { errorText } from '../errors';
import { t } from '../i18n';
import { enter, exit, layout } from '../motion';
import type { RootStackParams } from '../navigation';
import { meOptions } from '../queries';
import { useInSample } from '../sample';
import { openPrimarySearch } from '../searchLink';
import { OPEN } from '../targets';
import { spacing, useTheme } from '../theme';
import { AppText as Text } from './AppText';
import { Button } from './Button';
import { SectionCard } from './SectionCard';
import { toast } from './Toast';

type Nav = NativeStackNavigationProp<RootStackParams>;

/** Quiet daily unused-feature tip shown on Home only after First Steps closes. */
export function DailyTipCard() {
  const { colors } = useTheme();
  const nav = useNavigation<Nav>();
  const qc = useQueryClient();
  const lang = useAuth((s) => s.broker?.lang) ?? 'ar';
  const ar = lang !== 'en';
  const me = useQuery(meOptions()).data;
  const inSample = useInSample();
  const [offset, setOffset] = useState(0);
  const [busy, setBusy] = useState<'try' | 'got_it' | 'dismiss' | null>(null);

  const tips = me?.tips;
  if (inSample || me?.checklist?.open || !tips?.open || !tips.items?.length) return null;

  const len = tips.items.length;
  const idx = ((tips.index + offset) % len + len) % len;
  const tip = tips.items[idx];
  const count = ar ? `${idx + 1} من ${len}` : `${idx + 1} of ${len}`;

  const act = async (action: 'try' | 'got_it' | 'dismiss') => {
    if (busy) return;
    setBusy(action);
    try {
      await api.tips(action, tip.id);
      if (action === 'try') {
        if (tip.target === 'search_primary') openPrimarySearch(nav);
        else if (tip.target && OPEN[tip.target]) OPEN[tip.target](nav, { unitCode: tip.unitCode });
      } else {
        setOffset(0);
        await qc.invalidateQueries({ queryKey: ['me'] });
      }
    } catch (e) {
      toast(errorText(e, lang), true);
    } finally {
      setBusy(null);
    }
  };

  return (
    <Animated.View entering={enter()} exiting={exit} layout={layout}>
      <SectionCard
        testID="daily-tip-card"
        title={t(lang, 'tipTitle')}
        subtitle={count}
        action={<Button testID="daily-tip-dismiss" size="sm" variant="quiet" label={t(lang, 'tipHide')} loading={busy === 'dismiss'} disabled={busy !== null} onPress={() => { void act('dismiss'); }} />}
      >
        <View style={styles.copy}>
          <Text variant="body" weight="bold" style={{ color: colors.text }}>{tip.title}</Text>
          <Text variant="bodySm" style={{ color: colors.muted }}>{tip.body}</Text>
        </View>
        <View style={styles.actions}>
          <View style={styles.row}>
            {tip.target ? <Button testID="daily-tip-try" size="sm" label={t(lang, 'tipTry')} loading={busy === 'try'} disabled={busy !== null} onPress={() => { void act('try'); }} /> : null}
            <Button testID="daily-tip-got-it" size="sm" variant="secondary" label={t(lang, 'tipGotIt')} loading={busy === 'got_it'} disabled={busy !== null} onPress={() => { void act('got_it'); }} />
          </View>
          {len > 1 ? (
            <View style={styles.row}>
              <Button testID="daily-tip-prev" size="sm" variant="quiet" label={t(lang, 'tipBack')} disabled={busy !== null} onPress={() => setOffset((o) => o - 1)} />
              <Button testID="daily-tip-next" size="sm" variant="quiet" label={t(lang, 'tipNext')} disabled={busy !== null} onPress={() => setOffset((o) => o + 1)} />
            </View>
          ) : null}
        </View>
      </SectionCard>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  copy: { gap: spacing.xs },
  actions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
});
