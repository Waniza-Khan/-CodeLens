import React, { useEffect, useRef } from 'react';
import { gsap, prefersReducedMotion } from '../lib/motion.js';

export default function Features() {
  const root = useRef(null);
  useEffect(() => {
    if (prefersReducedMotion()) return undefined;
    const ctx = gsap.context(() => {
      gsap.from('.feat', { opacity: 0, y: 50, duration: 0.9, ease: 'power3.out', stagger: 0.12, scrollTrigger: { trigger: root.current, start: 'top 75%' } });
      gsap.fromTo('.ripple i', { scale: 0.2, opacity: 0.9 }, { scale: 1.15, opacity: 0, duration: 2.4, repeat: -1, stagger: 0.6, ease: 'power1.out' });
      gsap.fromTo('.cx-bar b', { scaleX: 0 }, { scaleX: 1, duration: 1.4, ease: 'power3.out', stagger: 0.15, scrollTrigger: { trigger: '.cx-bar', start: 'top 85%' } });
    }, root);
    return () => ctx.revert();
  }, []);

  return (
    <section className="features" id="features" ref={root} aria-labelledby="feat-h">
      <h2 id="feat-h">Built to answer three questions</h2>
      <p className="section-lead">Where is the error? What will my change break? Why is this code so tangled?</p>

      <div className="feat-grid">
        <article className="feat feat-wide">
          <div className="feat-text">
            <h3>Errors with the exact line</h3>
            <p>Syntax mistakes, undefined variables, unused imports and risky patterns are listed with a file, a line number, a reason and a fix to try. Click one to jump to the line.</p>
          </div>
          <div className="mini-issues" aria-hidden="true">
            <div><i className="sev error" /><b>Line 11</b> "itemTotal" is not defined</div>
            <div><i className="sev warning" /><b>Line 8</b> Loose comparison "=="</div>
            <div><i className="sev info" /><b>Line 5</b> Use let or const instead of var</div>
          </div>
        </article>

        <article className="feat">
          <div className="ripple" aria-hidden="true"><span className="core" /><i /><i /><i /></div>
          <h3>See what a change could break</h3>
          <p>Pick a file and the files that import it, directly or through others, light up.</p>
        </article>

        <article className="feat">
          <div className="cx-bar" aria-hidden="true">
            <label>checkout()<b style={{ width: '92%' }} className="hot" /></label>
            <label>format()<b style={{ width: '18%' }} /></label>
            <label>login()<b style={{ width: '34%' }} /></label>
          </div>
          <h3>Find tangled code</h3>
          <p>Complexity is measured per function, so you see which function is the problem.</p>
        </article>

        <article className="feat feat-wide alt">
          <div className="feat-text">
            <h3>Check code any way you have it</h3>
            <p>Paste it, upload a ZIP or loose files, or paste a screenshot with Ctrl+V. The AI reads the code from the picture, then it is checked like everything else.</p>
          </div>
          <div className="chips" aria-hidden="true"><span>Paste</span><span>ZIP</span><span>Files</span><span>Screenshot</span></div>
        </article>

        <article className="feat">
          <h3>AI suggestions you stay in charge of</h3>
          <p>Select code, ask for clearer naming or structure, and compare the suggestion beside your original. Nothing is ever changed for you.</p>
        </article>
      </div>
    </section>
  );
}
