import { useEffect, useRef, useState } from "react";

/** True when the user asked the OS to reduce motion. Live-updates. */
export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(
    () =>
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
  );

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const on = () => setReduced(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);

  return reduced;
}

/**
 * Animate a number from 0 → target on mount / when target changes.
 * Numbers that accumulate (streaks, reliability, hours) should *land*,
 * not just appear — that's the "you built this over time" feeling.
 *
 * Respects prefers-reduced-motion by snapping straight to the value.
 */
export function useCountUp(
  target: number,
  { duration = 900, decimals = 0 }: { duration?: number; decimals?: number } = {}
): number {
  const reduced = useReducedMotion();
  const [value, setValue] = useState(reduced ? target : 0);
  const fromRef = useRef(0);
  const rafRef = useRef<number | null>(null);
  const startRef = useRef<number | null>(null);

  useEffect(() => {
    if (reduced || !Number.isFinite(target)) {
      setValue(target);
      return;
    }

    const from = fromRef.current;
    startRef.current = null;

    const ease = (t: number) => 1 - Math.pow(1 - t, 3); // easeOutCubic

    const step = (ts: number) => {
      if (startRef.current === null) startRef.current = ts;
      const elapsed = ts - startRef.current;
      const t = Math.min(1, elapsed / duration);
      const next = from + (target - from) * ease(t);
      setValue(next);
      if (t < 1) {
        rafRef.current = requestAnimationFrame(step);
      } else {
        fromRef.current = target;
      }
    };

    rafRef.current = requestAnimationFrame(step);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      fromRef.current = value;
    };
  }, [target, duration, reduced]);

  const factor = Math.pow(10, decimals);
  return Math.round(value * factor) / factor;
}
