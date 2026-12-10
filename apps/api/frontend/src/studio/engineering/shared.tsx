/* Engineering Center — helpers shared by its panels (V69: split out of EngineeringCenter.tsx). */
import Editor from "@monaco-editor/react";
import { Cookie } from "lucide-react";
import { type InputHTMLAttributes, useEffect, useState } from "react";
import { useMonacoTheme } from "../editorTheme";
import { CSelect, type SelectOption } from "../engineering/controls";

export type Json = Record<string, any>;

/* V103: themed, non-blocking dialogs (frontend/public/aew-dialog.js) instead of window.confirm / prompt. */
type DialogOpts = { title?: string; message?: string; html?: string; ok?: string; cancel?: string; danger?: boolean; value?: string; placeholder?: string; multiline?: boolean };
type AEWDialogApi = { confirm(o: DialogOpts): Promise<boolean>; prompt(o: DialogOpts): Promise<string | null>; alert(o: DialogOpts): Promise<void> };
const dialogApi = (): AEWDialogApi | undefined => (window as unknown as { AEWDialog?: AEWDialogApi }).AEWDialog;
export const uiConfirm = (o: DialogOpts): Promise<boolean> => {
  const d = dialogApi();
  return d ? d.confirm(o) : Promise.resolve(window.confirm([o.title, o.message].filter(Boolean).join("\n\n")));
};
export const uiPrompt = (o: DialogOpts): Promise<string | null> => {
  const d = dialogApi();
  return d ? d.prompt(o) : Promise.resolve(window.prompt(o.title || o.message || "", o.value || ""));
};
export type FieldErrors = Record<string, string>;
export const inputDescriptions: Record<string, string> = {
  projectName: "A recognizable name for this local service.",
  rootPath:
    "Absolute folder path visible to the desktop engine or Python server.",
  collectionName:
    "Name used for the generated collection and smart-sync preview.",
  lineageVariable: "Leave empty to inspect every variable in the workspace.",
  debugWorkflowId: "Workflow that owns the breakpoint.",
  debugRunId: "Recorded workflow run to inspect or resume.",
  debugNodeId: "Node used for a breakpoint, replay or resume action.",
  latencySamples:
    "Comma, space or line-separated response times in milliseconds.",
  commitMessage: "Message stored with the exported workspace commit.",
  queueName: "Local name for this broker connection profile.",
  queueEndpoint: "Kafka bootstrap server or RabbitMQ host.",
  destination: "Kafka topic or RabbitMQ queue.",
  consumerGroup: "Consumer group used to track committed offsets.",
  networkUrl:
    "HTTPS endpoint used for DNS, TCP, TLS and certificate diagnostics.",
  customCaPath: "Local PEM file used to trust a private certificate authority.",
  clientCertPath: "Local client certificate used for mutual TLS.",
  clientKeyPath: "Private key paired with the client certificate.",
  authorizationUrl: "Identity-provider endpoint where authorization begins.",
  clientId: "Public application identifier issued by the identity provider.",
  redirectUri: "Callback URL registered for this OAuth client.",
  scope: "Space-separated permissions requested from the provider.",
  tokenUrl: "Identity-provider endpoint used to exchange or refresh tokens.",
  code: "One-time authorization code returned to the callback.",
  clientSecret: "Confidential OAuth credential; it is never autocompleted.",
  refreshToken: "Token used to obtain a new access token.",
  domain: "Cookie host scope, for example api.example.com.",
  path: "Cookie URL path scope, usually /.",
  name: "Cookie name sent in the Cookie header.",
  cookieValue: "Cookie value stored for matching requests.",
  secretName: "Reference name used by environments and requests.",
  secretValue: "Encrypted value stored in the local vault.",
  protocolEndpoint: "HTTP, WebSocket or SSE endpoint to connect to.",
  socketMessage: "Text payload sent over the active WebSocket.",
  username: "Existing account to invite to this workspace.",
  resourceId: "Exact collection, environment or workflow identifier.",
  comment: "Review note visible to workspace collaborators.",
};

export class ApiError extends Error {
  status: number;
  fields: FieldErrors;
  constructor(message: string, status = 0, fields: FieldErrors = {}) {
    super(message);
    this.status = status;
    this.fields = fields;
  }
}
export async function api(path: string, body?: unknown) {
  const response = await fetch(
    path,
    body === undefined
      ? undefined
      : {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        },
  );
  const payload = await response
    .json()
    .catch(() => ({ ok: false, error: `HTTP ${response.status}` }));
  if (!response.ok || payload.ok === false)
    throw new ApiError(
      payload.error || `HTTP ${response.status}`,
      response.status,
      payload.fields || {},
    );
  return payload;
}
export const message = (error: unknown) =>
  error instanceof Error ? error.message : String(error);
/** V68: what the error bar shows for an unhandled promise rejection while the Engineering Center is
 *  open — or null to leave it alone. It used to show every rejection of the whole app, raw: a script
 *  that failed to load (Monaco from the CDN while offline) appeared as "[object Event]". */
