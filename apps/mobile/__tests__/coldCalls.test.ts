import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ApiClientError } from '@wehdathub/shared';
import { ColdCallSheetScreen } from '../src/screens/ColdCallSheetScreen';
import { LeadsScreen } from '../src/screens/LeadsScreen';
import { LeadScreen } from '../src/screens/LeadScreen';
import { api } from '../src/api';
import { useAuth } from '../src/auth';

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

let mockRouteParams: Record<string, unknown> = { id: 's1', title: 'Nasr City Oct' };
const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: mockNavigate, goBack: jest.fn(), setOptions: jest.fn() }),
  useRoute: () => ({ params: mockRouteParams }),
  useFocusEffect: () => {},
}));

jest.mock('../src/layout', () => ({
  ...jest.requireActual('../src/layout'),
  usePicked: (open: (id: string) => void) => ({ pair: false, picked: null, pick: open }),
  useWide: () => false,
  useColumns: () => 1,
  Split: () => null,
}));

jest.mock('../src/api', () => ({
  api: {
    me: jest.fn(),
    coldCallSheets: jest.fn(),
    coldCallRows: jest.fn(),
    assignColdCallSheet: jest.fn(),
    assignColdCallRow: jest.fn(),
    updateColdCallStatus: jest.fn(),
    undoColdCallMark: jest.fn(),
    unblockColdCallRow: jest.fn(),
    nextColdCallRow: jest.fn(),
    requestColdCallRemoval: jest.fn(),
    coldCallRuns: jest.fn(),
    updateColdCallNotes: jest.fn(),
    convertColdCallRow: jest.fn(),
    convertColdCallRowToOwner: jest.fn(),
    coldCallUnitPrefill: jest.fn(),
    owners: jest.fn(),
    ownerRenames: jest.fn(),
    leads: jest.fn(),
    leadCounts: jest.fn(),
    leadFilters: jest.fn(),
    lead: jest.fn(),
    team: jest.fn(),
  },
}));

const m = api as unknown as Record<string, jest.Mock>;

function wrap(ui: React.ReactElement, client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { gcTime: 0 } } })) {
  return render(React.createElement(QueryClientProvider, { client }, ui));
}

beforeEach(() => {
  jest.clearAllMocks();
  mockRouteParams = { id: 's1', title: 'Nasr City Oct' };
  useAuth.setState({ status: 'signedIn', broker: { id: 'u1', name: 'Mona', role: 'data_entry', lang: 'en' } });
  m.me.mockResolvedValue({ rights: { addUnits: true, editUnits: true, leads: true, search: true, team: false, owners: false, manager: false, agencyOwner: false, dataEntry: false, teamLead: false }, workspace: null });
  m.team.mockResolvedValue({ items: [] });
});

