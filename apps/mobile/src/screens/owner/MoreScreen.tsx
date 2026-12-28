import React from 'react';
import { ScrollView } from 'react-native';
import { currentLang } from '../../auth';
import type { IconName } from '../../components/Icon';
import { HomeRow } from '../../components/HomeRow';
import { workAsBroker } from '../../ownerDash';
import { odt, type OwnerKey } from '../../ownerDashText';
import { useTheme } from '../../theme';
import { ownerOnly, ownerStyles, useOwnerNav } from './parts';

const PAGES: { to: string; icon: IconName; title: OwnerKey; hint: OwnerKey }[] = [
  { to: 'OwnerGrowth', icon: 'trend', title: 'growth', hint: 'growthHint' },
  { to: 'OwnerQuality', icon: 'gauge', title: 'quality', hint: 'qualityHint' },
  { to: 'OwnerSettings', icon: 'tools', title: 'settings', hint: 'settingsHint' },
  { to: 'SettingsHub', icon: 'settings', title: 'accountSettings', hint: 'accountHint' },
];

/** The rest of the owner's pages, and the way to the broker's own tabs. */
export const OwnerMoreScreen = ownerOnly(function OwnerMore() {
  const { colors } = useTheme();
  const lang = currentLang();
  const navigate = useOwnerNav();
  return (
    <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={ownerStyles.page}>
      <HomeRow testID="owner-more-OwnerSupport" icon="chat" title={lang === 'en' ? 'Support Desk' : 'الدعم الفني'} detail={lang === 'en' ? 'Tickets, labels, search, and trends' : 'التذاكر، الوسوم، البحث والرسوم البيانية'} onPress={() => navigate('OwnerSupport')} />
      {PAGES.map((p) => <HomeRow key={p.to} testID={`owner-more-${p.to}`} icon={p.icon} title={odt(lang, p.title)} detail={odt(lang, p.hint)} onPress={() => navigate(p.to)} />)}
      <HomeRow testID="work-as-broker" icon="key" title={odt(lang, 'workAsBroker')} detail={odt(lang, 'workAsBrokerHint')} onPress={() => workAsBroker(navigate)} />
    </ScrollView>
  );
});
