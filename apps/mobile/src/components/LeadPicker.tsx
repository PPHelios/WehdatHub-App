import React, { useState } from 'react';
import { View } from 'react-native';
import { useInfiniteQuery } from '@tanstack/react-query';
import type { ApiLead } from '@wehdathub/shared';
import { api } from '../api';
import { currentLang } from '../auth';
import { errorText } from '../errors';
import { t } from '../i18n';
import { spacing } from '../theme';
import { useDebounced } from '../useDebounced';
import { Button } from './Button';
import { LeadCard } from './LeadCard';
import { EmptyView, ErrorView, Loading } from './StateViews';
import { SearchBar } from './SearchBar';

export function LeadPicker({ initial = '', onPick }: { initial?: string; onPick: (lead: ApiLead) => void }) {
  const lang = currentLang();
  const [text, setText] = useState(initial);
  const q = useDebounced(text.trim());
  const list = useInfiniteQuery({
    queryKey: ['leads', 'picker', q],
    queryFn: ({ pageParam }) => api.leads({ q, offset: pageParam }),
    initialPageParam: 0,
    getNextPageParam: (page) => page.more ? page.offset + page.limit : undefined,
    enabled: q.length > 0,
  });
  const items = list.data?.pages.flatMap((page) => page.items) ?? [];
  return <View style={{ gap: spacing.sm }}>
    <SearchBar placeholder={t(lang, 'searchLeads')} value={text} onChangeText={setText} testID="lead-picker-input" />
    {q && list.isPending ? <Loading kind="people" label={t(lang, 'loading')} /> : null}
    {list.isError ? <ErrorView message={errorText(list.error, lang)} retryLabel={t(lang, 'retry')} onRetry={() => list.refetch()} /> : null}
    {q && list.isSuccess && !items.length ? <EmptyView title={t(lang, 'noLeads')} icon="leads" actionLabel={t(lang, 'clearSearch')} onAction={() => setText('')} /> : null}
    {items.map((lead) => <LeadCard key={lead.ref} lead={lead} lang={lang} disabled={q !== text.trim()} onPress={() => onPick(lead)} />)}
    {list.hasNextPage ? <Button variant="secondary" label={lang === 'ar' ? 'ليدز أكتر' : 'More leads'} loading={list.isFetchingNextPage} onPress={() => list.fetchNextPage()} /> : null}
  </View>;
}
