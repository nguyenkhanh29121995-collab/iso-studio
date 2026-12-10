"""Routes for /api/send… — moved verbatim from app/_legacy.py (Handler) by tools/split_routes.py.

Functions run in the app._legacy namespace (see routes/__init__.py: bind) so globals such as
`store` resolve exactly as they did inside the handler. They return NOT_HANDLED when no branch
matched the route."""
from . import NOT_HANDLED  # noqa: F401


def get_1(self, route):
    if route.startswith("/api/send/job/"):
        job_id = route.rsplit("/", 1)[-1]
        # V109: ?wait=<ms> holds the poll until the job finishes (at most REQUEST_JOB_MAX_WAIT_MS)
        try:
            wait_ms = int((urllib.parse.parse_qs(urllib.parse.urlsplit(self.path).query).get("wait") or ["0"])[0])
        except (TypeError, ValueError):
            wait_ms = 0
        job = _request_job_snapshot(job_id, current_user_id(), wait_ms)
        if not job:
            return self._json({"ok": False, "error": "Request job not found."}, 404)
        payload = {k: v for k, v in job.items()
                   if k not in ("uid", "createdAtEpoch", "updatedAtEpoch")}
        return self._json({"ok": True, **payload})
    return NOT_HANDLED


def get_2(self, route):
    if route.startswith("/api/response/"):
        found = store.get_response(route.rsplit("/", 1)[-1])
        return self._json({"ok": bool(found), "response": found})
    if route == "/api/responses":
        return self._json({"ok": True, "index": store.response_index()})
    return NOT_HANDLED


def post_1(self, route):
    if route.startswith("/api/cancel/"):
        token = route[len("/api/cancel/"):]
        with IN_FLIGHT_LOCK:
            CANCELLED_TOKENS.add(token)
            conn = IN_FLIGHT.pop(token, None)
        if conn:
            # Closing the connection object alone does not reliably wake up a
            # DIFFERENT thread that is already blocked inside recv() on its
            # socket — shutdown() is the one that actually does, by telling the
            # OS to tear the connection down regardless of who is waiting on it.
            try:
                if getattr(conn, "sock", None):
                    conn.sock.shutdown(socket.SHUT_RDWR)
            except Exception:                                 # noqa: BLE001
                pass
            try:
                conn.close()
            except Exception:                                 # noqa: BLE001
                pass
        return self._json({"ok": True, "found": bool(conn)})

    if route in ("/api/send/start", "/api/send") and not FEATURE_FLAGS.rate_ok(current_user_id(), current_user()):
        return self._json({"ok": False, "rateLimited": True,                  # V111: Admin panel › System › limits
                           "error": FEATURE_FLAGS.rate_message()}, 429)

    if route == "/api/send/start":
        spec = self._read_json()
        uid = current_user_id()
        spec["userId"] = uid
        job_id = "req_" + uuid.uuid4().hex
        user_snapshot = dict(current_user() or {})
        viewing_as_snapshot = getattr(REQUEST_USER, "viewing_as", None)
        submitted_perf = time.perf_counter()
        now_epoch = time.time()
        with REQUEST_JOBS_LOCK:
            _request_jobs_cleanup_locked(now_epoch)
            REQUEST_JOBS[job_id] = {
                "jobId": job_id, "uid": uid, "status": "queued",
                "createdAt": now_iso(), "createdAtEpoch": now_epoch,
                "updatedAtEpoch": now_epoch, "result": None, "error": ""}

        def run_request_job():
            queue_wait_ms = round((time.perf_counter() - submitted_perf) * 1000, 2)
            # Store/cache scoping relies on REQUEST_USER, which is thread-local.
            # Recreate the authenticated request context in this worker so the
            # background path is semantically identical to the old sync path.
            REQUEST_USER.user = user_snapshot
            REQUEST_USER.viewing_as = viewing_as_snapshot
            with REQUEST_JOBS_LOCK:
                job = REQUEST_JOBS.get(job_id)
                if job:
                    job.update({"status": "running", "updatedAtEpoch": time.time()})
            try:
                result = _perform_and_record(spec, defer_persistence=False)
                result.setdefault("performance", {})["queueWaitMs"] = queue_wait_ms
                result["performance"]["resultReadyMs"] = round((time.perf_counter() - submitted_perf) * 1000, 2)
                with REQUEST_JOBS_LOCK:
                    job = REQUEST_JOBS.get(job_id)
                    if job:
                        job.update({"status": "complete", "result": result,
                                    "updatedAtEpoch": time.time()})
                    REQUEST_JOBS_COND.notify_all()
            except Exception as exc:                    # noqa: BLE001
                with REQUEST_JOBS_LOCK:
                    job = REQUEST_JOBS.get(job_id)
                    if job:
                        job.update({"status": "error", "error": str(exc),
                                    "updatedAtEpoch": time.time()})
                    REQUEST_JOBS_COND.notify_all()
            finally:
                for attr in ("user", "viewing_as"):
                    try:
                        delattr(REQUEST_USER, attr)
                    except AttributeError:
                        pass

        try:
            REQUEST_EXECUTOR.submit(run_request_job)
        except RequestExecutorBusy:
            with REQUEST_JOBS_LOCK:
                REQUEST_JOBS.pop(job_id, None)
            return self._json({
                "ok": False,
                "error": "API request executor is busy. Try again when a running request completes.",
                "code": "REQUEST_CAPACITY_EXCEEDED",
                "capacity": _request_capacity_snapshot(),
            }, 429)
        except Exception:
            with REQUEST_JOBS_LOCK:
                REQUEST_JOBS.pop(job_id, None)
            raise
        return self._json({"ok": True, "jobId": job_id, "capacity": _request_capacity_snapshot()}, 202)

    if route == "/api/send":
        # Backward-compatible synchronous endpoint used by runners/workflows.
        # The interactive request tab uses /api/send/start so a hung target
        # API cannot keep a browser connection occupied indefinitely.
        spec = self._read_json()
        spec["userId"] = current_user_id()
        return self._json(_perform_and_record(spec))
    return NOT_HANDLED


def post_2(self, route):
    if route == "/api/response":
        payload = self._read_json()
        if isinstance(payload, dict) and payload.get("bodyFromJob"):
            # V115: the body is the one the server sent this page a moment ago (still in the finished job)
            body = request_job_body(payload.pop("bodyFromJob"), current_user_id())
            if body is None:
                return self._json({"ok": False, "needBody": True})
            payload["body"] = body
            if not payload.get("size"):
                payload["size"] = len(body.encode("utf-8", "surrogatepass"))
        try:
            return self._json({"ok": True, "saved": store.save_response(payload)})
        except Exception as e:                             # noqa: BLE001
            print("could not store response:", e)
            return self._json({"ok": False, "error": str(e)}, 500)

    if route.startswith("/api/response-delete/"):
        store.delete_response(route.rsplit("/", 1)[-1])
        return self._json({"ok": True})
    return NOT_HANDLED
