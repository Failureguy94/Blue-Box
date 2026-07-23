import { useMemo } from "react";

/**
 * A generated abstract mark, seeded from a user's anonymous code.
 *
 * The product thesis is "identity is earned, not given" — so an anonymous
 * partner shouldn't be *nothing*. They get a stable, on-brand geometric
 * identity (a box holding a mirrored ink pattern) that says who they are
 * without revealing anything real. On reveal, the same box holds a real
 * (still simple) avatar instead — the mark becoming a face.
 */

/** Deterministic 32-bit hash (FNV-1a) of a seed string. */
function hash(seed: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

interface Props {
  seed: string;
  size?: number;
  /** When true, render the revealed avatar instead of the abstract pattern. */
  revealed?: boolean;
  avatarUrl?: string | null;
  displayName?: string;
  /** Play the morph animation (use only at the actual reveal moment). */
  animateReveal?: boolean;
}

export default function AnonymousMark({
  seed,
  size = 44,
  revealed = false,
  avatarUrl,
  displayName,
  animateReveal = false
}: Props) {
  const cells = useMemo(() => {
    const h = hash(seed);
    // 5-wide grid, horizontally mirrored → 3 unique columns, 5 rows = 15 bits.
    const out: boolean[][] = [];
    for (let y = 0; y < 5; y++) {
      const row: boolean[] = [];
      for (let x = 0; x < 3; x++) {
        const bit = (h >> (y * 3 + x)) & 1;
        row[x] = bit === 1;
      }
      // mirror columns 3,4 from columns 1,0
      row[3] = row[1];
      row[4] = row[0];
      out.push(row);
    }
    return out;
  }, [seed]);

  // A seeded tint kept strictly inside the blue family so identicons never
  // turn into a rainbow that fights the single-ink identity.
  const tintShift = useMemo(() => (hash(seed + "·tint") % 24) - 12, [seed]);

  const cls = `anon-mark${animateReveal ? " revealing" : ""}`;

  if (revealed) {
    const initials = (displayName ?? seed)
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() ?? "")
      .join("");

    return (
      <div
        className={cls}
        style={{
          width: size,
          height: size,
          borderRadius: 8,
          overflow: "hidden",
          border: "1px solid var(--ink)",
          display: "grid",
          placeItems: "center",
          background: "var(--ink)",
          color: "var(--card)",
          fontFamily: "var(--font-display)",
          fontWeight: 620,
          fontSize: size * 0.38
        }}
        aria-label={displayName ? `${displayName} avatar` : "Revealed avatar"}
      >
        {avatarUrl ? (
          <img
            src={avatarUrl}
            alt=""
            style={{ width: "100%", height: "100%", objectFit: "cover" }}
          />
        ) : (
          initials || "☺"
        )}
      </div>
    );
  }

  const pad = size * 0.14;
  const grid = size - pad * 2;
  const c = grid / 5;
  const ink = `hsl(${228 + tintShift} 60% 55%)`;

  return (
    <svg
      className={cls}
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      role="img"
      aria-label="Anonymous partner mark"
    >
      <rect
        x="0.5"
        y="0.5"
        width={size - 1}
        height={size - 1}
        rx="8"
        fill="var(--ink-wash)"
        stroke="var(--border)"
      />
      {cells.map((row, y) =>
        row.map(
          (on, x) =>
            on && (
              <rect
                key={`${x}-${y}`}
                x={pad + x * c}
                y={pad + y * c}
                width={c + 0.5}
                height={c + 0.5}
                rx={c * 0.22}
                fill={ink}
              />
            )
        )
      )}
    </svg>
  );
}
