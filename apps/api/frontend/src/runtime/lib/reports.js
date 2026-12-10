// Engineering 5 — CI reports from a Runner run, INCLUDING every pm.test result. The server-side export
// (/api/run-export) only knows HTTP status because test scripts are evaluated in the browser; these
// builders take the Run Results items after their tests were computed (item.results).
// Pure; unit-tested in tests/js/reports.test.mjs.

const xml = s => String(s == null ? '' : s).replace(/[<>&"']/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' })[c])
  // XML 1.0 forbids most control characters; a response body can contain anything.
  .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
const httpOk = it => !it.error && Number(it.status) >= 200 && Number(it.status) < 400;

/** One <testsuite> per iteration, one <testcase> per pm.test (or per request when it has no tests). */
export function runToJUnit(name, items, meta = {}) {
  const byIter = new Map();
  (items || []).forEach(it => { const k = Number(it.iteration || 1); if (!byIter.has(k)) byIter.set(k, []); byIter.get(k).push(it); });
  let total = 0, failures = 0, errors = 0, time = 0;
  const suites = [...byIter.entries()].sort((a, b) => a[0] - b[0]).map(([iter, list]) => {
    let sTotal = 0, sFail = 0, sErr = 0, sTime = 0;
    const cases = list.map(it => {
      const cls = xml(`${name}.${it.name || it.url || 'request'}`);
      const secs = Math.max(0, Number(it.time || 0)) / 1000; sTime += secs;
      const results = Array.isArray(it.results) ? it.results : [];
      const req = `${it.method || ''} ${it.url || ''}`.trim();
      if (!httpOk(it) && (it.error || !results.length)) {
        sTotal++; sErr++;
        return `<testcase classname="${cls}" name="${xml(it.name || req)}" time="${secs.toFixed(3)}"><error message="${xml(it.error || 'HTTP ' + it.status)}">${xml(req)}</error></testcase>`;
      }
      if (!results.length) { sTotal++; return `<testcase classname="${cls}" name="${xml(`HTTP ${it.status}`)}" time="${secs.toFixed(3)}"/>`; }
      return results.map((r, i) => {
        sTotal++;
        const t = i === 0 ? secs.toFixed(3) : '0.000';
        if (r.ok) return `<testcase classname="${cls}" name="${xml(r.name)}" time="${t}"/>`;
        sFail++;
        return `<testcase classname="${cls}" name="${xml(r.name)}" time="${t}"><failure message="${xml(r.msg || r.error || 'failed')}">${xml(req)}</failure></testcase>`;
      }).join('');
    }).join('');
    total += sTotal; failures += sFail; errors += sErr; time += sTime;
    return `<testsuite name="${xml(name)}${byIter.size > 1 ? ` · iteration ${iter}` : ''}" tests="${sTotal}" failures="${sFail}" errors="${sErr}" time="${sTime.toFixed(3)}"${meta.timestamp ? ` timestamp="${xml(meta.timestamp)}"` : ''}>${cases}</testsuite>`;
  });
  return `<?xml version="1.0" encoding="UTF-8"?>\n<testsuites name="${xml(name)}" tests="${total}" failures="${failures}" errors="${errors}" time="${time.toFixed(3)}">${suites.join('')}</testsuites>\n`;
}

export function runSummary(items) {
  let requests = 0, httpFail = 0, tests = 0, testFail = 0;
  (items || []).forEach(it => {
    requests++; if (!httpOk(it)) httpFail++;
    (it.results || []).forEach(r => { tests++; if (!r.ok) testFail++; });
  });
  return { requests, httpFail, tests, testFail, passed: httpFail === 0 && testFail === 0 };
}

/** Self-contained HTML report (no external assets) for attaching to CI or sharing. */
export function runToHtml(name, items, meta = {}) {
  const s = runSummary(items);
  const rows = (items || []).map(it => {
    const res = (it.results || []).map(r => `<li class="${r.ok ? 'ok' : 'bad'}">${r.ok ? '✓' : '✗'} ${xml(r.name)}${r.ok ? '' : ` — <i>${xml(r.msg || '')}</i>`}</li>`).join('');
    return `<tr class="${httpOk(it) && (it.results || []).every(r => r.ok) ? 'ok' : 'bad'}"><td>${xml(it.iteration || 1)}</td><td>${xml(it.name)}</td>
      <td><code>${xml(it.method)}</code> ${xml(it.url)}</td><td>${xml(it.status || 'ERR')}</td><td>${xml(it.time || 0)} ms</td>
      <td>${it.error ? `<b>${xml(it.error)}</b>` : ''}<ul>${res}</ul></td></tr>`;
  }).join('');
  return `<!doctype html><meta charset="utf-8"><title>${xml(name)} — run report</title>
<style>body{font:14px system-ui,sans-serif;margin:28px;color:#1b2230}h1{font-size:20px}.sum span{display:inline-block;margin-right:18px}
table{border-collapse:collapse;width:100%;margin-top:14px}td,th{border-bottom:1px solid #e5e7eb;padding:6px 8px;text-align:left;vertical-align:top;font-size:13px}
tr.bad td:first-child{border-left:3px solid #dc2626}tr.ok td:first-child{border-left:3px solid #16a34a}ul{margin:0;padding-left:16px}li.bad{color:#b91c1c}li.ok{color:#166534}code{font-size:12px}</style>
<h1>${xml(name)} ${s.passed ? '✓ passed' : '✗ failed'}</h1>
<div class="sum"><span>${s.requests} requests</span><span>${s.httpFail} HTTP failures</span><span>${s.tests - s.testFail}/${s.tests} tests passed</span>${meta.timestamp ? `<span>${xml(meta.timestamp)}</span>` : ''}</div>
<table><thead><tr><th>#</th><th>Request</th><th>URL</th><th>Status</th><th>Time</th><th>Tests</th></tr></thead><tbody>${rows}</tbody></table>`;
}
