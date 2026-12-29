import { SafeAreaView } from 'react-native-safe-area-context';
import { PhotoTransitionPage } from './components/SharedPhoto';
import { PressableScale } from './components/PressableScale';
import { pageSlide } from './direction';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import type { AssistantMode, CommissionView, HomeScope, LeadQueue, LeadTab, PortalEnquiryRead, ReviewListItem, UnitFields, UploadFile } from '@wehdathub/shared';
import { rl } from './reviewText';
import { py } from './paymentText';
import type { SharedItems } from './share';
import { trackScreen } from './analytics';
import { DarkTheme, DefaultTheme, NavigationContainer, createNavigationContainerRef, useNavigation, useRoute } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import type { BottomTabBarProps, BottomTabNavigationOptions } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useAuth, currentLang } from './auth';
import { BottomSafe } from './components/BottomSafe';
import { PlanBanner } from './components/PlanBanner';
import { SampleFrame } from './components/SampleBar';
import { Icon } from './components/Icon';
import { FAB_TEST_ID, FloatingTabBar } from './components/FloatingTabBar';
import { SideNav } from './components/SideNav';
import { HelpButton, type GuideSlug } from './components/HelpButton';
import { MenuButton } from './components/MenuButton';
import { NotificationBell, inboxUnreadOptions } from './components/NotificationBell';
import { isBusy } from './busy';
import { ChoiceSheet, sheetOpen, type ChoiceAsk } from './components/Sheet';
import type { IconName } from './components/Icon';
import { Logo } from './components/Logo';
import { FONT_BOLD } from './fonts';
import { LeadsScreen } from './screens/LeadsScreen';
import { MapScreen } from './screens/MapScreen';
import { LoginScreen } from './screens/LoginScreen';
import { MoreScreen } from './screens/MoreScreen';
import { TeamScreen } from './screens/TeamScreen';
import { OwnersScreen } from './screens/OwnersScreen';
import { PlanScreen } from './screens/MoreScreens';
import { pt } from './projectText';
import { HeaderWash } from './components/HeaderWash';
import type { HomeColdOutputFilter } from '@wehdathub/shared';
import { ColdCallOutputsScreen } from './components/ColdCallOutputs';
import { CashActivityScreen } from './screens/CashActivityScreen';
import { adt } from './adText';
import { DashboardScreen, type DashboardTab } from './screens/InsightsScreens';
import { SearchScreen } from './screens/SearchScreen';
import { UnitsScreen } from './screens/UnitsScreen';
import { CalendarScreen } from './screens/CalendarScreen';
import { withFamily } from './screens/SectionHubScreen';
import { WelcomeScreen, useWelcomeState } from './screens/WelcomeScreen';
import { narrow, useWide } from './layout';
import { useRightsState } from './rights';
import { openPrimarySearch } from './searchLink';
import { TAB_TITLE } from './roleNav';
import { tabPlan } from './navFromServer';
import type { TabKey } from './roleNav';

function SearchTab() {
  const p = useRoute().params as { mode?: AssistantMode; at?: number } | undefined;
  return <SearchScreen initialMode={p?.mode} modeStamp={p?.at} />;
}
const SearchCentred = narrow(SearchTab);
/** Side by side with its chat panel on a big tablet, so it needs the whole width there. */
function SearchNarrow() {
  return useWide() ? <SearchTab /> : <SearchCentred />;
}
type MoreSectionLink = { key: string; title: string; family?: string };
const openMore = (nav: NativeStackNavigationProp<RootStackParams>, s: string, section?: MoreSectionLink) => {
  if (section) return nav.navigate('SectionHub', section.family ? { section: section.key, title: section.title, family: section.family, initialItem: section.key } : { section: section.key, title: section.title });
  // The owner's pages are tabs of their own, not a page on top of the broker's.
  if (s === 'Platform') return openPlace(nav.navigate as never, { name: 'Tabs', params: { screen: 'OwnerToday' } });
  return s === 'Ask' ? openPrimarySearch(nav) : nav.navigate(s as never);
};
function MoreTab() {
  const nav = useNavigation<NativeStackNavigationProp<RootStackParams>>();
  return <MoreScreen onOpen={(s) => openMore(nav, s)} onOpenSection={(key, title, family) => openMore(nav, 'SectionHub', { key, title, family })} />;
}
const MoreNarrow = narrow(MoreTab);
function SettingsTab() {
  const nav = useNavigation<NativeStackNavigationProp<RootStackParams>>();
  return <MoreScreen mode="settings" onOpen={(s) => openMore(nav, s)} />;
}
const SettingsNarrow = narrow(SettingsTab);
const TeamNarrow = narrow(TeamScreen);

/**
 * Stack screens opened rarely are loaded on first visit, not at startup. The component is built once and kept, so the screen is not
 * remounted on every render; `wrap` gives it the same readable-width frame as before.
 */
