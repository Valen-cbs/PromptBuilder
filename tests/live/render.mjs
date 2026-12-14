import assert from 'node:assert/strict';
import { test } from 'node:test';

const baseUrl = new URL(process.env.PROMPTFOLD_URL || 'https://promptfold.onrender.com');

async function request(path, options) {
  return fetch(new URL(path, baseUrl), { ...options, signal: AbortSignal.timeout(90_000) });
}

async function json(path, status = 200, options) {
  const response = await request(path, options);
  assert.equal(response.status, status, `${path} returned HTTP ${response.status}`);
  return response.json();
}

test('the frontend and its JavaScript are served', async () => {
  const page = await request('/');
  assert.equal(page.status, 200);
  const html = await page.text();
  assert.match(html, /<title>Promptfold/);
  const script = html.match(/src="([^"]*\/assets\/[^"]+\.js)"/);
  assert.ok(script, 'Expected a built JavaScript entry point');
  const response = await request(script[1]);
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-type') ?? '', /javascript/);
  await response.body?.cancel();
});

test('Community connects to MongoDB and reads the public catalog', async () => {
  assert.deepEqual(await json('/api/community?resource=status'), { connected: true });
  const feed = await json('/api/community?resource=feed&scope=public');
  assert.ok(Array.isArray(feed.items));
  assert.ok(feed.cursor === null || typeof feed.cursor === 'string');
});

test('Supabase provider settings are reachable', async () => {
  const providers = await json('/api/auth-providers');
  assert.equal(typeof providers.google, 'boolean');
});

test('private reads and writes require a session', async () => {
  for (const resource of ['messages', 'relationships']) {
    assert.deepEqual(await json('/api/community?resource=' + resource, 401), { error: 'sign_in_required' });
  }
  const publication = await json('/api/community?resource=publication', 401, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{}'
  });
  assert.deepEqual(publication, { error: 'sign_in_required' });
});
