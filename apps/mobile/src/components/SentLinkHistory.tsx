import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { Lang, SentLinkRow } from '@wehdathub/shared';
import { api } from '../api';
import { currentLang } from '../auth';
import { rowDate } from '../dates';
import { t } from '../i18n';
import type { RootStackParams } from '../navigation';
import { useTheme } from '../theme';
import { AppText as Text } from './AppText';
import { Button } from './Button';
import { Section } from './Section';
import { num, str } from '../screens/Deals.shared';

export function sentLinkTitle(x: SentLinkRow, lang: Lang) {
  const codes = x.codes?.join(' · ') || str(x.unit_code);
  if (x.kind === 'offer') return str(x.offer_title) || codes || t(lang, 'linksOffers');
  if (x.kind === 'compare') return codes || t(lang, 'linksCompare');
  return [codes, str(x.compound)].filter(Boolean).join(' · ') || t(lang, 'units');
}

export const sentLinkFocus = (row: SentLinkRow) => row.kind && row.id ? `${row.kind}:${row.id}` : undefined;

export function SentLinkHistory({ unit, leadRef, leadLabel, onNavigate }: { unit?: string; leadRef?: string; leadLabel?: string; onNavigate?: () => void }) {
  const lang = currentLang();
  const { colors } = useTheme();
  const nav = useNavigation<NativeStackNavigationProp<RootStackParams>>();
  const [open, setOpen] = useState(false);
  const history = useQuery({
    queryKey: ['sentLinks', 'history', unit, leadRef],
    queryFn: ({ signal }) => api.sentLinkHistory({ unit, leadRef, sort: 'sent' }, signal),
    retry: false,
  });
  const summary = history.data?.summary;
  const count = history.data?.total;
  const value = summary
    ? t(lang, 'linksSentSummary').replace('{n}', num(summary.total)).replace('{o}', num(summary.opened))
    : count === undefined ? undefined : `${num(count)} ${t(lang, count === 1 ? 'dlLinkOne' : 'dlLinks')}`;
  const view = (focus?: string) => {
    onNavigate?.();
    nav.push('SentLinks', { focus, unit, leadRef, leadLabel });
  };
  return (
    <Section testID="sent-link-history" title={t(lang, 'sentLinks')} value={value} open={open} onToggle={setOpen}>
      {open ? <>
        {history.isPending ? <Text style={{ color: colors.muted }}>{t(lang, 'loading')}</Text> : null}
        {history.isError ? <Button variant="quiet" label={t(lang, 'retry')} onPress={() => history.refetch()} /> : null}
        {history.data && !count ? <Text style={{ color: colors.muted }}>{t(lang, 'noLinks')}</Text> : null}
        {summary?.stopped ? <Text style={{ color: colors.muted }}>{t(lang, 'linksStoppedCount').replace('{n}', num(summary.stopped))}</Text> : null}
        {history.data?.rows.slice(0, 3).map((row) => {
          const focus = sentLinkFocus(row);
          const title = sentLinkTitle(row, lang);
          const sent = row.created_at ? rowDate(lang, str(row.created_at)) : '';
          const state = row.state === 'stopped' ? t(lang, 'linksStopped') : row.state === 'expired' ? t(lang, 'linksExpired') : Number(row.open_count) > 0 ? t(lang, 'dlOpens').replace('{n}', num(row.open_count)) : t(lang, 'dlNotOpened');
          return <Button key={focus ?? str(row.token_hash)} variant="quiet" label={[title, sent, state].filter(Boolean).join(' · ')} onPress={() => view(focus)} />;
        })}
        {count ? <Button variant="secondary" label={t(lang, 'linksViewAll')} onPress={() => view()} /> : null}
      </> : null}
    </Section>
  );
}

export function PreviousShare({ row, onActivity, disabled }: { row: SentLinkRow; onActivity: () => void; disabled?: boolean }) {
  const lang = currentLang();
  const { colors } = useTheme();
  const sent = row.created_at ? rowDate(lang, str(row.created_at)) : '';
  return <>
    <Text style={{ color: colors.text }}>{t(lang, 'linksPrevious')}</Text>
    {sent ? <Text style={{ color: colors.muted }}>{t(lang, 'dlSent')} {sent}{row.sent_by ? ` · ${str(row.sent_by)}` : ''}</Text> : null}
    <Button variant="quiet" label={t(lang, 'linksViewActivity')} onPress={onActivity} disabled={disabled} />
  </>;
}
