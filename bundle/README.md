# dsh-port-switchboard

**Fixed local TCP front door for DeepSeek Harness — switch backend ports anytime without changing your bookmarks.**  
**固定本地 TCP“前门”端口，后端服务随时切换，书签与脚本都不用改。**

English | [简体中文](#简体中文)

## English

### Overview

`dsh-port-switchboard` pins a local TCP front door — **`127.0.0.1:12480` by default, editable anytime** — and forwards it to whichever local service you pick on the **Port switchboard** page in the DSH left sidebar.

- Point bookmarks, scripts, IDEs, or tunnels at `127.0.0.1:12480` once. Morning: `3000` (frontend). Afternoon: `5173` (Vite). Evening: `8888` (Jupyter). Nothing hardcoded changes.
- Prefer another number yourself, like `12920`? Click **Edit port** on the Front door card to change it. The change applies immediately and is remembered across restarts, with a one-click **Reset to default** button.

### Install

Requires DeepSeek Harness `0.2.2-rc.5` or later.

**From a packaged release archive:**

1. Download `dsh-port-switchboard-<version>.tgz` or `dsh-port-switchboard-bundle.zip` from GitHub Releases.
2. Run `dsh plugin --profile web add ./dsh-port-switchboard-<version>.tgz`, or unzip the `.zip` and select the extracted folder in **Plugins → Add plugin**.

**From a local build:**

```sh
git clone https://github.com/4staying/dsh-port-switchboard.git
cd dsh-port-switchboard
npm ci
npm run build
```

Then in **Plugins → Add plugin** select the **`bundle/`** directory (or run `dsh plugin --profile web add /absolute/path/to/dsh-port-switchboard/bundle`).

### Using the panel

1. Open **Port switchboard / 端口路由** in the left sidebar. The front door starts on `127.0.0.1:12480` (or your last saved address).
2. **Switch target** in any of three ways:
   - Type a port or address (`3000`, `localhost:5173`, `127.0.0.1:8888`) into the target field and press **Enter** or click **Switch**.
   - Click a **Quick target** preset (built-in `3000`, `Vite 5173`, `Jupyter 8888`); save your current target as a preset, or remove one and restore it with **Undo** on the confirmation banner.
   - Pick a running service under **Local listening ports** (with search and rescan) and click **Route here**.
3. **Change the front-door port**: click **Edit port** on the Front door card, enter the new port, and click **Save** (shown as **Save & start** when the front door is stopped, which starts listening right away).
   - The new listener binds first; if the port is busy, your current front door stays unchanged.
   - On success, the **old port stops accepting new connections** — update bookmarks pointing to it. Already-open connections keep working on their original target and port until closed, tagged in **Active connections**.
4. **Start / stop**: use the top-right listener switch to start or stop listening (stopping disconnects active sessions; your settings are kept).

### Notes

- **Transparent forwarding**: HTTP and WebSockets pass straight through. The browser button uses `http://`. For HTTPS, use `https://` with a hostname covered by the service certificate. The front door passes TLS, headers and redirects through unchanged. Apps using relative paths work seamlessly; apps that generate absolute URLs containing their own internal port may send your browser directly to that port.
- **Unreachable target**: switching target affects new connections only. If the target port has no service running (like default `3000` before you start it), the front door closes new connections immediately (`curl` sees an empty reply / exit 52); the panel explains this next to the health badge.
- **Privacy & security**: Forwarded traffic and reachability checks go to the target you select, which can be on another machine. While the panel is active, reachability checks open a short TCP connection to the target every few seconds. Port discovery reads local system information. Control is restricted to the owner session. Binding `0.0.0.0` exposes the front door to your local network without authentication (the panel warns about this) — keep `127.0.0.1` unless you want LAN access.
- **Persistence**: settings are saved per profile to `~/.dsh/port-switchboard/<profile>.json` and survive restarts.
- **Disabling or removing**: stops the front door, disconnects forwarded connections, and removes the sidebar page.

## 简体中文

### 功能简介

`dsh-port-switchboard` 在本机固定一个 TCP **“前门”端口（默认 `127.0.0.1:12480`，可随时修改）**，在 DSH 左侧栏的 **「端口路由」** 页面里随时切换后端目标。

- 书签、脚本、IDE、隧道只认 `127.0.0.1:12480`：早上指向 `3000`（前端），下午切到 `5173`（Vite），晚上切到 `8888`（Jupyter），写死的地方都不用改。
- 想换成自己喜欢的端口（比如 `12920`）？点击前门卡片上的 **「修改端口」** 即可。修改立即生效并跨重启记忆，也可一键 **「恢复默认」**。

### 安装

需要 DeepSeek Harness `0.2.2-rc.5` 或更高版本。

**使用打包好的发布附件：**

1. 从 GitHub Releases 下载 `dsh-port-switchboard-<version>.tgz` 或 `dsh-port-switchboard-bundle.zip`。
2. 运行 `dsh plugin --profile web add ./dsh-port-switchboard-<version>.tgz` 直接安装 `.tgz`；或解压 `.zip` 后在 DSH **插件 → 添加插件** 中选择解压后的目录。

**本地构建后安装：**

```sh
git clone https://github.com/4staying/dsh-port-switchboard.git
cd dsh-port-switchboard
npm ci
npm run build
```

然后在 **插件 → 添加插件** 选择 **`bundle/`** 目录（或执行 `dsh plugin --profile web add /绝对路径/dsh-port-switchboard/bundle`）。

### 面板使用说明

1. 点击左侧栏 **「端口路由」**。前门默认监听 `127.0.0.1:12480`（或上次保存的地址）。
2. **切换目标**有三种方式：
   - 在目标输入框输入端口或地址（如 `3000`、`localhost:5173`、`127.0.0.1:8888`），按 **Enter** 或点 **「切换」**；
   - 点 **快捷目标** 预设（内置 `3000`、`Vite 5173`、`Jupyter 8888`）；可收藏当前目标，删除预设后也能在提示条点 **「撤销」** 恢复；
   - 在 **本地监听端口** 列表里搜索正在运行的服务，点 **「切到这里」**。
3. **修改前门端口**：点击前门卡片上的 **「修改端口」**，输入新端口后点 **「保存」**（前门停止时按钮为 **「保存并启动」**，保存后立即开始监听）。
   - 先尝试绑定新端口，若被占用则当前前门保持不变；
   - 成功后**旧端口停止接受新连接**（写死旧端口的书签需改为新地址），已建立的旧连接保持原目标与入口直到关闭，并在「活跃连接」中标注。
4. **启停控制**：右上角的监听开关用于启动或停止前门（停止会断开当前连接，设置会保留）。

### 使用说明

- **透明转发**：HTTP 与 WebSocket 原样穿透。「浏览器打开」使用 `http://`。如目标提供 HTTPS 服务，请使用 `https://` 和证书覆盖的主机名。前门原样转发 TLS 流量、请求头和跳转地址。使用相对路径的应用完全无感；若应用生成包含自身内部端口的绝对链接，浏览器可能会直接访问那个端口。
- **目标未启动时**：切换目标只影响新连接。若目标端口还没服务（比如默认的 `3000` 还没启动服务），前门会立即断开连接（如 `curl` 显示空响应、退出码 52），面板会在状态标签旁给出说明。
- **隐私与安全**：流量转发和可达性检测会连接你选择的目标，包括其他机器上的服务。面板处于活动状态时，每隔几秒会向目标发起一次短暂的 TCP 连接来检测可达性。端口发现只读取本机系统信息。控制仅限所有者会话。绑定 `0.0.0.0` 会把前门无鉴权开放给局域网（面板有警告提醒）——不需要局域网访问时请保持 `127.0.0.1`。
- **持久化**：设置按 profile 保存在 `~/.dsh/port-switchboard/<profile>.json`，重启后自动沿用。
- **停用或移除**：自动关闭前门、断开转发连接，并移除左侧栏页面。

## License

MIT
