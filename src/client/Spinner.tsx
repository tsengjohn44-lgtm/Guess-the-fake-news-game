/** Small spinner in the current text color. Decorative: pair it with visible text. */
export const Spinner = ({ className = '' }: { className?: string }) => (
  <span
    aria-hidden="true"
    className={`inline-block h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-current border-r-transparent ${className}`}
  />
);
