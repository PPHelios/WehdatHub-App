// Split out of DealsScreens: same code, smaller files.
import React from 'react';
import { useRoute } from '@react-navigation/native';
import { currentLang } from '../auth';
import { ErrorView, Loading } from '../components/StateViews';
import { errorText } from '../errors';
import { t } from '../i18n';

export const num = (v: unknown) => (v === null || v === undefined || v === '' ? '—' : Number(v).toLocaleString('en-US'));

export const str = (v: unknown) => (v === null || v === undefined ? '' : String(v));

const EMPTY_ROUTE = { params: {} };

export const useSafeRoute = typeof useRoute === 'function' ? useRoute : () => EMPTY_ROUTE;

export function Gate<T>({ q, children }: { q: { isPending: boolean; isError: boolean; error: unknown; data?: T; refetch: () => Promise<unknown> }; children: (d: T) => React.ReactElement }) {
  const lang = currentLang();
  if (q.isPending) return <Loading kind="cards" label={t(lang, 'loading')} />;
  if (!q.data) return <ErrorView message={errorText(q.error, lang)} retryLabel={t(lang, 'retry')} onRetry={async () => { await q.refetch(); }} />;
  return children(q.data);
}
