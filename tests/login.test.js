import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { chromium } from "playwright-core";
test("Default server hides the snapshot and requires a live login", async (t) => {
  const server = spawn(process.execPath, ["server.js"], {
    env: { ...process.env, PORT: "4281", DATA_DIR: "" },
  });
  t.after(() => server.kill());
  await once(server.stdout, "data");
  const base = "http://127.0.0.1:4281";
  for (const url of ["/private/source.json", "/api", "/.env", "/server.js"])
    assert.equal((await fetch(base + url)).status, 404);
  const browser = await chromium.launch({ channel: "chrome" });
  t.after(() => browser.close());
  const p = await browser.newPage();
  p.setDefaultTimeout(6000);
  await p.route("**/auth/v1/token**", (r) =>
    r.fulfill({
      status: 400,
      json: {
        error: "invalid_grant",
        error_description: "Invalid login credentials",
      },
    }),
  );
  await p.route("**/auth/v1/settings", (r) =>
    r.fulfill({ json: { external: { google: false } } }),
  );
  await p.goto(base + "/#error=access_denied&error_description=expired");
  await p.getByText(/invalid or expired/).waitFor();
  assert.equal(new URL(p.url()).hash, "");
  assert.equal(await p.locator("button[value=google]").isVisible(), true);
  await p.route("**/auth/v1/settings", (r) =>
    r.fulfill({ json: { external: { google: true } } }),
  );
  await p.reload();
  await p.locator("button[value=google]").waitFor();
  await p.setViewportSize({ width: 390, height: 844 });
  await p.click(".switch");
  await p.fill("[name=email]", "TestUser@gmail.com");
  await p.fill("[name=password]", "weak");
  await p.click(".eye >> nth=0");
  assert.equal(await p.getAttribute("[name=password]", "type"), "text");
  await p.click(".eye >> nth=0");
  assert.equal(await p.getAttribute("[name=password]", "type"), "password");
  await p.fill("[name=repeat]", "weak");
  await p.click(".primary");
  await p
    .locator("[role=status]")
    .filter({ hasText: "12 characters" })
    .waitFor();
  await p.fill("[name=password]", "StrongTest#249");
  await p.click(".primary");
  await p.getByText("Passwords must match.").waitFor();
  await p.fill("[name=repeat]", "StrongTest#249");
  assert.equal(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    true,
  );
  await p.route("**/auth/v1/signup**", (r) =>
    r.fulfill({ json: { id: "test", identities: [] } }),
  );
  const sent = p.waitForRequest("**/auth/v1/signup**");
  await p.click(".primary");
  assert.equal((await sent).postDataJSON().email, "testuser@gmail.com");
  assert.equal(
    new URL((await sent).url()).searchParams.get("redirect_to"),
    base + "/",
  );
  await p.getByText(/Check your inbox for a confirmation/).waitFor();
  await p.fill("input[name=email]", "test@example.com");
  await p.fill("input[name=password]", "invalidtest");
  await p.click("button.primary");
  await p.getByText("Invalid login credentials").waitFor();
  await p.route("**/auth/v1/token**", (r) =>
    r.fulfill({
      status: 400,
      json: { message: "Email not confirmed", code: "email_not_confirmed" },
    }),
  );
  await p.click("button.primary");
  await p.getByText(/Confirm your email/).waitFor();
  await p.route("**/auth/v1/recover**", (r) => r.fulfill({ json: {} }));
  await p.fill("input[name=password]", "");
  await p.click("button[value=reset]");
  await p.getByText(/check your inbox/).waitFor();
  await p.route("**/auth/v1/settings", (r) =>
    r.fulfill({ json: { external: { google: false } } }),
  );
  await p.click("button[value=google]");
  await p.getByText(/awaiting provider setup/).waitFor();
  await p.route("**/auth/v1/settings", (r) =>
    r.fulfill({ json: { external: { google: true } } }),
  );
  await p.route("**/auth/v1/authorize**", (r) =>
    r.fulfill({ body: "Google redirect" }),
  );
  await p.click("button[value=google]");
  await p.waitForURL(/authorize.*provider=google/);
  assert.equal(new URL(p.url()).searchParams.get("redirect_to"), base + "/");
  assert.equal(await p.locator("nav button").count(), 0);
});
test("A signed-in applicant stays locked and can manage only their password", async (t) => {
  const server = spawn(process.execPath, ["server.js"], {
    env: { ...process.env, PORT: "4283", DATA_DIR: "" },
  });
  t.after(() => server.kill());
  await once(server.stdout, "data");
  const browser = await chromium.launch({ channel: "chrome" });
  t.after(() => browser.close());
  const page = await browser.newPage();
  page.setDefaultTimeout(6000);
  const seen = [];
  await page.route("**/*.supabase.co/**", (r) => {
    const path = new URL(r.request().url()).pathname;
    seen.push(path);
    if (path.endsWith("/sd_owner")) return r.fulfill({ json: false });
    if (path.endsWith("/sd_request_access"))
      return r.fulfill({ json: "pending" });
    if (path.endsWith("/auth/v1/token"))
      return r.fulfill({
        json: {
          access_token: "test",
          refresh_token: "fake",
          token_type: "bearer",
          expires_in: 3600,
          user: { id: "applicant", email: "user@gmail.com" },
        },
      });
    return r.fulfill({ status: 403, json: {} });
  });
  await page.goto("http://127.0.0.1:4283/");
  await page.fill("[name=email]", "user@gmail.com");
  await page.fill("[name=password]", "TestPassword#32");
  await page.click(".primary");
  await page.getByText(/waiting for owner approval/).waitFor();
  assert.equal(await page.locator("nav a").count(), 0);
  assert.deepEqual(
    seen.filter((path) => path.startsWith("/rest/")),
    ["/rest/v1/rpc/sd_owner", "/rest/v1/rpc/sd_request_access"],
  );
  await page.click("[data-a=password]");
  await page.fill("#change [name=password]", "short");
  await page.fill("#change [name=repeat]", "short");
  await page.click("#change .primary");
  await page
    .locator("#change [role=status]")
    .filter({ hasText: "12 characters" })
    .waitFor();
  assert.equal(seen.includes("/auth/v1/user"), false);
});
test("A private revocation event clears the workspace even with a dialog open", async (t) => {
  const server = spawn(process.execPath, ["server.js"], {
    env: { ...process.env, PORT: "4284", DATA_DIR: "" },
  });
  t.after(() => server.kill());
  await once(server.stdout, "data");
  const browser = await chromium.launch({ channel: "chrome" });
  t.after(() => browser.close());
  const page = await browser.newPage();
  page.setDefaultTimeout(4500);
  await page.route("**/supabase.js", (r) =>
    r.fulfill({
      contentType: "text/javascript",
      body: `
 window.supabase={createClient:()=>({
   auth:{getSession:async()=>({data:{session:{user:{id:"member"}}}}),onAuthStateChange(){}},
   rpc:async name=>({data:name==="sd_request_access"?"revoked":name==="sd_owner"&&!sessionStorage.getItem("denied")}),
   from:()=>({select(){return this},order(){return this},range(){return {data:[]}},limit(){return {data:[]}}}),
   channel:()=>({
     on(kind,options,callback){
       if(kind==="postgres_changes"&&options.table==="sd_access_requests"&&options.event==="UPDATE"&&options.filter==="user_id=eq.member"){
         window.simulateRevoke=()=>{
           sessionStorage.setItem("denied","1");
           callback({new:{user_id:"member",status:"revoked"}});
         }
       }
       return this;
     },
     subscribe(cb){cb("SUBSCRIBED")}
   })
 })};`,
    }),
  );
  await page.goto("http://127.0.0.1:4284/#access");
  await page.click('[data-a="password"]');
  await page.waitForSelector("dialog[open]");
  await page.evaluate(() => window.simulateRevoke());
  await page.getByText(/Your access was revoked/).waitFor({ timeout: 3000 });
  assert.equal(await page.locator("nav a,dialog[open]").count(), 0);
});