function lazy(load: () => React.ComponentType<any>, wrap = false): () => React.ComponentType<any> {
  let c: React.ComponentType<any> | undefined;
  return () => (c ??= wrap ? narrow(load()) : load());
}
const lazyScreens = {
  Unit: lazy(() => require('./screens/UnitScreen').UnitScreen, true),
  Lead: lazy(() => require('./screens/LeadScreen').LeadScreen, true),
  Contacts: lazy(() => require('./screens/ContactsScreen').ContactsScreen),
  NewLead: lazy(() => require('./screens/NewLeadScreen').NewLeadScreen, true),
  Calendar: lazy(() => require('./screens/CalendarScreen').CalendarScreen),
  // The old "sent links" route (More menu, server links) opens the one links screen with filters and per-open details.
  SentLinks: lazy(() => require('./screens/DealsScreens').LinksScreen, true),
  ReviewList: lazy(() => require('./screens/ReviewListScreen').ReviewListScreen, true),
  ClientRequests: lazy(() => require('./screens/ClientRequestsScreen').ClientRequestsScreen, true),
  Inbox: lazy(() => require('./screens/InboxScreen').InboxScreen, true),
  Notifications: lazy(() => require('./screens/NotificationsScreen').NotificationsScreen, true),
  TeamMember: lazy(() => require('./screens/TeamScreen').TeamMemberScreen, true),
  Owner: lazy(() => require('./screens/OwnersScreen').OwnerScreen),
  Requests: lazy(() => require('./screens/RequestsScreen').RequestsScreen),
  ActivityLog: lazy(() => require('./screens/RequestsScreen').ActivityLogScreen),
  SavedSearches: lazy(() => require('./screens/SavedSearchesScreen').SavedSearchesScreen),
  Leases: lazy(() => require('./screens/LeasesScreen').LeasesScreen),
  Pipeline: lazy(() => require('./screens/PipelineScreen').PipelineScreen),
  ColdCalls: lazy(() => require('./screens/ColdCallsScreen').ColdCallsScreen, true),
  ColdCallSheet: lazy(() => require('./screens/ColdCallSheetScreen').ColdCallSheetScreen),
  LeadRules: lazy(() => require('./screens/LeadRulesScreen').LeadRulesScreen),
  TeamPolicy: lazy(() => require('./screens/TeamPolicyScreen').TeamPolicyScreen),
  UnitsConfirm: lazy(() => require('./screens/UnitsConfirmScreen').UnitsConfirmScreen),
  UnitReports: lazy(() => require('./screens/UnitReportsScreen').UnitReportsScreen),
  CatalogueUpdates: lazy(() => require('./screens/CatalogueUpdatesScreen').CatalogueUpdatesScreen),
  PriceSheet: lazy(() => require('./screens/CatalogueUpdatesScreen').PriceSheetScreen),
  Invite: lazy(() => require('./screens/InviteScreen').InviteScreen),
  Prices: lazy(() => require('./screens/InsightsScreens').PricesScreen),
  WinLoss: lazy(() => require('./screens/InsightsScreens').WinLossScreen),
  Report: lazy(() => require('./screens/InsightsScreens').ReportScreen),
  Deals: lazy(() => require('./screens/DealsScreens').DealsScreen),
  Commissions: lazy(() => require('./screens/DealsScreens').CommissionsScreen),
  Sources: lazy(() => require('./screens/DealsScreens').SourcesScreen),
  Campaigns: lazy(() => require('./screens/CampaignsScreens').CampaignsScreen),
  CampaignDetail: lazy(() => require('./screens/CampaignsScreens').CampaignDetailScreen),
  Portal: lazy(() => require('./screens/DealsScreens').PortalScreen),
  PortalEnquiry: lazy(() => require('./screens/PortalEnquiryScreen').PortalEnquiryScreen),
  Links: lazy(() => require('./screens/DealsScreens').LinksScreen),
  Projects: lazy(() => require('./screens/CatalogueScreens').ProjectsScreen),
  Project: lazy(() => require('./screens/CatalogueScreens').ProjectScreen),
  ProjectForm: lazy(() => require('./screens/ProjectFormScreen').ProjectFormScreen),
  Library: lazy(() => require('./screens/MoreScreens').LibraryScreen),
  PrepareAd: lazy(() => require('./screens/PrepareAdScreen').PrepareAdScreen),
  Ads: lazy(() => require('./screens/AdsScreens').AdsScreen),
  AdsCompound: lazy(() => require('./screens/AdsScreens').AdsCompoundScreen),
  Compare: lazy(() => require('./screens/MoreScreens').CompareScreen),
  PaymentCalculator: lazy(() => require('./screens/PaymentCalculatorScreen').PaymentCalculatorScreen, true),
  PaymentOffer: lazy(() => require('./screens/PaymentOfferScreen').PaymentOfferScreen, true),
  PaymentOffers: lazy(() => require('./screens/PaymentOffersScreen').PaymentOffersScreen, true),
  BudgetFit: lazy(() => require('./screens/BudgetFitScreen').BudgetFitScreen, true),
  Usage: lazy(() => require('./screens/MoreScreens').UsageScreen),
  ConnectTelegram: lazy(() => require('./screens/ConnectTelegramScreen').ConnectTelegramScreen),
  OwnerAgency: lazy(() => require('./screens/owner/AgencyScreen').OwnerAgencyScreen, true),
  OwnerGrowth: lazy(() => require('./screens/owner/GrowthScreen').OwnerGrowthScreen, true),
  OwnerQuality: lazy(() => require('./screens/owner/QualityScreen').OwnerQualityScreen, true),
  OwnerSettings: lazy(() => require('./screens/owner/SettingsScreen').OwnerSettingsScreen, true),
  OwnerAnnounce: lazy(() => require('./screens/owner/ActionScreens').OwnerAnnounceScreen, true),
  OwnerNewAgency: lazy(() => require('./screens/owner/ActionScreens').OwnerNewAgencyScreen, true),
  OwnerDeletions: lazy(() => require('./screens/owner/DeletionsScreen').OwnerDeletionsScreen, true),
  OwnerSupport: lazy(() => require('./screens/owner/SupportScreen').OwnerSupportScreen, true),
  Support: lazy(() => require('./screens/SupportScreen').SupportScreen, true),
  SupportTicket: lazy(() => require('./screens/SupportScreen').SupportTicketScreen, true),
  AddUnit: lazy(() => require('./screens/AddUnitScreen').AddUnitScreen, true),
  WhatsAppImport: lazy(() => require('./screens/WhatsAppImportScreen').WhatsAppImportScreen, true),
  ClientsHub: lazy(() => require('./screens/ClientsHubScreen').ClientsHubScreen),
  SectionHub: lazy(() => require('./screens/SectionHubScreen').SectionHubScreen),
  ProjectsHub: lazy(() => require('./screens/ProjectsHubScreen').ProjectsHubScreen),
  TrackingHub: lazy(() => require('./screens/TrackingHubScreen').TrackingHubScreen),
  DealsHub: lazy(() => require('./screens/DealsHubScreen').DealsHubScreen),
  AdminHub: lazy(() => require('./screens/AdminHubScreen').AdminHubScreen),
  ReportsHub: lazy(() => require('./screens/ReportsHubScreen').ReportsHubScreen),
  SettingsHub: lazy(() => require('./screens/SettingsHubScreen').SettingsHubScreen),
};
/** The platform owner's tabs. Loaded on first visit too: nobody else ever needs them. */
const ownerTabScreens: Record<OwnerTabKey, () => React.ComponentType<any>> = {
  OwnerToday: lazy(() => require('./screens/owner/TodayScreen').OwnerTodayScreen, true),
  OwnerAgencies: lazy(() => require('./screens/owner/AgenciesScreen').OwnerAgenciesScreen, true),
  OwnerMoney: lazy(() => require('./screens/owner/MoneyScreen').OwnerMoneyScreen, true),
  OwnerProblems: lazy(() => require('./screens/owner/ProblemsScreen').OwnerProblemsScreen, true),
  OwnerMore: lazy(() => require('./screens/owner/MoreScreen').OwnerMoreScreen, true),
};
import { OWNER_TABS, openPlace, ownerTabLabel, ownerTabs, type OwnerTabKey, type OwnerTabParams } from './ownerDash';
import { odt } from './ownerDashText';
import { usePrefs } from './prefs';
import { t } from './i18n';
import { useTheme } from './theme';
import { sx } from './sharedStyles';
import type { PeriodChoice } from './components/FilterPicker';

