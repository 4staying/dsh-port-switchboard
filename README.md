English | [简体中文](README.zh-CN.md)

# dsh-port-switchboard

**Pin one local TCP front door — `127.0.0.1:12480` by default — and switch its backend target from the DeepSeek Harness left sidebar.**

Your browser bookmarks, scripts, IDEs, and tunnels point at one address and never need to change when you move between local services:

- Morning → `3000` (frontend)
- Afternoon → `5173` (Vite)
- Evening → `8888` (Jupyter)

`12480` is just the default: if you prefer a different number yourself (for example `12920`), you can change the front door right in the panel and it is remembered across restarts.

## Key Features

- **Left-sidebar page**: open **Port switchboard / 端口路由** directly from the left sidebar, with a clean layout that follows DeepSeek Harness light and dark themes.
- **Editable default front door**: change the listening port from the Front door card whenever you like, with a one-click **Reset to default**. If the new port is busy, the current front door keeps running unchanged.
- **Three ways to switch targets**:
  - Type a port (`3000`) or address (`localhost:5173`, `127.0.0.1:8888`, `[::1]:9000`) into the target field and click **Switch** (or press Enter in the field);
  - Click a **Quick target** preset (built-in `3000`, `Vite 5173`, `Jupyter 8888`), save your own presets, undo a deletion, or pick from recent targets;
  - Browse **Local listening ports** with search and one-click **Route here**.
- **Existing connections keep flowing**: switching targets affects new connections only — open sessions stay on their original target and port until they close.
- **Live status and statistics**: target reachability badge, active connections, traffic counters, and an activity log.
- **Safe front-door changes**: the new port is checked before replacing the old one, self-loops are prevented, and settings are saved automatically per profile and restored on restart.

## Installation

Requires DeepSeek Harness `0.2.2-rc.5` or later.

### From a packaged archive

1. Download `dsh-port-switchboard-<version>.tgz` or `dsh-port-switchboard-bundle.zip` from GitHub Releases.
2. Install the `.tgz` directly with the CLI:
   ```sh
   dsh plugin --profile web add ./dsh-port-switchboard-<version>.tgz
   ```
   Or unzip the `.zip` and select the extracted folder in **Plugins → Add plugin**.

### From source

1. Clone and build:
   ```sh
   git clone https://github.com/4staying/dsh-port-switchboard.git
   cd dsh-port-switchboard
   npm ci
   npm run build
   ```
2. In DSH, open **Plugins → Add plugin** and select the **`bundle/`** directory — or run:
   ```sh
   dsh plugin --profile web add /absolute/path/to/dsh-port-switchboard/bundle
   ```

## Usage

1. Click **端口路由 / Port switchboard** in the left sidebar. The front door listens on `127.0.0.1:12480` (or the last address you saved).
2. Switch the target in the target input, presets, or the local ports list. The big **Current target** card shows where new connections go and whether the target accepts TCP connections.
3. To change the front-door port (e.g. to `12920`), click **Edit port**, enter the port, and click **Save** (or **Save & start** if the front door was stopped).

## Notes

- **Changing the front-door port**: the old port stops accepting new connections right away (existing connections finish normally). Update any bookmarks or scripts that pointed to the old port.
- **Target not running yet**: on a fresh install the default target is `3000`. If nothing listens there yet, the panel shows the target as unreachable and connections through the front door close immediately (`curl` shows an empty reply / exit 52). Starting a service on that port or switching to another port resolves it immediately.
- Browsers may reuse an existing TCP connection even when you refresh or open another tab. Wait for that connection to close, or stop and restart the front door if you can disconnect all active sessions.
- **Open in browser** uses `http://`. For an HTTPS service, use `https://` with a hostname covered by its certificate. The front door passes TLS through unchanged.
- **Transparent TCP forwarding**: traffic passes straight through without terminating TLS or rewriting `Host`/`Location` headers. Apps that return absolute URLs pointing to their internal port can send the browser directly to that port; relative paths work seamlessly.
- **Privacy & security**: the front door binds to `127.0.0.1` by default. Binding `0.0.0.0` makes it reachable from your local network (the panel shows a warning). Port discovery and settings storage run on the DSH host. Forwarded traffic and reachability checks go to the target you select, which can be on another machine. While the panel is active, it checks reachability every few seconds by opening a short TCP connection to the target. Settings are stored under `~/.dsh/port-switchboard/<profile>.json`.
- **Disabling or removing**: stops the front door, closes forwarded connections, and removes the sidebar page.

## License

MIT — see [LICENSE](LICENSE).
