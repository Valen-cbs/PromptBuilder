import { supabase } from './supabase';

export class RequestError extends Error {}

export async function apiRequest<T>(path: string, body?: object): Promise<T> {
  const session = await supabase?.auth.getSession();
  const token = session?.data.session?.access_token;
  const headers = new Headers();
  if (token) headers.set('Authorization', 'Bearer ' + token);
  if (body) headers.set('Content-Type', 'application/json');
  const response = await fetch(path, {
    method: body ? 'POST' : 'GET',
    headers,
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(12_000)
  });
  const result = await response.json();
  if (!response.ok) throw new RequestError(result.error);
  return result as T;
}

export function communityRequest<T>(resource: string, params: Record<string, string> = {}, body?: object) {
  return apiRequest<T>('/api/community?' + new URLSearchParams({ resource, ...params }), body);
}
