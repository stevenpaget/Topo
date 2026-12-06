import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import YearScreen from '../../src/ui/YearScreen';
import { fixturePlan, renderWithPlan } from './renderPlan';
import type { Plan } from '../../src/model/types';

const unit = (p: Plan, id: string) => p.units.find((u) => u.id === id)!;

async function openUnit(name: RegExp) {
  await userEvent.click(screen.getAllByRole('button', { name })[0]);
  return screen.getByRole('complementary', { name: 'Unit details' });
}

test('blank name saves as Untitled unit', async () => {
  const { lastSaved } = renderWithPlan(<YearScreen initialTab="year" />);
  const panel = await openUnit(/^Ratios/);
  const name = within(panel).getByRole('textbox', { name: 'Name' });
  await userEvent.clear(name);
  fireEvent.blur(name);
  expect(unit(lastSaved(), 'u-ratios').name).toBe('Untitled unit');
  expect(screen.getAllByRole('button', { name: /^Untitled unit/ }).length).toBeGreaterThan(0);
});

test('adding a second subject makes the unit integrated', async () => {
  const { lastSaved } = renderWithPlan(<YearScreen initialTab="year" />);
  const panel = await openUnit(/^Ratios/);
  await userEvent.click(within(panel).getByRole('checkbox', { name: 'Science' }));
  expect(unit(lastSaved(), 'u-ratios').subjectIds).toEqual(['math7', 'science']);
  expect(within(screen.getByRole('row', { name: 'Science' })).getByRole('button', { name: /^Ratios/ })).toBeInTheDocument();
});

test('lessons are stored relative to the unit and move with it', async () => {
  const { lastSaved } = renderWithPlan(<YearScreen initialTab="year" />);
  const panel = await openUnit(/^Ratios/);
  await userEvent.type(within(panel).getByRole('textbox', { name: 'New lesson' }), '3.10');
  await userEvent.selectOptions(within(panel).getByRole('combobox', { name: 'Week for new lesson' }), 'Week 2 · Sep 7–11');
  await userEvent.click(within(panel).getByRole('button', { name: 'Add lesson' }));
  const l = unit(lastSaved(), 'u-ratios').lessons.find((x) => x.title === '3.10')!;
  expect(l.weekOffset).toBe(1);
  await userEvent.selectOptions(within(panel).getByRole('combobox', { name: 'Starts' }), 'Week 4 · Sep 21–25');
  expect(unit(lastSaved(), 'u-ratios').start).toBe(3);
  expect(within(panel).getByRole('group', { name: 'Week 5 · Sep 28–Oct 2' })).toHaveTextContent('3.10');
});

test('links must be http or https', async () => {
  const { lastSaved, sync } = renderWithPlan(<YearScreen initialTab="year" />);
  const panel = await openUnit(/^Ratios/);
  await userEvent.type(within(panel).getByRole('textbox', { name: 'Link URL' }), 'javascript:alert(1)');
  await userEvent.click(within(panel).getByRole('button', { name: 'Add link' }));
  expect(within(panel).getByText('Links must start with http:// or https://')).toBeInTheDocument();
  expect(sync.scheduleSave.mock.calls.length === 0 || unit(lastSaved(), 'u-ratios').links.length === 0).toBe(true);
  await userEvent.clear(within(panel).getByRole('textbox', { name: 'Link URL' }));
  await userEvent.type(within(panel).getByRole('textbox', { name: 'Link URL' }), 'https://docs.google.com/x');
  await userEvent.click(within(panel).getByRole('button', { name: 'Add link' }));
  expect(unit(lastSaved(), 'u-ratios').links).toEqual([{ label: 'https://docs.google.com/x', url: 'https://docs.google.com/x' }]);
});

test('copy prompt writes to the clipboard', async () => {
  const p = fixturePlan();
  p.units[0].prompt = 'Lesson on ratios';
  renderWithPlan(<YearScreen initialTab="year" />, p);
  const writeText = vi.fn(async () => {});
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
  const panel = await openUnit(/^Ratios/);
  await userEvent.click(within(panel).getByRole('button', { name: 'Copy prompt' }));
  expect(writeText).toHaveBeenCalledWith('Lesson on ratios');
});

