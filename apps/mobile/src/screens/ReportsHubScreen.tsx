import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useRoute } from '@react-navigation/native';
import type { RouteProp } from '@react-navigation/native';
import { currentLang } from '../auth';
import { HubTabs, type HubTabItem } from '../components/HubTabs';
import { t } from '../i18n';
import { hasNavApp, useRights, useRightsState } from '../rights';
import { DashboardScreen, WinLossScreen } from './InsightsScreens';
import { SourcesScreen } from './DealsScreens';
import { CampaignsScreen } from './CampaignsScreens';
import { ActivityLogScreen } from './RequestsScreen';
import { MarketScreen } from './MarketScreen';
import type { RootStackParams } from '../navigation';
import { useTheme } from '../theme';

export type ReportsHubTab = 'dashboard' | 'winloss' | 'campaigns' | 'sources' | 'activity' | 'market';

export function ReportsHubScreen() {
  const { colors } = useTheme();
  const lang = currentLang();
  const { nav, workspace } = useRightsState();
  const rights = useRights();
  const isSolo = Boolean(workspace?.solo || workspace?.mode === 'solo');
  const route = useRoute<RouteProp<RootStackParams, 'ReportsHub'>>();
  const [tab, setTab] = useState<ReportsHubTab>(route.params?.initialTab ?? 'dashboard');

  const tabs: readonly HubTabItem<ReportsHubTab>[] = [
    { id: 'dashboard', label: t(lang, isSolo ? 'hb_myStats' : 'hb_agencyDash'), testID: 'hub-tab-dashboard' },
    ...((nav ? hasNavApp(nav, 'WinLoss') : !isSolo) ? [{ id: 'winloss' as const, label: t(lang, 'hb_winLoss'), testID: 'hub-tab-winloss' }] : []),
    ...((nav ? hasNavApp(nav, 'Campaigns') : rights.manager || rights.agencyOwner) ? [{ id: 'campaigns' as const, label: t(lang, 'campaigns'), testID: 'hub-tab-campaigns' }] : []),
    ...((nav ? hasNavApp(nav, 'Sources') : !isSolo) ? [{ id: 'sources' as const, label: t(lang, 'hb_sources'), testID: 'hub-tab-sources' }] : []),
    ...((nav ? hasNavApp(nav, 'ActivityLog') : !isSolo) ? [{ id: 'activity' as const, label: t(lang, 'hb_activity'), testID: 'hub-tab-activity' }] : []),
    ...(workspace?.analytics && (rights.manager || rights.agencyOwner) ? [{ id: 'market' as const, label: t(lang, 'mk_title'), testID: 'hub-tab-market' }] : []),
  ];
  const activeTab: ReportsHubTab = tabs.some((x) => x.id === tab) ? tab : (tabs[0]?.id ?? 'dashboard');
  const selectTab = (next: ReportsHubTab) => {
    if (next === activeTab) return;
    setTab(next);
  };

  return (
    <View style={[styles.flex, { backgroundColor: colors.bg }]}>
      <HubTabs tabs={tabs} active={activeTab} onSelect={selectTab} testID="reports-hub-tabs" />
      <View style={styles.flex}>
        {activeTab === 'dashboard' ? <DashboardScreen /> : null}
        {activeTab === 'winloss' ? <WinLossScreen /> : null}
        {activeTab === 'campaigns' ? <CampaignsScreen /> : null}
        {activeTab === 'sources' ? <SourcesScreen /> : null}
        {activeTab === 'activity' ? <ActivityLogScreen /> : null}
        {activeTab === 'market' ? <MarketScreen /> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
});
