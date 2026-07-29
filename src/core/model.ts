export type InputMode = 'minterms' | 'primes';

export interface RawFunctionInput {
  name: string;
  minterms: string;
  dontCares: string;
  primeImplicants?: string;
}

export interface RawProblemInput {
  variables: string;
  mode: InputMode;
  functions: RawFunctionInput[];
}

export interface LogicFunction {
  name: string;
  minterms: number[];
  dontCares: number[];
  providedPrimeImplicants?: string[];
}

export interface ProblemSpec {
  variables: string[];
  mode: InputMode;
  functions: LogicFunction[];
}

export type ValidationCode =
  | 'variables-empty'
  | 'variables-too-many'
  | 'variable-invalid'
  | 'variable-duplicate'
  | 'functions-empty'
  | 'functions-too-many'
  | 'function-name-invalid'
  | 'function-name-duplicate'
  | 'integer-invalid'
  | 'integer-duplicate'
  | 'minterm-out-of-range'
  | 'dont-care-out-of-range'
  | 'set-overlap'
  | 'prime-required'
  | 'prime-invalid'
  | 'prime-width'
  | 'prime-off-set'
  | 'prime-uncovered-minterm';

export interface ValidationIssue {
  code: ValidationCode;
  path: string;
  message: string;
}

export type ValidationResult<T> = { ok: true; value: T } | { ok: false; issues: ValidationIssue[] };

export interface PrimeImplicant {
  pattern: string;
  coveredMinterms: number[];
  literalCount: number;
  cost: number;
}

export interface FunctionSolution {
  name: string;
  expression: string;
  patterns: string[];
  individualCost: number;
}

export interface SolverResult {
  guarantee: 'exact-prime-cover';
  variables: string[];
  functions: FunctionSolution[];
  primeImplicants: Record<string, PrimeImplicant[]>;
  sharedPatterns: Array<{ pattern: string; functions: string[] }>;
  totalSharedCost: number;
  targetCount: number;
  candidateEdgeCount: number;
  elapsedMs: number;
  costModel: string;
}