export type AddUnitParams = {
  text?: string; photos?: UploadFile[]; voices?: UploadFile[];
  /** Code of the unit to edit; the screen then edits instead of adding. */ edit?: string;
  /** With edit: the section to open at (1 place, 2 size and price, 4 owner and photos; 'photos' the photos themselves). */ at?: 1 | 2 | 'photos';
  /** Opened from the WhatsApp import: start empty (the person's own saved draft is left alone), and when saved go back to the import list. */ fresh?: boolean; importId?: string; coldCallRowId?: string; /** Opened from the review list (with fresh): saving takes this item off it. */ reviewItem?: string;
  /** The import reads by rules only: the message is never sent to AI. */ noAi?: boolean;
  /** The post as the import read it (the server's rules reader): the form opens with these fields filled. */ fields?: UnitFields;
  /** The code the post writes: filled even when the reader could not be reached. */ code?: string;
};
export type RootStackParams = { Tabs: { screen: OwnerTabKey; params?: OwnerTabParams } | undefined; OwnerAgency: { id: string; name?: string }; OwnerGrowth: undefined; OwnerQuality: undefined; OwnerSettings: undefined; OwnerAnnounce: undefined; OwnerNewAgency: undefined; OwnerDeletions: undefined; OwnerSupport: undefined; Support: undefined; SupportTicket: { id: number }; Campaigns: undefined; CampaignDetail: { id?: string }; CatalogueUpdates: undefined; PriceSheet: { projectId: string; sheetId: string }; TeamPolicy: undefined; Welcome: undefined; MoreMenu: undefined; Settings: undefined; SectionHub: { section: string; title?: string; initialItem?: string; /** The pages of this family as tabs (the server's folded menu). */ family?: string }; ClientsHub: { initialTab?: 'calendar' | 'pipeline' | 'requests' | 'compare' } | undefined; ProjectsHub: { initialTab?: 'projects' | 'library' | 'prices' } | undefined; TrackingHub: { initialTab?: 'links' | 'leases' | 'searches' } | undefined; DealsHub: { initialTab?: 'deals' | 'commissions' } | undefined; AdminHub: { initialTab?: 'team' | 'rules' | 'requests' | 'portals' } | undefined; ReportsHub: { initialTab?: 'dashboard' | 'winloss' | 'sources' | 'activity' } | undefined; SettingsHub: { initialTab?: 'app' | 'business' | 'notifications' | 'plan' | 'money' } | undefined; Unit: { code: string; lease?: { tenantName: string; startDate: string; rent: string; dealId?: string }; firstLink?: boolean; highlight?: 'share' }; PrepareAd: { code: string }; Ads: { initialTab?: 'compounds' | 'style' | 'logo' } | undefined; AdsCompound: { placeId: string; name: string }; Leases: { expired?: boolean; soon?: boolean; unassigned?: boolean; scope?: HomeScope; broker?: string; team?: string } | undefined; SavedSearches: undefined; Lead: { ref: string; viewingAt?: string; schedule?: 'call' | 'viewing'; addRequest?: boolean }; NewLead: { /** Made from this review list item. */ reviewItem?: string; name?: string; phone?: string; paste?: string; kind?: 'buyer' | 'tenant' | 'seller' | 'landlord'; notes?: string } | undefined; Contacts: undefined; Calendar: { tomorrow?: boolean; from?: string; to?: string; broker?: string; label?: string; homeQueue?: 'today' | 'overdue'; scope?: HomeScope } | undefined; SentLinks: { search?: string; opened?: boolean; days?: number; leadRef?: string; leadLabel?: string } | undefined; Notifications: undefined; Inbox: undefined; ClientRequests: undefined; /** share: something just shared in from another app, to be kept or opened now. */ ReviewList: { share?: SharedItems } | undefined; Team: { order?: 'overdue' | 'available' } | undefined; Owners: undefined; Owner: { id: string; name: string }; Requests: undefined; ActivityLog: undefined; Invite: undefined; LeadRules: undefined; Dashboard: { from?: string; to?: string; tab?: DashboardTab; scope?: string } | undefined; ColdCallOutputs: HomeColdOutputFilter; CashActivity: { metric: "received" | "paid"; from: string; to: string }; Deals: { bookedOnly?: boolean; shareOnly?: boolean; dealType?: "sale" | "rent"; closingScope?: "agency" | "me" | "team"; moneyRef?: string; showMoneyOverview?: boolean; closedOnly?: boolean; from?: string; to?: string; brokerId?: string; brokerRole?: 'closer' | 'participant'; market?: 'resale' | 'primary' | 'unknown'; area?: string; source?: string } | undefined; Projects: undefined; Project: { id: string; name: string }; ProjectForm: { id?: string } | undefined; Library: undefined; Compare: { codes?: string[]; lead?: string } | undefined; PaymentCalculator: { unit?: string; project?: string; lead?: string }; PaymentOffer: { id: string }; PaymentOffers: { lead?: string; unit?: string; project?: string; status?: 'needs_approval' } | undefined; BudgetFit: { lead?: string; project?: string } | undefined; Plan: undefined; Usage: undefined; ConnectTelegram: undefined; Commissions: { from?: string; to?: string; tracked?: boolean; claimable?: boolean; kind?: 'resale' | 'developers' | 'money'; view?: CommissionView; period?: 'week' | 'month' | 'all'; broker?: string; team?: string; developerId?: string; developerName?: string; overdue?: boolean } | undefined; Sources: { from?: string; to?: string } | undefined; Portal: undefined; PortalEnquiry: { message: string; reviewItem?: string; enquiry?: PortalEnquiryRead }; Links: { search?: string; opened?: boolean; days?: number; leadRef?: string; leadLabel?: string } | undefined; Prices: undefined; WinLoss: { from?: string; to?: string } | undefined; Report: undefined; UnitsList: { addedFrom?: string; addedTo?: string; old?: boolean; missingPhotos?: boolean; dashboard?: 'review'; broker?: string; team?: string } | undefined; UnitReports: undefined; UnitsConfirm: { initialTab?: 'photos' | 'details' } | undefined; LeadsList: { tab?: LeadTab; performer?: string; broker?: string; team?: string; queue?: LeadQueue; period?: PeriodChoice; label?: string; source?: string } | undefined; Pipeline: undefined; ColdCalls: undefined; ColdCallSheet: { id: string; title?: string; personal?: boolean }; MapList: undefined; TeamMember: { id: string; name: string; role?: string; me?: boolean; teamLeadId?: string | null; canManage?: boolean }; AddUnit: AddUnitParams | undefined; WhatsAppImport: { zip?: UploadFile; reviewItems?: ReviewListItem[]; saved?: { id: string; code: string } } | undefined };
export const navigationRef = createNavigationContainerRef<RootStackParams>();
let navGeneration = 0;
const navReadyListeners = new Set<() => void>();