test('data_entry role hides Keep-for-me / CRM Lead link and always passes route: round_robin', async () => {
  m.coldCallRows.mockResolvedValue({
    sheet: { id: 's1', title: 'Nasr City Oct', source_label: 'Oct Cold', status: 'active', total_rows: 2, version: 1, canManage: true },
    rows: [
      {
        id: 'r1',
        sheet_id: 's1',
        row_num: 1,
        name: 'Karim',
        phone_e164: '+201011122233',
        phone2_e164: null,
        area_or_compound: 'Madinaty',
        notes: null,
        assigned_broker_id: 'u1',
        assignee_name: 'Mona',
        status: 'unworked',
        callback_at: null,
        last_called_at: null,
        converted_at: null,
        version: 1,
        crossSheet: null,
        canWork: true,
        canAssign: true,
      },
      {
        id: 'r2',
        sheet_id: 's1',
        row_num: 2,
        name: 'Salma',
        phone_e164: '+201022233344',
        phone2_e164: null,
        area_or_compound: 'Rehab',
        notes: null,
        assigned_broker_id: 'u1',
        assignee_name: 'Mona',
        status: 'converted',
        callback_at: null,
        last_called_at: '2026-11-28T10:00:00Z',
        converted_at: '2026-11-28T11:00:00Z',
        converted_lead_ref: undefined,
        version: 2,
        crossSheet: null,
        canWork: false,
        canAssign: false,
      },
    ],
    counts: { all: 2, unworked: 1, converted: 1 },
    total: 2,
    more: false,
    brokers: [{ id: 'b1', name: 'Tarek', role: 'broker' }],
    canRoundRobin: true,
    isDataEntry: true,
  });
  m.convertColdCallRow.mockResolvedValue({
    outcome: 'converted',
    row: {
      id: 'r1',
      sheet_id: 's1',
      row_num: 1,
      name: 'Karim',
      phone_e164: '+201011122233',
      phone2_e164: null,
      area_or_compound: 'Madinaty',
      notes: null,
      assigned_broker_id: 'u1',
      assignee_name: 'Mona',
      status: 'converted',
      callback_at: null,
      last_called_at: null,
      converted_at: '2026-11-29T00:00:00Z',
      version: 2,
      crossSheet: null,
      canWork: false,
      canAssign: false,
    },
  });

  wrap(React.createElement(ColdCallSheetScreen));
  await waitFor(() => expect(screen.getByTestId('cc-row-r1')).toBeTruthy());
  expect(screen.queryByTestId('cc-lead-link-r2')).toBeNull();

  await fireEvent.press(screen.getByTestId('cc-convert-btn-r1'));
  await waitFor(() => expect(screen.getByTestId('cc-convert-modal')).toBeTruthy());
  expect(screen.queryByTestId('cc-route-keep')).toBeNull();
  await fireEvent.press(screen.getByTestId('cc-convert-confirm'));

  await waitFor(() =>
    expect(m.convertColdCallRow).toHaveBeenCalledWith(
      'r1',
      expect.objectContaining({ route: 'round_robin', version: 1 }),
    ),
  );
});

test('409 conflict handler updates cached row state with latest server row and surfaces bilingual message', async () => {
  useAuth.setState({ status: 'signedIn', broker: { id: 'b1', name: 'Tarek', role: 'broker', lang: 'en' } });
  m.coldCallRows.mockResolvedValue({
    sheet: { id: 's1', title: 'Nasr City Oct', source_label: 'Oct Cold', status: 'active', total_rows: 1, version: 1, canManage: false },
    rows: [
      {
        id: 'r1',
        sheet_id: 's1',
        row_num: 1,
        name: 'Karim',
        phone_e164: '+201011122233',
        phone2_e164: null,
        area_or_compound: 'Madinaty',
        notes: null,
        assigned_broker_id: 'b1',
        assignee_name: 'Tarek',
        status: 'unworked',
        callback_at: null,
        last_called_at: null,
        converted_at: null,
        version: 1,
        crossSheet: { count: 2, lastStatus: 'call_back' },
        canWork: true,
        canAssign: false,
      },
    ],
    counts: { all: 1, unworked: 1 },
    total: 1,
    more: false,
    brokers: [],
    canRoundRobin: false,
    isDataEntry: false,
  });
  m.updateColdCallStatus.mockRejectedValueOnce(
    new ApiClientError(409, 'conflict', null, {
      message: 'This row changed elsewhere — refreshed to the latest state.',
      row: {
        id: 'r1',
        sheet_id: 's1',
        row_num: 1,
        name: 'Karim',
        phone_e164: '+201011122233',
        phone2_e164: null,
        area_or_compound: 'Madinaty',
        notes: null,
        assigned_broker_id: 'b1',
        assignee_name: 'Tarek',
        status: 'call_back',
        callback_at: '2026-11-30T10:00:00Z',
        last_called_at: null,
        converted_at: null,
        version: 3,
        crossSheet: { count: 2, lastStatus: 'call_back' },
        canWork: true,
        canAssign: false,
      },
    }),
  );

  wrap(React.createElement(ColdCallSheetScreen));
  await waitFor(() => expect(screen.getByTestId('cc-cross-r1')).toBeTruthy());
  await fireEvent.press(screen.getByTestId('cc-status-no_answer-r1'));

  await waitFor(() => expect(screen.getByTestId('cc-error-banner')).toBeTruthy());
  expect(screen.getByTestId('cc-error-banner')).toHaveTextContent('This row changed elsewhere — refreshed to the latest state.');
  expect(screen.getByTestId('cc-status-badge-r1')).toHaveTextContent(/Call back/i);
});

