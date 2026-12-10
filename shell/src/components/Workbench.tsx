import { Braces, Network, Plus } from 'lucide-react';
import { useMemo, useState, type KeyboardEvent } from 'react';
import { t } from '../i18n';
import { box, proj, pts, topFaceMatrix, type IsoGrid } from '../iso';
import type { CubeTone } from './IsoCube';

export interface BenchBlock {
  key: string; gx: number; gy: number; size: number; height: number; tone: CubeTone | 'ghost';
  label?: string; sub?: string; title?: string; onOpen?: () => void;
}
export interface BenchZone { gx: number; gy: number; w: number; h: number; label: string }

const FACE: Record<CubeTone | 'ghost', [string, string, string]> = {
  home: ['var(--home-top)', 'var(--home-left)', 'var(--home-right)'],
  api: ['var(--api-top)', 'var(--api-left)', 'var(--api-right)'],
  draw: ['var(--draw-top)', 'var(--draw-left)', 'var(--draw-right)'],
  brand: ['var(--brand)', '#7da653', '#98c46a'],
  ghost: ['transparent', 'transparent', 'transparent'],
};
const GLYPH: Partial<Record<CubeTone | 'ghost', typeof Braces>> = { api: Braces, draw: Network, ghost: Plus };

/** Tags above blocks must not cover each other: front blocks keep their place, the ones behind rise. */
function placeTags<T extends { x: number; y: number; w: number; h: number }>(tags: T[]): T[] {
  const placed: T[] = [];
  for (const tag of [...tags].sort((a, b) => b.y - a.y)) {
    let y = tag.y;
    for (let guard = 0; guard < 12; guard++) {
      const hit = placed.find((p) => Math.abs(p.x - tag.x) < (p.w + tag.w) / 2 + 4 && y > p.y - p.h - 4 && y - tag.h < p.y + 4);
      if (!hit) break;
      y = hit.y - hit.h - 6;
    }
    placed.push({ ...tag, y });
  }
  return placed;
}

/** An isometric floor with blocks on it — the studio's picture of a workspace. Blocks with onOpen are
 *  buttons (keyboard included); a link is a dashed path on the floor between two blocks. */
