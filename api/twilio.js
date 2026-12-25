import twilio from "twilio";

// Both inbound messages and status callbacks use the same protected n8n trigger.
export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  const end = (code) => res.writeHead(code).end();
  if (req.method !== "POST") return end(405);
  if (
    req.url !== "/api/twilio" ||
    !/^application\/x-www-form-urlencoded(?:;|$)/i.test(
      req.headers["content-type"] || "",
    )
  )
    return end(400);
  const {
    TWILIO_AUTH_TOKEN: token,
    TWILIO_ACCOUNT_SID: sid,
    TWILIO_WEBHOOK_URL: url,
    N8N_INBOUND_URL: target,
    N8N_INBOUND_SECRET: secret,
  } = process.env;
  if (
    !token ||
    !sid ||
    !secret || secret.length < 32 ||
    !/^https:\/\/[a-z0-9.-]+\/api\/twilio$/i.test(url || "") ||
    !/^https:\/\/automation\.example\.com\/webhook\/[a-z0-9_/-]+$/i.test(
      target || "",
    )
  )
    return end(503);
  const signature = req.headers["x-twilio-signature"];
  const params = req.body;
  if (
    typeof signature !== "string" ||
    !params ||
    typeof params !== "object" ||
    Array.isArray(params) ||
    !Object.hasOwn(params, "AccountSid") ||
    !Object.hasOwn(params, "MessageSid") ||
    !/^(SM|MM)[a-f0-9]{32}$/i.test(params.MessageSid) ||
    params.AccountSid !== sid ||
    !Object.values(params).every((v) => typeof v === "string")
  )
    return end(403);
  if (!twilio.validateRequest(token, signature, url, { ...params }))
    return end(403);
  try {
    const response = await fetch(target, {
      method: "POST",
      headers: { "X-SiteDesk-Ingress": secret },
      body: new URLSearchParams(params),
      redirect: "error",
      signal: AbortSignal.timeout(9000),
    });
    if (!response.ok) return end(502);
    res.setHeader("Content-Type", "text/xml");
    res.writeHead(200).end("<Response/>");
  } catch {
    return end(502);
  }
}
