# Port switchboard (dsh-port-switchboard)

**One fixed local address for all your local services. Switch what answers behind it in one click.**

- English guide: first half below
- 简体中文指南：见下半部分

---

## English

### What it does

Port switchboard keeps a local TCP front door open at **`127.0.0.1:12480`** (or any port you choose) and forwards it to whichever local service you pick on the **Port switchboard** page in the DeepSeek Harness left sidebar.

Point bookmarks, scripts, IDE run settings, and tunnels at one address and leave them there:

- Morning → `3000` (frontend)
- Afternoon → `5173` (Vite)
- Evening → `8888` (Jupyter)

Want a port number of your own, like `12920`? Change it on the Front door card — it applies immediately, is remembered across restarts, and can be reset to `127.0.0.1:12480` with one click.

### Highlights

- **Three ways to switch**: type a port or address and press Enter; click a **Quick target** preset (built-in `3000`, `Vite 5173`, `Jupyter 8888`, plus your own saved presets with undo and recent history); or find a running service under **Local listening ports** and click **Route here**.
- **Existing connections stay connected**: switching changes where **new** connections go. Open tabs, WebSockets (Vite HMR, Jupyter kernels), and other active sessions keep running on their original target — tagged **Previous target** in **Active connections**.
- **Live visibility**: reachability badge (**Reachable / Unreachable / Checking**), active and pending connections, total and per-session traffic, and an activity log. Follows DeepSeek Harness light and dark themes in English or Chinese.
- **Safe port changes and self-recovery**: if a new front-door port is busy, your current front door keeps running unchanged. If a port is briefly held during a restart, it retries in the background and recovers automatically. Settings are saved per DSH profile.

### Install

Requires DeepSeek Harness `0.2.2-rc.5` or later (macOS, Linux, Windows).

1. **From a release archive**: download `dsh-port-switchboard-<version>.tgz` or `dsh-port-switchboard-bundle.zip` from GitHub Releases (`4staying/dsh-port-switchboard`).
   - Run `dsh plugin --profile web add ./dsh-port-switchboard-<version>.tgz`, or unzip the `.zip` and select the extracted folder in **Plugins → Add plugin**.
2. **From source**: clone `https://github.com/4staying/dsh-port-switchboard`, then run `npm ci` and `npm run build`. Select the **`bundle/`** folder in **Plugins → Add plugin** (or run `dsh plugin --profile web add /absolute/path/to/dsh-port-switchboard/bundle`).

Once enabled, open **Port switchboard / 端口路由** in the left sidebar.

### Everyday use

1. **Switch a target**:
   - Type `5173` or `localhost:5173` in the target field and press Enter (or click **Switch**).
   - Click a **Quick target** preset, save your own with **Save current as preset**, or restore a deleted preset with **Undo** on the confirmation banner.
   - Pick a service in **Local listening ports** (filter by port or process name, **Rescan** to refresh) and click **Route here**.
2. **Open the front door**: click **Copy address**, **Copy URL**, or **Open in browser** on the Front door card, or visit `http://127.0.0.1:12480`.
3. **Change the front-door port**: click **Edit port**, enter the new port (and bind address if needed), and click **Save** (**Save & start** if the front door is stopped).
   - After a successful move, the **old port stops accepting new connections** — update bookmarks that used the old port. Connections already open keep flowing until closed, and carry a **Via old port …** note in **Active connections**.
4. **Start or stop**: use the listener switch at the top right. Stopping closes active connections but keeps all your settings; **Start front door with DSH** under Preferences controls whether it starts automatically.

### Good to know

- **Default target on a fresh install**: `127.0.0.1:3000`. If nothing listens there yet, the badge shows **Unreachable** and connections through the front door close immediately (`curl` reports an empty reply / exit code 52). Start a service there or switch to another port.
- **Transparent forwarding**: HTTP and WebSockets pass straight through. The browser button uses `http://`. For HTTPS, use `https://` with a hostname covered by the service certificate. The front door passes TLS, headers and redirects through unchanged. Apps using relative paths work seamlessly; apps that generate absolute URLs containing their own internal port may send your browser directly to that port.
- **Privacy and network exposure**:
  - Forwarded traffic and reachability checks go to the target you select, which can be on another machine. Control from DSH requires an owner session.
  - Keep the default `127.0.0.1` bind address so only your own computer can connect. Binding `0.0.0.0` exposes the front door to your local network **without a password** (the panel warns you) — only do this on trusted networks.
  - Settings are stored locally in `~/.dsh/port-switchboard/<profile>.json`. While the panel is active, reachability checks open a short TCP connection to the target every few seconds. Port discovery reads local system information.
- **Disabling or removing**: stops listening, closes forwarded connections, and removes the sidebar page. Re-enabling restores your saved settings.

---

## 简体中文

### 功能简介

端口路由（Port switchboard）在 DeepSeek Harness 左侧栏提供一个 **「端口路由」** 页面，为你保持一个固定的本机 TCP **前门地址（默认 `127.0.0.1:12480`）**，并把它随时转发给你选定的本地服务。

