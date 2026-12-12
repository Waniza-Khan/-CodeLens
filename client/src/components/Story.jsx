import React, { useEffect, useRef } from 'react';
import { gsap, prefersReducedMotion } from '../lib/motion.js';

const NODES = [
  { id: 'index', x: 90, y: 150, r: 15, label: 'index.js' },
  { id: 'app', x: 250, y: 90, r: 18, label: 'app.js' },
  { id: 'user', x: 420, y: 70, r: 17, label: 'user.js' },
  { id: 'order', x: 420, y: 230, r: 17, label: 'order.js' },
  { id: 'log', x: 250, y: 255, r: 24, label: 'logger.js' },
  { id: 'price', x: 580, y: 150, r: 20, label: 'price.js' }
];
const EDGES = [['index', 'app'], ['app', 'user'], ['app', 'log'], ['user', 'order'], ['order', 'user'], ['order', 'log'], ['user', 'log'], ['order', 'price']];
const STEPS = [
  { title: 'Upload', text: 'Drop in a ZIP, paste code, add files or share a screenshot. Your code is only read as text and never run.' },
  { title: 'Read', text: 'Every file is parsed into a syntax tree. That is how CodeLens sees imports, functions and mistakes on exact lines.' },
  { title: 'Map', text: 'Files become planets and imports become orbits. Bigger planets are imported by more files.' },
  { title: 'Flag', text: 'Loops, complex functions and broken lines light up, each with a plain explanation and a fix to try.' }
];
const pos = Object.fromEntries(NODES.map((n) => [n.id, n]));

export default function Story() {
  const root = useRef(null);

  useEffect(() => {
    if (prefersReducedMotion()) return undefined;
    const ctx = gsap.context(() => {
      gsap.set('.st-node', { scale: 0, transformOrigin: '50% 50%' });
      gsap.set('.st-edge', { strokeDashoffset: (i, el) => el.getTotalLength(), strokeDasharray: (i, el) => el.getTotalLength() });
      gsap.set('.st-badge, .st-hole', { scale: 0, transformOrigin: '50% 50%' });
      gsap.set('.st-doc', { y: 30, opacity: 0 });
      gsap.set('.step-text:not(:first-child)', { opacity: 0, y: 24 });

      const tl = gsap.timeline({
        defaults: { ease: 'power2.inOut' },
        scrollTrigger: { trigger: root.current, start: 'top top', end: '+=3200', scrub: 0.6, pin: true, anticipatePin: 1 }
      });
      // step 1 -> upload: documents rise
      tl.to('.st-doc', { y: 0, opacity: 1, stagger: 0.12, duration: 1 })
        .to('.step-text:nth-child(1)', { opacity: 1, y: 0, duration: 0.2 }, 0)
        // step 2 -> read
        .to('.step-text:nth-child(1)', { opacity: 0, y: -24, duration: 0.5 }, '+=0.6')
        .to('.step-text:nth-child(2)', { opacity: 1, y: 0, duration: 0.5 }, '<0.2')
        .to('.st-doc', { opacity: 0.25, duration: 0.6 }, '<')
        .to('.st-node', { scale: 1, stagger: 0.16, duration: 0.7, ease: 'back.out(2)' }, '<')
        // step 3 -> map
        .to('.step-text:nth-child(2)', { opacity: 0, y: -24, duration: 0.5 }, '+=0.6')
        .to('.step-text:nth-child(3)', { opacity: 1, y: 0, duration: 0.5 }, '<0.2')
        .to('.st-edge', { strokeDashoffset: 0, stagger: 0.12, duration: 0.9 }, '<')
        // step 4 -> flag
        .to('.step-text:nth-child(3)', { opacity: 0, y: -24, duration: 0.5 }, '+=0.6')
        .to('.step-text:nth-child(4)', { opacity: 1, y: 0, duration: 0.5 }, '<0.2')
        .to('.st-cycle', { stroke: '#ff5d7a', strokeWidth: 3, duration: 0.6 }, '<')
        .to('.st-node.is-bad .st-core', { fill: '#ff5d7a', duration: 0.6 }, '<')
        .to('.st-hole', { scale: 1, duration: 0.8, ease: 'back.out(2)' }, '<0.2')
        .to('.st-badge', { scale: 1, stagger: 0.2, duration: 0.5, ease: 'back.out(3)' }, '<0.3')
        .to({}, { duration: 0.8 });
    }, root);
    return () => ctx.revert();
  }, []);

  return (
    <section className="story" id="how" ref={root} aria-labelledby="story-h">
      <div className="story-inner">
        <div className="story-copy">
          <h2 id="story-h">From a folder of files to a map you can read</h2>
          <div className="step-texts">
            {STEPS.map((s, i) => (
              <div className="step-text" key={s.title}>
                <span className="step-n">{i + 1}</span>
                <div><h3>{s.title}</h3><p>{s.text}</p></div>
              </div>
            ))}
          </div>
        </div>
        <svg className="story-stage" viewBox="0 0 680 320" role="img" aria-label="Animation: files become planets, imports become orbits, and problems light up">
          <defs>
            <radialGradient id="st-g" cx="35%" cy="30%"><stop offset="0" stopColor="#ffd6ef" /><stop offset="1" stopColor="#8a47e6" /></radialGradient>
            <radialGradient id="st-hole"><stop offset="0" stopColor="#000" /><stop offset="0.55" stopColor="#12001f" /><stop offset="1" stopColor="#ff5d7a" stopOpacity="0.5" /></radialGradient>
          </defs>
          <g>
            {[0, 1, 2].map((i) => (
              <g className="st-doc" key={i} transform={`translate(${40 + i * 30} ${40 + i * 14})`}>
                <rect width="46" height="58" rx="6" fill="#1d1050" stroke="#6f4fd8" /><path d="M10 16h26M10 26h20M10 36h24" stroke="#b69cff" strokeWidth="3" strokeLinecap="round" />
              </g>
            ))}
          </g>
          {EDGES.map(([a, b], i) => (
            <line key={i} className={`st-edge ${(a === 'user' && b === 'order') || (a === 'order' && b === 'user') ? 'st-cycle' : ''}`} x1={pos[a].x} y1={pos[a].y + (a === 'order' && b === 'user' ? 6 : 0)} x2={pos[b].x + (a === 'order' && b === 'user' ? 0 : 0)} y2={pos[b].y} stroke="#8e7bd8" strokeOpacity="0.8" strokeWidth="1.6" />
          ))}
          {NODES.map((n) => (
            <g key={n.id} className={`st-node ${n.id === 'user' || n.id === 'order' ? 'is-bad' : ''}`} transform={`translate(${n.x} ${n.y})`}>
              <circle className="st-core" r={n.r} fill="url(#st-g)" />
              <text y={n.r + 15} textAnchor="middle" className="st-label">{n.label}</text>
            </g>
          ))}
          <g className="st-hole" transform="translate(420 150)"><circle r="26" fill="url(#st-hole)" /><text y="46" textAnchor="middle" className="st-label bad">loop</text></g>
          <g className="st-badge" transform="translate(442 54)"><circle r="11" fill="#ff5d7a" /><text y="4" textAnchor="middle" className="st-badge-t">!</text></g>
          <g className="st-badge" transform="translate(600 130)"><circle r="11" fill="#ffb454" /><text y="4" textAnchor="middle" className="st-badge-t">2</text></g>
        </svg>
      </div>
    </section>
  );
}
