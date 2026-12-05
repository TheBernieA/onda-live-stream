/** Onda's mark (build/icon.svg: a wave ending in the live dot) and its name, for the top bar. */
export function Wordmark() {
  return (
    <div className="flex items-center gap-2">
      <svg viewBox="100 100 824 824" width="28" height="28" aria-hidden className="shrink-0">
        <rect x="100" y="100" width="824" height="824" rx="186" fill="#1a1a1d" />
        <rect
          x="100.5"
          y="100.5"
          width="823"
          height="823"
          rx="185.5"
          fill="none"
          stroke="#ffffff"
          strokeOpacity="0.1"
        />
        <g transform="translate(-44 0)">
          <path
            d="M276 512 A 116 116 0 0 1 508 512 A 116 116 0 0 0 740 512"
            fill="none"
            stroke="#f2f2f4"
            strokeWidth="72"
            strokeLinecap="round"
          />
          <circle cx="840" cy="512" r="46" fill="var(--color-live)" />
        </g>
      </svg>
      <span className="text-[15px] font-semibold tracking-tight">onda</span>
    </div>
  );
}
