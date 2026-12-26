# dsh-port-switchboard

> 钉死一个本地“前门”端口（默认 `127.0.0.1:12480`），随时把新连接路由到任意本地服务。  
> Pin one local front-door port and route new connections anywhere, anytime — from a DeepSeek Harness sidebar panel or an agent tool.

`dsh-port-switchboard` 是一个独立的 DeepSeek Harness（DSH）插件（全 TypeScript 开发，零运行时 npm 依赖）：

- 启动后监听一个固定的**前门端口**（**默认 `127.0.0.1:12480`，可随时在面板中修改**）。
- 你的浏览器书签、脚本、IDE、SSH 隧道或其他写死端口的工具**只需认这一个地址**。
- 在左侧栏的 **端口路由 / Port switchboard** 面板里随时切换后端目标，前门端口不变。
- 万一以后你想换一个顺手的数字（例如改成 `12920`），直接点击前门卡片上的 **「修改端口」**，输入新端口保存即可：立即生效并自动持久化，重启后沿用新端口；也支持一键恢复默认 `127.0.0.1:12480`。
- 上午路由到 `3000`（前端），下午切到 `5173`（Vite），晚上切到 `8888`（Jupyter）——写死 `12480` 的地方一个都不用改。

---

## 核心特性

- **左侧栏入口 + 独立主面板**：通过 `sidebar.panellist` 与 `main` 插槽原生挂载，自带中英文界面与图标，配色跟随 DSH 明暗主题 token。
- **可自定义的前门端口**：默认 `12480` 只是初始值；首屏前门卡片上的 **「修改端口」**（点击后端口数字自动全选，回车即保存，`Esc` 取消）可直接修改绑定地址与端口（例如改为 `12920`），自动保存到本配置独立的状态文件，重启后继续生效；「恢复默认」一键回到 `127.0.0.1:12480`。
- **改前门的行为边界**：保存后若前门原本已停止，会自动一并启动监听（界面按钮显示「保存并启动」）；保存成功后**旧端口立即停止接受新连接**，写死旧端口的书签/脚本需改为新地址，**已建立的旧连接**保持原目标与入口端口直到关闭（面板「活跃连接」里会标注「来自旧端口」）。
- **透明四层（L4）TCP 转发**：基于 Node 原生 `node:net`，原样转发 TCP 字节流，**HTTP、WebSocket（Vite HMR、Jupyter kernel）都能直接穿透**；不终结 TLS，不引入第三方代理依赖。
- **新老连接互不打扰**：每条连接在建立时锁定目标；切换目标只影响**新连接**，已有连接（包括 WebSocket 长连接）保持原目标直到自然关闭，面板中可看到仍连在旧目标上的会话（标记「原目标」）。
- **一键切换方式丰富**：
  - 输入框直接输入 `3000`、`localhost:5173`、`127.0.0.1:8888`、`[::1]:9000` 或 `http://127.0.0.1:3000`，回车即切；
  - 快捷目标预设（内置 `3000`、`Vite 5173`、`Jupyter 8888`，支持收藏当前目标、删除预设）；
  - 最近切换记录一键回切；
  - 本地监听端口列表一键「切到这里」（自动发现本机 TCP LISTEN 端口、进程名与 PID，支持按端口/进程筛选）。
