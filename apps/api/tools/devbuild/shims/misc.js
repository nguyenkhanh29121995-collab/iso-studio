import { createElement, Children, cloneElement } from 'react';
export const clsx = (...a) => a.flat(Infinity).filter(Boolean).map(x => typeof x === 'object' ? Object.keys(x).filter(k => x[k]).join(' ') : x).join(' ');
export default clsx;
export const cva = (base, cfg) => (props = {}) => clsx(base, cfg && cfg.variants && Object.keys(cfg.variants).map(k => cfg.variants[k][props[k] ?? (cfg.defaultVariants || {})[k]]), props.className);
export const Slot = ({ children, ...rest }) => { const c = Children.only(children); return cloneElement(c, Object.assign({}, rest, c.props)); };
export const flexRender = (comp, ctx) => typeof comp === 'function' ? comp(ctx) : comp;
export const getCoreRowModel = () => () => null;
export const useReactTable = o => ({ getHeaderGroups: () => [{ id: 'h', headers: (o.columns || []).map((c, i) => ({ id: String(i), column: { columnDef: c }, getContext: () => ({}), isPlaceholder: false })) }], getRowModel: () => ({ rows: (o.data || []).map((d, i) => ({ id: String(i), original: d, getVisibleCells: () => (o.columns || []).map((c, j) => ({ id: i + '-' + j, column: { columnDef: c }, getContext: () => ({ row: { original: d }, getValue: () => d[c.accessorKey] }) })) })) }) });
export const ReactECharts = p => createElement('div', { className: 'echarts-stub', style: p.style });
