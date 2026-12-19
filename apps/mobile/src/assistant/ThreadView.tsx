import React, { useRef } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useQueryClient } from '@tanstack/react-query';
import type { AssistantContext, AssistantMode, Lang, LeadQueue, UnitStatus } from '@wehdathub/shared';
import { assignLead, nudgeBroker, nudgeLead } from '../leadActions';
import { track } from '../analytics';
import { AppText as Text } from '../components/AppText';
import { Icon } from '../components/Icon';
import { t } from '../i18n';
import type { RootStackParams } from '../navigation';
import { spacing, useTheme } from '../theme';
import { usage } from '../usage';
import { TurnView, type TurnHandlers } from './TurnView';
import type { Turn, TurnSource } from './thread';

const ASSISTANT_NAV_SCREENS = new Set(['Lead', 'LeadsList', 'Team', 'Dashboard', 'Deals', 'Sources', 'Commissions', 'Requests', 'Owners', 'Leases', 'UnitsList', 'WinLoss', 'Prices', 'Plan', 'Projects', 'Calendar', 'ColdCallSheet', 'CashActivity', 'ColdCallOutputs', 'Unit', 'NewLead']);

/** The conversation: a "New conversation" header, then every turn, newest at the bottom. */
export function ThreadView({ turns, lang, mode, onSend, onRetry, onSelect, onSearchAnyway, onSeeAll, onNewConversation, onChangeMode, onChangeSearch, onOpenQueue, onRate, onOpenReport, onScroll }: {
  turns: Turn[];
  lang: Lang;
  mode: AssistantMode;
  onSend: (q: string, source: TurnSource, mode?: AssistantMode, context?: AssistantContext | null) => void;
  onRetry: (id: string) => void;
  onSelect?: TurnHandlers['onSelect'];
  onSearchAnyway: (id: string) => void;
  onSeeAll: (turn: Turn, status?: UnitStatus) => void;
  onNewConversation: () => void;
  onChangeMode: (mode: AssistantMode) => void;
  onChangeSearch: (q: string) => void;
  onOpenQueue: (queue: LeadQueue) => void;
  onRate: TurnHandlers['onRate'];
  onOpenReport: TurnHandlers['onOpenReport'];
  onScroll: React.ComponentProps<typeof Animated.ScrollView>['onScroll'];
}) {
  const { colors } = useTheme();
  const nav = useNavigation<NativeStackNavigationProp<RootStackParams>>();
  const queries = useQueryClient();
  const scroller = useRef<Animated.ScrollView>(null);
  const prevTurnCount = useRef(turns.length);
  const openUnit = (code: string) => { track('search_unit_opened'); nav.navigate('Unit', { code }); };
  const handlers: TurnHandlers = {
    onSend: (q, source, fromAnswer) => fromAnswer
      ? onSend(q, source, fromAnswer.response?.modeUsed, fromAnswer.response?.nextContext ?? null)
      : onSend(q, source),
    onRetry,
    onSelect,
    onRate,
    onOpenReport,
    onSearchAnyway,
    onSeeAll,
    onOpenUnit: openUnit,
    onUseFilters: () => nav.navigate('UnitsList'),
    onOpenProject: (id, name) => nav.navigate('Project', { id, name }),
    cards: {
      onAssignLead: (ref, brokerId, version) => assignLead(queries, ref, brokerId, version),
      onNudgeLead: nudgeLead,
      onNudgeBroker: nudgeBroker,
      onOpenLead: (ref) => nav.navigate('Lead', { ref }),
      onOpenUnit: openUnit,
      onPivotPrimary: (q) => {
        usage('assistant_action_tapped', true, undefined, { action: 'pivot_primary' });
        usage('route_override', true, undefined, { action: 'pivot_primary', mode, to_mode: 'primary' });
        onChangeMode('primary');
        onSend(q, 'chip', 'primary');
      },
      onViewAllMarkets: (q) => {
        usage('assistant_action_tapped', true, undefined, { action: 'view_all_markets' });
        usage('route_override', true, undefined, { action: 'view_all_markets', mode, to_mode: 'auto' });
        const broadened = q.replace(/\b(?:resale|secondary)\b|ريسيل|اعاد[هة]\s*البيع/gi, ' ').replace(/\s+/g, ' ').trim() || q;
        onChangeMode('auto');
        onSend(broadened, 'chip', 'auto');
      },
      onChangeSearch: (q) => {
        usage('assistant_action_tapped', true, undefined, { action: 'change_search' });
        usage('search_corrected', true, undefined, { action: 'change_search', mode });
        onChangeSearch(q);
      },
      onShareSummary: () => usage('assistant_action_tapped', true, undefined, { action: 'share_summary' }),
      onNavigateLink: (target, params) => {
        if (target === 'Search' && typeof params?.q === 'string') { onSend(params.q, 'chip'); return; }
        // A lead-list link may carry the dated calendar list that replaces it here.
        if (target === 'LeadsList' && params?.calendar) { nav.navigate('Calendar', params.calendar as never); return; }
        // A lead-list link may carry the dated calendar list that replaces it here.
        if (target === 'LeadsList' && params?.calendar) { nav.navigate('Calendar', params.calendar as never); return; }
        if (ASSISTANT_NAV_SCREENS.has(target)) nav.navigate(...(params ? [target, params] : [target]) as never);
      },
      onSelectOption: (q) => onSend(q, 'chip'),
      onOpenQueue,
    },
  };
  return (
    <View style={styles.flex}>
      <View style={styles.header}>
        <Pressable testID="new-conversation" accessibilityRole="button" onPress={onNewConversation} style={styles.newButton}>
          <Icon name="plus" size={14} color={colors.primaryInk} />
          <Text variant="caption" weight="bold" style={{ color: colors.primaryInk }}>{t(lang, 'newConversation')}</Text>
        </Pressable>
      </View>
      <Animated.ScrollView
        ref={scroller}
        testID="thread-list"
        keyboardShouldPersistTaps="handled"
        onScroll={onScroll}
        scrollEventThrottle={16}
        onContentSizeChange={() => {
          if (turns.length > prevTurnCount.current && turns.length > 1) {
            scroller.current?.scrollToEnd({ animated: true });
          }
          prevTurnCount.current = turns.length;
        }}
        contentContainerStyle={styles.content}
      >
        {turns.map((turn, i) => <TurnView key={turn.id} turn={turn} lang={lang} index={i} handlers={handlers} />)}
      </Animated.ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  header: { flexDirection: 'row', paddingHorizontal: spacing.lg, paddingTop: spacing.sm },
  newButton: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, minHeight: 36, paddingHorizontal: spacing.md, borderWidth: 1, borderRadius: 999 },
  content: { padding: spacing.lg, paddingBottom: 130, gap: spacing.xl },
});
