import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import YearView from '../../src/ui/YearView';
import { newUnit } from '../../src/model/defaults';
import { fixturePlan, renderWithPlan } from './renderPlan';

test('renders a bar per unit with its name in the right lane', () => {
  renderWithPlan(<YearView weekPx={36} today={new Date('2026-09-09')} />);
  const math = screen.getByRole('row', { name: 'Math 7' });
  expect(within(math).getByRole('button', { name: /^Ratios/ })).toBeInTheDocument();
  const sci = screen.getByRole('row', { name: 'Science' });
  expect(within(sci).getByRole('button', { name: /^Structures/ })).toBeInTheDocument();
});

test('integrated unit appears in each lane', () => {
  const p = fixturePlan();
  p.units.push(newUnit({ id: 'c25k', name: 'C25K', subjectIds: ['math7', 'science'], start: 3, length: 2 }));
  renderWithPlan(<YearView weekPx={36} />, p);
  expect(screen.getAllByRole('button', { name: /^C25K/ })).toHaveLength(2);
});

test('units beyond the year go to the Beyond June tray (Review Focus 5)', () => {
  const p = fixturePlan();
  p.units.push(newUnit({ id: 'late', name: 'Late unit', subjectIds: ['math7'], start: 6, length: 1 }));
  renderWithPlan(<YearView weekPx={36} />, p);
  const tray = screen.getByRole('region', { name: 'Beyond June' });
  expect(within(tray).getByRole('button', { name: /^Late unit/ })).toBeInTheDocument();
  expect(within(screen.getByRole('row', { name: 'Math 7' })).queryByRole('button', { name: /^Late unit/ })).toBeNull();
});

test('events and themes rows', () => {
  renderWithPlan(<YearView weekPx={36} />);
  expect(within(screen.getByRole('row', { name: 'Events' })).getByRole('button', { name: /^Bikepacking camp/ })).toBeInTheDocument();
  expect(within(screen.getByRole('row', { name: 'Themes' })).getByRole('button', { name: /^Sense of Belonging/ })).toBeInTheDocument();
});

test('themes toggle hides overlays', async () => {
  const { container } = renderWithPlan(<YearView weekPx={36} />);
  expect(container.querySelectorAll('.theme-overlay')).toHaveLength(1);
  await userEvent.click(screen.getByRole('checkbox', { name: 'Themes' }));
  expect(container.querySelectorAll('.theme-overlay')).toHaveLength(0);
});

test('break weeks are labelled', () => {
  const p = fixturePlan();
  p.weeks[3].isBreak = true;
  renderWithPlan(<YearView weekPx={36} />, p);
  expect(screen.getByRole('columnheader', { name: /Week 4.*Break/ })).toBeInTheDocument();
});

test('subject toggles hide lanes', async () => {
  renderWithPlan(<YearView weekPx={36} />);
  await userEvent.click(screen.getByRole('checkbox', { name: 'Science' }));
  expect(screen.queryByRole('row', { name: 'Science' })).toBeNull();
});

test('clicking a bar calls onOpen', async () => {
  const onOpen = vi.fn();
  renderWithPlan(<YearView weekPx={36} onOpen={onOpen} />);
  await userEvent.click(screen.getByRole('button', { name: /^Ratios/ }));
  expect(onOpen).toHaveBeenCalledWith({ kind: 'unit', id: 'u-ratios' });
});
