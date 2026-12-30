import React, { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import type { RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { currentLang } from '../auth';
import { Button } from '../components/Button';
import { HubTabs, orderLeadTabs, type HubTabItem } from '../components/HubTabs';
import { ACTION_SCREENS, familyRows, hubRows, type MoreRow } from '../navFromServer';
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
  ReviewList: () => require('./ReviewListScreen').ReviewListScreen,
  UnitsConfirm: () => require('./UnitsConfirmScreen').UnitsConfirmScreen,
  Inbox: () => require('./InboxScreen').InboxScreen,
  LeadsList: () => require('./LeadsScreen').LeadsScreen,
  UnitsList: () => require('./UnitsScreen').UnitsScreen,
  MapList: () => require('./MapScreen').MapScreen,
  Owners: () => require('./OwnersScreen').OwnersScreen,
  Ads: () => require('./AdsScreens').AdsScreen,
  Compare: () => require('./MoreScreens').CompareScreen,
  PaymentOffers: () => require('./PaymentOffersScreen').PaymentOffersScreen,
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

/** Pages as tabs of one another; the ones that start a flow (add, import, ask) are buttons above. */
export function HubPages({ rows, first, testID, tabsID = 'section-hub-tabs' }: { rows: readonly MoreRow[]; first?: string; testID: string; tabsID?: string }) {
  const { colors } = useTheme();
  const lang = currentLang();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParams>>();
  const tabRows = rows.filter((r) => !ACTION_SCREENS.has(r.screen));
  const actions = rows.filter((r) => ACTION_SCREENS.has(r.screen));
  const tabs: readonly HubTabItem<string>[] = tabRows.map((r) => ({ id: r.id, label: r.label[lang], testID: `hub-tab-${r.id}` }));
  const [tab, setTab] = useState<string>(first ?? tabRows[0]?.id ?? '');
  const active = tabRows.find((r) => r.id === tab) ?? tabRows[0];
  useEffect(() => { if (active) navigation.setOptions({ headerTitle: active.label[lang] }); }, [active, lang, navigation]);
  const open = (screen: MoreScreenName) => (screen === 'Ask' ? openPrimarySearch(navigation) : navigation.navigate(screen as never));
  const Inline = active ? INLINE[active.screen]?.() : undefined;
  return (
    <View testID={testID} style={[styles.flex, { backgroundColor: colors.bg }]}>
      {tabs.length > 1 ? <HubTabs tabs={testID === 'section-hub-clients' ? orderLeadTabs(tabs) : tabs} active={active?.id ?? ''} onSelect={setTab} testID={tabsID} /> : null}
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

/** One More section or page family from the server menu, its pages as tabs in the website's order. */
export function SectionHubScreen() {
  const { nav, rights } = useRightsState();
  const route = useRoute<RouteProp<RootStackParams, 'SectionHub'>>();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParams>>();
  const { section, family, initialItem } = route.params;
  const rows = family ? familyRows(nav, rights, family) : hubRows(nav, rights, section)?.rows ?? [];
  const gone = !rows.length;

  // The section left the menu (rights changed while open): go back rather than show an empty page.
  useEffect(() => { if (gone && navigation.canGoBack()) navigation.goBack(); }, [gone, navigation]);
  return gone ? null : <HubPages rows={rows} first={initialItem} testID={`section-hub-${section}`} />;
}

/** A bottom-bar page with the pages of its family as tabs above it (Leads: Pipeline, Portal enquiries). Alone, it is the page itself. */
export function withFamily(family: string, Page: React.ComponentType): React.ComponentType {
  return function FamilyPage() {
    const { nav, rights } = useRightsState();
    const rows = familyRows(nav, rights, family);
    return rows.length > 1 ? <HubPages rows={rows} first={family} testID={`family-${family}`} tabsID={`family-tabs-${family}`} /> : <Page />;
  };
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, paddingHorizontal: spacing.lg, paddingTop: spacing.sm },
});
