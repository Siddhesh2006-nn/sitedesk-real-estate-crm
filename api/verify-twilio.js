import twilio from "twilio";

// Pure verification only. Never forward requests, log payloads or send messages.
export function validEvent(config, input) {
  const {
    TWILIO_ACCOUNT_SID: sid,
    TWILIO_AUTH_TOKEN: token,
    TWILIO_WEBHOOK_URL: url,
  } = config;
  const { signature, fields } = input ?? {};
  if (
    !sid ||
    !token ||
    !url ||
    typeof signature !== "string" ||
    !fields ||
    typeof fields !== "object" ||
    Array.isArray(fields) ||
    !Object.hasOwn(fields, "AccountSid") ||
    fields.AccountSid !== sid ||
    !Object.hasOwn(fields, "MessageSid") ||
    !/^(SM|MM)[0-9a-f]{32}$/i.test(fields.MessageSid) ||
    !Object.values(fields).every((value) => typeof value === "string")
  )
    return false;
  return twilio.validateRequest(token, signature, url, fields);
}

export default function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).end();
  if (!/^application\/json(?:;|$)/i.test(req.headers["content-type"] || ""))
    return res.status(415).end();
  if (
    !process.env.TWILIO_ACCOUNT_SID ||
    !process.env.TWILIO_AUTH_TOKEN ||
    !process.env.TWILIO_WEBHOOK_URL
  )
    return res.status(503).end();
  return res.status(200).json({ valid: validEvent(process.env, req.body) });
}
