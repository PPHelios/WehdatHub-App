import { arrange, hiddenSlot, slotOf } from '../src/homeOrder';

const keys = (list: { slot: string }[]) => list.map((x) => x.slot);

test('each role gets its own order, an aged item joins Urgent, an unknown one goes last', () => {
  const items = ['something-new', 'hot', 'waiting', 'overdue_calls'].map((slot) => ({ slot, aged: slot === 'hot' }));
  expect(keys(arrange('broker', items).urgent)).toEqual(['overdue_calls', 'waiting', 'hot']);
  expect(keys(arrange('team', items).urgent)).toEqual(['waiting', 'overdue_calls', 'hot']);
  expect(keys(arrange('broker', items).rest)).toEqual(['something-new']);
  expect(keys(arrange('company', [{ slot: 'intake' }, { slot: 'owner-names' }, { slot: 'approvals' }]).urgent)).toEqual(['approvals', 'owner-names', 'intake']);
});

test('what is shown elsewhere is hidden', () => {
  expect(hiddenSlot('company', slotOf('calls'))).toBe(false);
  expect(hiddenSlot('broker', slotOf('calls'))).toBe(true);
  expect(hiddenSlot('solo', slotOf('viewings'))).toBe(true);
  expect(hiddenSlot('team', 'uncontacted')).toBe(true);
});
