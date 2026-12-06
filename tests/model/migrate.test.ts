import { migrate, MigrationError } from '../../src/model/migrate';
import fixture from '../fixtures/plan-v1.json';

test('current version passes through', () => {
  const r = migrate(structuredClone(fixture));
  expect(r.migrated).toBe(false);
  expect(r.plan).toEqual(fixture);
});

test('missing optional fields are filled', () => {
  const raw: any = structuredClone(fixture);
  delete raw.flags;
  delete raw.units[0].links;
  delete raw.units[0].lessons[0].notes;
  delete raw.events[0].unitIds;
  delete raw.themes[0].journalPrompts;
  const { plan } = migrate(raw);
  expect(plan.flags).toEqual([]);
  expect(plan.units[0].links).toEqual([]);
  expect(plan.units[0].lessons[0].notes).toBe('');
  expect(plan.events[0].unitIds).toEqual([]);
  expect(plan.themes[0].journalPrompts).toEqual([]);
  expect(plan.units[0].name).toBe('Ratios');
});

test('not a Topo file', () => {
  expect(() => migrate({})).toThrow(MigrationError);
  expect(() => migrate({})).toThrow('Not a Topo file');
  expect(() => migrate(null)).toThrow('Not a Topo file');
  expect(() => migrate({ schemaVersion: 1 })).toThrow('Not a Topo file');
});

test('newer version is refused', () => {
  expect(() => migrate({ ...structuredClone(fixture), schemaVersion: 2 })).toThrow(/newer version/);
});

test('a year file without outcomes gets an empty list; outcomes are kept and cleaned', () => {
  const raw = structuredClone(fixture) as any;
  delete raw.outcomes;
  expect(migrate(raw).plan.outcomes).toEqual([]);
  raw.outcomes = [{ code: 'M7.N1.1', subject: 'Math 7', description: 'x', strand: 3 }];
  expect(migrate(raw).plan.outcomes).toEqual([{ code: 'M7.N1.1', subject: 'Math 7', strand: '', learningOutcome: '', description: 'x' }]);
});
