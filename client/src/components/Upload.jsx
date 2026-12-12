import React, { useRef, useState } from 'react';
import { api } from '../api.js';

const MAX_MB = 25;

export default function Upload({ onDone }) {
  const inputRef = useRef(null);
  const [drag, setDrag] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function handle(file) {
    setError('');
    if (!file) return;
    if (!/\.zip$/i.test(file.name)) return setError('Choose a .zip file. Zip your project folder first.');
    if (file.size > MAX_MB * 1024 * 1024) return setError(`That file is ${(file.size / 1048576).toFixed(1)} MB. The limit is ${MAX_MB} MB.`);
    setBusy(true);
    try {
      const res = await api.upload(file);
      await onDone(res.id);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="upload">
      <div
        className={`dropzone ${drag ? 'drag' : ''} ${busy ? 'busy' : ''}`}
        onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); handle(e.dataTransfer.files[0]); }}
      >
        <svg width="44" height="44" viewBox="0 0 44 44" fill="none" aria-hidden="true">
          <circle cx="10" cy="12" r="5" stroke="currentColor" strokeWidth="2" />
          <circle cx="34" cy="10" r="3.5" stroke="currentColor" strokeWidth="2" />
          <circle cx="22" cy="33" r="6.5" stroke="currentColor" strokeWidth="2" />
          <path d="M14.5 14.5 19 27M30.8 12.5 25.5 27.5M14.8 11.3 30.5 10.4" stroke="currentColor" strokeWidth="2" />
        </svg>
        <h2>{busy ? 'Analyzing your project…' : 'Drop a JavaScript project here'}</h2>
        <p>{busy ? 'Reading files, building the graph and calculating metrics.' : `Upload a .zip of your project (up to ${MAX_MB} MB). node_modules is skipped automatically.`}</p>
        <button className="btn primary" disabled={busy} onClick={() => inputRef.current.click()}>
          {busy ? 'Please wait' : 'Choose ZIP file'}
        </button>
        <input ref={inputRef} type="file" accept=".zip,application/zip" hidden onChange={(e) => handle(e.target.files[0])} />
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      <p className="hint">Your code is read as text and never executed. Only code you select for AI help leaves the server.</p>
    </div>
  );
}
