import type { Rights } from '@wehdathub/shared';
import { moreItems, navPlan } from '../../src/roleNav';

const base: Rights = {
  addUnits: true, editUnits: true, leads: true, search: true,
  team: false, owners: false, manager: false, agencyOwner: false, dataEntry: false, teamLead: false,
};

const ROLES: [string, Rights, boolean][] = [
  ['broker', base, false],
  ['team_lead', { ...base, teamLead: true, team: true }, false],
  ['manager', { ...base, manager: true, team: true, owners: true }, false],
  ['owner', { ...base, manager: true, agencyOwner: true, team: true, owners: true }, true],
  ['solo', { ...base, manager: true, agencyOwner: true, team: false, owners: true }, false],
  ['data_entry', { ...base, dataEntry: true, leads: false, owners: true }, false],
];

test.each(ROLES)('navPlan + moreItems for %s has no duplicate screens or forbidden items', (name, r, platformOwner) => {
  const plan = navPlan(r);
  const more = moreItems(r, plan.tabs, platformOwner);
  const moreIds = more.map((m) => m.id);
  expect(new Set(moreIds).size).toBe(moreIds.length);
  if (name !== 'owner') expect(moreIds).not.toContain('platform');
  if (name === 'data_entry') {
    expect(plan.initial).toBe('Units');
    for (const forbidden of ['deals', 'commissions', 'ask', 'calendar']) expect(moreIds).not.toContain(forbidden);
  } else {
    expect(plan.initial).toBe('Search');
  }
});
