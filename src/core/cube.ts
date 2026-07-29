import type { PrimeImplicant } from './model';

export function expandPattern(pattern: string): number[] {
  let values = [0];

  for (const bit of pattern) {
    if (bit === '-') {
      values = values.flatMap((value) => [value << 1, (value << 1) | 1]);
    } else {
      const parsedBit = bit === '1' ? 1 : 0;
      values = values.map((value) => (value << 1) | parsedBit);
    }
  }

  return values;
}

export function literalCount(pattern: string): number {
  return [...pattern].filter((bit) => bit !== '-').length;
}

export function productTermCost(pattern: string): number {
  const literals = literalCount(pattern);
  return literals <= 1 ? 1 : literals + 1;
}

export function toPrimeImplicant(pattern: string, onSet: ReadonlySet<number>): PrimeImplicant {
  const coveredMinterms = expandPattern(pattern)
    .filter((minterm) => onSet.has(minterm))
    .sort((left, right) => left - right);

  return {
    pattern,
    coveredMinterms,
    literalCount: literalCount(pattern),
    cost: productTermCost(pattern)
  };
}

export function patternToExpression(pattern: string, variables: readonly string[]): string {
  const terms: string[] = [];

  for (let index = 0; index < pattern.length; index += 1) {
    const bit = pattern[index];
    const variable = variables[index];

    if (variable === undefined || bit === '-') {
      continue;
    }

    terms.push(bit === '1' ? variable : `${variable}'`);
  }

  return terms.length === 0 ? '1' : terms.join('');
}

export function covers(pattern: string, minterm: number, variableCount: number): boolean {
  const bits = minterm.toString(2).padStart(variableCount, '0');

  return [...pattern].every((bit, index) => bit === '-' || bit === bits[index]);
}
