/* Engineering Center — IntegrationsPanel (V69: split out of EngineeringCenter.tsx). */
import type { IntegrationView } from "./shared";
import { Network } from "lucide-react";
import { useEffect, useState } from "react";
import { engOn, useFeatureFlags } from "../featureFlags";
import { desktopBridge } from "../../desktop/bridge";
import { StatusBadge, statusTone } from "../engineering/controls";
import { type Json, type FieldErrors, ApiError, api, message, SafeInput, Field, EngSelect, CodeEditor } from "./shared";

export function IntegrationsPanel({
  initialView = "git",
  onViewChange,
}: {
  initialView?: IntegrationView;
  onViewChange?: (view: IntegrationView) => void;
}) {
  const [mode, setModeState] = useState<IntegrationView>(initialView);
  const setMode = (next: IntegrationView) => { setModeState(next); onViewChange?.(next); };
  // V110: admin feature flags — the Engineering Center feature behind each view
  const flags = useFeatureFlags();
  const MODE_FEATURE: Record<IntegrationView, string> = { git: "git-sync", queues: "message-queues", network: "network-security" };
  useEffect(() => {
    if (engOn(MODE_FEATURE[mode])) return;
    const next = (Object.keys(MODE_FEATURE) as IntegrationView[]).find((m) => engOn(MODE_FEATURE[m]));
    if (next) setMode(next);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flags, mode]);
  const [projects, setProjects] = useState<Json[]>([]);
  const [projectId, setProjectId] = useState("");
  const [repository, setRepository] = useState<Json | null>(null);
  const [gitOutput, setGitOutput] = useState("");
  const [commitMessage, setCommitMessage] = useState("");
  const [queues, setQueues] = useState<Json[]>([]);
  const [runtime, setRuntime] = useState<Json>({});
  const [queue, setQueue] = useState({
    name: "",
    type: "kafka",
    endpoint: "localhost:9092",
  });
  const [profileId, setProfileId] = useState("");
  const [destination, setDestination] = useState("");
  const [groupId, setGroupId] = useState("api-workspace");
  const [payload, setPayload] = useState('{\n  "event": "example"\n}');
  const [events, setEvents] = useState<Json[]>([]);
  const [messages, setMessages] = useState<Json[]>([]);
  const [network, setNetwork] = useState({
    url: "https://example.com",
    customCaPath: "",
    clientCertPath: "",
    clientKeyPath: "",
  });
  const [networkResult, setNetworkResult] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [failure, setFailure] = useState("");
  const [busy, setBusy] = useState("");
  const guard = async (key: string, fn: () => Promise<void>) => {
    setBusy(key);
    setFailure("");
    setErrors({});
    try {
      await fn();
    } catch (e) {
      if (e instanceof ApiError) setErrors(e.fields);
      setFailure(message(e));
    } finally {
      setBusy("");
    }
  };
  const load = async () => {
    const [p, q] = await Promise.all([
      api("/api/engineering/projects"),
      api("/api/engineering/message-queues"),
    ]);
    setProjects(p.projects || []);
    setQueues(q.profiles || []);
    setEvents(q.events || []);
    setRuntime(q.runtime || {});
    setProjectId((current) => current || p.projects?.[0]?.id || "");
    setProfileId((current) => current || q.profiles?.[0]?.id || "");
  };
  useEffect(() => {
    void guard("load", load);
  }, []);
  const chooseRepository = () =>
    guard("project-register", async () => {
      // V79: in the browser desktopBridge.chooseFolder() opens the folder picker (folder-picker.js)
      const rootPath = await desktopBridge.chooseFolder();
      if (!rootPath) return;
      const name =
        rootPath
          .replace(/[\\/]+$/, "")
          .split(/[\\/]/)
          .pop() || "Repository";
      const result = await api("/api/engineering/projects", {
        rootPath,
        name,
        collectionName: name,
        watch: true,
      });
      await load();
      setProjectId(result.project.id);
    });
  const git = async (action: string) =>
    guard(`git-${action}`, async () => {
      const d = await api("/api/engineering/git", {
        action,
        projectId,
        message: commitMessage,
      });
      setRepository(d.repository || null);
      setGitOutput(
        d.result?.output ||
          JSON.stringify(d.export || d.repository || {}, null, 2),
      );
      if (action === "commit") setCommitMessage("");
    });
  const saveQueue = () =>
    guard("queue-save", async () => {
      const config =
        queue.type === "kafka"
          ? { servers: queue.endpoint }
          : { host: queue.endpoint, port: 5672, vhost: "/" };
      await api("/api/engineering/message-queues", {
        name: queue.name,
        type: queue.type,
        config,
      });
      setQueue({ ...queue, name: "" });
      await load();
    });
  const publish = () =>
    guard("publish", async () => {
      await api("/api/engineering/message-queues/publish", {
        profileId,
        destination,
        payload,
        headers: { "content-type": "application/json" },
      });
      await load();
    });
  const consume = (commit: boolean) =>
    guard(commit ? "consume" : "peek", async () => {
      const d = await api("/api/engineering/message-queues/consume", {
        profileId,
        destination,
        groupId,
        limit: 20,
        timeoutMs: 3000,
        offset: "latest",
        commit,
      });
      setMessages(d.messages || []);
      if (d.messages?.[0]?.payload) setPayload(d.messages[0].payload);
      await load();
    });
  const replay = (eventId: string) =>
    guard(`replay-${eventId}`, async () => {
      await api("/api/engineering/message-queues/replay", {
        eventId,
        profileId,
        destination,
      });
      await load();
    });
  const diagnose = () =>
    guard("network", async () =>
      setNetworkResult(
        JSON.stringify(
          await api("/api/engineering/network/diagnose", network),
          null,
          2,
        ),
      ),
    );
  return (
    <div className="eng-stack integrations-panel">
      <div className="eng-segment">
        <button
          data-eng-feature="git-sync"
          hidden={!engOn("git-sync")}
          className={mode === "git" ? "active" : ""}
          onClick={() => setMode("git")}
        >
          Git Sync
        </button>
        <button
          data-eng-feature="message-queues"
          hidden={!engOn("message-queues")}
          className={mode === "queues" ? "active" : ""}
          onClick={() => setMode("queues")}
        >
          Message Queues
        </button>
        <button
          data-eng-feature="network-security"
          hidden={!engOn("network-security")}
          className={mode === "network" ? "active" : ""}
          onClick={() => setMode("network")}
        >
          Network & TLS
        </button>
      </div>
      {failure && (
        <p className="eng-error" role="alert">
          {failure}
        </p>
      )}
      {mode === "git" && (
        <section>
          <div className="eng-section-title">
            <div>
              <h3>Reviewable Git workspace sync</h3>
              <p>
                Only registered Discovery projects are accessible. Export writes
                a secret-redacted <code>.api-workspace/workspace.json</code>.
              </p>
            </div>
          </div>
          <div className="eng-git-project-row">
            <Field
              label="Registered repository"
              field="gitRepository"
              description="Choose a registered local source project, or browse and register one now."
            >
              <EngSelect
                ariaLabel="Registered repository"
                value={projectId}
                onChange={setProjectId}
                placeholder="Select project…"
                options={projects.map((p) => ({
                  value: p.id,
                  label: `${p.name} · ${p.root_path}`,
                }))}
              />
            </Field>
            <button
              className="btn"
              disabled={!!busy}
              onClick={chooseRepository}
            >
              Browse repository
            </button>
            <button
              className="btn"
              disabled={!!busy}
              onClick={() => guard("refresh-projects", load)}
            >
              Refresh
            </button>
          </div>
          {!projects.length && (
            <p className="eng-warning">
              No local project is registered yet. Use <b>Browse repository</b>{" "}
              to choose the service folder on this machine.
            </p>
          )}
          <div className="eng-actions">
            <button
              className="btn"
              disabled={!projectId || !!busy}
              onClick={() => git("status")}
            >
              Status
            </button>
            <button
              className="btn"
              disabled={!projectId || !!busy}
              onClick={() => git("init")}
            >
              Initialize
            </button>
            <button
              className="btn"
              disabled={!projectId || !!busy}
              onClick={() => git("diff")}
            >
              Diff
            </button>
            <button
              className="btn primary"
              disabled={!projectId || !!busy}
              onClick={() => git("export")}
            >
              Export workspace
            </button>
            <button
              className="btn"
              disabled={!projectId || !!busy}
              onClick={() => git("pull")}
            >
              Pull FF-only
            </button>
            <button
              className="btn"
              disabled={!projectId || !!busy}
              onClick={() => git("push")}
            >
              Push
            </button>
          </div>
          <div className="eng-inline">
            <SafeInput
              field="commitMessage"
              error={errors.commitMessage}
              placeholder="Commit message"
              value={commitMessage}
              onChange={(e) => setCommitMessage(e.target.value)}
            />
            <button
              className="btn primary"
              disabled={!projectId || !commitMessage.trim() || !!busy}
              onClick={() => git("commit")}
            >
              Commit export
            </button>
          </div>
          {repository && (
            <p className="eng-hint">
              {repository.initialized
                ? repository.branch || "Git repository"
                : "Not initialized"}{" "}
              · {(repository.changes || []).length} changed files
            </p>
          )}
          <CodeEditor value={gitOutput} readOnly language="text" height={210} />
        </section>
      )}
      {mode === "queues" && (
        <section>
          <div className="eng-section-title">
            <div>
              <h3>Kafka / RabbitMQ Studio</h3>
              <p>
                Publish, bounded consume, non-destructive peek and replay.
                Credentials remain in the encrypted vault.
              </p>
            </div>
            <span className="eng-runtime">
              Kafka {runtime.kafka ? "ready" : "optional"} · RabbitMQ{" "}
              {runtime.rabbitmq ? "ready" : "optional"}
            </span>
          </div>
          <div className="eng-queue-profile-grid">
            <Field
              label="Profile name"
              field="queueName"
              error={errors.queueName}
              placeholder="Profile name"
              value={queue.name}
              onChange={(e) => setQueue({ ...queue, name: e.target.value })}
            />
            <Field
              label="Broker type"
              field="brokerType"
              description="Select the protocol used by this connection."
            >
              <EngSelect
                ariaLabel="Broker type"
                value={queue.type}
                onChange={(value) =>
                  setQueue({
                    ...queue,
                    type: value,
                    endpoint:
                      value === "kafka" ? "localhost:9092" : "localhost",
                  })
                }
                options={[
                  { value: "kafka", label: "Kafka" },
                  { value: "rabbitmq", label: "RabbitMQ" },
                ]}
              />
            </Field>
            <Field
              label="Broker endpoint"
              field="queueEndpoint"
              error={errors.queueEndpoint}
              placeholder="Broker endpoint"
              value={queue.endpoint}
              onChange={(e) => setQueue({ ...queue, endpoint: e.target.value })}
            />
            <button
              className="btn eng-form-action"
              disabled={!!busy}
              onClick={saveQueue}
            >
              Save profile
            </button>
          </div>
          <div className="eng-queue-actions-grid">
            <Field
              label="Saved profile"
              field="savedProfile"
              description="Connection profile used by the actions below."
            >
              <EngSelect
                ariaLabel="Saved broker profile"
                value={profileId}
                onChange={setProfileId}
                placeholder="Select profile…"
                options={queues.map((q) => ({
                  value: q.id,
                  label: `${q.name} · ${q.queue_type}`,
                }))}
              />
            </Field>
            <Field
              label="Topic / queue"
              field="destination"
              error={errors.destination}
              placeholder="Topic / queue"
              value={destination}
              onChange={(e) => setDestination(e.target.value)}
            />
            <Field
              label="Consumer group"
              field="consumerGroup"
              placeholder="Consumer group"
              value={groupId}
              onChange={(e) => setGroupId(e.target.value)}
            />
            <div className="eng-queue-buttons eng-form-action">
              <button
                className="btn primary"
                disabled={!profileId || !destination.trim() || !!busy}
                onClick={publish}
              >
                Publish
              </button>
              <button
                className="btn"
                disabled={!profileId || !destination.trim() || !!busy}
                onClick={() => consume(false)}
              >
                Peek
              </button>
              <button
                className="btn"
                disabled={!profileId || !destination.trim() || !!busy}
                onClick={() => consume(true)}
              >
                Consume + commit
              </button>
            </div>
          </div>
          <CodeEditor value={payload} onChange={setPayload} height={170} />
          {messages.length > 0 && (
            <details open>
              <summary>{messages.length} consumed message(s)</summary>
              <CodeEditor
                value={JSON.stringify(messages, null, 2)}
                readOnly
                height={220}
              />
            </details>
          )}
          <div className="eng-list">
            {events.slice(0, 15).map((event) => (
              <article key={event.id} data-tone={statusTone(event.error ? "error" : event.status)}>
                <Network />
                <div>
                  <b>
                    {event.direction} · {event.destination} <StatusBadge value={event.error ? "error" : event.status} label={String(event.status || (event.error ? "error" : ""))} />
                  </b>
                  <span>
                    {event.created_at}
                    {event.error ? ` · ${event.error}` : ""}
                  </span>
                </div>
                <button
                  className="btn"
                  disabled={!!busy}
                  onClick={() => replay(event.id)}
                >
                  Replay
                </button>
              </article>
            ))}
          </div>
        </section>
      )}
      {mode === "network" && (
        <section>
          <div className="eng-section-title">
            <div>
              <h3>Network & certificate diagnostics</h3>
              <p>
                Resolve DNS, establish a TCP/TLS connection and inspect the
                negotiated protocol and certificate lifetime.
              </p>
            </div>
          </div>
          <div className="eng-stack">
            <Field
              label="Target URL"
              field="networkUrl"
              error={errors.url}
              value={network.url}
              onChange={(e) => setNetwork({ ...network, url: e.target.value })}
            />
            <div className="eng-columns">
              <Field
                label="Custom CA path (optional)"
                field="customCaPath"
                value={network.customCaPath}
                onChange={(e) =>
                  setNetwork({ ...network, customCaPath: e.target.value })
                }
              />
              <Field
                label="Client certificate path (optional)"
                field="clientCertPath"
                value={network.clientCertPath}
                onChange={(e) =>
                  setNetwork({ ...network, clientCertPath: e.target.value })
                }
              />
              <Field
                label="Client key path (optional)"
                field="clientKeyPath"
                value={network.clientKeyPath}
                onChange={(e) =>
                  setNetwork({ ...network, clientKeyPath: e.target.value })
                }
              />
            </div>
            <button
              className="btn primary"
              disabled={!!busy}
              onClick={diagnose}
            >
              Run diagnostics
            </button>
            {networkResult && (
              <CodeEditor value={networkResult} readOnly height={280} />
            )}
          </div>
        </section>
      )}
    </div>
  );
}

