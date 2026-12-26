# AGENTS.md — Coding Agent Guide for `dsh-port-switchboard`

**dsh-port-switchboard** is a DeepSeek Harness (DSH) plugin that keeps a local TCP **front door** (default `127.0.0.1:12480`, **editable anytime** and remembered across restarts) forwarding to a switchable backend target. Users control it from a **left-sidebar panel** in DSH.

## 1. Scope Boundaries (Hard Constraints)

- **No agent tool**: Do **not** register `ctx.tools` / `tools.register` and do **not** add a `port_switchboard` agent tool. Routing is controlled exclusively from the UI panel via owner-only RPC. Enforced by `tests/architecture.test.ts` and `tests/packaging.test.ts`.
- **No keyboard shortcuts**: Do **not** register global `keydown` handlers, shortcut help cards, or `kbd` badges. Standard HTML `<form>` submit on Enter in an input field is fine (native form behavior, not a shortcut layer).
- **Never publish to npm / npmjs**: Root `package.json` and `bundle/package.json` stay `"private": true` with no `publishConfig`. Do **not** run `npm publish`, do **not** add `registry-url` for npmjs or OIDC `id-token: write` workflows. Distribution is local `bundle/` installs or GitHub Release archives only.
- **Never commit `dist`**: `bundle/dist/` (and any `dist/`) is gitignored and **never synced to GitHub**. Always generate `bundle/dist/` with `npm run build` rather than editing it by hand.
- **README & intro copy stay product-only**: `README.md`, `README.zh-CN.md`, `bundle/README.md`, `bundle/package.json` description, and `bundle/locale/*.json` `meta.description` are written strictly for end users (what the plugin does, features, installation steps, panel usage, runtime behavior/privacy notes). Do **not** write internal development decisions or meta commentary in them: no "不上 npm / not on npm / npmjs", no "不做的事 / no agent tool / no keyboard shortcuts" bullet points, no "dist gitignored / not committed", no "架构对齐 herdr / toolchain / 分层源码 / 插槽名 (`sidebar.panellist`)" internals, and no "Development" sections. All such internal rules and architecture notes belong **only in this `AGENTS.md`**. Enforced in `tests/packaging.test.ts`.
- **User profile safety**: Do not edit the user's DSH profile `package.json` or `cordis.patch.yml` directly; use `plugin_manager` or the DSH Plugins page.
- **Toolchain**: Pure TypeScript (`~5.9`), npm (`package-lock.json` + `npm ci`), Vite 8 (Rolldown + Oxc + LightningCSS) for builds, Vitest for tests, Prettier for formatting. Do not switch back to pnpm, esbuild CLI scripts, or `node:test` runners.

## 2. Architecture & Import Boundaries

Enforced offline by `tests/architecture.test.ts`. Unidirectional layering, never leak DSH/Cordis outside `src/dsh/`:

