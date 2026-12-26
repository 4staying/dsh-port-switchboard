English | [简体中文](README.zh-CN.md)

# dsh-port-switchboard

**Pin one local TCP front door — `127.0.0.1:12480` by default, editable anytime — and switch its backend target from the DeepSeek Harness left sidebar.**

`dsh-port-switchboard` is a DeepSeek Harness (DSH) plugin. Your browser bookmarks, scripts, IDEs, and tunnels point at one fixed address and never need to change when you move between local services:

- Morning → `3000` (frontend)
- Afternoon → `5173` (Vite)
- Evening → `8888` (Jupyter)

Nothing hardcoded to your front door changes. And if you ever want a different front-door number yourself (for example `12920`), you can change it right in the panel and it is remembered across restarts.

> **Not on npm.** This plugin is never published to npmjs. Install from a local `bundle/` build or from a GitHub Release archive. The `dist/` build output is intentionally **not committed to GitHub**.

## Key Features

- **Left-sidebar entry and native page**: mounts through DSH's `sidebar.panellist` and `main` slots with localized labels (中文「端口路由」/ English "Port switchboard"), custom icon, and `--dsw-alias-*` theme tokens for light and dark themes.
- **Editable default front door (`12480`)**: click **Edit port** on the Front door card to move the listener to another port (e.g. `12920`), applied immediately and persisted per profile, with a one-click **Reset to default**. If the new port is busy, the previous front door stays active.
- **Fast target switching**:
  - Input field for a port (`3000`) or address (`localhost:5173`, `127.0.0.1:8888`, `[::1]:9000`, `http://127.0.0.1:3000`) with Switch / Enter;
  - Quick presets (built-in `3000`, `Vite 5173`, `Jupyter 8888`), plus custom presets with undoable delete and recent-target chips;
  - Live local TCP listener discovery (process name, PID, bind host) with search and one-click **Route here**.
- **New connections move, existing ones stay**: each TCP connection is pinned to its target and front-door port when opened; established sessions continue undisturbed after a switch and are labeled in **Active connections**.
- **Transparent Layer 4 TCP forwarding**: HTTP and WebSocket (Vite HMR, Jupyter kernels) pass straight through — no TLS termination, no `Host`/`Location` rewriting, no external proxy daemon, and zero bundled third-party runtime dependencies.
- **Observable and resilient**: target TCP reachability badge, traffic and session counters, activity log, half-close propagation, self-loop protection, startup `EADDRINUSE` background recovery, and atomic per-profile state files.

## Installation (not from npm)

### Prerequisites

- DeepSeek Harness `>=0.2.2-rc.5` (verified on `0.3.0-rc.4`).

### Option A — Install from a local build (recommended for source checkouts)

`bundle/dist/` is gitignored, so build it locally first:

```sh
git clone https://github.com/4staying/dsh-port-switchboard.git
cd dsh-port-switchboard
npm ci
npm run build
```

Then install the **`bundle/`** directory:

- **Web UI**: **Plugins → Add plugin** → choose local directory `bundle/`.
- **CLI** (note `--profile` goes before `add`):

```sh
dsh plugin --profile web add /absolute/path/to/dsh-port-switchboard/bundle
```

### Option B — Install from a GitHub Release archive

When the maintainer publishes a GitHub Release (via `.github/workflows/release.yml`), it attaches prebuilt archives (`dsh-port-switchboard-<version>.tgz` and `dsh-port-switchboard-bundle.zip`) **to the GitHub Release page only — nothing is published to npm**.

- Install the `.tgz` directly with `dsh plugin --profile web add ./dsh-port-switchboard-<version>.tgz`, or
- Unzip `dsh-port-switchboard-bundle.zip` and pick the extracted folder in **Plugins → Add plugin**.

## Daily Usage

1. Open **Port switchboard / 端口路由** in the left sidebar. The front door listens on `127.0.0.1:12480` (or your last saved address).
2. Type a target port like `5173` in the target box and press **Enter** or click **Switch**, or click a preset / **Route here** on a scanned port.
3. To change the front-door port itself (say to `12920`), click **Edit port**, type `12920`, and click **Save** (or **Save & start** if the front door was stopped).

## Notes & Limitations

- **Old front-door port after a move**: moving the front door to a new port stops new connections on the old port (existing connections continue until closed). Update bookmarks/scripts pointing at the old port.
- **Unreachable target**: if the target service isn't running (including default `3000` right after first install), the front door still listens but closes connections immediately — clients see an empty reply (`curl` exit 52). The panel shows a "Unreachable" hint and offers one-click target switching.
- **Layer 4 transparency**: absolute URLs returned by an app containing its internal port can cause a browser to bypass the front door; relative URLs are unaffected.
- **Security & privacy**: binds `127.0.0.1` by default; binding `0.0.0.0` exposes the service to your LAN without auth (the UI shows a warning). RPC control is owner-authenticated. Status probes connect briefly to the target over local TCP (~every 3 seconds); listener discovery only reads local tables and sends nothing off the machine.

## Development

Toolchain and architecture are aligned with [`4staying/dsh-herdr-workbench`](https://github.com/4staying/dsh-herdr-workbench): **TypeScript + npm + Vite 8 (Rolldown / Oxc / LightningCSS) + Vitest + Prettier**, with layered `src/` modules and the installable package in `bundle/`.

```sh
npm ci
npm run format
npm run format:check
npm run build
npm run typecheck
npm test
node --check bundle/dist/client.js && node --check bundle/dist/index.js
```

Built artifacts land in `bundle/dist/` (gitignored, never committed). See [AGENTS.md](AGENTS.md) for layer boundaries, build details, and conventions.

## License

MIT — see [LICENSE](LICENSE).
