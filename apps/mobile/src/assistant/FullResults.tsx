import React from 'react';
import { PressableScale } from '../components/PressableScale';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { FlashList } from '@shopify/flash-list';
import Animated from 'react-native-reanimated';
import type { ApiUnitListItem, Lang, SearchResult, UnitStatus } from '@wehdathub/shared';
import { AppText as Text } from '../components/AppText';
import { SaveSearchButton } from '../components/SaveSearchButton';
import { UnitCard } from '../components/UnitCard';
import { ErrorView, Loading } from '../components/StateViews';
import { useSelectionHighlight } from '../components/SelectionHighlight';
import { t } from '../i18n';
import { radius, spacing, useTheme } from '../theme';
import type { FullList } from './useAssistantThread';

const AnimatedFlashList = Animated.createAnimatedComponent(FlashList<ApiUnitListItem>);

/** What the server understood and could not apply, shown above a unit result. */
export function UnitNotes({ data, lang }: { data: SearchResult; lang: Lang }) {
  const { colors } = useTheme();
  return (
    <View>
      {data.reading ? <Text testID="reading-line" variant="bodySm" weight="bold" style={[styles.note, { color: colors.text }]}>{data.reading}</Text> : null}
      <Text variant="bodySm" weight="bold" style={[styles.note, { color: colors.muted }]}>{data.total} {t(lang, 'results')}{data.relaxed ? ` · ${t(lang, 'relaxedNote')}` : ''}</Text>
      {data.guesses?.length ? <Text testID="guess-note" variant="bodySm" weight="bold" style={[styles.note, { color: colors.accentInk }]}>{data.guesses.map((g) => t(lang, 'guessNote').replace('{typed}', g.typed).replace('{as}', g.as)).join(' ')}</Text> : null}
      {data.unapplied?.length ? <Text testID="unapplied-note" variant="bodySm" weight="bold" style={[styles.note, { color: colors.accentInk }]}>{t(lang, 'unappliedNote')} {data.unapplied.join(' · ')}</Text> : null}
      {data.ignoredTerms?.length ? <Text testID="ignored-note" variant="bodySm" weight="bold" style={[styles.note, { color: colors.accentInk }]}>{t(lang, 'ignoredNote')} {data.ignoredTerms.join(' · ')}</Text> : null}
    </View>
  );
}

/** The whole result list for one search: Active / Sold / Archived with counts, paged on scroll. */
export function FullResults({ full, lang, onStatus, onRetry, onMore, onOpen, onScroll, selectedCode }: {
  full: FullList;
  lang: Lang;
  onStatus: (status: UnitStatus) => void;
  onRetry: () => void;
  onMore: () => void;
  onOpen: (code: string) => void;
  /** The unit open beside the list on tablets: drawn with a 2px brand outline. */
  selectedCode?: string;
  onScroll?: React.ComponentProps<typeof AnimatedFlashList>['onScroll'];
}) {
  const { colors, fills } = useTheme();
  const selection = useSelectionHighlight(full.params.status, fills.action);
  const data = full.data;
  const counts = data?.counts;
  return (
    <View style={styles.flex}>
      {counts ? (
        <View style={styles.chips}>
          {selection.highlight}
          {(['active', 'sold', 'archived'] as const).map((st) => (
            <PressableScale soft key={st} onLayout={selection.measure(st)} accessibilityRole="button" accessibilityState={{ selected: st === full.params.status }} disabled={full.pending || full.loadingMore}
              onPress={() => onStatus(st)}
              style={[styles.chip, { borderColor: st === full.params.status ? colors.primary : colors.border }, st === full.params.status && !selection.highlight && fills.action]}>
              <Text weight="bold" style={{ color: st === full.params.status ? colors.onPrimary : colors.text }}>{t(lang, st)} ({counts[st] ?? 0})</Text>
            </PressableScale>
          ))}
        </View>
      ) : null}
      {full.pending || !data ? (full.error ? <ErrorView message={full.error} retryLabel={t(lang, 'retry')} onRetry={onRetry} /> : <Loading label={t(lang, 'loading')} />) : (
        <AnimatedFlashList
          testID="search-results-list"
          data={[...data.items, ...full.extra]}
          keyExtractor={(u) => u.id}
          ListHeaderComponent={<View>{data.f && data.total > 0 ? <SaveSearchButton f={data.f} /> : null}<UnitNotes data={data} lang={lang} /></View>}
          renderItem={({ item }) => {
            const card = <UnitCard unit={item} lang={lang} onPress={() => onOpen(item.code)} />;
            return selectedCode === item.code ? <View testID={`selected-${item.code}`} style={[styles.selected, { borderColor: colors.primaryText }]}>{card}</View> : card;
          }}
          onScroll={onScroll}
          scrollEventThrottle={16}
          contentContainerStyle={styles.list}
          onEndReached={() => { if (!full.moreError && data.items.length + full.extra.length < data.total) onMore(); }}
          onEndReachedThreshold={0.6}
          ListFooterComponent={full.loadingMore ? <ActivityIndicator style={styles.note} color={colors.spinner} /> : full.moreError ? <ErrorView message={full.moreError} retryLabel={t(lang, 'retry')} onRetry={onMore} /> : null}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  selected: { borderWidth: 2, borderRadius: radius.card },
  list: { paddingBottom: 90 },
  note: { paddingHorizontal: spacing.lg, paddingVertical: spacing.xs },
  chips: { flexDirection: 'row', gap: spacing.sm, paddingHorizontal: spacing.lg, paddingTop: spacing.sm, paddingBottom: spacing.xs },
  chip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: spacing.lg, height: 38, justifyContent: 'center' },
});
