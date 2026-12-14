import { createClient } from '@supabase/supabase-js';

export class ApiError extends Error {
  constructor(status, code) {
    super(code);
    this.status = status;
  }
}

export const supabaseUrl = () => process.env.VITE_SUPABASE_URL;
export const supabaseKey = () => process.env.VITE_SUPABASE_PUBLISHABLE_KEY;

export function endpoint(handle) {
  return async (request, response) => {
    response.setHeader('Cache-Control', 'no-store');
    response.setHeader('Content-Type', 'application/json; charset=utf-8');
    try {
      const url = new URL(request.url, 'http://localhost');
      const result = await handle(request, url.searchParams);
      response.end(JSON.stringify(result));
    } catch (error) {
      response.statusCode = error instanceof ApiError ? error.status : 503;
      response.end(JSON.stringify({ error: error instanceof ApiError ? error.message : 'service_unavailable' }));
    }
  };
}

export function requireMethod(request, method) {
  if (request.method !== method) throw new ApiError(405, 'method_not_allowed');
}

export async function jsonBody(request, limit = 48_000) {
  if (!/^application\/json(?:;|$)/i.test(request.headers['content-type'] ?? '')) {
    throw new ApiError(415, 'json_required');
  }
  let value = request.body;
  if (value === undefined) {
    const chunks = [];
    let size = 0;
    for await (const chunk of request) {
      size += chunk.length;
      if (size > limit) throw new ApiError(413, 'body_too_large');
      chunks.push(chunk);
    }
    value = Buffer.concat(chunks).toString('utf8');
  }
  if (Buffer.isBuffer(value)) value = value.toString('utf8');
  if (Buffer.byteLength(typeof value === 'string' ? value : JSON.stringify(value)) > limit) {
    throw new ApiError(413, 'body_too_large');
  }
  try {
    if (typeof value === 'string') value = JSON.parse(value);
  } catch {
    throw new ApiError(400, 'invalid_json');
  }
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new ApiError(400, 'invalid_json');
  return value;
}

export async function account(request, required = true) {
  const header = request.headers.authorization;
  if (!header && !required) return null;
  const token = header?.match(/^Bearer ([^\s]+)$/i)?.[1];
  if (!token) throw new ApiError(401, 'sign_in_required');
  if (!supabaseUrl() || !supabaseKey()) throw new ApiError(503, 'auth_unavailable');
  const client = createClient(supabaseUrl(), supabaseKey(), {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false }
  });
  const { data, error } = await client.auth.getUser(token);
  if (error && (!error.status || error.status >= 500)) throw new ApiError(503, 'auth_unavailable');
  if (!data.user || data.user.is_anonymous) throw new ApiError(401, 'sign_in_required');
  if (!data.user.email_confirmed_at) throw new ApiError(403, 'verified_email_required');
  return data.user;
}
