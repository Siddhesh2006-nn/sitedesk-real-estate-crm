import { feed } from "./monitor.js";
import { createServer } from "node:http";
import {
  readFileSync,
  writeFileSync,
  renameSync,
  existsSync,
  mkdirSync,
} from "node:fs";
import { randomUUID } from "node:crypto";
import { apply } from "./actions.js";

const port = Number(process.env.PORT || 4275),
  host = "127.0.0.1:" + port;
const dir = process.env.DATA_DIR || "private";
mkdirSync(dir, { recursive: true });
const file = dir + "/workspace.json";
const read = (p) => JSON.parse(readFileSync(p));
const live = !process.env.DATA_DIR;
let db = live ? null : read(existsSync(file) ? file : dir + "/source.json");
const assets = {
  "/vault.js": ["vault.js", "text/javascript"],
  "/pdf.mjs": [
    "../node_modules/pdfjs-dist/build/pdf.min.mjs",
    "text/javascript",
  ],
  "/pdf.worker.mjs": [
    "../node_modules/pdfjs-dist/build/pdf.worker.min.mjs",
    "text/javascript",
  ],
  "/live.js": ["live.js", "text/javascript"],
  "/login.css": ["login.css", "text/css"],
  "/supabase.js": [
    "../node_modules/@supabase/supabase-js/dist/umd/supabase.js",
    "text/javascript",
  ],
  "/": ["index.html", "text/html"],
  "/app.js": ["app.js", "text/javascript"],
  "/style.css": ["style.css", "text/css"],
};
createServer(async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader(
    "Content-Security-Policy",
    "default-src 'self'; worker-src 'self'; img-src 'self' blob: https://placehold.co https://yourprojectreference.supabase.co; media-src 'self' blob:; object-src 'none'; connect-src 'self' https://yourprojectreference.supabase.co wss://yourprojectreference.supabase.co; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
  );
  if (
    req.headers.host !== host ||
    (req.headers["sec-fetch-site"] === "cross-site" &&
      !(
        live &&
        req.method === "GET" &&
        req.url.split("?")[0] === "/" &&
        req.headers["sec-fetch-mode"] === "navigate"
      ))
  ) {
    res.writeHead(403).end();
    return;
  }
  try {
    if (live && req.url.startsWith("/?")) req.url = "/";
    if (
      req.method === "GET" &&
      /^\/pdf-resources\/(standard_fonts|cmaps|wasm)\/[\w.-]+\.(pfb|ttf|bcmap|wasm|js)$/.test(
        req.url,
      )
    ) {
      res.setHeader(
        "Content-Type",
        req.url.endsWith(".wasm")
          ? "application/wasm"
          : req.url.endsWith(".js")
            ? "text/javascript"
            : "application/octet-stream",
      );
      return res.end(
        readFileSync(
          "node_modules/pdfjs-dist/" + req.url.slice("/pdf-resources/".length),
        ),
      );
    }
    if (req.method === "GET" && Object.hasOwn(assets, req.url)) {
      const [path, type] = assets[req.url];
      res.setHeader("Content-Type", type + "; charset=utf-8");
      return res.end(readFileSync("public/" + path));
    }
    if (live && req.url === "/api/automations" && req.method === "GET") {
      try {
        return await feed(req, res);
      } catch {
        return res.writeHead(503).end("{}");
      }
    }
    if (req.url === "/mode.json") return res.end(JSON.stringify({ live }));
    if (live || req.url !== "/api") {
      res.writeHead(404).end();
      return;
    }
    res.setHeader("Content-Type", "application/json");
    if (req.method === "POST") {
      if (
        live ||
        req.headers.origin !== "http://" + host ||
        req.headers["content-type"] !== "application/json"
      )
        throw Error("Read only");
      let body = "";
      for await (const chunk of req.setEncoding("utf8")) {
        body += chunk;
        if (body.length > 24000) throw Error("Too long");
      }
      const action = JSON.parse(body);
      const next =
        action.type === "reset"
          ? read(dir + "/source.json")
          : structuredClone(db);
      if (action.type !== "reset") apply(next, action, randomUUID());
      writeFileSync(file + ".tmp", JSON.stringify(next));
      renameSync(file + ".tmp", file);
      db = next;
    } else if (req.method !== "GET") throw Error("Unsupported method");
    res.end(JSON.stringify({ ...db, live }));
  } catch (e) {
    res.writeHead(400).end(JSON.stringify({ error: e.message }));
  }
}).listen(port, "127.0.0.1", () => console.log("Listening http://" + host));
