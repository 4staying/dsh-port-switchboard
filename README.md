English | [简体中文](README.zh-CN.md)

# dsh-port-switchboard

[![CI](https://github.com/4staying/dsh-port-switchboard/actions/workflows/ci.yml/badge.svg)](https://github.com/4staying/dsh-port-switchboard/actions/workflows/ci.yml) [![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

**Switch between local services without changing your bookmarks or scripts.**

Port switchboard forwards TCP connections from one local address to the service you select in the DeepSeek Harness sidebar. For example, you can switch from a Vite app to a Jupyter notebook and keep using the same bookmark.

## Features

- **Switch however feels fastest**:
  - Type a port or address (`3000`, `localhost:5173`, `127.0.0.1:8888`, `[::1]:9000`) and press Enter or click **Switch**.
  - Click a **Quick target** preset — built-in `3000`, `Vite`, and `Jupyter` included — or save your own, undo a deletion, and revisit **Recent** targets.
  - Browse **Local listening ports** with process names and helpful labels (Vite, Jupyter, Ollama, ComfyUI, databases, and more). The list refreshes automatically and on **Rescan** — click **Route here** on any service.
- **Switch without breaking your flow**: changing targets affects **new connections only**. Pages you already have open, live-reload WebSockets, and Jupyter kernels stay connected to their original target until they close — tagged **Previous target** so you can tell them apart.
- **See everything at a glance**: target reachability (**Reachable / Unreachable / Checking**), active and pending connections, total and per-session upload/download traffic, a live upload/download rate chart for the last 4 minutes, and an activity log. The interface speaks English and Chinese and follows DeepSeek Harness light and dark themes.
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

1. Open **Port switchboard** in the DSH sidebar. The **Front door** card shows the address to use.
2. Pick a target:
   - Find a running service under **Local listening ports** and click **Route here**, or
   - Type a port such as `5173` in **Switch target** and press Enter, or
   - Click a **Quick target** preset.
3. For a web app, click **Open in browser**. For scripts or other clients, click **Copy address** on the **Front door** card.

## Using the panel

| Area                               | What you can do                                                                                                                                                             |
| ---------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Front door**                     | See your fixed address, **Edit port**, **Copy address** / **Copy URL**, **Open in browser**, and toggle listening on or off with the switch.                                |
| **Current target & Quick targets** | Check where new connections go and whether the target is reachable; type a target, use presets (**Save current as preset**, delete with **Undo**), or pick a recent target. |
| **Local listening ports**          | Search open TCP ports on your machine by port number or process name, see helpful service labels, and click **Route here** or **Rescan**.                                   |
| **Live traffic rate**              | See upload and download rate lines for the last 4 minutes (sampled every 2s), current rates, and peak; hover the chart to inspect a specific sample.                        |
| **Active connections**             | Watch live sessions with the source client app (name and PID when a local process can be identified) and target service name, plus exact endpoints and per-session traffic. |
| **Preferences & activity**         | Turn auto-start with DSH on or off, reset the front-door address, and view or clear the activity log.                                                                       |

### Changing your front-door port

Click **Edit port** on the Front door card, enter a port (and optionally a bind address), and click **Save** — shown as **Save & start** when the front door is stopped. The new address takes effect right away and is remembered across restarts.

- **New port busy?** Your current front door stays up on its existing address, so nothing you are working on goes down.
- **After a successful change**: the old port stops accepting new connections (connections already open keep running). Remember to update bookmarks or scripts that point to the old port.

## Good to know

**Why does the panel say “Unreachable” right after installation?**
The switchboard could not connect to the service shown under **Current target**. Start the service or choose a running one under **Local listening ports**.

**Why is my open tab still showing the old app after I switch?**
Browsers may reuse an existing TCP connection even when you refresh or open another tab. Wait for that connection to close, or stop and restart the front door if you can disconnect all active sessions. Older sessions still running on a previous target are marked **Previous target** (with a “Via old port …” note if you changed the front-door port) under **Active connections**.

**Does everything work through the front door?**
Web apps, HTTP APIs, and WebSockets (including Vite hot reload and Jupyter kernels) pass straight through.

- **Open in browser** uses `http://`. For an HTTPS service, use `https://` with a hostname covered by its certificate. The front door passes TLS through unchanged.
- Traffic and HTTP headers are not rewritten. Apps that use relative URLs (most dev servers, Vite, Jupyter) work seamlessly; apps that build absolute links or redirects containing their own internal port may send your browser directly to that port, bypassing the front door.

**Is my traffic private and secure?**

- Port discovery and settings storage run on the DSH host. Forwarded traffic and reachability checks go to the target you select, which can be on another machine.
- When the front door listens on `127.0.0.1`, only programs on the same machine can reach it.
- Binding to `0.0.0.0` makes the front door reachable from other devices on your local network **without password protection** (the panel shows a warning badge and hint). Only do this on trusted networks, and keep `127.0.0.1` otherwise.
- Managing the switchboard from DSH requires your owner session.
- Settings are stored locally in `~/.dsh/port-switchboard/<profile>.json`, kept separate per DSH profile. While the panel is active, it checks reachability every few seconds by opening a short TCP connection to the target.
- Live traffic rate history keeps only the last 4 minutes of samples in memory — it is never written to disk and is cleared when the plugin reloads. Client app detection is best-effort and falls back to the socket address when the OS owner cannot be read.

**What happens when I disable or uninstall the plugin?**
The front door stops listening, active forwarded connections close, and the sidebar page is removed. Turning it back on restores your saved settings.

## License

MIT — see [LICENSE](LICENSE).
