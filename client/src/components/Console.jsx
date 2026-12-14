import React, { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../api.js';
import Editor from './Editor.jsx';
import IssueList from './IssueList.jsx';
import HealthRing from './HealthRing.jsx';
import FixPanel from './FixPanel.jsx';
import { confetti } from '../lib/confetti.js';
import { SAMPLE_BROKEN, plural } from '../lib/issues.js';

const TABS = [['paste', 'Paste code'], ['zip', 'Upload ZIP'], ['files', 'Upload files'], ['image', 'Screenshot']];

export default function Console({ onOpenSaved, onOpenEphemeral, aiMode, recent, onDeleteRecent, onDemo, demoBusy }) {
  const [tab, setTab] = useState('paste');
  const [code, setCode] = useState('');
  const [live, setLive] = useState(null); // { data } | { error }
  const [checking, setChecking] = useState(false);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [undoCode, setUndoCode] = useState(null);
  const seq = useRef(0);

  // Live check while typing (debounced; stale answers are ignored)
  useEffect(() => {
    if (!code.trim()) { setLive(null); setChecking(false); return undefined; }
    setChecking(true);
    const id = ++seq.current;
    const t = setTimeout(async () => {
      try {
        const data = await api.snippet(code, 'pasted-code.js');
        if (id === seq.current) setLive({ data });
      } catch (e) {
        if (id === seq.current) setLive({ error: e.message });
      } finally {
        if (id === seq.current) setChecking(false);
      }
    }, 450);
    return () => clearTimeout(t);
  }, [code]);

  const run = useCallback(async (label, fn) => {
    setError(''); setNotice(''); setBusy(label);
    try { await fn(); } catch (e) { setError(e.message); } finally { setBusy(''); }
  }, []);

  const doZip = (file) => run('zip', async () => {
    if (!file) return;
    if (!/\.zip$/i.test(file.name)) throw new Error('Choose a .zip file. Zip your project folder first.');
    if (file.size > 25 * 1024 * 1024) throw new Error(`That file is ${(file.size / 1048576).toFixed(1)} MB. The limit is 25 MB.`);
    const res = await api.uploadZip(file);
    await onOpenSaved(res.id);
  });

  const doFiles = (files) => run('files', async () => {
    if (!files || !files.length) return;
    const res = await api.uploadFiles(files);
    if (res.rejected && res.rejected.length) setNotice(`Skipped (not text): ${res.rejected.join(', ')}`);
    await onOpenSaved(res.id);
  });

  const doImage = (file) => run('image', async () => {
    if (!file) return;
    if (!/^image\/(png|jpe?g|webp)$/.test(file.type)) throw new Error('Use a PNG, JPEG or WebP image.');
    if (file.size > 5 * 1024 * 1024) throw new Error('That image is over 5 MB. Crop it to just the code and try again.');
    const res = await api.image(file);
    setCode(res.extractedCode);
    setTab('paste');
    setNotice(`The AI read this code from your image${res.mock ? ' (demo mode, example code)' : ''}. Check that it matches before trusting the results.`);
  });

  // Ctrl+V with an image on the clipboard works anywhere on the page
  useEffect(() => {
    const onPaste = (e) => {
      const item = [...(e.clipboardData?.items || [])].find((i) => i.type.startsWith('image/'));
      if (!item) return;
      e.preventDefault();
      setTab('image');
      doImage(item.getAsFile());
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [doImage]);

  const data = live && live.data;
  const celebrated = useRef('');
  useEffect(() => {
    // Success moment: pasted code scores a full 100 with no problems at all. Once per distinct code.
    if (!data || checking || !code.trim() || data.summary.healthScore < 100 || data.issues.length > 0 || celebrated.current === code) return undefined;
    const t = setTimeout(() => { celebrated.current = code; confetti(); }, 700); // waits so a result for older text never celebrates
    return () => clearTimeout(t);
  }, [data, checking, code]);

  return (
    <section className="console" id="console" aria-labelledby="console-h">
      <div className="console-head">
        <h2 id="console-h">Check your code</h2>
        <p className="section-lead">Pick how you want to give CodeLens your code. Problems appear with line numbers.</p>
      </div>

      <div className="console-card">
        <div className="tabs" role="tablist" aria-label="Ways to add code">
          {TABS.map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => { setTab(k); setError(''); }}>{l}</button>)}
          <span className="spacer" />
          <button className="btn small ghost" onClick={onDemo} disabled={demoBusy}>{demoBusy ? 'Loading…' : 'Try the demo project'}</button>
        </div>

        {error && <p className="error" role="alert">{error}</p>}
        {notice && <p className="note" role="status">{notice}</p>}

        {tab === 'paste' && (
          <div className="paste-grid">
            <div className="paste-left">
              <div className="paste-bar">
                <span className="muted small">JavaScript or JSX. Checked as you type.</span>
                <span className="spacer" />
                <button className="btn tiny ghost" onClick={() => setCode(SAMPLE_BROKEN)}>Load an example with errors</button>
                {undoCode != null && <button className="btn tiny ghost" onClick={() => { setCode(undoCode); setUndoCode(null); setNotice(''); }}>Undo the AI fix</button>}
                {code && <button className="btn tiny ghost" onClick={() => { setCode(''); setNotice(''); setUndoCode(null); }}>Clear</button>}
              </div>
              <Editor value={code} onChange={setCode} issues={data ? data.issues : []} placeholder={'Paste your code here, for example:\n\nfunction add(a, b) {\n  return a + c;\n}'} />
            </div>
            <div className="paste-right" aria-live="polite">
              {!code.trim() && <div className="empty"><h3>Results appear here</h3><p>Paste code on the left, or load the example to see how errors are shown.</p></div>}
              {live && live.error && <p className="error">{live.error}</p>}
              {data && (
                <>
                  <div className="mini-summary">
                    <HealthRing score={data.summary.healthScore} size={128} />
                    <div>
                      <strong>{plural(data.summary.issueCounts.error, 'error')} · {plural(data.summary.issueCounts.warning, 'warning')} · {plural(data.summary.issueCounts.info, 'tip')}</strong>
                      <span className="muted small">{data.summary.totalLoc} lines of code · complexity {data.nodes[0].complexity}{checking ? ' · checking…' : ''}</span>
                      <button className="btn tiny primary" onClick={() => onOpenEphemeral({ ...data, name: 'Pasted code' })}>Open full report</button>
                    </div>
                  </div>
                  {code.trim() && <FixPanel key={code} hasIssues={data.issues.length > 0} code={code} filename="pasted-code.js" aiMode={aiMode}
                    onReplace={(fixed) => { setUndoCode(code); setCode(fixed); setNotice('Your code was replaced with the AI fix. The results on the right are the new check. Use "Undo the AI fix" to go back.'); }} />}
                  <IssueList issues={data.issues} compact={false} onOpen={() => {}} emptyText="No problems found in this code." />
                </>
              )}
            </div>
          </div>
        )}

        {tab === 'zip' && (
          <DropArea busy={busy === 'zip'} accept=".zip,application/zip" onFiles={(f) => doZip(f[0])}
            title="Drop a project ZIP here" text="Zip your project folder first. node_modules is skipped automatically. Up to 25 MB. Your code is read as text and never run." button="Choose ZIP file" />
        )}
        {tab === 'files' && (
          <DropArea busy={busy === 'files'} multiple onFiles={doFiles}
            title="Drop code files here" text="Add several files at once. JavaScript files get full checks. Other text files (Python, HTML, CSS, JSON…) can be reviewed with AI." button="Choose files" />
        )}
        {tab === 'image' && (
          <DropArea busy={busy === 'image'} accept="image/png,image/jpeg,image/webp" onFiles={(f) => doImage(f[0])}
            title="Drop a screenshot of code" text="Or press Ctrl+V to paste an image from your clipboard. The AI reads the code from the picture, then it is checked like pasted code."
            button="Choose image" extra={aiMode === 'off' ? 'Screenshots need AI. Add AI_API_KEY to server/.env, or set AI_MOCK=true for demo mode.' : ''} />
        )}
      </div>

      <div className="recent">
        <h3>Saved projects</h3>
        {recent.length === 0 ? <p className="muted">ZIP and file uploads are saved here, so you can reopen them later without uploading again.</p> : (
          <ul className="recent-list">
            {recent.map((p) => (
              <li key={p._id}>
                <button className="recent-card" onClick={() => onOpenSaved(p._id)}>
                  <strong>{p.name}</strong>
                  <span className="muted small">{p.summary?.files} files · {p.summary?.issueCounts ? plural(p.summary.issueCounts.error, 'error') : plural(p.summary?.cycleCount || 0, 'loop')} · {new Date(p.createdAt).toLocaleDateString()}</span>
                </button>
                <button className="icon-btn" onClick={() => onDeleteRecent(p._id, p.name)} aria-label={`Delete ${p.name}`}>×</button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

function DropArea({ onFiles, accept, multiple, busy, title, text, button, extra }) {
  const input = useRef(null);
  const [drag, setDrag] = useState(false);
  return (
    <div className={`drop ${drag ? 'drag' : ''} ${busy ? 'busy' : ''}`}
      onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
      onDrop={(e) => { e.preventDefault(); setDrag(false); onFiles([...e.dataTransfer.files]); }}>
      <div className="drop-orb" aria-hidden="true" />
      <h3>{busy ? 'Analyzing…' : title}</h3>
      <p>{busy ? 'Reading files, building the map and checking every line.' : text}</p>
      {extra && <p className="note">{extra}</p>}
      <button className="btn primary" disabled={busy} onClick={() => input.current.click()}>{busy ? 'Please wait' : button}</button>
      <input ref={input} type="file" hidden multiple={multiple} accept={accept} onChange={(e) => { onFiles([...e.target.files]); e.target.value = ''; }} />
    </div>
  );
}
