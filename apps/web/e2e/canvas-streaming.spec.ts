import path from 'node:path';
import { buildEndCommit, buildStartCommit, installControllableEveStream } from './fixtures/controllable-eve-stream';
import { buildZeroCifEnvelope, mockExchangeRatesRoute } from './fixtures/sse-mocks';
import { expect, test } from './fixtures/strict-page';

const ARTIFACT_DIR =
  '/Users/afernandez/.gemini/antigravity/brain/4debd387-a011-4862-b5a2-9d1669b6a71c/canvas_c2_review';

test.describe('Living Canvas in Streaming (C2)', () => {
  test('streams live Canvas skeleton, respects non-Canvas tools, and alerts in both autoOpenCanvas modes', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop-chromium', 'Desktop living streaming Canvas workflow');

    await mockExchangeRatesRoute(page);
    await installControllableEveStream(page);
    await page.goto('/app');
    await expect(page.getByText('Cargando conversaciones…')).toBeHidden({ timeout: 15_000 });

    const envelope = buildZeroCifEnvelope();
    const promptBox = page.getByLabel(/Consulta arancelaria o descripción de mercancía/i);

    // Scenario A: autoOpenCanvas=true opens progressive skeleton during classify_item and settles cleanly
    await promptBox.fill('Inversor solar híbrido 5 kW 48V MPPT');
    await promptBox.press('Enter');
    await page.waitForFunction(() => Boolean(window.__eveCtrl?.isOpen('eve-c2-1')));

    await page.evaluate(
      (commit) => window.__eveCtrl!.push('eve-c2-1', commit),
      buildStartCommit('Inversor solar híbrido 5 kW 48V MPPT', 'classify_item', 'call-cls-1', {
        description: 'Inversor solar híbrido 5 kW 48V MPPT',
      }, 'del-1'),
    );

    const tablist = page.getByRole('tablist', { name: 'Pestañas del Canvas' });
    await expect(tablist.getByRole('tab', { name: /Dictamen/i })).toHaveAttribute('aria-busy', 'true');
    await expect(page.getByText('Generando en vivo')).toBeVisible();

    await page.evaluate(() => {
      window.__eveCtrl!.push('eve-c2-1', {
        progress: {
          type: 'call.progress',
          scope: { turnId: 'turn-1', runId: 'run-1' },
          data: { callId: 'call-cls-1', output: { phase: 'Aplicando RGI 1→6 y notas legales…' } },
        },
      });
    });
    await expect(page.getByRole('heading', { name: 'Aplicando RGI 1→6 y notas legales…' })).toBeVisible();
    await page.screenshot({ path: path.join(ARTIFACT_DIR, 'c2-streaming-skeleton.png') });

    await page.evaluate(
      (commit) => { window.__eveCtrl!.push('eve-c2-1', commit); window.__eveCtrl!.end('eve-c2-1'); },
      buildEndCommit('call-cls-1', { line: {}, envelope }, envelope.assistantMessage, 'del-1'),
    );

    await expect(page.getByText('Generando en vivo')).not.toBeVisible();
    await expect(page.getByText('Los demás convertidores estáticos')).toBeVisible();
    await expect(tablist.getByRole('tab', { name: /Tributos CIF/i })).toBeVisible();
    await expect(page.getByText('Dictamen listo en el Canvas.')).toBeVisible();
    await page.screenshot({ path: path.join(ARTIFACT_DIR, 'c2-streaming-settled.png') });

    // Scenario B: Non-Canvas tool (get_bcv_rate) must NOT open Canvas
    await page.getByRole('button', { name: /Nueva tarea/i }).click();
    await promptBox.fill('¿Cuál es la tasa oficial del BCV hoy?');
    await promptBox.press('Enter');
    await page.waitForFunction(() => Boolean(window.__eveCtrl?.isOpen('eve-c2-2')));

    await page.evaluate(
      (commit) => window.__eveCtrl!.push('eve-c2-2', commit),
      buildStartCommit('¿Cuál es la tasa oficial del BCV hoy?', 'get_bcv_rate', 'call-bcv-1', {}, 'del-2'),
    );
    await expect(tablist).not.toBeVisible();

    await page.evaluate(
      (commit) => { window.__eveCtrl!.push('eve-c2-2', commit); window.__eveCtrl!.end('eve-c2-2'); },
      buildEndCommit('call-bcv-1', { rate: 926.35 }, 'La tasa oficial del BCV hoy es Bs. 926,35 por USD.', 'del-2'),
    );
    await expect(page.getByText('La tasa oficial del BCV hoy es Bs. 926,35 por USD.')).toBeVisible();
    await expect(tablist).not.toBeVisible();

    // Scenario C: autoOpenCanvas=false keeps Canvas collapsed, pulses header while generating, and alerts with "Abrir"
    await page.getByRole('button', { name: /Cuenta y ajustes/i }).click();
    await page.getByRole('button', { name: /Configuración/i }).click();
    await expect(page.getByRole('dialog', { name: /Configuración del workspace/i })).toBeVisible();
    await page.getByRole('button', { name: /Preferencias/i }).click();
    await page.getByLabel(/Abrir Canvas automáticamente/i).uncheck();
    await page.getByRole('button', { name: /Guardar cambios/i }).click();
    await expect(page.getByRole('dialog', { name: /Configuración del workspace/i })).toBeHidden();

    await page.getByRole('button', { name: /Nueva tarea/i }).click();
    await promptBox.fill('Inversor solar híbrido 5 kW 48V MPPT');
    await promptBox.press('Enter');
    await page.waitForFunction(() => Boolean(window.__eveCtrl?.isOpen('eve-c2-3')));

    await page.evaluate(
      (commit) => window.__eveCtrl!.push('eve-c2-3', commit),
      buildStartCommit('Inversor solar híbrido 5 kW 48V MPPT', 'classify_item', 'call-cls-3', {
        description: 'Inversor solar híbrido 5 kW 48V MPPT',
      }, 'del-3'),
    );

    await expect(tablist).not.toBeVisible();
    await expect(page.getByRole('button', { name: 'Mostrar panel Canvas (generando…)' })).toBeVisible();
    await page.screenshot({ path: path.join(ARTIFACT_DIR, 'c2-autoopen-off-generating.png') });

    await page.evaluate(
      (commit) => { window.__eveCtrl!.push('eve-c2-3', commit); window.__eveCtrl!.end('eve-c2-3'); },
      buildEndCommit('call-cls-3', { line: {}, envelope }, envelope.assistantMessage, 'del-3'),
    );

    await expect(tablist).not.toBeVisible();
    await expect(page.getByRole('button', { name: 'Mostrar panel Canvas (1 listo)' })).toBeVisible();
    await expect(page.getByText('Dictamen listo en el Canvas.')).toBeVisible();
    const openToastBtn = page.locator('[data-workspace-toast="true"]').getByRole('button', { name: 'Abrir' });
    await expect(openToastBtn).toBeVisible();
    await page.screenshot({ path: path.join(ARTIFACT_DIR, 'c2-autoopen-off-ready.png') });

    await openToastBtn.click();
    await expect(tablist.getByRole('tab', { name: /Dictamen/i })).toBeVisible();
    await expect(page.getByText('Los demás convertidores estáticos')).toBeVisible();
  });
});
