// Runs after `vite build` and the SSR build of src/entry-prerender.tsx.
//
// - dist/app.html   : the untouched SPA shell, served for app routes (see vercel.json)
// - dist/index.html : the same shell with the landing page pre-rendered into #root,
//                     plus canonical, Open Graph and JSON-LD for "/".
//
// The client still mounts with createRoot, which replaces the static markup with
// identical live markup, so nothing changes for people with JavaScript.
//
// When you add a client route, add it to the rewrite in vercel.json too; any path
// not listed there gets a real 404 instead of the app.
import { readFile, writeFile, rm } from "node:fs/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dist = path.join(root, "dist");
const ssrDir = path.join(root, "dist-ssr");
const siteUrl = (process.env.SITE_URL || "https://blue-box-web.vercel.app").replace(/\/$/, "");

// src/lib/api.ts reads localStorage when the module loads; give Node a no-op one.
if (!globalThis.localStorage) {
  const store = new Map();
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
    clear: () => store.clear()
  };
}

const { render } = await import(pathToFileURL(path.join(ssrDir, "entry-prerender.js")).href);

const shell = await readFile(path.join(dist, "index.html"), "utf8");
await writeFile(path.join(dist, "app.html"), shell);

const description =
  "Study accountability for exam and placement prep. Blue-Box pairs you with one anonymous student, and every day you both see whether the other showed up. No photos, no chat, no browsing.";

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "WebApplication",
  name: "Blue-Box",
  alternateName: ["Blue-Box study accountability", "Blue Box anonymous study partner"],
  url: `${siteUrl}/`,
  description,
  applicationCategory: "EducationalApplication",
  operatingSystem: "Web",
  audience: {
    "@type": "EducationalAudience",
    educationalRole: "student",
    audienceType: "Students preparing for JEE, NEET, UPSC, GATE, CAT and placements"
  }
};

const head = [
  `<link rel="canonical" href="${siteUrl}/" />`,
  `<meta property="og:type" content="website" />`,
  `<meta property="og:url" content="${siteUrl}/" />`,
  `<meta property="og:title" content="Blue-Box — Anonymous Study Accountability" />`,
  `<meta property="og:description" content="${description}" />`,
  `<meta name="twitter:card" content="summary" />`,
  `<script type="application/ld+json">${JSON.stringify(jsonLd).replace(/</g, "\\u003c")}</script>`
].join("\n    ");

const appHtml = render("/");
if (!shell.includes('<div id="root"></div>'))
  throw new Error("prerender: #root not found in dist/index.html");
if (appHtml.length < 500)
  throw new Error(`prerender: landing page rendered only ${appHtml.length} chars`);

const page = shell
  .replace("</head>", `    ${head}\n  </head>`)
  .replace('<div id="root"></div>', `<div id="root">${appHtml}</div>`);

await writeFile(path.join(dist, "index.html"), page);
await rm(ssrDir, { recursive: true, force: true });
console.log(
  `prerender: wrote dist/index.html (${appHtml.length} chars of landing markup) and dist/app.html`
);
