const BASE = import.meta.env.VITE_API_URL || '/api';

async function request(path, options) {
  let res;
  try {
    res = await fetch(BASE + path, options);
  } catch {
    throw new Error('Cannot reach the CodeLens server. Check that it is running.');
  }
  if (res.status === 204) return null;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status}).`);
  return data;
}

export const api = {
  list: () => request('/projects'),
  get: (id) => request(`/projects/${id}`),
  remove: (id) => request(`/projects/${id}`, { method: 'DELETE' }),
  upload: (file, name) => {
    const body = new FormData();
    body.append('project', file);
    if (name) body.append('name', name);
    return request('/projects', { method: 'POST', body });
  },
  file: (id, path) => request(`/projects/${id}/file?path=${encodeURIComponent(path)}`),
  impact: (id, path) => request(`/projects/${id}/impact?path=${encodeURIComponent(path)}`),
  suggest: (id, payload) =>
    request(`/projects/${id}/suggestions`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload)
    }),
  suggestions: (id) => request(`/projects/${id}/suggestions`)
};
