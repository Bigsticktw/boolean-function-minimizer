import './styles.css';

import { patternToExpression, validateProblem } from './core';
import type {
  InputMode,
  RawFunctionInput,
  RawProblemInput,
  SolverResult,
  ValidationIssue
} from './core';

interface FunctionFormState extends RawFunctionInput {
  id: number;
}

interface WorkerResponse {
  id: number;
  ok: boolean;
  result?: SolverResult;
  error?: string;
}

const variablesInput = getElement<HTMLInputElement>('variables');
const functionList = getElement<HTMLDivElement>('function-list');
const addFunctionButton = getElement<HTMLButtonElement>('add-function');
const solveButton = getElement<HTMLButtonElement>('solve-button');
const cancelButton = getElement<HTMLButtonElement>('cancel-button');
const clearButton = getElement<HTMLButtonElement>('clear-button');
const copyButton = getElement<HTMLButtonElement>('copy-button');
const validationSummary = getElement<HTMLDivElement>('validation-summary');
const resultRegion = getElement<HTMLDivElement>('result-region');
const modeInputs = [...document.querySelectorAll<HTMLInputElement>('input[name="mode"]')];
const exampleButtons = [...document.querySelectorAll<HTMLButtonElement>('[data-example]')];

let functionSequence = 1;
let functions: FunctionFormState[] = [emptyFunction('F1')];
let currentMode: InputMode = 'minterms';
let requestSequence = 0;
let latestResult: SolverResult | null = null;
let worker = createSolverWorker();

function getElement<T extends HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (element === null) {
    throw new Error(`Missing #${id}`);
  }
  return element as T;
}

function emptyFunction(name: string): FunctionFormState {
  return {
    id: functionSequence++,
    name,
    minterms: '',
    dontCares: '',
    primeImplicants: ''
  };
}

function syncStateFromDom(): void {
  functions = functions.map((functionState) => {
    const card = functionList.querySelector<HTMLElement>(
      `[data-function-id="${functionState.id}"]`
    );
    if (card === null) {
      return functionState;
    }

    return {
      ...functionState,
      name:
        card.querySelector<HTMLInputElement>('[data-field="name"]')?.value ?? functionState.name,
      minterms:
        card.querySelector<HTMLInputElement>('[data-field="minterms"]')?.value ??
        functionState.minterms,
      dontCares:
        card.querySelector<HTMLInputElement>('[data-field="dontCares"]')?.value ??
        functionState.dontCares,
      primeImplicants:
        card.querySelector<HTMLTextAreaElement>('[data-field="primeImplicants"]')?.value ??
        functionState.primeImplicants
    };
  });
}

function createField(
  labelText: string,
  fieldName: keyof RawFunctionInput,
  value: string,
  hint: string,
  multiline = false
): HTMLDivElement {
  const wrapper = document.createElement('div');
  wrapper.className = `field${fieldName === 'primeImplicants' ? ' prime-field' : ''}`;
  const label = document.createElement('label');
  const fieldId = `function-${fieldName}-${crypto.randomUUID()}`;
  label.htmlFor = fieldId;
  label.textContent = labelText;

  const control = multiline ? document.createElement('textarea') : document.createElement('input');
  control.id = fieldId;
  control.dataset.field = fieldName;
  control.value = value;
  control.autocomplete = 'off';
  control.spellcheck = false;
  if (control instanceof HTMLInputElement) {
    control.type = 'text';
  }

  const hintElement = document.createElement('p');
  hintElement.className = 'field-hint';
  hintElement.textContent = hint;
  wrapper.append(label, control, hintElement);
  return wrapper;
}

function renderFunctions(): void {
  functionList.replaceChildren();

  functions.forEach((functionState, index) => {
    const card = document.createElement('article');
    card.className = 'function-card';
    card.dataset.functionId = String(functionState.id);
    card.dataset.testid = `function-card-${index + 1}`;

    const header = document.createElement('div');
    header.className = 'function-header';
    const title = document.createElement('strong');
    title.textContent = `OUTPUT ${String(index + 1).padStart(2, '0')}`;
    const removeButton = document.createElement('button');
    removeButton.className = 'icon-button';
    removeButton.type = 'button';
    removeButton.textContent = '移除';
    removeButton.disabled = functions.length === 1;
    removeButton.addEventListener('click', () => {
      syncStateFromDom();
      functions = functions.filter((item) => item.id !== functionState.id);
      renderFunctions();
    });
    header.append(title, removeButton);

    const fields = document.createElement('div');
    fields.className = 'function-fields';
    fields.append(
      createField('函數名稱', 'name', functionState.name, '例如 F1'),
      createField('Minterms', 'minterms', functionState.minterms, '例如 1, 3, 5, 7'),
      createField("Don't-cares", 'dontCares', functionState.dontCares, '可留空')
    );

    if (currentMode === 'primes') {
      fields.append(
        createField(
          'Prime Implicants',
          'primeImplicants',
          functionState.primeImplicants ?? '',
          '以逗號或換行分隔；例如 --1, 0-1',
          true
        )
      );
    }

    card.append(header, fields);
    functionList.append(card);
  });
}

