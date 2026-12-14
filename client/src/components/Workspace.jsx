import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../api.js';
import { gsap, prefersReducedMotion } from '../lib/motion.js';
import { groupByFile, extOf } from '../lib/issues.js';
import { impactOf } from '../lib/graph.js';
import HealthRing from './HealthRing.jsx';
import IssueList from './IssueList.jsx';
import GraphView from './GraphView.jsx';
import Drawer from './Drawer.jsx';
import { FilesTable, CyclesList, ImpactBanner } from './Tables.jsx';

const LANG = { py: 'python', java: 'java', ts: 'typescript', tsx: 'typescript', html: 'html', css: 'css', json: 'json', php: 'php', c: 'c', cpp: 'c++', cs: 'c#', go: 'go', rb: 'ruby', rs: 'rust' };

export default function Workspace({ session, aiMode, onClose, onError }) {
  const [tab, setTab] = useState('issues');
  const [selected, setSelected] = useState(null);
  const [line, setLine] = useState(null);
  const [nonce, setNonce] = useState(0);
  const [impact, setImpact] = useState(null);
  const [query, setQuery] = useState('');
  const [extra, setExtra] = useState([]); // AI-found issues for non-JS files
  const [reviewing, setReviewing] = useState('');
  const [autoAsk, setAutoAsk] = useState(null);
  const root = useRef(null);
  const aiReady = aiMode === 'live' || aiMode === 'demo';
  const { summary } = session;

  const allIssues = useMemo(() => [...session.issues, ...extra], [session.issues, extra]);
  const issuesByFile = useMemo(() => groupByFile(allIssues), [allIssues]);
  const nodeByPath = useMemo(() => new Map(session.nodes.map((n) => [n.path, n])), [session.nodes]);
  const counts = useMemo(() => allIssues.reduce((c, i) => ({ ...c, [i.severity]: c[i.severity] + 1 }), { error: 0, warning: 0, info: 0 }), [allIssues]);

  useEffect(() => {
    if (prefersReducedMotion()) return undefined;
    const ctx = gsap.context(() => {
      gsap.from('.ws-stat', { opacity: 0, y: 12, duration: 0.5, stagger: 0.05, ease: 'power3.out', clearProps: 'transform,opacity' });
    }, root);
    return () => ctx.revert();
  }, [session]);

  const q = query.trim().toLowerCase();
  const allPaths = useMemo(() => [...session.nodes.map((n) => n.path), ...(session.otherFiles || []).map((f) => (typeof f === 'string' ? f : f.path))], [session]);
  const matchCount = q ? allPaths.filter((p) => p.toLowerCase().includes(q)).length : allPaths.length;
  const notFound = q !== '' && matchCount === 0;
  const notFoundBox = (
    <div className="empty" role="alert">
      <h3>File not found</h3>
      <p>No file in this {session.nodes.length + (session.otherFiles || []).length > 1 ? 'project' : 'report'} has "{query.trim()}" in its name. Check the spelling or clear the search.</p>
      <button className="btn small ghost" onClick={() => setQuery('')}>Clear search</button>
    </div>
  );

  const getFile = useCallback(async (path) => {
    if (session.files && session.files[path] != null) return session.files[path];
    if (!session.id) throw new Error('This file is not available.');
    return (await api.file(session.id, path)).content;
  }, [session]);

  const openFile = (path, ln = null) => { setSelected(path); setLine(ln); setNonce((n) => n + 1); };
  const openIssue = (i) => openFile(i.file, i.line);

  function askAi(issue) {
    const fn = (nodeByPath.get(issue.file)?.functions || []).find((f) => issue.line >= f.line && issue.line <= f.endLine && issue.rule === 'complexity');
    getFile(issue.file).then((content) => {
      const lines = content.split('\n');
      const from = fn ? fn.line : Math.max(1, issue.line - 3);
      const to = fn ? fn.endLine : Math.min(lines.length, issue.line + 3);
      openFile(issue.file, issue.line);
      setAutoAsk({ path: issue.file, code: lines.slice(from - 1, to).join('\n'), problem: `line ${issue.line}: ${issue.title}. ${issue.message}`, nonce: Date.now() });
    }).catch((e) => onError(e.message));
  }

  function showImpact(path) {
    setImpact(impactOf(path, session.edges, session.nodes));
    setTab('graph');
  }

  async function reviewOther(path) {
    setReviewing(path);
    try {
      const code = await getFile(path);
      const res = await api.review({ code, filename: path, language: LANG[extOf(path)] || extOf(path) });
      setExtra((prev) => [...prev.filter((i) => i.file !== path), ...res.issues.map((i, k) => ({ ...i, id: `ai-${path}-${k}`, file: path }))]);
      setTab('issues');
    } catch (e) { onError(e.message); } finally { setReviewing(''); }
  }

  const selNode = selected ? nodeByPath.get(selected) : null;
  const hasPanel = !!selected;
  const tabs = [['issues', `Issues (${allIssues.length})`], ['graph', 'Graph'], ['files', `Files (${session.nodes.length + (session.otherFiles ? session.otherFiles.length : 0)})`], ['cycles', `Loops (${session.cycles.length})`]];

  return (
    <section className="workspace" id="report" ref={root} aria-labelledby="ws-h">
      <div className="ws-head">
        <div>
          <h2 id="ws-h">Report: {session.name}</h2>
          <p className="muted">{session.id ? 'Saved. You can reopen it from "Saved projects".' : 'Not saved. Upload a ZIP or files to keep a project.'}</p>
        </div>
        <button className="btn small ghost" onClick={onClose}>Close report</button>
      </div>

      <div className="ws-summary">
        <div className="ws-stat score"><HealthRing score={summary.healthScore} /><p className="muted small">Health score out of 100</p></div>
        <Stat label="Errors" value={counts.error} tone={counts.error ? 'error' : ''} hint="Will likely break the code" />
        <Stat label="Warnings" value={counts.warning} tone={counts.warning ? 'warning' : ''} hint="Risky or messy" />
        <Stat label="Tips" value={counts.info} hint="Small improvements" />
        <Stat label="Loops" value={summary.cycleCount} tone={summary.cycleCount ? 'error' : ''} hint="Circular dependencies" />
        <Stat label="Files" value={summary.files} hint={`${summary.totalLoc.toLocaleString()} lines of code`} />
      </div>

      <div className="ws-toolbar">
        <div className="tabs" role="tablist" aria-label="Report views">
          {tabs.map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>)}
        </div>
        <input type="search" className="field" placeholder="Find a file" aria-label="Find a file" value={query} onChange={(e) => setQuery(e.target.value)} />
      </div>

      <div className={`ws-stage ${hasPanel ? 'with-drawer' : ''}`}>
        <div className="ws-main">
          {impact && <ImpactBanner impact={impact} onClear={() => setImpact(null)} onSelect={(p) => openFile(p)} />}
          {notFound && (tab === 'issues' || tab === 'files') && notFoundBox}
          {!notFound && tab === 'issues' && <IssueList issues={query ? allIssues.filter((i) => i.file.toLowerCase().includes(query.toLowerCase())) : allIssues} onOpen={openIssue} onAskAi={askAi} aiReady={aiReady} />}
          {notFound && tab === 'graph' && <p className="error" role="alert">File not found: nothing matches "{query.trim()}".</p>}
          {tab === 'graph' && (session.nodes.length > 1 ? (
            <GraphView nodes={session.nodes} edges={session.edges} cycles={session.cycles} issuesByFile={issuesByFile} selected={selected} onSelect={(p) => (p ? openFile(p) : setSelected(null))} impact={impact} query={query} />
          ) : <div className="empty"><h3>The graph needs at least two files</h3><p>Upload a ZIP or several files to see how they connect. Your single file's problems are listed under Issues.</p></div>)}
          {!notFound && tab === 'files' && <FilesTable nodes={session.nodes} otherFiles={(session.otherFiles || []).map((p) => (typeof p === 'string' ? { path: p } : p))} issuesByFile={issuesByFile} thresholds={summary.thresholds} selected={selected} onSelect={(p) => openFile(p)} onReview={reviewOther} reviewing={reviewing} aiReady={aiReady} query={query} />}
          {tab === 'cycles' && <CyclesList cycles={session.cycles} onSelect={(p) => openFile(p)} />}
        </div>
        {hasPanel && (
          <Drawer key={selected} session={session} path={selected} node={selNode} issues={issuesByFile.get(selected) || []} activeLine={line} nonce={nonce}
            aiMode={aiMode} getFile={getFile} thresholds={summary.thresholds} edges={session.edges} onSelect={(p) => openFile(p)} onImpact={showImpact}
            impactActive={impact && impact.file === selected} onClose={() => setSelected(null)} autoAsk={autoAsk} />
        )}
      </div>
    </section>
  );
}

function Stat({ label, value, tone = '', hint }) {
  return <div className={`ws-stat stat ${tone}`}><span className="stat-label">{label}</span><b>{value}</b><span className="muted small">{hint}</span></div>;
}
