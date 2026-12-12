#!/usr/bin/env node
/* npm run check:architecture — the dependency rule of docs/architecture.md, checked.
 *
 * Every source file of a module belongs to one layer (LAYERS below, first matching pattern wins). An import may
 * only point to a layer its own layer is allowed to use (ALLOW). What already breaks the rule is listed in
 * scripts/architecture-baseline.json, together with a few size counters: those may only go down.
 *
 *   node scripts/check-architecture.mjs           check; fails on a new violation or a counter that grew
 *   node scripts/check-architecture.mjs --write   rewrite the baseline from the code as it is (after fixing
 *                                                 violations, to lock the gain in; never to admit new ones)
 *   node scripts/check-architecture.mjs --report  every violation and counter, grouped by layer pair
 *
 * No dependencies: it runs before anything is installed (scripts/build.mjs, the Docker build). */
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const BASELINE = join(ROOT, 'scripts/architecture-baseline.json');

/* ------------------------------------------------------------------ the rule, per module */
// The same four layers everywhere, inner first; `main` is each module's composition root (it wires everything)
// and `shared` holds what every outer layer may use (translations, small helpers with no layer of their own).
// `legacy` is code that predates the layers: it may use anything, nothing new may use it.
const STANDARD = {
  domain: ['domain'],
  application: ['application', 'domain', 'shared'],
  infrastructure: ['infrastructure', 'application', 'domain', 'shared'],
  interface: ['interface', 'application', 'domain', 'shared'],
  shared: ['shared', 'domain'],
  main: '*',
  legacy: '*',
};

const MODULES = {
  'diagram-app': {
    root: 'apps/diagram/src',
    layers: [
      // the 3D view (render/) and recording it (core/io/video.ts) are presentation, like the components drawn over
      // it; state/ reaches the view only through the Renderer port (state/ports.ts). core/io is otherwise format
      // conversion (draw.io, Visio, SVG, the HTML viewer as text): domain.
      ['interface', ['core/io/video.ts', 'render/**']],
      // pure text merging; kept beside ymodel.ts because the engine has a verbatim copy that a test compares by path
      ['domain', ['collab/textmerge.ts']],
      ['infrastructure', ['collab/**', 'state/cloud/**', 'state/cloud.ts', 'workers/**']],
      ['domain', ['core/**']],
      ['application', ['state/**']],
      ['interface', ['ui/**', 'interaction/**']],
      ['shared', ['i18n*.ts', 'locales/**']],
      ['main', ['main.tsx']],
    ],
  },
  'diagram-engine': {
    root: 'apps/diagram/server/src',
    layers: [
      ['domain', ['domain/**', 'shared/**', 'access.ts', 'settings.ts', 'shapeCatalog.ts', 'shapeDefaults.ts', 'shapeRules.ts',
        'textmerge.ts', 'ymodel.ts', 'chunks.ts', 'sessionSecurity.ts', 'mcp/executor.ts', 'mcp/nodeFactory.ts']],
      // ports (store/types.ts, cache/types.ts) are the application's: adapters implement them
      ['application', ['application/**', 'store/types.ts', 'cache/types.ts', 'mcp/service.ts', 'ops.ts', 'personal.ts', 'studio.ts',
        'backup.ts', 'adminChanges.ts', 'adminMonitor.ts', 'auth.ts', 'totp.ts', 'blobs.ts', 'secrets.ts']],
      ['infrastructure', ['store/**', 'cache/**', 'bus.ts', 'mail.ts', 'ldap.ts', 'oidc.ts', 'saml.ts', 'oauth.ts',
        'ai.ts', 'backupStore.ts', 'events.ts', 'instances.ts', 'migrate.ts']],
      ['interface', ['routes/**', 'app.ts', 'http.ts', 'presence.ts', 'collab.ts']],
      ['main', ['main.ts', 'config.ts', 'compose.ts']],
    ],
  },
  'api-engine': {
    root: 'apps/api/app',
    layers: [
      ['legacy', ['_legacy.py']],
      ['domain', ['domain/**']],
      ['application', ['application/**', 'services/**']],
      ['infrastructure', ['infrastructure/**', 'storage/**']],
      ['interface', ['interface/**', 'server/**']],
      // the feature packages (runner/, flows/, …) are still thin re-exports of _legacy.py: each becomes a
      // vertical slice with its own domain/application files as its code moves out
      ['application', ['ai/**', 'api_client/**', 'db_tools/**', 'docs/**', 'engineering/**', 'flows/**', 'imports/**',
        'knowledge/**', 'mocks/**', 'monitors/**', 'runner/**']],
      ['main', ['__init__.py', 'bootstrap.py', 'runtime.py']],
    ],
  },
  'api-workspace': {
    root: 'apps/api/frontend/src',
    layers: [
      ['legacy', ['runtime/**']],
      ['domain', ['domain/**']],
      ['application', ['application/**']],
      ['infrastructure', ['infrastructure/**', 'desktop/**', 'auth/**']],
      ['interface', ['components/**', 'workspace/**', 'studio/**', 'styles/**', 'App.tsx']],
      ['main', ['main.tsx', 'main.ts', '__tests__/**']],
    ],
  },
  shell: {
    root: 'shell/src',
    layers: [
      ['interface', ['components/**', 'App.tsx']],
      ['infrastructure', ['bridge.ts', 'session.ts', 'api.ts', 'maps.ts', 'updates.ts']],
      ['shared', ['i18n.ts']],
      ['main', ['main.tsx']],
      ['application', ['**']],
    ],
  },
};

