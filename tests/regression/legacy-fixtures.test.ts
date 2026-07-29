import { describe, expect, it } from 'vitest';

import { expandPattern, solveProblem, validateProblem } from '../../src/core';
import type { RawProblemInput } from '../../src/core';

function solve(raw: RawProblemInput) {
  const validation = validateProblem(raw);
  if (!validation.ok) {
    throw new Error(validation.issues.map((issue) => issue.message).join('\n'));
  }
  return solveProblem(validation.value);
}

describe('legacy documentation fixtures', () => {
  it('covers the README multi-output example exactly', () => {
    const result = solve({
      variables: 'A,B,C',
      mode: 'minterms',
      functions: [
        { name: 'F1', minterms: '2,3,6,7', dontCares: '1' },
        { name: 'F2', minterms: '1,4,5', dontCares: '0' }
      ]
    });

    const expected = new Map([
      ['F1', [2, 3, 6, 7]],
      ['F2', [1, 4, 5]]
    ]);

    result.functions.forEach((solution) => {
      const covered = new Set(solution.patterns.flatMap((pattern) => expandPattern(pattern)));
      const allowed = new Set([
        ...(expected.get(solution.name) ?? []),
        ...(solution.name === 'F1' ? [1] : [0])
      ]);

      expect(expected.get(solution.name)?.every((minterm) => covered.has(minterm))).toBe(true);
      expect([...covered].every((minterm) => allowed.has(minterm))).toBe(true);
    });
  });

  it('keeps the m8 boundary bug fixed', () => {
    const validation = validateProblem({
      variables: 'A,B,C',
      mode: 'minterms',
      functions: [{ name: 'F1', minterms: '8', dontCares: '' }]
    });

    expect(validation.ok).toBe(false);
    if (!validation.ok) {
      expect(validation.issues.map((issue) => issue.code)).toContain('minterm-out-of-range');
    }
  });
});
