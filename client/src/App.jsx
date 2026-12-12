import React, { useCallback, useEffect, useRef, useState } from 'react';
import { api } from './api.js';
import { startSmoothScroll, scrollToTarget, ScrollTrigger } from './lib/motion.js';
import Starfield from './components/Starfield.jsx';
import Hero from './components/Hero.jsx';
import Story from './components/Story.jsx';
import Features from './components/Features.jsx';
import Console from './components/Console.jsx';
import Workspace from './components/Workspace.jsx';
import { Logo } from './components/Art.jsx';

const TEAM = ['Neha Aslam', 'Siddiqa', 'Waniza Khan', 'Maryam'];

export default function App() {
  const [session, setSession] = useState(null);
  const [recent, setRecent] = useState([]);
  const [aiMode, setAiMode] = useState('off');
  const [aiInfo, setAiInfo] = useState(null);
  const [error, setError] = useState('');
  const [demoBusy, setDemoBusy] = useState(false);
  const [serverUp, setServerUp] = useState(true);
  const [dbUp, setDbUp] = useState(true);
  const mounted = useRef(false);

  useEffect(() => startSmoothScroll(), []);

  const refresh = useCallback(() => {
    api.health().then((h) => {
      setServerUp(true); setDbUp(!!h.db);
      if (h.db) api.list().then(setRecent).catch(() => {});
      api.aiStatus().then((s) => { setAiMode(s.mode); setAiInfo(s); }).catch(() => {});
    }).catch(() => setServerUp(false));
  }, []);
  useEffect(() => { refresh(); }, [refresh]);

  // The report changes page height, so tell ScrollTrigger to re-measure
  useEffect(() => {
    if (!mounted.current) { mounted.current = true; return; }
    const t = setTimeout(() => ScrollTrigger.refresh(), 100);
    return () => clearTimeout(t);
  }, [session]);

  const show = (s) => { setSession(s); setTimeout(() => scrollToTarget('#report', -10), 80); };

  const openSaved = useCallback(async (id) => {
    setError('');
    try {
      const p = await api.get(id);
      show({ id: p._id, name: p.name, nodes: p.nodes, edges: p.edges, cycles: p.cycles, issues: p.issues || [], summary: p.summary, otherFiles: p.otherFiles || [] });
      refresh();
    } catch (e) { setError(e.message); }
  }, [refresh]);

  const openEphemeral = (data) => {
    const files = Object.fromEntries((data.files || []).map((f) => [f.path, f.content]));
    show({ id: null, name: data.name, nodes: data.nodes, edges: data.edges, cycles: data.cycles, issues: data.issues, summary: data.summary, files, otherFiles: [] });
  };

  const openDemo = async () => {
    setDemoBusy(true); setError('');
    try { openEphemeral(await api.demo()); } catch (e) { setError(e.message); } finally { setDemoBusy(false); }
  };

  async function deleteRecent(id, name) {
    if (!window.confirm(`Delete "${name}" and its saved AI suggestions?`)) return;
    try { await api.remove(id); if (session && session.id === id) setSession(null); refresh(); } catch (e) { setError(e.message); }
  }

  return (
    <>
      <Starfield />
      <a className="skip" href="#console">Skip to the code checker</a>
      {!serverUp && <div className="banner" role="alert">The CodeLens server is not running. Start it with <code>npm start</code> in the <code>server</code> folder, then reload.</div>}
      {serverUp && !dbUp && <div className="banner warn" role="status">MongoDB is not connected, so saving and reopening projects is off. Pasting code, the demo and AI still work. Start MongoDB and restart the server to turn saving on.</div>}
      {error && <div className="banner" role="alert">{error}<button className="icon-btn" onClick={() => setError('')} aria-label="Dismiss">×</button></div>}

      <main>
        <Hero onDemo={openDemo} demoBusy={demoBusy} />
        <Story />
        <Features />
        <Console onOpenSaved={openSaved} onOpenEphemeral={openEphemeral} aiMode={aiMode} recent={recent} onDeleteRecent={deleteRecent} onDemo={openDemo} demoBusy={demoBusy} />
        {session && <Workspace key={session.id || session.name + session.summary.totalLoc} session={session} aiMode={aiMode} onClose={() => { setSession(null); scrollToTarget('#console'); }} onError={setError} />}
      </main>

      <footer className="footer">
        <div className="foot-brand"><Logo size={26} /><b>CodeLens</b></div>
        <p>Visual dependency mapping and AI-powered code refactoring.</p>
        <p className="ai-pill" title="Set in server/.env">
          <i className={`dot ${aiMode === 'live' ? 'ok' : aiMode === 'demo' ? 'info' : 'warning'}`} />
          {aiMode === 'live' ? `AI is live (${aiInfo.provider}, ${aiInfo.model})` : aiMode === 'demo' ? 'AI is in demo mode' : 'AI is off. Add a key in server/.env'}
        </p>
        <p className="muted small">Software Construction and Development · Hyderabad Institute for Technology and Management Sciences · {TEAM.join(', ')}</p>
      </footer>
    </>
  );
}
