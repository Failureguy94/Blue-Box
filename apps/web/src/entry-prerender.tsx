// Build-time only: renders the public landing page to static HTML so crawlers
// (including AI search crawlers that don't run JavaScript) can read it.
// Used by scripts/prerender.mjs; never shipped to the browser.
import { StrictMode } from "react";
import { renderToString } from "react-dom/server";
import { StaticRouter } from "react-router-dom";
import { ThemeProvider } from "./context/ThemeContext";
import { AuthProvider } from "./context/AuthContext";
import LandingPage from "./pages/LandingPage";

export function render(url: string): string {
  return renderToString(
    <StrictMode>
      <ThemeProvider>
        <AuthProvider>
          <StaticRouter location={url}>
            <LandingPage />
          </StaticRouter>
        </AuthProvider>
      </ThemeProvider>
    </StrictMode>
  );
}
