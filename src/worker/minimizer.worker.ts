/// <reference lib="webworker" />

import { solveProblem } from '../core';
import type { ProblemSpec, SolverResult } from '../core';

interface SolveRequest {
  id: number;
  problem: ProblemSpec;
}

type SolveResponse =
  { id: number; ok: true; result: SolverResult } | { id: number; ok: false; error: string };

const worker = self as DedicatedWorkerGlobalScope;

worker.addEventListener('message', (event: MessageEvent<SolveRequest>) => {
  const { id, problem } = event.data;

  try {
    const result = solveProblem(problem);
    worker.postMessage({ id, ok: true, result } satisfies SolveResponse);
  } catch (error) {
    worker.postMessage({
      id,
      ok: false,
      error: error instanceof Error ? error.message : '求解時發生未知錯誤。'
    } satisfies SolveResponse);
  }
});
