import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import CoverageView from '../../src/ui/CoverageView';
import YearScreen from '../../src/ui/YearScreen';
import { fixturePlan, renderWithPlan } from './renderPlan';

const cell = (name: string) => screen.getByRole('button', { name });

test('shows one outcome subject at a time against the units of that class', () => {
  renderWithPlan(<CoverageView />);
  expect(screen.getByRole('combobox', { name: 'Outcomes for' })).toHaveValue('Math 7');
  expect(screen.getByRole('columnheader', { name: /Ratios/ })).toBeInTheDocument();
  expect(screen.queryByRole('columnheader', { name: /Structures/ })).toBeNull();
  expect(cell('M7.N10.1 in Ratios')).toHaveAttribute('aria-pressed', 'true');
  expect(cell('M7.N10.2 in Ratios')).toHaveAttribute('aria-pressed', 'false');
  expect(screen.getByText('1 of 2 outcomes linked')).toBeInTheDocument();
});

test('clicking a cell links or unlinks the outcome on that unit', async () => {
  const { lastSaved } = renderWithPlan(<CoverageView />);
  await userEvent.click(cell('M7.N10.2 in Ratios'));
  expect(lastSaved().units.find((u) => u.id === 'u-ratios')!.outcomeCodes).toEqual(['M7.N10.1', 'M7.N10.2']);
  expect(screen.getByText('2 of 2 outcomes linked')).toBeInTheDocument();
  await userEvent.click(cell('M7.N10.1 in Ratios'));
  expect(lastSaved().units.find((u) => u.id === 'u-ratios')!.outcomeCodes).toEqual(['M7.N10.2']);
});

test('switching subject, showing only unlinked outcomes, and marking suggestions', async () => {
  renderWithPlan(<CoverageView />);
  expect(cell('M7.N10.2 in Ratios')).toHaveClass('suggested');
  await userEvent.click(screen.getByRole('checkbox', { name: 'Only unlinked outcomes' }));
  expect(screen.queryByRole('rowheader', { name: /M7\.N10\.1/ })).toBeNull();
  expect(screen.getByRole('rowheader', { name: /M7\.N10\.2/ })).toBeInTheDocument();
  await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Outcomes for' }), 'Science 7');
  expect(screen.getByRole('columnheader', { name: /Structures/ })).toBeInTheDocument();
  expect(screen.getByText('0 of 1 outcomes linked')).toBeInTheDocument();
});

test('an outcome used only on a lesson counts as covered', () => {
  const plan = fixturePlan();
  plan.units[0].outcomeCodes = [];
  plan.units[0].lessons[0].outcomeCodes = ['M7.N10.1'];
  renderWithPlan(<CoverageView />, plan);
  expect(cell('M7.N10.1 in Ratios')).toHaveClass('via-lesson');
  expect(screen.getByText('1 of 2 outcomes linked')).toBeInTheDocument();
});

test('the Coverage tab opens the grid; with no outcomes it explains what to do', async () => {
  renderWithPlan(<YearScreen initialTab="year" />, { ...fixturePlan(), outcomes: [] });
  await userEvent.click(screen.getByRole('tab', { name: 'Coverage' }));
  expect(within(screen.getByRole('region', { name: 'Coverage' })).getByText(/No outcomes in this year yet/)).toBeInTheDocument();
});
