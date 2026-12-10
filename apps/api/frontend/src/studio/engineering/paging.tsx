/* Engineering 2 — one paged-list hook for every Engineering Center list backed by app/engineering/paging.py
   (?limit=&cursor= keyset pages). Loads the first page, fetches the next one when the footer scrolls into
   view, ignores responses from a superseded query, and exposes server totals (counts). */
import { type RefObject, useCallback, useEffect, useRef, useState } from "react";

type Page = { nextCursor?: string | null; hasMore?: boolean; counts?: Record<string, number> } & Record<string, unknown>;

async function getJson(url: string): Promise<Page> {
  const r = await fetch(url);
  const d = await r.json().catch(() => ({ ok: false, error: `HTTP ${r.status}` }));
  if (!r.ok || d.ok === false) throw new Error(d.error || `HTTP ${r.status}`);
  return d as Page;
}

export function usePagedList<T>({ url, pick, enabled, deps }: {
  url: (cursor: string | null) => string; pick: (page: Page) => T[]; enabled: boolean; deps: unknown[];
}) {
  const [items, setItems] = useState<T[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [counts, setCounts] = useState<Record<string, number> | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");
  const ticket = useRef(0);
  const sentinel = useRef<HTMLDivElement>(null);
  const urlRef = useRef(url); urlRef.current = url;
  const pickRef = useRef(pick); pickRef.current = pick;

  const reload = useCallback(async () => {
    const t = ++ticket.current;
    setLoading(true); setError("");
    try {
      const page = await getJson(urlRef.current(null));
      if (t !== ticket.current) return;
      setItems(pickRef.current(page)); setCursor(page.nextCursor || null); setHasMore(!!page.hasMore); setCounts(page.counts || null);
    } catch (e) {
      if (t === ticket.current) setError(e instanceof Error ? e.message : String(e));
    } finally {
      if (t === ticket.current) setLoading(false);
    }
  }, []);
  const loadMore = useCallback(async () => {
    if (!cursor || loadingMore) return;
    const t = ticket.current;
    setLoadingMore(true); setError("");
    try {
      const page = await getJson(urlRef.current(cursor));
      if (t !== ticket.current) return;
      setItems((prev) => [...prev, ...pickRef.current(page)]); setCursor(page.nextCursor || null); setHasMore(!!page.hasMore);
      if (page.counts) setCounts(page.counts);
    } catch (e) {
      if (t === ticket.current) setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoadingMore(false);
    }
  }, [cursor, loadingMore]);
  useEffect(() => {
    if (!enabled) return;
    const timer = window.setTimeout(() => void reload(), 250);   // debounce typing in search fields
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, ...deps]);
  useEffect(() => {
    const el = sentinel.current;
    if (!enabled || !el || !hasMore || error) return;
    const observer = new IntersectionObserver((entries) => { if (entries.some((e) => e.isIntersecting)) void loadMore(); }, { rootMargin: "240px 0px" });
    observer.observe(el);
    return () => observer.disconnect();
  }, [enabled, hasMore, error, loadMore]);
  return { items, setItems, counts, hasMore, loading, loadingMore, error, reload, loadMore, sentinel };
}

export function PagedFooter({ list, noun, total }: {
  list: { items: unknown[]; hasMore: boolean; loadingMore: boolean; error: string; loadMore: () => void; sentinel: RefObject<HTMLDivElement | null> };
  noun: string; total?: number | null;
}) {
  if (!list.items.length) return null;
  return (
    <div className="eng-load-more" ref={list.sentinel} aria-live="polite">
      {list.loadingMore ? <span className="eng-load-more-spinner">Loading more {noun}…</span>
        : list.error ? <><span className="proto-error">{list.error}</span><button className="btn" onClick={() => list.loadMore()}>Retry</button></>
          : list.hasMore ? <button className="btn" onClick={() => list.loadMore()}>Load more</button>
            : <span>End of {noun}</span>}
      <small>Showing {list.items.length}{total != null ? ` of ${total}` : ""}</small>
    </div>
  );
}
