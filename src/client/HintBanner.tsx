type HintBannerProps = {
  /** Hints unlocked so far, in order (0, 1 or 2). */
  hints: readonly string[];
};

/** Unlocked hints. Renders nothing until the first wrong guess. */
export const HintBanner = ({ hints }: HintBannerProps) => {
  if (hints.length === 0) return null;
  return (
    <section
      aria-label="Hints"
      aria-live="polite"
      className="border-t border-hint-line bg-hint px-4 py-2.5 text-hint-ink"
    >
      <ol className="space-y-1.5">
        {hints.map((hint, i) => (
          <li key={i} className="flex animate-rise gap-2 text-sm leading-snug">
            <span className="w-[4.25rem] shrink-0 font-bold">
              💡 Hint {i + 1}
            </span>
            <span>{hint}</span>
          </li>
        ))}
      </ol>
    </section>
  );
};
