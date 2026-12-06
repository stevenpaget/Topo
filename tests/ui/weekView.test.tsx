import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import WeekView from '../../src/ui/WeekView';
import YearScreen from '../../src/ui/YearScreen';
import { newLesson } from '../../src/model/defaults';
import { fixturePlan, renderWithPlan } from './renderPlan';

const heading = () => screen.getByRole('heading', { level: 2 });

test('lands on the current week and shows unit progress', () => {
  renderWithPlan(<WeekView today={new Date('2026-09-09T12:00:00')} />);
  expect(heading()).toHaveTextContent('Week 2 · Sep 7–11');
  const math = screen.getByRole('region', { name: 'Math 7' });
  expect(within(math).getByText('Ratios')).toBeInTheDocument();
  expect(within(math).getByText('week 2 of 2')).toBeInTheDocument();
  expect(screen.getByText('Labour Day Mon')).toBeInTheDocument();
});

test('before the year shows week 1; after shows the last week', () => {
  const { unmount } = renderWithPlan(<WeekView today={new Date('2026-07-01T12:00:00')} />);
  expect(heading()).toHaveTextContent('Week 1 ·');
  unmount();
  renderWithPlan(<WeekView today={new Date('2027-03-01T12:00:00')} />);
  expect(heading()).toHaveTextContent('Week 6 ·');
});

test('lessons appear in their week, including outside the unit span', async () => {
  const p = fixturePlan();
  p.units[0].lessons.push(newLesson({ id: 'late', title: 'Ratio review', weekOffset: 3 }));
  renderWithPlan(<WeekView today={new Date('2026-08-31T12:00:00')} />, p);
  expect(within(screen.getByRole('region', { name: 'Math 7' })).getByText('3.01')).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Next week' }));
  await userEvent.click(screen.getByRole('button', { name: 'Next week' }));
  await userEvent.click(screen.getByRole('button', { name: 'Next week' }));
  expect(heading()).toHaveTextContent('Week 4 ·');
  expect(within(screen.getByRole('region', { name: 'Math 7' })).getByText('Ratio review')).toBeInTheDocument();
});

test('ticking a lesson marks it done', async () => {
  const p = fixturePlan();
  p.units[0].lessons[0].done = false;
  const { lastSaved } = renderWithPlan(<WeekView today={new Date('2026-08-31T12:00:00')} />, p);
  await userEvent.click(screen.getByRole('checkbox', { name: 'Done: 3.01' }));
  expect(lastSaved().units[0].lessons[0].done).toBe(true);
});

test('previous, next and today buttons', async () => {
  renderWithPlan(<WeekView today={new Date('2026-09-09T12:00:00')} />);
  await userEvent.click(screen.getByRole('button', { name: 'Previous week' }));
  expect(heading()).toHaveTextContent('Week 1 ·');
  expect(screen.getByRole('button', { name: 'Previous week' })).toBeDisabled();
  await userEvent.click(screen.getByRole('button', { name: 'Today' }));
  expect(heading()).toHaveTextContent('Week 2 ·');
});

test('break weeks, events and theme', async () => {
  const p = fixturePlan();
  p.weeks[4].isBreak = true;
  renderWithPlan(<WeekView today={new Date('2026-09-29T12:00:00')} />, p);
  expect(heading()).toHaveTextContent('Week 5 ·');
  expect(screen.getByText('Break')).toBeInTheDocument();
  expect(within(screen.getByRole('region', { name: 'Events' })).getByText('Bikepacking camp')).toBeInTheDocument();
  expect(within(screen.getByRole('region', { name: 'Theme' })).getByText('Sense of Belonging')).toBeInTheDocument();
});

test('clicking a unit calls onOpen', async () => {
  const onOpen = vi.fn();
  renderWithPlan(<WeekView today={new Date('2026-09-09T12:00:00')} onOpen={onOpen} />);
  await userEvent.click(screen.getByRole('button', { name: 'Ratios' }));
  expect(onOpen).toHaveBeenCalledWith({ kind: 'unit', id: 'u-ratios' });
});

test('year screen opens on This week and switches to Year', async () => {
  renderWithPlan(<YearScreen />);
  expect(screen.getByRole('tab', { name: 'This week' })).toHaveAttribute('aria-selected', 'true');
  await userEvent.click(screen.getByRole('tab', { name: 'Year' }));
  expect(screen.getByRole('grid', { name: 'Year timeline' })).toBeInTheDocument();
});
