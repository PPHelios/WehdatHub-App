import React, { useCallback, useMemo, useState } from 'react';
import { PressableScale } from '../components/PressableScale';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import { AppText as Text, AppTextInput as TextInput } from '../components/AppText';
import { FlashList } from '@shopify/flash-list';
import { useInfiniteQuery, useQuery, keepPreviousData } from '@tanstack/react-query';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { PlanLockedError, parseMoney } from '@wehdathub/shared';
import type { UnitsPage } from '@wehdathub/shared';
import { usePlanLock } from '../planLock';
import { usePlanState } from '../planState';
import { api } from '../api';
import { currentLang } from '../auth';
import { enterSample, useSampleAvailable } from '../sample';
import { EmptyView, ErrorView, Loading, PickHint } from '../components/StateViews';
import { Icon } from '../components/Icon';
import { useSelectionHighlight } from '../components/SelectionHighlight';
import { Chips } from '../components/Chips';
import { FilterButton, FilterSheet } from '../components/FilterButton';
import { FilterChip } from '../components/FilterChip';
import { SearchBar } from '../components/SearchBar';
import { SegmentedControl } from '../components/Charts';
import { MapScreen } from './MapScreen';
import { FINISHING, FURNISHING, PROPERTY_TYPES, options } from '../unitOptions';
import { TodayCards } from '../components/TodayCards';
import { HomeRow } from '../components/HomeRow';
import { TodayCall } from '../components/TodayDetails';
import { rowDate } from '../dates';
import { UnitCard } from '../components/UnitCard';
import { errorText } from '../errors';
import { t } from '../i18n';
import { useScreenLoad } from '../usage';
import { openAssistant } from '../searchLink';
import type { RootStackParams } from '../navigation';
import { Split, useColumns, usePicked } from '../layout';
import { UnitScreen } from './UnitScreen';
import { radius, spacing, typeScale, useTheme } from '../theme';
import { useDebounced } from '../useDebounced';
import { seesReports, useRights } from '../rights';
import { unitReportsOptions } from '../queries';

const PAGE = 20;
const STATUSES = ['active', 'sold', 'archived'] as const;
/** The website's deal-type filter (domain/dealType.js). */
const DEALS = [
  { value: 'rent', ar: 'إيجار', en: 'Rent' }, { value: 'resale_cash', ar: 'ريسيل كاش', en: 'Resale, cash' },
  { value: 'resale_installments', ar: 'ريسيل بالتقسيط', en: 'Resale with installments' }, { value: 'primary', ar: 'برايمري (من المطور)', en: 'Primary' },
];
const BEDS = ['1', '2', '3', '4', '5'];
/** Money typed as "3m", "3,500,000" or "3500000" → a whole number (0 when empty or unclear). */
export const money = (s: string): number => Math.round(parseMoney(s) ?? 0);

export function UnitsScreen() {
  const nav = useNavigation<NativeStackNavigationProp<RootStackParams>>();
  const openUnit = useCallback((code: string) => nav.navigate('Unit', { code }), [nav]);
  const { pair, picked, pick } = usePicked(openUnit);
  if (!pair) return <UnitsList onOpen={pick} />;
  return <Split list={<UnitsList onOpen={pick} single />} detail={picked ? <UnitScreen code={picked} key={picked} /> : <PickHint icon="building" text={t(currentLang(), 'pickUnit')} />} />;
}

