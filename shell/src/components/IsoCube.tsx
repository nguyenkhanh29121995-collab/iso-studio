import type { LucideIcon } from 'lucide-react';
import { topFaceMatrix } from '../iso';

export type CubeTone = 'home' | 'api' | 'draw' | 'brand';

const FACES: Record<CubeTone, [string, string, string]> = {
  home: ['var(--home-top)', 'var(--home-left)', 'var(--home-right)'],
  api: ['var(--api-top)', 'var(--api-left)', 'var(--api-right)'],
  draw: ['var(--draw-top)', 'var(--draw-left)', 'var(--draw-right)'],
  brand: ['var(--brand)', '#7da653', '#98c46a'],
};

/** A small isometric block with a glyph lying on its top face — the studio's module marks. */
export function IsoCube({ tone, icon: Icon, size = 36, stroke = 'var(--cube-stroke, #2b2a27)', title }: {
  tone: CubeTone; icon?: LucideIcon; size?: number; stroke?: string; title?: string;
}) {
  const [top, left, right] = FACES[tone];
  // corners of the top face in a 40×40 box
  const L = { x: 6, y: 13 }, T = { x: 20, y: 5 }, R = { x: 34, y: 13 }, B = { x: 20, y: 21 };
  return (
    <svg className="iso-cube" width={size} height={size} viewBox="0 0 40 40" role={title ? 'img' : undefined} aria-hidden={title ? undefined : true} aria-label={title}>
      <polygon points="6,13 20,21 20,35 6,27" fill={left} stroke={stroke} strokeWidth="1.3" strokeLinejoin="round" />
      <polygon points="34,13 20,21 20,35 34,27" fill={right} stroke={stroke} strokeWidth="1.3" strokeLinejoin="round" />
      <polygon points={`${L.x},${L.y} ${T.x},${T.y} ${R.x},${R.y} ${B.x},${B.y}`} fill={top} stroke={stroke} strokeWidth="1.3" strokeLinejoin="round" />
      {Icon && (
        <g transform={topFaceMatrix(L, T, B, 0.16)}>
          <Icon width={24} height={24} strokeWidth={2.6} color="#2b2a27" absoluteStrokeWidth={false} />
        </g>
      )}
    </svg>
  );
}