test('sub-headings and outcome codes', async () => {
  const { lastSaved } = renderWithPlan(<YearScreen initialTab="year" />);
  const panel = await openUnit(/^Ratios/);
  await userEvent.type(within(panel).getByRole('textbox', { name: 'New sub-heading' }), 'Percent{Enter}');
  expect(unit(lastSaved(), 'u-ratios').subheadings).toEqual(['Equivalent ratios', 'Unit rates', 'Percent']);
  await userEvent.type(within(panel).getByRole('combobox', { name: 'Add outcome code' }), 'M7.N10.4{Enter}');
  expect(unit(lastSaved(), 'u-ratios').outcomeCodes).toEqual(['M7.N10.1', 'M7.N10.4']);
});

test('theme notes for overlapping themes', async () => {
  const { lastSaved } = renderWithPlan(<YearScreen initialTab="year" />);
  const panel = await openUnit(/^Ratios/);
  const note = within(panel).getByRole('textbox', { name: 'Sense of Belonging' });
  await userEvent.type(note, 'Group norms');
  fireEvent.blur(note);
  expect(unit(lastSaved(), 'u-ratios').themeNotes).toEqual({ t1: 'Group norms' });
});

test('delete asks for confirmation when nothing follows', async () => {
  const { lastSaved } = renderWithPlan(<YearScreen initialTab="year" />);
  const panel = await openUnit(/^Ratios/);
  await userEvent.click(within(panel).getByRole('button', { name: 'Delete unit' }));
  await userEvent.click(within(screen.getByRole('dialog', { name: 'Delete this unit?' })).getByRole('button', { name: 'Delete' }));
  expect(lastSaved().units.map((u) => u.id)).toEqual(['u-struct']);
  expect(screen.queryByRole('complementary', { name: 'Unit details' })).toBeNull();
});

test('event end before start is saved as start', async () => {
  const { lastSaved } = renderWithPlan(<YearScreen initialTab="year" />);
  await userEvent.click(screen.getByRole('button', { name: /^Bikepacking camp/ }));
  const panel = screen.getByRole('complementary', { name: 'Event details' });
  await userEvent.selectOptions(within(panel).getByRole('combobox', { name: 'Ends' }), 'Week 2 · Sep 7–11');
  expect(lastSaved().events[0]).toMatchObject({ start: 4, end: 4 });
  await userEvent.selectOptions(within(panel).getByRole('combobox', { name: 'Type' }), 'Field trip');
  expect(lastSaved().events[0].type).toBe('trip');
});

test('theme panel edits the span', async () => {
  const { lastSaved } = renderWithPlan(<YearScreen initialTab="year" />);
  await userEvent.click(screen.getByRole('button', { name: /^Sense of Belonging/ }));
  const panel = screen.getByRole('complementary', { name: 'Theme details' });
  await userEvent.selectOptions(within(panel).getByRole('combobox', { name: 'Ends' }), 'Week 6 · Oct 5–9');
  expect(lastSaved().themes[0].end).toBe(5);
});

test('Escape closes the panel', async () => {
  renderWithPlan(<YearScreen initialTab="year" />);
  await openUnit(/^Ratios/);
  await userEvent.keyboard('{Escape}');
  expect(screen.queryByRole('complementary')).toBeNull();
});

test('a new unit opens with the name field focused', () => {
  renderWithPlan(<YearScreen initialTab="year" />);
  const cells = screen.getByRole('row', { name: 'Science' }).querySelector('.cells') as HTMLElement;
  fireEvent.click(cells, { clientX: 5 * 36 + 5 });
  const panel = screen.getByRole('complementary', { name: 'Unit details' });
  expect(within(panel).getByRole('textbox', { name: 'Name' })).toHaveFocus();
});

test('delete with a following unit asks about the gap', async () => {
  const p = fixturePlan();
  p.units.push({ ...p.units[0], id: 'u-int', name: 'Integers', start: 2, lessons: [] });
  const { lastSaved } = renderWithPlan(<YearScreen initialTab="year" />, p);
  const panel = await openUnit(/^Ratios/);
  await userEvent.click(within(panel).getByRole('button', { name: 'Delete unit' }));
  await userEvent.click(within(screen.getByRole('dialog', { name: 'Close the gap?' })).getByRole('button', { name: 'Close the gap' }));
  expect(unit(lastSaved(), 'u-int').start).toBe(0);
});