test('LeadsScreen filter state sends source & createdBy to api.leads and api.leadCounts, and LeadScreen renders Added by', async () => {
  useAuth.setState({ status: 'signedIn', broker: { id: 'm1', name: 'Hany', role: 'manager', lang: 'en' } });
  mockRouteParams = {};
  m.leadFilters.mockResolvedValue({
    sources: ['Cold Call', 'Facebook'],
    creators: [{ id: 'u1', name: 'Mona', role: 'data_entry' }],
  });
  m.leads.mockResolvedValue({
    items: [
      {
        ref: 'L-10',
        name: 'Karim',
        phones: ['+201011122233'],
        kind: 'buyer',
        stage: 'new',
        lostReason: null,
        source: 'Cold Call',
        notes: null,
        nextFollowUpAt: null,
        followUpKind: null,
        followUpNote: null,
        lastContactAt: null,
        assignee: 'Tarek',
        assigneeId: 'b1',
        createdById: 'u1',
        createdByName: 'Mona',
        version: 1,
      },
    ],
    more: false,
    total: 1,
    offset: 0,
    limit: 20,
  });
  m.leadCounts.mockResolvedValue({ counts: { all: 1 } });

  await wrap(React.createElement(LeadsScreen));
  await fireEvent.press(await screen.findByTestId('leads-filters'));
  await fireEvent.press(screen.getByTestId('lead-filter-source'));
  await waitFor(() => expect(screen.getAllByText('Cold Call').length).toBeGreaterThan(0));
  await fireEvent.press(screen.getAllByText('Cold Call')[0]);

  await waitFor(() =>
    expect(m.leads).toHaveBeenCalledWith(expect.objectContaining({ source: 'Cold Call' })),
  );
  await waitFor(() =>
    expect(m.leadCounts).toHaveBeenCalledWith(undefined, undefined, undefined, undefined, 'Cold Call', undefined, { team: undefined }),
  );

  await fireEvent.press(screen.getByTestId('lead-filter-creator'));
  await waitFor(() => expect(screen.getByText('Mona')).toBeTruthy());
  await fireEvent.press(screen.getByText('Mona'));

  await waitFor(() =>
    expect(m.leads).toHaveBeenCalledWith(expect.objectContaining({ source: 'Cold Call', createdBy: 'u1' })),
  );
  await waitFor(() =>
    expect(m.leadCounts).toHaveBeenCalledWith(undefined, undefined, undefined, undefined, 'Cold Call', 'u1', { team: undefined }),
  );

  await waitFor(() => expect(screen.getByTestId('lead-attr-L-10')).toBeTruthy());
  expect(screen.getByTestId('lead-attr-L-10')).toHaveTextContent('Cold Call');
  expect(screen.getByTestId('lead-attr-L-10')).not.toHaveTextContent('Added by');

  mockRouteParams = { ref: 'L-10' };
  m.lead.mockResolvedValue({
    lead: {
      ref: 'L-10',
      name: 'Karim',
      phones: ['+201011122233'],
      kind: 'buyer',
      stage: 'new',
      lostReason: null,
      source: 'Cold Call',
      notes: null,
      nextFollowUpAt: null,
      followUpKind: null,
      followUpNote: null,
      lastContactAt: null,
      assignee: 'Tarek',
      assigneeId: 'b1',
      createdById: 'u1',
      createdByName: 'Mona',
      version: 1,
    },
    timeline: [],
    canWork: true,
    canCollaborate: true,
    canAssign: true,
    canClaim: false,
  });

  wrap(React.createElement(LeadScreen));
  await waitFor(() => expect(screen.getByTestId('lead-added-by')).toHaveTextContent('Added by Mona · Cold Call'));
});

