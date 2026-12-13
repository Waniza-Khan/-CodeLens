import React, { useEffect, useMemo, useRef } from 'react';
import { gsap, prefersReducedMotion } from '../lib/motion.js';
import { groupByLine, worstSeverity, SEV_LABEL } from '../lib/issues.js';

const MAX_LINES = 4000;

/** Read-only code with line numbers. Problem lines are marked and explained right under the line. */
export default function CodeViewer({ content, issues = [], activeLine, nonce, onSelectText }) {
  const box = useRef(null);
  const byLine = useMemo(() => groupByLine(issues), [issues]);
  const lines = useMemo(() => content.split('\n'), [content]);
  const shown = lines.length > MAX_LINES ? lines.slice(0, MAX_LINES) : lines;

  useEffect(() => {
    if (!activeLine || !box.current) return;
    const el = box.current.querySelector(`[data-line="${activeLine}"]`);
    if (!el) return;
    box.current.scrollTo({ top: Math.max(0, el.offsetTop - 70), behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
    if (!prefersReducedMotion()) gsap.fromTo(el, { backgroundColor: 'rgba(255,122,198,0.55)' }, { backgroundColor: 'rgba(255,122,198,0.0)', duration: 1.6, clearProps: 'backgroundColor' });
  }, [activeLine, nonce]);

  function capture() {
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || !box.current || !box.current.contains(sel.anchorNode)) return onSelectText && onSelectText('');
    onSelectText && onSelectText(sel.toString());
  }

  return (
    <div className="codeview" ref={box} onMouseUp={capture} onKeyUp={capture} tabIndex={0} aria-label="Source code">
      {shown.map((text, i) => {
        const n = i + 1;
        const here = byLine[n];
        const sev = worstSeverity(here);
        return (
          <React.Fragment key={n}>
            <div className={`cl ${sev ? `has-${sev}` : ''} ${activeLine === n ? 'active' : ''}`} data-line={n}>
              <span className="cn" aria-hidden="true">{n}</span>
              <span className="ct">{text || ' '}</span>
            </div>
            {here && here.map((it) => (
              <div className={`ca sev-${it.severity}`} key={it.id}>
                <i className={`sev ${it.severity}`} /><b>{SEV_LABEL[it.severity]}:</b> {it.title}
              </div>
            ))}
          </React.Fragment>
        );
      })}
      {lines.length > MAX_LINES && <div className="ca">Showing the first {MAX_LINES} lines.</div>}
    </div>
  );
}
