// STUDIO_DATABASE_URL → each engine's address (scripts/database.mjs)
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { engineUrls } from '../database.mjs';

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