test('length change applies on Enter and its choice box renders outside the panel', async () => {
  const p = fixturePlan();
  p.units.push({ ...p.units[0], id: 'u-int', name: 'Integers', start: 2, lessons: [] });
  const { lastSaved, sync } = renderWithPlan(<YearScreen initialTab="year" />, p);
  const panel = await openUnit(/^Ratios/);
  const length = within(panel).getByRole('spinbutton', { name: 'Length (teaching weeks)' });
  await userEvent.clear(length);
  await userEvent.type(length, '3');
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(sync.scheduleSave).not.toHaveBeenCalled();
  await userEvent.keyboard('{Enter}');
  const dialog = screen.getByRole('dialog', { name: 'Move later units too?' });
  expect(dialog.closest('aside')).toBeNull();
  await userEvent.click(within(dialog).getByRole('button', { name: 'Push later units' }));
  expect(unit(lastSaved(), 'u-ratios').length).toBe(3);
  expect(unit(lastSaved(), 'u-int').start).toBe(3);
});

test('outcome codes in a unit show their wording, suggest the year list, and flag unknown codes', async () => {
  renderWithPlan(<YearScreen initialTab="year" />);
  const panel = await openUnit(/^Ratios/);
  expect(within(panel).getByText('M7.N10.1').closest('.code-chip')).toHaveAttribute('title', 'Generates equivalent ratios by iterating or partitioning a ratio.');
  const input = within(panel).getByRole('combobox', { name: 'Add outcome code' });
  const list = document.getElementById(input.getAttribute('list')!)!;
  expect([...list.querySelectorAll('option')].map((o) => o.getAttribute('value'))).toEqual(['M7.N10.1', 'M7.N10.2', 'SC7.D.2']);
  await userEvent.type(input, 'ZZ.9{Enter}');
  expect(within(panel).getByText('ZZ.9').closest('.code-chip')).toHaveClass('unknown');
});

test('the Outcomes tab shows the year outcome list', async () => {
  renderWithPlan(<YearScreen initialTab="year" />);
  await userEvent.click(screen.getByRole('tab', { name: 'Outcomes' }));
  expect(screen.getByRole('searchbox', { name: 'Search outcomes' })).toBeInTheDocument();
});

async function openPicker() {
  const panel = await openUnit(/^Ratios/);
  await userEvent.click(within(panel).getByRole('button', { name: 'Choose outcomes' }));
  return screen.getByRole('dialog', { name: 'Choose outcomes for Ratios' });
}

test('the outcome picker lists the unit’s class outcomes and ticking links or unlinks them', async () => {
  const { lastSaved } = renderWithPlan(<YearScreen initialTab="year" />);
  const picker = await openPicker();
  expect(within(picker).getByRole('checkbox', { name: /^M7\.N10\.1/ })).toBeChecked();
  expect(within(picker).queryByRole('checkbox', { name: /^SC7\.D\.2/ })).toBeNull();
  await userEvent.click(within(picker).getAllByRole('checkbox', { name: /^M7\.N10\.2/ })[0]);
  expect(unit(lastSaved(), 'u-ratios').outcomeCodes).toEqual(['M7.N10.1', 'M7.N10.2']);
  await userEvent.click(within(picker).getByRole('checkbox', { name: /^M7\.N10\.1/ }));
  expect(unit(lastSaved(), 'u-ratios').outcomeCodes).toEqual(['M7.N10.2']);
  await userEvent.click(within(picker).getByRole('button', { name: 'Done' }));
  expect(screen.queryByRole('dialog', { name: /Choose outcomes/ })).toBeNull();
});

test('the picker suggests outcomes from the unit’s wording', async () => {
  renderWithPlan(<YearScreen initialTab="year" />);
  const picker = await openPicker();
  const suggested = within(picker).getByRole('group', { name: 'Suggested' });
  expect(within(suggested).getByRole('checkbox', { name: /^M7\.N10\.2/ })).toBeInTheDocument();
});

test('a strand box ticks every outcome in it; other classes can be shown; search narrows', async () => {
  const { lastSaved } = renderWithPlan(<YearScreen initialTab="year" />);
  const picker = await openPicker();
  await userEvent.click(within(picker).getByRole('checkbox', { name: 'All of Number' }));
  expect(unit(lastSaved(), 'u-ratios').outcomeCodes).toEqual(['M7.N10.1', 'M7.N10.2']);
  await userEvent.click(within(picker).getByRole('checkbox', { name: 'Show all classes' }));
  expect(within(picker).getByRole('checkbox', { name: /^SC7\.D\.2/ })).toBeInTheDocument();
  await userEvent.type(within(picker).getByRole('searchbox', { name: 'Search outcomes' }), 'forces');
  expect(within(picker).queryByRole('checkbox', { name: /^M7\.N10\.1/ })).toBeNull();
  expect(within(picker).getByRole('checkbox', { name: /^SC7\.D\.2/ })).toBeInTheDocument();
});