/* Counters that may only go down: the size of what is being taken apart, and the patterns being replaced. */
const COUNTERS = {
  'api-engine: lines of _legacy.py': () => lines('apps/api/app/_legacy.py'),
  'api-workspace: lines of runtime/workspaceRuntime.js': () => lines('apps/api/frontend/src/runtime/workspaceRuntime.js'),
  'api-workspace: scripts in public/ (loaded globally by index.html)': () => files('apps/api/frontend/public', /\.js$/).length,
  'api-workspace: public scripts that patch jQuery ajax': () => grepFiles('apps/api/frontend/public', /\.js$/, /ajaxPrefilter|\$\.ajax\s*=|jQuery\.ajax\s*=|\bajaxSend\b|\bajaxComplete\b/),
  'api-workspace: public scripts that watch the page for changes': () => grepFiles('apps/api/frontend/public', /\.js$/, /MutationObserver|AEWDom\.observe|onDomChange/),
  'diagram-engine: lines of app.ts': () => lines('apps/diagram/server/src/app.ts'),
  'studio: message types used in code but not declared in contracts/studio-messages.json': () => undeclaredMessageTypes(),
};

/* ------------------------------------------------------------------ files and imports */
function files(dir, re) {
  const out = [];
  const walk = (d) => {
    for (const n of readdirSync(d)) {
      if (n === 'node_modules' || n === '__pycache__' || n.startsWith('.') || n === 'dist') continue;
      const p = join(d, n);
      if (statSync(p).isDirectory()) walk(p);
      else if (re.test(n)) out.push(p);
    }
  };
  const abs = join(ROOT, dir);
  if (existsSync(abs)) walk(abs);
  return out;
}
const lines = (f) => readFileSync(join(ROOT, f), 'utf8').split('\n').length;
const grepFiles = (dir, name, re) => files(dir, name).filter((f) => re.test(readFileSync(f, 'utf8'))).length;

/** studio:* message types are the contract between the shell and the module frames (contracts/studio-messages.json):
 *  a type used in code that the contract does not declare is a message nobody wrote down. */
