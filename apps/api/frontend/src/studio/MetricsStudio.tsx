import { flexRender, getCoreRowModel, useReactTable, type ColumnDef } from '@tanstack/react-table';
import ReactECharts from 'echarts-for-react';
import { Activity, Gauge, ShieldCheck, ShieldX } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';

type MetricRow = { name: string; method: string; calls: number; failed: number; avgMs: number; p95Ms: number; maxMs: number };
type MetricsPayload = { totals?: { calls?: number; ok?: number; avgMs?: number }; requests?: MetricRow[] };

const columns: ColumnDef<MetricRow>[] = [
  { accessorKey: 'name', header: 'Request', cell: ({ row }) => <div className="metric-request"><span>{row.original.method}</span>{row.original.name || 'Untitled request'}</div> },
  { accessorKey: 'calls', header: 'Calls' },
  { accessorKey: 'failed', header: 'Failed' },
  { accessorKey: 'avgMs', header: 'Average', cell: ({ getValue }) => `${getValue<number>()} ms` },
  { accessorKey: 'p95Ms', header: 'P95', cell: ({ getValue }) => `${getValue<number>()} ms` },
  { accessorKey: 'maxMs', header: 'Max', cell: ({ getValue }) => `${getValue<number>()} ms` },
];

function MetricsSurface({ host }: { host: HTMLElement }) {
  const [data, setData] = useState<MetricsPayload>({});
  useEffect(() => {
    let active = true;
    fetch('/api/metrics').then(r => r.json()).then(d => active && setData(d)).catch(() => undefined);
    return () => { active = false; };
  }, []);
  const rows = data.requests || [];
  const totals = data.totals || {};
  const failed = Math.max(0, (totals.calls || 0) - (totals.ok || 0));
  const table = useReactTable({ data: rows, columns, getCoreRowModel: getCoreRowModel() });
  const option = useMemo(() => ({
    backgroundColor: 'transparent',
    tooltip: { trigger: 'axis', backgroundColor: 'rgba(10,15,27,.94)', borderColor: 'rgba(139,92,246,.35)', textStyle: { color: '#e8eaf0' } },
    grid: { left: 36, right: 18, top: 24, bottom: 30 },
    xAxis: { type: 'category', data: rows.slice(0, 10).map(r => r.name || r.method), axisLabel: { color: '#818aa0', hideOverlap: true }, axisLine: { lineStyle: { color: '#30384b' } } },
    yAxis: { type: 'value', axisLabel: { color: '#818aa0' }, splitLine: { lineStyle: { color: 'rgba(120,130,155,.12)' } } },
    series: [
      { name: 'Average', type: 'bar', data: rows.slice(0, 10).map(r => r.avgMs), itemStyle: { color: '#8b5cf6', borderRadius: [5, 5, 0, 0] } },
      { name: 'P95', type: 'line', smooth: true, data: rows.slice(0, 10).map(r => r.p95Ms), lineStyle: { color: '#22d3ee' }, itemStyle: { color: '#22d3ee' } },
    ],
  }), [rows]);

  return createPortal(<section className="studio-metrics">
    <div className="studio-metric-grid">
      <article><Activity/><span>Total calls</span><strong>{totals.calls || 0}</strong></article>
      <article><ShieldCheck/><span>Passed</span><strong>{totals.ok || 0}</strong></article>
      <article><ShieldX/><span>Failed</span><strong>{failed}</strong></article>
      <article><Gauge/><span>Average</span><strong>{totals.avgMs || 0}<small> ms</small></strong></article>
    </div>
    <div className="studio-chart-card">
      <div><b>Latency profile</b><span>Average and P95 response time</span></div>
      {rows.length ? <ReactECharts option={option} style={{ height: 260 }} /> : <div className="studio-chart-empty">Run requests to build a latency profile.</div>}
    </div>
    <div className="studio-table-card">
      <table><thead>{table.getHeaderGroups().map(group => <tr key={group.id}>{group.headers.map(header => <th key={header.id}>{flexRender(header.column.columnDef.header, header.getContext())}</th>)}</tr>)}</thead>
      <tbody>{table.getRowModel().rows.map(row => <tr key={row.id}>{row.getVisibleCells().map(cell => <td key={cell.id}>{flexRender(cell.column.columnDef.cell, cell.getContext())}</td>)}</tr>)}</tbody></table>
      {!rows.length && <div className="studio-table-empty">No request metrics recorded yet.</div>}
    </div>
  </section>, host);
}

export function MetricsStudio() {
  const [host, setHost] = useState<HTMLElement | null>(null);
  useEffect(() => {
    const sync = () => {
      const body = document.getElementById('toolsBody');
      const active = document.querySelector('[data-tool="metrics"].active');
      if (!body || !active) { setHost(null); return; }
      let mount = body.querySelector<HTMLElement>('[data-studio-metrics]');
      if (!mount) {
        body.querySelector('.sum')?.setAttribute('data-studio-hidden', 'true');
        body.querySelector('.rwrap')?.setAttribute('data-studio-hidden', 'true');
        mount = document.createElement('div');
        mount.dataset.studioMetrics = 'true';
        body.prepend(mount);
      }
      setHost(mount);
    };
    const observer = new MutationObserver(sync);
    observer.observe(document.body, { childList: true, subtree: true });
    sync();
    return () => observer.disconnect();
  }, []);
  return host ? <MetricsSurface host={host}/> : null;
}
