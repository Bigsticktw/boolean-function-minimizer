import { expect, test } from '@playwright/test';

test('solves the single-output example exactly', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: '單輸出' }).click();
  await page.getByRole('button', { name: '執行 Exact Minimization' }).click();

  await expect(page.getByText('F1 = C')).toBeVisible();
  await expect(page.getByText('EXACT PRIME COVER', { exact: true })).toBeVisible();
  await expect(page.locator('.metric').filter({ hasText: 'shared cost' })).toContainText('1');
});

test('rejects a minterm outside the selected variable range', async ({ page }) => {
  await page.goto('/');
  const functionCard = page.getByTestId('function-card-1');
  await functionCard.locator('[data-field="minterms"]').fill('8');
  await page.getByRole('button', { name: '執行 Exact Minimization' }).click();

  await expect(page.getByRole('alert')).toContainText('m8 超出目前變數可表示的範圍 0–7。');
  await expect(page.getByText(/X3/)).toHaveCount(0);
});

test('shows a shared product term for two outputs', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: '共享項' }).click();
  await page.getByRole('button', { name: '執行 Exact Minimization' }).click();

  await expect(page.getByText('F1 = BC')).toBeVisible();
  await expect(page.getByText('F2 = BC')).toBeVisible();
  await expect(page.locator('.metric').filter({ hasText: 'shared terms' })).toContainText('1');
});

test('supports the advanced Prime Implicants input mode', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('radio', { name: 'Prime Implicants' }).check();
  const functionCard = page.getByTestId('function-card-1');
  await functionCard.locator('[data-field="minterms"]').fill('1,3,5,7');
  await functionCard.locator('[data-field="primeImplicants"]').fill('--1, 0-1');
  await page.getByRole('button', { name: '執行 Exact Minimization' }).click();

  await expect(page.getByText('F1 = C')).toBeVisible();
});

test('loads the application shell while offline after the first visit', async ({
  context,
  page
}) => {
  await page.goto('/');
  await page.evaluate(async () => navigator.serviceWorker.ready);
  await page.waitForTimeout(250);
  await context.setOffline(true);
  await page.reload();

  await expect(page.getByRole('heading', { name: 'Boolean Logic Minimizer' })).toBeVisible();
  await expect(page.getByRole('button', { name: '執行 Exact Minimization' })).toBeVisible();
});
