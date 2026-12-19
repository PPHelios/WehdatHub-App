import { arrange, hiddenSlot, slotOf } from '../src/homeOrder';

const keys = (list: { slot: string }[]) => list.map((x) => x.slot);

test('each role gets its own order, an aged item joins Urgent, an unknown one goes last', () => {
  const items = ['something-new', 'hot', 'waiting', 'overdue_calls'].map((slot) => ({ slot, aged: slot === 'hot' }));
  expect(keys(arrange('broker', items).urgent)).toEqual(['overdue_calls', 'waiting', 'hot']);
  expect(keys(arrange('team', items).urgent)).toEqual(['waiting', 'overdue_calls', 'hot']);
  expect(keys(arrange('broker', items).rest)).toEqual(['something-new']);
  expect(keys(arrange('company', [{ slot: 'intake' }, { slot: 'owner-names' }, { slot: 'approvals' }]).urgent)).toEqual(['intake', 'approvals', 'owner-names']);
});

test('lease urgency promotes the combined card and routine work stays below it', () => {
  const items = [{ slot: 'hot' }, { slot: 'leases', urgent: true }, { slot: 'waiting' }, { slot: 'intake' }];
  expect(keys(arrange('company', items).urgent)).toEqual(['intake', 'waiting', 'leases']);
  expect(keys(arrange('company', items).rest)).toEqual(['hot']);
  expect(keys(arrange('company', [{ slot: 'leases' }, { slot: 'hot' }]).rest)).toEqual(['hot', 'leases']);
});

test('what is shown elsewhere is hidden', () => {
  expect(hiddenSlot('company', slotOf('calls'))).toBe(false);
  expect(hiddenSlot('broker', slotOf('calls'))).toBe(true);
  expect(hiddenSlot('solo', slotOf('viewings'))).toBe(true);
  expect(hiddenSlot('team', 'uncontacted')).toBe(true);
});

test('a day without first contact promotes the waiting queue for personal and solo views', () => {
  for (const role of ['broker', 'solo'] as const) {
    expect(arrange(role, [{ slot: 'overdue_calls' }, { slot: 'waiting', dayLate: true }]).urgent[0].slot).toBe('waiting');
  }
});
