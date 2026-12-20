import React, { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import type { RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { currentLang } from '../auth';
import { Button } from '../components/Button';
import { HubTabs, orderLeadTabs, type HubTabItem } from '../components/HubTabs';
import { ACTION_SCREENS, hubRows } from '../navFromServer';
import { useRightsState } from '../rights';
import type { MoreScreenName } from '../roleNav';
import type { RootStackParams } from '../navigation';
import { openPrimarySearch } from '../searchLink';
import { spacing, useTheme } from '../theme';

/** Screens a section hub draws in place, loaded only when their tab opens. Anything else opens as its own page. */
const INLINE: Partial<Record<MoreScreenName, () => React.ComponentType>> = {
  Calendar: () => require('./CalendarScreen').CalendarScreen,
  Pipeline: () => require('./PipelineScreen').PipelineScreen,
  ClientRequests: () => require('./ClientRequestsScreen').ClientRequestsScreen,
  ColdCalls: () => require('./ColdCallsScreen').ColdCallsScreen,
  Portal: () => require('./DealsScreens').PortalScreen,
  Inbox: () => require('./InboxScreen').InboxScreen,
  LeadsList: () => require('./LeadsScreen').LeadsScreen,
  UnitsList: () => require('./UnitsScreen').UnitsScreen,
  MapList: () => require('./MapScreen').MapScreen,
  Owners: () => require('./OwnersScreen').OwnersScreen,
  Ads: () => require('./AdsScreens').AdsScreen,
  Compare: () => require('./MoreScreens').CompareScreen,
  Projects: () => require('./CatalogueScreens').ProjectsScreen,
  Library: () => require('./MoreScreens').LibraryScreen,
  Prices: () => require('./InsightsScreens').PricesScreen,
  SentLinks: () => require('./DealsScreens').LinksScreen,
  Leases: () => require('./LeasesScreen').LeasesScreen,
  SavedSearches: () => require('./SavedSearchesScreen').SavedSearchesScreen,
  Deals: () => require('./DealsScreens').DealsScreen,
  Commissions: () => require('./DealsScreens').CommissionsScreen,
  Team: () => require('./TeamScreen').TeamScreen,
  LeadRules: () => require('./LeadRulesScreen').LeadRulesScreen,
  Requests: () => require('./RequestsScreen').RequestsScreen,
  Dashboard: () => require('./InsightsScreens').DashboardScreen,
  WinLoss: () => require('./InsightsScreens').WinLossScreen,
  Campaigns: () => require('./CampaignsScreens').CampaignsScreen,
  Sources: () => require('./DealsScreens').SourcesScreen,
  ActivityLog: () => require('./RequestsScreen').ActivityLogScreen,
  Notifications: () => require('./NotificationsScreen').NotificationsScreen,
  Usage: () => require('./MoreScreens').UsageScreen,
  Plan: () => require('./MoreScreens').PlanScreen,
  Report: () => require('./InsightsScreens').ReportScreen,
};

/**
 * One More section from the server menu: its rows as tabs (the same order as the website's sidebar),
 * and the rows that start a flow (add, import, ask) as buttons above.
 */
export function SectionHubScreen() {
  const { colors } = useTheme();
  const lang = currentLang();
  const { nav, rights } = useRightsState();
  const route = useRoute<RouteProp<RootStackParams, 'SectionHub'>>();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParams>>();
  const hub = hubRows(nav, rights, route.params.section);
  const rows = hub?.rows ?? [];
  const tabRows = rows.filter((r) => !ACTION_SCREENS.has(r.screen));
  const actions = rows.filter((r) => ACTION_SCREENS.has(r.screen));
  const tabs: readonly HubTabItem<string>[] = tabRows.map((r) => ({ id: r.id, label: r.label[lang], testID: `hub-tab-${r.id}` }));
  const [tab, setTab] = useState<string>(route.params.initialItem ?? tabRows[0]?.id ?? '');
  const active = tabRows.find((r) => r.id === tab) ?? tabRows[0];
  const open = (screen: MoreScreenName) => (screen === 'Ask' ? openPrimarySearch(navigation) : navigation.navigate(screen as never));
  const Inline = active ? INLINE[active.screen]?.() : undefined;

  // The section left the menu (rights changed while open): go back rather than show an empty page.
  useEffect(() => { if (!hub && navigation.canGoBack()) navigation.goBack(); }, [hub, navigation]);
  if (!hub) return null;
  return (
    <View testID={`section-hub-${route.params.section}`} style={[styles.flex, { backgroundColor: colors.bg }]}>
      {tabs.length > 1 ? <HubTabs tabs={route.params.section === 'clients' ? orderLeadTabs(tabs) : tabs} active={active?.id ?? ''} onSelect={setTab} testID="section-hub-tabs" /> : null}
      {actions.length ? (
        <View style={styles.actions}>
          {actions.map((r) => <Button key={r.id} testID={`hub-action-${r.id}`} label={r.label[lang]} variant="secondary" size="sm" onPress={() => open(r.screen)} />)}
        </View>
      ) : null}
      <View style={styles.flex}>
        {Inline ? <Inline /> : active ? (
          <View style={styles.actions}>
            <Button testID={`hub-open-${active.id}`} label={active.label[lang]} onPress={() => open(active.screen)} />
          </View>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, paddingHorizontal: spacing.lg, paddingTop: spacing.sm },
});
