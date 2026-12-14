import { Link } from "react-router-dom";
import type { ReactNode } from "react";
import BoxMark from "./BoxMark";
import ThemeToggle from "./ThemeToggle";

/** Frame for the logged-out and pre-onboarding screens. */
export default function AuthShell({
  children,
  wide = false
}: {
  children: ReactNode;
  wide?: boolean;
}) {
  return (
    <div className="auth-wrap">
      <div className="auth-top">
        <Link to="/" className="brand">
          <BoxMark />
          Blue-Box
        </Link>
        <ThemeToggle />
      </div>
      <main className="auth-main">
        <div
          className={wide ? "auth-card onboard" : "auth-card"}
          style={wide ? { maxWidth: 560 } : undefined}
        >
          {children}
        </div>
      </main>
    </div>
  );
}
