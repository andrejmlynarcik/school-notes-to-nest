/** Flat illustrations in the app's pastel palette. Decorative, so hidden from screen readers. */

/** Sign-in scene: a school bag on a pile of books, with an email arriving under a rainbow. */
export function SchoolScene({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 400 300"
      className={className}
      preserveAspectRatio="xMidYMax meet"
      aria-hidden="true"
    >
      <g fill="none" strokeLinecap="round" strokeWidth="28">
        <path d="M32 290a168 168 0 0 1 336 0" stroke="#e0e0e6" />
        <path d="M74 290a126 126 0 0 1 252 0" stroke="#e8e8ed" />
        <path d="M32 290a168 168 0 0 1 34-101" stroke="#7fc8a2" />
        <path d="M82 246a126 126 0 0 1 40-55" stroke="#f0a58a" />
        <path d="M278 191a126 126 0 0 1 36 45" stroke="#f5cd72" />
        <path d="M345 206a168 168 0 0 1 23 84" stroke="#93cdea" />
      </g>
      <path d="M332 44l6 15 15 6-15 6-6 15-6-15-15-6 15-6z" fill="#16161a" />
      <circle cx="292" cy="98" r="6" fill="#f0a58a" />
      <circle cx="124" cy="112" r="5" fill="#93cdea" />
      {/* Email */}
      <g transform="rotate(-10 78 78)">
        <rect
          x="42"
          y="52"
          width="76"
          height="54"
          rx="10"
          fill="#fff"
          stroke="#16161a"
          strokeWidth="4.5"
        />
        <path
          d="M46 60l32 25 32-25"
          fill="none"
          stroke="#16161a"
          strokeWidth="4.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="116" cy="53" r="10" fill="#e4668f" />
      </g>
      {/* Pencil, tucked behind the bag */}
      <g transform="rotate(16 262 130)">
        <path d="M252 96h20v80h-20z" fill="#f5cd72" />
        <path d="M259 96h7v80h-7z" fill="#e5b04a" />
        <path d="M252 96l10-24 10 24z" fill="#fce3c4" />
        <path d="M258 82l4-10 4 10z" fill="#16161a" />
      </g>
      {/* School bag */}
      <path
        d="M176 104v-10a24 24 0 0 1 48 0v10"
        fill="none"
        stroke="#16161a"
        strokeWidth="8"
        strokeLinecap="round"
      />
      <path d="M146 142a42 42 0 0 1 42-42h24a42 42 0 0 1 42 42v72H146z" fill="#5b57d1" />
      <path d="M232 105a42 42 0 0 1 22 37v72h-22z" fill="#4a41ad" />
      <rect x="170" y="126" width="60" height="9" rx="4.5" fill="#dddbfa" />
      <rect x="162" y="154" width="76" height="60" rx="14" fill="#dddbfa" />
      <path d="M162 176h76" stroke="#16161a" strokeWidth="4.5" />
      <rect x="194" y="170" width="12" height="18" rx="4" fill="#f5cd72" />
      {/* Books */}
      <Book x={112} y={214} width={176} cover="#1c6245" />
      <Book x={128} y={242} width={168} cover="#e08a3c" />
      <Book x={104} y={270} width={188} cover="#e4668f" />
    </svg>
  );
}

function Book({ x, y, width, cover }: { x: number; y: number; width: number; cover: string }) {
  return (
    <g>
      <rect x={x} y={y} width={width} height="28" rx="7" fill={cover} />
      <rect x={x + 16} y={y + 5} width={width - 16} height="18" rx="3" fill="#fffaf0" />
      <path
        d={`M${x + 26} ${y + 11}h${width - 40}M${x + 26} ${y + 17}h${width - 40}`}
        stroke="#dccfb8"
        strokeWidth="1.5"
      />
    </g>
  );
}

/** A desk calendar with a starred day, for the "Next up" card. */
export function CalendarArt({ className }: { className?: string }) {
  const cells = [0, 1, 2, 3, 4, 5, 6, 7];
  return (
    <svg viewBox="0 0 150 140" className={className} aria-hidden="true">
      <ellipse cx="76" cy="130" rx="62" ry="7" fill="#8fcaa7" />
      <path d="M22 124l12-92h84l12 92z" fill="#1c6245" />
      <rect x="22" y="22" width="108" height="94" rx="14" fill="#fff" />
      <path d="M22 50V36a14 14 0 0 1 14-14h80a14 14 0 0 1 14 14v14z" fill="#5b57d1" />
      <g stroke="#16161a" strokeWidth="6" strokeLinecap="round">
        <path d="M50 14v18M76 14v18M102 14v18" />
      </g>
      {cells.map((i) => (
        <rect
          key={i}
          x={34 + (i % 4) * 22}
          y={61 + Math.floor(i / 4) * 24}
          width="16"
          height="16"
          rx="5"
          fill={i === 1 ? "#fbd3e2" : "#e8e8ec"}
        />
      ))}
      <circle cx="108" cy="93" r="19" fill="#f5cd72" />
      <path
        d="M108 81l3.6 7.6 8.2 1-6 5.8 1.5 8.2-7.3-4-7.3 4 1.5-8.2-6-5.8 8.2-1z"
        fill="#16161a"
      />
    </svg>
  );
}
