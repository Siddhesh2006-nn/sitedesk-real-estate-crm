import test from "node:test";
import assert from "node:assert/strict";
import twilio from "twilio";
import handler from "../api/twilio.js";
test("Twilio ingress fails closed and forwards only authentic form callbacks", async (t) => {
  const url = "https://crm.example.com/api/twilio",
    token = "test-only",
    body = { AccountSid: "ACtest", Body: "Hello + 1", MessageSid: "SM" + "a".repeat(32) };
  const config = {
    TWILIO_AUTH_TOKEN: token,
    TWILIO_ACCOUNT_SID: body.AccountSid,
    TWILIO_WEBHOOK_URL: url,
    N8N_INBOUND_URL: "https://automation.example.com/webhook/test",
    N8N_INBOUND_SECRET: "stub".repeat(10),
  };
  const initial = { ...process.env };
  t.after(() => {
    for (const key of Object.keys(config))
      if (initial[key] === undefined) delete process.env[key];
      else process.env[key] = initial[key];
  });
  Object.assign(process.env, config);
  t.mock.method(globalThis, "fetch", async (target, opts) => {
    assert.equal(target, config.N8N_INBOUND_URL);
    assert.equal(opts.headers["X-SiteDesk-Ingress"], config.N8N_INBOUND_SECRET);
    if (!opts.body.has("MessageStatus")) assert.equal(opts.body.get("Body"), body.Body);
    return new Response("ok");
  });
  let status;
  const run = async (signature, params = body) => {
    await handler(
      {
        url: "/api/twilio",
        method: "POST",
        body: params,
        headers: {
          "content-type": "application/x-www-form-urlencoded",
          "x-twilio-signature": signature,
        },
      },
      {
        setHeader() {},
        writeHead(code) {
          status = code;
          return this;
        },
        end() {},
      },
    );
    return status;
  };
  const sig = twilio.getExpectedTwilioSignature(token, url, body);
  assert.equal(await run(undefined), 403);
  assert.equal(await run(sig, null), 403);
  assert.equal(await run(sig, { ...body, Body: ["one", "two"] }), 403);
  assert.equal(await run(sig, Object.create(body)), 403);
  assert.equal(await run(sig, { ...body, Body: "changed" }), 403);
  const invalid = { ...body, MessageSid: "" };
  assert.equal(await run(twilio.getExpectedTwilioSignature(token, url, invalid), invalid), 403);
  assert.equal(await run(twilio.getExpectedTwilioSignature(token, url + "/other", body)), 403);
  assert.equal(fetch.mock.callCount(), 0);
  assert.equal(await run(sig), 200);
  const delivery = { AccountSid: body.AccountSid, MessageSid: body.MessageSid, MessageStatus: "delivered" };
  assert.equal(await run(twilio.getExpectedTwilioSignature(token, url, delivery), delivery), 200);
  delete process.env.N8N_INBOUND_SECRET;
  assert.equal(await run(sig), 503);
  assert.equal(fetch.mock.callCount(), 2);
});
