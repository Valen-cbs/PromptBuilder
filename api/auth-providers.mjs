import { endpoint, requireMethod, supabaseKey, supabaseUrl } from '../server/http.mjs';

let cached;

async function supabaseProviders() {
  if (!supabaseUrl() || !supabaseKey()) return { google: null, azure: null, yahoo: null };
  const settings = new URL('/auth/v1/settings', supabaseUrl());
  const authorize = new URL('/auth/v1/authorize?provider=custom%3Ayahoo', supabaseUrl());
  const [builtIn, custom] = await Promise.allSettled([
    fetch(settings, { headers: { apikey: supabaseKey() }, signal: AbortSignal.timeout(4000) })
      .then(response => response.ok ? response.json() : null),
    fetch(authorize, { redirect: 'manual', signal: AbortSignal.timeout(4000) }).then(async response => {
      if ([301, 302, 303, 307, 308].includes(response.status)) {
        const location = response.headers.get('location');
        if (location) return new URL(location, authorize).hostname === 'api.login.yahoo.com';
      }
      if (response.status === 400 && (await response.json()).error_code === 'validation_failed') return false;
      return null;
    })
  ]);
  const external = builtIn.status === 'fulfilled' ? builtIn.value?.external : undefined;
  return {
    google: external?.google ?? null,
    azure: external?.azure ?? null,
    yahoo: custom.status === 'fulfilled' ? custom.value : null
  };
}

export default endpoint(async request => {
  requireMethod(request, 'GET');
  if (!cached || cached.expires <= Date.now()) {
    cached = { expires: Date.now() + 15_000, result: supabaseProviders() };
  }
  return cached.result;
});
