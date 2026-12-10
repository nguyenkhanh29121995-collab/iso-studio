// Engineering Center status → tone mapping. Pure TypeScript with erasable syntax only, so Node can run it
// directly in the unit tests (tests/js/statusTone.test.mjs) and Vite bundles it as usual.
export type Tone = "ok" | "error" | "warn" | "running" | "neutral";
const OK = /^(ok|completed?|success(ful)?|succeeded|passed?|healthy|done|after|resolved|matched|active|online|open|connected|delivered|published|consumed|acked|sent|up|ready)$/;
const ERR = /^(error|errored|fail(ed|ure)?|fatal|stopped|rejected|interrupted|crashed|timeout|timed[- ]?out|down|offline|refused|denied|invalid|nacked|dead[- ]?letter)$/;
const WARN = /^(warn(ing)?|paused|before|pending|queued|retry(ing)?|reconnecting|partial|no-routes|skipped|ignored|invited|deprecated|degraded|slow|stale)$/;
const RUN = /^(running|connecting|in[- ]?progress|started|starting|scanning|waiting|processing)$/;

export function statusTone(value: unknown): Tone {
  if (value === null || value === undefined || value === "") return "neutral";
  const n = typeof value === "number" ? value : /^\d{1,3}$/.test(String(value).trim()) ? Number(value) : NaN;
  if (!Number.isNaN(n)) return n === 0 ? "error" : n < 400 ? "ok" : "error";
  const s = String(value).trim().toLowerCase().replace(/^severity-/, "");
  if (OK.test(s)) return "ok";
  if (ERR.test(s)) return "error";
  if (WARN.test(s)) return "warn";
  if (RUN.test(s)) return "running";
  return "neutral";
}

