import { buildEndCommit, buildStartCommit, installControllableEveStream } from './fixtures/controllable-eve-stream';
import { buildZeroCifEnvelope, mockExchangeRatesRoute } from './fixtures/sse-mocks';
import { expect, test } from './fixtures/strict-page';

test.describe('Workspace Fase 3 — Agent Steps, Context Pills & Empty Operational Queue', () => {
  test('surfaces operational queue on empty home, multi-step live agent progress, and context pills', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop-chromium', 'Desktop Fase 3 rhythm workflow');

    await mockExchangeRatesRoute(page);
    await installControllableEveStream(page);
    await page.goto('/app');
    await expect(page.getByText('Cargando conversaciones…')).toBeHidden({ timeout: 15_000 });

    await page.evaluate(async () => {
      const now = new Date().toISOString();
      await new Promise<void>((resolve) => {
        const req = indexedDB.open('tariffos-v3-workspace', 1);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains('threads')) db.createObjectStore('threads', { keyPath: 'id' });
          if (!db.objectStoreNames.contains('sku_precedents')) db.createObjectStore('sku_precedents', { keyPath: 'id' });
          if (!db.objectStoreNames.contains('user_profile')) db.createObjectStore('user_profile');
        };
        req.onsuccess = () => {
          const store = req.result.transaction('threads', 'readwrite').objectStore('threads');
          store.put({
            id: 'e2e-q-review',
            title: 'Concentrado aromático bebidas',
            jurisdictionId: 've-seniat',
            status: 'regular',
            processKind: 'oga_escalation',
            operationalStatus: 'in_review',
            clientRef: 'Polar · BL-12',
            primaryHsCode: '2106.90.29.00',
            messagesLoaded: true,
            messages: [],
            createdAt: now,
            updatedAt: now,
          });
          store.put({
            id: 'e2e-q-need',
            title: 'Bomba sumergible acero inox',
            jurisdictionId: 've-seniat',
            status: 'regular',
            processKind: 'single_ruling',
            operationalStatus: 'needs_input',
            messagesLoaded: true,
            messages: [],
            createdAt: now,
            updatedAt: now,
          });
          store.transaction.oncomplete = () => resolve();
          store.transaction.onerror = () => resolve();
        };
        req.onerror = () => resolve();
      });
    });

    await page.reload();
    await expect(page.getByText('Cargando conversaciones…')).toBeHidden({ timeout: 15_000 });

    const queue = page.getByLabel('Tu cola operativa');
    await expect(queue).toBeVisible();
    await expect(queue).toContainText('Concentrado aromático bebidas');
    await expect(queue).toContainText('Bomba sumergible acero inox');
    await expect(queue.getByRole('button', { name: /Ver todo en Procesos/i })).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath('p3-empty-operational-queue.png') });

    const envelope = buildZeroCifEnvelope();
    const promptBox = page.getByLabel(/Consulta arancelaria o descripción de mercancía/i);
    await promptBox.fill('Inversor solar híbrido 5 kW 48V MPPT');
    await promptBox.press('Enter');
    await page.waitForFunction(() => Boolean(window.__eveCtrl?.isOpen('eve-c2-1')));

    await page.evaluate(
      (commit) => window.__eveCtrl!.push('eve-c2-1', commit),
      buildStartCommit('Inversor solar híbrido 5 kW 48V MPPT', 'search_tariff', 'call-1', {
        query: 'Inversor solar 5 kW',
      }),
    );

    await page.evaluate(() => {
      window.__eveCtrl!.push('eve-c2-1', {
        at: '2026-11-28T15:10:01.000Z',
        facts: [
          { type: 'call.settled', scope: { turnId: 'turn-1', runId: 'run-1' }, data: { callId: 'call-1', outcome: 'completed', output: { hits: 3 } } },
          { type: 'call.requested', scope: { turnId: 'turn-1', runId: 'run-1' }, data: { callId: 'call-2', owner: { runId: 'run-1' }, capability: { kind: 'tool', name: 'classify_item' }, input: { description: 'Inversor solar híbrido 5 kW 48V MPPT' } } },
          { type: 'call.started', scope: { turnId: 'turn-1', runId: 'run-1' }, data: { callId: 'call-2' } },
        ],
      });
      window.__eveCtrl!.push('eve-c2-1', {
        progress: {
          type: 'call.progress',
          scope: { turnId: 'turn-1', runId: 'run-1' },
          data: { callId: 'call-2', output: { phase: 'Aplicando RGI 1→6 y notas legales…' } },
        },
      });
    });

    const thinkingToggle = page.getByRole('button', { name: /haforis\.? pensando.*Aplicando RGI 1→6 y notas legales…/i });
    await expect(thinkingToggle).toBeVisible();
    await thinkingToggle.click();

    const stepper = page.getByRole('list', { name: 'Historial de pasos del agente' });
    await expect(stepper).toBeVisible();
    await expect(stepper).toContainText('Arancel consultado');
    await expect(stepper).toContainText('Aplicando RGI 1→6 y notas legales…');
    await page.screenshot({ path: testInfo.outputPath('p3-live-agent-steps.png') });
    await thinkingToggle.click();

    await page.evaluate(
      (commit) => {
        window.__eveCtrl!.push('eve-c2-1', commit);
        window.__eveCtrl!.end('eve-c2-1');
      },
      buildEndCommit('call-2', { line: {}, envelope }, envelope.assistantMessage),
    );

    const stepsToggle = page.getByRole('button', { name: /Completado · 2 pasos/i });
    await expect(stepsToggle).toBeVisible();
    const sources = page.getByLabel('Contexto y fuentes consultadas');
    const sourcesToggle = sources.getByRole('button', { name: /3 fuentes consultadas/i });
    await expect(sourcesToggle).toBeVisible();
    await expect(sourcesToggle).toHaveAttribute('aria-expanded', 'false');
    await sourcesToggle.click();
    await expect(sourcesToggle).toHaveAttribute('aria-expanded', 'true');
    await expect(sources).toContainText('Arancel VE 2026');
    await expect(sources).toContainText('Notas legales (1)');
    await expect(sources).toContainText('Tasa BCV');

    await stepsToggle.click();
    const historyList = page.getByRole('list', { name: /Historial de pasos del agente/i });
    await expect(historyList).toContainText('Arancel consultado');
    await expect(historyList).toContainText('Clasificación completada');
    await page.screenshot({ path: testInfo.outputPath('p3-settled-context-pills.png') });
  });
});
