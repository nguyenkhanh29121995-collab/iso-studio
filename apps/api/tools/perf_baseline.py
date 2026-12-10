#!/usr/bin/env python3
"""Repeatable P7 synthetic load/soak gate.

This does not call third-party APIs. It stresses the same bounded executors used by
production and optionally benchmarks SQLite WAL read/write contention. Exit code 2
means the configured performance gate failed, making the tool suitable for CI.
"""
from __future__ import annotations

import argparse
import json
import os
import sqlite3
import statistics
import tempfile
import threading
import time
import tracemalloc
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from app.services.observability_runtime import RuntimeObservability
import app.services.request_executor as request_executor_module
import app.services.persistence_executor as persistence_executor_module
from app.services.performance_baseline import PerformanceThresholds, evaluate_runtime, recommended_runtime


def percentile(items, q):
    if not items:
        return 0.0
    s = sorted(items)
    if len(s) == 1:
        return s[0]
    p = (len(s) - 1) * q
    lo, hi = int(p), min(len(s) - 1, int(p) + 1)
    f = p - lo
    return s[lo] + (s[hi] - s[lo]) * f


def rss_bytes():
    try:
        import psutil  # type: ignore
        return int(psutil.Process().memory_info().rss)
    except Exception:
        try:
            import resource
            value = int(resource.getrusage(resource.RUSAGE_SELF).ru_maxrss)
            return value * (1 if sys.platform == "darwin" else 1024)
        except Exception:
            return 0


def executor_load(workers: int, queue_size: int, tasks: int, task_ms: float, rounds: int):
    obs = RuntimeObservability(sample_limit=max(100, tasks * rounds * 2), event_limit=100)
    old_obs = request_executor_module.OBSERVABILITY
    request_executor_module.OBSERVABILITY = obs
    executor = request_executor_module.BoundedRequestExecutor(workers=workers, queue_capacity=queue_size)
    accepted = []
    rejected = 0
    started = time.perf_counter()

    def job():
        time.sleep(task_ms / 1000.0)
        return time.perf_counter()

    try:
        for _ in range(rounds):
            futures = []
            for _ in range(tasks):
                try:
                    futures.append(executor.submit(job))
                except request_executor_module.RequestExecutorBusy:
                    rejected += 1
            for future in futures:
                try:
                    accepted.append(future.result(timeout=max(5.0, task_ms / 1000.0 * tasks)))
                except Exception:
                    pass
    finally:
        snap = executor.snapshot().as_dict()
        executor.shutdown(wait=True)
        request_executor_module.OBSERVABILITY = old_obs
    elapsed = time.perf_counter() - started
    return {
        "elapsedSeconds": round(elapsed, 3),
        "throughputPerSecond": round(len(accepted) / elapsed, 2) if elapsed else 0,
        "submitted": tasks * rounds,
        "completed": len(accepted),
        "rejected": rejected,
        "executor": snap,
        "observability": obs.snapshot(),
    }


def persistence_saturation(workers: int, queue_size: int, tasks: int, task_ms: float):
    obs = RuntimeObservability(sample_limit=max(100, tasks * 2), event_limit=50)
    old_obs = persistence_executor_module.OBSERVABILITY
    persistence_executor_module.OBSERVABILITY = obs
    executor = persistence_executor_module.BoundedPersistenceExecutor(workers=workers, queue_capacity=queue_size)
    rejected = 0
    futures = []
    try:
        for _ in range(tasks):
            try:
                futures.append(executor.submit(time.sleep, task_ms / 1000.0))
            except persistence_executor_module.PersistenceExecutorBusy:
                rejected += 1
        for f in futures:
            f.result(timeout=max(5.0, tasks * task_ms / 1000.0))
        snap = executor.snapshot().as_dict()
    finally:
        executor.shutdown(wait=True)
        persistence_executor_module.OBSERVABILITY = old_obs
    return {"rejected": rejected, "executor": snap, "observability": obs.snapshot()}


