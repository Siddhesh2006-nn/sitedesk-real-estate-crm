import test from "node:test";
import assert from "node:assert/strict";
import { monitor } from "../monitor.js";
test("n8n feed scopes records and keeps credentials and execution inputs off the page", async () => {
  const calls = [];
  const run = {
    id: "45",
    workflowId: "a",
    status: "error",
    mode: "webhook",
    startedAt: "2026-01-01T00:00:00Z",
  };
  const poll = monitor(async (url, opts) => {
    calls.push(url);
    assert.equal(opts.headers["X-N8N-API-KEY"], "local-only");
    if (url.includes("workflows?"))
      return Response.json({
        data: [
          {
            name: "RE | Test",
            id: "a",
            active: true,
            nodes: [
              {
                name: "Intake",
                type: "n8n-nodes-base.webhook",
                parameters: { token: "secret" },
              },
            ],
          },
          { name: "unrelated", id: "b" },
        ],
      });
    if (url.includes("executions?"))
      return Response.json({
        data: [run, { ...run, workflowId: "b", id: "46" }],
      });
    return Response.json({
      ...run,
      data: {
        resultData: {
          error: { node: { name: "Intake" }, message: "Token: hidden" },
          runData: { private: "secret" },
        },
      },
    });
  });
  assert.equal((await poll("")).state, "unconfigured");
  const data = await poll("local-only");
  assert.equal(data.catalog.length, 1);
  assert.equal(data.runs.length, 1);
  assert.equal(data.runs[0].node, "Intake");
  assert.equal(data.runs[0].trigger_name, "Intake");
  assert.doesNotMatch(
    JSON.stringify(data),
    /secret|hidden|local-only|unrelated/,
  );
  assert.equal(calls.length, 3);
});
test("Invalid credentials report degraded coverage", async () => {
  const poll = monitor(async () => new Response(null, { status: 401 }));
  assert.equal((await poll("x")).state, "denied");
});
