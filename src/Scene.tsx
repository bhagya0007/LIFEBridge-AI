import { memo } from 'react'
import type { Kind } from './report.ts'

export const Mark = memo(function Mark() {
  return (
    <svg width="40" height="40" viewBox="0 0 44 44" aria-hidden="true">
      <rect x="1" y="1" width="42" height="42" rx="13" fill="#087468" />
      <g strokeLinecap="round" strokeLinejoin="round" fill="none">
        <path
          d="M8 28V16m28 12V16M8 19c8 0 9-8 14-8s6 8 14 8M8 28c4-9 24-9 28 0"
          stroke="#fff"
          strokeWidth="2.5"
        />
        <path d="M9 33c5-5 8 4 13 0s7 3 13-1" stroke="#9ff4d9" strokeWidth="2.6" />
      </g>
    </svg>
  )
})
const SHRUB_NODES = [0, 1, 2, 3, 4].map((i) => (
  <path key={i} d={`M${77 + i * 6} 96v-5h3v5zM${302 + i * 8} 89h4v8h-4z`} />
))

const WINDOW_NODES = [5, 20, 35, 125, 140, 155].map((i) => (
  <g key={i}>
    <use href="#win" x={i} y="97" />
    <use href="#win" x={i} y="120" />
  </g>
))

const PILLAR_NODES = [50, 66, 96, 112].map((i) => (
  <rect key={i} x={i} y="98" width="7" height="44" fill="#ffefd9" />
))

// Decorative scene only. It does not represent the supplied photo or a real location.
export const Scene = memo(function Scene({ kind, school }: { kind: Kind; school: boolean }) {
  const wet = kind === 'flood'
  return (
    <svg
      className="scene"
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 355 173"
      preserveAspectRatio="xMaxYMax meet"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="water" x1="0" y1="1" x2="0" y2="0">
          <stop stopColor="#5bb0bb" />
          <stop offset="1" stopColor="#97d5d4" />
        </linearGradient>
        <linearGradient id="wash">
          <stop stopColor="#e5f4f1" />
          <stop offset=".36" stopColor="#e5f4f1" stopOpacity="0" />
        </linearGradient>
        <g id="trees">
          <path d="M0 0Q-18-6-12-25Q-10-39-3-45Q4-52 8-34Q25-3 0 0" fill="#60a59a" />
          <path d="M0-38V8m-7-30 7 7 8-13" fill="none" stroke="#256c69" strokeWidth="1.6" />
        </g>
        <g id="win">
          <rect width="9" height="15" rx="1" fill="#30646a" />
          <path d="M0 6h9M4.5 0v15" stroke="#a6c4be" strokeWidth="1.1" />
          <path d="M-1 15h11" stroke="#739a93" strokeWidth="2" />
        </g>
      </defs>
      <circle cx="282" cy="58" r="31" fill="#ffce8b" />
      <g fill="white" opacity=".85">
        <path d="M75 57h65q-2-7-15-6-9-19-27-5-14-3-23 11M288 37h68V27l-21 1q-24-15-32 3-9 0-15 6" />
        <path d="M257 68h63q-7-9-20-6-12-10-22 0-15 0-21 6" />
      </g>
      <path fill="#bddfda" d="m0 103 90-17 21-12 39 22 44-24 14 9 22-25 65 41 60-36v93H0Z" />
      <path
        fill="#9dcac7"
        d="M0 123h45V95h25V81h22v21h11V69h10v7h13v28h20V90h19v23h110V87h32V71h27V57h21v88H0Z"
      />
      <g fill="#72ada7" opacity=".7">
        {SHRUB_NODES}
      </g>
      <path fill="#7cb7ad" d="M0 137Q42 112 80 122T136 106L301 119Q341 96 355 107v43H0Z" />
      <g stroke="#48827c" strokeWidth="1.4" fill="none" strokeLinecap="round">
        <path d="M115 37q4-1 7 4 2-6 7-6m8-15q4 0 6 4 1-4 6-4m9 10q4-1 5 3 2-4 6-4" />
      </g>
      <use href="#trees" transform="translate(105 136) scale(1.28)" />
      <use href="#trees" transform="translate(319 139) scale(1.5)" />
      <g transform="translate(128,0)">
        <rect x="0" y="87" width="169" height="57" fill="#fbecd2" />
        <rect x="0" y="86" width="169" height="7" fill="#dbc6a7" />
        <path d="M-7 87 4 71h158l14 16Z" fill="#487c80" />
        <path d="M-7 87h183" stroke="#214f58" strokeWidth="3" />
        {WINDOW_NODES}
        <rect x="49" y="76" width="71" height="71" fill="#e9cfab" />
        <path d="M84 55V20" stroke="#43615c" strokeWidth="2" />
        <path d="M85 21q12-6 25 0l-4 6 4 5q-12-6-25 0" fill="#ec785c" />
        <path d="M42 77 84 47l43 30z" fill="#fff2db" />
        <path d="m41 77 43-30 44 30M42 78h85" stroke="#275d62" fill="none" strokeWidth="4" />
        {school ? (
          <g>
            <circle cx="84" cy="65" r="8" fill="white" stroke="#315d5e" strokeWidth="1.8" />
            <path d="m84 59v6l4 2" fill="none" stroke="#305152" strokeWidth="1.7" />
          </g>
        ) : (
          <path d="M81 58h6v5h5v6h-5v5h-6v-5h-5v-6h5Z" fill="#d26a53" />
        )}
        <rect x="52" y="83" width="65" height="13" fill="#1e5f60" rx="1" />
        <text
          x="84"
          y="92.7"
          fill="white"
          fontFamily="sans-serif"
          letterSpacing="1.3"
          textAnchor="middle"
          fontWeight="700"
          fontSize="9"
        >
          {school ? 'SCHOOL' : 'CENTRE'}
        </text>
        <path d="M54 99h61v43H54Z" fill="#7d998c" />
        <path d="M73 143v-25a11 11 0 0 1 22 0v25" fill="#285961" />
        {PILLAR_NODES}
      </g>
      <path
        d="M29 144q14-18 46-20 3-20 26-8 10-18 21-4 18-3 23 23 11-5 36 11m91 2q17-33 27-27 17-26 27-3 13-17 29-12v46"
        fill="#397e73"
      />
      <use href="#trees" transform="translate(76 141)" />
      <use href="#trees" transform="translate(346 141) scale(1.35)" />
      <path
        d="M0 138q61-6 106 0t79-1q39-6 76 0t94-3v39H0Z"
        fill={wet ? 'url(#water)' : '#a6cbb0'}
      />
      {wet && (
        <g>
          <path d="M135 142h121l-48 4 32 3-64 5 30-7Z" fill="#f9e6bb" opacity=".8" />
          <path d="M87 154q38-5 66 4t57 0q24-7 57 0t88-4v19H61Z" fill="#4b9da9" />
          <g fill="none" strokeLinecap="round" strokeWidth="2" stroke="#dcf7ec">
            <path d="M43 144h53m4 6h33m18-7h19m-49 20h56m10 0h24m34-12h36m13-10h29m-49 26h38m22-19h22M219 154h15" />
          </g>
          <path d="M100 172q19-5 47-2t73-3 53 2 82-5v9H100" fill="#378b9d" />
        </g>
      )}
      <rect width="128" height="173" fill="url(#wash)" />
    </svg>
  )
})
