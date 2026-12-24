import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { Rights } from '@wehdathub/shared';
import { api } from '../api';
import { track } from '../analytics';
import { currentLang, useAuth } from '../auth';
import { AppText as Text } from '../components/AppText';
import { Button } from '../components/Button';
import { Logo } from '../components/Logo';
import { t } from '../i18n';
import { enter } from '../motion';
import type { RootStackParams } from '../navigation';
import { meOptions } from '../queries';
import { spacing, useTheme } from '../theme';
import { useTour } from '../tour';

export const welcomeKey = (brokerId: string) => `wehdathub.welcomeSeen:${brokerId}`;

// Answers already given, so coming back from the sample office doesn't show the "checking" page again.
const known = new Set<string>();

/** Whether this broker still has to see the welcome: 'checking' until storage answers. A storage failure counts as seen. */
export function useWelcomeState(brokerId?: string): 'checking' | 'show' | 'done' {
  const [state, setState] = useState<{ id?: string; v: 'show' | 'done' }>(() => (brokerId && known.has(brokerId) ? { id: brokerId, v: 'done' } : { v: 'done' }));
  useEffect(() => {
    if (!brokerId) return undefined;
    let live = true;
    const answer = (v: 'show' | 'done') => {
      if (v === 'done') known.add(brokerId);
      if (live) setState({ id: brokerId, v });
    };
    AsyncStorage.getItem(welcomeKey(brokerId)).then((seen) => answer(seen ? 'done' : 'show')).catch(() => answer('done'));
    return () => { live = false; };
  }, [brokerId]);
  return brokerId && state.id !== brokerId ? 'checking' : state.v;
}

/** Where the broker lands after the welcome. Data entry starts on AddUnit; everyone else lands on Home so they can explore or pick their first step. */
export function welcomeTarget(rights: Rights, _solo: boolean, _unitCount: number): 'AddUnit' | 'Tabs' {
  if (rights.dataEntry) return 'AddUnit';
  return 'Tabs';
}

/** One calm page shown once per broker after the first sign-in: take the tour of the sample office, or go straight to their own account. */
export function WelcomeScreen() {
  const { colors } = useTheme();
  const lang = currentLang();
  const nav = useNavigation<NativeStackNavigationProp<RootStackParams>>();
  const qc = useQueryClient();
  const brokerId = useAuth((s) => s.broker?.id);
  const insets = useSafeAreaInsets();
  const offered = useQuery(meOptions()).data?.sample?.available === true;
  const busy = useRef(false);

  const land = async () => {
    let target: 'AddUnit' | 'Tabs' = 'Tabs';
    try {
      const me = await qc.fetchQuery(meOptions());
      const solo = Boolean(me.workspace?.solo);
      const counts = !me.rights.dataEntry && (me.rights.agencyOwner || me.rights.manager || solo);
      target = welcomeTarget(me.rights, solo, counts ? (await api.units()).total : 1);
    } catch {
      // Could not tell the role: the tabs are always a safe landing.
    }
    nav.reset({ index: target === 'AddUnit' ? 1 : 0, routes: target === 'AddUnit' ? [{ name: 'Tabs' }, { name: 'AddUnit' }] : [{ name: 'Tabs' }] });
  };

  const finish = async (skipped: boolean, tour = false) => {
    if (busy.current) return;
    busy.current = true;
    if (brokerId) {
      await AsyncStorage.setItem(welcomeKey(brokerId), '1').catch(() => undefined);
      known.add(brokerId);
    }
    track('welcome_completed', { skipped: skipped ? 1 : 0 });
    // The sample office draws the pages again by itself; only when it can't be opened does this page move on.
    if (tour && (await useTour.getState().start())) return;
    await land();
  };

  return (
    <View testID="welcome" style={[styles.screen, { backgroundColor: colors.bg, paddingTop: insets.top + spacing.sm, paddingBottom: insets.bottom + spacing.lg }]}>
      <Animated.View entering={enter()} style={styles.body}>
        <Logo bilingual />
        <Text variant="title" style={[styles.center, { color: colors.text }]}>{t(lang, 'welcomeTitle')}</Text>
        {offered ? <Text variant="body" style={[styles.center, { color: colors.muted }]}>{t(lang, 'welcomeLine')}</Text> : null}
      </Animated.View>
      <Animated.View entering={enter(2)} style={styles.cta}>
        {offered ? (
          <>
            <Button testID="welcome-tour" label={t(lang, 'tourStart')} onPress={() => finish(false, true)} />
            <Button testID="welcome-skip" variant="quiet" label={t(lang, 'welcomeSkip')} onPress={() => finish(true)} />
          </>
        ) : (
          <Button testID="welcome-next" label={t(lang, 'welcomeStart')} onPress={() => finish(false)} />
        )}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  body: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.xl, gap: spacing.lg },
  center: { textAlign: 'center' },
  cta: { paddingHorizontal: spacing.xl, gap: spacing.sm, alignSelf: 'center', width: '100%', maxWidth: 420 },
});
