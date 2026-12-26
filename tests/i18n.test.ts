import { test } from "vitest";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { en, zh, createTranslator } from "../src/frontend/i18n.ts";

function walkSource(dir: string, out: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkSource(full, out);
    else if (/\.(ts|tsx|css)$/.test(entry.name)) out.push(full);
  }
  return out;
}

test("zh and en dictionaries have identical keys and interpolation placeholders", () => {
  assert.deepEqual(Object.keys(zh).sort(), Object.keys(en).sort());
  for (const key of Object.keys(en) as Array<keyof typeof en>) {
    const placeholders = [...en[key].matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
    const zhPlaceholders = [...zh[key].matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
    assert.deepEqual(zhPlaceholders, placeholders, `placeholder mismatch on ${key}`);
  }
});

test("no keyboard shortcut strings are shipped in locale dictionaries", () => {
  for (const dict of [en, zh]) {
    for (const [k, v] of Object.entries(dict)) {
      assert.ok(!k.toLowerCase().includes("kbd"), `kbd key ${k}`);
      assert.ok(!k.toLowerCase().includes("shortcut"), `shortcut key ${k}`);
      assert.ok(!String(v).includes("快捷键"), `shortcut copy ${k}`);
    }
  }
});

test("CJK strings live only in src/frontend/i18n.ts", () => {
  const root = path.resolve(import.meta.dirname, "../src");
  for (const file of walkSource(root)) {
    if (file.endsWith("i18n.ts")) continue;
    const raw = fs.readFileSync(file, "utf8");
    const stripped = raw.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
    assert.ok(!/[一-鿿]/.test(stripped), `hardcoded CJK outside i18n.ts in ${file}`);
  }
});

test("createTranslator falls back cleanly to en dictionary when host translator misses", () => {
  const t = createTranslator((k) => k);
  assert.equal(t("editFrontDoor"), en.editFrontDoor);
  assert.equal(t("errSELF_LOOP", { port: 12480 }), en.errSELF_LOOP.replace("{port}", "12480"));
});
