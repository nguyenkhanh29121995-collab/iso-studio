/* STUDIO_DATABASE_URL: one PostgreSQL database for the whole studio.
 * Each engine keeps its tables in its own schema of that database (both have a users table, a notifications
 * table…, so they must never share one): isodraw for the Diagram engine, apiclient for the API engine.
 * STUDIO_DRAW_SCHEMA / STUDIO_API_SCHEMA rename them (for data that already lives in another schema).
 *
 * STUDIO_RESET_DATABASE=<any word>: start again from nothing. At the first start with a word not used before,
 * every schema of the database (with every table and row in it) is dropped; the engines then make all their
 * tables again. The word is remembered (schema studio), so later starts keep the data: change the word to start
 * again once more. STUDIO_RESET_DATABASE=always drops everything at every start. */

const SCHEMA_RE = /^[a-z_][a-z0-9_]{0,62}$/;
/** a table only that engine has: tells where an engine's data already is */
const MARKER = { draw: 'projects', api: 'collections' };

/** The address of each engine: the studio's address with that engine's schema as its search_path.
 *  Outside a container host.docker.internal is this computer, so the same .env works for npm start and Docker. */
export function engineUrls(url, { drawSchema = 'isodraw', apiSchema = 'apiclient', inContainer = false } = {}) {
  for (const s of [drawSchema, apiSchema]) if (!SCHEMA_RE.test(s)) throw new Error(`Schema name "${s}": use lower-case letters, digits and _`);
  if (drawSchema === apiSchema) throw new Error('The two modules need different schemas (both have a users table)');
  let u;
  try { u = new URL(url); } catch { throw new Error('STUDIO_DATABASE_URL is not an address like postgresql://user:password@host:5432/database'); }
  if (!/^postgres(ql)?:$/.test(u.protocol)) throw new Error('STUDIO_DATABASE_URL must start with postgresql://');
  if (!inContainer && u.hostname === 'host.docker.internal') u.hostname = 'localhost';
  u.searchParams.delete('options'); // the schema is the studio's to choose
  const base = u.toString();
  // %20 and %3D, not + : libpq (the API engine) does not read + as a space
  const withSchema = (s) => base + (base.includes('?') ? '&' : '?') + 'options=-c%20search_path%3D' + s;
  return { base, draw: withSchema(drawSchema), api: withSchema(apiSchema), schemas: { draw: drawSchema, api: apiSchema } };
}

const META = 'studio';

/** Make both schemas if they are missing (after dropping everything, when a reset is asked for). If an engine's
 *  schema is empty while its data is in another schema of the same database (an older setup), stop and say so:
 *  never open an empty workspace by mistake. Returns the schemas dropped (empty: nothing was reset). */
export async function prepareDatabase(pg, urls, { reset = '', confirm = '' } = {}) {
  const c = new pg.Client({ connectionString: urls.base, connectionTimeoutMillis: 8000 });
  try { await c.connect(); } catch (e) {
    const why = e.message || e.errors?.[0]?.message || e.code || String(e);
    const where = `${new URL(urls.base).hostname}:${new URL(urls.base).port || 5432}`;
    throw new Error(`Cannot reach the studio database at ${where} (STUDIO_DATABASE_URL): ${why}. Is PostgreSQL running?`);
  }
  try {
    const dropped = reset ? await resetDatabase(c, String(reset).trim(), String(confirm).trim()) : [];
    const where = async (table) => (await c.query(
      "SELECT table_schema AS s FROM information_schema.tables WHERE table_name = $1 AND table_schema NOT IN ('pg_catalog','information_schema') ORDER BY 1", [table])).rows.map((r) => r.s);
    const problems = [];
    for (const [engine, schema] of Object.entries(urls.schemas)) {
      const found = await where(MARKER[engine]);
      const elsewhere = found.filter((s) => s !== schema && !Object.values(urls.schemas).includes(s));
      if (!found.includes(schema) && elsewhere.length) {
        const name = engine === 'api' ? 'API' : 'Draw', key = engine === 'api' ? 'STUDIO_API_SCHEMA' : 'STUDIO_DRAW_SCHEMA';
        problems.push(`the ${name} module's data is in schema "${elsewhere[0]}", not "${schema}": add ${key}=${elsewhere[0]} to .env`);
      }
    }
    if (problems.length) throw new Error('Stopped so as not to open an empty workspace: ' + problems.join('; '));
    for (const schema of Object.values(urls.schemas)) await c.query(`CREATE SCHEMA IF NOT EXISTS "${schema}"`);
    return dropped;
  } finally { await c.end().catch(() => {}); }
}

/** Rows kept in the database's own tables (every schema but the catalogs and the studio's reset bookkeeping). */
async function rowsKept(c) {
  const r = await c.query(
    "SELECT coalesce(sum(n_live_tup), 0)::bigint AS n FROM pg_stat_user_tables WHERE schemaname <> $1", [META]);
  return Number(r.rows[0].n);
}

/** Drop every schema of the database (one transaction), unless this reset word was already done. A database that
 *  holds data is dropped only when STUDIO_RESET_DATABASE_CONFIRM repeats the word: a reset line left in .env (or
 *  copied from .env.example) must not empty a database nobody meant to empty. */
async function resetDatabase(c, word, confirm = '') {
  if (!word) return [];
  const always = word.toLowerCase() === 'always';
  await c.query('SELECT pg_advisory_lock(727274)'); // two studios starting at once: one resets, the other waits
  try {
    if (!always) {
      const done = await c.query(`SELECT 1 FROM information_schema.tables WHERE table_schema = $1 AND table_name = 'resets'`, [META]);
      if (done.rowCount && (await c.query(`SELECT 1 FROM "${META}".resets WHERE word = $1`, [word])).rowCount) return [];
    }
    const schemas = (await c.query(
      "SELECT nspname AS s FROM pg_namespace WHERE nspname NOT LIKE 'pg\\_%' AND nspname <> 'information_schema' ORDER BY 1")).rows.map((r) => r.s);
    const rows = await rowsKept(c);
    if (rows > 0 && confirm !== word) {
      throw new Error(`STUDIO_RESET_DATABASE=${word} would drop every schema of this database (${schemas.join(', ')}; about ${rows} rows). `
        + `Nothing was dropped. To empty it, also set STUDIO_RESET_DATABASE_CONFIRM=${word}; to keep the data, remove STUDIO_RESET_DATABASE from .env.`);
    }
    await c.query('BEGIN');
    try {
      for (const s of schemas) await c.query(`DROP SCHEMA "${s.replace(/"/g, '""')}" CASCADE`);
      await c.query('CREATE SCHEMA public');
      await c.query(`CREATE SCHEMA "${META}"`);
      await c.query(`CREATE TABLE "${META}".resets (word TEXT PRIMARY KEY, at TIMESTAMPTZ NOT NULL DEFAULT now())`);
      await c.query(`INSERT INTO "${META}".resets(word) VALUES ($1)`, [word]);
      await c.query('COMMIT');
    } catch (e) { await c.query('ROLLBACK').catch(() => {}); throw new Error(`Reset of the studio database failed, nothing was dropped: ${e.message}`); }
    return schemas;
  } finally { await c.query('SELECT pg_advisory_unlock(727274)').catch(() => {}); }
}
