import { test } from "vitest";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const SRC = path.join(ROOT, "src");

function walkTs(dir: string, out: string[] = []): string[] {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkTs(full, out);
    else if (/\.(ts|tsx)$/.test(entry.name) && !entry.name.endsWith(".d.ts")) out.push(full);
  }
  return out;
}

function extractSpecifiers(source: string): string[] {
  const specs: string[] = [];
  const patterns = [
    /\b(?:import|export)\s+(?:type\s+)?[\s\S]*?\bfrom\s+["']([^"']+)["']/g,
    /\bimport\s+["']([^"']+)["']/g,
    /\bimport\(\s*["']([^"']+)["']\s*\)/g,
  ];
  for (const re of patterns) {
    for (const match of source.matchAll(re)) {
      if (match[1]) specs.push(match[1]);
    }
  }
  return specs;
}

function classifyImport(filePath: string, specifier: string): string {
  if (specifier.startsWith("node:")) return "node";
  if (specifier.startsWith("@deepseek-ai/")) return "dsh-pkg";
  if (specifier === "react" || specifier.startsWith("react/")) return "react";
  if (!specifier.startsWith(".")) return `pkg:${specifier}`;

  const resolved = path.resolve(path.dirname(filePath), specifier);
  const rel = path.relative(ROOT, resolved).replace(/\\/g, "/");
  if (rel.startsWith("bundle/")) return "bundle";
  if (rel.startsWith("src/")) return `src/${rel.split("/")[1]}`;
  return `other:${rel}`;
}

function checkLayer(layer: string, allowed: Set<string>): string[] {
  const violations: string[] = [];
  for (const file of walkTs(path.join(SRC, layer))) {
    const relFile = path.relative(ROOT, file).replace(/\\/g, "/");
    const source = fs.readFileSync(file, "utf8");
    for (const spec of extractSpecifiers(source)) {
      const target = classifyImport(file, spec);
      if (!allowed.has(target)) violations.push(`${relFile} -> "${spec}" (${target})`);
    }
  }
  return violations;
}

test("[1] src/protocol is pure TypeScript with zero runtime package or Node imports", () => {
  assert.deepEqual(checkLayer("protocol", new Set(["src/protocol"])), []);
});

test("[2] src/backend depends only on backend, protocol, and node built-ins", () => {
  assert.deepEqual(checkLayer("backend", new Set(["src/backend", "src/protocol", "node"])), []);
});

test("[3] src/adapters depends only on adapters and protocol", () => {
  assert.deepEqual(checkLayer("adapters", new Set(["src/adapters", "src/protocol"])), []);
});

test("[4] src/frontend never imports dsh, backend, adapters, node, or bundle", () => {
  assert.deepEqual(checkLayer("frontend", new Set(["src/frontend", "src/protocol", "react"])), []);
});

test("[5] src/dsh is the only compatibility layer touching Cordis/host services and bundle", () => {
  assert.deepEqual(
    checkLayer(
      "dsh",
      new Set([
        "src/dsh",
        "src/protocol",
        "src/adapters",
        "src/backend",
        "src/frontend",
        "bundle",
        "react",
      ]),
    ),
    [],
  );
});

test("agent tool and custom keyboard shortcuts are absent from source and shipped bundle", () => {
  const files = [
    ...walkTs(SRC),
    path.join(ROOT, "bundle/dist/index.js"),
    path.join(ROOT, "bundle/dist/client.js"),
  ];
  for (const file of files) {
    if (!fs.existsSync(file)) continue;
    const text = fs.readFileSync(file, "utf8");
    assert.ok(!text.includes("tools.register"), `${file} must not register agent tools`);
    assert.ok(!text.includes("port_switchboard"), `${file} must not reference removed tool`);
    assert.ok(!text.includes("keydown"), `${file} must not register keyboard shortcuts`);
    assert.ok(
      !text.includes("addEventListener('keydown'"),
      `${file} must not register key listeners`,
    );
  }
});
