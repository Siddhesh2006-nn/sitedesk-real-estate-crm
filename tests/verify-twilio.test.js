import test from "node:test";
import assert from "node:assert/strict";
import twilio from "twilio";
import { validEvent } from "../api/verify-twilio.js";
test("Verifier accepts signed sandbox messages and status updates only for the configured URL", () => {
  const config = {
    TWILIO_ACCOUNT_SID: "ACtest",
    TWILIO_AUTH_TOKEN: "local-test",
    TWILIO_WEBHOOK_URL: "https://example.com/webhook/test",
  };
  for (const payload of [
    { Body: "hello + world" },
    { MessageStatus: "read" },
  ]) {
    const fields = {
      ...payload,
      MessageSid: "SM" + "1".repeat(32),
      AccountSid: "ACtest",
    };
    const signature = twilio.getExpectedTwilioSignature(
      config.TWILIO_AUTH_TOKEN,
      config.TWILIO_WEBHOOK_URL,
      fields,
    );
    assert.ok(validEvent(config, { signature, fields }));
    assert.equal(validEvent(config, { fields }), false);
    assert.equal(
      validEvent(config, { signature, fields: { ...fields, Body: "changed" } }),
      false,
    );
    assert.equal(
      validEvent(
        { ...config, TWILIO_WEBHOOK_URL: "https://example.com/else" },
        { signature, fields },
      ),
      false,
    );
    assert.equal(
      validEvent(config, {
        signature,
        fields: { ...fields, AccountSid: "other" },
      }),
      false,
    );
  }
});