test('owners sheet: Add as owner, Include call notes toggle -> AddUnit navigation, and need_unit/unit_collected pills', async () => {
  useAuth.setState({ status: 'signedIn', broker: { id: 'u1', name: 'Tarek', role: 'broker', lang: 'en' } });
  m.coldCallRows.mockResolvedValue({
    sheet: { id: 's1', title: 'Owners Oct', source_label: 'Oct', sheet_kind: 'owners', status: 'active', total_rows: 1, version: 1, canManage: false },
    rows: [
      {
        id: 'r1',
        sheet_id: 's1',
        row_num: 1,
        name: 'Ahmed',
        phone_e164: '+201012345678',
        phone2_e164: null,
        area_or_compound: 'Mivida',
        notes: '01012345678 Ahmed 3BR Mivida 8M',
        assigned_broker_id: 'u1',
        assignee_name: 'Tarek',
        status: 'unworked',
        callback_at: null,
        last_called_at: null,
        converted_at: null,
        version: 1,
        crossSheet: null,
        ownerMatch: null,
        canWork: true,
        canAssign: false,
      },
    ],
    counts: { all: 1, unworked: 1, need_unit: 0, unit_collected: 0 },
    total: 1,
    more: false,
    brokers: [],
    canRoundRobin: false,
    isDataEntry: false,
  });
  m.convertColdCallRowToOwner.mockResolvedValue({
    outcome: 'created',
    owner: { id: 'o1', code: 'O-0001', name: 'Ahmed' },
    row: {
      id: 'r1',
      sheet_id: 's1',
      row_num: 1,
      name: 'Ahmed',
      phone_e164: '+201012345678',
      phone2_e164: null,
      area_or_compound: 'Mivida',
      notes: '01012345678 Ahmed 3BR Mivida 8M',
      assigned_broker_id: 'u1',
      assignee_name: 'Tarek',
      status: 'need_unit',
      callback_at: null,
      last_called_at: null,
      converted_at: null,
      converted_owner_id: 'o1',
      version: 2,
      crossSheet: null,
      ownerMatch: { exists: true, isVip: false, ownerId: 'o1', code: 'O-0001', name: 'Ahmed' },
      canWork: true,
      canAssign: false,
    },
  });
  m.coldCallUnitPrefill.mockResolvedValue({
    rowId: 'r1',
    sheetId: 's1',
    ownerId: 'o1',
    ownerName: 'Ahmed',
    ownerPhone: '+201012345678',
    compound: 'Mivida',
    notes: null,
    isVipMasked: false,
  });

  wrap(React.createElement(ColdCallSheetScreen));
  await waitFor(() => expect(screen.getByTestId('cc-tab-need_unit')).toBeTruthy());
  expect(screen.getByTestId('cc-tab-unit_collected')).toBeTruthy();

  await fireEvent.press(screen.getByTestId('cc-convert-owner-r1'));
  await waitFor(() => expect(m.convertColdCallRowToOwner).toHaveBeenCalledWith('r1', { version: 1 }));

  await fireEvent.press(screen.getByTestId('cc-more-r1'));
  // Toggle Include call notes OFF, then press Create Unit
  await fireEvent.press(screen.getByTestId('cc-include-notes-toggle'));
  await fireEvent.press(screen.getByTestId('cc-create-unit-r1'));
  await waitFor(() => expect(m.coldCallUnitPrefill).toHaveBeenCalledWith('r1', false));
  await waitFor(() =>
    expect(mockNavigate).toHaveBeenCalledWith('AddUnit', expect.objectContaining({
      fresh: true,
      fields: expect.objectContaining({ owner_phone: '+201012345678', owner_name: 'Ahmed', compound: 'Mivida' }),
    })),
  );
});

test('OwnersScreen Cold Call · No unit yet filter passes coldCallUnitless: true', async () => {
  const { OwnersScreen } = require('../src/screens/OwnersScreen');
  useAuth.setState({ status: 'signedIn', broker: { id: 'u1', name: 'Tarek', role: 'broker', lang: 'en' } });
  m.owners.mockResolvedValue({ items: [], more: false });
  m.ownerRenames.mockResolvedValue({ items: [] });

  wrap(React.createElement(OwnersScreen));
  await waitFor(() => expect(screen.getByTestId('owners-cc-unitless-filter')).toBeTruthy());
  await fireEvent.press(screen.getByTestId('owners-cc-unitless-filter'));
  await waitFor(() =>
    expect(m.owners).toHaveBeenCalledWith(expect.objectContaining({ coldCallUnitless: true })),
  );
});