function UnitsList({ onOpen, single = false }: { onOpen: (code: string) => void; single?: boolean }) {
  const { colors, fills } = useTheme();
  const lang = currentLang();
  const nav = useNavigation<NativeStackNavigationProp<RootStackParams>>();
  const route = useRoute<RouteProp<RootStackParams, 'UnitsList'>>();
  const [missingPhotos, setMissingPhotos] = useState(Boolean(route.params?.missingPhotos));
  // The manager dashboard's "units to confirm": the server's own list (old or auto-hidden), for that broker or team.
  const [review, setReview] = useState(route.params?.dashboard === 'review');
  const [oldOnly, setOldOnly] = useState(Boolean(route.params?.old) && route.params?.dashboard !== 'review');
  const [status, setStatus] = useState<(typeof STATUSES)[number]>('active');
  const [text, setText] = useState('');
  const wideColumns = useColumns();
  const columns = single ? 1 : wideColumns;
  const q = useDebounced(text.trim());
  const [showFilters, setShowFilters] = useState(false);
  const [view, setView] = useState<'list' | 'map'>('list');
  const [compound, setCompound] = useState('');
  const [compoundText, setCompoundText] = useState('');
  const [staleDays, setStaleDays] = useState(0);
  const statusSelection = useSelectionHighlight(status, fills.action);
  const staleSelection = useSelectionHighlight(String(staleDays), fills.action);
  const [deal, setDeal] = useState('');
  const [type, setType] = useState('');
  const [beds, setBeds] = useState('');
  const [finishing, setFinishing] = useState('');
  const [furnishing, setFurnishing] = useState('');
  const [mine, setMine] = useState(false);
  const [pminText, setPminText] = useState('');
  const [pmaxText, setPmaxText] = useState('');
  const pmin = money(useDebounced(pminText.trim()));
  const pmax = money(useDebounced(pmaxText.trim()));
  const filtered = Boolean(compound || staleDays || deal || type || beds || finishing || furnishing || mine || pmin || pmax);
  const filterCount = [compound, staleDays, deal, type, beds, finishing, furnishing, mine, pmin || pmax].filter(Boolean).length;
  const clearAll = () => { setCompound(''); setCompoundText(''); setStaleDays(0); setDeal(''); setType(''); setBeds(''); setFinishing(''); setFurnishing(''); setMine(false); setPminText(''); setPmaxText(''); };
  const toggle = (set: (v: string) => void, cur: string) => (v: string) => set(v === cur ? '' : v);
  const typed = useDebounced(compoundText.trim());
  const suggest = useQuery({ queryKey: ['compounds', typed], queryFn: () => api.unitCompounds(typed), enabled: showFilters && !compound });

  const list = useInfiniteQuery({
    queryKey: ['units', review, route.params?.broker, route.params?.team, status, q, compound, staleDays, oldOnly, missingPhotos, deal, type, beds, finishing, furnishing, mine, pmin, pmax, route.params?.addedFrom, route.params?.addedTo], placeholderData: keepPreviousData,
    initialPageParam: 0,
    queryFn: ({ pageParam }) => api.units({ ...(review ? { dashboard: 'review' as const, broker: route.params?.broker, team: route.params?.team } : {}), status, q, addedFrom: route.params?.addedFrom, addedTo: route.params?.addedTo, compound: compound || undefined, staleDays: staleDays || undefined, deal: deal || undefined, type: type || undefined, bedrooms: beds ? Number(beds) : undefined, finishing: finishing || undefined, furnishing: furnishing || undefined, mine: mine || undefined, missingPhotos: missingPhotos || undefined, pmin: pmin || undefined, pmax: pmax || undefined, old: oldOnly && status === 'active' ? true : undefined, limit: PAGE, offset: pageParam }),
    getNextPageParam: (last: UnitsPage) => {
      const nextOffset = last.offset + last.items.length;
      return nextOffset > last.offset && nextOffset < last.total ? nextOffset : undefined;
    },
  });
  useScreenLoad('units', Boolean(list.data));
  const items = useMemo(() => list.data?.pages.flatMap((p) => p.items) ?? [], [list.data]);
  const counts = list.data?.pages[0]?.counts;
  const rights = useRights();
  const brandNew = !filtered && !q && !review && !oldOnly && !missingPhotos && status === 'active' && !route.params?.addedFrom && rights.addUnits;
  const canSample = useSampleAvailable();
  const planState = usePlanState();
  const reports = useInfiniteQuery(unitReportsOptions(seesReports(rights)));
  const openReports = reports.data?.pages[0]?.total ?? 0;
  // Data entry has no Today: the units nobody has confirmed (agency-wide) sit above their list instead.
  const old = useQuery({ queryKey: ['today'], queryFn: () => api.today(), enabled: rights.dataEntry && status === 'active' });
  const renderItem = useCallback(
    ({ item }: { item: UnitsPage['items'][number] }) => <UnitCard unit={item} lang={lang} onPress={onOpen} />,
    [lang, onOpen],
  );

  // Owners and managers also see the units on the map (the same map as the Map tab, with its filters).
  const mapAllowed = rights.manager || rights.agencyOwner;
  const viewToggle = mapAllowed ? (
    <View style={styles.viewToggle}>
      <SegmentedControl<'list' | 'map'> testID="units-view-switch" value={view} onChange={setView} options={[{ value: 'list', label: t(lang, 'leadsViewList') }, { value: 'map', label: t(lang, 'mapTab') }]} />
    </View>
  ) : null;
  if (view === 'map' && mapAllowed) return <View style={[styles.flex, { backgroundColor: colors.bg }]}>{viewToggle}<MapScreen embedded /></View>;
  return (
    <View style={[styles.flex, { backgroundColor: colors.bg }]}>
      {viewToggle}
      <View style={styles.search}>
      <SearchBar
        testID="units-search"
        value={text}
        onChangeText={setText}
        placeholder={t(lang, 'search')}
        autoCapitalize="characters"
        autoCorrect={false}
        returnKeyType="search"
        loading={!list.isPending && (text.trim() !== q || (list.isFetching && !list.isFetchingNextPage && !list.isRefetching))}
        containerStyle={styles.flex}
      />
      <FilterButton testID="units-filters" count={filterCount} onPress={() => setShowFilters(true)} />
      {rights.addUnits ? (
        <PressableScale
          soft
          testID="add-unit"
          accessibilityRole="button"
          accessibilityLabel={t(lang, 'addUnit')}
          onPress={() => {
            if (planState.phase === 'readonly') {
              usePlanLock.getState().show(new PlanLockedError('plan_readonly'));
              return;
            }
            nav.navigate('AddUnit');
          }}
          style={[styles.addButton, { backgroundColor: colors.primary, borderColor: colors.primary }]}
        >
          <Icon name="plus" size={20} color={colors.onPrimary} />
        </PressableScale>
      ) : null}
      </View>
      <FilterSheet visible={showFilters} onClose={() => setShowFilters(false)} onClear={filtered ? clearAll : undefined} testID="units-filter-sheet">
        <Chips animateFilter testID="f-deal" options={DEALS.map((d) => ({ value: d.value, label: lang === 'ar' ? d.ar : d.en }))} value={deal} onChange={toggle(setDeal, deal)} />
        <Chips animateFilter testID="f-type" options={options(PROPERTY_TYPES, lang)} value={type} onChange={toggle(setType, type)} />
        <Text style={{ color: colors.muted }}>{t(lang, 'beds')}</Text>
        <Chips animateFilter testID="f-beds" options={BEDS.map((b) => ({ value: b, label: b === '5' ? '5+' : b }))} value={beds} onChange={toggle(setBeds, beds)} />
        <View style={styles.chipsRow}>
          <TextInput testID="f-pmin" style={[styles.search2, styles.flex, { color: colors.text, borderColor: colors.border, backgroundColor: colors.card }]} value={pminText} onChangeText={setPminText} placeholder={t(lang, 'priceFrom')} placeholderTextColor={colors.muted} keyboardType="numeric" />
          <TextInput testID="f-pmax" style={[styles.search2, styles.flex, { color: colors.text, borderColor: colors.border, backgroundColor: colors.card }]} value={pmaxText} onChangeText={setPmaxText} placeholder={t(lang, 'priceTo')} placeholderTextColor={colors.muted} keyboardType="numeric" />
        </View>
        <Chips animateFilter testID="f-finishing" options={options(FINISHING, lang)} value={finishing} onChange={toggle(setFinishing, finishing)} />
        <Chips animateFilter testID="f-furnishing" options={options(FURNISHING, lang)} value={furnishing} onChange={toggle(setFurnishing, furnishing)} />
        <Chips animateFilter testID="f-mine" options={[{ value: 'mine', label: t(lang, 'mineOnly') }]} value={mine ? 'mine' : ''} onChange={() => setMine((v) => !v)} />
        {compound ? (
          <View style={styles.chipsRow}>
            <FilterChip testID="compound-clear" removable selected label={compound} onPress={() => { setCompound(''); setCompoundText(''); }} />
          </View>
        ) : (
          <>
            <TextInput testID="compound-input" style={[styles.search2, { color: colors.text, borderColor: colors.border, backgroundColor: colors.card }]} value={compoundText} onChangeText={setCompoundText} placeholder={t(lang, 'typeCompound')} placeholderTextColor={colors.muted} autoCorrect={false} />
            {(suggest.data?.items ?? []).map((c) => (
              <PressableScale soft key={c.name} accessibilityRole="button" onPress={() => { setCompound(c.name); setCompoundText(c.name); }} style={[styles.suggest, { borderColor: colors.border }]}>
                <Text style={{ color: colors.text }}>{c.name} ({c.n})</Text>
              </PressableScale>
            ))}
          </>
        )}
        <Text style={{ color: colors.muted }}>{t(lang, 'staleDays')}</Text>
        <View style={styles.chipsRow}>
          {staleSelection.highlight}
          {[0, 30, 60, 90].map((d) => (
            <FilterChip key={d} onLayout={staleSelection.measure(String(d))} testID={`stale-${d}`} label={d === 0 ? '—' : String(d)} accessibilityLabel={d === 0 ? t(lang, 'clear') : `${d}`}
              selected={d === staleDays} highlightBehind={d === staleDays && Boolean(staleSelection.highlight)} onPress={() => setStaleDays(d)} />
          ))}
        </View>
      </FilterSheet>
      <View style={styles.statusBox}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.statusRow}>
        {statusSelection.highlight}
        {STATUSES.map((s) => (
          <FilterChip key={s} onLayout={statusSelection.measure(s)} label={t(lang, s)} count={counts ? `(${counts[s]})` : undefined} selected={s === status}
            highlightBehind={s === status && Boolean(statusSelection.highlight)} onPress={() => { setReview(false); setStatus(s); }} />
        ))}
        <FilterChip testID="units-old" label={t(lang, 'tcOldUnits')} selected={oldOnly} onPress={() => { setReview(false); setStatus('active'); setOldOnly((v) => !v); }} />
        <FilterChip testID="units-confirm" selected={false} label={t(lang, 'ocTitle')} onPress={() => nav.navigate('UnitsConfirm')} />
        {openReports ? <FilterChip testID="units-reports" selected={false} label={t(lang, 'urTitle')} count={`(${openReports})`} onPress={() => nav.navigate('UnitReports')} /> : null}
      </ScrollView>
      </View>
      {review ? (
        <View style={styles.chips}>
          <FilterChip testID="units-review" removable selected label={t(lang, 'unitsReview')} onPress={() => setReview(false)} />
        </View>
      ) : null}
      {missingPhotos ? (
        <View style={styles.chips}>
          <FilterChip removable selected label={lang === 'ar' ? 'من غير صور' : 'Missing photos'} accessibilityLabel={lang === 'ar' ? 'من غير صور · إلغاء' : 'Missing photos · Clear'} onPress={() => setMissingPhotos(false)} />
        </View>
      ) : null}
      {rights.dataEntry && status === 'active' && old.data?.cards?.oldUnits ? <View style={styles.oldStrip}><TodayCards cards={old.data.cards} only="oldUnits" onShowAll={() => { setStatus('active'); setOldOnly(true); }} /></View> : null}
      {rights.dataEntry && status === 'active' && (old.data?.coldCallCallbacks?.length ?? 0) > 0 ? (
        <View testID="units-cc-callbacks" style={styles.oldStrip}>
          {old.data!.coldCallCallbacks!.slice(0, 3).map((cb) => (
            <HomeRow
              key={cb.id}
              testID={`units-cc-callback-${cb.id}`}
              icon="phone"
              title={cb.name || cb.phone || cb.sheetTitle}
              detail={[t(lang, 'cc_call_back'), cb.sheetTitle, cb.callbackAt ? rowDate(lang, cb.callbackAt) : null].filter(Boolean).join(' · ')}
              onPress={() => nav.navigate('ColdCallSheet', { id: cb.sheetId, title: cb.sheetTitle })}
            >
              {cb.phone ? <TodayCall phone={cb.phone} label={t(lang, 'call')} /> : undefined}
            </HomeRow>
          ))}
        </View>
      ) : null}
      {list.isPending ? (
        <Loading kind="rows" label={t(lang, 'loading')} />
      ) : list.isError && !items.length ? (
        <ErrorView message={errorText(list.error, lang)} retryLabel={t(lang, 'retry')} onRetry={() => list.refetch()} />
      ) : (
        <FlashList
          testID="inventory-list"
          key={`cols-${columns}`}
          numColumns={columns}
          data={items}
          keyExtractor={(u) => u.id}
          renderItem={renderItem}
          contentContainerStyle={styles.listContent}
          onEndReached={() => list.hasNextPage && !list.isFetchingNextPage && list.fetchNextPage()}
          onEndReachedThreshold={0.6}
          refreshing={list.isRefetching && !list.isFetchingNextPage}
          onRefresh={() => list.refetch()}
          ListEmptyComponent={<EmptyView title={t(lang, brandNew ? 'noUnitsYet' : 'noUnits')} hint={t(lang, brandNew ? 'noUnitsYetHint' : 'noUnitsHint')} actionVariant={brandNew ? 'primary' : 'secondary'} secondaryAction={brandNew && canSample ? { label: t(lang, 'sampleOpen'), onPress: () => { void enterSample(); } } : undefined} icon="units" actionLabel={t(lang, filtered ? 'clearFilters' : q ? 'clearSearch' : rights.addUnits ? 'addUnit' : 'askAssistant')} onAction={() => (filtered ? clearAll() : q ? setText('') : rights.addUnits ? nav.navigate('AddUnit') : openAssistant(nav))} />}
          ListFooterComponent={list.isFetchingNextPage ? <ActivityIndicator style={styles.footer} color={colors.primaryInk} /> : list.isError ? <ErrorView message={errorText(list.error, lang)} retryLabel={t(lang, 'retry')} onRetry={() => list.fetchNextPage()} /> : null}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  viewToggle: { paddingHorizontal: spacing.lg, paddingTop: spacing.sm },
  oldStrip: { paddingHorizontal: spacing.lg, paddingBottom: spacing.sm },
  flex: { flex: 1 },
  searching: { position: 'absolute', top: spacing.lg + 14, end: spacing.lg + 14 },
  statusBox: { paddingBottom: spacing.sm },
  statusRow: { alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.lg },
  search: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginHorizontal: spacing.lg, marginTop: spacing.sm, marginBottom: spacing.sm },
  addButton: { minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderRadius: radius.md },
  listContent: { paddingTop: spacing.xs, paddingBottom: 100 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, paddingHorizontal: spacing.lg, marginBottom: spacing.md },
  chipsRow: { flexDirection: 'row', gap: spacing.sm },
  search2: { minHeight: 44, borderWidth: 1, borderRadius: radius.md, paddingHorizontal: spacing.lg, fontSize: typeScale.body.fontSize },
  suggest: { borderWidth: 1, borderRadius: radius.md, padding: spacing.md },
  footer: { padding: spacing.lg },
});
