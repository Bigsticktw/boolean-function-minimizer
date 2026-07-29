import { describe, expect, it } from 'vitest';

import {
  expandPattern,
  generatePrimeImplicants,
  solveProblem,
  validateProblem
} from '../../src/core';
import type { RawProblemInput } from '../../src/core';

function solve(raw: RawProblemInput) {
  const validation = validateProblem(raw);
  if (!validation.ok) {
    throw new Error(validation.issues.map((issue) => issue.message).join('\n'));
  }
  return solveProblem(validation.value);
}

describe('Quine–McCluskey and Petrick solver', () => {
  it('reduces odd three-variable minterms to C', () => {
    const result = solve({
      variables: 'A,B,C',
      mode: 'minterms',
      functions: [{ name: 'F1', minterms: '1,3,5,7', dontCares: '' }]
    });

    expect(result.functions[0]).toEqual({
      name: 'F1',
      expression: 'C',
      patterns: ['--1'],
      individualCost: 1
    });
    expect(result.totalSharedCost).toBe(1);
    expect(result.guarantee).toBe('exact-prime-cover');
  });

  it('uses a dont-care to form a larger implicant', () => {
    const primes = generatePrimeImplicants([1, 3], [5, 7], 3);

    expect(primes).toContainEqual(
      expect.objectContaining({
        pattern: '--1',
        coveredMinterms: [1, 3]
      })
    );
  });

  it('shares the base product term cost across outputs', () => {
    const result = solve({
      variables: 'A,B,C',
      mode: 'minterms',
      functions: [
        { name: 'F1', minterms: '3,7', dontCares: '' },
        { name: 'F2', minterms: '3,7', dontCares: '' }
      ]
    });

    expect(result.functions.map((item) => item.expression)).toEqual(['BC', 'BC']);
    expect(result.sharedPatterns).toEqual([{ pattern: '-11', functions: ['F1', 'F2'] }]);
    expect(result.totalSharedCost).toBe(4);
  });

  it('supports provided prime implicants without regenerating them', () => {
    const result = solve({
      variables: 'A,B,C',
      mode: 'primes',
      functions: [
        {
          name: 'F1',
          minterms: '1,3,5,7',
          dontCares: '',
          primeImplicants: '--1,0-1'
        }
      ]
    });

    expect(result.functions[0]?.patterns).toEqual(['--1']);
  });

  it('represents the constant-zero function', () => {
    const result = solve({
      variables: 'A,B',
      mode: 'minterms',
      functions: [{ name: 'F1', minterms: '', dontCares: '' }]
    });

    expect(result.functions[0]?.expression).toBe('0');
    expect(result.totalSharedCost).toBe(0);
  });

  it('produces expressions that cover exactly the requested on-set', () => {
    const result = solve({
      variables: 'A,B,C',
      mode: 'minterms',
      functions: [{ name: 'F1', minterms: '2,3,6,7', dontCares: '' }]
    });
    const covered = new Set(
      result.functions[0]?.patterns.flatMap((pattern) => expandPattern(pattern)) ?? []
    );

    expect([...covered].sort((left, right) => left - right)).toEqual([2, 3, 6, 7]);
  });
});
