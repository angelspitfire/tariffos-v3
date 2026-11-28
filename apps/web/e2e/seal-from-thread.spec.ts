import { mockClassifyStreamRoute, mockExchangeRatesRoute } from './fixtures/sse-mocks';
import { expect, test } from './fixtures/strict-page';

test.describe('One-Step Seal and Export from Thread (1B)', () => {
  test('seals and exports PDF directly from VerdictCard when broker signature is already saved', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop-chromium', 'Desktop thread seal workflow');

    await mockExchangeRatesRoute(page);
    await mockClassifyStreamRoute(page);
    await page.goto('/app');
    await expect(page.getByText('Cargando conversaciones…')).toBeHidden({ timeout: 15_000 });

    await page.evaluate(async () => {
      await new Promise<void>((resolve) => {
        const req = indexedDB.open('tariffos-v3-workspace', 1);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains('threads')) db.createObjectStore('threads', { keyPath: 'id' });
          if (!db.objectStoreNames.contains('sku_precedents')) db.createObjectStore('sku_precedents', { keyPath: 'id' });
          if (!db.objectStoreNames.contains('user_profile')) db.createObjectStore('user_profile');
        };
        req.onsuccess = () => {
          const store = req.result.transaction('user_profile', 'readwrite').objectStore('user_profile');
          const getReq = store.get('default');
          getReq.onsuccess = () => {
            const base = (getReq.result as Record<string, unknown> | undefined) ?? {
              email: 'agente@aduanas.ve', role: 'Agente Aduanal', companyName: 'Agencia VE',
              defaultJurisdictionId: 've-seniat', defaultIncoterm: 'CIF', preferredCurrency: 'USD',
              approvalWorkflowMode: 'agent_decides', detailLevel: 'standard', themePreference: 'light',
              autoOpenCanvas: true, updatedAt: new Date().toISOString(),
            };
            store.put(
              { ...base, fullName: 'Agente E2E', brokerLicense: 'LIC-77', brokerSignatureDataUrl: 'data:image/png;base64,iVBORw0KGgo=' },
              'default',
            );
          };
          store.transaction.oncomplete = () => resolve();
          store.transaction.onerror = () => resolve();
        };
        req.onerror = () => resolve();
      });
    });

    await page.reload();
    await expect(page.getByText('Cargando conversaciones…')).toBeHidden({ timeout: 15_000 });

    const promptBox = page.getByLabel(/Consulta arancelaria o descripción de mercancía/i);
    await promptBox.fill('Inversor solar híbrido 5 kW 48V MPPT');
    await promptBox.press('Enter');

    const sealBtn = page.getByRole('button', { name: /Sellar y exportar/i });
    await expect(sealBtn).toBeVisible();

    const downloadPromise = page.waitForEvent('download');
    await sealBtn.click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(/Dictamen-TariffOS-8504/);

    await expect(page.getByRole('img', { name: /Dictamen sellado por Agente E2E/i }).first()).toBeVisible();
    await expect(page.getByText('Sellado · SENIAT').first()).toBeVisible();
    await expect(page.getByText('Clasificación sellada')).toBeVisible();
  });

  test('opens SignatureQuickModal on first seal-and-export when no signature is saved', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop-chromium', 'Desktop first-time signature workflow');

    await mockExchangeRatesRoute(page);
    await mockClassifyStreamRoute(page);
    await page.goto('/app');
    await expect(page.getByText('Cargando conversaciones…')).toBeHidden({ timeout: 15_000 });

    const promptBox = page.getByLabel(/Consulta arancelaria o descripción de mercancía/i);
    await promptBox.fill('Inversor solar híbrido 5 kW 48V MPPT');
    await promptBox.press('Enter');

    await page.getByRole('button', { name: /Sellar y exportar/i }).click();
    await expect(page.getByRole('dialog', { name: /Firma rápida/i })).toBeVisible();
  });
});
