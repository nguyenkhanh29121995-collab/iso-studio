// Character-level diff for "what exactly changed in this value" (Compare responses, Compare versions).
// Pure; unit-tested in tests/js/textDiff.test.mjs.
//
// 1. strip the common prefix/suffix (most edits are local, so the expensive part is usually tiny);
// 2. LCS on characters when the middle is small enough, otherwise LCS on word/punctuation tokens,
//    otherwise "replace the middle";
// 3. clean-up: tiny equal islands between edits are folded into the edit (no confetti), and when the
//    two values share almost nothing the whole value is shown as replaced.

const MAX_CELLS = 250000;

function lcsDiff(a, b, eq) {
  const n = a.length, m = b.length;
  const dp = new Uint32Array((n + 1) * (m + 1));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      dp[i * (m + 1) + j] = eq(a[i], b[j]) ? dp[(i + 1) * (m + 1) + j + 1] + 1
        : Math.max(dp[(i + 1) * (m + 1) + j], dp[i * (m + 1) + j + 1]);
    }
  }
  const out = []; let i = 0, j = 0;
  const push = (t, s) => { const last = out[out.length - 1]; if (last && last.t === t) last.s += s; else out.push({ t, s }); };
  while (i < n && j < m) {
    if (eq(a[i], b[j])) { push('=', a[i]); i++; j++; }
    else if (dp[(i + 1) * (m + 1) + j] >= dp[i * (m + 1) + j + 1]) { push('-', a[i]); i++; }
    else { push('+', b[j]); j++; }
  }
  while (i < n) push('-', a[i++]);
  while (j < m) push('+', b[j++]);
  return out;
}

const tokens = s => s.match(/\w+|\s+|[^\w\s]/g) || [];

function normalise(segs) {
  // merge neighbours, then put every deletion before the insertion of the same edit
  const merged = [];
  for (const s of segs) {
    if (!s.s) continue;
    const last = merged[merged.length - 1];
    if (last && last.t === s.t) last.s += s.s; else merged.push({ ...s });
  }
  const out = [];
  for (let i = 0; i < merged.length; i++) {
    if (merged[i].t === '=') { out.push(merged[i]); continue; }
    let del = '', ins = '';
    while (i < merged.length && merged[i].t !== '=') { if (merged[i].t === '-') del += merged[i].s; else ins += merged[i].s; i++; }
    i--;
    if (del) out.push({ t: '-', s: del });
    if (ins) out.push({ t: '+', s: ins });
  }
  return out;
}

function absorbIslands(segs) {
  // "abcXdef" vs "abcYdeZ": an equal run of 1–2 chars wedged between edits reads as noise
  let changed = true, cur = segs;
  while (changed) {
    changed = false;
    const out = [];
    for (let i = 0; i < cur.length; i++) {
      const s = cur[i];
      if (s.t === '=' && s.s.length <= 2 && i > 0 && i < cur.length - 1 && cur[i - 1].t !== '=' && cur[i + 1].t !== '=') {
        out.push({ t: '-', s: s.s }, { t: '+', s: s.s }); changed = true;
      } else out.push(s);
    }
    cur = normalise(out);
  }
  return cur;
}

export function diffChars(before, after) {
  const a = String(before ?? ''), b = String(after ?? '');
  if (a === b) return a ? [{ t: '=', s: a }] : [];
  let p = 0;
  while (p < a.length && p < b.length && a[p] === b[p]) p++;
  let q = 0;
  while (q < a.length - p && q < b.length - p && a[a.length - 1 - q] === b[b.length - 1 - q]) q++;
  const am = a.slice(p, a.length - q), bm = b.slice(p, b.length - q);
  let mid;
  if (!am || !bm) mid = [{ t: '-', s: am }, { t: '+', s: bm }];
  else if (am.length * bm.length <= MAX_CELLS) mid = lcsDiff([...am], [...bm], (x, y) => x === y);
  else {
    const ta = tokens(am), tb = tokens(bm);
    mid = ta.length * tb.length <= MAX_CELLS ? lcsDiff(ta, tb, (x, y) => x === y) : [{ t: '-', s: am }, { t: '+', s: bm }];
  }
  let segs = normalise([{ t: '=', s: a.slice(0, p) }, ...mid, { t: '=', s: a.slice(a.length - q) }]);
  segs = absorbIslands(segs);
  const same = segs.filter(s => s.t === '=').reduce((n, s) => n + s.s.length, 0);
  if (same < Math.max(a.length, b.length) * 0.25 && Math.min(a.length, b.length) > 0) {
    return normalise([{ t: '-', s: a }, { t: '+', s: b }]);      // mostly different: show as replaced
  }
  return segs;
}

/** HTML for one side. side 'before' shows = and − (marked), 'after' shows = and + (marked).
 *  Long unchanged stretches collapse to "…" with `context` characters kept around each change. */
export function renderDiffSide(segs, side, escape, { context = 40, collapseOver = 200 } = {}) {
  const keep = side === 'before' ? '-' : '+';
  const visible = segs.filter(s => s.t === '=' || s.t === keep);
  const total = visible.reduce((n, s) => n + s.s.length, 0);
  const collapse = total > collapseOver;
  return visible.map((s, i) => {
    if (s.t !== '=') return `<span class="${side === 'before' ? 'cd-del' : 'cd-ins'}">${escape(s.s)}</span>`;
    if (!collapse || s.s.length <= context * 2 + 12) return escape(s.s);
    const first = i === 0, last = i === visible.length - 1;
    const head = first ? '' : s.s.slice(0, context), tail = last ? '' : s.s.slice(s.s.length - context);
    const hidden = s.s.length - head.length - tail.length;
    return `${escape(head)}<span class="cd-gap" title="${hidden} unchanged characters">…</span>${escape(tail)}`;
  }).join('');
}

/** Pair consecutive removed/added lines of a line diff so each pair can get character highlights. */
export function pairLines(lines) {
  const out = [];
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].type !== '-') { out.push({ line: lines[i] }); continue; }
    const dels = []; while (i < lines.length && lines[i].type === '-') dels.push(lines[i++]);
    const adds = []; while (i < lines.length && lines[i].type === '+') adds.push(lines[i++]);
    i--;
    dels.forEach((d, k) => out.push({ line: d, partner: adds[k] ? adds[k].text : null }));
    adds.forEach((a, k) => out.push({ line: a, partner: dels[k] ? dels[k].text : null }));
  }
  return out;
}
