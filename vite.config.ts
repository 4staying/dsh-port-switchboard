/// <reference types="vitest/config" />
import { mkdir, readFile, rm } from "node:fs/promises";
import { builtinModules } from "node:module";
import { resolve } from "node:path";
import { transform as transformCss } from "lightningcss";
import { defineConfig, type InlineConfig, type Plugin } from "vite";

const ROOT = resolve(import.meta.dirname);
const DIST_DIR = resolve(ROOT, "bundle/dist");

const NODE_EXTERNALS: (string | RegExp)[] = [
  ...builtinModules,
  ...builtinModules.map((mod) => `node:${mod}`),
  /^node:/,
  /^@deepseek-ai\//,
];

const CLIENT_BANNER =
  "window.__ModuleLoader__.load({id:'dsh-port-switchboard',factory(require){const module={exports:{}};const exports=module.exports;";
const CLIENT_FOOTER = "return module.exports;}});";

const CHROME_128_TARGETS = { chrome: 128 << 16 };

const TREESHAKE_MAX = {
  annotations: true,
  propertyReadSideEffects: false,
  unknownGlobalSideEffects: false,
} as const;

const OPTIMIZATION_MAX = {
  inlineConst: { mode: "all" as const, pass: 3 },
  pifeForModuleWrappers: true,
};

export async function generateBuildArtifacts(): Promise<void> {
  await mkdir(DIST_DIR, { recursive: true });
  // Zero third-party runtime libraries are bundled (only node:* built-ins on Host and host-supplied
  // React on Client), so no extra third-party license files are required in bundle/.
}

export async function cleanDistDir(): Promise<void> {
  await rm(DIST_DIR, { recursive: true, force: true });
  await mkdir(DIST_DIR, { recursive: true });
}

/** Inlines .css imports minified by LightningCSS into the single-file client bundle. */
function inlineClientAssetsPlugin(): Plugin {
  const CSS_PREFIX = "\0psb-inline-css:";
  return {
    name: "psb-inline-client-assets",
    enforce: "pre",
    async resolveId(source, importer, options) {
      const cleanSource = source.split("?")[0]!;
      if (!cleanSource.endsWith(".css")) return null;
      const resolved = await this.resolve(source, importer, { ...options, skipSelf: true });
      if (!resolved) return null;
      return `${CSS_PREFIX}${resolved.id.split("?")[0]}.js`;
    },
    async load(id) {
      if (!id.startsWith(CSS_PREFIX)) return null;
      const filePath = id.slice(CSS_PREFIX.length, -3);
      const raw = await readFile(filePath);
      const result = transformCss({
        filename: filePath,
        code: raw,
        minify: true,
        targets: CHROME_128_TARGETS,
      });
      return {
        code: `export default ${JSON.stringify(result.code.toString())};`,
        map: null,
      };
    },
  };
}

/** Wraps the minified single-file client CJS chunk in DSH's `__ModuleLoader__` factory. */
function dshClientWrapperPlugin(): Plugin {
  return {
    name: "psb-dsh-client-wrapper",
    generateBundle(_options, bundle) {
      const client = bundle["client.js"];
      if (client?.type === "chunk") {
        client.code = `${CLIENT_BANNER}\n${client.code.trimEnd()}\n${CLIENT_FOOTER}\n`;
      }
    },
  };
}

export function createHostBuildConfig(): InlineConfig {
  return {
    root: ROOT,
    configFile: false,
    mode: "production",
    oxc: {
      target: "node22",
    },
    build: {
      outDir: DIST_DIR,
      emptyOutDir: false,
      target: "node22",
      minify: "oxc",
      sourcemap: false,
      reportCompressedSize: true,
      rolldownOptions: {
        platform: "node",
        preserveEntrySignatures: "exports-only",
        input: {
          index: resolve(ROOT, "src/dsh/index.ts"),
        },
        external: NODE_EXTERNALS,
        optimization: OPTIMIZATION_MAX,
        treeshake: TREESHAKE_MAX,
        output: {
          format: "es",
          entryFileNames: "[name].js",
          chunkFileNames: "[name]-[hash].js",
          minifyInternalExports: true,
          comments: { legal: false, annotation: false, jsdoc: false },
          minify: {
            compress: {
              target: "node22",
              dropDebugger: true,
              unused: true,
              joinVars: true,
              sequences: true,
              treeshake: TREESHAKE_MAX,
            },
            mangle: {
              toplevel: true,
              keepNames: { function: false, class: true },
            },
            codegen: {
              removeWhitespace: true,
            },
          },
        },
      },
    },
  };
}

export function createClientBuildConfig(): InlineConfig {
  return {
    root: ROOT,
    configFile: false,
    mode: "production",
    define: {
      "process.env.NODE_ENV": '"production"',
    },
    plugins: [inlineClientAssetsPlugin(), dshClientWrapperPlugin()],
    oxc: {
      target: "chrome128",
      jsx: {
        runtime: "classic",
      },
    },
    build: {
      outDir: DIST_DIR,
      emptyOutDir: false,
      target: "chrome128",
      minify: "oxc",
      cssCodeSplit: false,
      assetsInlineLimit: 1024 * 1024,
      chunkSizeWarningLimit: 1024,
      sourcemap: false,
      reportCompressedSize: true,
      rolldownOptions: {
        platform: "browser",
        preserveEntrySignatures: "exports-only",
        input: resolve(ROOT, "src/dsh/client.tsx"),
        external: ["react"],
        optimization: OPTIMIZATION_MAX,
        treeshake: TREESHAKE_MAX,
        output: {
          format: "cjs",
          exports: "named",
          entryFileNames: "client.js",
          codeSplitting: false,
          minifyInternalExports: true,
          comments: { legal: true, annotation: false, jsdoc: false },
          minify: {
            compress: {
              target: "chrome128",
              dropDebugger: true,
              unused: true,
              joinVars: true,
              sequences: true,
              treeshake: TREESHAKE_MAX,
            },
            mangle: {
              toplevel: true,
              keepNames: false,
            },
            codegen: {
              removeWhitespace: true,
            },
          },
        },
      },
    },
  };
}

export default defineConfig(({ mode }) => {
  if (mode === "host") return createHostBuildConfig();
  if (mode === "client") return createClientBuildConfig();
  return {
    root: ROOT,
    oxc: {
      jsx: {
        runtime: "classic",
      },
    },
    test: {
      include: ["tests/**/*.test.ts"],
      environment: "node",
      restoreMocks: true,
    },
  };
});
