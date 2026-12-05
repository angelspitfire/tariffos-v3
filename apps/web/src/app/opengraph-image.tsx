import { ImageResponse } from 'next/og';

export const dynamic = 'force-static';
export const alt = 'Haforis Venezuela — Clasificación Arancelaria NCM 10 Dígitos (Decreto 4.944 / 5.198)';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: '64px 72px',
          background: 'linear-gradient(135deg, #0b1224 0%, #0f1d3a 60%, #102a52 100%)',
          color: '#f8fafc',
          fontFamily: 'sans-serif',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              background: '#ffffff',
              padding: '10px 16px',
              borderRadius: 999,
            }}
          >
            <div style={{ width: 10, height: 10, borderRadius: 999, background: '#0b1224' }} />
            <div style={{ width: 10, height: 10, borderRadius: 999, background: '#0ea5e9' }} />
          </div>
          <span style={{ fontSize: 30, fontWeight: 700, letterSpacing: '-0.02em' }}>Haforis</span>
          <span
            style={{
              fontSize: 18,
              color: '#7dd3fc',
              border: '1px solid rgba(125,211,252,0.35)',
              padding: '6px 14px',
              borderRadius: 999,
              marginLeft: 8,
            }}
          >
            Decreto 4.944 y Reforma 5.198 · VE-SENIAT
          </span>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 20, maxWidth: 980 }}>
          <div style={{ fontSize: 58, fontWeight: 700, lineHeight: 1.08, letterSpacing: '-0.03em' }}>
            Clasificación arancelaria auditable a 10 dígitos para Venezuela
          </div>
          <div style={{ fontSize: 26, color: '#cbd5e1', lineHeight: 1.4 }}>
            RGI 1–6, Regímenes Legales (RL 1–21), COMEX, Unidad Física y Dictámenes PDF suscribibles con Registro SENIAT previos a SIDUNEA.
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            borderTop: '1px solid rgba(148,163,184,0.25)',
            paddingTop: 24,
            fontSize: 20,
            color: '#94a3b8',
          }}
        >
          <span>Piloto Operativo $150 (250 clasif. acreditables)</span>
          <span style={{ color: '#38bdf8', fontWeight: 600 }}>haforis.com/ve</span>
        </div>
      </div>
    ),
    { ...size },
  );
}
