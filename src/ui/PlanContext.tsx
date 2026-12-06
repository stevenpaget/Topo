import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { planReducer, type PlanAction } from '../model/actions';
import type { Plan } from '../model/types';
import type { SyncStatus } from '../storage/sync';

export type SyncApi = { scheduleSave(plan: Plan): void };

type Ctx = { plan: Plan; dispatch: (a: PlanAction) => void; status: SyncStatus; statusDetail?: string };

const PlanCtx = createContext<Ctx | null>(null);

export function PlanProvider({
  initialPlan,
  sync,
  status,
  statusDetail,
  children,
}: {
  initialPlan: Plan;
  sync: SyncApi;
  status: SyncStatus;
  statusDetail?: string;
  children: ReactNode;
}) {
  const [plan, setPlan] = useState(initialPlan);
  const ref = useRef(initialPlan);

  useEffect(() => {
    ref.current = initialPlan;
    setPlan(initialPlan);
  }, [initialPlan]);

  const dispatch = useCallback(
    (a: PlanAction) => {
      const next = planReducer(ref.current, a);
      if (next === ref.current) return;
      ref.current = next;
      setPlan(next);
      sync.scheduleSave(next);
    },
    [sync],
  );

  useEffect(() => {
    if (status === 'saved') return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [status]);

  return <PlanCtx.Provider value={{ plan, dispatch, status, statusDetail }}>{children}</PlanCtx.Provider>;
}

export function usePlan(): Ctx {
  const ctx = useContext(PlanCtx);
  if (!ctx) throw new Error('usePlan must be used inside PlanProvider');
  return ctx;
}