test('do not contact asks first, offers undo, and a manager can lift the block', async () => {
  useAuth.setState({ status: 'signedIn', broker: { id: 'b1', name: 'Tarek', role: 'manager', lang: 'en' } });
  m.me.mockResolvedValue({ rights: { addUnits: true, editUnits: true, leads: true, search: true, team: true, owners: true, manager: true, agencyOwner: false, dataEntry: false, teamLead: false }, workspace: null });
  const row = {
    id: 'r1', sheet_id: 's1', row_num: 1, name: 'Karim', phone_e164: '+201011122233', phone2_e164: null, area_or_compound: null, notes: null,
    assigned_broker_id: 'b1', assignee_name: 'Tarek', status: 'unworked', callback_at: null, last_called_at: null, converted_at: null, version: 1,
    crossSheet: null, canWork: true, canAssign: false, call_slot: 1, call_phone: '+201011122233',
  };
  const blocked = { ...row, status: 'do_not_contact', call_slot: null, call_phone: null, version: 2 };
  const page = (r: { status: string }) => ({
    sheet: { id: 's1', title: 'Nasr City Oct', source_label: 'Cold', status: 'active', total_rows: 1, version: 1, canManage: true },
    rows: [r], counts: { [r.status]: 1 }, total: 1, more: false, brokers: [], canRoundRobin: false, isDataEntry: false,
  });
  m.coldCallRows.mockResolvedValueOnce(page(row)).mockResolvedValue(page(blocked));
  m.unblockColdCallRow.mockResolvedValue({ ok: true, row: { ...row, version: 3 } });
  m.updateColdCallStatus.mockResolvedValue({ ok: true, row: blocked, undoable: true, undoKind: 'dnc' });

  await wrap(React.createElement(ColdCallSheetScreen));
  await fireEvent.press(await screen.findByTestId('cc-more-r1'));
  await waitFor(() => expect(screen.getByTestId('cc-status-do_not_contact-r1')).toBeTruthy());
  await fireEvent.press(screen.getByTestId('cc-status-do_not_contact-r1'));
  expect(m.updateColdCallStatus).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByTestId('cc-dnc-confirm'));
  await waitFor(() => expect(m.updateColdCallStatus).toHaveBeenCalledWith('r1', expect.objectContaining({ status: 'do_not_contact' })));
  await waitFor(() => expect(screen.getByTestId('cc-undo')).toBeTruthy());
  expect(screen.getByText('Marked Do not contact on every sheet.')).toBeTruthy();
  await waitFor(() => expect(screen.queryByTestId('cc-convert-btn-r1')).toBeNull());
  await fireEvent.press(screen.getByTestId('cc-unblock-r1'));
  await fireEvent.press(screen.getByTestId('cc-unblock-confirm'));
  await waitFor(() => expect(m.unblockColdCallRow).toHaveBeenCalledWith('r1'));
});

