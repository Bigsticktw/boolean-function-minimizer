import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { expandPattern, solveProblem } from '../../src/core';
import type { ProblemSpec } from '../../src/core';

describe('four-variable property checks', () => {
  it('never changes the requested truth table', () => {
    fc.assert(
      fc.property(
        fc.uniqueArray(fc.integer({ min: 0, max: 15 }), {
          minLength: 0,
          maxLength: 16
        }),
        (rawMinterms) => {
          const minterms = [...rawMinterms].sort((left, right) => left - right);
          const problem: ProblemSpec = {
            variables: ['A', 'B', 'C', 'D'],
            mode: 'minterms',
            functions: [{ name: 'F1', minterms, dontCares: [] }]
          };
          const result = solveProblem(problem);
          const covered = new Set(
            result.functions[0]?.patterns.flatMap((pattern) => expandPattern(pattern)) ?? []
          );

          expect([...covered].sort((left, right) => left - right)).toEqual(minterms);
        }
      ),
      { numRuns: 200, seed: 20260729 }
    );
  });
});
