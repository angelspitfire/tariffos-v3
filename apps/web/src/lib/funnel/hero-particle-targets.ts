export interface MorphTarget {
  x: number;
  y: number;
  nat: boolean;
}

export interface ConvergingParticle {
  rx: number;
  ry: number;
  angle: number;
  speed: number;
  length: number;
  colorIndex: number;
  delay: number;
  visibleAtRest: boolean;
  target: MorphTarget | null;
}

const NCM_PREFIX = '8413.70.';
const NCM_FULL = '8413.70.10.00';

/** Samples pixel coordinates for `8413.70.10.00`, splitting the national suffix `10.00` (`nat: true`). */
export function sampleNcmTargets(width: number, height: number): MorphTarget[] {
  if (typeof document === 'undefined' || width <= 0 || height <= 0) return [];

  const off = document.createElement('canvas');
  off.width = width;
  off.height = height;
  const o = off.getContext('2d');
  if (!o) return [];

  let size = Math.min(width * 0.105, 148);
  o.font = `600 ${size}px "JetBrains Mono", monospace`;
  while (o.measureText(NCM_FULL).width > width * 0.84 && size > 36) {
    size -= 4;
    o.font = `600 ${size}px "JetBrains Mono", monospace`;
  }

  const totalW = o.measureText(NCM_FULL).width;
  const prefixW = o.measureText(NCM_PREFIX).width;
  const splitX = (width - totalW) / 2 + prefixW - 2;
  const centerY = height * 0.54;

  o.fillStyle = '#000';
  o.textAlign = 'center';
  o.textBaseline = 'middle';
  o.fillText(NCM_FULL, width / 2, centerY);

  const data = o.getImageData(0, 0, width, height).data;
  const gap = Math.max(3, Math.round(size / 30));
  const pts: MorphTarget[] = [];

  for (let y = 0; y < height; y += gap) {
    for (let x = 0; x < width; x += gap) {
      if ((data[(y * width + x) * 4 + 3] ?? 0) > 115) {
        pts.push({ x, y, nat: x >= splitX });
      }
    }
  }

  for (let i = pts.length - 1; i > 0; i--) {
    const j = Math.floor((((i * 2654435761) >>> 0) % (i + 1)));
    const tmp = pts[i];
    const swap = pts[j];
    if (tmp && swap) {
      pts[i] = swap;
      pts[j] = tmp;
    }
  }
  return pts;
}

/** Creates orbital particles outside the central reading zone that optionally converge to `targets`. */
export function createConvergingParticles(
  width: number,
  height: number,
  targets: readonly MorphTarget[],
  isMobile: boolean,
): ConvergingParticle[] {
  const ambientCount = isMobile ? 90 : 70;
  const total = isMobile ? ambientCount : Math.min(targets.length + ambientCount, 2400);
  const minRx = isMobile ? width * 0.44 : Math.max(380, width * 0.36);
  const minRy = isMobile ? height * 0.4 : Math.max(260, height * 0.36);
  const spanR = Math.hypot(width, height) * 0.34;

  return Array.from({ length: total }, (_, idx) => {
    const tSeed = ((idx * 9301 + 49297) % 233280) / 233280;
    const tSeed2 = ((idx * 4391 + 19283) % 233280) / 233280;
    const extra = Math.pow(tSeed, 0.85) * spanR;
    return {
      rx: minRx + extra,
      ry: minRy + extra * 0.68,
      angle: tSeed2 * Math.PI * 2,
      speed: (0.000045 + tSeed * 0.00009) * (idx % 2 === 0 ? -1 : 1),
      length: 3.5 + tSeed2 * 4.5,
      colorIndex: idx % 4,
      delay: tSeed * 0.22,
      visibleAtRest: idx % 4 === 0,
      target: idx < targets.length ? (targets[idx] ?? null) : null,
    };
  });
}
