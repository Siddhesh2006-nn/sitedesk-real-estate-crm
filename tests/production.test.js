import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import handler from "../api/automations.js";

test("Vercel feed rejects anonymous reads and writes without caching", async (t) => {
  const server = createServer(handler).listen(0, "127.0.0.1");
  t.after(() => server.close());
  await once(server, "listening");
  for (const [method, status] of [
    ["GET", 401],
    ["POST", 405],
  ]) {
    const res = await fetch(
      "http://127.0.0.1:" + server.address().port + "/api/automations",
      { method },
    );
    assert.equal(res.status, status);
    assert.match(res.headers.get("cache-control"), /no-store/);
  }
});
test("Valid sessions without owner access cannot read the feed", async (t) => {
  t.mock.method(globalThis, "fetch", async () => Response.json(false));
  let status;
  const response = {
    setHeader() {},
    writeHead(code) {
      status = code;
      return this;
    },
    end(body) {
      assert.equal(body, "{}");
    },
  };
  await handler(
    { method: "GET", headers: { authorization: "Bearer test" } },
    response,
  );
  assert.equal(status, 403);
  assert.equal(fetch.mock.callCount(), 1);
});
