import React from 'react';

/* Original illustrations drawn for CodeLens. All SVG so they stay sharp and animate with GSAP. */

export function Planet({ id, size = 200, c1, c2, c3, ring = false, bands = false, craters = false, className = '' }) {
  const h = ring ? size * 0.62 : size;
  return (
    <svg className={className} width={size * (ring ? 1.9 : 1)} height={ring ? size * 1.2 : size} viewBox={ring ? '-45 -30 190 120' : '0 0 100 100'} aria-hidden="true" focusable="false">
      <defs>
        <radialGradient id={`pg-${id}`} cx="32%" cy="28%" r="80%">
          <stop offset="0%" stopColor={c1} />
          <stop offset="55%" stopColor={c2} />
          <stop offset="100%" stopColor={c3} />
        </radialGradient>
        <clipPath id={`pc-${id}`}><circle cx="50" cy="50" r="40" /></clipPath>
        <linearGradient id={`rg-${id}`} x1="0" x2="1">
          <stop offset="0" stopColor={c1} stopOpacity="0" />
          <stop offset="0.5" stopColor={c1} stopOpacity="0.85" />
          <stop offset="1" stopColor={c2} stopOpacity="0.1" />
        </linearGradient>
      </defs>
      {ring && <ellipse cx="50" cy="50" rx="78" ry="17" fill="none" stroke={`url(#rg-${id})`} strokeWidth="5" transform="rotate(-16 50 50)" opacity="0.9" />}
      <circle cx="50" cy="50" r="40" fill={`url(#pg-${id})`} />
      {bands && (
        <g clipPath={`url(#pc-${id})`} opacity="0.35">
          <rect x="0" y="34" width="100" height="6" fill={c3} />
          <rect x="0" y="48" width="100" height="9" fill={c1} opacity="0.5" />
          <rect x="0" y="64" width="100" height="5" fill={c3} />
        </g>
      )}
      {craters && (
        <g clipPath={`url(#pc-${id})`} fill={c3} opacity="0.35">
          <circle cx="36" cy="40" r="7" /><circle cx="62" cy="58" r="10" /><circle cx="48" cy="72" r="4" /><circle cx="66" cy="34" r="3.5" />
        </g>
      )}
      <circle cx="50" cy="50" r="40" fill="none" stroke="#fff" strokeOpacity="0.12" />
    </svg>
  );
}

export function Astronaut({ className = '' }) {
  return (
    <svg className={className} width="260" height="340" viewBox="0 0 260 340" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="suit" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ffffff" /><stop offset="1" stopColor="#c9bff0" />
        </linearGradient>
        <linearGradient id="visor" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#3a1d8f" /><stop offset="0.6" stopColor="#1a0a4d" /><stop offset="1" stopColor="#ff4fa3" />
        </linearGradient>
        <radialGradient id="lensGlow" cx="50%" cy="50%" r="50%">
          <stop offset="0" stopColor="#7ee8ff" stopOpacity="0.55" /><stop offset="1" stopColor="#7ee8ff" stopOpacity="0" />
        </radialGradient>
      </defs>
      {/* tether */}
      <path d="M130 250 C 60 300, 190 320, 120 340" fill="none" stroke="#ff7ac6" strokeWidth="3" strokeLinecap="round" opacity="0.7" />
      {/* backpack */}
      <rect x="78" y="118" width="104" height="110" rx="26" fill="#9d8ee0" />
      {/* legs */}
      <rect x="96" y="214" width="30" height="82" rx="15" fill="url(#suit)" transform="rotate(8 111 214)" />
      <rect x="136" y="214" width="30" height="86" rx="15" fill="url(#suit)" transform="rotate(-6 151 214)" />
      <rect x="92" y="282" width="38" height="20" rx="9" fill="#ff4fa3" transform="rotate(8 111 292)" />
      <rect x="134" y="288" width="38" height="20" rx="9" fill="#ff4fa3" transform="rotate(-6 153 298)" />
      {/* torso */}
      <rect x="88" y="120" width="84" height="108" rx="30" fill="url(#suit)" />
      <rect x="112" y="150" width="36" height="26" rx="7" fill="#2a1466" />
      <circle cx="122" cy="163" r="4" fill="#ff7ac6" /><circle cx="136" cy="163" r="4" fill="#7ee8ff" />
      {/* left arm */}
      <rect x="52" y="132" width="26" height="72" rx="13" fill="url(#suit)" transform="rotate(24 65 138)" />
      {/* right arm raised holding lens */}
      <rect x="176" y="112" width="26" height="76" rx="13" fill="url(#suit)" transform="rotate(-52 189 125)" />
      {/* lens */}
      <circle cx="222" cy="84" r="46" fill="url(#lensGlow)" />
      <circle cx="222" cy="84" r="30" fill="#7ee8ff" fillOpacity="0.14" stroke="#ffd6ef" strokeWidth="6" />
      <path d="M205 72 A 20 20 0 0 1 222 62" fill="none" stroke="#fff" strokeWidth="4" strokeLinecap="round" opacity="0.85" />
      <path d="M200 108 L 184 128" stroke="#ffd6ef" strokeWidth="9" strokeLinecap="round" />
      {/* helmet */}
      <circle cx="130" cy="82" r="50" fill="url(#suit)" />
      <ellipse cx="130" cy="84" rx="36" ry="31" fill="url(#visor)" />
      <path d="M104 74 Q114 60 132 62" fill="none" stroke="#fff" strokeWidth="5" strokeLinecap="round" opacity="0.55" />
      <circle cx="94" cy="62" r="4" fill="#ff4fa3" />
    </svg>
  );
}

export function Comet({ className = '' }) {
  return (
    <svg className={className} width="240" height="70" viewBox="0 0 240 70" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="comet" x1="1" x2="0">
          <stop offset="0" stopColor="#fff" /><stop offset="0.15" stopColor="#ff9bd5" /><stop offset="1" stopColor="#ff4fa3" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d="M232 35 L 10 22 L 10 48 Z" fill="url(#comet)" opacity="0.9" />
      <circle cx="228" cy="35" r="9" fill="#fff" />
    </svg>
  );
}

export function Logo({ size = 28 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" focusable="false">
      <defs><linearGradient id="lg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#ff9bd5" /><stop offset="1" stopColor="#7ee8ff" /></linearGradient></defs>
      <circle cx="14" cy="14" r="9" fill="none" stroke="url(#lg)" strokeWidth="3" />
      <path d="M21 21l7 7" stroke="url(#lg)" strokeWidth="3.6" strokeLinecap="round" />
      <circle cx="11.5" cy="12" r="1.8" fill="#fff" /><circle cx="16.5" cy="16" r="1.8" fill="#fff" />
      <path d="M11.5 12 16.5 16" stroke="#fff" strokeWidth="1.2" />
    </svg>
  );
}