- **快捷键**：`t` 聚焦目标框并全选，`/` 聚焦端口筛选框，`r` 重新扫描端口，`?` 查看快捷键帮助，`Esc` 清除筛选/关闭帮助。
- **状态与观测**：目标 TCP 可达性探测（后台非阻塞、约 3 秒缓存，不拖慢状态查询）、活跃连接时长与上下行字节、累计会话与失败计数、运行日志。
- **安全可靠的生命周期**：
  - **防自环**：禁止把目标或前门设成同一个端口，避免无限转发回自己。
  - **半关闭传播**：双向传播 TCP half-close（`allowHalfOpen`），兼容 HTTP/1.0 等依赖半关闭的协议。
  - **改前门不冒险**：修改前门端口时**先绑定新端口**，成功后再停掉旧监听器的接受连接（旧连接可继续完成）；如果新端口被占用或权限不足，**原前门保持不动**并给出清晰错误提示。
  - **启动/热重载端口自愈**：DSH 热重载或安装插件时的配置重组可能出现旧实例稍后才释放端口的情况；若自动启动撞上 `EADDRINUSE`，后台会每 600ms 自动重试绑定（有界重试预算），旧端口释放后自动恢复监听。
  - **启动失败不崩溃**：默认 `12480` 被占用时插件本身仍正常加载，界面显示原因，可重试或改端口。
  - **原子持久化**：每个 DSH profile 独立保存于 `$DSH_HOME/port-switchboard/<profile>.json`；损坏的 JSON 自动隔离为 `.invalid` 并使用默认值，绝不影响 DSH 启动。
- **同时暴露给 Agent**：注册 `port_switchboard` 工具，与 UI 共享同一个 Host 服务方法（一处实现、UI 与工具两个调用方）。

---

## 安装

要求：DeepSeek Harness `^0.3.0-rc.4`（`engines.dsh` 已声明）。包内已提交预构建好的 `dist/index.js` 与 `dist/client.js`，安装过程**无需编译、无安装脚本、零运行时依赖**。

### 方式 1：从 GitHub 安装（推荐）

在 DSH 的 **插件（Plugins）→ 添加插件（Add plugin）** 中填入：

```text
github:4staying/dsh-port-switchboard
```

或使用 DSH CLI（把 `--profile` 放在 `add` 之前）：

```bash
dsh plugin --profile web add github:4staying/dsh-port-switchboard
```

首次安装默认启用并自动监听 `127.0.0.1:12480`（若本 profile 之前已在面板里保存过自定义前门端口，重装或重启后沿用已保存的端口）。如果左侧栏没有出现「端口路由」，刷新一次 Web 页面即可。

### 方式 2：从本地目录安装

```bash
git clone https://github.com/4staying/dsh-port-switchboard.git
dsh plugin --profile web add ./dsh-port-switchboard
```

---

## 使用方法

1. 点击左侧栏的 **端口路由**（在「插件」入口附近）。
2. 把浏览器书签、脚本或隧道写死为 `http://127.0.0.1:12480`。
3. 随时切换目标：
   - 按 `t` 输入 `3000` 回车 → 早上前端；
   - 输入 `5173` 回车或点预设 `Vite 5173` → 下午 Vite；
   - 输入 `8888` 回车或点预设 `Jupyter 8888` → 晚上 Jupyter。

### 权限与安全

- 所有修改类操作和状态读取都通过 DSH 认证的 Connection RPC 通道 `/port-switchboard`，且 Host 端强制检查 `peer.principal.kind === 'owner'`。
- 默认只绑定 `127.0.0.1`。绑定 `0.0.0.0` 会把前端到目标的数据流暴露给局域网，请谨慎使用。
- **停止前门**会释放端口并断开所有活跃转发连接；**关闭 / 卸载插件**同样会释放端口并清理全部 socket 与 RPC 注册。
- **关于「固定」的含义**：前门对你硬编码在书签、脚本、隧道里的地址是固定的；这个地址本身在面板里是可配置的，系统只保证每次重启后依然使用你最后一次保存的前门地址。

---

## 插件行配置（可选）

默认安装即可使用（`cordis.patch.yml` 中 `config: {}`）。如需在 profile 的 `cordis.patch.yml` 调整初始默认值：

```yaml
- id: dsh-port-switchboard
  name: dsh-port-switchboard
  config:
    host: 127.0.0.1          # 前门初始绑定地址（也可写 listenHost）
    port: 12480              # 前门初始端口（也可写 listenPort）
    targetHost: 127.0.0.1    # 初始目标 host
    targetPort: 3000         # 初始目标端口
    autoStart: true          # 插件加载时是否自动开启前门
    # statePath: /custom/path/switchboard.json  # 自定义状态文件位置
    # connectTimeoutMs: 4000 # 连接上游目标的超时（毫秒）
```

