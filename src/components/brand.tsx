export function BrandMark({ className = "" }: { className?: string }) {
  return (
    <span
      className={`inline-grid size-9 shrink-0 place-items-center rounded-xl bg-[var(--color-primary)] text-[var(--text-on-dark)] ${className}`}
      aria-hidden="true"
    >
      <svg viewBox="0 0 24 24" className="size-5" fill="none">
        <path
          d="M12 19V6.5"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
        <path
          d="M6.5 11.5 12 6 17.5 11.5"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </span>
  );
}
