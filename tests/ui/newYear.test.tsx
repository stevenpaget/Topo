import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import NewYearDialog from '../../src/ui/NewYearDialog';
import type { Plan } from '../../src/model/types';

function setDate(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

test('rejects a first day that is not a Monday', () => {
  render(<NewYearDialog onCreate={() => {}} onCancel={() => {}} />);
  setDate('First Monday', '2027-09-01');
  expect(screen.getByText('First day must be a Monday')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Create year' })).toBeDisabled();
});

test('rejects a last day before the first', () => {
  render(<NewYearDialog onCreate={() => {}} onCancel={() => {}} />);
  setDate('First Monday', '2027-08-30');
  setDate('Last day', '2027-08-01');
  expect(screen.getByText('Last day must be after the first day')).toBeInTheDocument();
});

test('lists weeks, marks a break, and creates the plan', async () => {
  const onCreate = vi.fn<(p: Plan) => void>();
  render(<NewYearDialog onCreate={onCreate} onCancel={() => {}} />);
  setDate('First Monday', '2027-08-30');
  setDate('Last day', '2028-06-30');
  const boxes = screen.getAllByRole('checkbox', { name: /^Break/ });
  expect(boxes).toHaveLength(44);
  await userEvent.click(boxes[9]);
  await userEvent.click(screen.getByRole('button', { name: 'Create year' }));
  const plan = onCreate.mock.calls[0][0];
  expect(plan.yearLabel).toBe('2027-28');
  expect(plan.weeks[9].isBreak).toBe(true);
  expect(plan.themes[1]).toMatchObject({ start: 5, end: 10 }); // skips break week 9
});

test('cancel calls onCancel', async () => {
  const onCancel = vi.fn();
  render(<NewYearDialog onCreate={() => {}} onCancel={onCancel} />);
  await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
  expect(onCancel).toHaveBeenCalled();
});

test('a new year can start from an earlier year’s classes and outcomes', async () => {
  const onCreate = vi.fn<(p: Plan) => void>();
  const source = {
    subjects: [{ id: 'm', name: 'Math 7', accent: '#1D9E75', fill: '#E1F5EE', text: '#085041' }],
    outcomes: [{ subject: 'Math 7', strand: 'Number', learningOutcome: '', code: 'M7.N1.1', description: 'x' }],
  } as Plan;
  render(<NewYearDialog onCreate={onCreate} onCancel={() => {}} sources={[{ yearLabel: '2026-27', load: async () => source }]} />);
  setDate('First Monday', '2027-08-30');
  setDate('Last day', '2028-06-30');
  await userEvent.selectOptions(screen.getByLabelText('Classes and outcomes'), 'Copy from 2026-27');
  await userEvent.click(screen.getByRole('button', { name: 'Create year' }));
  const plan = onCreate.mock.calls[0][0];
  expect(plan.subjects).toEqual(source.subjects);
  expect(plan.outcomes).toEqual(source.outcomes);
  expect(plan.yearLabel).toBe('2027-28');
});
