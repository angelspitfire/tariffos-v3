// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { JURISDICTIONS } from '@/lib/workspace/jurisdictions';
import { RegulatoryDiffView } from '../organisms/RegulatoryDiffView';
import { RgiPathAndComparatorView } from '../organisms/RgiPathAndComparatorView';

afterEach(cleanup);

describe('RGI and Regulatory Canvas view outer padding (Wave 4)', () => {
  it('applies p-4 outer padding on RgiPathAndComparatorView and RegulatoryDiffView', () => {
    const rgiRender = render(
      <RgiPathAndComparatorView
        dossier={{
          type: 'dossier',
          id: 'dos-pad',
          title: 'Dictamen',
          hsCode: '8413.70.10.00',
          officialDescription: 'Bomba centrífuga',
          jurisdictionName: 'Venezuela (SENIAT)',
          rgiSteps: [{ rule: 'RGI 1', application: 'Cap. 84', conclusion: '84.13' }],
          legalNotes: [],
          technicalSpecs: [],
          permits: [],
          reviewStatus: 'draft_ai',
        }}
      />,
    );
    const regRender = render(
      <RegulatoryDiffView jurisdiction={JURISDICTIONS[0]!} />,
    );

    const rgiSection = rgiRender.container.querySelector('section');
    const regSection = regRender.container.querySelector('section');
    expect(rgiSection?.className).toContain('p-4');
    expect(regSection?.className).toContain('p-4');
  });
});
