/* Engineering Center — AuthPanel (V69: split out of EngineeringCenter.tsx). */
import { Cookie, ShieldCheck } from "lucide-react";
import { useEffect, useState } from "react";
import { type Json, type FieldErrors, ApiError, api, message, validHttpUrl, SafeInput, Field, EngSelect, CodeEditor, uiPrompt } from "./shared";

export function AuthPanel() {
  const [oauth, setOauth] = useState({
    authorizationUrl: "",
    clientId: "",
    redirectUri: "",
    scope: "",
  });
  const [pkce, setPkce] = useState<Json | null>(null);
  const [token, setToken] = useState({
    tokenUrl: "",
    grantType: "authorization_code",
    code: "",
    clientSecret: "",
    refreshToken: "",
  });
  const [tokenResult, setTokenResult] = useState("");
  const [cookies, setCookies] = useState<Json[]>([]);
  const [cookie, setCookie] = useState({
    domain: "",
    path: "/",
    name: "",
    value: "",
  });
  const [secrets, setSecrets] = useState<Json[]>([]);
  const [secret, setSecret] = useState({ name: "", value: "" });
  const [errors, setErrors] = useState<FieldErrors>({});
  const [failure, setFailure] = useState("");
  const [busy, setBusy] = useState("");
  const load = async () => {
    try {
      setCookies((await api("/api/cookies")).cookies || []);
      setSecrets((await api("/api/secrets")).secrets || []);
    } catch (e) {
      setFailure(message(e));
    }
  };
  useEffect(() => {
    void load();
  }, []);
  const run = async (key: string, fn: () => Promise<void>) => {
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
  const fail = (invalid: FieldErrors) => {
    setErrors(invalid);
    throw new Error("Please correct the highlighted fields.");
  };
  const generate = () =>
    run("pkce", async () => {
      const invalid: FieldErrors = {};
      if (!validHttpUrl(oauth.authorizationUrl))
        invalid.authorizationUrl = "Enter a valid HTTP or HTTPS URL.";
      if (!oauth.clientId.trim()) invalid.clientId = "Client ID is required.";
      if (!validHttpUrl(oauth.redirectUri))
        invalid.redirectUri = "Enter a valid callback URL.";
      if (Object.keys(invalid).length) fail(invalid);
      setPkce(await api("/api/oauth/pkce", oauth));
    });
  const exchange = () =>
    run("token", async () => {
      const invalid: FieldErrors = {};
      if (!validHttpUrl(token.tokenUrl))
        invalid.tokenUrl = "Enter a valid HTTP or HTTPS URL.";
      if (!oauth.clientId.trim()) invalid.clientId = "Client ID is required.";
      if (token.grantType === "authorization_code" && !token.code.trim())
        invalid.code = "Authorization code is required.";
      if (token.grantType === "refresh_token" && !token.refreshToken.trim())
        invalid.refreshToken = "Refresh token is required.";
      if (Object.keys(invalid).length) fail(invalid);
      const d = await api("/api/oauth/token", {
        ...oauth,
        ...token,
        codeVerifier: pkce?.verifier,
      });
      setTokenResult(JSON.stringify(d.token, null, 2));
    });
  const saveCookie = () =>
    run("cookie", async () => {
      const invalid: FieldErrors = {};
      if (!cookie.domain.trim()) invalid.domain = "Domain is required.";
      if (!cookie.name.trim()) invalid.name = "Cookie name is required.";
      if (Object.keys(invalid).length) fail(invalid);
      await api("/api/cookies", cookie);
      setCookie({ domain: "", path: "/", name: "", value: "" });
      await load();
    });
  const saveSecret = () =>
    run("secret", async () => {
      const invalid: FieldErrors = {};
      if (!secret.name.trim()) invalid.secretName = "Secret name is required.";
      if (!secret.value) invalid.secretValue = "Secret value is required.";
      if (Object.keys(invalid).length) fail(invalid);
      await api("/api/secrets", secret);
      setSecret({ name: "", value: "" });
      await load();
    });
  return (
    <form
      className="eng-columns"
      autoComplete="off"
      onSubmit={(e) => e.preventDefault()}
    >
      <input
        className="eng-autofill-decoy"
        name="username"
        autoComplete="username"
      />
      <input
        className="eng-autofill-decoy"
        name="password"
        type="password"
        autoComplete="new-password"
      />
      <section data-eng-feature="oauth-pkce">
        <h3>OAuth 2.0 · PKCE</h3>
        <Field
          label="Authorization URL"
          field="authorizationUrl"
          error={errors.authorizationUrl}
          value={oauth.authorizationUrl}
          placeholder="https://identity.example.com/authorize"
          onChange={(e) =>
            setOauth({ ...oauth, authorizationUrl: e.target.value })
          }
        />
        <Field
          label="Client ID"
          field="clientId"
          error={errors.clientId}
          value={oauth.clientId}
          onChange={(e) => setOauth({ ...oauth, clientId: e.target.value })}
        />
        <Field
          label="Redirect URI"
          field="redirectUri"
          error={errors.redirectUri}
          value={oauth.redirectUri}
          placeholder="http://127.0.0.1:8765/callback"
          onChange={(e) => setOauth({ ...oauth, redirectUri: e.target.value })}
        />
        <Field
          label="Scope"
          field="scope"
          value={oauth.scope}
          onChange={(e) => setOauth({ ...oauth, scope: e.target.value })}
        />
        <button
          type="button"
          className="btn primary"
          disabled={busy === "pkce"}
          onClick={generate}
        >
          {busy === "pkce" ? "Generating…" : "Generate authorization URL"}
        </button>
        {pkce && (
          <>
            <Field label="Authorization URL" field="generatedAuthorizationUrl">
              <textarea readOnly value={pkce.authorizationUrl} />
            </Field>
            <Field
              label="Code verifier"
              field="codeVerifier"
              value={pkce.verifier}
              readOnly
            />
          </>
        )}
        <h3>Token exchange / refresh</h3>
        <Field
          label="Token URL"
          field="tokenUrl"
          error={errors.tokenUrl}
          value={token.tokenUrl}
          placeholder="https://identity.example.com/token"
          onChange={(e) => setToken({ ...token, tokenUrl: e.target.value })}
        />
        <Field label="Grant type" field="grantType">
          <EngSelect
            ariaLabel="Grant type"
            value={token.grantType}
            onChange={(value) => setToken({ ...token, grantType: value })}
            options={[
              { value: "authorization_code", label: "authorization_code" },
              { value: "client_credentials", label: "client_credentials" },
              { value: "refresh_token", label: "refresh_token" },
            ]}
          />
        </Field>
        {token.grantType === "authorization_code" && (
          <Field
            label="Authorization code"
            field="code"
            error={errors.code}
            value={token.code}
            onChange={(e) => setToken({ ...token, code: e.target.value })}
          />
        )}
        <Field
          label="Client secret"
          field="clientSecret"
          error={errors.clientSecret}
          type="password"
          value={token.clientSecret}
          onChange={(e) => setToken({ ...token, clientSecret: e.target.value })}
        />
        {token.grantType === "refresh_token" && (
          <Field
            label="Refresh token"
            field="refreshToken"
            error={errors.refreshToken}
            type="password"
            value={token.refreshToken}
            onChange={(e) =>
              setToken({ ...token, refreshToken: e.target.value })
            }
          />
        )}
        <button
          type="button"
          className="btn"
          disabled={busy === "token"}
          onClick={exchange}
        >
          Exchange token
        </button>
        {tokenResult && (
          <CodeEditor value={tokenResult} readOnly height={150} />
        )}
      </section>
      <section data-eng-feature="cookie-jar">
        <h3>Cookie Jar</h3>
        <div className="eng-cookie-form">
          <SafeInput
            field="domain"
            error={errors.domain}
            aria-label="domain"
            placeholder="domain"
            value={cookie.domain}
            onChange={(e) => setCookie({ ...cookie, domain: e.target.value })}
          />
          <SafeInput
            field="path"
            aria-label="path"
            placeholder="path"
            value={cookie.path}
            onChange={(e) => setCookie({ ...cookie, path: e.target.value })}
          />
          <SafeInput
            field="name"
            error={errors.name}
            aria-label="name"
            placeholder="name"
            value={cookie.name}
            onChange={(e) => setCookie({ ...cookie, name: e.target.value })}
          />
          <SafeInput
            field="cookieValue"
            aria-label="value"
            placeholder="value"
            value={cookie.value}
            onChange={(e) => setCookie({ ...cookie, value: e.target.value })}
          />
          <button
            type="button"
            className="btn"
            disabled={busy === "cookie"}
            onClick={saveCookie}
          >
            Save cookie
          </button>
        </div>
        <div className="eng-list">
          {cookies.map((c) => (
            <article key={c.id}>
              <Cookie />
              <div>
                <b>{c.name}</b>
                <span>
                  {c.domain}
                  {c.path} · {c.value}
                </span>
              </div>
              <button
                type="button"
                aria-label={`Delete ${c.name}`}
                onClick={() =>
                  run("delete-cookie", async () => {
                    await api("/api/cookies", { delete: c.id });
                    await load();
                  })
                }
              >
                ×
              </button>
            </article>
          ))}
        </div>
        <h3>Encrypted Secrets Vault</h3>
        <div className="eng-inline">
          <SafeInput
            field="secretName"
            error={errors.secretName}
            placeholder="Secret name"
            value={secret.name}
            onChange={(e) => setSecret({ ...secret, name: e.target.value })}
          />
          <SafeInput
            field="secretValue"
            error={errors.secretValue}
            type="password"
            placeholder="Secret value"
            value={secret.value}
            onChange={(e) => setSecret({ ...secret, value: e.target.value })}
          />
          <button
            type="button"
            className="btn"
            disabled={busy === "secret"}
            onClick={saveSecret}
          >
            Save
          </button>
        </div>
        <div className="eng-list">
          {secrets.map((s) => (
            <article key={s.id}>
              <ShieldCheck />
              <div>
                <b>{s.name}</b>
                <span>Encrypted at rest · {s.updated_at}</span>
              </div>
              <button
                type="button"
                onClick={() =>
                  run("reveal", async () => {
                    const d = await api("/api/secrets", { reveal: s.id });
                    // V103: shown in a themed dialog, selected for copying; OK copies it
                    const shown = await uiPrompt({ title: `Secret: ${s.name}`, message: "Select and copy the value, or press Copy.", value: String(d.value ?? ""), ok: "Copy", cancel: "Close" });
                    if (shown !== null) { try { await navigator.clipboard.writeText(String(d.value ?? "")); } catch { /* clipboard blocked */ } }
                  })
                }
              >
                ◉
              </button>
              <button
                type="button"
                onClick={() =>
                  run("delete-secret", async () => {
                    await api("/api/secrets", { delete: s.id });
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
      {failure && (
        <p className="eng-error" role="alert">
          {failure}
        </p>
      )}
    </form>
  );
}

