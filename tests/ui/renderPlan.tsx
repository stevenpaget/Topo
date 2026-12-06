import { render } from '@testing-library/react';
import type { ReactNode } from 'react';
import { PlanProvider } from '../../src/ui/PlanContext';
import type { Plan } from '../../src/model/types';
import fixture from '../fixtures/plan-v1.json';

export const fixturePlan = () => structuredClone(fixture) as Plan;

export function renderWithPlan(ui: ReactNode, plan: Plan = fixturePlan()) {
  const sync = { scheduleSave: vi.fn() };
  const utils = render(
    <PlanProvider initialPlan={plan} sync={sync} status="saved">
      {ui}
    </PlanProvider>,
  );
  const lastSaved = (): Plan => sync.scheduleSave.mock.calls.at(-1)?.[0];
  return { ...utils, sync, lastSaved };
}
