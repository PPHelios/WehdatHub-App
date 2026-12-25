import React from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { OwnerDeletion } from '@wehdathub/shared';
import { api } from '../../api';
import { currentLang } from '../../auth';
import { Button } from '../../components/Button';
import { useConfirmAction } from '../../components/ConfirmAction';
import { SectionCard, StatusLine } from '../../components/SectionCard';
import { dayText } from '../../dates';
import { labelOf, odt } from '../../ownerDashText';
import { Muted, OwnerPage, ownerOnly, refreshPlatform } from './parts';

/** Account deletions waiting for the owner, the nearest due date first (the server's order). */
export const OwnerDeletionsScreen = ownerOnly(function OwnerDeletions() {
  const lang = currentLang();
  const qc = useQueryClient();
  const { confirm, sheet } = useConfirmAction();
  const q = useQuery({ queryKey: ['platform', 'deletions'], queryFn: ({ signal }) => api.platformDeletions(signal) });
  const who = (r: OwnerDeletion) => [r.person, r.agency].filter(Boolean).join(' · ') || '—';
  const done = (r: OwnerDeletion) => confirm({
    title: odt(lang, r.dueAt ? 'deletionAsk' : 'deletionCloseAsk'), body: odt(lang, 'deletionBody', { w: who(r) }), label: odt(lang, r.dueAt ? 'deletionDone' : 'deletionClose'), done: odt(lang, 'deletionSaved'),
    run: async () => { await api.platformDeletionDone(r.id); await refreshPlatform(qc, 'deletions'); },
  });
  return (
    <OwnerPage q={q} testID="owner-deletions">
      {({ items }) => (
        <>
          <Muted>{odt(lang, items.length ? 'deletionsHint' : 'deletionsNone')}</Muted>
          {items.map((r) => (
            <SectionCard key={r.id} testID={`deletion-${r.id}`} title={who(r)} subtitle={labelOf(lang, 'scope', r.scope)}>
              {r.dueAt
                ? <StatusLine label={odt(lang, 'deletionDue', { d: dayText(lang, r.dueAt) })} tone={new Date(r.dueAt).getTime() <= Date.now() ? 'critical' : 'warn'} icon="calendar" />
                : <StatusLine label={odt(lang, 'deletionWaiting')} tone="neutral" icon="minus" />}
              <Button testID={`deletion-done-${r.id}`} variant="secondary" label={odt(lang, r.dueAt ? 'deletionDone' : 'deletionClose')} onPress={() => done(r)} />
            </SectionCard>
          ))}
          {sheet}
        </>
      )}
    </OwnerPage>
  );
});
