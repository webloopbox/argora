interface ArgoraMarkProps {
  /** Rendered size in px. The geometry is drawn on a 100-unit grid and scales cleanly. */
  size?: number;
  className?: string;
}

/**
 * The Argora mark: a three-node argument graph. A blue thesis at the top, one
 * green (support) and one red (challenge) argument hanging off it - the whole
 * product in one glyph.
 *
 * Green and red here carry their product meaning (For / Against), so the mark
 * stays consistent with the load-bearing colour coding rather than borrowing
 * it. The colours come from the `pro` / `against` theme scales, with lighter
 * steps in dark mode, so the mark ignores `currentColor`.
 */
export function ArgoraMark({ size = 24, className }: ArgoraMarkProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      role="img"
      aria-hidden="true"
      className={`overflow-visible ${className ?? ""}`}
    >
      <line
        x1="50"
        y1="22"
        x2="24"
        y2="78"
        strokeWidth="8"
        strokeLinecap="round"
        className="stroke-pro-600 dark:stroke-pro-500"
      />
      <line
        x1="50"
        y1="22"
        x2="76"
        y2="78"
        strokeWidth="8"
        strokeLinecap="round"
        className="stroke-against-600 dark:stroke-against-500"
      />
      <circle cx="50" cy="20" r="14" className="fill-blue-600 dark:fill-blue-500" />
      <circle cx="24" cy="78" r="12" className="fill-pro-600 dark:fill-pro-500" />
      <circle cx="76" cy="78" r="12" className="fill-against-600 dark:fill-against-500" />
    </svg>
  );
}
