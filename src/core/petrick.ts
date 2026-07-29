import { patternToExpression } from './cube';
import type { FunctionSolution, PrimeImplicant, ProblemSpec, SolverResult } from './model';

interface CandidateEdge {
  functionIndex: number;
  functionName: string;
  pattern: string;
  baseCost: number;
  covers: string[];
}

interface SearchSolution {
  edges: number[];
  cost: number;
}

const MAX_CANDIDATE_EDGES = 28;
const MAX_TARGETS = 64;
const MAX_EQUAL_SOLUTIONS = 20;

export class ProblemTooLargeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ProblemTooLargeError';
  }
}

function targetKey(functionIndex: number, minterm: number): string {
  return `${functionIndex}:${minterm}`;
}

function buildEdges(
  problem: ProblemSpec,
  primeImplicants: Record<string, PrimeImplicant[]>
): { edges: CandidateEdge[]; targets: string[] } {
  const targets = problem.functions.flatMap((logicFunction, functionIndex) =>
    logicFunction.minterms.map((minterm) => targetKey(functionIndex, minterm))
  );
  const edges = problem.functions.flatMap((logicFunction, functionIndex) =>
    (primeImplicants[logicFunction.name] ?? []).map<CandidateEdge>((prime) => ({
      functionIndex,
      functionName: logicFunction.name,
      pattern: prime.pattern,
      baseCost: prime.cost,
      covers: prime.coveredMinterms.map((minterm) => targetKey(functionIndex, minterm))
    }))
  );

  return { edges, targets };
}

function solveEdges(edges: readonly CandidateEdge[], targets: readonly string[]): SearchSolution {
  if (targets.length === 0) {
    return { edges: [], cost: 0 };
  }

  if (edges.length > MAX_CANDIDATE_EDGES || targets.length > MAX_TARGETS) {
    throw new ProblemTooLargeError(
      `Exact mode 的候選連線為 ${edges.length}、目標為 ${targets.length}；上限分別是 ${MAX_CANDIDATE_EDGES} 與 ${MAX_TARGETS}。`
    );
  }

  const edgesByTarget = new Map<string, number[]>();
  targets.forEach((target) => edgesByTarget.set(target, []));
  edges.forEach((edge, edgeIndex) => {
    edge.covers.forEach((target) => edgesByTarget.get(target)?.push(edgeIndex));
  });

  for (const target of targets) {
    if ((edgesByTarget.get(target) ?? []).length === 0) {
      throw new Error(`沒有候選 Prime Implicant 可以覆蓋 ${target}。`);
    }
  }

  let bestCost = Number.POSITIVE_INFINITY;
  let bestEdgeCount = Number.POSITIVE_INFINITY;
  const bestSolutions: SearchSolution[] = [];
  const selectedEdges = new Set<number>();
  const usedPatterns = new Map<string, number>();
  const coveredTargets = new Set<string>();

  const search = (currentCost: number): void => {
    if (currentCost > bestCost) {
      return;
    }

    if (coveredTargets.size === targets.length) {
      const edgeList = [...selectedEdges].sort((left, right) => left - right);
      if (currentCost < bestCost || (currentCost === bestCost && edgeList.length < bestEdgeCount)) {
        bestCost = currentCost;
        bestEdgeCount = edgeList.length;
        bestSolutions.length = 0;
      }

      if (
        currentCost === bestCost &&
        edgeList.length === bestEdgeCount &&
        bestSolutions.length < MAX_EQUAL_SOLUTIONS
      ) {
        const signature = edgeList.join(',');
        if (!bestSolutions.some((solution) => solution.edges.join(',') === signature)) {
          bestSolutions.push({ edges: edgeList, cost: currentCost });
        }
      }
      return;
    }

    const uncoveredTarget = targets
      .filter((target) => !coveredTargets.has(target))
      .sort(
        (left, right) =>
          (edgesByTarget.get(left)?.length ?? 0) - (edgesByTarget.get(right)?.length ?? 0) ||
          left.localeCompare(right)
      )[0];

    if (uncoveredTarget === undefined) {
      return;
    }

    for (const edgeIndex of edgesByTarget.get(uncoveredTarget) ?? []) {
      if (selectedEdges.has(edgeIndex)) {
        continue;
      }

      const edge = edges[edgeIndex];
      if (edge === undefined) {
        continue;
      }

      const priorUsage = usedPatterns.get(edge.pattern) ?? 0;
      const incrementalCost = priorUsage === 0 ? edge.baseCost : 1;
      if (currentCost + incrementalCost > bestCost) {
        continue;
      }

      selectedEdges.add(edgeIndex);
      usedPatterns.set(edge.pattern, priorUsage + 1);
      const newlyCovered = edge.covers.filter((target) => !coveredTargets.has(target));
      newlyCovered.forEach((target) => coveredTargets.add(target));

      search(currentCost + incrementalCost);

      newlyCovered.forEach((target) => coveredTargets.delete(target));
      if (priorUsage === 0) {
        usedPatterns.delete(edge.pattern);
      } else {
        usedPatterns.set(edge.pattern, priorUsage);
      }
      selectedEdges.delete(edgeIndex);
    }
  };

  search(0);

  const best = bestSolutions[0];
  if (best === undefined) {
    throw new Error('找不到完整覆蓋。');
  }
  return best;
}

export function solvePetrickCover(
  problem: ProblemSpec,
  primeImplicants: Record<string, PrimeImplicant[]>,
  startedAt = performance.now()
): SolverResult {
  const { edges, targets } = buildEdges(problem, primeImplicants);
  const best = solveEdges(edges, targets);
  const selected = best.edges
    .map((edgeIndex) => edges[edgeIndex])
    .filter((edge): edge is CandidateEdge => edge !== undefined);
  const functions: FunctionSolution[] = problem.functions.map((logicFunction, functionIndex) => {
    const functionEdges = selected.filter((edge) => edge.functionIndex === functionIndex);
    const patterns = functionEdges.map((edge) => edge.pattern).sort();
    const expression =
      patterns.length === 0
        ? '0'
        : patterns.map((pattern) => patternToExpression(pattern, problem.variables)).join(' + ');

    return {
      name: logicFunction.name,
      expression,
      patterns,
      individualCost: functionEdges.reduce((sum, edge) => sum + edge.baseCost, 0)
    };
  });
  const patternFunctions = new Map<string, Set<string>>();
  selected.forEach((edge) => {
    const usedBy = patternFunctions.get(edge.pattern) ?? new Set<string>();
    usedBy.add(edge.functionName);
    patternFunctions.set(edge.pattern, usedBy);
  });
  const sharedPatterns = [...patternFunctions.entries()]
    .filter(([, functionNames]) => functionNames.size > 1)
    .map(([pattern, functionNames]) => ({
      pattern,
      functions: [...functionNames].sort()
    }))
    .sort((left, right) => left.pattern.localeCompare(right.pattern));

  return {
    guarantee: 'exact-prime-cover',
    variables: [...problem.variables],
    functions,
    primeImplicants,
    sharedPatterns,
    totalSharedCost: best.cost,
    targetCount: targets.length,
    candidateEdgeCount: edges.length,
    elapsedMs: performance.now() - startedAt,
    costModel:
      '在各輸出 Prime Implicant 候選集合內精確求解；product term 首次使用成本為 literal 數（多 literal 再加 1），跨輸出重用每次加 1。'
  };
}
