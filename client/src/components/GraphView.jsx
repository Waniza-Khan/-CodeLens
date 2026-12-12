import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as d3 from 'd3';
import { gsap, prefersReducedMotion } from '../lib/motion.js';
import { worstSeverity } from '../lib/issues.js';

const base = (p) => p.split('/').pop();
const radius = (n) => 9 + Math.sqrt(n.fanIn) * 5;

/**
 * Constellation view. Each file is a planet.
 *  size   = how many files import it (bigger = riskier to change)
 *  colour = the most serious problem found in that file (red error, amber warning, blue tip, green none)
 *  red dashed orbit = part of a circular dependency
 */
export default function GraphView({ nodes, edges, cycles, issuesByFile, selected, onSelect, impact, query }) {
  const svgRef = useRef(null);
  const zoomRef = useRef(null);
  const [labels, setLabels] = useState(true);

  const cycleEdges = useMemo(() => {
    const s = new Set();
    cycles.forEach((c) => { const m = new Set(c); edges.forEach((e) => { if (m.has(e.source) && m.has(e.target)) s.add(`${e.source}->${e.target}`); }); });
    return s;
  }, [cycles, edges]);

  const impactSets = useMemo(() => (impact ? { direct: new Set(impact.direct), indirect: new Set(impact.indirect), root: impact.file } : null), [impact]);

  useEffect(() => {
    const svg = d3.select(svgRef.current);
    svg.selectAll('*').remove();
    const { width, height } = svgRef.current.getBoundingClientRect();

    const defs = svg.append('defs');
    const grads = { error: ['#ffc2cf', '#ff5d7a', '#7a1033'], warning: ['#ffe3b0', '#ffb454', '#8a4a00'], info: ['#d3f3ff', '#6fd3ff', '#12507a'], ok: ['#d4ffee', '#5ee6b0', '#0c5a45'] };
    Object.entries(grads).forEach(([k, [a, b, c]]) => {
      const g = defs.append('radialGradient').attr('id', `g-${k}`).attr('cx', '32%').attr('cy', '28%').attr('r', '80%');
      g.append('stop').attr('offset', '0%').attr('stop-color', a);
      g.append('stop').attr('offset', '55%').attr('stop-color', b);
      g.append('stop').attr('offset', '100%').attr('stop-color', c);
    });
    const glow = defs.append('filter').attr('id', 'glow').attr('x', '-50%').attr('y', '-50%').attr('width', '200%').attr('height', '200%');
    glow.append('feGaussianBlur').attr('stdDeviation', 4).attr('result', 'b');
    glow.append('feMerge').selectAll('feMergeNode').data(['b', 'SourceGraphic']).join('feMergeNode').attr('in', (d) => d);
    ['n', 'a', 'c'].forEach((k) => defs.append('marker').attr('id', `ar-${k}`).attr('viewBox', '0 -5 10 10').attr('refX', 10).attr('markerWidth', 6).attr('markerHeight', 6).attr('orient', 'auto')
      .append('path').attr('d', 'M0,-4L10,0L0,4').attr('class', `arrow ${k}`));

    const root = svg.append('g');
    const simNodes = nodes.map((n) => {
      const sev = worstSeverity(issuesByFile.get(n.path)) || 'ok';
      return { ...n, sev, issueCount: (issuesByFile.get(n.path) || []).length };
    });
    const byId = new Map(simNodes.map((n) => [n.path, n]));
    const simLinks = edges.map((e) => ({ source: byId.get(e.source), target: byId.get(e.target), cyc: cycleEdges.has(`${e.source}->${e.target}`) }));

    const link = root.append('g').selectAll('line').data(simLinks).join('line').attr('class', (d) => `edge ${d.cyc ? 'cyc' : ''}`)
      .attr('marker-end', (d) => (d.cyc ? 'url(#ar-c)' : 'url(#ar-n)'));

    const node = root.append('g').selectAll('g').data(simNodes).join('g').attr('class', 'node').attr('tabindex', 0).attr('role', 'button')
      .attr('aria-label', (d) => `${d.path}: ${d.issueCount} problems, imported by ${d.fanIn} files`)
      .on('click', (ev, d) => { ev.stopPropagation(); onSelect(d.path); })
      .on('keydown', (ev, d) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); onSelect(d.path); } });

    node.append('circle').attr('class', 'halo').attr('r', (d) => radius(d) + 6).attr('fill', 'none');
    node.append('circle').attr('class', 'body').attr('r', radius).attr('fill', (d) => `url(#g-${d.sev})`);
    node.filter((d) => d.issueCount > 0).append('g').attr('class', 'badge').attr('transform', (d) => `translate(${radius(d) * 0.75},${-radius(d) * 0.75})`)
      .call((g) => { g.append('circle').attr('r', 9); g.append('text').attr('dy', 3.5).attr('text-anchor', 'middle').text((d) => d.issueCount); });
    node.append('title').text((d) => {
      const list = issuesByFile.get(d.path) || [];
      const head = list.length ? `${list.length} problem${list.length > 1 ? 's' : ''}: ${list.slice(0, 3).map((i) => `line ${i.line} ${i.title}`).join('; ')}` : 'No problems found';
      return `${d.path}\n${head}\nImported by ${d.fanIn} files · imports ${d.fanOut} · complexity ${d.complexity}`;
    });
    node.append('text').attr('class', 'label').attr('dy', (d) => radius(d) + 15).attr('text-anchor', 'middle').text((d) => base(d.path));

    const sim = d3.forceSimulation(simNodes)
      .force('link', d3.forceLink(simLinks).distance(110).strength(0.45))
      .force('charge', d3.forceManyBody().strength(-340))
      .force('center', d3.forceCenter(width / 2, height / 2))
      .force('x', d3.forceX(width / 2).strength(0.04))
      .force('y', d3.forceY(height / 2).strength(0.06))
      .force('collide', d3.forceCollide().radius((d) => radius(d) + 20))
      .on('tick', () => {
        link.each(function (d) {
          const dx = d.target.x - d.source.x, dy = d.target.y - d.source.y;
          const len = Math.hypot(dx, dy) || 1;
          const r = radius(d.target) + 3;
          d3.select(this).attr('x1', d.source.x).attr('y1', d.source.y).attr('x2', d.target.x - (dx / len) * r).attr('y2', d.target.y - (dy / len) * r);
        });
        node.attr('transform', (d) => `translate(${d.x},${d.y})`);
      });

    node.call(d3.drag()
      .on('start', (ev, d) => { if (!ev.active) sim.alphaTarget(0.25).restart(); d.fx = d.x; d.fy = d.y; })
      .on('drag', (ev, d) => { d.fx = ev.x; d.fy = ev.y; })
      .on('end', (ev, d) => { if (!ev.active) sim.alphaTarget(0); d.fx = null; d.fy = null; }));

    const zoom = d3.zoom().scaleExtent([0.2, 4]).on('zoom', (ev) => root.attr('transform', ev.transform));
    svg.call(zoom).on('dblclick.zoom', null).on('click', () => onSelect(null));
    zoomRef.current = { zoom, svg };

    if (!prefersReducedMotion()) {
      gsap.from(node.nodes(), { scale: 0, transformOrigin: '50% 50%', duration: 0.7, stagger: 0.04, ease: 'back.out(2.4)', delay: 0.1 });
      gsap.from(link.nodes(), { opacity: 0, duration: 0.8, delay: 0.5 });
    }
    return () => sim.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nodes, edges]);

  useEffect(() => {
    const svg = d3.select(svgRef.current);
    const q = (query || '').trim().toLowerCase();
    const related = new Set();
    if (selected) edges.forEach((e) => { if (e.source === selected) related.add(e.target); if (e.target === selected) related.add(e.source); });
    const state = (p) => {
      if (impactSets) return p === impactSets.root ? 'imp-root' : impactSets.direct.has(p) ? 'imp-direct' : impactSets.indirect.has(p) ? 'imp-indirect' : 'dim';
      if (q) return p.toLowerCase().includes(q) ? 'match' : 'dim';
      if (selected) return p === selected ? 'selected' : related.has(p) ? 'related' : 'dim';
      return '';
    };
    svg.selectAll('.node').attr('class', (d) => `node ${state(d.path)}`);
    svg.selectAll('.edge').attr('class', function (d) {
      const hot = impactSets
        ? [...impactSets.direct, ...impactSets.indirect].includes(d.source.path) && (d.target.path === impactSets.root || impactSets.direct.has(d.target.path) || impactSets.indirect.has(d.target.path))
        : selected && (d.source.path === selected || d.target.path === selected);
      return `edge ${d.cyc ? 'cyc' : ''} ${hot ? 'hot' : selected || impactSets ? 'faded' : ''}`;
    });
  }, [selected, impactSets, query, edges, nodes]);

  const zoomBy = (k) => zoomRef.current && zoomRef.current.svg.transition().duration(250).call(zoomRef.current.zoom.scaleBy, k);
  const reset = () => zoomRef.current && zoomRef.current.svg.transition().duration(350).call(zoomRef.current.zoom.transform, d3.zoomIdentity);

  return (
    <div className={`graph ${labels ? '' : 'no-labels'}`}>
      <svg ref={svgRef} className="graph-svg" role="img" aria-label="Dependency graph. Each planet is a file." />
      <div className="graph-controls" role="group" aria-label="Graph controls">
        <button className="icon-btn" onClick={() => zoomBy(1.4)} aria-label="Zoom in">+</button>
        <button className="icon-btn" onClick={() => zoomBy(1 / 1.4)} aria-label="Zoom out">−</button>
        <button className="icon-btn text" onClick={reset}>Reset view</button>
        <label className="check"><input type="checkbox" checked={labels} onChange={(e) => setLabels(e.target.checked)} /> Names</label>
      </div>
      <div className="legend" aria-label="How to read this graph">
        {impact ? (
          <>
            <span><i className="dot imp-root" /> File you would change</span>
            <span><i className="dot imp-direct" /> Imports it directly</span>
            <span><i className="dot imp-indirect" /> Imports it indirectly</span>
          </>
        ) : (
          <>
            <span><i className="dot error" /> Has errors</span>
            <span><i className="dot warning" /> Has warnings</span>
            <span><i className="dot info" /> Only tips</span>
            <span><i className="dot ok" /> No problems</span>
            <span className="sep" />
            <span>Number on a planet = problems in that file</span>
            <span>Bigger = imported by more files</span>
            <span><i className="dash" /> Red dashed line = circular dependency</span>
          </>
        )}
      </div>
    </div>
  );
}
