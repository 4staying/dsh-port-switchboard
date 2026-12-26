# dsh-port-switchboard

**Fixed local TCP front door for DeepSeek Harness — switch backend ports anytime without touching your bookmarks.**  
**固定本地 TCP“前门”端口，后端服务随时切换，书签与脚本永远不用改。**

English | [简体中文](#简体中文)

## English

### What it does

`dsh-port-switchboard` pins a local TCP front door — **`127.0.0.1:12480` by default, editable anytime** — and forwards it to whatever local service you choose in the **Port switchboard** page in the DSH left sidebar.

- Point browser bookmarks, scripts, IDEs, or tunnels at `127.0.0.1:12480` once. Morning: `3000` (frontend). Afternoon: `5173` (Vite). Evening: `8888` (Jupyter). Nothing hardcoded ever needs to change.
- **12480 is only the default**: click **Edit port** on the Front door card to change it (for example to `12920`). Changes apply immediately and are remembered across restarts, with a one-click **Reset to default** button.

### Requirements

- DeepSeek Harness (`engines.dsh`: `>=0.2.2-rc.5`; verified on `0.3.0-rc.4`).

### Install (not on npm)

This plugin is **not published to npm**. Install it from source or from a packaged release archive.

**Option A — From a GitHub Release archive (no build needed):**

1. Download `dsh-port-switchboard-<version>.tgz` or `dsh-port-switchboard-bundle.zip` from the repository's GitHub Releases page.
2. Install the `.tgz` directly with `dsh plugin --profile web add ./dsh-port-switchboard-<version>.tgz`, **or** unzip the `.zip` and in DSH **Plugins → Add plugin** select the extracted directory.

**Option B — From a local checkout:**

```sh
git clone https://github.com/4staying/dsh-port-switchboard.git
cd dsh-port-switchboard
npm ci
npm run build
```

Then in **Plugins → Add plugin** select this repository's **`bundle/`** directory (or run `dsh plugin --profile web add /absolute/path/to/dsh-port-switchboard/bundle`).

### Using the panel

1. Open **Port switchboard / 端口路由** in the left sidebar. The front door starts automatically on `127.0.0.1:12480` (or your last saved address).
2. **Switch target** in any of three ways:
   - Type a port or address (`3000`, `localhost:5173`, `127.0.0.1:8888`, `[::1]:9000`, `http://127.0.0.1:3000`) into the target input and press **Enter** or **Switch**.
   - Click a **Quick target** preset (built-in `3000`, `Vite 5173`, `Jupyter 8888`; save your current target as a preset, or delete one with its `×` button, which offers an **Undo**).
   - Pick a running service under **Local listening ports** (with search filtering and rescan) and click **Route here**.
3. **Change the front-door port**: click **Edit port** on the Front door card, enter the new port, and press **Enter** or **Save**. When the front door is stopped, the button is **Save & start** and starts listening right away.
   - The new listener binds first; if the port is busy, your existing front door stays unchanged.
   - On success, the **old port stops accepting new connections** (bookmarks pointing to the old port must be updated); already-established connections keep working on their original target and port until closed, and are tagged accordingly in **Active connections**.
4. **Front door on/off** switch at the top right starts or stops listening (stopping disconnects active sessions; settings are kept).

### Notes & limitations

- **Transparent TCP forwarding (Layer 4)**: HTTP and WebSocket (Vite HMR, Jupyter kernels) pass through unchanged. TLS is not terminated and `Host`/`Location` headers are not rewritten — absolute redirect URLs containing an internal port may bypass the front door.
- **Existing vs. new connections**: switching target affects new connections only. A stopped/unreachable target causes the front door to close connections immediately (clients see an empty reply, e.g. curl exit 52); the target health badge and hint explain this.
- **Privacy & security**: status reads probe the current target locally over TCP roughly every 3 seconds; port discovery only reads local listener tables and sends nothing off this machine. Owner-authenticated RPC (`/port-switchboard`) is required for control. Binding `0.0.0.0` exposes the front door to your local network without authentication — the UI warns about this; keep `127.0.0.1` unless you intend LAN access.
- **Persistence**: settings are saved per profile atomically to `$DSH_HOME/port-switchboard/<profile>.json` (invalid files are quarantined as `.invalid` and never crash startup).
- **Disabling / uninstalling**: stops the front door, disconnects forwarded connections, and removes the sidebar entry and page.

## 简体中文

### 功能简介

`dsh-port-switchboard` 在本机固定一个 TCP **“前门”端口（默认 `127.0.0.1:12480`，可随时修改）**，在 DSH 左侧栏的 **「端口路由」** 页面里随时切换后端目标。

- 浏览器书签、脚本、IDE、隧道只认 `127.0.0.1:12480`：早上指向 `3000`（前端），下午切到 `5173`（Vite），晚上切到 `8888`（Jupyter），写死的地方都不用改。
- **12480 只是默认值**：点击前门卡片上的 **「修改端口」**（例如改成 `12920`）即可更换前门端口，修改立即生效并跨重启记忆，也可一键 **「恢复默认」**。

### 安装（不上架 npm）

本插件**不发布到 npm**，请通过本地构建目录或 GitHub Release 附件安装。

**方式一：下载 GitHub Release 的打包附件（免构建）**

1. 在仓库 GitHub Releases 页面下载 `dsh-port-switchboard-<version>.tgz` 或 `dsh-port-switchboard-bundle.zip`。
2. 直接用 `dsh plugin --profile web add ./dsh-port-switchboard-<version>.tgz` 安装 `.tgz`；或解压 `.zip` 后在 DSH **插件 → 添加插件** 中选择解压后的目录安装。

**方式二：本地源码构建安装**

```sh
git clone https://github.com/4staying/dsh-port-switchboard.git
cd dsh-port-switchboard
npm ci
npm run build
```

然后在 **插件 → 添加插件** 选择仓库里的 **`bundle/`** 目录（或执行 `dsh plugin --profile web add /绝对路径/dsh-port-switchboard/bundle`）。

### 面板使用说明

1. 点击左侧栏 **「端口路由」**。前门默认自动监听 `127.0.0.1:12480`（或上次保存的地址）。
2. **切换目标**有三种方式：
   - 在目标输入框输入端口或地址（如 `3000`、`localhost:5173`、`127.0.0.1:8888`），按 **Enter** 或点 **「切换」**；
   - 点 **快捷目标** 预设（内置 `3000`、`Vite 5173`、`Jupyter 8888`；可收藏当前目标，删除预设后可点提示条里的 **「撤销」** 恢复）；
   - 在 **本地监听端口** 列表里搜索正在运行的服务，点 **「切到这里」**。
3. **修改前门端口**：点击前门卡片上的 **「修改端口」**，输入新端口后按 **Enter** 或点 **「保存」**（若前门处于停止状态，按钮为 **「保存并启动」**，会保存后立即启动）。
   - 新端口先绑定，若被占用则原前门保持不变；
   - 保存成功后，**旧端口立即停止接受新连接**（写死旧端口的书签需改为新地址），已建立的旧连接保持原目标与入口端口直到关闭，并会在「活跃连接」列表中标注。

### 行为说明与限制

- **透明四层 TCP 转发**：HTTP 与 WebSocket（Vite HMR、Jupyter kernel）原样穿透；不终结 TLS，不改写 `Host`/`Location` 头——带内部端口绝对地址的跳转链接可能绕过前门。
- **新老连接隔离**：切换目标只影响新连接；目标未启动时经前门访问会得到空响应（如 `curl` 退出码 52），面板会显示目标不可达说明。
- **隐私与安全**：读取状态时约每 3 秒对当前目标做一次本地 TCP 探测；端口发现只读取本机监听表，不外传数据；控制接口走 DSH 所有者鉴权的 RPC 通道。绑定 `0.0.0.0` 会把前门无鉴权暴露给局域网（面板会有黄色警告），日常请保持 `127.0.0.1`。
- **持久化**：按 profile 原子写入 `$DSH_HOME/port-switchboard/<profile>.json`（损坏文件自动隔离为 `.invalid`，不影响启动）。
- **停用或卸载**：自动关闭前门、断开活跃转发连接，并移除左侧栏入口与页面。

## License

MIT