/** Runs `fn` once navigation is ready. With `afterRemount: true`, waits for the next NavigationContainer mount/onReady (e.g. after leaving the sample office). */
export function whenNavReady(fn: () => void, { afterRemount = false }: { afterRemount?: boolean } = {}): () => void {
  const startGen = navGeneration;
  if (!afterRemount && navigationRef.isReady()) {
    fn();
    return () => undefined;
  }
  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    clearTimeout(timeout);
    navReadyListeners.delete(check);
    fn();
  };
  const check = () => {
    if ((!afterRemount || navGeneration > startGen) && navigationRef.isReady()) finish();
  };
  navReadyListeners.add(check);
  // Safety bound: if the container never remounts (e.g. same broker id), run once ready or drop after 10s.
  const timeout = setTimeout(() => {
    navReadyListeners.delete(check);
    if (!done && navigationRef.isReady()) finish();
  }, 10_000);
  return () => {
    done = true;
    clearTimeout(timeout);
    navReadyListeners.delete(check);
  };
}
type TabParams = Record<TabKey | 'AddUnitTab' | 'CalendarTab', undefined> & Record<OwnerTabKey, OwnerTabParams>;

const Stack = createNativeStackNavigator<RootStackParams>();
const Tabs = createBottomTabNavigator<TabParams>();

/** Tab bar icon: the line icon; the active tab's icon is filled with the brand colour. */
const tabIcon = (name: IconName) => ({ color, focused }: { color: string; focused: boolean }) => <Icon name={name} color={color} size={22} fill={focused ? `${color}44` : undefined} />;

/** Add unit on the tab bar is a button, not a screen: pressing it opens the form on top of the tabs. */
const NothingHere = () => null;

/** Tabs whose page is also a screen that others open with choices: the tab has its own route name, so those links still open the screen. */
const TAB_ROUTE: Partial<Record<TabKey, 'AddUnitTab' | 'CalendarTab'>> = { AddUnit: 'AddUnitTab', Calendar: 'CalendarTab' };

/** Every tab's screen. Module level: the map never changes. */
const TAB_SCREENS: Record<TabKey, React.ComponentType> = { Search: SearchNarrow, Leads: withFamily('leads', LeadsScreen), Map: MapScreen, Units: withFamily('units', UnitsScreen), Calendar: CalendarScreen, More: MoreNarrow, Team: withFamily('team', TeamNarrow), Dashboard: withFamily('dashboard', DashboardScreen), Owners: OwnersScreen, AddUnit: NothingHere, Plan: PlanScreen, Settings: SettingsNarrow };
const renderTabBar = (props: BottomTabBarProps) => <FloatingTabBar {...props} />;
const renderSideNav = (props: BottomTabBarProps) => <SideNav {...props} />;
const openInbox = () => navigationRef.navigate('Inbox');
const openMoreMenu = () => navigationRef.navigate('MoreMenu');
const addUnitListeners = { tabPress: (e: { preventDefault: () => void }) => { e.preventDefault(); navigationRef.navigate('AddUnit'); } };

