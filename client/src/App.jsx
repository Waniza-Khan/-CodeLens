import React, { useCallback, useEffect, useState } from 'react';
import { api } from './api.js';
import Upload from './components/Upload.jsx';
import GraphView from './components/GraphView.jsx';
import Inspector from './components/Inspector.jsx';
import { FilesTable, CyclesList, ImpactBanner } from './components/Tables.jsx';

function useTheme() {
  const [theme, setTheme] = useState(() => document.documentElement.dataset.theme || 'light');
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try { localStorage.setItem('codelens-theme', theme); } catch { /* ignore */ }
  }, [theme]);
  return [theme, () => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))];
}

export default function App() {
  const [theme, toggleTheme] = useTheme();
  const [projects, setProjects] = useState([]);
  const [project, setProject] = useState(null);
  const [selected, setSelected] = useState(null);
  const [impact, setImpact] = useState(null);
  const [tab, setTab] = useState('graph');
  const [query, setQuery] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const refreshList = useCallback(() => api.list().then(setProjects).catch((e) => setError(e.message)), []);
  useEffect(() => { refreshList(); }, [refreshList]);

  const open = useCallback(async (id) => {
    setError(''); setLoading(true);
    try {
      const p = await api.get(id);
      setProject(p); setSelected(null); setImpact(null); setTab('graph'); setQuery('');
      refreshList();
    } catch (e) { setError(e.message); } finally { setLoading(false); }
  }, [refreshList]);

  async function remove(id) {
    if (!window.confirm('Delete this project and its saved suggestions?')) return;
    try {
      await api.remove(id);
      if (project && project._id === id) setProject(null);
      refreshList();
    } catch (e) { setError(e.message); }
  }

  async function showImpact(path) {
    try { setImpact(await api.impact(project._id, path)); setTab('graph'); } catch (e) { setError(e.message); }
  }

  const node = project && selected ? project.nodes.find((n) => n.path === selected) : null;

  return (
    <div className="app">
      <header className="topbar">
        <button className="brand" onClick={() => setProject(null)} aria-label="CodeLens home">
          <svg width="26" height="26" viewBox="0 0 26 26" aria-hidden="true">
            <circle cx="11" cy="11" r="7.5" fill="none" stroke="currentColor" strokeWidth="2.2" />
            <path d="M16.5 16.5 23 23" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
            <circle cx="8.5" cy="9" r="1.6" fill="var(--accent)" /><circle cx="13.5" cy="12.5" r="1.6" fill="var(--accent)" />
            <path d="M8.5 9 13.5 12.5" stroke="var(--accent)" strokeWidth="1.2" />
          </svg>
          <span>CodeLens</span>
        </button>
        {project && <span className="project-title" title={project.name}>{project.name}</span>}
        <div className="spacer" />
        <button className="btn ghost" onClick={() => setProject(null)}>New analysis</button>
        <button className="btn ghost" onClick={toggleTheme} aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}>
          {theme === 'dark' ? 'Light theme' : 'Dark theme'}
        </button>
      </header>

      {error && <div className="banner error" role="alert">{error}<button className="icon-btn" onClick={() => setError('')} aria-label="Dismiss">×</button></div>}

      {!project ? (
        <main className="home">
          <section className="intro">
            <h1>See how your JavaScript project fits together</h1>
            <p>Upload a project to get a map of which files depend on which, a list of files worth reviewing, and an estimate of what a change could break.</p>
            <Upload onDone={open} />
          </section>
          <section className="recent" aria-labelledby="recent-h">
            <h2 id="recent-h">Saved projects</h2>
            {projects.length === 0 ? (
              <div className="empty-state"><p>Projects you analyze are saved here, so you can reopen them without uploading again.</p></div>
            ) : (
              <ul className="project-list">
                {projects.map((p) => (
                  <li key={p._id}>
                    <button className="project-card" onClick={() => open(p._id)} disabled={loading}>
                      <strong>{p.name}</strong>
                      <span className="muted small">{p.summary?.files} files · {p.summary?.cycleCount} cycles · {p.summary?.flaggedFiles} flagged</span>
                      <span className="muted small">{new Date(p.createdAt).toLocaleDateString()}</span>
                    </button>
                    <button className="icon-btn" onClick={() => remove(p._id)} aria-label={`Delete ${p.name}`}>×</button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </main>
      ) : (
        <main className="workspace">
          <SummaryStrip s={project.summary} />
          <div className="toolbar">
            <div className="tabs" role="tablist" aria-label="Views">
              {[['graph', 'Graph'], ['files', `Files (${project.nodes.length})`], ['cycles', `Circular dependencies (${project.cycles.length})`]].map(([k, l]) => (
                <button key={k} role="tab" aria-selected={tab === k} className={`tab ${tab === k ? 'on' : ''}`} onClick={() => setTab(k)}>{l}</button>
              ))}
            </div>
            <input className="search" type="search" placeholder="Find a file" aria-label="Find a file" value={query} onChange={(e) => setQuery(e.target.value)} />
          </div>

          <div className={`stage ${node ? 'with-inspector' : ''}`}>
            <section className="panel" aria-label="Main view">
              {impact && <ImpactBanner impact={impact} onClear={() => setImpact(null)} onSelect={setSelected} />}
              {tab === 'graph' && (
                <GraphView nodes={project.nodes} edges={project.edges} thresholds={project.summary.thresholds}
                  selected={selected} onSelect={setSelected} impact={impact} query={query} />
              )}
              {tab === 'files' && <FilesTable nodes={project.nodes} thresholds={project.summary.thresholds} selected={selected} onSelect={setSelected} query={query} />}
              {tab === 'cycles' && <CyclesList cycles={project.cycles} onSelect={setSelected} />}
            </section>
            {node && (
              <Inspector key={node.path} projectId={project._id} node={node} edges={project.edges}
                thresholds={project.summary.thresholds} onSelect={setSelected}
                onImpact={showImpact} impactActive={impact?.file === node.path} onClose={() => setSelected(null)} />
            )}
          </div>
        </main>
      )}
    </div>
  );
}

function SummaryStrip({ s }) {
  const items = [
    ['Files', s.files],
    ['Dependencies', s.edges],
    ['Lines of code', s.totalLoc.toLocaleString()],
    ['Average complexity', s.avgComplexity],
    ['Circular dependencies', s.cycleCount, s.cycleCount > 0 ? 'high' : ''],
    ['Files to review', s.flaggedFiles, s.flaggedFiles > 0 ? 'warn' : '']
  ];
  return (
    <dl className="summary">
      {items.map(([l, v, tone]) => (
        <div key={l} className={`stat ${tone || ''}`}><dt>{l}</dt><dd>{v}</dd></div>
      ))}
    </dl>
  );
}
