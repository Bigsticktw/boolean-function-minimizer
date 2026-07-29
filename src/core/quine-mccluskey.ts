import { expandPattern, toPrimeImplicant } from './cube';
import type { PrimeImplicant } from './model';

interface WorkingCube {
  pattern: string;
  sourceTerms: Set<number>;
}

function combinePatterns(left: string, right: string): string | null {
  let differenceIndex = -1;

  for (let index = 0; index < left.length; index += 1) {
    const leftBit = left[index];
    const rightBit = right[index];

    if (leftBit === rightBit) {
      continue;
    }

    if (
      differenceIndex !== -1 ||
      leftBit === '-' ||
      rightBit === '-' ||
      !((leftBit === '0' && rightBit === '1') || (leftBit === '1' && rightBit === '0'))
    ) {
      return null;
    }

    differenceIndex = index;
  }

  if (differenceIndex === -1) {
    return null;
  }

  return `${left.slice(0, differenceIndex)}-${left.slice(differenceIndex + 1)}`;
}

function mergeCube(target: Map<string, WorkingCube>, cube: WorkingCube): void {
  const existing = target.get(cube.pattern);
  if (existing === undefined) {
    target.set(cube.pattern, cube);
    return;
  }

  cube.sourceTerms.forEach((term) => existing.sourceTerms.add(term));
}

export function generatePrimeImplicants(
  minterms: readonly number[],
  dontCares: readonly number[],
  variableCount: number
): PrimeImplicant[] {
  if (minterms.length === 0) {
    return [];
  }

  const onSet = new Set(minterms);
  const allowedTerms = new Set([...minterms, ...dontCares]);
  let level = [...allowedTerms]
    .sort((left, right) => left - right)
    .map<WorkingCube>((term) => ({
      pattern: term.toString(2).padStart(variableCount, '0'),
      sourceTerms: new Set([term])
    }));
  const primes = new Map<string, WorkingCube>();

  while (level.length > 0) {
    const combinedIndexes = new Set<number>();
    const nextLevel = new Map<string, WorkingCube>();

    for (let leftIndex = 0; leftIndex < level.length; leftIndex += 1) {
      for (let rightIndex = leftIndex + 1; rightIndex < level.length; rightIndex += 1) {
        const left = level[leftIndex];
        const right = level[rightIndex];
        if (left === undefined || right === undefined) {
          continue;
        }

        const combinedPattern = combinePatterns(left.pattern, right.pattern);
        if (combinedPattern === null) {
          continue;
        }

        combinedIndexes.add(leftIndex);
        combinedIndexes.add(rightIndex);
        mergeCube(nextLevel, {
          pattern: combinedPattern,
          sourceTerms: new Set([...left.sourceTerms, ...right.sourceTerms])
        });
      }
    }

    level.forEach((cube, index) => {
      if (!combinedIndexes.has(index)) {
        mergeCube(primes, cube);
      }
    });

    level = [...nextLevel.values()];
  }

  return [...primes.values()]
    .filter((cube) => {
      const expanded = expandPattern(cube.pattern);
      return (
        expanded.some((minterm) => onSet.has(minterm)) &&
        expanded.every((minterm) => allowedTerms.has(minterm))
      );
    })
    .map((cube) => toPrimeImplicant(cube.pattern, onSet))
    .sort(
      (left, right) =>
        left.cost - right.cost ||
        right.coveredMinterms.length - left.coveredMinterms.length ||
        left.pattern.localeCompare(right.pattern)
    );
}