function collectRawProblem(): RawProblemInput {
  syncStateFromDom();
  return {
    variables: variablesInput.value,
    mode: currentMode,
    functions: functions.map(({ name, minterms, dontCares, primeImplicants }) => ({
      name,
      minterms,
      dontCares,
      primeImplicants
    }))
  };
}

function renderValidation(issues: readonly ValidationIssue[]): void {
  validationSummary.replaceChildren();
  const title = document.createElement('strong');
  title.textContent = `請修正 ${issues.length} 個輸入問題`;
  const list = document.createElement('ul');
  issues.forEach((issue) => {
    const item = document.createElement('li');
    item.textContent = issue.message;
    list.append(item);
  });
  validationSummary.append(title, list);
  validationSummary.hidden = false;
}

function clearValidation(): void {
  validationSummary.hidden = true;
  validationSummary.replaceChildren();
}

function setBusy(busy: boolean): void {
  solveButton.disabled = busy;
  cancelButton.hidden = !busy;
  solveButton.querySelector('span')?.replaceChildren(busy ? '求解中…' : '執行 Exact Minimization');
}

function createSolverWorker(): Worker {
  const nextWorker = new Worker(new URL('./worker/minimizer.worker.ts', import.meta.url), {
    type: 'module'
  });
  nextWorker.addEventListener('message', handleWorkerMessage);
  return nextWorker;
}

function createBadge(text: string): HTMLSpanElement {
  const badge = document.createElement('span');
  badge.className = 'badge';
  badge.textContent = text;
  return badge;
}

function renderResult(result: SolverResult): void {
  latestResult = result;
  copyButton.disabled = false;
  resultRegion.replaceChildren();

  const status = document.createElement('div');
  status.className = 'result-status';
  status.append(
    createBadge('EXACT PRIME COVER'),
    createBadge(`${result.targetCount} targets`),
    createBadge(`${result.candidateEdgeCount} candidate edges`)
  );

  const solutions = document.createElement('div');
  solutions.className = 'solution-list';
  result.functions.forEach((solution) => {
    const card = document.createElement('article');
    card.className = 'solution-card';
    const title = document.createElement('h3');
    title.textContent = solution.name;
    const expression = document.createElement('div');
    expression.className = 'expression';
    expression.textContent = `${solution.name} = ${solution.expression}`;
    const patterns = document.createElement('div');
    patterns.className = 'pattern-row';
    solution.patterns.forEach((pattern) => {
      const chip = document.createElement('span');
      chip.className = 'pattern';
      chip.textContent = pattern;
      patterns.append(chip);
    });
    if (solution.patterns.length === 0) {
      const chip = document.createElement('span');
      chip.className = 'pattern';
      chip.textContent = 'constant 0';
      patterns.append(chip);
    }
    card.append(title, expression, patterns);
    solutions.append(card);
  });

  const metrics = document.createElement('div');
  metrics.className = 'metrics';
  [
    [String(result.totalSharedCost), 'shared cost'],
    [String(result.sharedPatterns.length), 'shared terms'],
    [`${result.elapsedMs.toFixed(1)} ms`, 'solver time']
  ].forEach(([value, label]) => {
    const metric = document.createElement('div');
    metric.className = 'metric';
    const strong = document.createElement('strong');
    strong.textContent = value ?? '';
    const span = document.createElement('span');
    span.textContent = label ?? '';
    metric.append(strong, span);
    metrics.append(metric);
  });

  const details = document.createElement('details');
  details.className = 'details';
  const summary = document.createElement('summary');
  summary.textContent = 'Prime Implicants 與成本模型';
  const model = document.createElement('p');
  model.className = 'field-hint';
  model.textContent = result.costModel;
  details.append(summary, model);

  Object.entries(result.primeImplicants).forEach(([functionName, primes]) => {
    const heading = document.createElement('h3');
    heading.textContent = functionName;
    const table = document.createElement('table');
    table.className = 'prime-table';
    const header = document.createElement('thead');
    const headerRow = document.createElement('tr');
    ['Pattern', 'Expression', 'Covers', 'Cost'].forEach((label) => {
      const cell = document.createElement('th');
      cell.textContent = label;
      headerRow.append(cell);
    });
    header.append(headerRow);
    const body = document.createElement('tbody');
    primes.forEach((prime) => {
      const row = document.createElement('tr');
      [
        prime.pattern,
        patternToExpression(prime.pattern, result.variables),
        prime.coveredMinterms.map((minterm) => `m${minterm}`).join(', '),
        String(prime.cost)
      ].forEach((value) => {
        const cell = document.createElement('td');
        cell.textContent = value;
        row.append(cell);
      });
      body.append(row);
    });
    table.append(header, body);
    details.append(heading, table);
  });

  resultRegion.append(status, solutions, metrics, details);
}

