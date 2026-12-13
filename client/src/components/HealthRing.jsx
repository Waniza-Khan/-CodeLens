import React, { useEffect, useRef } from 'react';
import { gsap, prefersReducedMotion } from '../lib/motion.js';
import { healthTone } from '../lib/issues.js';

/** Score ring. Only the number sits inside the circle; the word under it ("Needs work") is outside so it can never be squeezed or clipped. */
export default function HealthRing({ score, size = 140 }) {
  const arc = useRef(null);
  const num = useRef(null);
  const r = 52;
  const C = 2 * Math.PI * r;
  const tone = healthTone(score);

  useEffect(() => {
    const target = C * (1 - score / 100);
    if (prefersReducedMotion()) {
      arc.current.style.strokeDashoffset = target;
      num.current.textContent = score;
      return undefined;
    }
    const counter = { v: 0 };
    const tl = gsap.timeline();
    tl.fromTo(arc.current, { strokeDashoffset: C }, { strokeDashoffset: target, duration: 1.6, ease: 'power3.out' })
      .to(counter, { v: score, duration: 1.6, ease: 'power3.out', onUpdate: () => { if (num.current) num.current.textContent = Math.round(counter.v); } }, 0);
    return () => tl.kill();
  }, [score, C]);

  return (
    <div className={`ring-wrap tone-${tone.key}`} role="img" aria-label={`Health score ${score} out of 100: ${tone.label}`}>
      <div className="ring" style={{ width: size, height: size }}>
        <svg width={size} height={size} viewBox="0 0 132 132">
          <defs><linearGradient id="ringg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="var(--ring-a)" /><stop offset="1" stopColor="var(--ring-b)" /></linearGradient></defs>
          <circle cx="66" cy="66" r={r} fill="none" stroke="rgba(255,255,255,0.1)" strokeWidth="11" />
          <circle ref={arc} cx="66" cy="66" r={r} fill="none" stroke="url(#ringg)" strokeWidth="11" strokeLinecap="round" strokeDasharray={C} strokeDashoffset={C} transform="rotate(-90 66 66)" />
        </svg>
        <div className="ring-text"><b ref={num} style={{ fontSize: size * 0.3 }}>0</b></div>
      </div>
      <span className="ring-label">{tone.label}</span>
    </div>
  );
}
