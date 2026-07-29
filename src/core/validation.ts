import { expandPattern } from './cube';
import type {
  LogicFunction,
  ProblemSpec,
  RawProblemInput,
  ValidationIssue,
  ValidationResult
} from './model';

export const MAX_EXACT_VARIABLES = 6;
export const MAX_FUNCTIONS = 4;

const namePattern = /^\p{L}[\p{L}\p{N}_]*$/u;

function parseVariables(raw: string, issues: ValidationIssue[]): string[] {
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    issues.push({
      code: 'variables-empty',
      path: 'variables',
      message: '請至少輸入一個變數。'
    });
    return [];
  }

  const variables = (trimmed.includes(',') ? trimmed.split(',') : [...trimmed])
    .map((value) => value.trim())
    .filter(Boolean);

  if (variables.length > MAX_EXACT_VARIABLES) {
    issues.push({
      code: 'variables-too-many',
      path: 'variables',
      message: `Exact mode 最多支援 ${MAX_EXACT_VARIABLES} 個變數。`
    });
  }

  const seen = new Set<string>();
  variables.forEach((variable, index) => {
    if (!namePattern.test(variable)) {
      issues.push({
        code: 'variable-invalid',
        path: `variables.${index}`,
        message: `變數「${variable}」必須以字母開頭，且只能包含字母、數字或底線。`
      });
    }

    if (seen.has(variable)) {
      issues.push({
        code: 'variable-duplicate',
        path: `variables.${index}`,
        message: `變數「${variable}」重複。`
      });
    }
    seen.add(variable);
  });

  return variables;
}

function parseIntegerList(
  raw: string,
  path: string,
  rangeCode: 'minterm-out-of-range' | 'dont-care-out-of-range',
  maxValue: number,
  issues: ValidationIssue[]
): number[] {
  const tokens = raw
    .split(/[\s,]+/)
    .map((token) => token.trim())
    .filter(Boolean);
  const values: number[] = [];
  const seen = new Set<number>();

  tokens.forEach((token, index) => {
    if (!/^-?\d+$/.test(token)) {
      issues.push({
        code: 'integer-invalid',
        path: `${path}.${index}`,
        message: `「${token}」不是整數。`
      });
      return;
    }

    const value = Number(token);
    if (!Number.isSafeInteger(value)) {
      issues.push({
        code: 'integer-invalid',
        path: `${path}.${index}`,
        message: `「${token}」超出安全整數範圍。`
      });
      return;
    }

    if (value < 0 || value > maxValue) {
      issues.push({
        code: rangeCode,
        path: `${path}.${index}`,
        message: `m${value} 超出目前變數可表示的範圍 0–${maxValue}。`
      });
      return;
    }

    if (seen.has(value)) {
      issues.push({
        code: 'integer-duplicate',
        path: `${path}.${index}`,
        message: `m${value} 重複。`
      });
      return;
    }

    seen.add(value);
    values.push(value);
  });

  return values.sort((left, right) => left - right);
}

function parsePrimeImplicants(
  raw: string,
  path: string,
  variableCount: number,
  onSet: ReadonlySet<number>,
  dontCares: ReadonlySet<number>,
  issues: ValidationIssue[]
): string[] {
  const patterns = raw
    .split(/[\s,]+/)
    .map((pattern) => pattern.trim())
    .filter(Boolean);

  if (onSet.size > 0 && patterns.length === 0) {
    issues.push({
      code: 'prime-required',
      path,
      message: 'Prime Implicants 模式下，每個非空函數至少需要一個 PI。'
    });
    return [];
  }

  const uniquePatterns = [...new Set(patterns)];
  const allowed = new Set([...onSet, ...dontCares]);

  uniquePatterns.forEach((pattern, index) => {
    if (!/^[01-]+$/.test(pattern)) {
      issues.push({
        code: 'prime-invalid',
        path: `${path}.${index}`,
        message: `PI「${pattern}」只能包含 0、1 與 -。`
      });
      return;
    }

    if (pattern.length !== variableCount) {
      issues.push({
        code: 'prime-width',
        path: `${path}.${index}`,
        message: `PI「${pattern}」長度為 ${pattern.length}，應為 ${variableCount}。`
      });
      return;
    }

    const covered = expandPattern(pattern);
    const offSet = covered.filter((minterm) => !allowed.has(minterm));
    if (offSet.length > 0) {
      issues.push({
        code: 'prime-off-set',
        path: `${path}.${index}`,
        message: `PI「${pattern}」會覆蓋 off-set：${offSet.map((value) => `m${value}`).join('、')}。`
      });
    }
  });

  if (
    uniquePatterns.every((pattern) => /^[01-]+$/.test(pattern) && pattern.length === variableCount)
  ) {
    onSet.forEach((minterm) => {
      const isCovered = uniquePatterns.some((pattern) => expandPattern(pattern).includes(minterm));
      if (!isCovered) {
        issues.push({
          code: 'prime-uncovered-minterm',
          path,
          message: `沒有任何 PI 覆蓋 m${minterm}。`
        });
      }
    });
  }

  return uniquePatterns.sort();
}

export function validateProblem(raw: RawProblemInput): ValidationResult<ProblemSpec> {
  const issues: ValidationIssue[] = [];
  const variables = parseVariables(raw.variables, issues);
  const variableCount = variables.length;
  const maxValue = variableCount > 0 ? 2 ** variableCount - 1 : 0;

  if (raw.functions.length === 0) {
    issues.push({
      code: 'functions-empty',
      path: 'functions',
      message: '請至少建立一個輸出函數。'
    });
  }

  if (raw.functions.length > MAX_FUNCTIONS) {
    issues.push({
      code: 'functions-too-many',
      path: 'functions',
      message: `Exact mode 最多支援 ${MAX_FUNCTIONS} 個輸出函數。`
    });
  }

  const names = new Set<string>();
  const functions: LogicFunction[] = raw.functions.map((rawFunction, functionIndex) => {
    const name = rawFunction.name.trim();
    const basePath = `functions.${functionIndex}`;

    if (!namePattern.test(name)) {
      issues.push({
        code: 'function-name-invalid',
        path: `${basePath}.name`,
        message: `函數名稱「${name}」格式無效。`
      });
    }

    if (names.has(name)) {
      issues.push({
        code: 'function-name-duplicate',
        path: `${basePath}.name`,
        message: `函數名稱「${name}」重複。`
      });
    }
    names.add(name);

    const minterms = parseIntegerList(
      rawFunction.minterms,
      `${basePath}.minterms`,
      'minterm-out-of-range',
      maxValue,
      issues
    );
    const dontCares = parseIntegerList(
      rawFunction.dontCares,
      `${basePath}.dontCares`,
      'dont-care-out-of-range',
      maxValue,
      issues
    );
    const overlap = minterms.filter((minterm) => dontCares.includes(minterm));
    if (overlap.length > 0) {
      issues.push({
        code: 'set-overlap',
        path: basePath,
        message: `Minterms 與 don't-cares 重疊：${overlap.map((value) => `m${value}`).join('、')}。`
      });
    }

    const functionSpec: LogicFunction = { name, minterms, dontCares };
    if (raw.mode === 'primes') {
      functionSpec.providedPrimeImplicants = parsePrimeImplicants(
        rawFunction.primeImplicants ?? '',
        `${basePath}.primeImplicants`,
        variableCount,
        new Set(minterms),
        new Set(dontCares),
        issues
      );
    }

    return functionSpec;
  });

  if (issues.length > 0) {
    return { ok: false, issues };
  }

  return {
    ok: true,
    value: {
      variables,
      mode: raw.mode,
      functions
    }
  };
}
