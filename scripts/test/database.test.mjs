// STUDIO_DATABASE_URL → each engine's address (scripts/database.mjs)
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { engineUrls, prepareDatabase } from '../database.mjs';

test('one address, one schema per engine', () => {
  const u = engineUrls('postgresql://me:p%40ss@db:5432/iso-studio?sslmode=require&options=-c%20search_path%3Dpublic');
  assert.equal(u.draw, 'postgresql://me:p%40ss@db:5432/iso-studio?sslmode=require&options=-c%20search_path%3Disodraw');
  assert.equal(u.api, 'postgresql://me:p%40ss@db:5432/iso-studio?sslmode=require&options=-c%20search_path%3Dapiclient');
});
test('host.docker.internal is this computer outside a container', () => {
  assert.match(engineUrls('postgres://a:b@host.docker.internal/x').api, /@localhost\/x\?/);
  assert.match(engineUrls('postgres://a:b@host.docker.internal/x', { inContainer: true }).api, /@host\.docker\.internal\/x\?/);
});
test('schema names are checked, and never shared', () => {
  assert.throws(() => engineUrls('postgres://a@h/x', { apiSchema: 'x"; drop' }), /Schema name/);
  assert.throws(() => engineUrls('postgres://a@h/x', { apiSchema: 'isodraw' }), /different schemas/);
  assert.throws(() => engineUrls('mysql://a@h/x'), /postgresql/);
  assert.equal(engineUrls('postgres://a@h/x', { apiSchema: 'public' }).schemas.api, 'public');
});

/** A stand-in for pg: a database holding `rows` rows in the schemas given, recording every statement. */
function fakePg({ rows, schemas = ['public', 'isodraw', 'apiclient'] }) {
  const sql = [];
  class Client {
    async connect() {}
    async end() {}
    async query(text) {
      sql.push(text);
      if (text.includes('FROM pg_namespace')) return { rows: schemas.map((s) => ({ s })), rowCount: schemas.length };
      if (text.includes('pg_stat_user_tables')) return { rows: [{ n: String(rows) }], rowCount: 1 };
      return { rows: [], rowCount: 0 };
    }
  }
  return { pg: { Client }, sql, dropped: () => sql.filter((q) => q.startsWith('DROP SCHEMA')) };
}
const urls = engineUrls('postgresql://studio:pw@db:5432/iso-studio');

test('a reset never empties a database holding data without the confirmation', async () => {
  const db = fakePg({ rows: 3900 });
  await assert.rejects(prepareDatabase(db.pg, urls, { reset: '2026-12-11' }), /STUDIO_RESET_DATABASE_CONFIRM=2026-12-11/);
  assert.deepEqual(db.dropped(), []);
  const wrong = fakePg({ rows: 3900 });
  await assert.rejects(prepareDatabase(wrong.pg, urls, { reset: '2026-12-11', confirm: 'yes' }));
  assert.deepEqual(wrong.dropped(), []);
});

test('a confirmed reset, or one of an empty database, goes ahead', async () => {
  const confirmed = fakePg({ rows: 3900 });
  assert.deepEqual(await prepareDatabase(confirmed.pg, urls, { reset: '2026-12-11', confirm: '2026-12-11' }), ['public', 'isodraw', 'apiclient']);
  assert.equal(confirmed.dropped().length, 3);
  const empty = fakePg({ rows: 0 });
  assert.equal((await prepareDatabase(empty.pg, urls, { reset: 'always' })).length, 3);
});
