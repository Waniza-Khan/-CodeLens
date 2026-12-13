import React, { useEffect, useRef, useState } from 'react';
import { api } from '../api.js';
import CodeViewer from './CodeViewer.jsx';
import FixPanel from './FixPanel.jsx';
import { isJsPath } from '../lib/issues.js';
import { diffLines } from '../lib/diff.js';
import { FLAG_LABEL } from './Tables.jsx';

const FLAG_INFO = {
  'high-fan-in': 'Many files import this one, so a change here can spread widely.',
  'high-fan-out': 'This file imports many others, so it is tightly coupled to the project.',
  'large-file': 'This file is long. Consider splitting it by responsibility.',
  'high-complexity': 'Many decision paths make this file harder to read and test.',
  circular: 'This file is part of a circular dependency.'
};

export default function Drawer({ session, path, node, issues, activeLine, nonce, aiMode, getFile, thresholds, edges, onSelect, onImpact, impactActive, onClose, autoAsk }) {
  const [source, setSource] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [selection, setSelection] = useState('');
  const [focus, setFocus] = useState('all');
  const [ai, setAi] = useState({ state: 'idle' });
  const closeRef = useRef(null);
  const aiReady = aiMode === 'live' || aiMode === 'demo';

  useEffect(() => {
    setSource(null); setLoadError(''); setSelection(''); setAi({ state: 'idle' });
    let live = true;
    getFile(path).then((c) => live && setSource(c)).catch((e) => live && setLoadError(e.message));
    return () => { live = false; };
  }, [path, getFile]);

  useEffect(() => { closeRef.current && closeRef.current.focus({ preventScroll: true }); }, [path]);

  async function ask(code, problem) {
    setAi({ state: 'loading' });
    try {
      const res = await api.suggest({ code, filePath: path, focus, projectId: session.id, problem });
      setAi({ state: 'done', res, code });
    } catch (e) {
      setAi({ state: 'error', message: e.message });
    }
  }

  // "Fix with AI" on an issue card pre-fills the selection and asks straight away
  useEffect(() => {
    if (autoAsk && autoAsk.path === path && autoAsk.code) { setSelection(autoAsk.code); ask(autoAsk.code, autoAsk.problem); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoAsk && autoAsk.nonce]);

  const imports = node ? edges.filter((e) => e.source === path).map((e) => e.target) : [];
  const importedBy = node ? edges.filter((e) => e.target === path).map((e) => e.source) : [];

  return (
    <aside className="drawer" aria-label={`Details for ${path}`}>
      <header className="drawer-head">
        <h2 className="mono">{path}</h2>
        <button ref={closeRef} className="icon-btn" onClick={onClose} aria-label="Close file details">×</button>
      </header>

      {node && (
        <dl className="tiles">
          <Tile label="Imported by" value={node.fanIn} limit={thresholds.fanIn} />
          <Tile label="Imports" value={node.fanOut} limit={thresholds.fanOut} />
          <Tile label="Lines" value={node.loc} limit={thresholds.loc} />
          <Tile label="Complexity" value={node.complexity} limit={thresholds.complexity} />
        </dl>
      )}

      {node && node.flags.length > 0 && (
        <ul className="flag-list">
          {node.flags.map((f) => <li key={f}><span className={`chip ${f === 'circular' || f === 'high-complexity' ? 'high' : 'warn'}`}>{FLAG_LABEL[f]}</span> {FLAG_INFO[f]}</li>)}
        </ul>
      )}

      {node && (
        <button className={`btn small ${impactActive ? 'ghost' : 'primary'}`} onClick={() => onImpact(path)}>
          {impactActive ? 'Impact is shown on the graph' : 'Show what a change here could break'}
        </button>
      )}

      {node && (
        <div className="two-col links">
          <FileList title={`Imports (${imports.length})`} items={imports} onSelect={onSelect} empty="No project files." />
          <FileList title={`Imported by (${importedBy.length})`} items={importedBy} onSelect={onSelect} empty="No project files." />
        </div>
      )}

      <section>
        <h3>Code{issues.length ? ` · ${issues.length} problem${issues.length > 1 ? 's' : ''} marked` : ''}</h3>
        <p className="muted small">Select lines of code to ask the AI for a cleaner version.</p>
        {loadError && <p className="error" role="alert">{loadError}</p>}
        {!source && !loadError && <p className="muted">Loading…</p>}
        {source != null && <CodeViewer content={source} issues={issues} activeLine={activeLine} nonce={nonce} onSelectText={setSelection} />}
      </section>

      {source != null && isJsPath(path) && issues.length > 0 && (
        <section className="ai-box">
          <h3>Fix the whole file</h3>
          <p className="muted small">The AI writes a corrected version and CodeLens re-checks it. Your project files are never changed.</p>
          <FixPanel key={path} code={source} filename={path} aiMode={aiMode} />
        </section>
      )}

      <section className="ai-box">
        <h3>AI suggestion for selected code</h3>
        {aiMode === 'off' && <p className="note">AI is not set up. Add <code>AI_API_KEY</code> to <code>server/.env</code> and restart the server. Static checks above work without it.</p>}
        {aiMode === 'demo' && <p className="note">Demo mode: answers are simple examples, not real AI.</p>}
        <div className="row">
          <label htmlFor="focus">Improve</label>
          <select id="focus" value={focus} onChange={(e) => setFocus(e.target.value)}>
            <option value="all">Clarity, naming and structure</option>
            <option value="clarity">Clarity</option>
            <option value="naming">Naming</option>
            <option value="structure">Structure</option>
          </select>
        </div>
        <button className="btn primary block" disabled={!aiReady || !selection.trim() || ai.state === 'loading'} onClick={() => ask(selection)}>
          {ai.state === 'loading' ? 'Asking the AI…' : !aiReady ? 'AI is not set up' : selection.trim() ? `Suggest improvements for ${selection.split('\n').length} selected line${selection.includes('\n') ? 's' : ''}` : 'Select some code first'}
        </button>
        {ai.state === 'error' && <p className="error" role="alert">{ai.message}</p>}
        {ai.state === 'done' && <Suggestion code={ai.code} res={ai.res} />}
      </section>
    </aside>
  );
}

function Tile({ label, value, limit }) {
  const over = value > limit;
  return (
    <div className={`tile ${over ? 'over' : ''}`}>
      <dt>{label}</dt>
      <dd>{value}{over && <span className="sr-only"> (above the limit of {limit})</span>}</dd>
      <div className="bar" aria-hidden="true"><i style={{ width: `${Math.min(100, (value / (limit * 1.5)) * 100)}%` }} /></div>
    </div>
  );
}

function FileList({ title, items, onSelect, empty }) {
  return (
    <div>
      <h4>{title}</h4>
      {items.length === 0 ? <p className="muted small">{empty}</p> : <ul className="plain-list">{items.map((p) => <li key={p}><button className="link mono" onClick={() => onSelect(p)}>{p}</button></li>)}</ul>}
    </div>
  );
}

function Suggestion({ code, res }) {
  const [copied, setCopied] = useState(false);
  const { left, right } = diffLines(code, res.suggestedCode);
  const col = (rows, title) => (
    <div className="diff-col">
      <h4>{title}</h4>
      <pre className="mono">{rows.map((r, i) => <div key={i} className={`dl ${r.k}`}>{r.t || ' '}</div>)}</pre>
    </div>
  );
  return (
    <div className="suggestion">
      <p className="note">AI can be wrong. Read it, test it, then copy it yourself. Your files were not changed.</p>
      <div className="diff">{col(left, 'Your code')}{col(right, 'Suggestion')}</div>
      <p className="explain">{res.explanation}</p>
      <button className="btn small ghost" onClick={async () => { try { await navigator.clipboard.writeText(res.suggestedCode); setCopied(true); setTimeout(() => setCopied(false), 1600); } catch { /* clipboard blocked */ } }}>{copied ? 'Copied' : 'Copy suggestion'}</button>
    </div>
  );
}
