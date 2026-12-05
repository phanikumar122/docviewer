import { join } from 'node:path';
import { chromium, type FullConfig } from '@playwright/test';
import { startLocalEngine } from '../server/engine-process.mjs';

/**
 * One shared local engine for the whole test run. Starting/stopping it per-spec
 * races when specs run in parallel (one spec's teardown kills the engine another
 * is still using), so we own its lifecycle here. globalSetup returns a teardown
 * function that stops only an engine we actually started.
 */
const ROOT = join(__dirname, '..');

export default async function globalSetup(config: FullConfig): Promise<(() => Promise<void>) | void> {
  const engine = await startLocalEngine({ serverDir: join(ROOT, 'server') });
  // Workers inherit this result. Only a genuinely absent installation may skip;
  // a crashed engine after successful setup must fail its dependent tests.
  process.env['DOCUFLOW_E2E_ENGINE'] = engine.available ? 'available' : 'absent';
  try {
    // The dev server serves index.html before its first dependency transforms
    // and Angular bootstrap finish. Complete that startup once, under the
    // startup budget, before workers begin their 30-second interaction tests.
    const deadline = Date.now() + 120_000;
    const browser = await chromium.launch();
    try {
      const page = await browser.newPage();
      const baseURL = config.projects[0].use.baseURL ?? 'http://localhost:4280';
      await page.goto(new URL('/dashboard', baseURL).toString(), {
        waitUntil: 'domcontentloaded',
        timeout: Math.max(1, deadline - Date.now()),
      });
      await page.getByRole('heading', { name: /Good (morning|afternoon|evening)/ }).waitFor({
        state: 'visible',
        timeout: Math.max(1, deadline - Date.now()),
      });
      console.info('[app] Angular dashboard is ready.');
    } finally {
      await browser.close();
    }
  } catch (error) {
    await engine.stop?.();
    throw error;
  }
  return engine.stop;
}
