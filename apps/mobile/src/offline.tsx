import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText as Text } from './components/AppText';
import NetInfo from '@react-native-community/netinfo';
import { onlineManager } from '@tanstack/react-query';
import { SafeAreaInsetsContext, useSafeAreaInsets, type EdgeInsets } from 'react-native-safe-area-context';
import { currentLang } from './auth';
import { t } from './i18n';
import { sx } from './sharedStyles';
import { spacing, useTheme } from './theme';

const PhoneInsets = createContext<EdgeInsets | null>(null);
/** The phone's own safe edges, for a full-screen window that covers the offline banner. */
export function usePhoneInsets(): EdgeInsets {
  const here = useSafeAreaInsets();
  return useContext(PhoneInsets) ?? here;
}

/** Tells react-query when the phone is offline, and shows a banner above the app meanwhile: the pages move down, so it never covers a header. Saved lists stay readable. */
export function OfflineFrame({ children }: { children: React.ReactNode }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [offline, setOffline] = useState(false);
  useEffect(() => {
    return NetInfo.addEventListener((s) => {
      const off = s.isConnected === false || s.isInternetReachable === false;
      setOffline(off);
      onlineManager.setOnline(!off);
    });
  }, []);
  const inner = useMemo(() => (offline ? { ...insets, top: 0 } : insets), [offline, insets]);
  return (
    <View style={sx.flex1}>
      {offline ? (
        <Text accessibilityRole="alert" style={[styles.bar, { backgroundColor: colors.danger, color: colors.onDanger, paddingTop: insets.top + spacing.xs }]}>
          {t(currentLang(), 'offlineBanner')}
        </Text>
      ) : null}
      <PhoneInsets.Provider value={insets}>
        <SafeAreaInsetsContext.Provider value={inner}>
          <View style={sx.flex1}>{children}</View>
        </SafeAreaInsetsContext.Provider>
      </PhoneInsets.Provider>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { textAlign: 'center', paddingBottom: spacing.xs, fontWeight: '700', fontSize: 14 },
});
