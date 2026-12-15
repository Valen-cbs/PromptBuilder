import { afterEach, expect, it, vi } from 'vitest';

async function readProviderSettings() {
  const { default: handler } = await import('../../server/auth-providers.mjs');
  const response = { statusCode: 200, setHeader: vi.fn(), end: vi.fn() };
  await handler({ url: '/api/auth-providers', method: 'GET' }, response);
  expect(response.statusCode).toBe(200);
  return JSON.parse(response.end.mock.calls[0][0]);
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.resetModules();
});

it('uses no network when Supabase settings are missing', async () => {
  const fetch = vi.fn();
  vi.stubGlobal('fetch', fetch);
  vi.stubEnv('VITE_SUPABASE_URL', undefined);
  vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', undefined);
  await expect(readProviderSettings()).resolves.toEqual({ google: null, azure: null, yahoo: null });
  expect(fetch).not.toHaveBeenCalled();
});

it('returns provider availability using simulated responses and caches it', async () => {
  vi.stubEnv('VITE_SUPABASE_URL', 'https://project.example.test');
  vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', 'test-publishable-key');
  const fetch = vi.fn()
    .mockResolvedValueOnce(Response.json({ external: { google: true, azure: false } }))
    .mockResolvedValueOnce(Response.json({ error_code: 'validation_failed' }, { status: 400 }));
  vi.stubGlobal('fetch', fetch);

  const expected = { google: true, azure: false, yahoo: false };
  await expect(readProviderSettings()).resolves.toEqual(expected);
  await expect(readProviderSettings()).resolves.toEqual(expected);
  expect(fetch).toHaveBeenCalledTimes(2);
});