def sqlite_contention(seconds: float, readers: int):
    tmp = tempfile.NamedTemporaryFile(prefix="aew-p7-", suffix=".db", delete=False)
    tmp.close()
    path = tmp.name
    root = sqlite3.connect(path, check_same_thread=False, timeout=2)
    root.execute("PRAGMA journal_mode=WAL")
    root.execute("CREATE TABLE sample(id INTEGER PRIMARY KEY AUTOINCREMENT, value TEXT)")
    root.commit(); root.close()
    stop = threading.Event()
    read_latencies = []
    write_latencies = []
    errors = []
    lock = threading.Lock()

    def reader():
        conn = sqlite3.connect(path, timeout=2)
        conn.execute("PRAGMA busy_timeout=2000")
        while not stop.is_set():
            t = time.perf_counter()
            try:
                conn.execute("SELECT COUNT(*) FROM sample").fetchone()
                dt = (time.perf_counter() - t) * 1000
                with lock: read_latencies.append(dt)
            except Exception as exc:
                with lock: errors.append(str(exc))
        conn.close()

    def writer():
        conn = sqlite3.connect(path, timeout=2)
        conn.execute("PRAGMA journal_mode=WAL"); conn.execute("PRAGMA busy_timeout=2000")
        while not stop.is_set():
            t = time.perf_counter()
            try:
                conn.execute("INSERT INTO sample(value) VALUES(?)", ("x",)); conn.commit()
                dt = (time.perf_counter() - t) * 1000
                with lock: write_latencies.append(dt)
            except Exception as exc:
                with lock: errors.append(str(exc))
        conn.close()

    threads = [threading.Thread(target=reader, daemon=True) for _ in range(max(1, readers))]
    threads.append(threading.Thread(target=writer, daemon=True))
    for t in threads: t.start()
    time.sleep(max(0.2, seconds)); stop.set()
    for t in threads: t.join(timeout=3)
    try: os.unlink(path)
    except OSError: pass
    return {
        "reads": len(read_latencies), "writes": len(write_latencies), "errors": len(errors),
        "readP50Ms": round(percentile(read_latencies, .50), 3),
        "readP95Ms": round(percentile(read_latencies, .95), 3),
        "readP99Ms": round(percentile(read_latencies, .99), 3),
        "writeP95Ms": round(percentile(write_latencies, .95), 3),
    }


def soak(workers: int, duration: float, task_ms: float):
    tracemalloc.start()
    rss0 = rss_bytes(); threads0 = threading.active_count()
    deadline = time.monotonic() + max(.5, duration)
    loops = 0
    while time.monotonic() < deadline:
        result = executor_load(workers, workers * 2, workers * 3, task_ms, 1)
        loops += result["completed"]
    current, peak = tracemalloc.get_traced_memory(); tracemalloc.stop()
    time.sleep(.05)
    return {
        "completed": loops,
        "threadDelta": threading.active_count() - threads0,
        "rssDeltaBytes": rss_bytes() - rss0 if rss0 else 0,
        "pythonHeapCurrentBytes": current,
        "pythonHeapPeakBytes": peak,
    }


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--workers", type=int, default=min(16, max(4, (os.cpu_count() or 4) * 2)))
    ap.add_argument("--queue", type=int, default=64)
    ap.add_argument("--tasks", type=int, default=0, help="nominal burst size; 0 = one task per request worker")
    ap.add_argument("--task-ms", type=float, default=20)
    ap.add_argument("--rounds", type=int, default=3)
    ap.add_argument("--sqlite-seconds", type=float, default=1.0)
    ap.add_argument("--soak-seconds", type=float, default=2.0)
    ap.add_argument("--json", dest="json_path")
    ap.add_argument("--no-gate", action="store_true")
    args = ap.parse_args()

    nominal_tasks = args.tasks if args.tasks > 0 else args.workers
    load = executor_load(args.workers, args.queue, nominal_tasks, args.task_ms, args.rounds)
    saturation = executor_load(args.workers, args.queue, args.workers + args.queue + max(4, args.workers // 2),
                               args.task_ms, 1)
    persist = persistence_saturation(2, 32, 40, 5)
    sqlite = sqlite_contention(args.sqlite_seconds, min(6, max(2, args.workers // 2)))
    soak_result = soak(min(args.workers, 8), args.soak_seconds, max(1, args.task_ms / 4))
    # The CI gate uses nominal interactive load. Saturation scenarios are reported
    # separately and are expected to produce bounded rejections by design.
    gate = evaluate_runtime(load["observability"], load["executor"], None, None,
                            PerformanceThresholds.from_env())
    # Synthetic task duration is intentionally included in worker_ms. Queue latency,
    # rejected ratio and leak indicators are the useful CI signals here.
    hard_failures = [c for c in gate["checks"] if c["status"] == "fail" and c["name"] != "request.worker_ms"]
    if soak_result["threadDelta"] > 2:
        hard_failures.append({"name": "soak.thread_delta", "actual": soak_result["threadDelta"], "limit": 2})
    if sqlite["errors"]:
        hard_failures.append({"name": "sqlite.errors", "actual": sqlite["errors"], "limit": 0})

    report = {
        "version": 1,
        "load": load,
        "saturation": saturation,
        "persistenceSaturation": persist,
        "sqlite": sqlite,
        "soak": soak_result,
        "gate": {**gate, "hardFailureCount": len(hard_failures), "hardFailures": hard_failures},
        "recommendation": recommended_runtime(storage_kind="sqlite"),
    }
    rendered = json.dumps(report, indent=2)
    print(rendered)
    if args.json_path:
        Path(args.json_path).write_text(rendered + "\n", encoding="utf-8")
    if not args.no_gate and hard_failures:
        raise SystemExit(2)


if __name__ == "__main__":
    main()
