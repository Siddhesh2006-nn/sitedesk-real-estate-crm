import { feed } from "../monitor.js";
export default async function handler(req, res) {
  res.setHeader("Cache-Control", "private, no-store");
  if (req.method !== "GET") return res.writeHead(405, { Allow: "GET" }).end();
  try {
    await feed(req, res);
  } catch {
    res.writeHead(503).end("{}");
  }
}
