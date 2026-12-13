import React, { useState } from 'react';
import { api } from '../api.js';
import { diffLines } from '../lib/diff.js';
import { plural } from '../lib/issues.js';

const line = (c) => `${plural(c.error, 'error')}, ${plural(c.warning, 'warning')}, ${plural(c.info, 'tip')}`;

/**
 * "Fix all problems with AI": the AI writes a corrected file, then CodeLens checks that file
 * with its own analyzer, so the "after" numbers are measured, not promised.
 */
export default function FixPanel({ code, filename, aiMode, onReplace }) {
  const [st, setSt] = useState({ state: 'idle' });
  const [copied, setCopied] = useState(false);
  const ready = aiMode === 'live' || aiMode === 'demo';

  async function run() {
    setSt({ state: 'loading' });
    try { setSt({ state: 'done', res: await api.fix({ code, filename }) }); }
    catch (e) { setSt({ state: 'error', message: e.message }); }
  }

  const res = st.state === 'done' ? st.res : null;
  const clean = res && res.remaining.length === 0;
  let diff = null;
  if (res && res.changed) diff = diffLines(code, res.fixedCode);

  return (
    <div className="fixpanel">
      <button className="btn primary block" onClick={run} disabled={!ready || !code.trim() || st.state === 'loading'}>
        {st.state === 'loading' ? 'Fixing and re-checking… this can take up to a minute' : 'Fix all problems with AI'}
      </button>
      {!ready && <p className="note">AI is off. Add <code>AI_API_KEY</code> to <code>server/.env</code> and restart the server (or set <code>AI_MOCK=true</code> for demo mode).</p>}
      {st.state === 'error' && <p className="error" role="alert">{st.message}</p>}

      {res && (
        <div className="fix-result" aria-live="polite">
          {res.mock && <p className="note">Demo mode: only simple automatic fixes were applied, not real AI.</p>}
          <div className={`fix-verdict ${clean ? 'good' : 'part'}`}>
            <strong>{!res.changed ? 'Nothing to fix' : clean ? 'Fixed. CodeLens found no problems in the new code.' : 'Improved, but some problems remain'}</strong>
            <span>Before: {line(res.before)}</span>
            <span>After: {line(res.after)} <em>(checked by CodeLens, not by the AI)</em></span>
          </div>
          {res.remaining.length > 0 && (
            <ul className="remaining">
              {res.remaining.map((i, k) => <li key={k}>line {i.line}: {i.title}</li>)}
            </ul>
          )}
          {diff && (
            <div className="diff">
              {[[diff.left, 'Your code'], [diff.right, 'Corrected code']].map(([rows, title]) => (
                <div className="diff-col" key={title}>
                  <h4>{title}</h4>
                  <pre className="mono">{rows.map((r, i) => <div key={i} className={`dl ${r.k}`}>{r.t || ' '}</div>)}</pre>
                </div>
              ))}
            </div>
          )}
          <p className="explain">{res.explanation}</p>
          <p className="muted small">AI can make assumptions, for example about a missing variable. Read the explanation and test the code before you rely on it.</p>
          {res.changed && (
            <div className="fix-actions">
              {onReplace && <button className="btn small primary" onClick={() => onReplace(res.fixedCode)}>Replace my code with this</button>}
              <button className="btn small ghost" onClick={async () => { try { await navigator.clipboard.writeText(res.fixedCode); setCopied(true); setTimeout(() => setCopied(false), 1600); } catch { /* clipboard blocked */ } }}>{copied ? 'Copied' : 'Copy corrected code'}</button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
