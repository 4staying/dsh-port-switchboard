import { test } from "vitest";
import assert from "node:assert/strict";
import fs from "node:fs";
import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import os from "node:os";
import { join } from "node:path";
import vm from "node:vm";

const root = "bundle";
const manifest = JSON.parse(fs.readFileSync(join(root, "package.json"), "utf8"));

test("bundle manifest is private (no npm publish) and exports every runtime resource", () => {
  assert.equal(manifest.name, "dsh-port-switchboard");
  assert.equal(manifest.private, true, "must stay private — plugin is not published to npm");
  assert.equal(manifest.publishConfig, undefined, "must not declare npm publishConfig");
  assert.equal(manifest.license, "MIT");
  assert.equal(manifest.type, "module");
  assert.match(manifest.engines?.dsh, /^>=\d+\.\d+\.\d+/, "engines.dsh is a lower-bound range");
  assert.equal(manifest.dsh.bundle.patch, "./cordis.patch.yml");
  assert.equal(manifest.dsh.client.platform, "web");

  for (const target of [".", "./client", "./icon", "./package.json", "./cordis.patch.yml"]) {
    const file = manifest.exports[target];
    assert.equal(typeof file, "string", `missing export ${target}`);
    assert.ok(fs.existsSync(join(root, file)), `export ${target} -> ${file} is not packaged`);
  }

  const patch = fs.readFileSync(join(root, manifest.dsh.bundle.patch), "utf8");
  assert.match(patch, /id:\s*dsh-port-switchboard/);
  assert.match(patch, /name:\s*dsh-port-switchboard/);
});

test("built dist files exist, pass syntax, and contain no agent tool or keyboard shortcut code", async () => {
  for (const name of ["index.js", "client.js"]) {
    const file = join(root, "dist", name);
    assert.ok(fs.existsSync(file), `missing ${file}`);
    const code = fs.readFileSync(file, "utf8");
    assert.ok(!code.includes("tools.register"), `${name} must not register tools`);
    assert.ok(!code.includes("port_switchboard"), `${name} must not mention removed agent tool`);
    assert.ok(!code.includes("keydown"), `${name} must not contain keyboard shortcut handlers`);
  }
  assert.deepEqual((await readdir(join(root, "dist"))).sort(), ["client.js", "index.js"]);
});

