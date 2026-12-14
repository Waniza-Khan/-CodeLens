import React, { useMemo, useState } from 'react';
import { SEV_LABEL } from '../lib/issues.js';

export default function IssueList({ issues, onOpen, onAskAi, aiReady, compact = false, emptyText }) {
  const [filter, setFilter] = useState('all');
  const [q, setQ] = useState('');
  const counts = useMemo(() => issues.reduce((c, i) => ({ ...c, [i.severity]: (c[i.severity] || 0) + 1 }), {}), [issues]);

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return issues.filter((i) => (filter === 'all' || i.severity === filter) && (!needle || `${i.file} ${i.title} ${i.message}`.toLowerCase().includes(needle)));
  }, [issues, filter, q]);

  if (!issues.length) {
    return (
      <div className="empty good">
        <h3>No problems found</h3>
        <p>{emptyText || 'Nothing to flag. CodeLens checks syntax, undefined names, unused code, complexity and circular imports.'}</p>
      </div>
    );
  }

  return (
    <div className="issues">
      {!compact && (
        <div className="issue-tools">
          <div className="seg" role="group" aria-label="Filter by severity">
            {[['all', `All ${issues.length}`], ['error', `Errors ${counts.error || 0}`], ['warning', `Warnings ${counts.warning || 0}`], ['info', `Tips ${counts.info || 0}`]].map(([k, l]) => (
              <button key={k} aria-pressed={filter === k} className={filter === k ? 'on' : ''} onClick={() => setFilter(k)}>{l}</button>
            ))}
          </div>
          <input type="search" className="field" placeholder="Filter by file or text" aria-label="Filter issues" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
      )}
      <ul className="issue-list">
        {shown.map((i) => (
          <li key={i.id} className={`issue sev-${i.severity}`}>
            <button className="issue-main" onClick={() => onOpen(i)} title={`${i.title}\n${i.message}${i.fix ? `\nTry: ${i.fix}` : ''}`}>
              <span className="issue-top">
                <span className="sev-tag"><i className={`sev ${i.severity}`} />{SEV_LABEL[i.severity]}{i.category === 'ai' && <em>AI</em>}</span>
                <strong>{i.title}</strong>
                <span className="where mono">{i.file}:{i.line}</span>
              </span>
              {!compact && <span className="why">{i.message}</span>}
              {!compact && <span className="fix">{i.fix ? <><b>Try:</b> {i.fix}</> : ' '}</span>}
            </button>
            {onAskAi && aiReady && i.rule !== 'syntax' && i.category !== 'ai' && (
              <button className="btn tiny ghost" onClick={() => onAskAi(i)}>Fix with AI</button>
            )}
          </li>
        ))}
        {!shown.length && <li className="muted pad">No issues match that filter.</li>}
      </ul>
    </div>
  );
}
