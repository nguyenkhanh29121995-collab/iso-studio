/* Engineering Center — DiscoveryPanel (V69: split out of EngineeringCenter.tsx). */
import { Check, ScanSearch } from "lucide-react";
import { type CSSProperties, useEffect, useRef, useState } from "react";
import { desktopBridge } from "../../desktop/bridge";
import { type Json, api, message, SafeInput, Field, CodeEditor } from "./shared";

export function ProjectRegistry({ onResult }: { onResult: (result: Json) => void }) {
  const [projects, setProjects] = useState<Json[]>([]);
  const [rootPath, setRootPath] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const load = async () => {
    try {
      setProjects((await api("/api/engineering/projects")).projects || []);
      setError("");
    } catch (e) {
      setError(message(e));
    }
  };
  useEffect(() => {
    void load();
  }, []);
  useEffect(() => {
    const timer = window.setInterval(() => {
      void api("/api/engineering/projects/watch", {})
        .then((d) => {
          const changed = (d.projects || []).find(
            (item: Json) => item.changed && item.result,
          );
          if (changed) onResult(changed.result);
        })
        .catch(() => {});
    }, 10000);
    return () => window.clearInterval(timer);
  }, [onResult]);
  const action = async (key: string, fn: () => Promise<void>) => {
    setBusy(key);
    setError("");
    try {
      await fn();
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy("");
    }
  };
  const chooseNative = async () => {
    // V79: in the browser desktopBridge.chooseFolder() opens the folder picker (folder-picker.js)
    const selected = await desktopBridge.chooseFolder();
    if (selected) setRootPath(selected);
  };
  return (
    <section className="eng-project-registry" data-eng-feature="source-watch">
      <div className="eng-section-title">
        <div>
          <h3>Local Source Agent</h3>
          <p>
            Register a path visible to the Python process. Incremental scans
            reuse the previous result when source has not changed.
          </p>
        </div>
        <button
          className="btn"
          onClick={() =>
            action("watch", async () => {
              const d = await api("/api/engineering/projects/watch", {});
              const changed = (d.projects || []).find(
                (item: Json) => item.changed && item.result,
              );
              if (changed) onResult(changed.result);
              await load();
            })
          }
        >
          {busy === "watch" ? "Checking…" : "Check watched projects"}
        </button>
      </div>
      <div className="eng-project-form">
        <SafeInput
          field="projectName"
          placeholder="Project name"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <div className="eng-path-picker">
          <SafeInput
            field="rootPath"
            placeholder="Absolute backend path, e.g. C:\\src\\service or /srv/service"
            value={rootPath}
            onChange={(e) => setRootPath(e.target.value)}
          />
          <button className="btn" onClick={chooseNative}>
            Browse
          </button>
        </div>
        <button
          className="btn primary"
          disabled={!rootPath.trim() || !!busy}
          onClick={() =>
            action("register", async () => {
              await api("/api/engineering/projects", {
                name: name || undefined,
                rootPath,
                collectionName: name || undefined,
                watch: true,
              });
              setRootPath("");
              setName("");
              await load();
            })
          }
        >
          Register
        </button>
      </div>
      {error && (
        <p className="eng-error" role="alert">
          {error}
        </p>
      )}
      <div className="eng-project-list">
        {projects.map((project) => (
          <article key={project.id}>
            <div>
              <b>{project.name}</b>
              <code>{project.root_path}</code>
              <span>
                {project.last_scan_at
                  ? `Last scan ${project.last_scan_at}`
                  : "Not scanned yet"}
              </span>
            </div>
            <button
              className="btn"
              disabled={!!busy}
              onClick={() =>
                action(project.id, async () => {
                  const result = await api("/api/engineering/projects/scan", {
                    projectId: project.id,
                  });
                  onResult(result);
                  await load();
                })
              }
            >
              {busy === project.id ? "Scanning…" : "Scan"}
            </button>
            <button
              className="eng-icon-danger"
              aria-label={`Delete ${project.name}`}
              onClick={() =>
                action(`delete-${project.id}`, async () => {
                  await api("/api/engineering/projects", {
                    delete: project.id,
                  });
                  await load();
                })
              }
            >
              ×
            </button>
          </article>
        ))}
      </div>
    </section>
  );
}