export function rejectionMessage(reason: unknown): string | null {
  if (typeof Event !== "undefined" && reason instanceof Event) {
    const t = (reason.target || {}) as { src?: string; href?: string };
    const src = String(t.src || t.href || "");
    if (/monaco/i.test(src)) return "The code editor could not be loaded (no internet?) — code fields use plain text until it can.";
    return src ? `A component could not be loaded (${src.split("/").slice(-2).join("/")}).` : null;
  }
  const stack = String((reason as { stack?: string } | null)?.stack || "");
  if (stack && !/EngineeringCenter|engineering|studio/i.test(stack)) return null; // another part of the app
  return message(reason);
}
export function validHttpUrl(value: string) {
  try {
    return ["http:", "https:"].includes(new URL(value).protocol);
  } catch {
    return false;
  }
}

export type SafeInputProps = InputHTMLAttributes<HTMLInputElement> & {
  field: string;
  error?: string;
  description?: string;
};
export function SafeInput({
  field,
  error,
  description,
  type = "text",
  ...props
}: SafeInputProps) {
  const errorId = `eng-error-${field}`,
    descriptionId = `eng-description-${field}`,
    helper = description ?? inputDescriptions[field];
  const describedBy =
    [helper && descriptionId, error && errorId].filter(Boolean).join(" ") ||
    undefined;
  return (
    <div className="eng-control">
      <input
        {...props}
        type={type}
        name={`eng_${field}_value`}
        autoComplete={type === "password" ? "new-password" : "off"}
        autoCorrect="off"
        autoCapitalize="none"
        spellCheck={false}
        aria-invalid={!!error}
        aria-describedby={describedBy}
        data-lpignore="true"
        data-1p-ignore="true"
      />
      {helper && (
        <small id={descriptionId} className="eng-field-description">
          {helper}
        </small>
      )}
      {error && (
        <small id={errorId} className="eng-field-error">
          {error}
        </small>
      )}
    </div>
  );
}
export function Field({
  label,
  field,
  error,
  description,
  children,
  ...props
}: {
  label: string;
  field: string;
  error?: string;
  description?: string;
  children?: React.ReactNode;
} & Omit<SafeInputProps, "field" | "error" | "description">) {
  const helper = description ?? inputDescriptions[field];
  return (
    <label>
      <span className="eng-field-label">{label}</span>
      {children ? (
        <>
          {children}
          {helper && <small className="eng-field-description">{helper}</small>}
        </>
      ) : (
        <SafeInput
          field={field}
          error={error}
          description={helper}
          {...props}
        />
      )}
    </label>
  );
}
/* EngSelect is the app's own dropdown (.cselect markup) — see engineering/controls.tsx. */
export function EngSelect(props: {
  value: string;
  onChange: (value: string) => void;
  options: SelectOption[];
  ariaLabel: string;
  placeholder?: string;
  disabled?: boolean;
}) {
  return <CSelect {...props} />;
}
export function CodeEditor({
  value,
  onChange,
  language = "json",
  readOnly = false,
  height = 210,
  resizable = false,
}: {
  value: string;
  onChange?: (v: string) => void;
  language?: string;
  readOnly?: boolean;
  height?: number;
  resizable?: boolean;
}) {
  // Follow the app theme and its real surface colour, including live switches.
  const theme = useMonacoTheme();
  // Monaco is loaded from a CDN. When it cannot load (offline, blocked CDN),
  // ui-fixes.js raises `aew:monaco-offline` and we fall back to a textarea.
  const [monacoOffline, setMonacoOffline] = useState(
    () => !!(window as { __AEW_MONACO_OFFLINE__?: boolean }).__AEW_MONACO_OFFLINE__,
  );
  useEffect(() => {
    const onOffline = () => setMonacoOffline(true);
    window.addEventListener("aew:monaco-offline", onOffline);
    return () => window.removeEventListener("aew:monaco-offline", onOffline);
  }, []);
  if (monacoOffline) {
    return (
      <div
        className={`eng-editor eng-editor-offline ${resizable ? "eng-editor-resizable" : ""}`}
        style={resizable ? { height } : undefined}
      >
        <textarea
          className="eng-editor-fallback"
          value={value}
          readOnly={readOnly}
          spellCheck={false}
          aria-label={`${language} editor`}
          style={{ height: resizable ? "100%" : height }}
          onChange={(event) => onChange?.(event.target.value)}
        />
      </div>
    );
  }
  return (
    <div
      className={`eng-editor ${resizable ? "eng-editor-resizable" : ""}`}
      style={resizable ? { height } : undefined}
    >
      <Editor
        height={resizable ? "100%" : height}
        theme={theme}
        language={language}
        value={value}
        onChange={(v) => onChange?.(v || "")}
        options={{
          readOnly,
          minimap: { enabled: false },
          fontSize: 12,
          lineNumbers: "on",
          wordWrap: "on",
          scrollBeyondLastLine: false,
          automaticLayout: true,
          padding: { top: 10, bottom: 10 },
        }}
      />
    </div>
  );
}


export type OperationView =
  | "health"
  | "traces"
  | "errors"
  | "lineage"
  | "debugger"
  | "profiler"
  | "plugins";
export type IntegrationView = "git" | "queues" | "network";
