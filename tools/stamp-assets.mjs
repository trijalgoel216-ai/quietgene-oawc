// GitHub Pages serves this site's scripts with a ten-minute cache and gives no way
// to change that header. Someone who opened the page a few minutes before a fix went
// live gets the old script, which is how a change that was really deployed looked to
// a visitor as though it had never happened. Judges reload too.
//
// So every address this page asks for carries a version. Change ASSET_VERSION, run
// this, and every <script src> and every import of one of our own files moves to an
// address no browser has seen. Run: node tools/stamp-assets.mjs
//
// Only our own files at the top of the repository are stamped. The organisers'
// runtime is left exactly as they published it, and a module must be asked for by
// one name everywhere or the browser and the checks would each hold two copies of it.
import { readFileSync, writeFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const ASSET_VERSION = "25";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
// Stylesheets too: the panel's phone layout lives in assistant.css, and a returning
// browser that kept the old stylesheet would show the old layout under a new script.
export const ourFiles = readdirSync(root).filter((f) => f.endsWith(".js") || f.endsWith(".css"));

const bare = (spec) => spec.replace(/\?v=[^"']*$/, "");
function restamp(text) {
  return text.replace(/(from\s+["']|src="|href=")(\.{1,2}\/|)([\w.-]+\.(?:js|css))(\?v=[^"']*)?(["'])/g,
    (whole, lead, dots, file, _old, quote) => (ourFiles.includes(bare(file))
      ? `${lead}${dots}${file}?v=${ASSET_VERSION}${quote}`
      : whole));
}

// Every page this site actually serves. standalone-index.html is left out on purpose:
// it is a template for a site this project does not own, and a version stamped here
// would be meaningless in whatever repository someone copies it into.
export const ourPages = readdirSync(root).filter((f) => f.endsWith(".html") && f !== "standalone-index.html");

const files = [...ourPages.map((f) => join(root, f)),
  ...ourFiles.filter((f) => f.endsWith(".js")).map((f) => join(root, f)),
  ...readdirSync(join(root, "tests")).filter((f) => f.endsWith(".mjs")).map((f) => join(root, "tests", f))];
let changed = 0;
for (const path of files) {
  const before = readFileSync(path, "utf8");
  const after = restamp(before);
  if (after !== before) { writeFileSync(path, after); changed += 1; }
}
console.log(`Every address this page asks for now carries ?v=${ASSET_VERSION} (${changed} files).`);
