import test from "node:test";
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { spawn } from "node:child_process";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { once } from "node:events";
test("All design routes and persistent local edits", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "sitedesk-"));
  writeFileSync(
    join(dir, "source.json"),
    JSON.stringify({
      leads: [],
      projects: [{ name: "Test", id: "p" }],
      staff: [],
      site_visits: [],
      messages: [],
      followup_log: [],
    }),
  );
  const server = spawn(process.execPath, ["server.js"], {
    env: {
      ...process.env,
      PORT: "4279",
      DATA_DIR: dir,
      SUPABASE_ACCESS_TOKEN: "",
    },
  });
  t.after(() => {
    server.kill();
    rmSync(dir, { recursive: true, force: true });
  });
  await once(server.stdout, "data");
  const browser = await chromium.launch({ channel: "chrome" });
  t.after(() => browser.close());
  const p = await browser.newPage();
  p.setDefaultTimeout(3500);
  p.on("dialog", async (d) => {
    console.log(d.message());
    await d.dismiss();
  });
  const pageErrors = [];
  p.on("pageerror", (e) => pageErrors.push(e.message));
  await p.goto("http://127.0.0.1:4279");
  const click = (s) => p.locator(s).first().click();
  const fill = (key, value) => p.fill("[name=" + key + "]", value);
  const nav = (id) => click('nav a[href="#' + id + '"]');
  await nav("newlead");
  await fill("name", "Test");
  await fill("phone", "1234567890");
  await click("[data-type=lead] .primary");
  await click("[data-a=chat]");
  await fill("body", "Test message");
  await click("form .primary");
  await p.waitForSelector(".bubble");
  await p.reload();
  await p.waitForSelector(".bubble");
  await click("[data-a=pause]");
  await p.getByText("Resume AI").waitFor();
  await nav("booking");
  await fill("date", "2039-01-01");
  await click("[data-type=slots] .primary");
  await click("[data-a=slot]");
  await click("[data-type=book] .primary");
  await p.waitForSelector("[data-a=result]");
  await nav("leads");
  await fill("task", "Call");
  await fill("due", "2039-01-01T10:00");
  await click("[data-type=task] .primary");
  await click("[data-a=done]");
  await p.locator(".tag").filter({ hasText: "completed" }).first().waitFor();
  for (const width of [390, 1366]) {
    await p.setViewportSize({ width, height: 800 });
    for (const hash of await p
      .locator("nav a")
      .evaluateAll((es) => es.map((e) => e.hash))) {
      await nav(hash.slice(1));
      await p.waitForSelector('nav a[aria-current=page][href="' + hash + '"]');
      assert.ok(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
        "overflow " + width + " " + hash,
      );
    }
  }
  assert.deepEqual(pageErrors, []);
});