浏览器书签、脚本、IDE 配置和隧道只需指向这一个地址：

- 早上 → `3000`（前端）
- 下午 → `5173`（Vite）
- 晚上 → `8888`（Jupyter）

想用自己顺手的端口（比如 `12920`）？在前门卡片上改一下即可立即生效并跨重启记忆，也可以一键恢复默认 `127.0.0.1:12480`。

### 核心亮点

- **三种方式随心切换**：输入端口或地址后回车；点击 **「快捷目标」** 预设（内置 `3000`、`Vite 5173`、`Jupyter 8888`，支持收藏自己的预设、删除撤销与最近目标）；或在 **「本地监听端口」** 中找到正在运行的服务，点 **「切到这里」**。
- **老连接不断线**：切换只决定**新连接**去哪里。已经打开的页面、WebSocket（Vite 热更新、Jupyter kernel）等已有会话继续在原目标上运行，并在 **「活跃连接」** 中标注 **「原目标」**。
- **状态实时可见**：目标可达徽标（**可达 / 不可达 / 检测中**）、活跃与连接中数量、总计与单连接流量、运行日志一应俱全。支持中英文界面，自动跟随明暗主题。
- **改端口更稳妥、故障自恢复**：新端口被占用时当前前门保持不变；重启时端口短暂被旧实例占用会在后台自动重试恢复。设置按 DSH profile 独立保存。

### 安装

需要 DeepSeek Harness `0.2.2-rc.5` 或更高版本（支持 macOS、Linux、Windows）。

1. **使用发布包**：从 GitHub Releases（`4staying/dsh-port-switchboard`）下载 `dsh-port-switchboard-<version>.tgz` 或 `dsh-port-switchboard-bundle.zip`。
   - 运行 `dsh plugin --profile web add ./dsh-port-switchboard-<version>.tgz`；或解压 `.zip` 后在 **插件 → 添加插件** 中选择解压出的目录。
2. **从源码构建**：克隆 `https://github.com/4staying/dsh-port-switchboard` 后执行 `npm ci` 和 `npm run build`，然后在 **插件 → 添加插件** 中选择 **`bundle/`** 目录（或运行 `dsh plugin --profile web add /绝对路径/dsh-port-switchboard/bundle`）。

启用后，在左侧栏打开 **「端口路由」（Port switchboard）** 即可使用。

### 日常使用

1. **切换目标**：
   - 在目标输入框输入 `5173` 或 `localhost:5173`，按 Enter（或点 **「切换」**）。
   - 点击 **「快捷目标」** 预设；用 **「收藏当前目标」** 保存常用目标，删除预设后可在提示条上点 **「撤销」** 找回。
   - 在 **「本地监听端口」** 里按端口或进程名搜索（点 **「重新扫描」** 刷新），找到服务后点 **「切到这里」**。
2. **打开前门**：点击前门卡片上的 **「复制地址」**、**「复制 URL」** 或 **「浏览器打开」**，或直接访问 `http://127.0.0.1:12480`。
3. **修改前门端口**：点击 **「修改端口」**，输入新端口（需要时一并修改绑定地址），点击 **「保存」**（前门停止时显示为 **「保存并启动」**）。
   - 修改成功后，**旧端口停止接受新连接**，请把指向旧端口的书签改为新地址。已建立的旧连接会继续跑到自然结束，并在 **「活跃连接」** 中标注 **「来自旧端口」**。
4. **启动与停止**：使用右上角的监听开关。停止会断开当前连接但保留全部设置；「偏好与运行日志」中的 **「随 DSH 启动自动开启前门」** 可控制是否在启动 DSH 时自动监听。

### 使用须知

- **首次安装默认目标**：`127.0.0.1:3000`。如果该端口还没有服务监听，徽标会显示 **不可达**，前门会立即断开新连接（如 `curl` 提示空响应、退出码 52）。启动该端口上的服务或切到其他端口即可恢复。
- **透明转发**：HTTP 与 WebSocket 原样穿透。「浏览器打开」使用 `http://`。如目标提供 HTTPS 服务，请使用 `https://` 和证书覆盖的主机名。前门原样转发 TLS 流量、请求头和跳转地址。使用相对路径的应用完全无感；若应用生成包含自身内部端口的绝对链接，浏览器可能会直接访问那个端口。
- **隐私与网络暴露**：
  - 流量转发和可达性检测会连接你选择的目标，包括其他机器上的服务。在 DSH 中控制端口路由需要所有者会话权限。
  - 保持默认 `127.0.0.1` 可确保只有本机程序能访问。改为 `0.0.0.0` 会把前门**在无密码保护的情况下**开放给局域网（面板会给出警告），请只在可信网络中开启。
  - 设置保存在本机 `~/.dsh/port-switchboard/<profile>.json`。面板处于活动状态时，每隔几秒会向目标发起一次短暂的 TCP 连接来检测可达性。端口发现只读取本机系统信息。
- **停用或移除**：自动停止监听、断开转发连接并移除侧边栏页面。重新启用后恢复已保存的设置。

## License

MIT (see `LICENSE`).
