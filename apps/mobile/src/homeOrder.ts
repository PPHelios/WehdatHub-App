/** Home ordering for each audience. */
export type HomeColumn = 'company' | 'team' | 'broker' | 'solo' | 'entry';

const ORDER: Record<HomeColumn, string[]> = {
  company: ['intake', 'waiting', 'overdue_calls', 'overdue_viewings', 'approvals', 'owner-names', 'unassigned', 'viewings_today', 'calls_today', 'hot', 'after_viewing', 'leases', 'no_next_step', 'quiet_brokers', 'tomorrow-viewings', 'commissions'],
  team: ['waiting', 'overdue_calls', 'overdue_viewings', 'unassigned', 'calls_today', 'viewings_today', 'after_viewing', 'hot', 'leases', 'stuck-leads', 'no_next_step', 'quiet_brokers', 'tomorrow-viewings'],
  broker: ['overdue_calls', 'overdue_viewings', 'waiting', 'shared-unassigned', 'after_viewing', 'hot', 'leases', 'stuck-leads', 'no_next_step', 'tomorrow-viewings'],
  solo: ['intake', 'overdue_calls', 'overdue_viewings', 'waiting', 'after_viewing', 'hot', 'leases', 'stuck-leads', 'no_next_step', 'tomorrow-viewings', 'commissions'],
  entry: ['owner-names', 'intake', 'leases'],
};

const SAME: Record<string, string> = {
  late: 'overdue_calls', overdue: 'overdue_calls', calls: 'calls_today', viewings: 'viewings_today', overdueViewings: 'overdue_viewings',
  'waiting-over-1h': 'waiting', 'uncontacted-old': 'waiting', expired: 'leases', 'leases-soon': 'leases',
};
export const slotOf = (id: string) => SAME[id] ?? id;

export function hiddenSlot(column: HomeColumn, slot: string): boolean {
  if (slot === 'uncontacted' || slot === 'new-leads' || slot === 'next-viewing') return true;
  return (column === 'broker' || column === 'solo') && (slot === 'calls_today' || slot === 'viewings_today');
}

export function arrange<T extends { slot: string; aged?: boolean; urgent?: boolean; dayLate?: boolean }>(column: HomeColumn, items: T[]): { urgent: T[]; rest: T[] } {
  const order = ORDER[column];
  const rank = (slot: string) => { const i = order.indexOf(slot); return i < 0 ? order.length : i; };
  const urgent = (x: T) => Boolean(x.urgent || x.aged || ['intake', 'waiting', 'overdue_calls', 'overdue_viewings', 'approvals', 'owner-names', 'unassigned', 'shared-unassigned'].includes(x.slot));
  // Outages first. A full day without first contact outranks routine overdue work.
  const priority = (x: T) => x.slot === 'intake' ? -2 : x.slot === 'waiting' && x.dayLate ? -1 : rank(x.slot);
  const sorted = [...items].sort((a, b) => priority(a) - priority(b));
  return { urgent: sorted.filter(urgent), rest: sorted.filter((x) => !urgent(x)) };
}
