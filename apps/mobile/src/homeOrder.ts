/** Home tiles per role: what sits under Urgent and under Need follow-up, each in order (owner's approved table, Dec 2026). */
export type HomeColumn = 'company' | 'team' | 'broker' | 'solo';

const ORDER: Record<HomeColumn, { urgent: string[]; rest: string[] }> = {
  company: {
    urgent: ['approvals', 'owner-names', 'intake', 'waiting', 'unassigned', 'overdue_calls', 'overdue_viewings', 'quiet_brokers'],
    rest: ['hot', 'after_viewing', 'no_next_step', 'viewings_today', 'calls_today', 'tomorrow-viewings', 'commissions', 'expired', 'leases-soon'],
  },
  team: {
    urgent: ['waiting', 'overdue_calls', 'overdue_viewings', 'quiet_brokers'],
    rest: ['after_viewing', 'hot', 'stuck-leads', 'no_next_step', 'calls_today', 'viewings_today', 'tomorrow-viewings'],
  },
  broker: {
    urgent: ['overdue_calls', 'overdue_viewings', 'waiting', 'shared-unassigned'],
    rest: ['after_viewing', 'hot', 'stuck-leads', 'no_next_step', 'tomorrow-viewings'],
  },
  solo: {
    urgent: ['overdue_calls', 'overdue_viewings', 'waiting', 'intake'],
    rest: ['after_viewing', 'hot', 'stuck-leads', 'no_next_step', 'tomorrow-viewings', 'commissions', 'leases-soon'],
  },
};

// Metric keys (old servers) and priority ids that are the same place in the order.
const SAME: Record<string, string> = {
  late: 'overdue_calls', overdue: 'overdue_calls', calls: 'calls_today', viewings: 'viewings_today', overdueViewings: 'overdue_viewings',
  'waiting-over-1h': 'waiting', 'uncontacted-old': 'waiting',
};
export const slotOf = (id: string) => SAME[id] ?? id;

/** Shown elsewhere: fresh leads by the live lead card, a broker's and solo's day by the appointments list. */
export function hiddenSlot(column: HomeColumn, slot: string): boolean {
  if (slot === 'uncontacted' || slot === 'new-leads' || slot === 'next-viewing') return true;
  return (column === 'broker' || column === 'solo') && (slot === 'calls_today' || slot === 'viewings_today');
}

/** Splits into the two sections. An aged item joins Urgent, after the fixed ones; an unknown one goes last. */
export function arrange<T extends { slot: string; aged?: boolean }>(column: HomeColumn, items: T[]): { urgent: T[]; rest: T[] } {
  const { urgent, rest } = ORDER[column];
  const all = [...urgent, ...rest];
  const rank = (slot: string) => { const i = all.indexOf(slot); return i < 0 ? all.length : i; };
  const sorted = [...items].sort((a, b) => rank(a.slot) - rank(b.slot));
  const fixed = sorted.filter((x) => urgent.includes(x.slot));
  return {
    urgent: [...fixed, ...sorted.filter((x) => x.aged && !urgent.includes(x.slot))],
    rest: sorted.filter((x) => !x.aged && !urgent.includes(x.slot)),
  };
}
