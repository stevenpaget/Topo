import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ImportYearDialog from '../../src/ui/ImportYearDialog';
import YearScreen from '../../src/ui/YearScreen';
import type { Plan } from '../../src/model/types';
import { renderWithPlan } from './renderPlan';

const TEXT = `First Monday: 2026-08-31
Last day: 2027-06-24
Break: 2026-12-21 · Winter break

## Social Studies
U1 State Building · wk 1–15
U2 Systems of Government · wk 16–17

## Math 7
Ratios · wk 1–6

## Drama
Scenes · wk 2

## Events
Bikepacking camp · wk 5 · capstone
`;

const paste = (text: string) => fireEvent.change(screen.getByLabelText('Year text'), { target: { value: text } });

test('pasting year text previews what will be created, then creates it', async () => {
  const onCreate = vi.fn<(p: Plan) => void>();
  render(<ImportYearDialog onCreate={onCreate} onCancel={() => {}} />);
  expect(screen.getByRole('button', { name: 'Create year' })).toBeDisabled();
  paste(TEXT);
  expect(screen.getByText('2026-27 · 42 teaching weeks · 1 break week')).toBeInTheDocument();
  expect(screen.getByText('Social Studies: 2 units')).toBeInTheDocument();
  expect(screen.getByText('Math 7: 1 unit')).toBeInTheDocument();
  expect(screen.getByText('1 event · 7 themes')).toBeInTheDocument();
  expect(screen.getByText('“Drama” is not one of the default classes — added it.')).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Create year' }));
  expect(onCreate.mock.calls[0][0].units).toHaveLength(4);
});

test('problems that stop the import are shown and block creating', () => {
  render(<ImportYearDialog onCreate={() => {}} onCancel={() => {}} />);
  paste('## Science\nStructures · wk 1–4\n');
  expect(screen.getByText('Missing “First Monday: YYYY-MM-DD”.')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Create year' })).toBeDisabled();
});

test('outcomes can be copied in from an earlier year', async () => {
  const onCreate = vi.fn<(p: Plan) => void>();
  const outcomes = [{ subject: 'Math 7', strand: 'Number', learningOutcome: '', code: 'M7.N1.1', description: 'x' }];
  render(<ImportYearDialog onCreate={onCreate} onCancel={() => {}} sources={[{ yearLabel: '2027-28', load: async () => ({ outcomes }) as Plan }]} />);
  paste(TEXT);
  await userEvent.selectOptions(screen.getByLabelText('Outcomes'), 'Copy from 2027-28');
  await userEvent.click(screen.getByRole('button', { name: 'Create year' }));
  expect(onCreate.mock.calls[0][0].outcomes).toEqual(outcomes);
});

test('the year screen can export the year as text', async () => {
  const blobs: Blob[] = [];
  URL.createObjectURL = vi.fn((b: Blob) => (blobs.push(b), 'blob:x')) as any;
  URL.revokeObjectURL = vi.fn();
  renderWithPlan(<YearScreen initialTab="year" />);
  await userEvent.click(screen.getByRole('button', { name: 'Export year text' }));
  const text = await blobs[0].text();
  expect(text).toMatch(/^# 2026-27\nFirst Monday: /);
  expect(text).toContain('## Math 7');
});

test('importing over an existing year offers to replace it', () => {
  render(<ImportYearDialog onCreate={() => {}} onCancel={() => {}} existing={['2026-27']} />);
  paste(TEXT);
  expect(screen.getByText(/You already have a 2026-27 year\. Importing replaces it/)).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Replace 2026-27' })).toBeEnabled();
});