function renderWorkerError(message: string): void {
  latestResult = null;
  copyButton.disabled = true;
  const error = document.createElement('div');
  error.className = 'result-error';
  const title = document.createElement('strong');
  title.textContent = '無法完成 Exact 求解';
  const paragraph = document.createElement('p');
  paragraph.textContent = message;
  error.append(title, paragraph);
  resultRegion.replaceChildren(error);
}

function loadExample(name: string): void {
  currentMode = 'minterms';
  modeInputs.forEach((input) => {
    input.checked = input.value === currentMode;
  });
  variablesInput.value = 'A,B,C';

  if (name === 'shared') {
    functions = [
      { ...emptyFunction('F1'), minterms: '3,7' },
      { ...emptyFunction('F2'), minterms: '3,7' }
    ];
  } else if (name === 'dont-care') {
    functions = [{ ...emptyFunction('F1'), minterms: '1,3', dontCares: '5,7' }];
  } else {
    functions = [{ ...emptyFunction('F1'), minterms: '1,3,5,7' }];
  }

  clearValidation();
  renderFunctions();
}

modeInputs.forEach((input) => {
  input.addEventListener('change', () => {
    if (!input.checked) {
      return;
    }
    syncStateFromDom();
    currentMode = input.value as InputMode;
    clearValidation();
    renderFunctions();
  });
});

exampleButtons.forEach((button) => {
  button.addEventListener('click', () => loadExample(button.dataset.example ?? 'single'));
});

addFunctionButton.addEventListener('click', () => {
  syncStateFromDom();
  if (functions.length >= 4) {
    renderValidation([
      {
        code: 'functions-too-many',
        path: 'functions',
        message: 'Exact mode 最多支援 4 個輸出函數。'
      }
    ]);
    return;
  }
  functions.push(emptyFunction(`F${functions.length + 1}`));
  renderFunctions();
});

clearButton.addEventListener('click', () => {
  variablesInput.value = 'A,B,C';
  currentMode = 'minterms';
  modeInputs.forEach((input) => {
    input.checked = input.value === currentMode;
  });
  functions = [emptyFunction('F1')];
  latestResult = null;
  copyButton.disabled = true;
  clearValidation();
  renderFunctions();
  resultRegion.innerHTML =
    '<div class="empty-state"><div class="logic-mark" aria-hidden="true">Σ</div><h3>等待函數定義</h3><p>載入範例，或輸入 minterms 後執行求解。</p></div>';
});

solveButton.addEventListener('click', () => {
  const validation = validateProblem(collectRawProblem());
  if (!validation.ok) {
    renderValidation(validation.issues);
    return;
  }

  clearValidation();
  setBusy(true);
  requestSequence += 1;
  worker.postMessage({ id: requestSequence, problem: validation.value });
});

function handleWorkerMessage(event: MessageEvent<WorkerResponse>): void {
  if (event.data.id !== requestSequence) {
    return;
  }
  setBusy(false);
  if (event.data.ok && event.data.result !== undefined) {
    renderResult(event.data.result);
  } else {
    renderWorkerError(event.data.error ?? '求解時發生未知錯誤。');
  }
}

cancelButton.addEventListener('click', () => {
  worker.terminate();
  worker = createSolverWorker();
  requestSequence += 1;
  setBusy(false);
  renderWorkerError('求解已由使用者取消。');
});

copyButton.addEventListener('click', () => {
  void copyLatestResult();
});

async function copyLatestResult(): Promise<void> {
  if (latestResult === null) {
    return;
  }
  const text = latestResult.functions
    .map((solution) => `${solution.name} = ${solution.expression}`)
    .join('\n');
  await navigator.clipboard.writeText(
    `${text}\nShared cost: ${latestResult.totalSharedCost}\nGuarantee: Exact prime cover`
  );
  copyButton.textContent = '已複製';
  window.setTimeout(() => {
    copyButton.textContent = '複製';
  }, 1200);
}

renderFunctions();

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    void navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`);
  });
}