function undeclaredMessageTypes() {
  const seen = new Set();
  for (const dir of ['shell/src', 'apps/diagram/src', 'apps/api/frontend/public', 'apps/api/frontend/src']) {
    for (const f of files(dir, /\.(ts|tsx|js)$/)) {
      for (const m of readFileSync(f, 'utf8').matchAll(/['"`](studio:[a-z][a-z-]*)['"`]/g)) seen.add(m[1]);
    }
  }
  const contract = join(ROOT, 'contracts/studio-messages.json');
  const c = existsSync(contract) ? JSON.parse(readFileSync(contract, 'utf8')) : {};
  const known = new Set([...Object.keys(c.messages || {}), ...Object.keys(c.localEvents || {})]);
  return [...seen].filter((t) => !known.has(t)).length;
}

const glob = (pattern) => new RegExp('^' + pattern.split('**').map((part) => part.split('*').map((s) => s.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('[^/]*')).join('.*') + '$');

function layerOf(mod, rel) {
  for (const [layer, patterns] of mod.layers) if (patterns.some((p) => glob(p).test(rel))) return layer;
  return null;
}

/** The project files a source file imports (relative imports only: packages are outside every rule here). */
function importsOf(file, moduleRoot) {
  const src = readFileSync(file, 'utf8');
  const out = [];
  if (file.endsWith('.py')) {
    for (const m of src.matchAll(/^[ \t]*from[ \t]+(\.+|app\.)([\w.]*)[ \t]+import[ \t]+(\([^)]*\)|[^\n#]*)/gm)) {
      let base;
      if (m[1] === 'app.') base = moduleRoot;
      else { base = dirname(file); for (let i = 1; i < m[1].length; i++) base = dirname(base); }
      const target = join(base, ...(m[2] ? m[2].split('.') : []));
      if (!m[2] && m[1] !== 'app.') {               // from . import a, b: submodules, or names of the package
        for (const name of m[3].replace(/[()]/g, '').split(',').map((s) => s.trim().split(/\s+/)[0]).filter(Boolean)) {
          out.push(pyModule(join(target, name)) || pyModule(target));
        }
      } else out.push(pyModule(target));
    }
  } else {
    const re = /(?:^|[^.\w])(?:import|export)\s[^'"`;]*?from\s+['"](\.{1,2}\/[^'"]+)['"]|(?:^|[^.\w])import\s+['"](\.{1,2}\/[^'"]+)['"]|import\(\s*['"](\.{1,2}\/[^'"]+)['"]\s*\)|require\(\s*['"](\.{1,2}\/[^'"]+)['"]\s*\)/gm;
    for (const m of src.matchAll(re)) out.push(jsModule(resolve(dirname(file), m[1] || m[2] || m[3] || m[4])));
  }
  return out.filter(Boolean);
}
const isFile = (p) => { try { return statSync(p).isFile(); } catch { return false; } };
const pyModule = (p) => [p + '.py', join(p, '__init__.py')].find(isFile) || null;
function jsModule(p) {
  const bare = p.replace(/\.(js|mjs)$/, '');
  const tries = [p, bare + '.ts', bare + '.tsx', bare + '.js', bare + '.mjs', p + '.ts', p + '.tsx', p + '.js',
    join(p, 'index.ts'), join(p, 'index.tsx'), join(p, 'index.js')];
  return tries.find((t) => isFile(t) && /\.(ts|tsx|js|mjs)$/.test(t)) || null;
}

/* ------------------------------------------------------------------ the check */
function violations() {
  const found = [], unplaced = [];
  for (const [name, mod] of Object.entries(MODULES)) {
    const root = join(ROOT, mod.root);
    const rel = (p) => relative(root, p).split(sep).join('/');
    for (const file of files(mod.root, /\.(ts|tsx|js|mjs|py)$/)) {
      if (/\.d\.ts$|\.test\.|\.spec\./.test(file)) continue;
      const from = layerOf(mod, rel(file));
      if (!from) { unplaced.push(`${name}: ${rel(file)}`); continue; }
      const allowed = STANDARD[from];
      for (const target of importsOf(file, root)) {
        if (!target.startsWith(root + sep)) continue;
        const to = layerOf(mod, rel(target));
        if (!to || to === from) continue;
        const ok = allowed === '*' || allowed.includes(to);
        const intoLegacy = to === 'legacy' && from !== 'legacy' && from !== 'main';
        if (!ok || intoLegacy) found.push(`${name}: ${rel(file)} (${from}) -> ${rel(target)} (${to})`);
      }
    }
  }
  return { found: [...new Set(found)].sort(), unplaced };
}

const args = new Set(process.argv.slice(2));
const { found, unplaced } = violations();
const counters = Object.fromEntries(Object.entries(COUNTERS).map(([k, f]) => [k, f()]));

if (unplaced.length) {
  console.error(`✗ Files in no layer (add them to MODULES in scripts/check-architecture.mjs):\n  ${unplaced.join('\n  ')}`);
  process.exit(1);
}

if (args.has('--report')) {
  const pairs = new Map();
  for (const v of found) {
    const m = v.match(/^([\w-]+): .* \((\w+)\) -> .* \((\w+)\)$/);
    const k = `${m[1]}: ${m[2]} -> ${m[3]}`; pairs.set(k, (pairs.get(k) || 0) + 1);
  }
  console.log('Violations by layer pair:');
  for (const [k, n] of [...pairs].sort()) console.log(`  ${String(n).padStart(4)}  ${k}`);
  console.log('\nCounters:');
  for (const [k, n] of Object.entries(counters)) console.log(`  ${String(n).padStart(6)}  ${k}`);
}

if (args.has('--write')) {
  writeFileSync(BASELINE, JSON.stringify({
    note: 'Known breaks of the dependency rule (docs/architecture.md) and counters that may only go down. '
      + 'Written by: node scripts/check-architecture.mjs --write. Shrink it; never grow it.',
    counters, violations: found,
  }, null, 2) + '\n');
  console.log(`✓ Baseline written: ${found.length} known violations, ${Object.keys(counters).length} counters`);
  process.exit(0);
}

const base = existsSync(BASELINE) ? JSON.parse(readFileSync(BASELINE, 'utf8')) : { counters: {}, violations: [] };
const known = new Set(base.violations);
const added = found.filter((v) => !known.has(v));
const gone = base.violations.filter((v) => !found.includes(v));
const grew = Object.entries(counters).filter(([k, n]) => base.counters[k] !== undefined && n > base.counters[k]);
const shrank = Object.entries(counters).filter(([k, n]) => base.counters[k] !== undefined && n < base.counters[k]);

if (added.length || grew.length) {
  if (added.length) {
    console.error(`✗ ${added.length} new import(s) against the dependency rule (docs/architecture.md):`);
    for (const v of added) console.error('  ' + v);
    console.error('  Depend on an inner layer instead: put the interface the code needs in application/ (a port) and pass the outer implementation in from main.');
  }
  for (const [k, n] of grew) console.error(`✗ ${k}: ${n}, was ${base.counters[k]} (may only go down)`);
  process.exit(1);
}
const better = gone.length || shrank.length;
console.log(`✓ Architecture: no new violations (${found.length} known${better ? `; ${gone.length} fixed, ${shrank.length} counter(s) down — run with --write to lock that in` : ''})`);
