import test from "node:test";
import assert from "node:assert/strict";
import { isPDF, validateUploads } from "../public/vault.js";
test("Brochures and archived PDFs use the reader", () => {
  assert.ok(isPDF({ type: "brochure" }));
  assert.ok(isPDF({ type: "application/pdf" }));
  assert.ok(isPDF({ type: "document", path: "docs/PLAN.PDF" }));
  assert.ok(!isPDF({ type: "image/png" }));
});
test("Reject invalid media before creating a project", async () => {
  await validateUploads([
    new File(["%PDF-1.5"], "test.pdf", { type: "application/pdf" }),
    new File([Uint8Array.of(255, 216, 255)], "image.jpg", {
      type: "image/jpeg",
    }),
  ]);
  await assert.rejects(
    validateUploads([
      new File(["unrelated"], "bad.pdf", { type: "application/pdf" }),
    ]),
  );
  await assert.rejects(validateUploads([{ size: 10485761 }]));
});