export function Bench({ width, height: fixedHeight, cell, blocks, links = [], zones = [], floor, labelled = true }: {
  width: number; height?: number; cell: number; blocks: BenchBlock[]; links?: { from: string; to: string; label?: string }[];
  zones?: BenchZone[]; floor: { w: number; h: number }; labelled?: boolean;
}) {
  const [hover, setHover] = useState<string | null>(null);
  const tallest = Math.max(20, ...blocks.map((b) => b.height));
  // centre the floor; leave room above it for the tallest block and its label
  const g0: IsoGrid = { cell, ox: 0, oy: 0 };
  const corners = [proj(g0, 0, 0), proj(g0, floor.w, 0), proj(g0, floor.w, floor.h), proj(g0, 0, floor.h)];
  const minX = Math.min(...corners.map((p) => p.x)), maxX = Math.max(...corners.map((p) => p.x));
  const minY = Math.min(...corners.map((p) => p.y)), maxY = Math.max(...corners.map((p) => p.y));
  const top = labelled ? tallest + 44 : tallest + 8;
  // without a fixed height the picture is exactly as tall as its content
  const height = fixedHeight ?? Math.ceil(top + (maxY - minY) + 14);
  const g: IsoGrid = { cell, ox: (width - (maxX - minX)) / 2 - minX, oy: top + Math.max(0, (height - top - (maxY - minY)) / 2) - minY };
  const byKey = useMemo(() => new Map(blocks.map((b) => [b.key, b])), [blocks]);
  const ordered = [...blocks].sort((a, b) => (a.gx + a.gy + a.size) - (b.gx + b.gy + b.size));
  const floorPoly = [proj(g, 0, 0), proj(g, floor.w, 0), proj(g, floor.w, floor.h), proj(g, 0, floor.h)];
  const gridLines: string[] = [];
  for (let i = 1; i < floor.w; i++) { const a = proj(g, i, 0), b = proj(g, i, floor.h); gridLines.push(`M${a.x.toFixed(1)} ${a.y.toFixed(1)}L${b.x.toFixed(1)} ${b.y.toFixed(1)}`); }
  for (let j = 1; j < floor.h; j++) { const a = proj(g, 0, j), b = proj(g, floor.w, j); gridLines.push(`M${a.x.toFixed(1)} ${a.y.toFixed(1)}L${b.x.toFixed(1)} ${b.y.toFixed(1)}`); }
  const onKey = (b: BenchBlock) => (e: KeyboardEvent) => { if ((e.key === 'Enter' || e.key === ' ') && b.onOpen) { e.preventDefault(); b.onOpen(); } };

  return (
    <svg className="bench" viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="xMidYMid meet" role="group" aria-label={t('Workbench')}>
      <polygon className="bench-floor" points={pts(floorPoly)} />
      <path className="bench-grid" d={gridLines.join('')} />
      {zones.map((z) => {
        const poly = [proj(g, z.gx, z.gy), proj(g, z.gx + z.w, z.gy), proj(g, z.gx + z.w, z.gy + z.h), proj(g, z.gx, z.gy + z.h)];
        // the label lies on the floor just outside the zone's front-left edge, like a painted lot marking
        const at = proj(g, z.gx + 0.12, z.gy + z.h + 0.12);
        const k = 1 / Math.sqrt(5);   // unit vectors of the grid axes on screen (2:1): (2,1)/√5 and (-2,1)/√5
        return (
          <g key={z.label} className="bench-zone">
            <polygon points={pts(poly)} />
            <text transform={`matrix(${2 * k} ${k} ${-2 * k} ${k} ${at.x.toFixed(1)} ${at.y.toFixed(1)})`} y="11">{z.label}</text>
          </g>
        );
      })}
      {links.map((l) => {
        const a = byKey.get(l.from), b = byKey.get(l.to);
        if (!a || !b) return null;
        const pa = proj(g, a.gx + a.size / 2, a.gy + a.size / 2), pb = proj(g, b.gx + b.size / 2, b.gy + b.size / 2);
        const mid = proj(g, b.gx + b.size / 2, a.gy + a.size / 2); // an L along the grid, like a routed connector
        return <path key={l.from + l.to} className="bench-link" d={`M${pa.x} ${pa.y}L${mid.x} ${mid.y}L${pb.x} ${pb.y}`} />;
      })}
      {ordered.map((b) => {
        const f = box(g, b.gx, b.gy, b.size, b.height);
        const [ct, cl, cr] = FACE[b.tone];
        const Glyph = GLYPH[b.tone];
        const lifted = hover === b.key;
        const interactive = !!b.onOpen;
        return (
          <g key={b.key} className={'blk' + (b.tone === 'ghost' ? ' ghost' : '') + (interactive ? ' act' : '') + (lifted ? ' up' : '')}
            role={interactive ? 'button' : undefined} tabIndex={interactive ? 0 : undefined} aria-label={b.title || b.label}
            onClick={b.onOpen} onKeyDown={onKey(b)} onMouseEnter={() => setHover(b.key)} onMouseLeave={() => setHover(null)} onFocus={() => setHover(b.key)} onBlur={() => setHover(null)}>
            <polygon className="blk-shadow" points={pts([proj(g, b.gx + 0.08, b.gy + 0.12), proj(g, b.gx + b.size + 0.2, b.gy + 0.12), proj(g, b.gx + b.size + 0.2, b.gy + b.size + 0.24), proj(g, b.gx + 0.08, b.gy + b.size + 0.24)])} />
            <g className="blk-body">
              <polygon points={pts(f.left)} fill={cl} />
              <polygon points={pts(f.right)} fill={cr} />
              <polygon points={pts(f.top)} fill={ct} />
              {Glyph && b.size >= 0.75 && (
                <g transform={topFaceMatrix(f.top[3], f.top[0], f.top[2], 0.22)} className="blk-glyph"><Glyph width={24} height={24} strokeWidth={2.2} /></g>
              )}
            </g>
          </g>
        );
      })}
      {labelled && placeTags(ordered.filter((b) => b.label).map((b) => {
        const f = box(g, b.gx, b.gy, b.size, b.height);
        const text = b.label!.length > 24 ? b.label!.slice(0, 23) + '…' : b.label!;
        const w = text.length * 6.7 + (b.sub ? b.sub.length * 5.9 + 10 : 0) + 20;
        const h = 22;
        return { b, text, w, h, x: f.centerTop.x, anchor: f.top[0].y, y: f.top[0].y - 10 };
      })).map(({ b, text, w, h, x, y, anchor }) => {
        const up = hover === b.key ? 5 : 0;
        return (
          <g key={b.key + '-tag'} className={'blk-tag' + (b.tone === 'ghost' ? ' ghost' : '') + (hover === b.key ? ' hot' : '')} pointerEvents="none">
            <line x1={x} y1={y - up} x2={x} y2={anchor + 4 - up} />
            <rect x={x - w / 2} y={y - h - up} width={w} height={h} rx="6" />
            <text x={x} y={y - h + 15 - up} textAnchor="middle" className="tag-t">{text}{b.sub && <tspan className="tag-s" dx="7">{b.sub}</tspan>}</text>
          </g>
        );
      })}
    </svg>
  );
}
