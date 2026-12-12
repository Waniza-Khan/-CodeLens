import React, { useEffect, useRef } from 'react';
import { gsap, ScrollTrigger, prefersReducedMotion, scrollToTarget } from '../lib/motion.js';
import { Planet, Astronaut, Comet, Logo } from './Art.jsx';

export default function Hero({ onDemo, demoBusy }) {
  const root = useRef(null);

  useEffect(() => {
    const reduced = prefersReducedMotion();
    const ctx = gsap.context(() => {
      // 1. One orchestrated entrance
      if (!reduced) {
        const tl = gsap.timeline({ defaults: { ease: 'power4.out' } });
        tl.from('.hero-line > span', { yPercent: 110, duration: 1.1, stagger: 0.14 })
          .from('.hero-sub, .hero-actions', { opacity: 0, y: 24, duration: 0.8, stagger: 0.12 }, '-=0.6')
          .from('.hero-art .layer', { opacity: 0, scale: 0.85, duration: 1.2, stagger: 0.1 }, '-=1.1')
          .from('.code-card', { opacity: 0, y: 40, rotate: -3, duration: 0.9 }, '-=0.7');

        // 2. Idle float on art
        gsap.to('.float-a', { y: -16, duration: 3.2, repeat: -1, yoyo: true, ease: 'sine.inOut' });
        gsap.to('.float-b', { y: 14, duration: 4.1, repeat: -1, yoyo: true, ease: 'sine.inOut' });
        gsap.to('.astro', { rotate: 5, duration: 5, repeat: -1, yoyo: true, ease: 'sine.inOut', transformOrigin: '50% 60%' });
        gsap.fromTo('.comet', { x: '60vw', y: -30, opacity: 0 }, { x: '-80vw', y: 90, opacity: 1, duration: 2.6, repeat: -1, repeatDelay: 6, ease: 'power1.in' });

        // 3. Scroll parallax: each layer moves at its own speed
        gsap.utils.toArray('[data-speed]').forEach((el) => {
          gsap.to(el, {
            yPercent: parseFloat(el.dataset.speed) * 100,
            ease: 'none',
            scrollTrigger: { trigger: root.current, start: 'top top', end: 'bottom top', scrub: true }
          });
        });
        gsap.to('.hero-copy', { opacity: 0, y: -60, ease: 'none', scrollTrigger: { trigger: root.current, start: '55% top', end: 'bottom top', scrub: true } });

        // 4. Pointer parallax
        const movers = gsap.utils.toArray('[data-depth]').map((el) => ({ x: gsap.quickTo(el, 'x', { duration: 0.8, ease: 'power3' }), y: gsap.quickTo(el, 'y', { duration: 0.8, ease: 'power3' }), d: parseFloat(el.dataset.depth) }));
        const onMove = (e) => {
          const nx = e.clientX / window.innerWidth - 0.5;
          const ny = e.clientY / window.innerHeight - 0.5;
          movers.forEach((m) => { m.x(nx * m.d * 60); m.y(ny * m.d * 40); });
        };
        window.addEventListener('pointermove', onMove);
        return () => window.removeEventListener('pointermove', onMove);
      }
    }, root);
    return () => ctx.revert();
  }, []);

  return (
    <header className="hero" ref={root}>
      <nav className="nav" aria-label="Main">
        <a className="brand" href="#top" aria-label="CodeLens home"><Logo /><span>CodeLens</span></a>
        <div className="nav-links">
          <button className="link-btn" onClick={() => scrollToTarget('#how')}>How it works</button>
          <button className="link-btn" onClick={() => scrollToTarget('#features')}>Features</button>
          <button className="btn small ghost" onClick={() => scrollToTarget('#console')}>Open console</button>
        </div>
      </nav>

      <div className="hero-art" aria-hidden="true">
        <div className="layer l-neb" data-speed="0.08" />
        <div className="layer l-planet-big" data-speed="0.22"><div data-depth="0.4"><div className="float-b"><Planet id="h1" size={380} c1="#ff9bd5" c2="#a23cd6" c3="#2b0e73" bands /></div></div></div>
        <div className="layer l-planet-ring" data-speed="0.38"><div data-depth="0.9"><div className="float-a"><Planet id="h2" size={150} c1="#9fe9ff" c2="#4a7cf0" c3="#1b1a78" ring /></div></div></div>
        <div className="layer l-planet-small" data-speed="0.55"><div data-depth="1.3"><div className="float-b"><Planet id="h3" size={84} c1="#ffd9a8" c2="#ff7a85" c3="#7a1f6b" craters /></div></div></div>
        <div className="layer l-astro" data-speed="0.3"><div data-depth="1.6"><div className="astro"><Astronaut /></div></div></div>
        <div className="layer l-comet" data-speed="0.1"><div className="comet"><Comet /></div></div>
      </div>

      <div className="hero-copy" id="top">
        <h1 className="hero-title">
          <span className="hero-line"><span>See the shape</span></span>
          <span className="hero-line"><span>of your code.</span></span>
        </h1>
        <p className="hero-sub">CodeLens maps how every file in a JavaScript project depends on the others, finds errors with their exact line numbers, and shows what a change could break.</p>
        <div className="hero-actions">
          <button className="btn primary" onClick={() => scrollToTarget('#console')}>Check my code</button>
          <button className="btn ghost" onClick={onDemo} disabled={demoBusy}>{demoBusy ? 'Loading demo…' : 'Try the demo project'}</button>
        </div>

        <div className="code-card" data-depth="0.6" role="img" aria-label="Example: line 2 flagged because itemTotal is not defined">
          <div className="cc-bar"><i /><i /><i /><span>cart.js</span></div>
          <pre>
            <span className="ln">1</span>{'import { price } from "./price";\n'}
            <span className="ln bad">2</span><span className="bad-line">{'const total = itemTotal * price;\n'}</span>
            <span className="ln">3</span>{'save(total);'}
          </pre>
          <div className="cc-tag"><b>Line 2</b> "itemTotal" is not defined</div>
        </div>
      </div>
      <div className="scroll-cue" aria-hidden="true"><span /></div>
    </header>
  );
}