说明：界面里保存的「目标」和「预设」持久化在状态文件中，重启后优先生效；显式写在 `config` 里的 `port`/`host` 会在重启时优先生效为前门地址。

---

## Agent 工具 `port_switchboard`

| `action` | 参数 | 说明 |
| :--- | :--- | :--- |
| `status` | — | 返回前门地址、当前目标、目标可达性、连接与流量统计、预设与最近目标 |
| `switch` | `target`（如 `"5173"` 或 `"127.0.0.1:3000"`） | 切换新连接的目标（不影响已有连接），自动持久化 |
| `set_front` | `port`（如 `12920`），可选 `host` | 修改前门监听地址本身并持久化（新端口被占用时保留旧前门） |
| `ports` | 可选 `query`（端口/进程名/host 子串） | 列出本机监听端口，标注当前目标和前门端口，最多返回前 50 条匹配 |
| `start` / `stop` | — | 启动或停止前门监听 |

---

## 已知限制（透明 L4 转发的本质）

- 插件只做 TCP 字节双向转发，**不会改写 HTTP `Host`、`Location` 等头部，也不会终结 TLS**。
- 如果后端服务在响应中返回带内部端口的绝对 URL（如 `http://127.0.0.1:8888/lab/...`），浏览器可能会绕过前门直接访问内部端口；使用相对路径的应用（大多数前端、Jupyter 相对模式、Vite）完全正常。
- 健康探测通过短暂的 TCP 连接完成，目标进程日志里偶尔会出现空连接记录（属于正常现象）。
- 当机器存在 PID 命名空间隔离或无权限读取其他用户 `/proc/<pid>/fd` 时，进程名和 PID 显示为 `—`，端口本身仍然可以正常选择和路由。

---

## 开发与测试

仓库全部源码使用 **TypeScript**（Host `.ts`、Client `.tsx`、脚本与测试 `.ts`）编写，使用 esbuild 打包：

- Host 打包为单文件 ESM `dist/index.js`（仅引用 `node:*` 内置模块，无外部 npm 运行时依赖）。
- Client 打包为 `window.__ModuleLoader__.load({ id: 'dsh-port-switchboard', ... })` 单文件 `dist/client.js`（仅从模块表 `require('react')` 与 `require('react/jsx-runtime')`）。

```bash
pnpm install --frozen-lockfile
pnpm typecheck    # tsc --noEmit 严格类型检查
pnpm test         # 先 esbuild 构建，再运行 node:test（转发、切换隔离、半关闭、回滚、持久化、RPC/Tool 一致性、产物加载）
pnpm build        # 输出 dist/index.js 与 dist/client.js
```

> 修改源码后提交到 GitHub 前，请运行 `pnpm build` 并一并提交 `dist/`，以便从 GitHub 安装的用户无需构建脚本即可使用。

## English Overview

**dsh-port-switchboard** is a standalone TypeScript DSH plugin that binds a fixed-by-default local TCP front door (`127.0.0.1:12480` — editable anytime via **Edit port** on the Front door card and remembered across restarts, or reset to default in one click) and routes new connections to any backend target you pick in the **Port switchboard** left-sidebar panel (or via the `port_switchboard` agent tool, including `switch` and `set_front`). Existing TCP connections keep their original target and front-door port until closed; HTTP and WebSocket traffic pass through transparently. It includes quick presets, local listener discovery, target reachability checks, safe front-door migration with automatic fallback on bind failure, per-profile atomic persistence, and owner-only authenticated RPC. Prebuilt `dist/` files are committed, so installing from GitHub (`dsh plugin --profile web add github:4staying/dsh-port-switchboard`) requires no build scripts.

## License

MIT © Zhiming Ye
