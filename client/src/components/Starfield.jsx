import React, { useEffect, useRef } from 'react';
import { prefersReducedMotion } from '../lib/motion.js';

/** Fixed canvas of twinkling stars in three depth layers. Stars drift at different speeds while scrolling. */
export default function Starfield() {
  const ref = useRef(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas.getContext('2d');
    const reduced = prefersReducedMotion();
    let w = 0, h = 0, raf = 0, stars = [];
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    function resize() {
      w = window.innerWidth; h = window.innerHeight;
      canvas.width = w * dpr; canvas.height = h * dpr;
      canvas.style.width = w + 'px'; canvas.style.height = h + 'px';
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const count = Math.round((w * h) / 7500);
      stars = Array.from({ length: count }, () => {
        const depth = Math.random() < 0.6 ? 1 : Math.random() < 0.7 ? 2 : 3;
        return { x: Math.random() * w, y: Math.random() * h, r: depth * 0.45 + Math.random() * 0.5, depth, phase: Math.random() * Math.PI * 2, speed: 0.6 + Math.random() * 1.6, hue: Math.random() < 0.2 ? 330 : Math.random() < 0.3 ? 190 : 260 };
      });
    }

    function draw(t) {
      ctx.clearRect(0, 0, w, h);
      const scroll = window.scrollY;
      for (const s of stars) {
        const y = (((s.y - scroll * 0.04 * s.depth) % h) + h) % h;
        const a = reduced ? 0.8 : 0.45 + 0.55 * Math.abs(Math.sin(t / 1000 * s.speed + s.phase));
        ctx.beginPath();
        ctx.arc(s.x, y, s.r, 0, Math.PI * 2);
        ctx.fillStyle = `hsla(${s.hue}, 90%, ${s.depth === 3 ? 92 : 82}%, ${a})`;
        ctx.fill();
      }
      if (!reduced) raf = requestAnimationFrame(draw);
    }

    resize();
    window.addEventListener('resize', resize);
    raf = requestAnimationFrame(draw);
    return () => { cancelAnimationFrame(raf); window.removeEventListener('resize', resize); };
  }, []);

  return <canvas ref={ref} className="starfield" aria-hidden="true" />;
}
