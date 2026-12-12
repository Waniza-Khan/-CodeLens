import React, { useMemo, useState } from 'react';
import { FLAG_LABEL } from './Inspector.jsx';

const COLS = [
  { key: 'path', label: 'File' },
  { key: 'fanIn', label: 'Imported by', num: true },
  { key: 'fanOut', label: 'Imports', num: true },
  { key: 'loc', label: 'Lines', num: true },
  { key: 'complexity', label: 'Complexity', num: true },
  { key: 'flags', label: 'Flags' }
];

export function FilesTable({ nodes, thresholds, selected, onSelect, query }) {
  const [sort, setSort] = useState({ key: 'flags', dir: -1 });
  const [onlyFlagged, setOnlyFlagged] = useState(false);

  const rows = useMemo(() => {
    const q = (query || '').trim().toLowerCase();
    let r = nodes.filter((n) => (!onlyFlagged || n.flags.length) && (!q || n.path.toLowerCase().includes(q)));
    r = [...r].sort((a, b) => {
      const va = sort.key === 'flags' ? a.flags.length : a[sort.key];
      const vb = sort.key === 'flags' ? b.flags.length : b[sort.key];
      return (va > vb ? 1 : va < vb ? -1 : 0) * sort.dir;
    });
    return r;
  }, [nodes, sort, onlyFlagged, query]);

  const over = (n, k, t) => n[k] > thresholds[t];

  return (
    <div className="table-wrap">
      <div className="table-tools">
        <label className="check"><input type="checkbox" checked={onlyFlagged} onChange={(e) => setOnlyFlagged(e.target.checked)} /> Show only flagged files</label>
        <span className="muted small">{rows.length} of {nodes.length} files</span>
      </div>
      <table>
        <thead>
          <tr>
            {COLS.map((c) => (
              <th key={c.key} className={c.num ? 'num' : ''} aria-sort={sort.key === c.key ? (sort.dir === 1 ? 'ascending' : 'descending') : 'none'}>
                <button className="th-btn" onClick={() => setSort((s) => ({ key: c.key, dir: s.key === c.key ? -s.dir : -1 }))}>
                  {c.label}{sort.key === c.key ? (sort.dir === 1 ? ' ▲' : ' ▼') : ''}
                </button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((n) => (
            <tr key={n.path} className={selected === n.path ? 'selected' : ''}>
              <td><button className="link mono" onClick={() => onSelect(n.path)}>{n.path}</button></td>
              <td className={`num ${over(n, 'fanIn', 'fanIn') ? 'over' : ''}`}>{n.fanIn}</td>
              <td className={`num ${over(n, 'fanOut', 'fanOut') ? 'over' : ''}`}>{n.fanOut}</td>
              <td className={`num ${over(n, 'loc', 'loc') ? 'over' : ''}`}>{n.loc}</td>
              <td className={`num ${over(n, 'complexity', 'complexity') ? 'over' : ''}`}>{n.complexity}</td>
              <td>{n.flags.map((f) => <span key={f} className={`chip ${f === 'circular' || f === 'high-complexity' ? 'high' : 'warn'}`}>{FLAG_LABEL[f]}</span>)}</td>
            </tr>
          ))}
          {rows.length === 0 && <tr><td colSpan={6} className="empty">No files match.</td></tr>}
        </tbody>
      </table>
    </div>
  );
}

export function CyclesList({ cycles, onSelect }) {
  if (!cycles.length) {
    return (
      <div className="empty-state">
        <h3>No circular dependencies found</h3>
        <p>No group of files imports each other in a loop.</p>
      </div>
    );
  }
  return (
    <ol className="cycles">
      {cycles.map((c, i) => (
        <li key={i}>
          <h3>Cycle of {c.length} files</h3>
          <p className="muted small">These files depend on each other, directly or through others. Break the loop by moving shared code into a separate file.</p>
          <ul className="plain-list">
            {c.map((p) => <li key={p}><button className="link mono" onClick={() => onSelect(p)}>{p}</button></li>)}
          </ul>
        </li>
      ))}
    </ol>
  );
}

export function ImpactBanner({ impact, onClear, onSelect }) {
  return (
    <div className="impact-banner" role="status">
      <div className="impact-head">
        <div>
          <h3>Changing <span className="mono">{impact.file}</span> may affect {impact.total} {impact.total === 1 ? 'file' : 'files'}</h3>
          <p className="muted small">{impact.note}</p>
        </div>
        <button className="btn secondary" onClick={onClear}>Clear</button>
      </div>
      {impact.total === 0 ? <p>No other file imports this one.</p> : (
        <div className="two-col">
          <div><h4>Direct ({impact.direct.length})</h4><ul className="plain-list">{impact.direct.map((p) => <li key={p}><button className="link mono" onClick={() => onSelect(p)}>{p}</button></li>)}</ul></div>
          <div><h4>Indirect ({impact.indirect.length})</h4>{impact.indirect.length ? <ul className="plain-list">{impact.indirect.map((p) => <li key={p}><button className="link mono" onClick={() => onSelect(p)}>{p}</button></li>)}</ul> : <p className="muted small">None.</p>}</div>
        </div>
      )}
    </div>
  );
}
