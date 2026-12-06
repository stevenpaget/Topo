import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import OutcomesView from '../../src/ui/OutcomesView';
import { fixturePlan, renderWithPlan } from './renderPlan';

const HEADER = 'subject,strand,learning_outcome,code,description';
const csvFile = (text: string) => new File([text], 'outcomes.csv', { type: 'text/csv' });

test('lists the year outcomes by subject, shows where each is used, and filters by search', async () => {
  renderWithPlan(<OutcomesView />);
  const math = screen.getByRole('region', { name: 'Math 7' });
  expect(within(math).getByText('M7.N10.1')).toBeInTheDocument();
  expect(within(math).getByText('Used in Ratios')).toBeInTheDocument();
  expect(screen.getByRole('region', { name: 'Science 7' })).toBeInTheDocument();
  await userEvent.type(screen.getByRole('searchbox', { name: 'Search outcomes' }), 'unknown value');
  expect(screen.getByText('M7.N10.2')).toBeInTheDocument();
  expect(screen.queryByText('M7.N10.1')).toBeNull();
  expect(screen.queryByRole('region', { name: 'Science 7' })).toBeNull();
});

test('importing a CSV previews the change, warns about codes in use, then replaces the list', async () => {
  const { lastSaved } = renderWithPlan(<OutcomesView />);
  const text = `${HEADER}\nMath 7,Number,,M7.N1.1,Relates absolute value.\nMath 7,Number,,M7.N1.2,Converts fractions.\nScience 7,Skills,,SC7.SK.1,Asks questions.\n`;
  await userEvent.upload(screen.getByLabelText('Import CSV'), csvFile(text));
  expect(await screen.findByText('3 outcomes: Math 7 (2), Science 7 (1)')).toBeInTheDocument();
  expect(screen.getByText('This replaces the 3 outcomes in 2026-27.')).toBeInTheDocument();
  expect(screen.getByText(/M7\.N10\.1 is used in this year's plan but is not in the new list/)).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Replace outcomes' }));
  expect(lastSaved().outcomes.map((o) => o.code)).toEqual(['M7.N1.1', 'M7.N1.2', 'SC7.SK.1']);
  expect(screen.queryByRole('button', { name: 'Replace outcomes' })).toBeNull();
});

test('a file with the wrong columns shows the problem and offers no replace', async () => {
  renderWithPlan(<OutcomesView />);
  await userEvent.upload(screen.getByLabelText('Import CSV'), csvFile('code,description\nX,y\n'));
  expect(await screen.findByText(`The first row must be: ${HEADER}`)).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Replace outcomes' })).toBeNull();
});

test('Export CSV downloads the list in the same format', async () => {
  const blobs: Blob[] = [];
  URL.createObjectURL = vi.fn((b: Blob) => {
    blobs.push(b);
    return 'blob:x';
  }) as any;
  URL.revokeObjectURL = vi.fn();
  renderWithPlan(<OutcomesView />);
  await userEvent.click(screen.getByRole('button', { name: 'Export CSV' }));
  const text = await blobs[0].text();
  expect(text.split('\r\n')[0]).toBe(HEADER);
  expect(text).toContain('M7.N10.2');
});

test('an empty year explains how to add outcomes', () => {
  renderWithPlan(<OutcomesView />, { ...fixturePlan(), outcomes: [] });
  expect(screen.getByText(/No outcomes in this year yet/)).toBeInTheDocument();
});
