import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import YearView from '../../src/ui/YearView';
import { newUnit } from '../../src/model/defaults';
import type { Plan } from '../../src/model/types';
import { fixturePlan, renderWithPlan } from './renderPlan';

const W = 36;

function mathPlan(): Plan {
  const p = fixturePlan();
  p.units.push(newUnit({ id: 'u-int', name: 'Integers', subjectIds: ['math7'], start: 2, length: 2 }));
  return p;
}

function drag(el: HTMLElement, dx: number, opts: { shiftKey?: boolean } = {}) {
  fireEvent.pointerDown(el, { clientX: 100, button: 0, pointerId: 1 });
  fireEvent.pointerMove(window, { clientX: 100 + dx / 2, pointerId: 1 });
  fireEvent.pointerMove(window, { clientX: 100 + dx, pointerId: 1 });
  fireEvent.pointerUp(window, { clientX: 100 + dx, pointerId: 1, shiftKey: !!opts.shiftKey });
}

const unit = (p: Plan, id: string) => p.units.find((u) => u.id === id)!;
const barFor = (name: RegExp) => screen.getAllByRole('button', { name })[0];

test('drag with a following unit asks, and push moves both', async () => {
  const { lastSaved } = renderWithPlan(<YearView weekPx={W} />, mathPlan());
  drag(barFor(/Ratios/), 2 * W);
  const dialog = screen.getByRole('dialog', { name: 'Move later units too?' });
  await userEvent.click(within(dialog).getByRole('button', { name: 'Push later units' }));
  expect(unit(lastSaved(), 'u-ratios').start).toBe(2);
  expect(unit(lastSaved(), 'u-int').start).toBe(4);
});

test('move only this one leaves the next unit', async () => {
  const { lastSaved } = renderWithPlan(<YearView weekPx={W} />, mathPlan());
  drag(barFor(/Ratios/), 2 * W);
  await userEvent.click(screen.getByRole('button', { name: 'Move only this one' }));
  expect(unit(lastSaved(), 'u-ratios').start).toBe(2);
  expect(unit(lastSaved(), 'u-int').start).toBe(2);
});

test('holding Shift on release moves only, without asking', () => {
  const { lastSaved } = renderWithPlan(<YearView weekPx={W} />, mathPlan());
  drag(barFor(/Ratios/), 2 * W, { shiftKey: true });
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(unit(lastSaved(), 'u-ratios').start).toBe(2);
  expect(unit(lastSaved(), 'u-int').start).toBe(2);
});

test('dragging the last unit in a lane moves it without asking', () => {
  const { lastSaved } = renderWithPlan(<YearView weekPx={W} />, mathPlan());
  drag(barFor(/Integers/), W);
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(unit(lastSaved(), 'u-int').start).toBe(3);
});

test('cancel leaves everything unchanged', async () => {
  const { sync } = renderWithPlan(<YearView weekPx={W} />, mathPlan());
  drag(barFor(/Ratios/), 2 * W);
  await userEvent.keyboard('{Escape}');
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(sync.scheduleSave).not.toHaveBeenCalled();
});

test('a click without movement opens the unit', async () => {
  const onOpen = vi.fn();
  renderWithPlan(<YearView weekPx={W} onOpen={onOpen} />, mathPlan());
  await userEvent.click(barFor(/Ratios/));
  expect(onOpen).toHaveBeenCalledWith({ kind: 'unit', id: 'u-ratios' });
});

test('shrinking via the edge asks to close the gap', async () => {
  const p = mathPlan();
  unit(p, 'u-ratios').length = 2; // weeks 0–1, Integers at 2
  const { lastSaved } = renderWithPlan(<YearView weekPx={W} />, p);
  drag(screen.getByRole('button', { name: 'Resize Ratios' }), -W);
  const dialog = screen.getByRole('dialog', { name: 'Close the gap?' });
  await userEvent.click(within(dialog).getByRole('button', { name: 'Close the gap' }));
  expect(unit(lastSaved(), 'u-ratios').length).toBe(1);
  expect(unit(lastSaved(), 'u-int').start).toBe(1);
});

test('lengthening via the edge asks to push', async () => {
  const { lastSaved } = renderWithPlan(<YearView weekPx={W} />, mathPlan());
  drag(screen.getByRole('button', { name: 'Resize Ratios' }), W);
  await userEvent.click(screen.getByRole('button', { name: 'Push later units' }));
  expect(unit(lastSaved(), 'u-ratios').length).toBe(3);
  expect(unit(lastSaved(), 'u-int').start).toBe(3);
});

test('clicking an empty lane cell creates a unit there and opens it', () => {
  const onOpen = vi.fn();
  const { lastSaved } = renderWithPlan(<YearView weekPx={W} onOpen={onOpen} />);
  const cells = screen.getByRole('row', { name: 'Science' }).querySelector('.cells') as HTMLElement;
  fireEvent.click(cells, { clientX: 1 * W + 10 });
  const created = lastSaved().units.find((u) => u.subjectIds[0] === 'science' && u.id !== 'u-struct')!;
  expect(created.start).toBe(1);
  expect(onOpen).toHaveBeenCalledWith({ kind: 'unit', id: created.id, isNew: true });
});

test('clicking empty Events and Themes cells creates items', () => {
  const onOpen = vi.fn();
  const { lastSaved } = renderWithPlan(<YearView weekPx={W} onOpen={onOpen} />);
  const events = screen.getByRole('row', { name: 'Events' }).querySelector('.cells') as HTMLElement;
  fireEvent.click(events, { clientX: 2 * W + 5 });
  expect(lastSaved().events.at(-1)!.start).toBe(2);
  const themes = screen.getByRole('row', { name: 'Themes' }).querySelector('.cells') as HTMLElement;
  fireEvent.click(themes, { clientX: 5 * W + 5 });
  expect(lastSaved().themes.at(-1)).toMatchObject({ start: 5, end: 5 }); // clamped to last week (6 weeks)
  expect(onOpen).toHaveBeenLastCalledWith(expect.objectContaining({ kind: 'theme', isNew: true }));
});

test('week header menu marks a break and relays units', async () => {
  const { lastSaved } = renderWithPlan(<YearView weekPx={W} />, mathPlan());
  await userEvent.click(screen.getByRole('columnheader', { name: /^Week 2 ·/ }));
  await userEvent.click(screen.getByRole('button', { name: 'Mark as break' }));
  const p = lastSaved();
  expect(p.weeks[1].isBreak).toBe(true);
  expect(unit(p, 'u-int').start).toBe(3); // Ratios now covers 0 and 2
});

test('week header menu edits the note', async () => {
  const { lastSaved } = renderWithPlan(<YearView weekPx={W} />);
  await userEvent.click(screen.getByRole('columnheader', { name: /^Week 1 ·/ }));
  await userEvent.click(screen.getByRole('button', { name: 'Edit note' }));
  await userEvent.type(screen.getByRole('textbox', { name: 'Week note' }), 'Photos');
  await userEvent.click(screen.getByRole('button', { name: 'Save note' }));
  expect(lastSaved().weeks[0].note).toBe('Photos');
});

test('arrow keys move a focused bar; Shift+arrow resizes', async () => {
  const { lastSaved } = renderWithPlan(<YearView weekPx={W} />);
  barFor(/Ratios/).focus();
  await userEvent.keyboard('{ArrowRight}');
  expect(unit(lastSaved(), 'u-ratios').start).toBe(1);
  await userEvent.keyboard('{Shift>}{ArrowRight}{/Shift}');
  expect(unit(lastSaved(), 'u-ratios').length).toBe(3);
});
