import { store } from './store.js';

export class ApiError extends Error {
  constructor(message, status, data = {}) { super(message); this.status = status; this.code = data.code; this.data = data; }
}

/** JSON request helper. Pass `admin: true` to use the administrator session. */
export async function api(path, { method = 'GET', body, admin = false } = {}) {
  const token = admin ? store.admin?.token : store.token;
  let res;
  try {
    res = await fetch(`/api${path}`, {
      method, cache: 'no-store',
      headers: { ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError('You appear to be offline. Check your connection and try again.', 0);
  }
  const data = res.status === 204 ? {} : await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && token && !path.startsWith('/auth/') && !path.endsWith('/login')) {
      if (admin) { store.admin = null; location.assign('/admin'); } else { store.token = null; location.assign('/'); }
    }
    throw new ApiError(data.error || 'Something went wrong. Please try again.', res.status, data);
  }
  return data;
}

/** Upload raw file bytes. scope = 'chat' (needs conversation_id) or 'status'. */
export async function uploadMedia(file, params) {
  const qs = new URLSearchParams(params).toString();
  const res = await fetch(`/api/media?${qs}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${store.token}`, 'Content-Type': file.type || 'application/octet-stream', 'X-File-Name': encodeURIComponent(file.name || 'file') },
    body: file,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(data.error || 'Upload failed.', res.status, data);
  return data;
}

const blobCache = new Map();
/** Fetch protected media once and return an object URL. */
export function mediaUrl(id) {
  if (!blobCache.has(id)) {
    blobCache.set(id, fetch(`/api/media/${id}`, { headers: { Authorization: `Bearer ${store.token}` } })
      .then((r) => { if (!r.ok) throw new Error('unavailable'); return r.blob(); })
      .then((b) => URL.createObjectURL(b))
      .catch((e) => { blobCache.delete(id); throw e; }));
  }
  return blobCache.get(id);
}