export function DiscoveryPanel() {
  const [files, setFiles] = useState<File[]>([]);
  const [ignored, setIgnored] = useState(0);
  const [name, setName] = useState("Discovered APIs");
  const [result, setResult] = useState<Json | null>(null);
  const [preview, setPreview] = useState<Json | null>(null);
  const [canRollback, setCanRollback] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [scanProgress, setScanProgress] = useState<Json | null>(null);
  const folderChooser = useRef<HTMLInputElement>(null);
  const fileChooser = useRef<HTMLInputElement>(null);
  const libraryChooser = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const show = (event: Event) => setPreview((event as CustomEvent).detail);
    const applied = () => {
      setPreview(null);
      setCanRollback(true);
    };
    const rolled = () => setCanRollback(false);
    window.addEventListener("engineering:discovery-preview", show);
    window.addEventListener("engineering:discovery-applied", applied);
    window.addEventListener("engineering:discovery-rolled-back", rolled);
    return () => {
      window.removeEventListener("engineering:discovery-preview", show);
      window.removeEventListener("engineering:discovery-applied", applied);
      window.removeEventListener("engineering:discovery-rolled-back", rolled);
    };
  }, []);
  const select = (incoming: File[]) => {
    const extensions = /\.(java|kt|js|jsx|ts|tsx|php|py|jar)$/i;
    const config = /application\.(properties|ya?ml)$/i;
    const excluded =
      /(^|\/)(node_modules|target|build|dist|vendor|\.git|\.idea|\.gradle|venv|\.venv|out|\.next|coverage)(\/|$)/i;
    const eligible = incoming.filter((file) => {
      const path = (file as any).webkitRelativePath || file.name;
      return (
        !excluded.test(path) && (extensions.test(path) || config.test(path))
      );
    });
    // libraries added by hand stay selected when the project folder is chosen again
    setFiles([
      ...eligible,
      ...files.filter(
        (file) => /\.jar$/i.test(file.name) && !eligible.some((e) => e.name === file.name),
      ),
    ]);
    setIgnored(incoming.length - eligible.length);
    setResult(null);
    setScanProgress(null);
    setError(
      eligible.length
        ? ""
        : `No supported source files found in ${incoming.length} selected file(s).`,
    );
  };
  const addLibraries = (incoming: File[]) => {
    const jars = incoming.filter((file) => /\.jar$/i.test(file.name));
    setFiles((current) => [
      ...current.filter((file) => !jars.some((jar) => jar.name === file.name)),
      ...jars,
    ]);
    // keep the current result on screen; a notice offers the rescan that includes the library
    setError("");
  };
  const scan = async () => {
    if (!files.length) {
      setError("Choose a backend folder or one or more source files first.");
      return;
    }
    if (files.length > 5000) {
      setError(
        `Found ${files.length} relevant files after build folders were ignored. Narrow the selection to 5,000 or fewer.`,
      );
      return;
    }
    setBusy(true);
    setError("");
    setResult(null);
    setScanProgress({
      percent: 0,
      phase: "reading",
      message: "Reading selected source files…",
      processedFiles: 0,
      totalFiles: files.length,
    });
    try {
      const source: { path: string; content: string; binary?: string }[] = [];
      for (let i = 0; i < files.length; i += 1) {
        const file = files[i];
        const filePath = (file as any).webkitRelativePath || file.name;
        // .jar = model / API library built by another service: sent as base64, read server-side
        // from its class files (DTOs, enums, path constants, API interfaces).
        source.push(
          /\.jar$/i.test(file.name)
            ? { path: filePath, content: "", binary: await fileBase64(file) }
            : { path: filePath, content: await file.text() },
        );
        if (i === files.length - 1 || i % 8 === 0) {
          const processed = i + 1;
          setScanProgress({
            percent: Math.max(1, Math.round((processed / files.length) * 10)),
            phase: "reading",
            message: "Reading selected source files…",
            processedFiles: processed,
            totalFiles: files.length,
          });
          // Yield periodically so large folders can paint progress instead of freezing the overlay.
          await new Promise((resolve) => setTimeout(resolve, 0));
        }
      }

      const body: Json = {
        collectionName: name,
        files: source,
        // {{variable}}, its value and the environment that will hold it (discovery-base-url.js), and the
        // values typed for unresolved path constants — both saved PER PROJECT (discovery-project.js, V67)
        baseUrl: (useDiscoveryProject(source.map((f) => f.path), name), (window as any).AEWDiscoveryBase?.payload()),
        constants: savedConstants(),
      };
      // V69: only new / changed files carry their content (discovery-upload.js); a cache miss on the
      // server is answered by sending everything once more
      const upload = (window as any).AEWDiscoveryUpload;
      if (upload) body.files = await upload.prepare(source);
      let started: Json;
      try {
        started = await api("/api/engineering/discovery/scan/start", body);
      } catch (err) {
        if (body.files === source || !/no longer cached/i.test(message(err))) throw err;
        body.files = source;
        started = await api("/api/engineering/discovery/scan/start", body);
      }
      const jobId = started.jobId;
      if (!jobId) throw new Error("Discovery scan did not return a job id.");

      while (true) {
        const progress = await api(
          `/api/engineering/discovery/progress?jobId=${encodeURIComponent(jobId)}`,
        );
        const backendPercent = Number(progress.percent || 0);
        setScanProgress({
          ...progress,
          // 0–10% belongs to browser file reading; backend discovery owns 10–100%.
          percent: Math.min(100, Math.max(10, Math.round(10 + backendPercent * 0.9))),
        });
        if (progress.status === "complete") {
          setResult(progress.result);
          break;
        }
        if (progress.status === "error") {
          throw new Error(progress.error || progress.message || "Source scan failed.");
        }
        await new Promise((resolve) => setTimeout(resolve, 180));
      }
    } catch (e) {
      setError(message(e));
      setScanProgress((current: Json | null) =>
        current
          ? { ...current, phase: "error", message: message(e), status: "error" }
          : null,
      );
    } finally {
      setBusy(false);
    }
  };
  const importResult = () => {
    if (result)
      window.dispatchEvent(
        new CustomEvent("engineering:preview-discovery", {
          detail: {
            collection: result.collection,
            environment: result.environment,
          },
        }),
      );
  };
  return (
    <div className="eng-stack discovery-panel">
      <ProjectRegistry onResult={setResult} />
      <section data-eng-feature="source-discovery"
        className="eng-dropzone"
        onDragOver={(e) => {
          e.preventDefault();
          e.currentTarget.classList.add("dragging");
        }}
        onDragLeave={(e) => e.currentTarget.classList.remove("dragging")}
        onDrop={(e) => {
          e.preventDefault();
          e.currentTarget.classList.remove("dragging");
          select(Array.from(e.dataTransfer.files || []));
        }}
      >
        <input
          ref={folderChooser}
          className="eng-file-input"
          type="file"
          multiple
          {...({ webkitdirectory: "", directory: "" } as any)}
          onChange={(e) => select(Array.from(e.target.files || []))}
        />
        <input
          ref={fileChooser}
          className="eng-file-input"
          type="file"
          multiple
          accept=".java,.kt,.js,.jsx,.ts,.tsx,.php,.py,.properties,.yml,.yaml,.jar"
          onChange={(e) => select(Array.from(e.target.files || []))}
        />
        <input
          ref={libraryChooser}
          id="engLibraryInput"
          aria-label="Add library .jar files"
          className="eng-file-input"
          type="file"
          multiple
          accept=".jar"
          onChange={(e) => {
            addLibraries(Array.from(e.target.files || []));
            e.target.value = "";
          }}
        />
        <ScanSearch />
        <div>
          <b>Choose source code to scan</b>
          <span>
            Spring Boot, Express, NestJS, Laravel, FastAPI, Flask and Django.
            Build/output folders are ignored. Models or path constants in a
            shared library? Add its .jar too.
          </span>
          <div className="eng-source-actions">
            <button
              type="button"
              className="btn primary"
              onClick={() => folderChooser.current?.click()}
            >
              Choose project folder
            </button>
            <button
              type="button"
              className="btn"
              onClick={() => fileChooser.current?.click()}
            >
              Choose source files
            </button>
            <button
              type="button"
              className="btn"
              title="Model / API library built by another service (e.g. libs/*.jar or ~/.m2/…). Its DTOs, enums, path constants and API interfaces are read from the class files."
              onClick={() => libraryChooser.current?.click()}
            >
              Add library (.jar)
            </button>
          </div>
          {files.some((file) => /\.jar$/i.test(file.name)) && (
            <div className="eng-lib-chips">
              {files
                .filter((file) => /\.jar$/i.test(file.name))
                .map((file) => (
                  <span key={file.name} title={file.name}>
                    <i>jar</i>
                    {file.name}
                    <button
                      type="button"
                      aria-label={`Remove ${file.name}`}
                      title="Remove library"
                      onClick={() => setFiles((current) => current.filter((f) => f !== file))}
                    >
                      ×
                    </button>
                  </span>
                ))}
            </div>
          )}
        </div>
      </section>
      {files.length > 0 && (
        <DiscoveryBaseUrl
          key={useDiscoveryProject(
            files.map((f) => (f as any).webkitRelativePath || f.name),
            name,
          )}
        />
      )}
      <div className="eng-discovery-bar">
        <Field
          label="Collection name"
          field="collectionName"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <div>
          <b>{files.length}</b>
          <span> relevant files{ignored ? ` · ${ignored} ignored` : ""}</span>
        </div>
        <button
          className="btn primary"
          disabled={busy || !files.length}
          onClick={scan}
        >
          {busy ? "Scanning…" : "Scan source"}
        </button>
      </div>
      {scanProgress && (busy || scanProgress.status === "error") && (
        <section data-eng-feature="source-discovery"
          className={`eng-scan-progress ${scanProgress.status === "error" ? "error" : ""}`}
          aria-live="polite"
          aria-label="API discovery scan progress"
        >
          <div className="eng-scan-progress-head">
            <div>
              <b>{scanProgress.message || "Scanning source…"}</b>
              <span>{String(scanProgress.phase || "scan").replace(/-/g, " ")}</span>
            </div>
            <strong>{Math.round(Number(scanProgress.percent || 0))}%</strong>
          </div>
          <div
            className="eng-scan-progress-track"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(Number(scanProgress.percent || 0))}
          >
            <i
              style={
                {
                  width: `${Math.max(0, Math.min(100, Number(scanProgress.percent || 0)))}%`,
                  "--p": Math.max(0, Math.min(100, Math.round(Number(scanProgress.percent || 0)))),
                } as CSSProperties
              }
            />
          </div>
          <div className="eng-scan-progress-meta">
            <span>
              {Number(scanProgress.processedFiles || 0).toLocaleString()} / {Number(scanProgress.totalFiles || files.length).toLocaleString()} files
            </span>
            <span>{scanProgress.status === "error" ? "Scan stopped" : "Analyzing routes, models and framework metadata"}</span>
          </div>
        </section>
      )}
      {error && (
        <p className="eng-error" role="alert">
          {error}
        </p>
      )}
      {preview && (
        <section className="eng-sync-preview" data-eng-feature="source-discovery">
          <div className="eng-sync-preview-copy">
            <b>Smart Sync preview · {preview.collectionName}</b>
            <span>
              {preview.stats.added} added · {preview.stats.updated} updated ·{" "}
              {preview.stats.unchanged || 0} unchanged · {preview.stats.removed} archived ·{" "}
              {preview.stats.conflicts} manual fields preserved
            </span>
            {!!preview.changes?.length && (
              <div className="eng-sync-changes" aria-label="Discovery sync changes">
                {preview.changes.slice(0, 100).map((change: Json, index: number) => (
                  <article key={`${change.key || change.name}-${index}`} data-kind={change.kind}>
                    <em>{change.kind}</em>
                    <code>{change.method || "API"}</code>
                    <span>{change.path || change.name || change.key}</span>
                    {!!change.fields?.length && (
                      <small>kept: {change.fields.join(", ")}</small>
                    )}
                  </article>
                ))}
              </div>
            )}
          </div>
          <button className="btn" onClick={() => setPreview(null)}>
            Cancel
          </button>
          <button
            className="btn primary"
            onClick={() =>
              window.dispatchEvent(
                new CustomEvent("engineering:apply-discovery"),
              )
            }
          >
            Apply sync
          </button>
        </section>
      )}
      {canRollback && (
        <button
          className="btn eng-rollback"
          onClick={() =>
            window.dispatchEvent(
              new CustomEvent("engineering:rollback-discovery"),
            )
          }
        >
          Undo last Discovery sync
        </button>
      )}
      {result && (
        <>
          {(() => {
            const pending = files.filter(
              (file) =>
                /\.jar$/i.test(file.name) &&
                !(result.libraries || []).some(
                  (lib: Json) => String(lib.jar || "").split("/").pop() === file.name,
                ),
            );
            return pending.length ? (
              <div className="eng-lib-pending" role="status">
                <span>
                  {pending.length === 1 ? "Library " : "Libraries "}
                  <b>{pending.map((file) => file.name).join(", ")}</b> added after this
                  scan — the results below do not include it yet.
                </span>
                <button type="button" className="btn primary" disabled={busy} onClick={scan}>
                  Rescan with library
                </button>
              </div>
            ) : null;
          })()}
          {(result.unresolvedConstants || []).length > 0 && (
            <section className="eng-const-form">
              <header>
                <b>Unresolved path constants</b>
                <span>
                  Their class is not in the selection. Add the folder or .jar
                  that declares it — or type the values and rescan (remembered
                  for next scans).
                </span>
              </header>
              <div className="eng-const-rows">
                {result.unresolvedConstants.map((item: Json) => (
                  <label key={item.name}>
                    <code>{item.name}</code>
                    <input
                      className="field eng-const-input"
                      data-name={item.name}
                      placeholder="/path/segment"
                      spellCheck={false}
                      defaultValue={savedConstants()[item.name] || ""}
                    />
                    <span>
                      {item.routes} {item.routes === 1 ? "route" : "routes"}
                    </span>
                  </label>
                ))}
              </div>
              <button
                type="button"
                className="btn primary"
                disabled={busy}
                onClick={() => {
                  const values = savedConstants();
                  document
                    .querySelectorAll<HTMLInputElement>(".eng-const-input")
                    .forEach((input) => {
                      const key = input.getAttribute("data-name") || "";
                      const value = input.value.trim();
                      if (value) values[key] = value;
                      else delete values[key];
                    });
                  discoveryProject()?.save("constants", values);
                  void scan();
                }}
              >
                Rescan with these values
              </button>
            </section>
          )}
          {(result.warnings || []).map((warning: string) => (
            <p className="eng-warning" key={warning}>
              {warning}
            </p>
          ))}
          <div className="eng-discovery-summary">
            <article>
              <b>{result.endpoints.length}</b>
              <span>endpoints</span>
            </article>
            <article>
              <b>{result.filesScanned}</b>
              <span>source files scanned</span>
            </article>
            <article>
              <b>
                {(result.frameworks || []).join(", ") || "No routes detected"}
              </b>
              <span>frameworks</span>
            </article>
            <button
              className="btn primary"
              disabled={!result.endpoints.length}
              onClick={importResult}
            >
              Preview smart sync
            </button>
          </div>
          {result.basePath && (
            <p className="eng-hint">
              Detected application base path: <code>{result.basePath}</code> ·
              resolved {result.constantsResolved || 0} route constants and{" "}
              {result.modelsResolved || 0} DTO models.
            </p>
          )}
          {/* V68: discovery-results.js adds filter / group by controller / choose what to sync */}
          <div
            className="eng-endpoints"
            ref={() => {
              (window as any).__aewDiscoveryEndpoints = result.endpoints;
            }}
          >
            {result.endpoints.map((item: Json, i: number) => (
              <details key={`${item.sourceKey}-${i}`} data-ep={i}>
                <summary>
                  <em className={`method ${String(item.method).toLowerCase()}`}>
                    {item.method}
                  </em>
                  <code>{item.path}</code>
                  <span>
                    {item.framework} · {item.parserEngine || "fallback"} · line{" "}
                    {item.sourceLine || "?"} · {item.source}
                  </span>
                </summary>
                <div className="eng-endpoint-inspector">
                  <span>Symbol: {item.sourceSymbol || "unresolved"}</span>
                  <span>Body: {item.requestBodyType || "none detected"}</span>
                  <span>Auth: {item.auth}</span>
                  <span>
                    Headers: {(item.headersDetected || []).join(", ") || "none"}
                  </span>
                  {item.requestSchema && (
                    <CodeEditor
                      value={JSON.stringify(item.requestSchema, null, 2)}
                      readOnly
                      height={150}
                    />
                  )}
                </div>
              </details>
            ))}
          </div>
          {result.diagnostics?.some(
            (item: Json) => item.status === "no-routes",
          ) && (
            <details className="eng-diagnostics">
              <summary>
                Files recognized but containing no resolvable HTTP routes
              </summary>
              {result.diagnostics
                .filter((item: Json) => item.status === "no-routes")
                .map((item: Json) => (
                  <div key={item.path}>
                    <code>{item.path}</code>
                    <span>{item.message}</span>
                  </div>
                ))}
            </details>
          )}
        </>
      )}
    </div>
  );
}

