import { getToken } from './auth.js';

const API_BASE = (import.meta.env.VITE_API_BASE || '/api').replace(/\/+$/, '');

async function request(path, options = {}) {
  const headers = { 'Content-Type': 'application/json', ...options.headers };
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;

  const cleanPath = path.startsWith('/api/') ? path.slice(4) : path;
  const res = await fetch(`${API_BASE}${cleanPath}`, {
    ...options,
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  let data = {};
  try {
    data = await res.json();
  } catch {
    data = {};
  }

  if (!res.ok) {
    const err = new Error(data.error || `Request failed (${res.status})`);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

export default {
  get: (path, opts) => request(path, { ...opts, method: 'GET' }),
  post: (path, body, opts) => request(path, { ...opts, method: 'POST', body }),
  put: (path, body, opts) => request(path, { ...opts, method: 'PUT', body }),
  patch: (path, body, opts) => request(path, { ...opts, method: 'PATCH', body }),
  del: (path, opts) => request(path, { ...opts, method: 'DELETE' }),
  streamUrl: (path) => {
    const token = getToken();
    const cleanPath = path.startsWith('/api/') ? path.slice(4) : path;
    const sep = cleanPath.includes('?') ? '&' : '?';
    return `${API_BASE}${cleanPath}${token ? `${sep}token=${encodeURIComponent(token)}` : ''}`;
  },
};
