import test from "node:test";
import assert from "node:assert/strict";
import { apply } from "../actions.js";
test("Local sales workflow", () => {
  const db = { leads: [], messages: [], site_visits: [], followup_log: [] };
  const run = (type, fields = {}) =>
    apply(db, { type, lead_id: "1", ...fields }, "1");
  const lead = {
    phone: "1234567890",
    name: "Test",
    budget_max: 500,
    status: "new",
  };
  run("lead", lead);
  assert.throws(() => run("lead", { ...lead, lead_id: "" }));
  run("lead", { ...lead, name: "Updated" });
  assert.equal(db.leads[0].name, "Updated");
  run("message", { body: "Hello" });
  assert.equal(db.messages[0].status, "simulated");
  assert.throws(() => run("visit", { visit_at: "2000-01-01" }));
  const due = new Date(Date.now() + 3600000).toISOString();
  run("visit", { visit_at: due });
  run("result", { id: "1", status: "completed" });
  assert.equal(db.leads[0].status, "visited");
  run("task", { task: "Call", due });
  run("done", { id: "1" });
  assert.equal(db.followup_log[0].status, "completed");
  run("pause");
  assert.ok(db.leads[0].ai_paused_until);
  run("pause");
  assert.equal(db.leads[0].ai_paused_until, null);
  run("lead", { ...lead, status: "opted_out" });
  assert.throws(() => run("message", { body: "hello" }));
});

test("Local edits reject stale or mismatched records without changing another lead", () => {
  const db = {
    leads: [{ id: "1", phone: "1234567890", status: "new" }],
    followup_log: [{ id: "a", lead_id: "2", status: "pending" }],
    site_visits: [{ id: "b", lead_id: "2", status: "booked" }],
  };
  const original = structuredClone(db);
  const run = (fields) => apply(db, { lead_id: "1", ...fields }, "test");
  assert.throws(() => run({ type: "done", id: "a" }), /Task unavailable/);
  assert.throws(
    () => run({ type: "result", id: "b", status: "completed" }),
    /Visit unavailable/,
  );
  assert.throws(
    () => run({ type: "task", task: "Test", due: "invalid" }),
    /valid due date/,
  );
  assert.throws(
    () =>
      run({
        type: "lead",
        name: "test",
        phone: "1234567890",
        status: "new",
        budget_max: "1e999",
      }),
    /Invalid details/,
  );
  assert.deepEqual(db, original);
});
