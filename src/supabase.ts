import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL;
const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
const query = new URLSearchParams(location.search);
const fragment = new URLSearchParams(location.hash.slice(1));
const legacyCallback = query.get('auth') !== 'callback' && fragment.has('access_token');

export const supabase = url && publishableKey
  ? createClient(url, publishableKey, {
    auth: { flowType: legacyCallback ? 'implicit' : 'pkce', detectSessionInUrl: legacyCallback }
  })
  : null;

export const authRedirect = (flow: 'email' | 'callback' | 'recovery') => new URL('/?auth=' + flow, location.origin).href;

export type AuthProviderAvailability = Record<'google' | 'azure' | 'yahoo', boolean | null>;

export async function getAuthProviders(): Promise<AuthProviderAvailability> {
  const response = await fetch('/api/auth-providers', { signal: AbortSignal.timeout(6000) });
  if (!response.ok) throw new Error('Could not load auth settings');
  return response.json();
}
