/**
 * The Blue-Box mark: two stacked isometric boxes — an open wireframe box
 * (anonymous / unfilled) resting above a solid ink box (revealed / proven).
 * This is the whole product thesis in a logo: identity is earned, not given.
 *
 * Derived from the original hero.png direction that never shipped.
 */
export default function BoxMark({
  size = 26,
  className = "box-mark"
}: {
  size?: number;
  className?: string;
}) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 48 52"
      fill="none"
      aria-hidden
    >
      {/* dashed connectors between the two boxes */}
      <path
        d="M6 17.5 L6 27 M42 17.5 L42 27 M24 24 L24 32"
        stroke="var(--rule-strong)"
        strokeWidth="1"
        strokeDasharray="2 2.5"
      />
      {/* top box — open wireframe (anonymous) */}
      <path
        d="M24 3 L44 12 L24 21 L4 12 Z"
        stroke="var(--text-dim)"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      {/* bottom box — solid ink (revealed / proof) */}
      <path
        d="M24 27 L44 36 L24 45 L4 36 Z"
        fill="var(--ink)"
        stroke="var(--ink)"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <path
        d="M4 36 L4 40 L24 49 L24 45 Z"
        fill="var(--ink-strong)"
        stroke="var(--ink-strong)"
        strokeWidth="1.4"
        strokeLinejoin="round"
        opacity="0.85"
      />
      <path
        d="M44 36 L44 40 L24 49 L24 45 Z"
        fill="var(--ink)"
        stroke="var(--ink)"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
    </svg>
  );
}
