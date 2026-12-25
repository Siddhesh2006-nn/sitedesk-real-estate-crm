import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

test("Verified accounts require explicit approval and lose owner rights on revocation", async (t) => {
  const db = new PGlite();
  t.after(() => db.close());
  const id = (n) => "00000000-0000-0000-0000-00000000000" + n;
  const as = async (n) =>
    db.exec("set role authenticated; set request.uid='" + id(n) + "'");
  const scalar = async (sql) =>
    (await db.query("select " + sql + " as value")).rows[0].value;
  await db.exec(`
 create role anon;create role authenticated;
 create schema auth;
 create function auth.uid() returns uuid language sql as $$select current_setting('request.uid')::uuid$$;
 create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz);
 create table public.re_staff(user_id uuid,email text,active bool,role text);
 insert into auth.users values ('${id(1)}','root@example.com',now()),('${id(2)}','new@example.com',now()),('${id(3)}','unverified@example.com',null);
 insert into public.re_staff values ('${id(1)}','root@example.com',true,'owner');
 `);
  await db.exec(readFileSync("supabase/009_access.sql", "utf8"));
  await db.exec(
    "grant usage on schema auth to authenticated;create publication supabase_realtime;",
  );
  await db.exec(readFileSync("supabase/011_access_events.sql", "utf8"));
  await db.exec("set role anon");
  await assert.rejects(
    db.exec("select user_id,status from sd_access_requests"),
    /permission denied/,
  );
  await assert.rejects(scalar("sd_request_access()"), /permission denied/);
  await as(3);
  await assert.rejects(scalar("sd_request_access()"), /Verify/);
  await as(2);
  assert.equal(await scalar("sd_request_access()"), "pending");
  assert.equal(await scalar("sd_owner()"), false);
  await assert.rejects(
    db.exec("select * from sd_access_requests"),
    /permission denied/,
  );
  await assert.rejects(
    db.exec("select * from sd_list_access()"),
    /Owner required/,
  );
  const ownStatus = async () =>
    (await db.query("select user_id,status from sd_access_requests")).rows;
  assert.deepEqual(await ownStatus(), [{ user_id: id(2), status: "pending" }]);
  await assert.rejects(
    db.exec("update sd_access_requests set status='approved'"),
    /permission denied/,
  );
  const decide = (approve, address = "new@example.com") =>
    scalar(`sd_decide_access('${id(2)}','${address}',${approve})`);
  await assert.rejects(decide(true), /Owner required/);
  await as(1);
  assert.deepEqual(await ownStatus(), []);
  assert.equal(await scalar("sd_owner()"), true);
  assert.equal(
    (await db.query("select * from sd_list_access()")).rows.length,
    1,
  );
  await assert.rejects(decide(true, "wrong@example.com"), /Refresh/);
  await decide(true);
  await as(2);
  assert.equal(await scalar("sd_owner()"), true);
  assert.deepEqual(await ownStatus(), [{ user_id: id(2), status: "approved" }]);
  assert.equal(await scalar("sd_can_approve()"), false);
  await assert.rejects(
    db.exec("select * from sd_list_access()"),
    /Owner required/,
  );
  await assert.rejects(
    scalar(
      "sd_decide_access('00000000-0000-0000-0000-000000000003','unverified@example.com',true)",
    ),
    /Owner required/,
  );
  await assert.rejects(
    db.exec("select * from sd_access_admin"),
    /permission denied/,
  );
  await as(1);
  await decide(false);
  await as(2);
  assert.equal(await scalar("sd_owner()"), false);
  assert.deepEqual(await ownStatus(), [{ user_id: id(2), status: "revoked" }]);
  assert.equal(await scalar("sd_request_access()"), "revoked");
});
test("Search path migration and rollback cover 55 reviewed signatures", async (t) => {
  const db = new PGlite();
  t.after(() => db.close());
  const migration = readFileSync("supabase/010_search_paths.sql", "utf8");
  const signatures = Array.from(
    migration.matchAll(/alter function public\.(re_\w+\([^)]*\)) set/g),
    (m) => m[1],
  );
  assert.equal(signatures.length, 55);
  await db.exec(
    "create role anon; create role authenticated;create schema extensions;create domain extensions.vector as text;" +
      signatures
        .map(
          (s) =>
            "create function public." +
            s +
            " returns boolean language sql as $$select true$$;",
        )
        .join("\n"),
  );
  const count = async () =>
    (
      await db.query(
        "select count(*)::int n from pg_proc where pronamespace='public'::regnamespace and proconfig is not null",
      )
    ).rows[0].n;
  await db.exec(migration);
  assert.equal(await count(), 55);
  await db.exec(readFileSync("scripts/rollback-search-paths.sql", "utf8"));
  assert.equal(await count(), 0);
});