export function DiscoveryBaseUrl() {
  const base = (window as any).AEWDiscoveryBase;
  const d = base
    ? base.defaults()
    : { variable: "baseUrl", environment: "__new__", newEnv: "Local", value: "", activate: true };
  const envs: string[] = base ? base.envs() : [];
  return (
    <section className="eng-baseurl" data-eng-feature="source-discovery">
      <header>
        <b>API base URL</b>
        <span>
          Discovered requests are generated as {"{{variable}}"}/path. Choose the environment that holds
          the URL — it is written there when you apply the sync.
        </span>
      </header>
      <div className="eng-baseurl-grid">
        <label>
          <span>Variable name</span>
          <input className="field" data-bu="variable" defaultValue={d.variable} spellCheck={false} placeholder="baseUrl" />
        </label>
        <label>
          <span>Environment</span>
          <select className="field sel" data-bu="environment" defaultValue={d.environment}>
            {envs.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
            <option value="__new__">+ New environment…</option>
          </select>
        </label>
        <label>
          <span>Base URL</span>
          <input className="field" data-bu="value" defaultValue={d.value} spellCheck={false} placeholder="https://uat-service.example.com" />
        </label>
        <label className="eng-bu-new" hidden={d.environment !== "__new__"}>
          <span>New environment name</span>
          <input className="field" data-bu="newEnv" defaultValue={d.newEnv} spellCheck={false} />
        </label>
      </div>
      <div className="eng-baseurl-foot">
        <label className="eng-bu-active">
          <input type="checkbox" data-bu="activate" defaultChecked={d.activate} />
          Make it the active environment after the sync
        </label>
        <code className="eng-bu-preview" />
      </div>
    </section>
  );
}

function discoveryProject(): any {
  return (window as any).AEWDiscoveryProject;
}
function useDiscoveryProject(paths: string[], collectionName: string): string {
  const p = discoveryProject();
  return p ? p.use(paths, collectionName) : "";
}
function savedConstants(): Record<string, string> {
  const p = discoveryProject();
  return p ? p.load("constants") : {};
}

async function fileBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1] || "");
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