/** A screen with its own guide: the "?" stands where the logo is on the others. */
const help = (guide: GuideSlug) => ({ headerRight: () => <HelpButton guide={guide} /> });

function TabsScreen() {
  const lang = currentLang();
  const { rights, ready, nav, platformOwner } = useRightsState();
  const workAsBroker = usePrefs((p) => p.workAsBroker);
  const prefsLoaded = usePrefs((p) => p.loaded);
  const ownerMode = platformOwner && !workAsBroker;
  const { colors } = useTheme();
  const { bg, border, text } = colors;
  const wide = useWide();
  // The only poll of the unread count (once a minute, paused in the background); the bell reads the same query.
  useQuery({ ...inboxUnreadOptions, refetchInterval: 60_000, refetchOnWindowFocus: 'always', enabled: ready });
  const plan = useMemo(() => (ready ? tabPlan(nav, rights) : null), [ready, nav, rights]);
  const brokerFirst = plan?.initial;
  useEffect(() => {
    ownerTabs.shown = ownerMode;
    if (brokerFirst) ownerTabs.brokerFirst = TAB_ROUTE[brokerFirst] ?? brokerFirst;
    return () => { ownerTabs.shown = false; };
  }, [ownerMode, brokerFirst]);
  const hasMoreTab = ownerMode || Boolean(plan?.tabs.some((x) => x.key === 'More'));
  const [quickAddAsk, setQuickAddAsk] = useState<ChoiceAsk | null>(null);
  const canQuickAdd = !ownerMode && (rights.leads || rights.addUnits);
  const openQuickAdd = useCallback(() => {
    if (rights.leads && rights.addUnits) {
      setQuickAddAsk({
        title: t(lang, 'quickAddTitle'),
        actions: [
          { label: t(lang, 'quickAddLead'), onPress: () => navigationRef.navigate('NewLead') },
          { label: t(lang, 'quickAddUnit'), onPress: () => navigationRef.navigate('AddUnit') },
        ],
      });
    } else if (rights.leads) {
      navigationRef.navigate('NewLead');
    } else if (rights.addUnits) {
      navigationRef.navigate('AddUnit');
    }
  }, [lang, rights.addUnits, rights.leads]);
  const headerRight = useCallback(() => (
    <View style={sx.flexDirectionRow_alignItemsCenter}>
      {canQuickAdd ? (
        <PressableScale soft testID="header-quick-add" accessibilityRole="button" accessibilityLabel={t(lang, 'quickAddTitle')} hitSlop={8} onPress={openQuickAdd} style={{ width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primary, marginHorizontal: 4 }}>
          <Icon name="plus" color={colors.onPrimary} size={20} />
        </PressableScale>
      ) : null}
      <NotificationBell onPress={openInbox} />
      {hasMoreTab ? null : <MenuButton onPress={openMoreMenu} />}
    </View>
  ), [canQuickAdd, colors.onPrimary, colors.primary, hasMoreTab, lang, openQuickAdd]);
  const screenOptions = useMemo<BottomTabNavigationOptions>(() => ({
    headerTitleAlign: 'center',
    headerBackground: () => <HeaderWash rtl={lang === 'ar'} />,
    // On a tablet the logo stands at the top of the side menu, once.
    headerLeft: wide ? undefined : () => <View style={sx.paddingHorizontal8}><Logo bar landing /></View>,
    animation: 'fade',
    headerStyle: { backgroundColor: bg, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: border },
    headerTitleStyle: { color: text, fontFamily: FONT_BOLD },
    headerShadowVisible: false,
    headerRight,
    ...(wide ? { tabBarPosition: 'left' as const } : {}),
  }), [bg, border, text, headerRight, lang, wide]);
  const tabOptions = useMemo(() => (plan?.tabs ?? []).map((spec) => ({ title: spec.label ? spec.label[lang] : t(lang, TAB_TITLE[spec.key]), tabBarLabel: spec.key === 'Dashboard' ? t(lang, 'tabSummary') : undefined, tabBarIcon: tabIcon(spec.icon), tabBarButtonTestID: spec.fab ? FAB_TEST_ID : undefined })), [plan, lang]);
  // The owner's choice of pages is read from the phone first, so the other set of tabs never flashes by.
  if (!plan || (platformOwner && !prefsLoaded)) {
    return (
      <View style={[{ backgroundColor: bg }, sx.flex1_alignItemsCenter_justifyContentCenter]}>
        <ActivityIndicator color={colors.primaryInk} />
      </View>
    );
  }
  if (ownerMode) {
    return (
      <Tabs.Navigator key="owner" tabBar={wide ? renderSideNav : renderTabBar} initialRouteName="OwnerToday" screenOptions={screenOptions}>
        {OWNER_TABS.map((spec) => <Tabs.Screen key={spec.key} name={spec.key} getComponent={ownerTabScreens[spec.key]} options={{ title: ownerTabLabel(spec.label)[lang], tabBarIcon: tabIcon(spec.icon) }} />)}
      </Tabs.Navigator>
    );
  }
  return (
    <>
      <Tabs.Navigator key="work" tabBar={wide ? renderSideNav : renderTabBar} initialRouteName={plan.initial} screenOptions={screenOptions}>
        {plan.tabs.map((spec, i) => {
          const k = spec.key;
          return (
            <Tabs.Screen
              key={k}
              name={TAB_ROUTE[k] ?? k}
              component={TAB_SCREENS[k]}
              options={k === 'Search' ? { ...tabOptions[i], headerTitle: '', headerLeft: wide ? undefined : () => <View style={sx.paddingHorizontal12}><Logo compact landing size={0.45} /></View> } : tabOptions[i]}
              listeners={k === 'AddUnit' ? addUnitListeners : undefined}
            />
          );
        })}
      </Tabs.Navigator>
      <ChoiceSheet ask={quickAddAsk} onClose={() => setQuickAddAsk(null)} cancelLabel={t(lang, 'cancel')} testID="header-quick-add-sheet" />
    </>
  );
}