| Path            | Layer                   | Allowed Imports                                                                             | Responsibility                                                                                                                                                                                          |
| --------------- | ----------------------- | ------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/protocol/` | Pure contract           | `src/protocol` only                                                                         | Types (`types.ts`), endpoint/host/port validation & self-loop guard (`endpoints.ts`), error model (`errors.ts`). Zero Node, zero DSH.                                                                   |
| `src/backend/`  | Standalone domain       | `src/backend`, `src/protocol`, `node:*`                                                     | `SwitchboardProxy` raw TCP engine (`proxy.ts`), listener discovery (`discovery.ts`), atomic `StateStore` (`store.ts`), `SwitchboardService` (`service.ts`). No DSH, no React.                           |
| `src/adapters/` | Wire adapters           | `src/adapters`, `src/protocol`                                                              | `SwitchboardTransport` interface (`transport.ts`), `createWireServerHandler` (`wire-server.ts`), `createWireClient` (`wire-client.ts`).                                                                 |
| `src/frontend/` | Pure React UI           | `src/frontend`, `src/protocol`, `react`                                                     | `<SwitchboardPage>` (`SwitchboardPage.tsx`), `styles.css` (imported as string), `i18n.ts` (all zh/en strings), `format.ts`, `icons.tsx`, `clipboard.ts`. Transport-agnostic via `SwitchboardClientApi`. |
| `src/dsh/`      | DSH compatibility       | `src/dsh`, `src/protocol`, `src/adapters`, `src/backend`, `src/frontend`, `bundle`, `react` | Host `apply` (`service.ts`), owner-only RPC bridge (`rpc.ts`), browser `client.tsx`, DSH `transport.ts`. Only layer allowed to touch Cordis `ctx`, slots, `connection.rpc`, or `profileContext`.        |
| `scripts/`      | Build scripts           | —                                                                                           | `scripts/build.ts` (11-line orchestrator calling `build()` from `vite` with configs from `vite.config.ts`).                                                                                             |
| `bundle/`       | Installable DSH package | —                                                                                           | `package.json`, `cordis.patch.yml`, `icon.svg`, `LICENSE`, `README.md`, `locale/*.json`, and locally built (gitignored) `dist/`.                                                                        |
| `tests/`        | Vitest suite            | —                                                                                           | Offline unit, integration, architecture, i18n, and packaging tests (`*.test.ts`).                                                                                                                       |

## 3. Verification Commands

```sh
npm run format
npm run format:check
npm run build
npm run typecheck
npm test
node --check bundle/dist/client.js && node --check bundle/dist/index.js
```

`npm run verify` runs `build`, `typecheck`, and `test` together.

## 4. Non-Obvious Technical Gotchas

- **Cordis `ctx.effect` outer callback**: `ctx.effect(fn)` executes `fn()` **immediately** and registers its **return value** as the cleanup. Always write `ctx.effect(() => () => cleanup())`. Never write `ctx.effect(async () => { await resource.dispose(); })` — that disposes the resource during activation!
- **Host disposal order**: `SwitchboardProxy.dispose()` must run on plugin unload so port `12480` is freed and forwarded sockets close (verified via live uninstall).
- **Client bundle format**: `bundle/dist/client.js` is a single-file CJS factory wrapped as `window.__ModuleLoader__.load({id:'dsh-port-switchboard',factory(require){...return module.exports;}});`. Only `react` is external; do not runtime-import `@deepseek-ai/dsh-client-ui-primitives` or other DSH client packages. Use `--dsw-alias-*` CSS theme tokens (zero hex colors in `styles.css`).
- **Classic JSX runtime**: `vite.config.ts` sets `oxc.jsx.runtime: "classic"` so only `require("react")` appears in `client.js`. Every `.tsx` file must `import * as React from "react";` (named hook imports alongside it are fine, matching herdr).
- **CSS pipeline**: `.css` files imported under `src/frontend/` are minified by **LightningCSS** (`targets: chrome 128`) and inlined as a string into `client.js` via `inlineClientAssetsPlugin` in `vite.config.ts`. Mount them once via `<SwitchboardStyles>` (`#dsh-port-switchboard-styles`) with cleanup.
- **Oxc max compression**: `TREESHAKE_MAX` + `OPTIMIZATION_MAX` + top-level mangle are enabled. Host entry exports **only named `apply`** (do not mix `default` with `apply` — Cordis `host-plugin` export rule). `preserveEntrySignatures: "exports-only"` keeps `apply` exported; `tests/packaging.test.ts` imports the built `bundle/dist/index.js` to verify.
- **Theme token quirks**:
  - `--dsw-alias-brand-primary` is monochrome ink; accent blue for focus is `--dsw-alias-state-business-primary`.
  - `--dsw-font-markdown-code` is a CSS `font` **shorthand**, not a family list; monospace family must use `var(--dsw-font-markdown-code-font-family, var(--ds-font-family-code, ...))`.
  - Do not put status `warn`/`success` pale colors as text on light tints for body text (contrast < 4.5:1); use `label-primary` text with a colored left accent bar.
- **Front-door move semantics**: `setFront` binds the new address first; on failure the old front door keeps listening and `keptEndpoint` is returned in error details. On success the old listener stops accepting new connections while established sessions stay pinned (tracked via `SessionInfo.listenPort` in UI).
- **Startup `EADDRINUSE`**: During HMR or profile recomposition an old listener may still hold the port briefly; `SwitchboardService` retries in the background (600 ms, bounded budget) and exposes `startupRetrying` in status so the UI shows an amber status banner instead of a hard error.

## 5. Distribution & Releases (GitHub only, never npm)

- **Local development install**: Run `npm ci && npm run build` in this repo, then in DSH **Plugins → Add plugin** select the **`bundle/`** directory (or run `dsh plugin --profile web add /absolute/path/to/dsh-port-switchboard/bundle`). DSH links `bundle/` and loads its `dist/index.js` and `dist/client.js`.
- **GitHub Releases**: Publishing a GitHub Release (or dispatching `.github/workflows/release.yml`) builds from source with `npm ci` and uploads `dsh-port-switchboard-<version>.tgz` and `dsh-port-switchboard-bundle.zip` as **GitHub Release assets** (`gh release upload`). It never calls `npm publish` and never contacts the npm registry to publish.
- When bumping a version, keep `package.json` and `bundle/package.json` on the same version (`tests/version.test.ts` checks this).
