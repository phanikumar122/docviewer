import { test, expect } from '@playwright/test';

test('navigation saves a last text edit before the debounce', async ({ page }) => {
  await page.goto('/files');
  await expect(page.getByRole('heading', { name: 'All Files' })).toBeVisible();
  const chooser = page.waitForEvent('filechooser');
  await page.locator('app-files').getByRole('button', { name: 'Upload', exact: true }).click();
  await (await chooser).setFiles({ name: 'navigation-save.txt', mimeType: 'text/plain', buffer: Buffer.from('Original text') });
  await page.locator('app-files').getByText('navigation-save.txt', { exact: true }).click();
  await expect(page).toHaveURL(/\/viewer\//);
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await expect(page).toHaveURL(/\/editor\//);
  const editorUrl = page.url();
  await expect(page.locator('app-editor textarea')).toHaveValue('Original text');
  await page.locator('app-editor textarea').fill('Last keystroke survives');
  await page.getByRole('link', { name: 'All Files', exact: true }).click();
  await expect(page).toHaveURL(/\/files$/);
  await page.goto(editorUrl);
  await expect(page.locator('app-editor textarea')).toHaveValue('Last keystroke survives');
});

test('new rich documents retain independent drafts across reloads', async ({ page }) => {
  await page.goto('/editor');
  const rich = page.locator('app-editor [contenteditable]');
  await expect(rich).toBeVisible();
  const firstUrl = page.url();
  await rich.fill('First independent draft');
  await page.getByRole('link', { name: 'All Files', exact: true }).click();
  await expect(page).toHaveURL(/\/files$/);
  await page.getByRole('link', { name: 'Document Editor', exact: true }).click();
  await expect(rich).toBeVisible();
  const secondUrl = page.url();
  expect(secondUrl).not.toBe(firstUrl);
  await expect(rich).not.toContainText('First independent draft');
  await rich.fill('Second independent draft');
  await page.getByRole('link', { name: 'All Files', exact: true }).click();
  await expect(page).toHaveURL(/\/files$/);
  await page.goto(firstUrl);
  await expect(rich).toHaveText('First independent draft');
  await page.reload();
  await expect(rich).toHaveText('First independent draft');
  await page.goto(secondUrl);
  await expect(rich).toHaveText('Second independent draft');
});
