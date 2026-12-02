import { mockClassifyStreamRoute, mockExchangeRatesRoute } from './fixtures/sse-mocks';
import { expect, test } from './fixtures/strict-page';

test.describe('Multi-Tab Closeable Canvas & Artifact Drawer (C1)', () => {
  test('opens multiple artifact tabs, closes a tab, reopens via current-task Drawer, and collapses when all closed', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop-chromium', 'Desktop multi-tab Canvas workflow');

    await mockExchangeRatesRoute(page);
    await mockClassifyStreamRoute(page);
    await page.goto('/app');
    await expect(page.getByText('Cargando conversaciones…')).toBeHidden({ timeout: 15_000 });

    const promptBox = page.getByLabel(/Consulta arancelaria o descripción de mercancía/i);
    await promptBox.fill('Inversor solar híbrido 5 kW 48V MPPT');
    await promptBox.press('Enter');

    await page.getByRole('button', { name: /Mostrar panel Canvas/i }).click();
    const tablist = page.getByRole('tablist', { name: 'Pestañas del Canvas' });
    await expect(tablist.getByRole('tab', { name: /Dictamen/i })).toBeVisible();
    await expect(tablist.getByRole('tab', { name: /Tributos CIF/i })).toBeVisible();

    await page.getByRole('button', { name: 'Más acciones' }).click();
    await page.getByRole('menuitem', { name: /Camino RGI/i }).click();
    await expect(tablist.getByRole('tab', { name: /RGI y Comparador/i })).toBeVisible();

    await page.getByRole('button', { name: 'Cerrar pestaña Tributos CIF' }).click();
    await expect(tablist.getByRole('tab', { name: /Tributos CIF/i })).not.toBeVisible();

    await page.getByRole('button', { name: /Abrir drawer de artefactos/i }).click();
    const drawer = page.getByRole('complementary', { name: /Artefactos de esta tarea/i });
    await expect(drawer).toBeVisible();
    await drawer.getByRole('button', { name: 'Tributos CIF', exact: true }).click();
    await drawer.getByText(/Liquidación CIF/i).click();

    await expect(drawer).not.toBeVisible();
    const restoredTab = tablist.getByRole('tab', { name: /Tributos CIF/i });
    await expect(restoredTab).toBeVisible();
    await expect(restoredTab).toHaveAttribute('aria-selected', 'true');

    await page.getByRole('button', { name: 'Cerrar pestaña Tributos CIF' }).click();
    await page.getByRole('button', { name: 'Cerrar pestaña RGI y Comparador' }).click();
    await page.getByRole('button', { name: 'Cerrar pestaña Dictamen' }).click();

    await expect(tablist).not.toBeVisible();
    const reopenBtn = page.getByRole('button', { name: /Mostrar panel Canvas/i });
    await expect(reopenBtn).toBeVisible();
    await reopenBtn.click();
    await expect(tablist.getByRole('tab', { name: /Dictamen/i })).toBeVisible();
  });
});
