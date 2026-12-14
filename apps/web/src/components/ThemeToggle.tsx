import { useTheme } from "../context/ThemeContext";
import Icon from "./Icon";

/** Paper ⇄ Ink. Shows the theme you'd switch to. */
export default function ThemeToggle() {
  const { theme, toggle } = useTheme();
  const isInk = theme === "ink";
  const label = isInk ? "Switch to light theme" : "Switch to dark theme";

  return (
    <button
      type="button"
      className="theme-toggle"
      onClick={toggle}
      aria-label={label}
      title={label}
    >
      <Icon name={isInk ? "sun" : "moon"} size={18} />
    </button>
  );
}
