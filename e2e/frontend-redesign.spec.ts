import { test, expect } from '@playwright/test';

test('uses the Electric Studio paper and cobalt tokens', async ({ page }) => {
  await page.goto('/dashboard');
  const colors = await page.evaluate(() => {
    const root = getComputedStyle(document.documentElement);
    return {
      canvas: root.getPropertyValue('--bg-base').trim(),
      accent: root.getPropertyValue('--accent').trim(),
      highlight: root.getPropertyValue('--highlight').trim(),
    };
  });
  expect(colors).toEqual({ canvas: '#f6f4ee', accent: '#4057e7', highlight: '#d9f06a' });
});

test('landing imports a file into the local library', async ({ page }) => {
  await page.goto('/');
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Choose files', exact: true }).click();
  await (await chooser).setFiles({ name: 'landing-note.txt', mimeType: 'text/plain', buffer: Buffer.from('Stored locally') });
  await expect(page).toHaveURL(/\/files$/);
  await expect(page.getByText('landing-note.txt').first()).toBeVisible();
});

test('landing reports an oversized file without leaving the page', async ({ page }) => {
  await page.addInitScript(() => {
    const descriptor = Object.getOwnPropertyDescriptor(Blob.prototype, 'size')!;
    Object.defineProperty(Blob.prototype, 'size', {
      configurable: true,
      get() {
        const file = this as Blob & { name?: string };
        return file.name === 'oversized.txt' ? 151 * 1024 * 1024 : descriptor.get!.call(this);
      },
    });
  });
  await page.goto('/');
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Choose files', exact: true }).click();
  await (await chooser).setFiles({ name: 'oversized.txt', mimeType: 'text/plain', buffer: Buffer.from('small fixture') });
  await expect(page.getByRole('status')).toContainText(/exceeds the 150MB limit/i);
  await expect(page).toHaveURL(/\/$/);
});

test('landing tool categories open real catalog routes without hover', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Convert' }).click();
  const tool = page.getByRole('link', { name: /PDF to Word/i });
  await expect(tool).toBeVisible();
  await expect(tool).toContainText(/optional local engine/i);
  await tool.click();
  await expect(page).toHaveURL(/\/tools\/pdf-to-word$/);
});

test('reduced motion keeps the landing workflow visible and user-controlled', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: /Your documents/i })).toBeVisible();
  const workflow = page.getByTestId('workflow-preview');
  await expect(workflow).toHaveAttribute('data-current-step', '0');
  const style = await page.locator('.workflow-document').evaluate((element) => ({ opacity: getComputedStyle(element).opacity, transform: getComputedStyle(element).transform }));
  expect(style).toEqual({ opacity: '1', transform: 'none' });
  await page.getByRole('button', { name: /next step in document workflow/i }).click();
  await expect(workflow).toHaveAttribute('data-current-step', '1');
});

test('landing has no horizontal overflow at mobile width', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/');
  const widths = await page.evaluate(() => ({ viewport: window.innerWidth, document: document.documentElement.scrollWidth }));
  expect(widths.document).toBeLessThanOrEqual(widths.viewport);
});
test('mobile workspace navigation exposes its open state and follows a link', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/dashboard');
  const menu = page.locator('app-topbar button[aria-expanded]');
  await menu.click();
  await expect(menu).toHaveAttribute('aria-expanded', 'true');
  await page.getByRole('link', { name: 'All Files' }).click();
  await expect(page).toHaveURL(/\/files$/);
  await expect(page.getByRole('heading', { name: 'All Files' })).toBeVisible();
});

test('workspace screens fit a narrow viewport without horizontal overflow', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  for (const route of ['/dashboard', '/files', '/tools']) {
    await page.goto(route);
    const widths = await page.evaluate(() => ({ viewport: window.innerWidth, document: document.documentElement.scrollWidth }));
    expect(widths.document, `${route} should fit the viewport`).toBeLessThanOrEqual(widths.viewport);
  }
});

test('tool catalog filters real routes and discloses optional engine requirements', async ({ page }) => {
  await page.goto('/tools');
  await page.getByRole('button', { name: 'Convert' }).click();
  const wordTool = page.getByRole('link', { name: /PDF to Word/i });
  await expect(wordTool).toBeVisible();
  await expect(wordTool).toContainText(/optional local engine/i);
  await page.getByRole('button', { name: /Edit/ }).click();
  await expect(page.locator('main').getByRole('link', { name: 'Edit PDF' })).toBeVisible();
  await page.getByRole('searchbox', { name: 'Search tools' }).fill('watermark');
  await expect(page.locator('main').getByRole('link', { name: 'Add watermark' })).toBeVisible();
  await expect(page.locator('main').getByRole('link', { name: 'Edit PDF' })).toHaveCount(0);
});
test('all static workspace and tool routes render without browser errors', async ({ page }) => {
  const routes = [
    '/', '/dashboard', '/files', '/recent', '/starred', '/trash', '/tools', '/converters', '/image-tools', '/settings',
    '/tools/merge', '/tools/split', '/tools/organize', '/tools/rotate', '/tools/images-to-pdf', '/tools/pdf-to-images',
    '/tools/extract-text', '/tools/watermark', '/tools/page-numbers', '/tools/compress', '/tools/protect',
    '/tools/pdf-to-word', '/tools/word-to-pdf', '/tools/excel-to-pdf', '/tools/pdf-to-excel', '/tools/ppt-to-pdf',
    '/tools/pdf-to-ppt', '/tools/ocr', '/tools/edit-sheet', '/tools/edit-ppt', '/tools/edit',
  ];
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  for (const route of routes) {
    await page.goto(route);
    await expect(page.locator('main')).toBeVisible();
    expect(new URL(page.url()).pathname).toBe(route);
  }
  expect(errors).toEqual([]);
});