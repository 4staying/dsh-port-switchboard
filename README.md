English | [简体中文](README.zh-CN.md)

# dsh-port-switchboard

[![CI](https://github.com/4staying/dsh-port-switchboard/actions/workflows/ci.yml/badge.svg)](https://github.com/4staying/dsh-port-switchboard/actions/workflows/ci.yml) [![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

**One local address for everything you run. Switch what answers behind it in a click.**

Port switchboard gives you a permanent local front door — **`127.0.0.1:12480` by default** — managed from a **Port switchboard / 端口路由** page in the DeepSeek Harness left sidebar. Point your browser bookmarks, scripts, IDE run settings, and tunnels at it once, and decide from one panel which local service receives the traffic.

- Morning → `3000` (your frontend dev server)
- Afternoon → `5173` (a Vite project)
- Evening → `8888` (Jupyter)

Every one of them is at `http://127.0.0.1:12480`. Your bookmarks, scripts, and notes never have to change. Prefer a different number like `12920`? Choose your own front-door port and it is remembered.

## Why you'll like it

- **One address that stays yours**: use the default `127.0.0.1:12480` or pick any port and bind address you prefer. Reset to default in one click.
- **Switch however feels fastest**:
  - Type a port or address (`3000`, `localhost:5173`, `127.0.0.1:8888`, `[::1]:9000`) and press Enter or click **Switch**.
  - Click a **Quick target** preset — built-in `3000`, `Vite 5173`, and `Jupyter 8888` included — or save your own, undo a deletion, and revisit **Recent** targets.
  - Browse **Local listening ports** with process names and helpful labels (Vite, Jupyter, Ollama, ComfyUI, databases, and more), then click **Route here**.
- **Switch without breaking your flow**: changing targets affects **new connections only**. Pages you already have open, live-reload WebSockets, and Jupyter kernels stay connected to their original target until they close — tagged **Previous target** so you can tell them apart.
- **See everything at a glance**: target reachability (**Reachable / Unreachable / Checking**), active and pending connections, total and per-session upload/download traffic, and an activity log. The interface speaks English and Chinese and follows DeepSeek Harness light and dark themes.
- **Forgiving by design**:
  - Moving to a busy port leaves your current front door running untouched.
  - If an old instance is still releasing a port during a restart, Port switchboard keeps retrying in the background and recovers on its own.
  - It stops you from pointing the front door at its own port.
  - Settings are saved automatically for each DSH profile and restored on restart.

## Installation

Requires **DeepSeek Harness `0.2.2-rc.5` or later**. Supports macOS, Linux, and Windows.

### From a release (recommended)

1. Download `dsh-port-switchboard-<version>.tgz` or `dsh-port-switchboard-bundle.zip` from [GitHub Releases](https://github.com/4staying/dsh-port-switchboard/releases).
2. Install it in either way:
   - **Command line**: run `dsh plugin --profile web add ./dsh-port-switchboard-<version>.tgz`.
   - **DSH interface**: unzip `dsh-port-switchboard-bundle.zip`, then open **Plugins → Add plugin** and select the extracted folder.

Once installed and enabled, **Port switchboard / 端口路由** appears in the left sidebar.

### From source

1. Clone and build:

   ```sh
   git clone https://github.com/4staying/dsh-port-switchboard.git
   cd dsh-port-switchboard
   npm ci
   npm run build
   ```

2. In DSH, open **Plugins → Add plugin** and select the **`bundle/`** folder, or run:

   ```sh
   dsh plugin --profile web add /absolute/path/to/dsh-port-switchboard/bundle
   ```

## Quick start

1. Click **Port switchboard / 端口路由** in the DSH left sidebar. By default the front door starts listening on `127.0.0.1:12480` (or your last saved address).
2. Pick a target:
   - Find a running service under **Local listening ports** and click **Route here**, or
   - Type a port such as `5173` in **Switch target** and press Enter, or
   - Click a **Quick target** preset.
3. Click **Open in browser** on the Front door card (or visit `http://127.0.0.1:12480` yourself). After you switch targets, new TCP connections go to the new app.

## Using the panel

| Area                               | What you can do                                                                                                                                                             |
| ---------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Front door**                     | See your fixed address, **Edit port**, **Copy address** / **Copy URL**, **Open in browser**, and toggle listening on or off with the switch.                                |
| **Current target & Quick targets** | Check where new connections go and whether the target is reachable; type a target, use presets (**Save current as preset**, delete with **Undo**), or pick a recent target. |
| **Local listening ports**          | Search open TCP ports on your machine by port number or process name, see helpful service labels, and click **Route here** or **Rescan**.                                   |
| **Active connections**             | Watch live sessions, see which front-door port accepted them and which target they are pinned to, and track per-session traffic.                                            |
| **Preferences & activity**         | Turn auto-start with DSH on or off, reset the front door to `127.0.0.1:12480`, and view or clear the activity log.                                                          |

### Changing your front-door port

Click **Edit port** on the Front door card, enter a port (and optionally a bind address), and click **Save** — shown as **Save & start** when the front door is stopped. The new address takes effect right away and is remembered across restarts.

- **New port busy?** Your current front door stays up on its existing address, so nothing you are working on goes down.
- **After a successful change**: the old port stops accepting new connections (connections already open keep running). Remember to update bookmarks or scripts that point to the old port.
- **Want the default back?** Click **Reset to default** to return to `127.0.0.1:12480`.

## Good to know

**Why does the panel say “Unreachable” right after installation?**
A fresh install starts with target `127.0.0.1:3000`. If no service is listening on port `3000` yet, the badge shows **Unreachable** and connections through the front door close immediately (for example, `curl` reports an empty reply / exit code 52). Start a service on port `3000` or switch to a port that is running.

**Why is my open tab still showing the old app after I switch?**
Browsers may reuse an existing TCP connection even when you refresh or open another tab. Wait for that connection to close, or stop and restart the front door if you can disconnect all active sessions. Older sessions still running on a previous target are marked **Previous target** (with a “Via old port …” note if you changed the front-door port) under **Active connections**.

**Does everything work through the front door?**
Web apps, HTTP APIs, and WebSockets (including Vite hot reload and Jupyter kernels) pass straight through.

- **Open in browser** uses `http://`. For an HTTPS service, use `https://` with a hostname covered by its certificate. The front door passes TLS through unchanged.
- Traffic and HTTP headers are not rewritten. Apps that use relative URLs (most dev servers, Vite, Jupyter) work seamlessly; apps that build absolute links or redirects containing their own internal port may send your browser directly to that port, bypassing the front door.

**Is my traffic private and secure?**

- Port discovery and settings storage run on the DSH host. Forwarded traffic and reachability checks go to the target you select, which can be on another machine.
- By default the front door listens only on `127.0.0.1`, so only programs on your own machine can reach it.
- Binding to `0.0.0.0` makes the front door reachable from other devices on your local network **without password protection** (the panel shows a warning badge and hint). Only do this on trusted networks, and keep `127.0.0.1` otherwise.
- Managing the switchboard from DSH requires your owner session.
- Settings are stored locally in `~/.dsh/port-switchboard/<profile>.json`, kept separate per DSH profile. While the panel is active, it checks reachability every few seconds by opening a short TCP connection to the target.

**What happens when I disable or uninstall the plugin?**
The front door stops listening, active forwarded connections close, and the sidebar page is removed. Turning it back on restores your saved settings.

## License

MIT — see [LICENSE](LICENSE).
