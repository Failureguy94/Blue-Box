import { Link } from "react-router-dom";
import type { ReactNode } from "react";
import BoxMark from "./BoxMark";
import ThemeToggle from "./ThemeToggle";

/**
 * Shared frame for the logged-out / pre-onboarding screens: a centered card
 * under the Blue-Box mark, with the paper⇄ink toggle pinned top-right so the
 * identity choice is available before login too.
 */
export default function AuthShell({ children }: { children: ReactNode }) {
  return (
    <>
      <div style={{ position: "fixed", top: "1.1rem", right: "1.25rem", zIndex: 5 }}>
        <ThemeToggle />
      </div>
      <div className="center-page">
        <div className="auth-card">
          <Link to="/" className="auth-brand" style={{ borderBottom: "none" }}>
            <BoxMark size={24} />
            Blue-Box
          </Link>
          {children}
        </div>
      </div>
    </>
  );
}