test('calling: Call opens Log outcome, owner Save and next asks about the unit, and removal is requested after a confirm', async () => {
  useAuth.setState({ status: 'signedIn', broker: { id: 'b1', name: 'Tarek', role: 'broker', lang: 'en' } });
  const row = {
    id: 'r1', sheet_id: 's1', row_num: 1, name: 'Karim', phone_e164: '+201011122233', phone2_e164: null, area_or_compound: null, notes: null,
    assigned_broker_id: 'b1', assignee_name: 'Tarek', status: 'unworked', callback_at: null, last_called_at: null, converted_at: null, version: 1,
    crossSheet: null, canWork: true, canAssign: false, call_slot: 1, call_phone: '+201011122233',
    unit_fields: { property_type: 'villa', area_value: 300, price_value: 15000000 },
  };
  mockRouteParams = { id: 's1', title: 'Nasr City Oct' };
  m.coldCallRows.mockResolvedValue({
    sheet: { id: 's1', title: 'Nasr City Oct', source_label: 'Cold', status: 'active', total_rows: 1, version: 1, canManage: false, sheet_kind: 'owners' },
    rows: [row], counts: { unworked: 1 }, total: 1, more: false, brokers: [], canRoundRobin: false, isDataEntry: false,
  });
  m.nextColdCallRow.mockResolvedValue({ row, assigned: 1, worked: 0, due: 1, scheduled: 0, dropped: 0 });
  m.updateColdCallStatus.mockResolvedValue({ ok: true, row: { ...row, status: 'no_answer', version: 2 } });
  m.convertColdCallRowToOwner.mockResolvedValue({ ok: true, outcome: 'created', row: { ...row, status: 'need_unit', version: 2 } });
  m.requestColdCallRemoval.mockResolvedValue({ ok: true, duplicate: false, row: { ...row, call_slot: null, call_phone: null, version: 2 } });

  wrap(React.createElement(ColdCallSheetScreen));
  await waitFor(() => expect(screen.getByTestId('cc-unit-r1')).toBeTruthy());
  expect(screen.getByTestId('cc-unit-r1')).toHaveTextContent(/300 m²/);
  await fireEvent.press(screen.getByTestId('cc-my-calls'));
  await waitFor(() => expect(m.nextColdCallRow).toHaveBeenCalled());
  await waitFor(() => expect(screen.getByTestId('cc-call-r1')).toBeTruthy());

  jest.spyOn(require('react-native').Linking, 'openURL').mockResolvedValue(true);
  await fireEvent.press(screen.getByTestId('cc-call-r1'));
  await waitFor(() => expect(screen.getByTestId('cc-log-no_answer')).toBeTruthy());
  await fireEvent.press(screen.getByTestId('cc-log-no_answer'));
  await waitFor(() => expect(m.updateColdCallStatus).toHaveBeenCalledWith('r1', expect.objectContaining({ status: 'no_answer' })));

  await fireEvent.press(screen.getByTestId('cc-convert-owner-r1'));
  await waitFor(() => expect(screen.getByTestId('cc-unit-later')).toBeTruthy());
  await fireEvent.press(screen.getByTestId('cc-unit-later'));

  await fireEvent.press(screen.getByTestId('cc-more-r1'));
  await fireEvent.press(screen.getByTestId('cc-removal-r1'));
  expect(m.requestColdCallRemoval).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByTestId('cc-removal-confirm'));
  await waitFor(() => expect(m.requestColdCallRemoval).toHaveBeenCalledWith('r1', { phoneSlot: 1, version: 1 }));
});

test('a personal queue with no assignments hides tabs and All rows clears the previous filter', async () => {
  m.coldCallRows.mockResolvedValue({ sheet: { id: 's1', title: 'Fresh', source_label: 'Cold', status: 'active', total_rows: 15 },
    rows: [], counts: { unworked: 15 }, total: 15, more: false, brokers: [], canRoundRobin: false, isDataEntry: false });
  m.nextColdCallRow.mockResolvedValue({ row: null, assigned: 0, worked: 0, due: 0 });
  await wrap(React.createElement(ColdCallSheetScreen));
  await waitFor(() => expect(screen.getByTestId('cc-tab-all')).toHaveTextContent(/15/));
  expect(screen.getByTestId('cc-tab-no_answer')).toHaveTextContent(/\(0\)/);
  await fireEvent.press(screen.getByTestId('cc-tab-no_answer'));
  await fireEvent.press(await screen.findByTestId('cc-my-calls'));
  expect(await screen.findByText('No numbers assigned to you in this sheet')).toBeTruthy();
  expect(screen.queryByTestId('cc-tab-all')).toBeNull();
  await fireEvent.press(screen.getByText('All rows'));
  await waitFor(() => expect(screen.getByTestId('cc-tab-all').props.accessibilityState.selected).toBe(true));
});

test('in the all-due queue an owner-sheet row offers the owner action, not the lead one', async () => {
  mockRouteParams = { id: 'all-due' };
  m.nextColdCallRow.mockResolvedValue({ row: { id: 'r1', sheet_id: 's1', sheet_kind: 'owners', row_num: 1, name: 'Karim', phone_e164: '+201011122233', status: 'unworked', version: 1, canWork: true, canAssign: false } });
  wrap(React.createElement(ColdCallSheetScreen));
  await waitFor(() => expect(screen.getByTestId('cc-convert-owner-r1')).toBeTruthy());
  expect(screen.queryByTestId('cc-convert-btn-r1')).toBeNull();
});
