import React, { useMemo } from 'react';
import { groupByLine, worstSeverity } from '../lib/issues.js';

const LH = 22;

/** Paste-and-check editor: line numbers, and every problem line is marked as you type. */
export default function Editor({ value, onChange, issues = [], placeholder }) {
  const lines = useMemo(() => value.split('\n'), [value]);
  const byLine = useMemo(() => groupByLine(issues), [issues]);
  const widest = useMemo(() => lines.reduce((m, l) => Math.max(m, l.length), 20), [lines]);

  function onKeyDown(e) {
    if (e.key === 'Tab') {
      e.preventDefault();
      const t = e.target;
      const { selectionStart: s, selectionEnd: en } = t;
      onChange(value.slice(0, s) + '  ' + value.slice(en));
      requestAnimationFrame(() => { t.selectionStart = t.selectionEnd = s + 2; });
    }
  }

  return (
    <div className="editor" role="group" aria-label="Code editor">
      <div className="ed-body">
        <div className="ed-gutter" aria-hidden="true">
          {lines.map((_, i) => {
            const sev = worstSeverity(byLine[i + 1]);
            return <div key={i} className={`eg ${sev ? `has-${sev}` : ''}`} style={{ height: LH }}>{sev && <i className={`sev ${sev}`} />}<span>{i + 1}</span></div>;
          })}
        </div>
        <div className="ed-code">
          {Object.keys(byLine).map((ln) => (
            <div key={ln} className={`ed-hl ${worstSeverity(byLine[ln])}`} style={{ top: (Number(ln) - 1) * LH + 12, height: LH }} aria-hidden="true" />
          ))}
          <textarea
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={onKeyDown}
            spellCheck={false}
            wrap="off"
            placeholder={placeholder}
            aria-label="Paste your JavaScript code here"
            style={{ height: lines.length * LH + 24, width: `${widest + 6}ch`, lineHeight: `${LH}px` }}
          />
        </div>
      </div>
    </div>
  );
}
