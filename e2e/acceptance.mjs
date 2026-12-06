// End-to-end acceptance walk for Topo against a `vite build --mode test-e2e` build.
// Usage: node e2e/acceptance.mjs <base-url> <screenshot-dir>
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');

const base = process.argv[2] ?? 'http://localhost:4180/topo/';
const shots = process.argv[3] ?? '.';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 });
const errors = [];
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
page.on('pageerror', (e) => errors.push(String(e)));
const check = (cond, msg) => {
  if (!cond) throw new Error(`FAILED: ${msg}`);
  console.log(`ok - ${msg}`);
};

await page.goto(base);
await page.getByRole('button', { name: 'Sign in with Google' }).click();
await page.getByRole('button', { name: 'New year' }).click();
await page.getByLabel('First Monday').fill('2027-08-30');
await page.getByLabel('Last day').fill('2028-06-30');
await page.getByRole('checkbox', { name: /^Break — Week 18 / }).check();
await page.getByRole('button', { name: 'Create year' }).click();
await page.getByRole('tab', { name: 'Year' }).click();
check(await page.getByRole('grid', { name: 'Year timeline' }).isVisible(), 'year created and timeline visible');

const weekPx = 36;
async function addUnit(lane, week, name, length) {
  const cells = page.getByRole('row', { name: lane, exact: true }).locator('.cells');
  const box = await cells.boundingBox();
  await page.mouse.click(box.x + week * weekPx + 5, box.y + 8);
  const panel = page.getByRole('complementary', { name: 'Unit details' });
  await panel.getByRole('textbox', { name: 'Name' }).fill(name);
  await panel.getByRole('textbox', { name: 'Name' }).press('Enter');
  if (length > 1) {
    await panel.getByLabel('Length (teaching weeks)').fill(String(length));
    await panel.getByLabel('Length (teaching weeks)').press('Enter');
  }
  return panel;
}

await addUnit('Science', 0, 'Structures', 3);
await page.getByRole('button', { name: 'Close panel' }).click();
await addUnit('Math 7', 0, 'Ratios', 3);
await page.getByRole('button', { name: 'Close panel' }).click();
const c25k = await addUnit('Math 7', 3, 'C25K', 2);
await c25k.getByRole('checkbox', { name: 'PE', exact: true }).check();
await page.getByRole('button', { name: 'Close panel' }).click();
await addUnit('PE', 5, 'Ultimate', 2);
await page.getByRole('button', { name: 'Close panel' }).click();
check((await page.getByRole('row', { name: 'PE', exact: true }).getByRole('button', { name: /^C25K/ }).count()) === 1, 'C25K is integrated (shows in PE lane)');

// Ratios runs long: push
await page.getByRole('row', { name: 'Math 7' }).getByRole('button', { name: /^Ratios/ }).click();
const panel = page.getByRole('complementary', { name: 'Unit details' });
await panel.getByLabel('Length (teaching weeks)').fill('4');
await panel.getByLabel('Length (teaching weeks)').press('Enter');
await page.getByRole('dialog', { name: 'Move later units too?' }).getByRole('button', { name: 'Push later units' }).click();
await panel.getByRole('textbox', { name: 'New lesson' }).fill('3.01 Equivalent ratios');
await panel.getByRole('button', { name: 'Add lesson' }).click();
await page.getByRole('button', { name: 'Close panel' }).click();

await page.getByRole('button', { name: /^C25K/ }).first().click();
const startSel = page.getByRole('complementary', { name: 'Unit details' }).getByRole('combobox', { name: 'Starts' });
check((await startSel.inputValue()) === '4', 'C25K pushed one week later');
await page.getByRole('button', { name: 'Close panel' }).click();
await page.getByRole('button', { name: /^Ultimate/ }).click();
check((await page.getByRole('complementary', { name: 'Unit details' }).getByRole('combobox', { name: 'Starts' }).inputValue()) === '6', 'PE unit after C25K pushed too');
await page.getByRole('button', { name: 'Close panel' }).click();

await page.waitForTimeout(2000); // autosave debounce
check(await page.getByText('All changes saved').isVisible(), 'autosaved');
await page.screenshot({ path: `${shots}/topo-year-view.png` });

await page.getByRole('tab', { name: 'This week' }).click();
await page.screenshot({ path: `${shots}/topo-week-view.png` });

await page.reload();
await page.getByRole('button', { name: 'Sign in with Google' }).click();
await page.getByRole('button', { name: 'Open 2027-28' }).click();
await page.getByRole('tab', { name: 'Year' }).click();
check((await page.getByRole('button', { name: /^Ratios/ }).count()) === 1, 'plan survives a reload');

check(errors.length === 0, `no console errors${errors.length ? `: ${errors.join(' | ')}` : ''}`);
await browser.close();
