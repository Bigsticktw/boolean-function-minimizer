import { chromium } from '@playwright/test';

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({
  viewport: { width: 1280, height: 640 },
  deviceScaleFactor: 1
});

await page.goto('http://127.0.0.1:5173/boolean-function-minimizer/');
await page.getByRole('button', { name: '單輸出' }).click();
await page.getByRole('button', { name: '執行 Exact Minimization' }).click();
await page.getByText('F1 = C').waitFor();
await page.evaluate(() => {
  document.documentElement.style.zoom = '0.75';
  window.scrollTo(0, 0);
});
await page.screenshot({ path: 'public/social-preview.png' });
await browser.close();
