import { cpSync, mkdirSync, readdirSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";
const assets = {
  ...Object.fromEntries(
    [
      "index.html",
      "app.js",
      "live.js",
      "vault.js",
      "style.css",
      "login.css",
    ].map((name) => [name, "public/" + name]),
  ),
  "supabase.js": "node_modules/@supabase/supabase-js/dist/umd/supabase.js",
  "pdf.mjs": "node_modules/pdfjs-dist/build/pdf.min.mjs",
  "pdf.worker.mjs": "node_modules/pdfjs-dist/build/pdf.worker.min.mjs",
};
mkdirSync("dist", { recursive: true });
for (const [name, source] of Object.entries(assets))
  cpSync(source, "dist/" + name);
writeFileSync("dist/mode.json", JSON.stringify({ live: true }));
for (const dir of ["standard_fonts", "cmaps", "wasm"]) {
  const source = "node_modules/pdfjs-dist/" + dir;
  const dest = "dist/pdf-resources/" + dir;
  mkdirSync(dest, { recursive: true });
  for (const name of readdirSync(source))
    cpSync(source + "/" + name, dest + "/" + name);
  assert.deepEqual(readdirSync(dest).sort(), readdirSync(source).sort());
}
assert.deepEqual(readdirSync("dist/pdf-resources").sort(), [
  "cmaps",
  "standard_fonts",
  "wasm",
]);
assert.deepEqual(
  readdirSync("dist").sort(),
  [...Object.keys(assets), "mode.json", "pdf-resources"].sort(),
);

import { readFileSync } from "node:fs";
// Stop the build without printing matched credentials.
const sensitive = /sbp_[a-z0-9_-]{24,}|sb_secret_[a-z0-9_-]{15,}|-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----|postgres(?:ql)?:\/\/[^/\s]+:[^/\s]+@|GOCSPX-[\w-]{15,}|eyJ[\w-]{15,}\.eyJ[\w-]{15,}\.[\w-]{15,}/i;
for (const file of [
  ...Object.keys(assets).map((name) => "dist/" + name),
  ...readdirSync("api").map((name) => "api/" + name),
  "monitor.js", "vercel.json"
]) {
  if (sensitive.test(readFileSync(file, "utf8")))
    throw new Error("Possible embedded credential in " + file);
}
console.log("Release credential scan passed.");
