import { describe, expect, it } from 'vitest';

import { validateProblem } from '../../src/core';
import type { RawProblemInput } from '../../src/core';

function input(overrides: Partial<RawProblemInput> = {}): RawProblemInput {
  return {
    variables: 'A,B,C',
    mode: 'minterms',
    functions: [{ name: 'F1', minterms: '1,3,5,7', dontCares: '' }],
    ...overrides
  };
}

describe('validateProblem', () => {
  it('normalizes a valid minterm problem', () => {
    const result = validateProblem(input());

    expect(result).toEqual({
      ok: true,
      value: {
        variables: ['A', 'B', 'C'],
        mode: 'minterms',
        functions: [{ name: 'F1', minterms: [1, 3, 5, 7], dontCares: [] }]
      }
    });
  });

  it('rejects a minterm that cannot be represented by the variables', () => {
    const result = validateProblem(
      input({
        functions: [{ name: 'F1', minterms: '8', dontCares: '' }]
      })
    );

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.issues).toContainEqual(
        expect.objectContaining({
          code: 'minterm-out-of-range',
          path: 'functions.0.minterms.0'
        })
      );
    }
  });

  it('rejects duplicates and minterm/dont-care overlap', () => {
    const result = validateProblem(
      input({
        functions: [{ name: 'F1', minterms: '1,1,3', dontCares: '3' }]
      })
    );

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.issues.map((issue) => issue.code)).toEqual(
        expect.arrayContaining(['integer-duplicate', 'set-overlap'])
      );
    }
  });

  it('validates provided prime implicants', () => {
    const result = validateProblem(
      input({
        mode: 'primes',
        functions: [
          {
            name: 'F1',
            minterms: '1,3,5,7',
            dontCares: '',
            primeImplicants: '--1'
          }
        ]
      })
    );

    expect(result.ok).toBe(true);
  });

  it('rejects a provided PI with the wrong width or off-set coverage', () => {
    const wrongWidth = validateProblem(
      input({
        mode: 'primes',
        functions: [
          {
            name: 'F1',
            minterms: '1,3,5,7',
            dontCares: '',
            primeImplicants: '---1'
          }
        ]
      })
    );
    const coversOffSet = validateProblem(
      input({
        mode: 'primes',
        functions: [
          {
            name: 'F1',
            minterms: '1',
            dontCares: '',
            primeImplicants: '--1'
          }
        ]
      })
    );

    expect(wrongWidth.ok).toBe(false);
    expect(coversOffSet.ok).toBe(false);
    if (!wrongWidth.ok && !coversOffSet.ok) {
      expect(wrongWidth.issues.some((issue) => issue.code === 'prime-width')).toBe(true);
      expect(coversOffSet.issues.some((issue) => issue.code === 'prime-off-set')).toBe(true);
    }
  });
});
