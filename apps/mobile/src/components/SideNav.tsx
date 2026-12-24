import React from 'react';
import { PressableScale } from './PressableScale';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { AppText as Text } from './AppText';
import { Avatar, hidesAvatar } from './Avatar';
import { Logo } from './Logo';
import { currentLang, useAuth } from '../auth';
import { FONT_BOLD } from '../fonts';
import { t, type StringKey } from '../i18n';
import { radius, spacing, useTheme } from '../theme';

export const SIDE_NAV_WIDTH = 232;

const ROLE_KEY: Record<string, StringKey> = { owner: 'sideRole_owner', manager: 'sideRole_manager', admin: 'sideRole_manager', broker: 'sideRole_broker', agent: 'sideRole_broker', team_lead: 'sideRole_team_lead', data_entry: 'sideRole_data_entry' };

/** The tab bar on tablets and landscape iPads: the same tabs as the bottom bar, in a column on the start side. */
export function SideNav({ state, descriptors, navigation }: BottomTabBarProps) {
  const { colors } = useTheme();
  const broker = useAuth((s) => s.broker);
  const lang = currentLang();
  // In the sample office its bar stands above and already takes the status bar space.
  const inSample = useAuth((s) => s.own !== null && s.own !== undefined);
  const role = broker?.role ? (ROLE_KEY[broker.role] ? t(lang, ROLE_KEY[broker.role]) : broker.role) : '';
  return (
    <SafeAreaView edges={inSample ? ['bottom'] : ['top', 'bottom']} testID="side-nav" style={[styles.nav, { backgroundColor: colors.card, borderEndColor: colors.border }]}>
      <View style={styles.logo}><Logo compact landing size={0.6} /></View>
      <ScrollView style={styles.flex} contentContainerStyle={styles.items}>
        {state.routes.map((route, i) => {
          const { options } = descriptors[route.key];
          const focused = state.index === i;
          const color = focused ? colors.primaryInk : colors.muted;
          const label = typeof options.title === 'string' ? options.title : route.name;
          const press = () => {
            const e = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
            if (!e.defaultPrevented && !focused) navigation.navigate(route.name, route.params);
          };
          return (
            <PressableScale soft key={route.key} testID={`side-${route.name}`} accessibilityRole="tab" accessibilityState={{ selected: focused }} accessibilityLabel={label} onPress={press}
              style={[styles.item, { borderColor: focused ? colors.primaryText : 'transparent' }, focused && { backgroundColor: colors.primarySoft }]}>
              {options.tabBarIcon?.({ focused, color, size: 22 })}
              <Text numberOfLines={1} style={[focused ? styles.labelOn : styles.labelOff, { color }]}>{label}</Text>
            </PressableScale>
          );
        })}
      </ScrollView>
      <PressableScale soft testID="side-profile" accessibilityRole="button" accessibilityLabel={t(lang, 'sideSettings')} accessibilityValue={{ text: broker?.name ?? '' }} onPress={() => navigation.navigate('Settings' as never)}
        style={[styles.profile, { borderTopColor: colors.border }]}>
        <Avatar name={broker?.name ?? null} uri={broker?.avatarUrl} size={40} hidden={hidesAvatar(broker?.role)} />
        <View style={styles.flex}>
          <Text numberOfLines={1} weight="bold" style={{ color: colors.text }}>{broker?.name ?? ''}</Text>
          <Text numberOfLines={1} variant="caption" style={{ color: colors.muted }}>{role}</Text>
        </View>
      </PressableScale>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  nav: { width: SIDE_NAV_WIDTH, borderEndWidth: StyleSheet.hairlineWidth, paddingHorizontal: spacing.md },
  logo: { paddingVertical: spacing.lg, alignItems: 'flex-start' },
  labelOn: { fontFamily: FONT_BOLD, fontWeight: '800', flex: 1 },
  labelOff: { fontFamily: FONT_BOLD, fontWeight: '600', flex: 1 },
  items: { gap: spacing.xs },
  item: { borderWidth: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 44, paddingHorizontal: spacing.md, borderRadius: radius.md },
  profile: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md, borderTopWidth: StyleSheet.hairlineWidth },
});
