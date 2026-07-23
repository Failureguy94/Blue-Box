import { useTheme } from "../context/ThemeContext";

/** Paper ⇄ Ink switch. Sun = day/paper, moon = night/ink. */
export default function ThemeToggle() {
  const { theme, toggle } = useTheme();
  const isInk = theme === "ink";

  return (
    <button
      type="button"
      className="theme-toggle"
      onClick={toggle}
      aria-label={isInk ? "Switch to paper (light) mode" : "Switch to ink (dark) mode"}
      title={isInk ? "Paper mode" : "Ink mode"}
    >
      <span className={`knob ${isInk ? "" : "on"}`} aria-hidden>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <circle cx="12" cy="12" r="4.2" />
          <path
            strokeLinecap="round"
            d="M12 2.5v2.2M12 19.3v2.2M4.4 4.4l1.6 1.6M18 18l1.6 1.6M2.5 12h2.2M19.3 12h2.2M4.4 19.6l1.6-1.6M18 6l1.6-1.6"
          />
        </svg>
      </span>
      <span className={`knob ${isInk ? "on" : ""}`} aria-hidden>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M20 14.5A7.5 7.5 0 1 1 9.5 4a6 6 0 0 0 10.5 10.5Z"
          />
        </svg>
      </span>
    </button>
  );
}
