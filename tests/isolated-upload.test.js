import { chromium } from "playwright-core";
import test from "node:test";
import assert from "node:assert/strict";

test("Isolated property upload, invalid file and interrupted batch", async (t) => {
  const browser = await chromium.launch({ channel: "chrome" });
  t.after(() => browser.close());
  const p = await browser.newPage();
  p.setDefaultTimeout(4000);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  const uploads = [],
    assets = [];
  await p.route("**/*", async (r) => {
    const u = new URL(r.request().url());
    if (u.origin !== "http://127.0.0.1:4981") return r.abort();
    if (u.pathname === "/mode.json") return r.fulfill({ json: { live: true } });
    if (u.pathname === "/storage") {
      const file = r.request().postDataBuffer();
      uploads.push({ path: u.searchParams.get("path"), file });
      return r.fulfill({
        json: {
          error: uploads.length === 4 ? { message: "Test interruption" } : null,
        },
      });
    }
    if (u.pathname === "/asset") {
      if (uploads.length === 5)
        return r.fulfill({ status: 503, body: "unavailable" });
      assets.push(r.request().postDataJSON());
      return r.fulfill({ json: {} });
    }
    if (u.pathname === "/live.js")
      return r.fulfill({
        contentType: "text/javascript",
        body: `
   export const start=refresh=>refresh();
   export const read=async()=>({projects:[{id:"p1",name:"Sample Heights",active:true}]});
   export const client={storage:{from(bucket){
     if(bucket!=="re-media")throw Error("bucket");
     return {upload:async(path,file,options)=>{
       if(options.upsert!==false)throw Error("overwrite");
       return (await fetch("/storage?path="+encodeURIComponent(path),{method:"POST",body:file})).json();
     }};
   }}};
   export const save=async a=>(await fetch("/asset",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(a)})).json();
   `,
      });
    const file = u.pathname === "/" ? "index.html" : u.pathname.slice(1);
    if (
      !["index.html", "app.js", "vault.js", "login.css", "style.css"].includes(
        file,
      )
    )
      return r.abort();
    return r.fulfill({ path: "public/" + file });
  });
  await p.goto("http://127.0.0.1:4981/#projects");
  const form = p.locator('[data-type="moreFiles"]');
  const send = async (files) => {
    await form.locator('[name="media"]').setInputFiles(files);
    await form.locator(".primary").click();
  };
  const pdf = {
    name: "Sample Sheet.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from("%PDF-1.7\n%%EOF"),
  };
  const png = {
    name: "photo.png",
    mimeType: "image/png",
    buffer: Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
      "base64",
    ),
  };
  await send([{ ...pdf, buffer: Buffer.from("invalid") }]);
  await p.getByText(/Choose a valid PNG/).waitFor();
  assert.equal(uploads.length, 0);
  await send([pdf, png]);
  await p.getByText(/Saved to Supabase/).waitFor();
  assert.deepEqual(
    assets.map((a) => a.kind),
    ["brochure", "photo"],
  );
  assert.deepEqual(
    uploads.map((x) => x.file),
    [pdf.buffer, png.buffer],
  );
  assert.match(uploads[0].path, /^projects\/p1\/.*-Sample_Sheet.pdf$/);
  await send([pdf, png]);
  await p.getByText(/Test interruption/).waitFor();
  assert.equal(assets.length, 3);
  await send([pdf]);
  await p.getByText(/link to the property could not be confirmed/).waitFor();
  assert.equal(uploads.length, 5);
  assert.equal(assets.length, 3);
  assert.deepEqual(errors, []);
});
