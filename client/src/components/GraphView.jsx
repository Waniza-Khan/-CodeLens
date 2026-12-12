import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as d3 from 'd3';

const base = (p) => p.split('/').pop();
export const radius = (n) => 7 + Math.sqrt(n.fanIn) * 4;

export function riskLevel(n, t) {
  if (n.complexity > t.complexity || n.flags.includes('circular')) return 'high';
  if (n.flags.length) return 'warn';
  return 'ok';
}

/**
 * Interactive dependency graph. Node size = how many files import it (fan-in).
 * Node colour = review level (ok / warn / high). Zoom, pan, drag and click are supported.
 */
export default function GraphView({ nodes, edges, thresholds, selected, onSelect, impact, query }) {
  const svgRef = useRef(null);
  const zoomRef = useRef(null);
  const [showLabels, setShowLabels] = useState(true);

  const impactSets = useMemo(() => {
    if (!impact) return null;
    return { direct: new Set(impact.direct), indirect: new Set(impact.indirect), root: impact.file };
  }, [impact]);

  // Build the simulation when the data changes
  useEffect(() => {
    const svg = d3.select(svgRef.current);
    svg.selectAll('*').remove();
    const { width, height } = svgRef.current.getBoundingClientRect();

    const defs = svg.append('defs');
    ['normal', 'active'].forEach((k) => {
      defs.append('marker').attr('id', `arrow-${k}`).attr('viewBox', '0 -5 10 10').attr('refX', 10).attr('refY', 0)
        .attr('markerWidth', 6).attr('markerHeight', 6).attr('orient', 'auto')
        .append('path').attr('d', 'M0,-4L10,0L0,4').attr('class', `arrow arrow-${k}`);
    });

    const root = svg.append('g').attr('class', 'viewport');
    const simNodes = nodes.map((n) => ({ ...n }));
    const byId = new Map(simNodes.map((n) => [n.path, n]));
    const simLinks = edges.map((e) => ({ source: byId.get(e.source), target: byId.get(e.target) }));

    const link = root.append('g').selectAll('line').data(simLinks).join('line')
      .attr('class', 'edge').attr('marker-end', 'url(#arrow-normal)');

    const node = root.append('g').selectAll('g').data(simNodes).join('g')
      .attr('class', 'node').attr('tabindex', 0).attr('role', 'button')
      .attr('aria-label', (d) => `${d.path}, ${d.fanIn} files import it`)
      .on('click', (ev, d) => { ev.stopPropagation(); onSelect(d.path); })
      .on('keydown', (ev, d) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); onSelect(d.path); } });

    node.append('circle').attr('r', radius).attr('class', (d) => `risk-${riskLevel(d, thresholds)}`);
    node.append('title').text((d) => `${d.path}\nfan-in ${d.fanIn} · fan-out ${d.fanOut} · ${d.loc} LOC · complexity ${d.complexity}`);
    node.append('text').attr('class', 'label').attr('dy', (d) => radius(d) + 12).attr('text-anchor', 'middle').text((d) => base(d.path));

    const sim = d3.forceSimulation(simNodes)
      .force('link', d3.forceLink(simLinks).distance(90).strength(0.5))
      .force('charge', d3.forceManyBody().strength(-260))
      .force('center', d3.forceCenter(width / 2, height / 2))
      .force('collide', d3.forceCollide().radius((d) => radius(d) + 14))
      .on('tick', () => {
        link.each(function (d) {
          const dx = d.target.x - d.source.x, dy = d.target.y - d.source.y;
          const len = Math.hypot(dx, dy) || 1;
          const r = radius(d.target) + 2;
          d3.select(this).attr('x1', d.source.x).attr('y1', d.source.y)
            .attr('x2', d.target.x - (dx / len) * r).attr('y2', d.target.y - (dy / len) * r);
        });
        node.attr('transform', (d) => `translate(${d.x},${d.y})`);
      });

    node.call(d3.drag()
      .on('start', (ev, d) => { if (!ev.active) sim.alphaTarget(0.25).restart(); d.fx = d.x; d.fy = d.y; })
      .on('drag', (ev, d) => { d.fx = ev.x; d.fy = ev.y; })
      .on('end', (ev, d) => { if (!ev.active) sim.alphaTarget(0); d.fx = null; d.fy = null; }));

    const zoom = d3.zoom().scaleExtent([0.15, 4]).on('zoom', (ev) => root.attr('transform', ev.transform));
    svg.call(zoom).on('dblclick.zoom', null);
    svg.on('click', () => onSelect(null));
    zoomRef.current = { zoom, svg };

    return () => sim.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nodes, edges]);

  // Update highlighting without rebuilding the layout
  useEffect(() => {
    const svg = d3.select(svgRef.current);
    const q = (query || '').trim().toLowerCase();
    const related = new Set();
    if (selected) {
      edges.forEach((e) => {
        if (e.source === selected) related.add(e.target);
        if (e.target === selected) related.add(e.source);
      });
    }
    const stateOf = (p) => {
      if (impactSets) {
        if (p === impactSets.root) return 'impact-root';
        if (impactSets.direct.has(p)) return 'impact-direct';
        if (impactSets.indirect.has(p)) return 'impact-indirect';
        return 'dim';
      }
      if (q) return p.toLowerCase().includes(q) ? 'match' : 'dim';
      if (selected) return p === selected ? 'selected' : related.has(p) ? 'related' : 'dim';
      return '';
    };
    svg.selectAll('.node').attr('class', (d) => `node ${stateOf(d.path)}`);
    svg.selectAll('.edge')
      .attr('class', (d) => {
        const active = impactSets
          ? (impactSets.direct.has(d.source.path) || impactSets.indirect.has(d.source.path)) && (d.target.path === impactSets.root || impactSets.direct.has(d.target.path) || impactSets.indirect.has(d.target.path))
          : selected && (d.source.path === selected || d.target.path === selected);
        return `edge ${active ? 'active' : selected || impactSets ? 'faded' : ''}`;
      })
      .attr('marker-end', function () { return this.classList.contains('active') ? 'url(#arrow-active)' : 'url(#arrow-normal)'; });
  }, [selected, impactSets, query, edges, nodes]);

  const zoomBy = (k) => zoomRef.current && zoomRef.current.svg.transition().duration(200).call(zoomRef.current.zoom.scaleBy, k);
  const reset = () => zoomRef.current && zoomRef.current.svg.transition().duration(300).call(zoomRef.current.zoom.transform, d3.zoomIdentity);

  return (
    <div className={`graph ${showLabels ? '' : 'hide-labels'}`}>
      <svg ref={svgRef} className="graph-svg" role="img" aria-label="Dependency graph of project files" />
      <div className="graph-controls" role="group" aria-label="Graph controls">
        <button className="icon-btn" onClick={() => zoomBy(1.4)} aria-label="Zoom in">+</button>
        <button className="icon-btn" onClick={() => zoomBy(1 / 1.4)} aria-label="Zoom out">−</button>
        <button className="icon-btn text" onClick={reset}>Reset view</button>
        <label className="check"><input type="checkbox" checked={showLabels} onChange={(e) => setShowLabels(e.target.checked)} /> File names</label>
      </div>
      <Legend impact={!!impact} />
    </div>
  );
}

function Legend({ impact }) {
  return (
    <div className="legend" aria-label="Legend">
      {impact ? (
        <>
          <span><i className="dot impact-root" /> Changed file</span>
          <span><i className="dot impact-direct" /> Imports it directly</span>
          <span><i className="dot impact-indirect" /> Imports it indirectly</span>
        </>
      ) : (
        <>
          <span><i className="dot ok" /> No flags</span>
          <span><i className="dot warn" /> Review</span>
          <span><i className="dot high" /> Circular or complex</span>
          <span className="muted">Larger circle = imported by more files</span>
        </>
      )}
    </div>
  );
}
