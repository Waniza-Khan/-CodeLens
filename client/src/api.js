const BASE = import.meta.env.VITE_API_URL || '/api';

async function request(path, options) {
  let res;
  try {
    res = await fetch(BASE + path, options);
  } catch {
    throw new Error('Cannot reach the CodeLens server. Start it with "npm start" in the server folder.');
  }
  if (res.status === 204) return null;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status}).`);
  return data;
}

const json = (body) => ({ method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

export const api = {
  health: () => request('/health'),
  demo: () => request('/demo'),
  aiStatus: () => request('/ai/status'),
  list: () => request('/projects'),
  get: (id) => request(`/projects/${id}`),
  remove: (id) => request(`/projects/${id}`, { method: 'DELETE' }),
  uploadZip: (file) => {
    const body = new FormData();
    body.append('project', file);
    return request('/projects', { method: 'POST', body });
  },
  uploadFiles: (files) => {
    const body = new FormData();
    [...files].forEach((f) => body.append('files', f));
    return request('/analyze/files', { method: 'POST', body });
  },
  image: (file) => {
    const body = new FormData();
    body.append('image', file);
    return request('/analyze/image', { method: 'POST', body });
  },
  snippet: (code, filename) => request('/analyze/snippet', json({ code, filename })),
  file: (id, path) => request(`/projects/${id}/file?path=${encodeURIComponent(path)}`),
  impact: (id, path) => request(`/projects/${id}/impact?path=${encodeURIComponent(path)}`),
  suggest: (payload) => request('/ai/suggest', json(payload)),
  review: (payload) => request('/ai/review', json(payload)),
  fix: (payload) => request('/ai/fix', json(payload))
};
