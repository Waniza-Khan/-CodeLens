import React, { useMemo, useState } from 'react';

export const FLAG_LABEL = { 'high-fan-in': 'Many dependents', 'high-fan-out': 'Many imports', 'large-file': 'Large file', 'high-complexity': 'Complex', circular: 'In a loop' };

const COLS = [
  { key: 'path', label: 'File' },
  { key: 'issues', label: 'Problems', num: true },
  { key: 'fanIn', label: 'Imported by', num: true },
  { key: 'fanOut', label: 'Imports', num: true },
  { key: 'loc', label: 'Lines', num: true },
  { key: 'complexity', label: 'Complexity', num: true },
  { key: 'flags', label: 'Flags' }
];

export function FilesTable({ nodes, otherFiles = [], issuesByFile, thresholds, selected, onSelect, onReview, reviewing, aiReady, query }) {
  const [sort, setSort] = useState({ key: 'issues', dir: -1 });
  const [onlyFlagged, setOnlyFlagged] = useState(false);

  const rows = useMemo(() => {
    const q = (query || '').trim().toLowerCase();
    const withIssues = nodes.map((n) => ({ ...n, issues: (issuesByFile.get(n.path) || []).length }));
    const r = withIssues.filter((n) => (!onlyFlagged || n.flags.length || n.issues) && (!q || n.path.toLowerCase().includes(q)));
    const val = (n) => (sort.key === 'flags' ? n.flags.length : n[sort.key]);
    return r.sort((a, b) => (val(a) > val(b) ? 1 : val(a) < val(b) ? -1 : 0) * sort.dir);
  }, [nodes, sort, onlyFlagged, query, issuesByFile]);

  const over = (n, k, t) => n[k] > thresholds[t];

  return (
    <div className="table-wrap">
      <div className="table-tools">
        <label className="check"><input type="checkbox" checked={onlyFlagged} onChange={(e) => setOnlyFlagged(e.target.checked)} /> Only files with problems</label>
        <span className="muted small">{rows.length} of {nodes.length} files</span>
      </div>
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              {COLS.map((c) => (
                <th key={c.key} className={c.num ? 'num' : ''} aria-sort={sort.key === c.key ? (sort.dir === 1 ? 'ascending' : 'descending') : 'none'}>
                  <button className="th-btn" onClick={() => setSort((s) => ({ key: c.key, dir: s.key === c.key ? -s.dir : -1 }))}>{c.label}{sort.key === c.key ? (sort.dir === 1 ? ' ▲' : ' ▼') : ''}</button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((n) => (
              <tr key={n.path} className={selected === n.path ? 'selected' : ''}>
                <td><button className="link mono" onClick={() => onSelect(n.path)}>{n.path}</button></td>
                <td className={`num ${n.issues ? 'over' : ''}`}>{n.issues}</td>
                <td className={`num ${over(n, 'fanIn', 'fanIn') ? 'over' : ''}`}>{n.fanIn}</td>
                <td className={`num ${over(n, 'fanOut', 'fanOut') ? 'over' : ''}`}>{n.fanOut}</td>
                <td className={`num ${over(n, 'loc', 'loc') ? 'over' : ''}`}>{n.loc}</td>
                <td className={`num ${over(n, 'complexity', 'complexity') ? 'over' : ''}`}>{n.complexity}</td>
                <td>{n.flags.map((f) => <span key={f} className={`chip ${f === 'circular' || f === 'high-complexity' ? 'high' : 'warn'}`}>{FLAG_LABEL[f]}</span>)}</td>
              </tr>
            ))}
            {rows.length === 0 && <tr><td colSpan={COLS.length} className="empty-cell">No files match.</td></tr>}
          </tbody>
        </table>
      </div>

      {otherFiles.length > 0 && (
        <div className="other-files">
          <h3>Other files</h3>
          <p className="muted small">Static checks cover JavaScript only. These files can be reviewed by AI instead.</p>
          <ul className="plain-list">
            {otherFiles.map((f) => (
              <li key={f.path} className="other-row">
                <button className="link mono" onClick={() => onSelect(f.path)}>{f.path}</button>
                <button className="btn tiny ghost" disabled={!aiReady || reviewing === f.path} onClick={() => onReview(f.path)}>{reviewing === f.path ? 'Reviewing…' : aiReady ? 'Review with AI' : 'AI is off'}</button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

export function CyclesList({ cycles, onSelect }) {
  if (!cycles.length) {
    return <div className="empty good"><h3>No circular dependencies</h3><p>No group of files imports each other in a loop.</p></div>;
  }
  return (
    <ol className="cycles">
      {cycles.map((c, i) => (
        <li key={i}>
          <h3>Loop of {c.length} files</h3>
          <p className="muted small">These files depend on each other, so none of them can be understood or tested alone. Move the shared code into a separate file that both import.</p>
          <div className="cycle-path">
            {[...c, c[0]].map((p, k) => (
              <React.Fragment key={k}>
                <button className="link mono" onClick={() => onSelect(p)}>{p}</button>
                {k < c.length && <span className="arrow" aria-hidden="true">→</span>}
              </React.Fragment>
            ))}
          </div>
        </li>
      ))}
    </ol>
  );
}

export function ImpactBanner({ impact, onClear, onSelect }) {
  const list = (items) => <ul className="plain-list">{items.map((p) => <li key={p}><button className="link mono" onClick={() => onSelect(p)}>{p}</button></li>)}</ul>;
  return (
    <div className="impact-banner" role="status">
      <div className="impact-head">
        <div>
          <h3>Changing <span className="mono">{impact.file}</span> may affect {impact.total} {impact.total === 1 ? 'file' : 'files'}</h3>
          <p className="muted small">{impact.note}</p>
        </div>
        <button className="btn small ghost" onClick={onClear}>Clear</button>
      </div>
      {impact.total === 0 ? <p>No other file imports this one.</p> : (
        <div className="two-col">
          <div><h4>Direct ({impact.direct.length})</h4>{list(impact.direct)}</div>
          <div><h4>Indirect ({impact.indirect.length})</h4>{impact.indirect.length ? list(impact.indirect) : <p className="muted small">None.</p>}</div>
        </div>
      )}
    </div>
  );
}