test("client bundle is a self-contained lazy CJS factory requiring only react and mounting slots", async () => {
  const source = await readFile(join(root, "dist/client.js"), "utf8");
  assert.match(
    source,
    /^window\.__ModuleLoader__\.load\(\{id:'dsh-port-switchboard',factory\(require\)/,
  );
  assert.match(source, /return module\.exports;\}\}\);\s*$/);
  assert.ok(!/^\s*import\s+[^("]/m.test(source), "bundle must not contain static ESM imports");

  interface ModuleRegistration {
    id: string;
    factory: (req: (spec: string) => unknown) => Record<string, unknown>;
  }
  const holder: { registration?: ModuleRegistration } = {};
  const createdStyleEls: Array<{ id: string; textContent: string; remove: () => void }> = [];
  const styleById = new Map<string, (typeof createdStyleEls)[number]>();

  const fakeDocument: any = {
    head: {
      appendChild(el: any) {
        createdStyleEls.push(el);
        if (el.id) styleById.set(el.id, el);
      },
    },
    createElement() {
      const node = {
        id: "",
        textContent: "",
        parentNode: fakeDocument.head,
        remove() {
          const i = createdStyleEls.indexOf(node);
          if (i !== -1) createdStyleEls.splice(i, 1);
        },
      };
      return node;
    },
    getElementById(id: string) {
      return styleById.get(id) ?? null;
    },
  };

  const sandbox = {
    window: {
      __ModuleLoader__: {
        load: (r: ModuleRegistration) => {
          holder.registration = r;
        },
      },
    },
    document: fakeDocument,
    console,
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
  };
  vm.runInNewContext(source, sandbox, { filename: "bundle/dist/client.js" });
  assert.ok(holder.registration, "client bundle must call window.__ModuleLoader__.load");
  const reg = holder.registration;
  assert.equal(reg.id, "dsh-port-switchboard");

  // Minimal React stub is enough to evaluate factory and run plugin apply (component render isn't invoked here).
  class FakeComponent {
    props: unknown;
    constructor(p: unknown) {
      this.props = p;
    }
    setState() {}
  }
  const reactStub = {
    Component: FakeComponent,
    createElement: () => ({}),
    memo: (fn: unknown) => fn,
    useLayoutEffect: () => {},
  };
  const plugin = reg.factory((spec: string) => {
    assert.equal(spec, "react", `unexpected module request "${spec}" — only react may be external`);
    return reactStub;
  }) as { inject?: string[]; apply: (ctx: unknown) => void };

  assert.ok(plugin.inject);
  assert.deepEqual([...plugin.inject].sort(), ["connection", "locale", "slots"]);

  const registrations: Array<{ options: Record<string, any>; component: unknown }> = [];
  const cleanups: Array<() => void> = [];
  const dicts: Record<string, Record<string, string>> = {};
  const rpcCalls: Array<{ channel: string; endpoint: string }> = [];

  const fakeCtx = {
    effect(fn: () => unknown) {
      const cleanup = fn();
      if (typeof cleanup === "function") cleanups.push(cleanup as () => void);
    },
    get(name: string) {
      if (name === "connection") {
        return {
          rpc: {
            call: async (channel: string, endpoint: string) => {
              rpcCalls.push({ channel, endpoint });
              return { ok: true, value: {} };
            },
          },
        };
      }
      if (name === "layout") {
        return {
          panelInfo: { getSnapshot: () => ({ activePanelId: null }), subscribe: () => () => {} },
          selectPanel: () => {},
        };
      }
      return undefined;
    },
    locale: {
      register(ns: string, locale: string, dict: Record<string, string>) {
        dicts[`${ns}:${locale}`] = dict;
        return () => {};
      },
      bind() {
        return (k: string) => k;
      },
    },
    slots: {
      inject(_key: string, cb: () => unknown) {
        cb();
      },
      register(options: Record<string, any>, component: unknown) {
        registrations.push({ options, component });
        return () => {};
      },
    },
  };

  plugin.apply(fakeCtx);
  assert.ok(dicts["dsh-port-switchboard:en"]);
  assert.ok(dicts["dsh-port-switchboard:zh"]);

  const sidebar = registrations.find((r) => r.options.name === "sidebar.panellist");
  const main = registrations.find((r) => r.options.name === "main");
  assert.ok(sidebar && main, "both sidebar.panellist and main must be registered");
  assert.equal(sidebar!.options.id, "dsh-port-switchboard");
  assert.equal(main!.options.key, "dsh-port-switchboard");
  assert.equal(sidebar!.options.label(), "Port switchboard");

  // Mounted styles element contains LightningCSS-minified CSS with theme tokens.
  assert.ok(source.includes("--dsw-alias-"), "client bundle must inline theme-token CSS");

  for (const cleanup of cleanups.splice(0).reverse()) cleanup();
  assert.equal(rpcCalls.length, 0, "plugin apply itself must not issue RPC calls");
});

test("display metadata, README detail, icon and license are present without npm publish docs", async () => {
  for (const locale of ["en", "zh"]) {
    const json = JSON.parse(await readFile(join(root, "locale", locale + ".json"), "utf8"));
    assert.ok(json.meta?.title?.length, `${locale} title`);
    assert.ok(json.meta?.description?.length, `${locale} description`);
    assert.equal(json.meta?.detail, "README.md", `${locale} detail points to README.md`);
    assert.ok(fs.existsSync(join(root, json.meta.detail)), `${locale} detail file exists`);
  }
  const icon = await readFile(join(root, "icon.svg"), "utf8");
  assert.match(icon.trimStart(), /^<svg[\s>]/);
  assert.ok(Buffer.byteLength(icon) <= 256 * 1024);
  assert.ok(fs.existsSync(join(root, "LICENSE")));

  const readme = await readFile(join(root, "README.md"), "utf8");
  for (const action of ["Copy address", "复制地址", "Open in browser", "浏览器打开"]) {
    assert.ok(readme.includes(action), `Missing instructions for ${action}`);
  }

  for (const f of await readdir(join(root, "dist"))) {
    assert.ok(f.endsWith(".js"), `unexpected non-js file in dist: ${f}`);
  }
});

test("intro READMEs and locale descriptions contain only user-facing product copy (no internal dev decisions)", async () => {
  const forbiddenPatterns = [
    /不上\s*npm|不上架\s*npm|不走\s*npm|不发布到\s*npm/,
    /not on npm|not from npm|not published to npm|never published to npm|npmjs/i,
    /不做的事|不注册.*Agent|不提供自定义快捷键/,
    /git\s*忽略|gitignored|not committed|never committed/i,
    /架构对齐|对齐.*herdr|herdr-workbench|分层源码/,
    /sidebar\.panellist|插槽|Cordis|--dsw-alias|engines\.dsh/i,
    /tools\.register|port_switchboard\b/,
    /##\s*(Development|开发说明)/i,
  ];

  const docs = ["README.md", "README.zh-CN.md", "bundle/README.md"];
  for (const file of docs) {
    const text = await readFile(file, "utf8");
    for (const re of forbiddenPatterns) {
      assert.ok(!re.test(text), `${file} contains internal development meta matching ${re}`);
    }
  }
  const pkgDesc = JSON.parse(await readFile("bundle/package.json", "utf8")).description;
  assert.ok(typeof pkgDesc === "string" && pkgDesc.length > 0);
  for (const re of forbiddenPatterns) assert.ok(!re.test(pkgDesc));
  for (const locale of ["en", "zh"]) {
    const json = JSON.parse(await readFile(`bundle/locale/${locale}.json`, "utf8"));
    for (const re of forbiddenPatterns) {
      assert.ok(!re.test(json.meta.title), `${locale} title`);
      assert.ok(!re.test(json.meta.description), `${locale} description`);
    }
  }
});

test("host bundle apply mounts owner RPC bridge, never touches tools, and cleans up port on dispose", async () => {
  const dir = await mkdtemp(join(os.tmpdir(), "psb-pack-"));
  const mod = await import(new URL("../bundle/dist/index.js", import.meta.url).href);
  assert.equal(typeof mod.apply, "function");
  assert.equal(mod.default, undefined, "host bundle exports apply only (Cordis apply form)");

  const registeredRpc: Array<{ channel: string; handler: Function }> = [];
  const cleanups: Array<() => Promise<void>> = [];
  const provided = new Map<string, unknown>();

  const fakeCtx: any = {
    effect(fn: () => unknown) {
      const cleanup = fn();
      if (typeof cleanup === "function")
        cleanups.push(async () => {
          await (cleanup as () => unknown)();
        });
    },
    provide(name: string, value: unknown) {
      provided.set(name, value);
    },
    get(name: string) {
      return name === "profileContext" ? { name: "packtest" } : undefined;
    },
    inject(services: string[], cb: (scope: unknown) => void) {
      assert.ok(!services.includes("tools"), "Host plugin must never inject tools");
      if (services.includes("connection")) {
        cb({
          connection: {
            rpc: {
              handle: (channel: string, handler: Function) => {
                registeredRpc.push({ channel, handler });
                return () => {};
              },
            },
          },
          webServer: {},
        });
      }
    },
    logger: { warn: () => {} },
  };

  try {
    await mod.apply(fakeCtx, { port: 0, targetPort: 12345, statePath: join(dir, "state.json") });
    assert.equal(provided.has("portSwitchboard"), true);
    assert.equal(registeredRpc.length, 1);
    assert.equal(registeredRpc[0]!.channel, "/port-switchboard");

    const statusRes = (await registeredRpc[0]!.handler(
      "status",
      { probe: false },
      new AbortController().signal,
      { principal: { kind: "owner" } },
    )) as { ok: boolean; value: { running: boolean; front: { endpoint: string } } };
    assert.equal(statusRes.ok, true);
    assert.equal(statusRes.value.running, true);
  } finally {
    for (const cleanup of cleanups.splice(0).reverse()) {
      await cleanup();
    }
    await rm(dir, { recursive: true, force: true });
  }
});

test("runtime bundles never embed local user paths or hardcoded tokens", async () => {
  const home = os.homedir();
  for (const name of ["index.js", "client.js"]) {
    const code = await readFile(join(root, "dist", name), "utf8");
    assert.ok(!code.includes(home), `${name} leaks local home path`);
    assert.ok(!/ghp_[A-Za-z0-9]+/.test(code), `${name} embeds token`);
  }
});
