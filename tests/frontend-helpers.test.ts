import { test } from "vitest";
import assert from "node:assert/strict";
import fs from "node:fs";
import {
  formatBytes,
  formatRate,
  isLoopbackClientEndpoint,
  presetPortSuffix,
  sessionTargetAppName,
  shouldShowPresetPort,
} from "../src/frontend/format.ts";
import { en, zh, type LocaleKey, type Translator } from "../src/frontend/i18n.ts";
import { DEFAULT_PRESETS, sanitizeState } from "../src/backend/store.ts";
import type { ListenerInfo, Preset } from "../src/protocol/types.ts";

const tEn: Translator = (key: LocaleKey, params) => {
  const tpl = en[key];
  return params ? tpl.replace(/\{(\w+)\}/g, (m, k) => (k in params ? String(params[k]) : m)) : tpl;
};
const tZh: Translator = (key: LocaleKey, params) => {
  const tpl = zh[key];
  return params ? tpl.replace(/\{(\w+)\}/g, (m, k) => (k in params ? String(params[k]) : m)) : tpl;
};

test("formatBytes and formatRate never round to 1024 of the smaller unit", () => {
  assert.equal(formatBytes(0), "0 B");
  assert.equal(formatBytes(512), "512 B");
  assert.equal(formatBytes(1536), "1.5 KB");
  assert.notEqual(formatBytes(1024 * 1024 - 1), "1024.0 KB");
  assert.equal(formatBytes(1024 * 1024 - 1), "1.0 MB");
  assert.equal(formatBytes(1024 * 1024 * 1024 - 1), "1.0 GB");
  assert.equal(formatBytes(Number.NaN), "0 B");
  assert.equal(formatRate(2048), "2.0 KB/s");
});

test("preset chip port suffix never duplicates a trailing port token", () => {
  assert.equal(shouldShowPresetPort("3000", 3000), false);
  assert.equal(shouldShowPresetPort("Vite", 5173), true);
  assert.equal(shouldShowPresetPort("Vite 5173", 5173), false);
  assert.equal(shouldShowPresetPort("Jupyter 8888", 8888), false);
  assert.equal(shouldShowPresetPort("API 13000", 3000), true);
  assert.equal(shouldShowPresetPort("Port:5173", 5173), false);
  assert.equal(presetPortSuffix("127.0.0.1", 5173), "5173");
  assert.equal(presetPortSuffix("192.168.1.5", 5173), "192.168.1.5:5173");
});

test("default preset names are clean and legacy stored default names migrate safely", () => {
  const viteDefault = DEFAULT_PRESETS.find((p) => p.port === 5173)!;
  const jupyterDefault = DEFAULT_PRESETS.find((p) => p.port === 8888)!;
  assert.equal(viteDefault.name, "Vite");
  assert.equal(jupyterDefault.name, "Jupyter");

  const migrated = sanitizeState(
    {
      presets: [
        { id: "preset-5173", name: "Vite 5173", host: "127.0.0.1", port: 5173 },
        { id: "preset-8888", name: "Jupyter 8888", host: "127.0.0.1", port: 8888 },
        { id: "user-custom", name: "Jupyter 8888", host: "127.0.0.1", port: 8888 },
      ],
    },
    { front: { host: "127.0.0.1", port: 12480 }, target: { host: "127.0.0.1", port: 3000 } },
  );
  assert.equal(migrated.presets[0]!.name, "Vite");
  assert.equal(migrated.presets[1]!.name, "Jupyter");
  assert.equal(migrated.presets[2]!.name, "Jupyter 8888"); // custom names are not renamed
  assert.equal(shouldShowPresetPort(migrated.presets[2]!.name, 8888), false);
});

test("sessionTargetAppName prefers preset name, specific hint, then listener process", () => {
  const presets: Preset[] = [{ id: "p1", name: "我的后端", host: "127.0.0.1", port: 5173 }];
  const listeners: ListenerInfo[] = [
    {
      host: "127.0.0.1",
      connectHost: "127.0.0.1",
      port: 3000,
      pid: 11,
      process: "node",
      hint: "frontend",
      isFrontDoor: false,
      isTarget: true,
      loopbackOnly: true,
    },
    {
      host: "127.0.0.1",
      connectHost: "127.0.0.1",
      port: 8888,
      pid: 12,
      process: "Python",
      hint: "jupyter",
      isFrontDoor: false,
      isTarget: false,
      loopbackOnly: true,
    },
  ];
  assert.equal(sessionTargetAppName("127.0.0.1", 5173, presets, listeners, tZh), "我的后端");
  assert.equal(sessionTargetAppName("127.0.0.1", 3000, [], listeners, tEn), "node");
  assert.equal(sessionTargetAppName("127.0.0.1", 8888, [], listeners, tZh), "Jupyter");
  assert.equal(sessionTargetAppName("127.0.0.1", 5174, [], listeners, tZh), "Vite"); // fallback port hint
  assert.equal(sessionTargetAppName("10.0.0.8", 5174, [], listeners, tZh), null); // remote host ignores local port
});

test("toast CSS pins to bottom with opaque surface and never overlaps top form inputs", () => {
  const css = fs.readFileSync(new URL("../src/frontend/styles.css", import.meta.url), "utf8");
  const solidRule = css.indexOf(".psb-banner.psb-toast-banner {");
  const infoVariant = css.indexOf(".psb-banner-info {");
  assert.ok(
    solidRule > infoVariant && infoVariant !== -1,
    "solid toast rule must follow tinted variants",
  );
  const solidBlock = css.slice(solidRule, css.indexOf("}", solidRule));
  assert.ok(solidBlock.includes("background: var(--dsw-alias-bg-layer-1)"));
  assert.ok(solidBlock.includes("position: sticky"));
  assert.ok(solidBlock.includes("bottom: 16px"));
  assert.ok(!solidBlock.includes("top:"), "toast must not stick to top over form controls");
  for (const kind of ["error", "success", "info"]) {
    const variantIdx = css.indexOf(`.psb-banner.psb-toast-banner.psb-banner-${kind} {`);
    assert.ok(variantIdx > solidRule, `accent border-left rule present after base for ${kind}`);
  }
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(css), "styles.css must use theme tokens only");
});

test("isLoopbackClientEndpoint recognizes loopback and IPv4-mapped forms only", () => {
  assert.equal(isLoopbackClientEndpoint("127.0.0.1:50001"), true);
  assert.equal(isLoopbackClientEndpoint("[::1]:50001"), true);
  assert.equal(isLoopbackClientEndpoint("::ffff:127.0.0.1:50001"), true);
  assert.equal(isLoopbackClientEndpoint("192.168.1.8:50001"), false);
  assert.equal(isLoopbackClientEndpoint("bad"), false);
});

test("session labels follow the pinned host even when the current target shares its port", () => {
  const current = {
    host: "127.0.0.1",
    connectHost: "127.0.0.1",
    port: 4567,
    pid: 11,
    process: "current",
    hint: null,
    isFrontDoor: false,
    isTarget: true,
    loopbackOnly: true,
  };
  const previous = {
    ...current,
    host: "::1",
    connectHost: "::1",
    process: "previous",
    isTarget: false,
  };
  const listeners = [current, previous];
  assert.equal(sessionTargetAppName("10.0.0.8", 4567, [], listeners, tEn), null);
  assert.equal(sessionTargetAppName("::1", 4567, [], listeners, tEn), "previous");
  assert.equal(sessionTargetAppName("127.0.0.2", 4567, [], listeners, tEn), null);
  assert.equal(sessionTargetAppName("localhost", 4567, [], listeners, tEn), "current");
});
