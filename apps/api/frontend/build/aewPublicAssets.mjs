/* V95 build pipeline, restored in the Iso Studio monorepo.
 *
 * This file used to live only on the build machine: the repository-wide `build/` rule in .gitignore also
 * matched frontend/build/, so a fresh clone could not run `npm run build`. The rule is now `/build/`.
 *
 * What it does (the contract the Python side and tests/check_v95_build_pipeline.py rely on):
 *  - every classic helper script in index.html (`src="/file.js"`) gets `?v=<sha256(file)[:10]>`, so a
 *    browser never keeps an old copy after a release;
 *  - frontend-dist/aew-build.json lists each public file with that same key, the Monaco version and
 *    sourceHash() of frontend/src + index.html (frontend_dist_problems() warns when they drift);
 *  - the helper scripts are minified on their way to frontend-dist (esbuild, which Vite already ships), as the
 *    committed builds always were — the ?v= key stays the hash of the source in frontend/public;
 *  - Monaco's AMD build is copied to frontend-dist/monaco/vs so the editors work offline;
 *  - aewPreloadRuntime() adds a modulepreload for the lazily imported workspace runtime chunk.
 */
import { createHash } from 'node:crypto';
import { cpSync, existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';

const sha = (buf) => createHash('sha256').update(buf).digest('hex');
export const contentKey = (file) => sha(readFileSync(file)).slice(0, 10);

function walk(dir, out = []) {
  if (!existsSync(dir)) return out;
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full, out); else out.push(full);
  }
  return out;
}

/** Same value as frontend_source_hash() in app/_legacy.py: keep the two in step. */
export function sourceHash(frontendRoot) {
  const root = resolve(frontendRoot);
  const files = walk(join(root, 'src'))
    .map((full) => [relative(root, full).split(sep).join('/'), full])
    .filter(([rel]) => !rel.includes('/__tests__/'));
  if (existsSync(join(root, 'index.html'))) files.push(['index.html', join(root, 'index.html')]);
  files.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
  const h = createHash('sha256');
  for (const [rel, full] of files) {
    const body = readFileSync(full).toString('latin1').replace(/\r\n/g, '\n');
    h.update(rel + '\n' + sha(Buffer.from(body, 'latin1')) + '\n', 'utf8');
  }
  return h.digest('hex').slice(0, 16);
}

/** Adds ?v=<content key> to every `src="/name.js"` that names a file in publicDir. */
export function versionPublicRefs(html, publicDir, onMissing = () => undefined) {
  return html.replace(/(<script\b[^>]*\bsrc=")\/([\w.-]+\.js)(\?v=[^"]*)?(")/g, (all, head, file, _old, tail) => {
    const full = join(publicDir, file);
    if (!existsSync(full)) { onMissing(file); return all; }
    return `${head}/${file}?v=${contentKey(full)}${tail}`;
  });
}

function monacoVersion(root) {
  try { return JSON.parse(readFileSync(join(root, 'node_modules', 'monaco-editor', 'package.json'), 'utf8')).version || null; }
  catch { return null; }
}

export default function aewPublicAssets() {
  let root = process.cwd(), outDir = 'dist', publicDir = 'public';
  return {
    name: 'aew-public-assets',
    apply: 'build',
    configResolved(config) { root = config.root; outDir = resolve(config.root, config.build.outDir); publicDir = config.publicDir || join(config.root, 'public'); },
    transformIndexHtml: {
      order: 'post',
      handler(html) {
        const missing = [];
        const out = versionPublicRefs(html, publicDir, (f) => missing.push(f));
        if (missing.length) this?.warn?.(`index.html names public files that do not exist: ${missing.join(', ')}`);
        return out;
      },
    },
    async closeBundle() {
      for (const full of walk(publicDir)) {
        if (!full.endsWith('.js')) continue;
        const out = join(outDir, relative(publicDir, full));
        const { transform } = await import('esbuild');   // only when building: the hash helper must load without it
        const { code } = await transform(readFileSync(full, 'utf8'), { loader: 'js', minify: true, legalComments: 'none', target: 'es2020' });
        writeFileSync(out, code);
      }
      const publicFiles = {};
      for (const full of walk(publicDir)) publicFiles[relative(publicDir, full).split(sep).join('/')] = contentKey(full);
      const monaco = monacoVersion(root);
      const vs = join(root, 'node_modules', 'monaco-editor', 'min', 'vs');
      if (existsSync(vs)) cpSync(vs, join(outDir, 'monaco', 'vs'), { recursive: true });
      // no build time in here: building the same sources twice gives the same files, so git stays clean
      const manifest = { publicFiles, monaco, sourceHash: sourceHash(root) };
      writeFileSync(join(outDir, 'aew-build.json'), JSON.stringify(manifest, null, 2) + '\n');
    },
  };
}

/** The runtime is a dynamic import (App.tsx); preloading it lets the download start with the entry chunk. */
export function aewPreloadRuntime() {
  return {
    name: 'aew-preload-runtime',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(html, ctx) {
        const chunk = Object.values(ctx.bundle || {}).find((c) => c.type === 'chunk' && /(^|\/)workspaceRuntime-[\w-]+\.js$/.test(c.fileName));
        if (!chunk || html.includes(chunk.fileName)) return html;
        return { html, tags: [{ tag: 'link', attrs: { rel: 'modulepreload', crossorigin: true, href: '/' + chunk.fileName }, injectTo: 'head' }] };
      },
    },
  };
}
