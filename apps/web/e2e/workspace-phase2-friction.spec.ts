import { mockClassifyStreamRoute, mockExchangeRatesRoute } from './fixtures/sse-mocks';
import { expect, test } from './fixtures/strict-page';

const SCREENSHOT_DIR =
  '/Users/afernandez/.gemini/antigravity/brain/4debd387-a011-4862-b5a2-9d1669b6a71c/phase2_review';

test.describe('Workspace Fase 2 — Reduced Operational Friction', () => {
  test('tags Cliente/Ref inline from VerdictCard, surfaces intent badges, and seals directly in Process Hub', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop-chromium', 'Desktop Fase 2 operational flow');

    await mockExchangeRatesRoute(page);
    await mockClassifyStreamRoute(page);
    await page.goto('/app');
    await expect(page.getByText('Cargando conversaciones…')).toBeHidden({ timeout: 15_000 });

    const promptBox = page.getByLabel(/Consulta arancelaria o descripción de mercancía/i);
    await promptBox.fill('Inversor solar híbrido 5 kW 48V MPPT');
    await promptBox.press('Enter');

    await expect(page.getByRole('button', { name: /Sellar y exportar/i })).toBeVisible({ timeout: 15_000 });
    await expect(page.locator('aside').getByText('Clasificación').first()).toBeVisible();

    const proposalChip = page.getByRole('button', { name: 'Cliente o referencia en la propuesta' });
    await expect(proposalChip).toBeVisible();
    await proposalChip.click();

    const refInput = page.getByLabel(/Cliente o referencia del despacho/i);
    await refInput.fill('Importadora Andes · BL-901');
    await refInput.press('Enter');

    const headerChip = page.getByRole('button', { name: /Etiquetar cliente o referencia/i });
    await expect(headerChip).toContainText('Importadora Andes · BL-901');
    await page.screenshot({ path: `${SCREENSHOT_DIR}/p2-inline-client-proposal.png` });

    await page.getByRole('button', { name: /Procesos/i }).click();
    await expect(page.getByRole('heading', { name: 'Centro de Procesos' })).toBeVisible();

    const main = page.locator('#workspace-main');
    const row = main.getByRole('article').first();
    await expect(row.getByText('Importadora Andes · BL-901')).toBeVisible();
    await expect(row.getByText('Clasificación')).toBeVisible();
    await expect(main.getByRole('button', { name: /Mi cola/i })).toBeVisible();

    const rowSealBtn = row.getByRole('button', { name: /Sellar dictamen/i });
    await expect(rowSealBtn).toBeVisible();
    await expect(row.getByRole('button', { name: /Exportar PDF/i })).toBeVisible();
    await page.screenshot({ path: `${SCREENSHOT_DIR}/p2-process-hub-actions.png` });

    await rowSealBtn.click();
    await expect(row.getByLabel('Sellado')).toBeVisible();
    await page.screenshot({ path: `${SCREENSHOT_DIR}/p2-process-hub-sealed-inline.png` });
  });
});
