import { describe, expect, it } from 'vitest';
import { buildRgiDiagramModel } from './rgi-diagram-model';

describe('buildRgiDiagramModel', () => {
  it('builds an illuminated primary RGI spine and attaches diverging branches to their matching rule step', () => {
    const model = buildRgiDiagramModel({
      hsCode: '8414.80.12.00',
      confidencePct: 94,
      rgiSteps: [
        { rule: 'RGI 1', note: 'Nota 2 Cap. 84', application: 'Partida 84.14 compresores de aire', conclusion: 'Partida 84.14' },
        { rule: 'RGI 6', application: 'Subpartida 8414.80 los demás compresores estacionarios', conclusion: '8414.80.12.00' },
      ],
      candidates: [
        {
          hsCode: '8414.80.12.00',
          title: 'Compresores de aire estacionarios',
          adValoremPercent: 10,
          legalRegime: 'Libre',
          rgiRationale: 'RGI 1 + RGI 6',
          confidencePct: 94,
          pros: 'Estacionario sin chasis',
          cons: 'Ninguno',
          recommended: true,
        },
        {
          hsCode: '8414.40.10.00',
          title: 'Compresores montados en chasis remolcable',
          adValoremPercent: 12,
          legalRegime: 'Libre',
          rgiRationale: 'Descartada en RGI 6 por ausencia de chasis con ruedas',
          confidencePct: 24,
          pros: 'Mismo capítulo 84',
          cons: 'No es remolcable',
          recommended: false,
        },
      ],
      rejectedAlternatives: [
        {
          hsCode: '8414.30.99.00',
          title: 'Compresores de refrigeración',
          rule: 'RGI 1',
          reason: 'No destinado a equipos frigoríficos',
        },
        {
          hsCode: '8414.40.10.00',
          rule: 'RGI 6',
          reason: 'Duplicado de candidato ya listado',
        },
      ],
    });

    expect(model.winningCode).toBe('8414.80.12.00');
    expect(model.winningProbabilityPct).toBe(94);
    expect(model.steps).toHaveLength(2);
    expect(model.steps[0]?.isWinningPath).toBe(true);
    expect(model.steps[0]?.divergingBranches.map((b) => b.hsCode)).toEqual(['8414.30.99.00']);
    expect(model.steps[1]?.divergingBranches.map((b) => b.hsCode)).toEqual(['8414.40.10.00']);
    expect(model.steps[1]?.divergingBranches[0]?.probabilityPct).toBe(24);
  });
});
