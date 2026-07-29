import { toPrimeImplicant } from './cube';
import type { PrimeImplicant, ProblemSpec, SolverResult } from './model';
import { solvePetrickCover } from './petrick';
import { generatePrimeImplicants } from './quine-mccluskey';

export function solveProblem(problem: ProblemSpec): SolverResult {
  const startedAt = performance.now();
  const primeImplicants: Record<string, PrimeImplicant[]> = {};

  problem.functions.forEach((logicFunction) => {
    primeImplicants[logicFunction.name] =
      logicFunction.providedPrimeImplicants === undefined
        ? generatePrimeImplicants(
            logicFunction.minterms,
            logicFunction.dontCares,
            problem.variables.length
          )
        : logicFunction.providedPrimeImplicants.map((pattern) =>
            toPrimeImplicant(pattern, new Set(logicFunction.minterms))
          );
  });

  return solvePetrickCover(problem, primeImplicants, startedAt);
}
