import React, { useEffect, useState } from 'react';
import { PressableScale } from './PressableScale';
import { Expandable } from './Expandable';
import { Linking, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useQuery } from '@tanstack/react-query';
import type { AssistantMode, HomeScope, Lang, SearchShortcutGroup } from '@wehdathub/shared';
import { storeSafeUrl } from '../storeSafe';
import { api } from '../api';
import { useAuth } from '../auth';
import { t } from '../i18n';
import type { RootStackParams } from '../navigation';
import { spacing, useTheme } from '../theme';
import { AppText as Text } from './AppText';
import { HomeRow } from './HomeRow';
import { Icon } from './Icon';

const KEY = 'wehdathub.shortcutUse';

/** Appends app=1 before any #fragment so guide links stay chrome-free even against older servers. */
export function withAppParam(url: string): string {
  const [base, hash] = url.split('#');
  if (/[?&]app=1(&|$)/.test(base)) return url;
  const sep = base.includes('?') ? '&' : '?';
  return `${base}${sep}app=1${hash !== undefined ? `#${hash}` : ''}`;
}

/** Search shortcuts: the server's short questions by group, all closed, what was used last on top, greyed ones at the bottom. */
export function SearchShortcuts({ lang, scope, onAsk, onFill, onReady }: { lang: Lang; scope?: HomeScope; onAsk: (q: string, mode: AssistantMode) => void; onFill: (q: string, mode: AssistantMode) => void; onReady?: () => void }) {
  const { colors } = useTheme();
  const nav = useNavigation<NativeStackNavigationProp<RootStackParams>>();
  const brokerId = useAuth((s) => s.broker?.id);
  const storageKey = brokerId ? `${KEY}:${brokerId}` : null;
  const [used, setUsed] = useState<Record<string, number>>({});
  const [open, setOpen] = useState<string>();
  useEffect(() => {
    if (!storageKey) return undefined;
    let active = true;
    AsyncStorage.getItem(storageKey).then((raw) => { if (active && raw) setUsed(JSON.parse(raw)); }).catch(() => undefined);
    return () => { active = false; };
  }, [storageKey]);
  const list = useQuery({ queryKey: ['search-shortcuts', brokerId, lang, scope], queryFn: () => api.searchShortcuts(lang, scope), staleTime: 10 * 60_000 });
  const hasData = Boolean(list.data);
  useEffect(() => {
    if (!list.isPending && hasData) onReady?.();
  }, [list.isPending, hasData, onReady]);

  // Saved outside the state update: running a question closes this list at once, and the update would never run.
  const remember = (group: string, item: string) => {
    const now = Date.now();
    const next = { ...used, [group]: now, [`${group}:${item}`]: now };
    setUsed(next);
    if (storageKey) AsyncStorage.setItem(storageKey, JSON.stringify(next)).catch(() => undefined);
  };
  const press = (group: SearchShortcutGroup, item: SearchShortcutGroup['items'][number]) => {
    if (item.need === 'client') return nav.navigate('NewLead');
    if (item.need === 'unit') return nav.navigate('AddUnit');
    remember(group.id, item.id);
    // A command only fills the box: the names in it are examples to check before sending.
    return group.command ? onFill(item[lang], 'auto') : onAsk(item[lang], item.mode ?? 'auto');
  };

  if (list.isPending) return <Text variant="bodySm" style={{ color: colors.muted }}>{t(lang, 'shortcutsLoading')}</Text>;
  if (!list.data) return <HomeRow testID="shortcuts-retry" title={t(lang, 'shortcutsFailed')} onPress={() => { list.refetch(); }} />;

  const groups = [...list.data.groups].sort((a, b) => (used[b.id] ?? 0) - (used[a.id] ?? 0));
  const suggested = list.data.suggested ?? [];
  const favorites = list.data.favorites ?? [];
  const recent = list.data.recent ?? [];
  return <>
    {suggested.length > 0 ? <View testID="shortcut-section-suggested" style={{ gap: spacing.xs }}>
      <HomeRow testID="shortcut-group-suggested" title={t(lang, 'shortcutsSuggested')} expanded={open === '__suggested'} onPress={() => setOpen(open === '__suggested' ? undefined : '__suggested')} />
      <Expandable open={open === '__suggested'}><View style={{ paddingStart: spacing.xl, gap: spacing.sm }}>
        {suggested.map((item) => (
          <HomeRow key={item.id} testID={`shortcut-suggested-${item.id}`} title={item[lang]} icon="send" subtle chevron={false} onPress={() => onAsk(item.query[lang], 'auto')} />
        ))}
      </View></Expandable>
    </View> : null}
    {favorites.length > 0 ? <View testID="shortcut-section-favorites" style={{ gap: spacing.xs }}>
      <HomeRow testID="shortcut-group-favorites" title={t(lang, 'shortcutsFavorites')} expanded={open === '__favorites'} onPress={() => setOpen(open === '__favorites' ? undefined : '__favorites')} />
      <Expandable open={open === '__favorites'}><View style={{ paddingStart: spacing.xl, gap: spacing.sm }}>
        {favorites.map((item) => (
          <HomeRow key={item.id} testID={`shortcut-favorite-${item.id}`} title={item.name} icon="star" subtle onPress={() => nav.navigate('SavedSearches')} />
        ))}
      </View></Expandable>
    </View> : null}
    {recent.length > 0 ? <View testID="shortcut-section-recent" style={{ gap: spacing.xs }}>
      <HomeRow testID="shortcut-group-recent" title={t(lang, 'shortcutsRecent')} expanded={open === '__recent'} onPress={() => setOpen(open === '__recent' ? undefined : '__recent')} />
      <Expandable open={open === '__recent'}><View style={{ paddingStart: spacing.xl, gap: spacing.sm }}>
        {recent.map((q) => (
          <HomeRow key={q} testID={`shortcut-recent-${q}`} title={q} icon="search" subtle chevron={false} onPress={() => onFill(q, list.data?.recentModes?.[q] ?? 'auto')} />
        ))}
      </View></Expandable>
    </View> : null}
    {groups.map((group) => {
    const items = [...group.items].sort((a, b) => Number(Boolean(a.need)) - Number(Boolean(b.need)) || (used[`${group.id}:${b.id}`] ?? 0) - (used[`${group.id}:${a.id}`] ?? 0));
    const expanded = open === group.id;
    return (
      <React.Fragment key={group.id}>
        <HomeRow testID={`shortcut-group-${group.id}`} title={group.title[lang]} expanded={expanded} onPress={() => setOpen(expanded ? undefined : group.id)} />
        <Expandable open={expanded}><View style={{ paddingStart: spacing.xl, gap: spacing.sm }}>
          {items.map((item) => (
            <HomeRow key={item.id} testID={`shortcut-${group.id}-${item.id}`} title={item[lang]}
              icon="send" subtle chevron={false}
              detail={item.need ? t(lang, item.need === 'client' ? 'shortcutNeedsClient' : 'shortcutNeedsUnit') : null}
              onPress={() => press(group, item)} />
          ))}
          <PressableScale soft testID={`shortcut-all-${group.id}`} accessibilityRole="link" accessibilityLabel={t(lang, 'shortcutsAll')}
            onPress={() => { Linking.openURL(storeSafeUrl(withAppParam(group.helpUrl))).catch(() => undefined); }}
            style={{ flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: spacing.xs, minHeight: 44, paddingHorizontal: spacing.sm }}>
            <Icon name="link" size={16} color={colors.primaryInk} />
            <Text variant="bodySm" weight="bold" style={{ color: colors.primaryInk }}>{t(lang, 'shortcutsAll')}</Text>
          </PressableScale>
        </View></Expandable>
      </React.Fragment>
    );
  })}</>;
}
