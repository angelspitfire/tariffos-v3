import path from 'node:path';
import { buildEndCommit, buildStartCommit, installControllableEveStream } from './fixtures/controllable-eve-stream';
import { buildZeroCifEnvelope, mockExchangeRatesRoute } from './fixtures/sse-mocks';
import { expect, test } from './fixtures/strict-page';

const ARTIFACT_DIR =
  '/Users/afernandez/.gemini/antigravity/brain/4debd387-a011-4862-b5a2-9d1669b6a71c/canvas_c3_review';

test.describe('Background Live Tasks (C3)', () => {
  test('keeps running Eve task alive when opening a new task, shows sidebar/header live status, and alerts with Abrir', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop-chromium', 'Desktop background live tasks workflow');

    await mockExchangeRatesRoute(page);
    await installControllableEveStream(page);
    await page.goto('/app');
    await expect(page.getByText('Cargando conversaciones…')).toBeHidden({ timeout: 15_000 });

    const envelope = buildZeroCifEnvelope();
    const promptBox = page.getByRole('textbox', { name: /Consulta arancelaria o descripción de mercancía/i });

    // 1. Start Task 1 and leave it streaming
    await promptBox.fill('Inversor solar híbrido 5 kW 48V MPPT');
    await promptBox.press('Enter');
    await page.waitForFunction(() => Boolean(window.__eveCtrl?.isOpen('eve-c2-1')));

    await page.evaluate(
      (commit) => {
        window.__eveCtrl!.push('eve-c2-1', commit);
        window.__eveCtrl!.push('eve-c2-1', {
          progress: {
            type: 'call.progress',
            scope: { turnId: 'turn-1', runId: 'run-1' },
            data: { callId: 'call-cls-1', output: { phase: 'Aplicando RGI 1→6…' } },
          },
        });
      },
      buildStartCommit('Inversor solar híbrido 5 kW 48V MPPT', 'classify_item', 'call-cls-1', {
        description: 'Inversor solar híbrido 5 kW 48V MPPT',
      }, 'del-1'),
    );
    await expect(page.getByRole('heading', { name: 'Aplicando RGI 1→6…' })).toBeVisible();

    // 2. Open Nueva tarea while Task 1 keeps running in background
    await page.getByRole('button', { name: /Nueva tarea/i }).click();
    const sidebar = page.getByRole('complementary', { name: /Historial y navegación/i });
    await expect(sidebar.getByText('En ejecución')).toBeVisible();
    await expect(sidebar.getByText('Aplicando RGI 1→6…')).toBeVisible();
    const headerPill = page.getByRole('button', { name: '1 tarea en ejecución' });
    await expect(headerPill).toBeVisible();
    await expect(promptBox).toHaveValue('');
    await page.screenshot({ path: path.join(ARTIFACT_DIR, 'c3-background-running.png') });

    // 3. Open header background pill popover and dismiss via Escape
    await headerPill.click();
    const menu = page.getByRole('menu', { name: /Tareas activas en segundo plano/i });
    await expect(menu.getByText('Aplicando RGI 1→6…')).toBeVisible();
    await page.screenshot({ path: path.join(ARTIFACT_DIR, 'c3-header-pill-open.png') });
    await page.keyboard.press('Escape');
    await expect(menu).toBeHidden();

    // 4. Execute and settle Task 2 (quick BCV query) while Task 1 stays live
    await promptBox.fill('¿Cuál es la tasa oficial del BCV hoy?');
    await promptBox.press('Enter');
    await page.waitForFunction(() => Boolean(window.__eveCtrl?.isOpen('eve-c2-2')));

    await page.evaluate(
      ({ s, e }) => {
        window.__eveCtrl!.push('eve-c2-2', s);
        window.__eveCtrl!.push('eve-c2-2', e);
        window.__eveCtrl!.end('eve-c2-2');
      },
      {
        s: buildStartCommit('¿Cuál es la tasa oficial del BCV hoy?', 'get_bcv_rate', 'call-bcv-2', {}, 'del-2'),
        e: buildEndCommit('call-bcv-2', { rate: 926.35 }, 'La tasa oficial del BCV hoy es Bs. 926,35 por USD.', 'del-2'),
      },
    );
    await expect(page.getByText('La tasa oficial del BCV hoy es Bs. 926,35 por USD.')).toBeVisible();
    await expect(headerPill).toBeVisible();

    // 5. Complete Task 1 in background -> pill disappears, Task 2 remains visible, and Abrir toast pops
    await page.evaluate(
      (commit) => {
        window.__eveCtrl!.push('eve-c2-1', commit);
        window.__eveCtrl!.end('eve-c2-1');
      },
      buildEndCommit('call-cls-1', { line: {}, envelope }, envelope.assistantMessage, 'del-1'),
    );

    await expect(headerPill).toBeHidden();
    await expect(page.getByText('La tasa oficial del BCV hoy es Bs. 926,35 por USD.')).toBeVisible();
    const toast = page.locator('[data-workspace-toast="true"]');
    await expect(toast.getByText(/Dictamen listo en/i)).toBeVisible();
    await page.screenshot({ path: path.join(ARTIFACT_DIR, 'c3-background-completed-toast.png') });

    // 6. Click Abrir to jump to completed Task 1 DossierView
    await toast.getByRole('button', { name: 'Abrir' }).click();
    await expect(page.getByText('Los demás convertidores estáticos')).toBeVisible();
    await page.screenshot({ path: path.join(ARTIFACT_DIR, 'c3-background-opened-result.png') });
  });
});
