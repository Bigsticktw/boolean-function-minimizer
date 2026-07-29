import { describe, expect, it } from 'vitest';

import { expandPattern, productTermCost, solveProblem } from '../../src/core';
import type { ProblemSpec } from '../../src/core';

function allPatterns(length: number, prefix = ''): string[] {
  if (prefix.length === length) {
    return [prefix];
  }
  return ['0', '1', '-'].flatMap((bit) => allPatterns(length, `${prefix}${bit}`));
}

function oracleCost(onSet: readonly number[], variableCount: number): number {
  if (onSet.length === 0) {
    return 0;
  }

  const onSetLookup = new Set(onSet);
  const candidates = allPatterns(variableCount)
    .map((pattern) => ({
      pattern,
      covered: expandPattern(pattern)
    }))
    .filter(
      (candidate) =>
        candidate.covered.some((minterm) => onSetLookup.has(minterm)) &&
        candidate.covered.every((minterm) => onSetLookup.has(minterm))
    );
  const targetIndex = new Map(onSet.map((minterm, index) => [minterm, index]));
  const fullMask = (1 << onSet.length) - 1;
  const best = new Array<number>(1 << onSet.length).fill(Number.POSITIVE_INFINITY);
  best[0] = 0;

  for (let mask = 0; mask <= fullMask; mask += 1) {
    const current = best[mask];
    if (current === undefined || !Number.isFinite(current)) {
      continue;
    }

    candidates.forEach((candidate) => {
      const candidateMask = candidate.covered.reduce((result, minterm) => {
        const index = targetIndex.get(minterm);
        return index === undefined ? result : result | (1 << index);
      }, 0);
      const nextMask = mask | candidateMask;
      best[nextMask] = Math.min(
        best[nextMask] ?? Number.POSITIVE_INFINITY,
        current + productTermCost(candidate.pattern)
      );
    });
  }

  return best[fullMask] ?? Number.POSITIVE_INFINITY;
}

describe('three-variable exhaustive oracle', () => {
  it('matches all 256 truth tables', () => {
    for (let functionMask = 0; functionMask < 256; functionMask += 1) {
      const minterms = Array.from({ length: 8 }, (_, minterm) => minterm).filter(
        (minterm) => (functionMask & (1 << minterm)) !== 0
      );
      const problem: ProblemSpec = {
        variables: ['A', 'B', 'C'],
        mode: 'minterms',
        functions: [{ name: 'F1', minterms, dontCares: [] }]
      };
      const result = solveProblem(problem);
      const selected = result.functions[0]?.patterns ?? [];
      const covered = new Set(selected.flatMap((pattern) => expandPattern(pattern)));

      expect(
        [...covered].sort((left, right) => left - right),
        `truth-table mask ${functionMask}`
      ).toEqual(minterms);
      expect(result.totalSharedCost, `optimal cost for mask ${functionMask}`).toBe(
        oracleCost(minterms, 3)
      );
    }
  });
});
