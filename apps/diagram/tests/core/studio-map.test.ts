/** Iso Studio: "Draw a collection" turns an API workspace collection into one page — the client, one block per
 *  host, one table per resource listing its calls — and every block links back into the API workspace. */
import { expect, test } from 'vitest';
import { collectionDiagram, collectionPage, mapCollectionOf, mapPageOf, paintResults, type StudioCollection } from '../../src/state/studio';

const blog: StudioCollection = {
  id: 'col-blog',
  name: 'Blog Platform',
  environment: 'Sandbox',
  requests: [
    { id: 'r1', name: 'List posts', method: 'GET', url: 'https://jsonplaceholder.typicode.com/posts?_limit=10' },
    { id: 'r2', name: 'Posts / Create post', method: 'post', url: 'https://jsonplaceholder.typicode.com/posts' },
    { id: 'r3', name: 'Delete post', method: 'DELETE', url: 'https://jsonplaceholder.typicode.com/posts/1' },
    { id: 'r4', name: 'Authors', method: 'GET', url: 'https://jsonplaceholder.typicode.com/users' },
    { id: 'r5', name: 'Echo', method: 'GET', url: 'http://httpbin.org/api/v1/get' },
  ],
};

test('one client, one block per host, one table per resource', () => {
  const doc = collectionDiagram(blog);
  expect(doc.name).toBe('Blog Platform');
  expect(doc.pages).toHaveLength(1);
  const { nodes, edges } = doc.pages[0];
  const hosts = nodes.filter((n) => n.type === 'gateway');
  const tables = nodes.filter((n) => n.kind === 'table');
  expect(hosts.map((n) => n.text.title).sort()).toEqual(['httpbin.org', 'jsonplaceholder.typicode.com']);
  // /api and /v1 are prefixes, not resources
  expect(tables.map((n) => n.text.title).sort()).toEqual(['/get', '/posts', '/users']);
  // client → each host, each host → its tables
  expect(edges).toHaveLength(2 + 3);
  const client = nodes.find((n) => n.type === 'desktop')!;
  expect(client.text.subtitle).toContain('Sandbox');
  expect(edges.filter((e) => e.source.nodeId === client.id).map((e) => e.target.nodeId).sort()).toEqual(hosts.map((n) => n.id).sort());
  for (const table of tables) expect(edges.filter((e) => e.target.nodeId === table.id)).toHaveLength(1);
  // left to right: every connector leaves a right side and lands on a left side
  for (const e of edges) expect([e.source.portId, e.target.portId]).toEqual(['e', 'w']);
});

test('calls are listed method first, in a stable order, without the query', () => {
  const posts = collectionDiagram(blog).pages[0].nodes.find((n) => n.text.title === '/posts')!;
  expect(posts.text.subtitle).toBe('3 calls');
  expect(posts.columns!.map((c) => c.name.replace(/\s+/g, ' '))).toEqual(['GET /posts', 'POST /posts', 'DELETE /posts/1']);
  // the request's own name, without the folder path in front
  expect(posts.columns!.map((c) => c.type)).toEqual(['List posts', 'Create post', 'Delete post']);
});

test('blocks link back into the API workspace', () => {
  const { nodes } = collectionDiagram(blog).pages[0];
  const host = nodes.find((n) => n.text.title === 'jsonplaceholder.typicode.com')!;
  expect(host.link).toBe('studio:api/request/r1');
  expect(host.text.subtitle).toBe('HTTPS · 4 calls');
  for (const table of nodes.filter((n) => n.kind === 'table')) expect(table.link).toBe('studio:api/collection/col-blog');
  // a long host name gets a wider block rather than a broken word
  expect(host.transform.width).toBeGreaterThan(nodes.find((n) => n.text.title === 'httpbin.org')!.transform.width);
});

test('requests without a scheme or with variables still land somewhere sensible', () => {
  const doc = collectionDiagram({ id: 'c', name: '', requests: [
    { id: 'a', name: 'Health', method: 'GET', url: 'localhost:8080/health' },
    { id: 'b', name: 'Me', method: 'GET', url: '{{baseUrl}}/me' },
  ] });
  const titles = doc.pages[0].nodes.map((n) => n.text.title);
  expect(titles).toContain('localhost:8080');
  expect(titles).toContain('/health');
  expect(doc.pages[0].nodes.filter((n) => n.kind === 'table')).toHaveLength(2);
});

test('a run paints the map: badge, meter and the result on every call', () => {
  const page = collectionDiagram(blog).pages[0];
  const painted = paintResults(page, { r1: { status: 200, ms: 120 }, r2: { status: 201, ms: 300 }, r3: { status: 500, ms: 80 } });
  const posts = painted.nodes.find((n) => n.text.title === '/posts')!;
  expect(posts.status).toBe('down');
  expect(posts.meter).toBe(67);
  expect(posts.columns!.map((c) => c.type)).toEqual(['List posts · 200 · 120 ms', 'Create post · 201 · 300 ms', 'Delete post · 500 · 80 ms']);
  // a host is ok only when every call under it is
  expect(painted.nodes.find((n) => n.text.title === 'jsonplaceholder.typicode.com')!.status).toBe('down');
  // tables that did not run keep no badge
  expect(painted.nodes.find((n) => n.text.title === '/get')!.status).toBeUndefined();
  // painting twice does not stack notes
  const again = paintResults(painted, { r1: { status: 0, ms: 5, error: 'timeout' } });
  expect(again.nodes.find((n) => n.text.title === '/posts')!.columns![0].type).toBe('List posts · no answer · 5 ms');
});

test('JSON answers add a table of fields beside their resource', () => {
  const page = collectionPage(blog, { samples: { r1: [{ name: 'id', type: 'number' }, { name: 'title', type: 'string' }] } });
  const schema = page.nodes.find((n) => n.data?.schemaOf === '/posts')!;
  expect(schema.status).toBeUndefined();
  expect(page.nodes.find((n) => n.text.title === '/posts')!.status).toBeUndefined();   // not run yet
  expect(schema.text.title).toBe('Post');
  expect(schema.columns!.map((c) => c.name)).toEqual(['id', 'title']);
  const table = page.nodes.find((n) => n.text.title === '/posts')!;
  expect(page.edges.some((e) => e.source.nodeId === table.id && e.target.nodeId === schema.id)).toBe(true);
  // the next resource starts below whichever of the two is taller
  const users = page.nodes.find((n) => n.text.title === '/users')!;
  expect(users.transform.y - users.transform.height / 2).toBeGreaterThan(schema.transform.y + schema.transform.height / 2);
});

test('a document knows which collection its map came from', () => {
  const doc = collectionDiagram(blog);
  expect(mapPageOf(doc, 'col-blog')).toBe(doc.pages[0]);
  expect(mapPageOf(doc, 'other')).toBeUndefined();
  expect(mapCollectionOf(doc.pages[0])).toEqual({ id: 'col-blog', name: 'Blog Platform' });
  const tables = doc.pages[0].nodes.filter((n) => n.kind === 'table');
  expect(tables.find((n) => n.text.title === '/posts')!.data.requestIds).toBe('r1,r2,r3');
});
