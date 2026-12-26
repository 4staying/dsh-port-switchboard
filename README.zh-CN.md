[English](README.md) | 简体中文

# dsh-port-switchboard

**在本机钉住一个 TCP“前门”端口——默认 `127.0.0.1:12480`，也可随时修改——在 DeepSeek Harness 左侧栏一键切换后端服务。**

`dsh-port-switchboard` 是一个 DeepSeek Harness（DSH）插件。你的浏览器书签、脚本、IDE、隧道只认一个固定地址，后端服务再怎么换都不用改配置：

- 早上 → `3000`（前端）
- 下午 → `5173`（Vite）
- 晚上 → `8888`（Jupyter）

所有写死前门地址的地方都不需要动。而如果哪天你自己想换一个顺手的入口端口（比如 `12920`），在面板里点一下就能改，并且**重启后仍然记得**。

> **不上架 npm**：本插件**绝不发布到 npmjs**。请从本地构建的 `bundle/` 目录或 GitHub Release 附件安装。构建产物 **`dist/` 已加入 `.gitignore`，不会上传到 GitHub**。

## 核心特性

- **左侧栏入口 + 原生页面**：通过 DSH 的 `sidebar.panellist` 和 `main` 插槽挂载，自带中英文（「端口路由」/ "Port switchboard"）与原创图标，配色跟随宿主 `--dsw-alias-*` 明暗主题 token。
- **可修改的默认前门（12480）**：点击前门卡片上的 **「修改端口」** 即可把入口改为其他端口（如 `12920`），立即生效并按 profile 持久化记忆；支持一键 **「恢复默认」**。新端口被占用时原前门保持不变。
- **多种快捷切换方式**：
  - 输入框支持端口（`3000`）或地址（`localhost:5173`、`127.0.0.1:8888`、`[::1]:9000`、`http://127.0.0.1:3000`），按 Enter 或点「切换」；
  - 快捷预设（内置 `3000`、`Vite 5173`、`Jupyter 8888`），支持收藏自定义预设、删除可「撤销」、最近切换记录回切；
  - 自动发现本机 TCP 监听端口（进程名、PID、绑定地址），支持筛选搜索与一键「切到这里」。
- **新老连接互不打扰**：每条连接建立时锁定目标与入口端口；切换后老连接继续跑在原目标上直到关闭，并在「活跃连接」列表标注。
- **透明四层 TCP 转发**：HTTP 与 WebSocket（Vite HMR、Jupyter kernel）原样穿透——不终结 TLS、不改写 `Host`/`Location` 头、不依赖外部代理进程，运行产物**零第三方打包依赖**（Host 仅 `node:*`，Client 仅宿主提供的 `react`）。
- **可观测、抗异常**：目标 TCP 可达性徽标、流量与会话统计、运行日志、半关闭传播、防自环保护、启动端口冲突（`EADDRINUSE`）后台自动重试，以及按 profile 原子写入的持久化状态文件。

## 安装方式（不走 npm）

### 环境要求

- DeepSeek Harness `>=0.2.2-rc.5`（已在 `0.3.0-rc.4` 实测验证）。

### 方式一：本地构建后选择 `bundle/` 目录安装（源码安装推荐）

`bundle/dist/` 已被 git 忽略，需先在本地构建一次：

```sh
git clone https://github.com/4staying/dsh-port-switchboard.git
cd dsh-port-switchboard
npm ci
npm run build
```

然后在 DSH 中安装 **`bundle/`** 目录：

- **网页界面**：**插件 → 添加插件** → 选择本地目录 `bundle/`。
- **命令行**（注意 `--profile` 放在 `add` 之前）：

```sh
dsh plugin --profile web add /绝对路径/dsh-port-switchboard/bundle
```

### 方式二：从 GitHub Release 附件安装

当维护者发布 GitHub Release 时（`.github/workflows/release.yml` 自动触发），会将预构建产物（`dsh-port-switchboard-<version>.tgz` 与 `dsh-port-switchboard-bundle.zip`）**只上传到该 GitHub Release 页面——不会发布到 npm**。

- 直接用 CLI 安装 `.tgz`：`dsh plugin --profile web add ./dsh-port-switchboard-<version>.tgz`；或
- 解压 `dsh-port-switchboard-bundle.zip`，在 **插件 → 添加插件** 中选择解压后的目录。

## 日常使用

1. 点击左侧栏 **「端口路由」**，前门自动监听在 `127.0.0.1:12480`（或上次保存的地址）。
2. 在目标输入框输入 `5173` 回车（或点「切换」），或点击预设、或在本地监听端口列表点「切到这里」即可切换新连接的后端。
3. 想修改前门端口本身（例如改为 `12920`），点击前门卡片 **「修改端口」**，输入新端口后点 **「保存」**（若前门当前已停止，按钮为 **「保存并启动」**，会立即启动监听）。

## 注意事项与边界

- **修改前门后的旧端口**：改前门成功后，旧端口会立即停止接受新连接（已有连接继续跑到关闭），写死旧端口的书签/脚本需要改为新地址。
- **目标不可达**：如果目标服务尚未启动（例如首次安装默认指向的 `3000` 没人监听），前门本身仍在监听，但连接会被立即关闭，客户端看到空响应（如 `curl` 退出码 52）。面板会显示「不可达」及解释提示，可一键切换。
- **四层透明的限制**：如果应用返回带内部端口绝对地址的跳转链接，浏览器可能绕过前门；使用相对路径的应用不受影响。
- **安全与隐私**：默认只绑定 `127.0.0.1`；绑定 `0.0.0.0` 会把服务无鉴权暴露到局域网（界面有黄色警告提示）。控制接口使用 DSH 所有者鉴权 RPC。状态读取约每 3 秒对目标做一次本地 TCP 探测；端口发现只读取本机监听表，不向外部发送数据。
- **不做的事**：本插件**不注册任何 Agent 工具**，也**不提供自定义快捷键**（输入框内的 Enter 提交属于标准 HTML 表单原生行为）。

## 开发说明

工具链与架构对齐 [`4staying/dsh-herdr-workbench`](https://github.com/4staying/dsh-herdr-workbench)：**TypeScript + npm + Vite 8（Rolldown / Oxc / LightningCSS）+ Vitest + Prettier**，`src/` 按协议层、后端层、适配器层、前端层、DSH 兼容层严格分层，可安装包放在 `bundle/`。

```sh
npm ci
npm run format
npm run format:check
npm run build
npm run typecheck
npm test
node --check bundle/dist/client.js && node --check bundle/dist/index.js
```

构建产物输出到 `bundle/dist/`（git 忽略，绝不提交）。分层规则、构建细节与开发约定见 [AGENTS.md](AGENTS.md)。

## License

MIT — 见 [LICENSE](LICENSE)。
