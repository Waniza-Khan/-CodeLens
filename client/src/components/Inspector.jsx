import React, { useEffect, useRef, useState } from 'react';
import { api } from '../api.js';

export const FLAG_INFO = {
  'high-fan-in': 'Many files import this one, so a change here can spread widely.',
  'high-fan-out': 'This file imports many others, so it is tightly coupled to the project.',
  'large-file': 'This file is long. Consider splitting it by responsibility.',
  'high-complexity': 'Many decision paths make this file harder to read and test.',
  circular: 'This file is part of a circular dependency.'
};
export const FLAG_LABEL = {
  'high-fan-in': 'High fan-in',
  'high-fan-out': 'High fan-out',
  'large-file': 'Large file',
  'high-complexity': 'High complexity',
  circular: 'Circular'
};

export default function Inspector({ projectId, node, edges, thresholds, onSelect, onImpact, impactActive, onClose }) {
  const [source, setSource] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [selection, setSelection] = useState('');
  const [focus, setFocus] = useState('all');
  const [ai, setAi] = useState({ state: 'idle' });
  const codeRef = useRef(null);

  useEffect(() => {
    setSource(null); setLoadError(''); setSelection(''); setAi({ state: 'idle' });
    let live = true;
    api.file(projectId, node.path).then((f) => live && setSource(f.content)).catch((e) => live && setLoadError(e.message));
    return () => { live = false; };
  }, [projectId, node.path]);

  const imports = edges.filter((e) => e.source === node.path).map((e) => e.target);
  const importedBy = edges.filter((e) => e.target === node.path).map((e) => e.source);

  function captureSelection() {
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || !codeRef.current) return setSelection('');
    if (!codeRef.current.contains(sel.anchorNode)) return;
    setSelection(sel.toString());
  }

  async function ask() {
    setAi({ state: 'loading' });
    try {
      const res = await api.suggest(projectId, { code: selection, filePath: node.path, focus });
      setAi({ state: 'done', res });
    } catch (e) {
      setAi({ state: 'error', message: e.message });
    }
  }

  const lines = source ? source.split('\n') : [];

  return (
    <aside className="inspector" aria-label={`Details for ${node.path}`}>
      <header className="inspector-head">
        <div>
          <h2 className="mono path">{node.path}</h2>
          {node.parseError && <p className="note warn-note">Could not fully read this file: {node.parseError}</p>}
        </div>
        <button className="icon-btn" onClick={onClose} aria-label="Close details">×</button>
      </header>

      <dl className="metrics">
        <Metric label="Imported by" value={node.fanIn} limit={thresholds.fanIn} hint="fan-in" />
        <Metric label="Imports" value={node.fanOut} limit={thresholds.fanOut} hint="fan-out" />
        <Metric label="Lines of code" value={node.loc} limit={thresholds.loc} />
        <Metric label="Complexity" value={node.complexity} limit={thresholds.complexity} hint="cyclomatic" />
      </dl>

      {node.flags.length > 0 && (
        <section>
          <h3>Worth a review</h3>
          <ul className="flag-list">
            {node.flags.map((f) => (
              <li key={f}><span className={`chip ${f === 'circular' || f === 'high-complexity' ? 'high' : 'warn'}`}>{FLAG_LABEL[f]}</span> {FLAG_INFO[f]}</li>
            ))}
          </ul>
          <p className="muted small">Flags are prompts to review, not proof of poor quality.</p>
        </section>
      )}

      <section>
        <button className={`btn ${impactActive ? 'secondary' : 'primary'} block`} onClick={() => onImpact(node.path)}>
          {impactActive ? 'Showing impact on graph' : 'Show change impact'}
        </button>
      </section>

      <section className="two-col">
        <FileList title={`Imports (${imports.length})`} items={imports} onSelect={onSelect} empty="Imports no other project files." />
        <FileList title={`Imported by (${importedBy.length})`} items={importedBy} onSelect={onSelect} empty="No project file imports this." />
      </section>

      <section>
        <h3>Source</h3>
        <p className="muted small">Select lines of code, then ask for suggestions.</p>
        {loadError && <p className="error" role="alert">{loadError}</p>}
        {!source && !loadError && <p className="muted">Loading source…</p>}
        {source && (
          <div className="code" ref={codeRef} onMouseUp={captureSelection} onKeyUp={captureSelection}>
            <div className="gutter" aria-hidden="true">{lines.map((_, i) => <span key={i}>{i + 1}</span>)}</div>
            <pre tabIndex={0}><code>{source}</code></pre>
          </div>
        )}
      </section>

      <section className="ai-ask">
        <h3>AI suggestions</h3>
        <div className="row">
          <label htmlFor="focus" className="small">Focus on</label>
          <select id="focus" value={focus} onChange={(e) => setFocus(e.target.value)}>
            <option value="all">Clarity, naming and structure</option>
            <option value="clarity">Clarity</option>
            <option value="naming">Naming</option>
            <option value="structure">Structure</option>
          </select>
        </div>
        <button className="btn primary block" disabled={!selection.trim() || ai.state === 'loading'} onClick={ask}>
          {ai.state === 'loading' ? 'Asking AI…' : selection.trim() ? `Suggest improvements (${selection.length} characters)` : 'Select code to enable'}
        </button>
        {ai.state === 'error' && <p className="error" role="alert">{ai.message}</p>}
        {ai.state === 'done' && <Suggestion original={selection} res={ai.res} />}
      </section>
    </aside>
  );
}

function Metric({ label, value, limit, hint }) {
  const over = value > limit;
  return (
    <div className={`metric ${over ? 'over' : ''}`}>
      <dt>{label}{hint && <span className="muted small"> ({hint})</span>}</dt>
      <dd>{value}{over && <span className="sr-only"> (above threshold {limit})</span>}</dd>
      <div className="bar" aria-hidden="true"><i style={{ width: `${Math.min(100, (value / (limit * 1.5)) * 100)}%` }} /></div>
    </div>
  );
}

function FileList({ title, items, onSelect, empty }) {
  return (
    <div>
      <h3>{title}</h3>
      {items.length === 0 ? <p className="muted small">{empty}</p> : (
        <ul className="plain-list">
          {items.map((p) => <li key={p}><button className="link mono" onClick={() => onSelect(p)}>{p}</button></li>)}
        </ul>
      )}
    </div>
  );
}

function Suggestion({ original, res }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="suggestion">
      <p className="note">AI suggestions can be wrong. Review and test before using. Nothing in your project was changed.</p>
      <div className="compare">
        <div><h4>Your code</h4><pre className="mono"><code>{original}</code></pre></div>
        <div><h4>Suggestion</h4><pre className="mono"><code>{res.suggestedCode}</code></pre></div>
      </div>
      <p className="explain">{res.explanation}</p>
      <button className="btn secondary" onClick={async () => { await navigator.clipboard.writeText(res.suggestedCode); setCopied(true); setTimeout(() => setCopied(false), 1500); }}>
        {copied ? 'Copied' : 'Copy suggestion'}
      </button>
    </div>
  );
}
