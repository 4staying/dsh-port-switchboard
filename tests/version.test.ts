import { test } from "vitest";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { version as tsVersion } from "typescript";

test("versions stay in sync between root and bundle manifests", async () => {
  const rootPkg = JSON.parse(await readFile("package.json", "utf8"));
  const bundlePkg = JSON.parse(await readFile("bundle/package.json", "utf8"));
  assert.equal(rootPkg.version, bundlePkg.version);
  assert.equal(rootPkg.private, true);
  assert.equal(bundlePkg.private, true);
  assert.ok(tsVersion.startsWith("5.9."), `typescript ~5.9 expected, got ${tsVersion}`);
});