/** For the opening animation: true while a first page (a tab or sign-in) is in front, false on any other page, undefined until one is up. */
export function onFirstPage(): boolean | undefined {
  if (!navigationRef.isReady()) return undefined;
  const state = navigationRef.getRootState();
  return state?.routes[state.index]?.name === 'Tabs';
}

/** Nothing on screen that could be lost: a tab without typing is in front, no sheet is up and nothing is being saved. */
export function atRest(): boolean {
  if (!onFirstPage() || sheetOpen() || isBusy()) return false;
  const tabs = navigationRef.getRootState()?.routes[0]?.state;
  const tab = tabs?.routes[tabs.index ?? 0]?.name;
  return Boolean(tab) && !['AddUnit', 'Search', 'Settings'].includes(tab as string);
}

export function RootNavigation() {
  const status = useAuth((s) => s.status);
  // The sample person never sees the welcome.
  const welcome = useWelcomeState(useAuth((s) => (s.own ? undefined : s.broker?.id)));
  const { colors, scheme } = useTheme();
  const { primary, bg, card, text, border, danger } = colors;
  const theme = useMemo(() => {
    const base = scheme === 'dark' ? DarkTheme : DefaultTheme;
    return { ...base, colors: { ...base.colors, primary, background: bg, card, text, border, notification: danger } };
  }, [scheme, primary, bg, card, text, border, danger]);
  if (status === 'loading' || (status === 'signedIn' && welcome === 'checking')) {
    return (
      <View style={[{ backgroundColor: colors.bg }, sx.flex1_alignItemsCenter_justifyContentCenter_gap32]}>
        <Logo bilingual />
        <ActivityIndicator color={colors.spinner} />
      </View>
    );
  }
  return (
    <NavigationContainer theme={theme} ref={navigationRef} onReady={() => { navGeneration += 1; navReadyListeners.forEach((l) => l()); }} onStateChange={() => trackScreen(navigationRef.getCurrentRoute()?.name ?? '')}>
      {status === 'signedOut' ? (
        <Stack.Navigator screenOptions={{ headerShown: false }}>
          <Stack.Screen name="Tabs" component={LoginScreen} />
        </Stack.Navigator>
      ) : (
        <Stack.Navigator initialRouteName={welcome === 'show' ? 'Welcome' : 'Tabs'} screenLayout={({ children, options, route }) => (
          <PhotoTransitionPage><BottomSafe>
            {route.name === 'Welcome' ? children : route.name === 'Unit' ? (
              <SafeAreaView edges={['top']} style={[{ backgroundColor: colors.bg }, sx.flex1]}>
                <SampleFrame topInset={false}>
                  <PlanBanner onOpenPlan={() => navigationRef.navigate('Plan')} />
                  {children}
                </SampleFrame>
              </SafeAreaView>
            ) : (
              <SampleFrame topInset={options.headerShown === false}>
                <PlanBanner topInset={options.headerShown === false} onOpenPlan={() => navigationRef.navigate('Plan')} />
                {children}
              </SampleFrame>
            )}
          </BottomSafe></PhotoTransitionPage>
        )} screenOptions={{ animation: pageSlide(), headerBackButtonDisplayMode: 'minimal', headerTitleStyle: { fontFamily: FONT_BOLD }, headerTintColor: colors.text, headerStyle: { backgroundColor: colors.bg }, headerBackground: () => <HeaderWash rtl={currentLang() === 'ar'} />, headerShadowVisible: false, headerRight: () => <View style={sx.paddingHorizontal8}><Logo bar /></View> }}>
          <Stack.Screen name="Tabs" component={TabsScreen} options={{ headerShown: false }} />
          <Stack.Screen name="Welcome" component={WelcomeScreen} options={{ headerShown: false, gestureEnabled: false }} />
          <Stack.Screen name="Unit" getComponent={lazyScreens.Unit} options={{ headerShown: false }} />
          <Stack.Screen name="Lead" getComponent={lazyScreens.Lead} options={{ title: t(currentLang(), 'leadsTab') }} />
          <Stack.Screen name="Contacts" getComponent={lazyScreens.Contacts} options={{ title: t(currentLang(), 'fromContacts') }} />
          <Stack.Screen name="NewLead" getComponent={lazyScreens.NewLead} options={{ title: t(currentLang(), 'newLead') }} />
          <Stack.Screen name="Calendar" getComponent={lazyScreens.Calendar} options={{ title: t(currentLang(), 'calendar') }} />
          <Stack.Screen name="SentLinks" getComponent={lazyScreens.SentLinks} options={{ title: t(currentLang(), 'sentLinks') }} />
          <Stack.Screen name="ReviewList" getComponent={lazyScreens.ReviewList} options={{ title: rl(currentLang()).title, ...help('to-review') }} />
          <Stack.Screen name="ClientRequests" getComponent={lazyScreens.ClientRequests} options={{ title: t(currentLang(), 'clientRequests') }} />
          <Stack.Screen name="Inbox" getComponent={lazyScreens.Inbox} options={{ title: t(currentLang(), 'inbox') }} />
          <Stack.Screen name="MoreMenu" component={MoreNarrow} options={{ title: t(currentLang(), 'more') }} />
          <Stack.Screen name="Settings" component={SettingsNarrow} options={{ title: currentLang() === 'ar' ? 'الإعدادات' : 'Settings' }} />
          <Stack.Screen name="Notifications" getComponent={lazyScreens.Notifications} options={{ title: t(currentLang(), 'notifications') }} />
          <Stack.Screen name="Team" component={TeamNarrow} options={{ title: t(currentLang(), 'team') }} />
          <Stack.Screen name="TeamMember" getComponent={lazyScreens.TeamMember} options={({ route }) => ({ title: route.params.name })} />
          <Stack.Screen name="Owners" component={OwnersScreen} options={{ title: t(currentLang(), 'owners') }} />
          <Stack.Screen name="Owner" getComponent={lazyScreens.Owner} options={({ route }) => ({ title: route.params.name })} />
          <Stack.Screen name="Requests" getComponent={lazyScreens.Requests} options={{ title: t(currentLang(), 'requests') }} />
          <Stack.Screen name="ActivityLog" getComponent={lazyScreens.ActivityLog} options={{ title: t(currentLang(), 'activityLog') }} />
          <Stack.Screen name="SavedSearches" getComponent={lazyScreens.SavedSearches} options={{ title: t(currentLang(), 'savedSearchesTitle') }} />
          <Stack.Screen name="Leases" getComponent={lazyScreens.Leases} options={{ title: t(currentLang(), 'leasesTitle') }} />
          <Stack.Screen name="Pipeline" getComponent={lazyScreens.Pipeline} options={{ title: t(currentLang(), 'pipeline') }} />
          <Stack.Screen name="ColdCalls" getComponent={lazyScreens.ColdCalls} options={{ title: t(currentLang(), 'coldCalls') }} />
          <Stack.Screen name="ColdCallSheet" getComponent={lazyScreens.ColdCallSheet} options={({ route }) => ({ title: route.params?.id === 'all-due' ? t(currentLang(), 'iC_myDueCold') : t(currentLang(), 'coldCalls') })} />
          <Stack.Screen name="LeadRules" getComponent={lazyScreens.LeadRules} options={{ title: t(currentLang(), 'leadRules') }} />
          <Stack.Screen name="TeamPolicy" getComponent={lazyScreens.TeamPolicy} options={{ title: t(currentLang(), 'teamPolicyTitle') }} />
          <Stack.Screen name="CatalogueUpdates" getComponent={lazyScreens.CatalogueUpdates} options={{ title: t(currentLang(), 'cuTitle') }} />
          <Stack.Screen name="PriceSheet" getComponent={lazyScreens.PriceSheet} options={{ title: t(currentLang(), 'psTitle') }} />
          <Stack.Screen name="Invite" getComponent={lazyScreens.Invite} options={{ title: t(currentLang(), 'invite') }} />
          <Stack.Screen name="Dashboard" component={DashboardScreen} options={{ title: t(currentLang(), 'dashboard') }} />
          <Stack.Screen name="Prices" getComponent={lazyScreens.Prices} options={{ title: t(currentLang(), 'prices') }} />
          <Stack.Screen name="WinLoss" getComponent={lazyScreens.WinLoss} options={{ title: t(currentLang(), 'winLoss') }} />
          <Stack.Screen name="Report" getComponent={lazyScreens.Report} options={{ title: t(currentLang(), 'report') }} />
          <Stack.Screen name="ColdCallOutputs" component={ColdCallOutputsScreen} options={{ title: t(currentLang(), 'cc_campaigns') }} />
          <Stack.Screen name="CashActivity" component={CashActivityScreen} options={{ title: t(currentLang(), 'deals') }} />
          <Stack.Screen name="Deals" getComponent={lazyScreens.Deals} options={{ title: t(currentLang(), 'deals') }} />
          <Stack.Screen name="Commissions" getComponent={lazyScreens.Commissions} options={{ title: t(currentLang(), 'commissions') }} />
          <Stack.Screen name="Sources" getComponent={lazyScreens.Sources} options={{ title: t(currentLang(), 'sources') }} />
          <Stack.Screen name="Campaigns" getComponent={lazyScreens.Campaigns} options={{ title: t(currentLang(), 'campaigns') }} />
          <Stack.Screen name="CampaignDetail" getComponent={lazyScreens.CampaignDetail} options={{ title: t(currentLang(), 'cp_title') }} />
          <Stack.Screen name="Portal" getComponent={lazyScreens.Portal} options={{ title: t(currentLang(), 'portal') }} />
          <Stack.Screen name="PortalEnquiry" getComponent={lazyScreens.PortalEnquiry} options={{ title: t(currentLang(), 'peTitle') }} />
          <Stack.Screen name="Links" getComponent={lazyScreens.Links} options={{ title: t(currentLang(), 'links') }} />
          <Stack.Screen name="Projects" getComponent={lazyScreens.Projects} options={{ title: t(currentLang(), 'projects') }} />
          <Stack.Screen name="Project" getComponent={lazyScreens.Project} options={({ route }) => ({ title: route.params.name })} />
          <Stack.Screen name="ProjectForm" getComponent={lazyScreens.ProjectForm} options={({ route }) => ({ title: route.params?.id ? pt(currentLang()).editProject : pt(currentLang()).newProject })} />
          <Stack.Screen name="Library" getComponent={lazyScreens.Library} options={{ title: t(currentLang(), 'library') }} />
          <Stack.Screen name="PrepareAd" getComponent={lazyScreens.PrepareAd} options={({ route }) => ({ title: adt(currentLang()).title(route.params.code) })} />
          <Stack.Screen name="Ads" getComponent={lazyScreens.Ads} options={{ title: adt(currentLang()).ads }} />
          <Stack.Screen name="AdsCompound" getComponent={lazyScreens.AdsCompound} options={({ route }) => ({ title: route.params.name })} />
          <Stack.Screen name="Compare" getComponent={lazyScreens.Compare} options={{ title: t(currentLang(), 'compare'), ...help('client-shortlist') }} />
          <Stack.Screen name="PaymentCalculator" getComponent={lazyScreens.PaymentCalculator} options={{ title: py(currentLang()).calculator }} />
          <Stack.Screen name="PaymentOffer" getComponent={lazyScreens.PaymentOffer} options={{ title: py(currentLang()).offer }} />
          <Stack.Screen name="PaymentOffers" getComponent={lazyScreens.PaymentOffers} options={{ title: py(currentLang()).offers }} />
          <Stack.Screen name="BudgetFit" getComponent={lazyScreens.BudgetFit} options={{ title: py(currentLang()).budgetFit }} />
          <Stack.Screen name="Plan" component={PlanScreen} options={{ title: t(currentLang(), 'plan') }} />
          <Stack.Screen name="Usage" getComponent={lazyScreens.Usage} options={{ title: t(currentLang(), 'usage') }} />
          <Stack.Screen name="ConnectTelegram" getComponent={lazyScreens.ConnectTelegram} options={{ title: t(currentLang(), 'connectTgTitle') }} />
          <Stack.Screen name="OwnerAgency" getComponent={lazyScreens.OwnerAgency} options={({ route }) => ({ title: route.params.name || odt(currentLang(), 'agency') })} />
          <Stack.Screen name="OwnerGrowth" getComponent={lazyScreens.OwnerGrowth} options={{ title: odt(currentLang(), 'growth') }} />
          <Stack.Screen name="OwnerQuality" getComponent={lazyScreens.OwnerQuality} options={{ title: odt(currentLang(), 'quality') }} />
          <Stack.Screen name="OwnerSettings" getComponent={lazyScreens.OwnerSettings} options={{ title: odt(currentLang(), 'settings') }} />
          <Stack.Screen name="OwnerAnnounce" getComponent={lazyScreens.OwnerAnnounce} options={{ title: odt(currentLang(), 'announce') }} />
          <Stack.Screen name="OwnerNewAgency" getComponent={lazyScreens.OwnerNewAgency} options={{ title: odt(currentLang(), 'newAgency') }} />
          <Stack.Screen name="OwnerDeletions" getComponent={lazyScreens.OwnerDeletions} options={{ title: odt(currentLang(), 'deletions') }} />
          <Stack.Screen name="OwnerSupport" getComponent={lazyScreens.OwnerSupport} options={{ title: currentLang() === 'en' ? 'Support Desk' : 'الدعم الفني' }} />
          <Stack.Screen name="Support" getComponent={lazyScreens.Support} options={{ title: currentLang() === 'en' ? 'Support & Suggestions' : 'الدعم والاقتراحات' }} />
          <Stack.Screen name="SupportTicket" getComponent={lazyScreens.SupportTicket} options={({ route }) => ({ title: `#${route.params.id}` })} />
          <Stack.Screen name="UnitsConfirm" getComponent={lazyScreens.UnitsConfirm} options={{ title: t(currentLang(), 'fxTitle'), ...help('owner-confirm') }} />
          <Stack.Screen name="UnitReports" getComponent={lazyScreens.UnitReports} options={{ title: t(currentLang(), 'urTitle') }} />
          <Stack.Screen name="UnitsList" component={UnitsScreen} options={{ title: t(currentLang(), 'units') }} />
          <Stack.Screen name="LeadsList" component={LeadsScreen} options={{ title: t(currentLang(), 'leadsTab') }} />
          <Stack.Screen name="MapList" component={MapScreen} options={{ title: t(currentLang(), 'mapTab') }} />
          <Stack.Screen name="AddUnit" getComponent={lazyScreens.AddUnit} options={{ title: t(currentLang(), 'addUnit'), ...help('add-edit-unit') }} />
          <Stack.Screen name="WhatsAppImport" getComponent={lazyScreens.WhatsAppImport} options={{ title: t(currentLang(), 'whatsappImport') }} />
          <Stack.Screen name="SectionHub" getComponent={lazyScreens.SectionHub} options={({ route }) => ({ title: route.params.title ?? '' })} />
          <Stack.Screen name="ClientsHub" getComponent={lazyScreens.ClientsHub} options={{ title: currentLang() === 'ar' ? 'الليدز' : 'Clients' }} />
          <Stack.Screen name="ProjectsHub" getComponent={lazyScreens.ProjectsHub} options={{ title: currentLang() === 'ar' ? 'الوحدات والمشاريع' : 'Units & projects' }} />
          <Stack.Screen name="TrackingHub" getComponent={lazyScreens.TrackingHub} options={{ title: currentLang() === 'ar' ? 'المتابعة' : 'Tracking' }} />
          <Stack.Screen name="DealsHub" getComponent={lazyScreens.DealsHub} options={{ title: currentLang() === 'ar' ? 'الصفقات' : 'Deals' }} />
          <Stack.Screen name="AdminHub" getComponent={lazyScreens.AdminHub} options={{ title: currentLang() === 'ar' ? 'إدارة الشركة' : 'Agency Admin' }} />
          <Stack.Screen name="ReportsHub" getComponent={lazyScreens.ReportsHub} options={{ title: currentLang() === 'ar' ? 'تقارير الشركة' : 'Agency Reports' }} />
          <Stack.Screen name="SettingsHub" getComponent={lazyScreens.SettingsHub} options={{ title: currentLang() === 'ar' ? 'الإعدادات' : 'Settings' }} />
        </Stack.Navigator>
      )}
    </NavigationContainer>
  );
}
