/** Onda's mark: the wave, monochrome, and the name. */
export function Wordmark() {
  return (
    <div className="flex items-center gap-2">
      <span className="grid size-7 place-items-center rounded-lg bg-ink text-bg">
        <svg viewBox="0 0 24 24" width="17" height="17" aria-hidden>
          <path
            d="M3 14c2.5 0 2.5-5 5-5s2.5 7 5 7 2.5-9 5-9 2 4 3 4"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </span>
      <span className="text-[15px] font-semibold tracking-tight">onda</span>
    </div>
  );
}
