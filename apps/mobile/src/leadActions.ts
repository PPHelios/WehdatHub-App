import type { QueryClient } from '@tanstack/react-query';
import { api } from './api';
import { usage } from './usage';
import { t } from './i18n';
import type { Lang } from '@wehdathub/shared';

/** Nudge / assign calls shared by the assistant cards and the Home decision cards. */
export async function nudgeLead(ref: string): Promise<void> {
  await api.nudgeLead(ref);
  usage('lead_nudge_sent', true);
  usage('assistant_action_tapped', true, undefined, { action: 'nudge' });
}

export async function assignLead(queries: QueryClient, ref: string, brokerId: string, version?: number): Promise<void> {
  const ver = version ?? (await api.lead(ref)).lead.version;
  await api.assignLead(ref, ver, brokerId);
  usage('lead_assign', true);
  usage('assistant_action_tapped', true, undefined, { action: 'reassign' });
  for (const key of [['leads'], ['lead', ref], ['today'], ['dashboard']]) queries.invalidateQueries({ queryKey: key });
}

export async function nudgeBroker(id: string): Promise<void> {
  await api.nudgeBroker(id);
  usage('assistant_action_tapped', true, undefined, { action: 'nudge_broker' });
}

export async function distributeUnassigned(queries: QueryClient): Promise<{ assigned: number; refused?: number }> {
  const res = await api.distributeUnassigned();
  usage('assistant_action_tapped', true, undefined, { action: 'distribute_unassigned' });
  for (const key of [['leads'], ['today'], ['dashboard']]) queries.invalidateQueries({ queryKey: key });
  return res;
}

/** What a "distribute evenly" press really did; `failed` when the server refused any lead. */
export function distributedMessage(r: { assigned: number; refused?: number }, lang: Lang): { text: string; failed: boolean } {
  const assigned = r.assigned ? t(lang, 'distributedN').replace('{n}', String(r.assigned)) : '';
  const refused = r.refused ? t(lang, 'distributeRefused').replace('{n}', String(r.refused)) : '';
  return { text: [assigned, refused].filter(Boolean).join(' ') || t(lang, 'distributedNone'), failed: Boolean(r.refused) };
}

export async function nudgeOverdueBrokers(): Promise<{ nudged: number; skipped: number; totalBrokers: number; capped: boolean }> {
  const res = await api.nudgeOverdueBrokers();
  usage('assistant_action_tapped', true, undefined, { action: 'nudge_overdue' });
  return res;
}
