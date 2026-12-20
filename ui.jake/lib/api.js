// Thin fetch wrapper around the api.jake backend. Whatever identifies the user
// (a cookie, a proxy's header) travels with the request, so every call sends
// credentials; there is no token to attach. Throws an Error carrying
// { status, data } on non-2xx.

// In production the frontend is same-origin with the API via the Vercel rewrite
// (/api/* -> backend), so default to '/api'. Local dev overrides this with an
// absolute URL to the local backend (see .env.example).
import { t } from './i18n';

export const API_BASE = process.env.NEXT_PUBLIC_API_BASE || '/api';

export async function api(path, { method = 'GET', body } = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    method,
    credentials: 'include',
    headers: {
      ...(body != null ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body != null ? JSON.stringify(body) : undefined,
  });

  let data = null;
  try { data = await res.json(); } catch { /* no body */ }

  if (!res.ok) {
    // The API answers in Spanish; screens show err.message as is, so translate here.
    const err = new Error(t((data && data.error) || `HTTP ${res.status}`));
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}
