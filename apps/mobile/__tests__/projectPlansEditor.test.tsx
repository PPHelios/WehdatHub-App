import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { ProjectPlansEditor, planBody } from '../src/components/ProjectPlansEditor';
import { api } from '../src/api';

jest.mock('../src/api', () => ({ api: { savePhase: jest.fn(), deletePhase: jest.fn(), savePlan: jest.fn(), deletePlan: jest.fn() } }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
const m = api as unknown as Record<'savePhase' | 'deletePhase' | 'savePlan' | 'deletePlan', jest.Mock>;
const phases = [{ id: 'ph1', name: 'Phase A', status: 'selling', delivery_year: 2028, delivery_quarter: 2 }];
const plans = [{ id: 'pl1', phase_id: 'ph1', name: 'Plan 8y', down_payment_pct: '10', years: '8', frequency: 'quarterly', discount_pct: '0', maintenance_pct: '5', maintenance_due: 'installments', maintenance_splits: '2', milestones: [{ pct: 5, due_after_months: 6, label: 'Contract' }], extra_fees: [{ label: 'Club', amount: 50000 }], exception_status: 'needs_approval' }];
const wrap = async (onChanged = jest.fn()) => await render(<ProjectPlansEditor projectId="p1" phases={phases} plans={plans} lang="en" onChanged={onChanged} />);

test('editing a plan sends every field back, so milestones, fees and maintenance terms are kept', async () => {
  m.savePlan.mockResolvedValue({ ok: true, id: 'pl1' });
  const onChanged = jest.fn();
  await wrap(onChanged);
  expect(screen.getByText('Needs manager approval')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('plan-edit-pl1'));
  await fireEvent.changeText(screen.getByTestId('plan-years'), '9');
  await fireEvent.press(screen.getByTestId('plan-save'));
  await waitFor(() => expect(m.savePlan).toHaveBeenCalled());
  expect(m.savePlan).toHaveBeenCalledWith('p1', expect.objectContaining({
    id: 'pl1', phase_id: 'ph1', years: '9', down_payment_pct: '10', maintenance_due: 'installments', maintenance_splits: '2',
    milestone_pct: ['5'], milestone_months: ['6'], milestone_label: ['Contract'], fee_label: ['Club'], fee_amount: ['50000'],
  }));
  await waitFor(() => expect(onChanged).toHaveBeenCalled());
});

test('a new phase saves and a delete asks first', async () => {
  m.savePhase.mockResolvedValue({ ok: true, id: 'ph2' });
  m.deletePhase.mockResolvedValue({ ok: true });
  await wrap();
  await fireEvent.press(screen.getByTestId('phase-add'));
  await fireEvent.changeText(screen.getByTestId('phase-name'), ' Phase B ');
  await fireEvent.press(screen.getByTestId('phase-save'));
  await waitFor(() => expect(m.savePhase).toHaveBeenCalledWith('p1', expect.objectContaining({ name: 'Phase B', status: 'selling' })));
  await fireEvent.press(screen.getByTestId('phase-delete-ph1'));
  expect(m.deletePhase).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByTestId('plan-confirm-action-0'));
  await waitFor(() => expect(m.deletePhase).toHaveBeenCalledWith('p1', 'ph1'));
});

test('planBody leaves out an empty phase', () => {
  expect(planBody({ name: 'x', down_payment_pct: '5', years: '1', frequency: 'monthly', phase_id: '', ms: [], fees: [] }).phase_id).toBeUndefined();
});
