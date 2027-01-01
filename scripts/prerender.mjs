/* Runs after `vite build` (npm's postbuild). The app draws every page with
   its script, so on its own every address sends search engines and link
   previews the same page. This writes a real HTML file for each public page
   (dist/<path>.html) from src/data/seoPages.js: its own title,
   description, canonical link, share tags and structured data, and a short
   block of text and links inside the page shell, which the app replaces as
   soon as it loads. It also writes dist/sitemap.xml from the same list.

   Vercel serves these files before its rewrites ("cleanUrls" in
   vercel.json: /puzzles is dist/puzzles.html); addresses without a file
   still reach the app through the rewrites there. */
import { readFileSync, writeFileSync, mkdirSync, existsSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { SEO_PAGES, SITE, LINK_TEXT } from "../src/data/seoPages.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dist = join(root, "dist");
const template = readFileSync(join(dist, "index.html"), "utf8");

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const urlOf = (path) => SITE.url + (path === "/" ? "/" : path);
const fullTitle = (page) => (page.path === "/" ? `${SITE.name} · ${page.title}` : `${page.title} · ${SITE.name}`);

/* Structured data: who runs the site and what it is on Home; where each
   other page sits (a breadcrumb) on the rest. */
function structuredData(page) {
  if (page.path === "/") {
    return [
      { "@context": "https://schema.org", "@type": "WebSite", name: SITE.name, alternateName: SITE.otherNames, url: SITE.url + "/" },
      { "@context": "https://schema.org", "@type": "Organization", name: SITE.name, url: SITE.url + "/", logo: SITE.url + "/icon-512.png", sameAs: SITE.sameAs },
      {
        "@context": "https://schema.org", "@type": "WebApplication", name: SITE.name, url: SITE.url + "/",
        applicationCategory: "GameApplication", operatingSystem: "Any (runs in the browser)",
        description: page.description, image: SITE.image,
        offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
      },
    ];
  }
  /* Home > (parent, e.g. Learn chess) > this page. */
  const parent = page.parent && SEO_PAGES.find((p) => p.path === page.parent);
  const trail = [{ name: SITE.name, path: "/" }, ...(parent ? [{ name: parent.heading, path: parent.path }] : []), { name: page.heading, path: page.path }];
  return [{
    "@context": "https://schema.org", "@type": "BreadcrumbList",
    itemListElement: trail.map((t, i) => ({ "@type": "ListItem", position: i + 1, name: t.name, item: urlOf(t.path) })),
  }];
}

/* Each page's own code (loaded on demand by App.jsx) starts downloading with
   the app's instead of after it. Without this a first visit showed the
   header over an empty page for a moment while that code came in. */
const manifestFile = join(dist, ".vite", "manifest.json");
const manifest = existsSync(manifestFile) ? JSON.parse(readFileSync(manifestFile, "utf8")) : null;
const PLAY = "src/components/PlayView.jsx";
const PAGE_CODE = {
  /* Home: the TV (its thumbnail is Home's largest paint) and the daily
     puzzle's calendar, both loaded after the app starts otherwise. */
  "/": ["src/components/YouTubeTv.jsx", "src/data/dailyCalendar.json"],
  "/game": [PLAY], "/daily": [PLAY],
  "/ranked": ["src/components/ModePages.jsx", PLAY], "/rush": ["src/components/ModePages.jsx", PLAY],
  "/watch": ["src/components/ModePages.jsx", PLAY], "/openings": ["src/components/ModePages.jsx", PLAY],
  "/puzzles": ["src/components/PuzzlesHomePage.jsx"],
  "/leaderboard": ["src/components/LeaderboardPage.jsx"],
  "/review": ["src/components/GameReviewPage.jsx"],
  "/lessons": ["src/components/LessonsPage.jsx"],
  "/blind": ["src/components/BlindTrainerPage.jsx"],
  "/lobby": ["src/pvp/LobbyPage.jsx"],
  "/practice": ["src/components/SelfPlayPage.jsx"],
  "/tactica": ["src/tactica/TacticaPage.jsx"],
  "/privacy": ["src/components/LegalPage.jsx"], "/terms": ["src/components/LegalPage.jsx"], "/accessibility": ["src/components/LegalPage.jsx"],
  "/guides": ["src/components/GuidesPage.jsx"],
};
const codeFor = (path) => PAGE_CODE[path]
  ?? (path.startsWith("/openings/") ? ["src/components/LessonsPage.jsx", "src/components/openings/OpeningTrainer.jsx"]
    : path.startsWith("/guides/") ? PAGE_CODE["/guides"] : []);
const alreadyLoaded = new Set([...template.matchAll(/(?:href|src)="\/(assets\/[^"]+?\.js)"/g)].map((m) => m[1]));
function pageCode(path) {
  if (!manifest) return [];
  const sources = codeFor(path);
  const files = new Set();
  const add = (key) => {
    const e = manifest[key];
    if (!e || files.has(e.file)) return;
    files.add(e.file);
    (e.imports ?? []).forEach(add);
  };
  for (const s of sources) {
    if (!manifest[s]) throw new Error(`prerender: ${s} isn't in the build manifest (renamed?)`);
    add(s);
  }
  return [...files].filter((f) => f.endsWith(".js") && !alreadyLoaded.has(f));
}

function render(page) {
  const title = fullTitle(page);
  let html = template;
  const swap = (re, value) => {
    if (!re.test(html)) throw new Error(`prerender: ${re} not found in dist/index.html`);
    html = html.replace(re, value);
  };
  swap(/<title>[^<]*<\/title>/, `<title>${esc(title)}</title>`);
  swap(/<meta name="description" content="[^"]*" \/>/, `<meta name="description" content="${esc(page.description)}" />`);
  /* A shared link's title and line: a page's own share text if it has one
     (Home: the name and its two main features), else its title. */
  const shareTitle = page.share?.title ?? title, shareText = page.share?.description ?? page.description;
  swap(/<meta property="og:title" content="[^"]*" \/>/, `<meta property="og:title" content="${esc(shareTitle)}" />`);
  swap(/<meta property="og:description" content="[^"]*" \/>/, `<meta property="og:description" content="${esc(shareText)}" />`);
  swap(/<meta name="twitter:title" content="[^"]*" \/>/, `<meta name="twitter:title" content="${esc(shareTitle)}" />`);
  swap(/<meta name="twitter:description" content="[^"]*" \/>/, `<meta name="twitter:description" content="${esc(shareText)}" />`);
  /* Each page's own preview picture (api/page-card.js); Home has og-2700.jpg (scripts/make-og.mjs). */
  if (page.path !== "/") {
    const card = `${SITE.url}/api/page-card?p=${encodeURIComponent(page.path)}`;
    swap(/<meta property="og:image" content="[^"]*" \/>/, `<meta property="og:image" content="${card}" />`);
    swap(/<meta name="twitter:image" content="[^"]*" \/>/, `<meta name="twitter:image" content="${card}" />`);
    swap(/<meta property="og:image:alt" content="[^"]*" \/>/, `<meta property="og:image:alt" content="${esc(page.heading)} on ${esc(SITE.name)}" />`);
  }
  const head = [
    `<link rel="canonical" href="${urlOf(page.path)}" />`,
    `<meta property="og:url" content="${urlOf(page.path)}" />`,
    ...pageCode(page.path).map((f) => `<link rel="modulepreload" crossorigin href="/${f}" />`),
    ...structuredData(page).map((d) => `<script type="application/ld+json">${JSON.stringify(d).replace(/</g, "\\u003c")}</script>`),
  ].join("\n    ");
  swap(/<\/head>/, `    ${head}\n  </head>`);
  /* Home: the TV's thumbnail is the biggest thing on the page, so before
     anything else (an inline script after the stylesheet would wait for
     it) ask which Short to show and start downloading its thumbnail. A
     browser that asked within the hour already knows; utils/latestShort.js
     picks up the answer from window.__shortP. Pages served this same file
     (any path without its own) skip it. */
  if (page.path === "/") swap(/<meta charset="UTF-8" \/>/, `<meta charset="UTF-8" />\n    <script>(function(){try{if(location.pathname!=="/")return;var thumb=function(v){if(v&&v.id){var i=new Image();i.fetchPriority="high";i.src="https://i.ytimg.com/vi/"+v.id+"/hqdefault.jpg"}return v};var s=JSON.parse(localStorage.getItem("zlegendsBot.latestShort")||"null");if(s&&s.video&&Date.now()-s.fetchedAt<36e5)thumb(s.video);else window.__shortP=fetch("/api/latest-short").then(function(r){return r.ok?r.json():null}).then(thumb).catch(function(){return null})}catch(e){}})()</script>`);
  const links = page.links.map((p) => `<a href="${p}">${esc(LINK_TEXT[p] ?? p)}</a>`).join(" ");
  const text = `<div class="seoText"><h1>${esc(page.heading)}</h1>${page.intro.map((p) => `<p>${esc(p)}</p>`).join("")}<nav aria-label="More on ${esc(SITE.name)}">${links}</nav></div>`;
  swap(/<div id="shell"><header>([\s\S]*?)<\/header><\/div>/, `<div id="shell"><header>$1</header>${text}</div>`);
  return html;
}

for (const page of SEO_PAGES) {
  const file = page.path === "/" ? join(dist, "index.html") : join(dist, page.path.slice(1) + ".html");
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, render(page));
}

/* The manifest is for this script only, not for serving. */
if (manifest) rmSync(join(dist, ".vite"), { recursive: true, force: true });

/* Only a real date: one that said "today" on every build, whatever changed,
   teaches Google to ignore them all. */
const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${SEO_PAGES.filter((p) => !p.noindex).map((p) => `  <url><loc>${urlOf(p.path)}</loc>${p.updated ? `<lastmod>${p.updated}</lastmod>` : ""}</url>`).join("\n")}
</urlset>
`;
writeFileSync(join(dist, "sitemap.xml"), sitemap);
console.log(`prerender: ${SEO_PAGES.length} pages and the sitemap written`);
