window.__ModuleLoader__.load({
  id: "dsh-port-switchboard",
  factory(require) {
    var module = { exports: {} };
    var exports = module.exports;
"use strict";
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/client/index.tsx
var index_exports = {};
__export(index_exports, {
  apply: () => apply,
  inject: () => inject
});
module.exports = __toCommonJS(index_exports);

// src/shared/protocol.ts
var PACKAGE_NAME = "dsh-port-switchboard";
var PANEL_ID = "dsh-port-switchboard";
var RPC_CHANNEL = "/port-switchboard";
var LOCALE_NS = "portSwitchboard";

// src/client/api.ts
var ApiError = class extends Error {
  code;
  details;
  constructor(code, message, details = {}) {
    super(message);
    this.name = "ApiError";
    this.code = code;
    this.details = details;
  }
};
function createApi(connection) {
  const call = async (method, payload = {}, signal) => {
    try {
      const result = await connection.rpc.call(RPC_CHANNEL, method, payload, signal);
      if (!result.ok) {
        throw new ApiError(result.error.code, result.error.message, result.error.details || {});
      }
      return result.value;
    } catch (err) {
      if (err instanceof ApiError) throw err;
      const message = err instanceof Error ? err.message : String(err);
      throw new ApiError("TRANSPORT_ERROR", message);
    }
  };
  return {
    status: (signal) => call("status", {}, signal),
    ports: (force = false, signal) => call("ports", { force }, signal),
    switchTarget: (target, signal) => call("switch", { target }, signal),
    start: (signal) => call("start", {}, signal),
    stop: (signal) => call("stop", {}, signal),
    setFront: (input, signal) => call("setFront", input, signal),
    setAutoStart: (enabled, signal) => call("setAutoStart", { enabled }, signal),
    savePreset: (input, signal) => call("savePreset", input, signal),
    deletePreset: (id, signal) => call("deletePreset", { id }, signal),
    clearLogs: (signal) => call("clearLogs", {}, signal)
  };
}

// src/client/locales.ts
var en = {
  panel: "Port switchboard",
  title: "Port switchboard",
  subtitle: "Default front door 12480 (editable and remembered). Switch new connections to any local service.",
  running: "Listening",
  stopped: "Stopped",
  statusLoading: "Loading\u2026",
  start: "Start front door",
  stop: "Stop front door",
  frontDoorSwitchLabel: "Front door listener toggle",
  frontDoor: "Front door",
  defaultEditable: "Default 12480 \xB7 editable",
  customizedTag: "Custom \xB7 saved",
  editFrontDoor: "Edit port",
  frontHostLabel: "Bind address",
  frontPortLabel: "Port",
  saveAndStart: "Save & start",
  frontEditHint: "Applies immediately and is remembered across restarts. Note: the old port stops accepting NEW connections right away \u2014 update bookmarks/scripts pointing to it; already-established connections keep working until closed.",
  frontSaveSuccessWithOld: "Front door changed to {endpoint} and saved. Old port {old} no longer accepts new connections.",
  frontSaveSuccess: "Front door updated and saved: {endpoint}",
  resetDefaultFront: "Reset to default",
  resetDefaultSuccess: "Restored default front door {endpoint}",
  frontSecurityHint: "Binding 0.0.0.0 or another non-loopback address exposes this front door (and anything behind it) to your local network without authentication. Prefer 127.0.0.1 unless you intentionally want LAN access.",
  nonLoopbackFrontTag: "Exposed to network",
  nonLoopbackTargetHint: "Target is outside loopback \u2014 traffic crosses the network unencrypted.",
  frontDoorCaption: "Point bookmarks, scripts, IDEs and tunnels here. Normally you only switch the target \u2014 the front door stays put.",
  target: "Current target",
  targetCaption: "New TCP connections go here; existing ones keep their original target.",
  targetUnreachableHint: "Front door is listening, but the target has no service yet (default 3000 on a fresh install is normal \u2014 visiting the front door gives an empty reply until a target runs). Switch below.",
  copy: "Copy address",
  copyUrl: "Copy URL",
  copied: "Copied to clipboard",
  copyFailed: "Could not copy to clipboard",
  openBrowser: "Open in browser",
  newConnections: "New connections",
  healthReachable: "Reachable",
  healthUnreachable: "Unreachable",
  healthUnknown: "Checking",
  lastProbe: "Checked at {time}",
  switchLabel: "Switch target",
  targetPlaceholder: "Port or host:port \u2014 e.g. 3000, 5173, 127.0.0.1:8888",
  switchButton: "Switch",
  switchSuccess: "New connections on {front} now route to {target}",
  switchSavedWhileStopped: "Target saved as {target}. Front door is not listening \u2014 turn on the top-right switch (or click Start) for it to take effect.",
  targetAppliedPersistFailed: "Target is active now, but could not be written to the settings file \u2014 it may revert after restart.",
  frontSavedPersistFailed: "Front door is live on {endpoint}, but could not be saved to disk \u2014 it may revert after restart.",
  presets: "Quick targets",
  savePreset: "Save current as preset",
  presetSavedMsg: 'Saved preset "{name}"',
  presetNamePlaceholder: "Preset name (max 24 chars)",
  presetNameLabel: "Preset name",
  save: "Save",
  cancel: "Cancel",
  deletePreset: "Delete preset",
  deletedPresetMsg: 'Deleted preset "{name}"',
  undo: "Undo",
  recent: "Recent",
  statsActive: "Active connections",
  statsPending: "{n} connecting",
  statsSessions: "Total sessions",
  statsFailed: "{n} failed",
  statsUp: "Uploaded",
  statsDown: "Downloaded",
  localPorts: "Local listening ports",
  localPortsDesc: "Click Route here on a row to point the front door at that service immediately.",
  filterPlaceholder: "Filter by port or process\u2026",
  filterClear: "Clear filter",
  refresh: "Rescan",
  scanning: "Scanning\u2026",
  scannedAt: "Scanned at {time}",
  portsTruncated: "Showing the first 300 listeners only. Use the filter box to narrow down ports beyond that.",
  noPorts: "No local TCP listeners found yet.",
  noPortsMatch: "No listening ports match this filter.",
  clearFilter: "Clear filter",
  currentTarget: "Current target",
  frontDoorBadge: "Front door",
  nonLoopbackBadge: "Non-loopback",
  usePort: "Route here",
  hintFrontend: "Frontend",
  hintAngular: "Angular",
  hintVite: "Vite",
  hintBackend: "Backend",
  hintJupyter: "Jupyter",
  hintGradio: "Gradio",
  hintComfyui: "ComfyUI",
  hintOllama: "Ollama",
  hintLmstudio: "LM Studio",
  hintMysql: "MySQL",
  hintPostgres: "Postgres",
  hintRedis: "Redis",
  hintMongodb: "MongoDB",
  connections: "Active connections",
  connectionsDesc: "Sessions stay on their original target and original front-door port until closed. Earlier routes are tagged per row.",
  noConnections: "No active connections. Point a client at {endpoint} to get started.",
  pinnedTag: "Previous target",
  fromOldPortTag: "Via old port {port}",
  activity: "Activity",
  clearLogs: "Clear",
  noLogs: "No activity yet.",
  advanced: "Preferences & logs",
  advancedDesc: "Restore default front door, toggle auto-start, and view activity logs.",
  autoStartLabel: "Start front door with DSH",
  autoStartDesc: "When enabled, the front door opens automatically whenever this profile starts.",
  persistWarningBanner: "Settings are active right now, but saving to the config file failed \u2014 changes may revert after restart. Check disk space and permissions.",
  l4Note: "Transparent TCP forwarding: HTTP, WebSocket (Vite HMR, Jupyter kernels) pass straight through; TLS and Host/Location headers are not rewritten, so absolute URLs pointing at an internal port may bypass the front door. When the target is down, the front door accepts then closes the socket (clients see an empty reply / closed connection).",
  shortcuts: "Shortcuts",
  kbdTarget: "Focus target input",
  kbdFilter: "Filter local ports",
  kbdRefresh: "Rescan local ports",
  kbdEnter: "Switch target when typing",
  kbdEsc: "Close help or open editor / clear and leave filter",
  kbdHelp: "Toggle this shortcut help",
  retry: "Retry",
  dismiss: "Dismiss",
  frontBannerTitle: "Front door not listening",
  autoRetryHint: "Port {port} is momentarily busy (for example an older instance is still releasing it). Retrying in the background every 0.6s \u2014 it will recover automatically.",
  autoRetryExhausted: "Automatic retry stopped because {endpoint} is still occupied. Close the conflicting process or click Edit port to choose another port.",
  errEADDRINUSE: "Address {endpoint} is already in use.",
  errEADDRINUSEKept: "{endpoint} is already in use \u2014 kept front door {kept} unchanged.",
  errStartupRetryFallback: "Front-door port is already in use.",
  keptNote: " (previous front door {kept} unchanged)",
  errEACCES: "Permission denied binding {endpoint}.",
  errEADDRNOTAVAIL: "{endpoint} is not an address on this machine.",
  errSELF_LOOP: "Front-door port and target port cannot be the same ({port}); nothing was changed.",
  errINVALID_PORT: "Invalid port {port}: use an integer between 1 and 65535.",
  errINVALID_ENDPOINT: "Invalid address. Use a port like 3000 or host:port like 127.0.0.1:3000.",
  errINVALID_PRESET_NAME: "Preset name cannot be empty.",
  errTOO_MANY_PRESETS: "Too many presets (max 32). Delete one first.",
  errForbidden: "Owner session required to control the switchboard.",
  errTimeout: "Operation timed out. Check current status and retry.",
  errTransport: "Cannot reach the Switchboard host service: {detail}",
  errGeneric: "Operation failed."
};
var zh = {
  panel: "\u7AEF\u53E3\u8DEF\u7531",
  title: "\u7AEF\u53E3\u8DEF\u7531",
  subtitle: "\u9ED8\u8BA4\u524D\u95E8 12480\uFF08\u53EF\u4FEE\u6539\u5E76\u81EA\u52A8\u8BB0\u5FC6\uFF09\uFF0C\u628A\u65B0\u8FDE\u63A5\u968F\u65F6\u5207\u5230\u4EFB\u610F\u672C\u5730\u670D\u52A1\u3002",
  running: "\u76D1\u542C\u4E2D",
  stopped: "\u5DF2\u505C\u6B62",
  statusLoading: "\u8BFB\u53D6\u4E2D\u2026",
  start: "\u542F\u52A8\u524D\u95E8",
  stop: "\u505C\u6B62\u524D\u95E8",
  frontDoorSwitchLabel: "\u524D\u95E8\u76D1\u542C\u5F00\u5173",
  frontDoor: "\u524D\u95E8",
  defaultEditable: "\u9ED8\u8BA4 12480 \xB7 \u53EF\u4FEE\u6539",
  customizedTag: "\u81EA\u5B9A\u4E49 \xB7 \u5DF2\u8BB0\u5FC6",
  editFrontDoor: "\u4FEE\u6539\u7AEF\u53E3",
  frontHostLabel: "\u7ED1\u5B9A\u5730\u5740",
  frontPortLabel: "\u7AEF\u53E3",
  saveAndStart: "\u4FDD\u5B58\u5E76\u542F\u52A8",
  frontEditHint: "\u4FDD\u5B58\u540E\u7ACB\u5373\u751F\u6548\u5E76\u8BB0\u5FC6\uFF08\u91CD\u542F\u6CBF\u7528\uFF09\u3002\u6CE8\u610F\uFF1A\u65E7\u7AEF\u53E3\u4F1A\u7ACB\u5373\u505C\u6B62\u63A5\u53D7\u65B0\u8FDE\u63A5\uFF0C\u5199\u6B7B\u65E7\u7AEF\u53E3\u7684\u4E66\u7B7E/\u811A\u672C\u9700\u6539\u6210\u65B0\u5730\u5740\uFF1B\u5DF2\u5EFA\u7ACB\u7684\u65E7\u8FDE\u63A5\u4F1A\u4FDD\u6301\u5230\u81EA\u7136\u5173\u95ED\u3002",
  frontSaveSuccessWithOld: "\u524D\u95E8\u5DF2\u6539\u4E3A {endpoint} \u5E76\u4FDD\u5B58\u3002\u65E7\u7AEF\u53E3 {old} \u5DF2\u505C\u6B62\u63A5\u53D7\u65B0\u8FDE\u63A5\uFF0C\u8BF7\u8BB0\u5F97\u66F4\u65B0\u4E66\u7B7E\u6216\u811A\u672C\u3002",
  frontSaveSuccess: "\u524D\u95E8\u5DF2\u66F4\u65B0\u5E76\u4FDD\u5B58\uFF1A{endpoint}",
  resetDefaultFront: "\u6062\u590D\u9ED8\u8BA4",
  resetDefaultSuccess: "\u5DF2\u6062\u590D\u9ED8\u8BA4\u524D\u95E8 {endpoint}",
  frontSecurityHint: "\u7ED1\u5B9A 0.0.0.0 \u6216\u5176\u4ED6\u975E\u56DE\u73AF\u5730\u5740\u4F1A\u628A\u524D\u95E8\uFF08\u4EE5\u53CA\u5B83\u80CC\u540E\u7684\u670D\u52A1\uFF09\u65E0\u9274\u6743\u66B4\u9732\u7ED9\u5C40\u57DF\u7F51\u3002\u9664\u975E\u660E\u786E\u9700\u8981\u5C40\u57DF\u7F51\u8BBF\u95EE\uFF0C\u5EFA\u8BAE\u4FDD\u6301 127.0.0.1\u3002",
  nonLoopbackFrontTag: "\u5BF9\u7F51\u7EDC\u5F00\u653E",
  nonLoopbackTargetHint: "\u76EE\u6807\u4E0D\u5728\u672C\u673A\u56DE\u73AF\u5730\u5740\uFF0C\u8F6C\u53D1\u6D41\u91CF\u5C06\u5728\u7F51\u7EDC\u4E0A\u660E\u6587\u4F20\u8F93\u3002",
  frontDoorCaption: "\u4E66\u7B7E\u3001\u811A\u672C\u3001IDE\u3001\u96A7\u9053\u65E5\u5E38\u8BA4\u8FD9\u4E2A\u5730\u5740\u5373\u53EF\uFF1B\u5E73\u65F6\u53EA\u9700\u5207\u6362\u4E0B\u65B9\u76EE\u6807\uFF0C\u524D\u95E8\u7AEF\u53E3\u4E0D\u7528\u52A8\u3002",
  target: "\u5F53\u524D\u76EE\u6807",
  targetCaption: "\u65B0\u8FDE\u63A5\u8DEF\u7531\u5230\u8FD9\u91CC\uFF1B\u5DF2\u6709\u8FDE\u63A5\u4FDD\u6301\u539F\u76EE\u6807\u4E0D\u65AD\u7EBF\u3002",
  targetUnreachableHint: "\u524D\u95E8\u6B63\u5728\u76D1\u542C\uFF0C\u4F46\u5F53\u524D\u76EE\u6807\u8FD8\u6CA1\u6709\u670D\u52A1\u8FD0\u884C\uFF08\u65B0\u88C5\u9ED8\u8BA4\u6307\u5411 3000 \u5F88\u5E38\u89C1\uFF0C\u6B64\u65F6\u7ECF\u524D\u95E8\u8BBF\u95EE\u4F1A\u8FD4\u56DE\u7A7A\u54CD\u5E94/Empty reply\uFF0C\u5C5E\u6B63\u5E38\u73B0\u8C61\uFF09\u3002\u5728\u4E0B\u65B9\u300C\u672C\u5730\u76D1\u542C\u7AEF\u53E3\u300D\u70B9\u300C\u5207\u5230\u8FD9\u91CC\u300D\u5373\u53EF\u5207\u6362\u3002",
  copy: "\u590D\u5236\u5730\u5740",
  copyUrl: "\u590D\u5236 URL",
  copied: "\u5DF2\u590D\u5236\u5230\u526A\u8D34\u677F",
  copyFailed: "\u590D\u5236\u5931\u8D25\uFF0C\u8BF7\u624B\u52A8\u590D\u5236",
  openBrowser: "\u6D4F\u89C8\u5668\u6253\u5F00",
  newConnections: "\u65B0\u8FDE\u63A5",
  healthReachable: "\u53EF\u8FBE",
  healthUnreachable: "\u4E0D\u53EF\u8FBE",
  healthUnknown: "\u68C0\u6D4B\u4E2D",
  lastProbe: "\u63A2\u6D4B\u4E8E {time}",
  switchLabel: "\u5207\u6362\u76EE\u6807",
  targetPlaceholder: "\u7AEF\u53E3\u53F7\u6216 host:port\uFF0C\u5982 3000\u30015173\u3001127.0.0.1:8888",
  switchButton: "\u5207\u6362",
  switchSuccess: "\u524D\u95E8 {front} \u7684\u65B0\u8FDE\u63A5\u5DF2\u5207\u5230 {target}",
  switchSavedWhileStopped: "\u76EE\u6807\u5DF2\u8BBE\u4E3A {target}\uFF1B\u4F46\u524D\u95E8\u5F53\u524D\u672A\u76D1\u542C\uFF0C\u8BF7\u6253\u5F00\u53F3\u4E0A\u89D2\u300C\u524D\u95E8\u76D1\u542C\u5F00\u5173\u300D\uFF08\u6216\u70B9\u51FB\u300C\u542F\u52A8\u524D\u95E8\u300D\uFF09\u540E\u751F\u6548\u3002",
  targetAppliedPersistFailed: "\u76EE\u6807\u5DF2\u7ACB\u5373\u751F\u6548\uFF0C\u4F46\u5199\u5165\u914D\u7F6E\u6587\u4EF6\u5931\u8D25\u2014\u2014\u91CD\u542F\u540E\u53EF\u80FD\u6062\u590D\u539F\u76EE\u6807\uFF0C\u8BF7\u68C0\u67E5\u78C1\u76D8\u6743\u9650\u3002",
  frontSavedPersistFailed: "\u524D\u95E8\u5DF2\u5728 {endpoint} \u751F\u6548\uFF0C\u4F46\u672A\u80FD\u5199\u5165\u914D\u7F6E\u6587\u4EF6\u2014\u2014\u91CD\u542F\u540E\u53EF\u80FD\u6062\u590D\u539F\u7AEF\u53E3\u3002",
  presets: "\u5FEB\u6377\u76EE\u6807",
  savePreset: "\u6536\u85CF\u5F53\u524D\u76EE\u6807",
  presetSavedMsg: "\u5DF2\u4FDD\u5B58\u9884\u8BBE\u300C{name}\u300D",
  presetNamePlaceholder: "\u9884\u8BBE\u540D\u79F0\uFF08\u6700\u591A 24 \u5B57\uFF09",
  presetNameLabel: "\u9884\u8BBE\u540D\u79F0",
  save: "\u4FDD\u5B58",
  cancel: "\u53D6\u6D88",
  deletePreset: "\u5220\u9664\u9884\u8BBE",
  deletedPresetMsg: "\u5DF2\u5220\u9664\u9884\u8BBE\u300C{name}\u300D",
  undo: "\u64A4\u9500",
  recent: "\u6700\u8FD1\u5207\u6362",
  statsActive: "\u6D3B\u8DC3\u8FDE\u63A5",
  statsPending: "{n} \u4E2A\u6B63\u5728\u8FDE\u63A5",
  statsSessions: "\u7D2F\u8BA1\u4F1A\u8BDD",
  statsFailed: "{n} \u6B21\u8FDE\u63A5\u5931\u8D25",
  statsUp: "\u4E0A\u884C\u6D41\u91CF",
  statsDown: "\u4E0B\u884C\u6D41\u91CF",
  localPorts: "\u672C\u5730\u76D1\u542C\u7AEF\u53E3",
  localPortsDesc: "\u70B9\u51FB\u6BCF\u884C\u53F3\u4FA7\u7684\u300C\u5207\u5230\u8FD9\u91CC\u300D\u6309\u94AE\uFF0C\u7ACB\u5373\u628A\u524D\u95E8\u8DEF\u7531\u5230\u5BF9\u5E94\u670D\u52A1\u3002",
  filterPlaceholder: "\u6309\u7AEF\u53E3\u6216\u8FDB\u7A0B\u540D\u7B5B\u9009\u2026",
  filterClear: "\u6E05\u7A7A\u7B5B\u9009",
  refresh: "\u91CD\u65B0\u626B\u63CF",
  scanning: "\u626B\u63CF\u4E2D\u2026",
  scannedAt: "\u626B\u63CF\u4E8E {time}",
  portsTruncated: "\u76D1\u542C\u7AEF\u53E3\u8F83\u591A\uFF0C\u4EC5\u663E\u793A\u524D 300 \u6761\uFF1B\u8BF7\u7528\u4E0A\u65B9\u7B5B\u9009\u6846\u8F93\u5165\u7AEF\u53E3\u53F7\u6216\u8FDB\u7A0B\u540D\u7F29\u5C0F\u8303\u56F4\u3002",
  noPorts: "\u6682\u672A\u53D1\u73B0\u672C\u5730 TCP \u76D1\u542C\u7AEF\u53E3\u3002",
  noPortsMatch: "\u6CA1\u6709\u7B26\u5408\u5F53\u524D\u7B5B\u9009\u6761\u4EF6\u7684\u76D1\u542C\u7AEF\u53E3\u3002",
  clearFilter: "\u6E05\u7A7A\u7B5B\u9009",
  currentTarget: "\u5F53\u524D\u76EE\u6807",
  frontDoorBadge: "\u524D\u95E8",
  nonLoopbackBadge: "\u975E\u56DE\u73AF",
  usePort: "\u5207\u5230\u8FD9\u91CC",
  hintFrontend: "\u524D\u7AEF",
  hintAngular: "Angular",
  hintVite: "Vite",
  hintBackend: "\u540E\u7AEF",
  hintJupyter: "Jupyter",
  hintGradio: "Gradio",
  hintComfyui: "ComfyUI",
  hintOllama: "Ollama",
  hintLmstudio: "LM Studio",
  hintMysql: "MySQL",
  hintPostgres: "Postgres",
  hintRedis: "Redis",
  hintMongodb: "MongoDB",
  connections: "\u6D3B\u8DC3\u8FDE\u63A5",
  connectionsDesc: "\u6BCF\u6761\u8FDE\u63A5\u4FDD\u6301\u5EFA\u7ACB\u65F6\u7684\u76EE\u6807\u548C\u5165\u53E3\u7AEF\u53E3\u76F4\u5230\u5173\u95ED\uFF1B\u6539\u76EE\u6807\u6216\u6539\u524D\u95E8\u540E\u7684\u65E7\u8FDE\u63A5\u4F1A\u5728\u884C\u5185\u6807\u51FA\u3002",
  noConnections: "\u6682\u65E0\u6D3B\u8DC3\u8FDE\u63A5\u3002\u8BA9\u5BA2\u6237\u7AEF\u8BBF\u95EE {endpoint} \u5373\u53EF\u5F00\u59CB\u4F7F\u7528\u3002",
  pinnedTag: "\u539F\u76EE\u6807",
  fromOldPortTag: "\u6765\u81EA\u65E7\u7AEF\u53E3 {port}",
  activity: "\u8FD0\u884C\u65E5\u5FD7",
  clearLogs: "\u6E05\u7A7A",
  noLogs: "\u6682\u65E0\u65E5\u5FD7\u3002",
  advanced: "\u504F\u597D\u4E0E\u8FD0\u884C\u65E5\u5FD7",
  advancedDesc: "\u6062\u590D\u9ED8\u8BA4\u524D\u95E8\u3001\u81EA\u52A8\u542F\u52A8\u504F\u597D\u4E0E\u8FD0\u884C\u65E5\u5FD7\u3002",
  autoStartLabel: "\u968F DSH \u542F\u52A8\u81EA\u52A8\u5F00\u542F\u524D\u95E8",
  autoStartDesc: "\u5F00\u542F\u540E\uFF0C\u6BCF\u6B21\u5F53\u524D\u914D\u7F6E\u542F\u52A8\u65F6\u90FD\u4F1A\u81EA\u52A8\u76D1\u542C\u524D\u95E8\u7AEF\u53E3\u3002",
  persistWarningBanner: "\u8BBE\u7F6E\u5F53\u524D\u5DF2\u751F\u6548\uFF0C\u4F46\u5199\u5165\u914D\u7F6E\u6587\u4EF6\u5931\u8D25\u2014\u2014\u91CD\u542F\u540E\u53EF\u80FD\u6062\u590D\u539F\u8BBE\u7F6E\u3002\u8BF7\u68C0\u67E5\u78C1\u76D8\u7A7A\u95F4\u4E0E\u76EE\u5F55\u6743\u9650\u3002",
  l4Note: "\u900F\u660E\u56DB\u5C42\u8F6C\u53D1\uFF1AHTTP\u3001WebSocket\uFF08Vite \u70ED\u66F4\u65B0\u3001Jupyter kernel\uFF09\u539F\u6837\u7A7F\u900F\uFF0C\u4E0D\u6539\u5199 Host/Location \u5934\u4E5F\u4E0D\u7EC8\u7ED3 TLS\u3002\u82E5\u5E94\u7528\u8FD4\u56DE\u5E26\u5185\u90E8\u7AEF\u53E3\u7EDD\u5BF9\u5730\u5740\u7684\u8DF3\u8F6C\u94FE\u63A5\uFF0C\u6D4F\u89C8\u5668\u53EF\u80FD\u4F1A\u7ED5\u8FC7\u524D\u95E8\uFF08\u4F7F\u7528\u76F8\u5BF9\u8DEF\u5F84\u7684\u5E94\u7528\u5B8C\u5168\u4E0D\u53D7\u5F71\u54CD\uFF09\u3002\u76EE\u6807\u4E0D\u53EF\u8FBE\u65F6\uFF0C\u524D\u95E8\u4F1A\u63A5\u53D7\u540E\u7ACB\u5373\u5173\u95ED\u8FDE\u63A5\uFF08\u5BA2\u6237\u7AEF\u8868\u73B0\u4E3A\u7A7A\u54CD\u5E94\u6216\u8FDE\u63A5\u88AB\u5173\u95ED\uFF09\u3002",
  shortcuts: "\u5FEB\u6377\u952E",
  kbdTarget: "\u805A\u7126\u76EE\u6807\u8F93\u5165\u6846\u5E76\u5168\u9009",
  kbdFilter: "\u805A\u7126\u7AEF\u53E3\u7B5B\u9009\u6846",
  kbdRefresh: "\u91CD\u65B0\u626B\u63CF\u672C\u5730\u7AEF\u53E3",
  kbdEnter: "\u5728\u76EE\u6807\u6846\u5185\u8F93\u5165\u540E\u76F4\u63A5\u5207\u6362",
  kbdEsc: "\u5173\u95ED\u5E2E\u52A9\u6216\u6253\u5F00\u7684\u7F16\u8F91\u5668 / \u9000\u51FA\u7B5B\u9009\u7126\u70B9",
  kbdHelp: "\u6253\u5F00\u6216\u5173\u95ED\u672C\u5E2E\u52A9",
  retry: "\u91CD\u8BD5",
  dismiss: "\u5173\u95ED",
  frontBannerTitle: "\u524D\u95E8\u672A\u5728\u76D1\u542C",
  autoRetryHint: "\u7AEF\u53E3 {port} \u6682\u65F6\u88AB\u5360\u7528\uFF08\u53EF\u80FD\u662F\u65E7\u5B9E\u4F8B\u6B63\u5728\u91CA\u653E\uFF09\uFF0C\u540E\u53F0\u6BCF 0.6 \u79D2\u81EA\u52A8\u91CD\u8BD5\u7ED1\u5B9A\uFF0C\u901A\u5E38\u4F1A\u81EA\u52A8\u6062\u590D\u3002",
  autoRetryExhausted: "\u7AEF\u53E3 {endpoint} \u6301\u7EED\u88AB\u5360\u7528\uFF0C\u540E\u53F0\u81EA\u52A8\u91CD\u8BD5\u5DF2\u505C\u6B62\u3002\u8BF7\u5173\u95ED\u5360\u7528\u8FDB\u7A0B\uFF0C\u6216\u70B9\u51FB\u300C\u4FEE\u6539\u7AEF\u53E3\u300D\u6362\u4E00\u4E2A\u7AEF\u53E3\u3002",
  errEADDRINUSE: "\u5730\u5740 {endpoint} \u5DF2\u88AB\u5360\u7528\u3002",
  errEADDRINUSEKept: "{endpoint} \u5DF2\u88AB\u5360\u7528\uFF0C\u5DF2\u4FDD\u6301\u539F\u524D\u95E8 {kept} \u4E0D\u53D8\u3002",
  errStartupRetryFallback: "\u524D\u95E8\u7AEF\u53E3\u5DF2\u88AB\u5360\u7528\u3002",
  keptNote: "\uFF08\u539F\u524D\u95E8 {kept} \u672A\u53D8\uFF09",
  errEACCES: "\u6CA1\u6709\u6743\u9650\u7ED1\u5B9A {endpoint}\uFF081024 \u4EE5\u4E0B\u7AEF\u53E3\u901A\u5E38\u9700\u8981\u7BA1\u7406\u5458\u6743\u9650\uFF09\u3002",
  errEADDRNOTAVAIL: "\u672C\u673A\u4E0D\u5B58\u5728\u5730\u5740 {endpoint}\u3002",
  errSELF_LOOP: "\u524D\u95E8\u76D1\u542C\u7AEF\u53E3\u4E0D\u80FD\u4E0E\u5F53\u524D\u76EE\u6807\u7AEF\u53E3\u76F8\u540C\uFF08{port} \u4F1A\u5F62\u6210\u6B7B\u5FAA\u73AF\uFF09\uFF0C\u6B64\u6B21\u4FEE\u6539\u5DF2\u53D6\u6D88\u3002",
  errINVALID_PORT: "\u7AEF\u53E3 {port} \u65E0\u6548\uFF1A\u8BF7\u8F93\u5165 1\u201365535 \u7684\u6574\u6570\u3002",
  errINVALID_ENDPOINT: "\u5730\u5740\u683C\u5F0F\u65E0\u6548\u3002\u8BF7\u8F93\u5165\u7AEF\u53E3\uFF08\u5982 3000\uFF09\u6216 host:port\uFF08\u5982 127.0.0.1:3000\uFF09\u3002",
  errINVALID_PRESET_NAME: "\u9884\u8BBE\u540D\u79F0\u4E0D\u80FD\u4E3A\u7A7A\u3002",
  errTOO_MANY_PRESETS: "\u9884\u8BBE\u6570\u91CF\u5DF2\u8FBE\u4E0A\u9650\uFF0832 \u4E2A\uFF09\uFF0C\u8BF7\u5148\u5220\u9664\u4E0D\u9700\u8981\u7684\u9884\u8BBE\u3002",
  errForbidden: "\u9700\u8981\u6240\u6709\u8005\u6743\u9650\u624D\u80FD\u63A7\u5236\u7AEF\u53E3\u8DEF\u7531\u3002",
  errTimeout: "\u64CD\u4F5C\u8D85\u65F6\uFF0C\u8BF7\u5237\u65B0\u67E5\u770B\u5F53\u524D\u72B6\u6001\u540E\u91CD\u8BD5\u3002",
  errTransport: "\u6682\u65F6\u65E0\u6CD5\u8FDE\u63A5\u7AEF\u53E3\u8DEF\u7531\u540E\u7AEF\u670D\u52A1\uFF1A{detail}",
  errGeneric: "\u64CD\u4F5C\u5931\u8D25\u3002"
};

// src/client/icons.tsx
var import_react = require("react");
function svg(size, strokeWidth, className, ...children) {
  return (0, import_react.createElement)("svg", {
    width: size,
    height: size,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth,
    strokeLinecap: "round",
    strokeLinejoin: "round",
    "aria-hidden": true,
    focusable: false,
    className
  }, ...children);
}
function PanelIcon({ size }) {
  const s = size ?? 18;
  return svg(
    s,
    1.8,
    void 0,
    (0, import_react.createElement)("path", { key: "trunk", d: "M3 12h4.5" }),
    (0, import_react.createElement)("path", { key: "top", d: "M7.5 12C10.5 12 11.5 5.5 16 5.5h2" }),
    (0, import_react.createElement)("path", { key: "mid", d: "M7.5 12H18" }),
    (0, import_react.createElement)("path", { key: "bot", d: "M7.5 12c3 0 4 6.5 8.5 6.5h2" }),
    (0, import_react.createElement)("circle", { key: "c1", cx: "19.5", cy: "5.5", r: "2.1", fill: "currentColor", stroke: "none" }),
    (0, import_react.createElement)("circle", { key: "c2", cx: "19.5", cy: "18.5", r: "2.1", fill: "currentColor", stroke: "none" }),
    (0, import_react.createElement)("circle", { key: "c3", cx: "19.5", cy: "12", r: "2.6", fill: "currentColor" })
  );
}
function IconCopy({ size = 14 }) {
  return svg(
    size,
    1.8,
    void 0,
    (0, import_react.createElement)("rect", { key: "r", x: "9", y: "9", width: "11", height: "11", rx: "2" }),
    (0, import_react.createElement)("path", { key: "p", d: "M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" })
  );
}
function IconRefresh({ size = 14 }) {
  return svg(
    size,
    1.8,
    void 0,
    (0, import_react.createElement)("path", { key: "a", d: "M21 12a9 9 0 1 1-2.64-6.36" }),
    (0, import_react.createElement)("path", { key: "b", d: "M21 3v6h-6" })
  );
}
function IconExternal({ size = 14 }) {
  return svg(
    size,
    1.8,
    void 0,
    (0, import_react.createElement)("path", { key: "a", d: "M14 4h6v6" }),
    (0, import_react.createElement)("path", { key: "b", d: "M20 4 11 13" }),
    (0, import_react.createElement)("path", { key: "c", d: "M19 13v6a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h6" })
  );
}
function IconChevron({ size = 14, open = false }) {
  return svg(size, 1.8, void 0, (0, import_react.createElement)("path", { key: "p", d: open ? "m6 15 6-6 6 6" : "m6 9 6 6 6-6" }));
}
function IconX({ size = 12 }) {
  return svg(
    size,
    2,
    void 0,
    (0, import_react.createElement)("path", { key: "a", d: "M18 6 6 18" }),
    (0, import_react.createElement)("path", { key: "b", d: "m6 6 12 12" })
  );
}
function IconEdit({ size = 13 }) {
  return svg(
    size,
    1.8,
    void 0,
    (0, import_react.createElement)("path", { key: "p", d: "M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" })
  );
}

// src/client/page.tsx
var import_react2 = require("react");

// src/client/clipboard.ts
async function writeClipboard(text) {
  try {
    if (typeof navigator.clipboard?.writeText === "function") {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
  }
  const focused = document.activeElement;
  const el = document.createElement("textarea");
  el.value = text;
  el.setAttribute("readonly", "");
  el.style.position = "fixed";
  el.style.left = "-9999px";
  el.style.top = "0";
  try {
    document.body.appendChild(el);
    el.select();
    return typeof document.execCommand === "function" ? document.execCommand("copy") : false;
  } catch {
    return false;
  } finally {
    el.remove();
    if (focused instanceof HTMLElement) {
      try {
        focused.focus({ preventScroll: true });
      } catch {
      }
    }
  }
}

// src/client/format.ts
function formatEndpoint(host, port) {
  return host.includes(":") && !host.startsWith("[") ? `[${host}]:${port}` : `${host}:${port}`;
}
function frontBrowserUrl(host, port) {
  const mapped = host === "0.0.0.0" || host === "*" ? "127.0.0.1" : host === "::" ? "::1" : host;
  return `http://${formatEndpoint(mapped, port)}/`;
}
function isLoopbackHost(host) {
  const h2 = host.trim().toLowerCase();
  return h2 === "localhost" || h2 === "::1" || h2.startsWith("127.");
}
function canonicalHost(host) {
  return isLoopbackHost(host) ? "127.0.0.1" : host.trim().toLowerCase();
}
function sameEndpoint(a, b) {
  return a.port === b.port && canonicalHost(a.host) === canonicalHost(b.host);
}
function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  if (bytes < 1024) return `${Math.floor(bytes)} B`;
  const units = ["KB", "MB", "GB", "TB"];
  let value = bytes / 1024;
  let idx = 0;
  while (value >= 1024 && idx < units.length - 1) {
    value /= 1024;
    idx++;
  }
  return `${value >= 100 ? value.toFixed(0) : value.toFixed(1)} ${units[idx]}`;
}
function formatDuration(ms) {
  const totalSeconds = Math.max(0, Math.floor(ms / 1e3));
  if (totalSeconds < 60) return `${totalSeconds}s`;
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  if (minutes < 60) return seconds ? `${minutes}m ${seconds}s` : `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  const remMinutes = minutes % 60;
  return `${hours}h ${remMinutes}m`;
}
function formatClock(ts) {
  const d = new Date(ts);
  const pad = (n) => String(n).padStart(2, "0");
  return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}
var HINT_KEYS = {
  frontend: "hintFrontend",
  angular: "hintAngular",
  vite: "hintVite",
  backend: "hintBackend",
  jupyter: "hintJupyter",
  gradio: "hintGradio",
  comfyui: "hintComfyui",
  ollama: "hintOllama",
  lmstudio: "hintLmstudio",
  mysql: "hintMysql",
  postgres: "hintPostgres",
  redis: "hintRedis",
  mongodb: "hintMongodb"
};
function hintKey(hint) {
  return hint && HINT_KEYS[hint] ? HINT_KEYS[hint] : null;
}
function describeError(error, t) {
  const err = error instanceof ApiError ? error : new ApiError(
    error?.code || "UNKNOWN",
    error instanceof Error ? error.message : String(error),
    error?.details || {}
  );
  const details = err.details || {};
  const str = (key, fallback = "") => typeof details[key] === "string" ? details[key] : fallback;
  const keptSuffix = details.keptEndpoint ? t("keptNote", { kept: str("keptEndpoint") }) : "";
  switch (err.code) {
    case "EADDRINUSE": {
      const ep = str("endpoint", "");
      if (details.keptEndpoint) return t("errEADDRINUSEKept", { endpoint: ep, kept: str("keptEndpoint") });
      if (ep) return t("errEADDRINUSE", { endpoint: ep });
      return t("errStartupRetryFallback");
    }
    case "EACCES":
      return t("errEACCES", { endpoint: str("endpoint", err.message) }) + keptSuffix;
    case "EADDRNOTAVAIL":
      return t("errEADDRNOTAVAIL", { endpoint: str("endpoint", err.message) }) + keptSuffix;
    case "SELF_LOOP":
      return t("errSELF_LOOP", { port: String(details.port ?? "") });
    case "INVALID_PORT":
      return t("errINVALID_PORT", { port: str("port") });
    case "INVALID_HOST":
    case "INVALID_ENDPOINT":
      return t("errINVALID_ENDPOINT");
    case "INVALID_PRESET_NAME":
      return t("errINVALID_PRESET_NAME");
    case "TOO_MANY_PRESETS":
      return t("errTOO_MANY_PRESETS");
    case "port-switchboard/forbidden":
      return t("errForbidden");
    case "TIMEOUT":
      return t("errTimeout");
    case "TRANSPORT_ERROR":
      if (/abort|timeout/i.test(err.message)) return t("errTimeout");
      return t("errTransport", { detail: err.message });
    default:
      if (err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError")) return t("errTimeout");
      return err.message || t("errGeneric");
  }
}

// src/client/page.tsx
var import_jsx_runtime = require("react/jsx-runtime");
function Switch({ checked, onChange, label, disabled, title }) {
  return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
    "button",
    {
      type: "button",
      role: "switch",
      "aria-checked": checked,
      "aria-label": label,
      title: title ?? label,
      disabled,
      className: "psb-switch",
      onClick: () => onChange(!checked),
      children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "psb-switch-thumb" })
    }
  );
}
function focusEl(el) {
  try {
    el?.focus({ preventScroll: true });
  } catch {
  }
}
function SwitchboardPage(props) {
  const { api, isActive } = props;
  const t = props.t;
  const [status, setStatus] = (0, import_react2.useState)(null);
  const [statusError, setStatusError] = (0, import_react2.useState)(null);
  const [dismissedErrKey, setDismissedErrKey] = (0, import_react2.useState)(null);
  const [ports, setPorts] = (0, import_react2.useState)(null);
  const [portsError, setPortsError] = (0, import_react2.useState)(null);
  const [portsLoading, setPortsLoading] = (0, import_react2.useState)(false);
  const [filter, setFilter] = (0, import_react2.useState)("");
  const [targetDraft, setTargetDraft] = (0, import_react2.useState)("");
  const [busy, setBusy] = (0, import_react2.useState)(false);
  const [toast, setToast] = (0, import_react2.useState)(null);
  const [helpOpen, setHelpOpen] = (0, import_react2.useState)(false);
  const [advancedOpen, setAdvancedOpen] = (0, import_react2.useState)(false);
  const [frontEditorOpen, setFrontEditorOpen] = (0, import_react2.useState)(false);
  const [frontEditorError, setFrontEditorError] = (0, import_react2.useState)(null);
  const [presetFormOpen, setPresetFormOpen] = (0, import_react2.useState)(false);
  const [presetName, setPresetName] = (0, import_react2.useState)("");
  const [frontHostDraft, setFrontHostDraft] = (0, import_react2.useState)("");
  const [frontPortDraft, setFrontPortDraft] = (0, import_react2.useState)("");
  const [frontTouched, setFrontTouched] = (0, import_react2.useState)(false);
  const targetInputRef = (0, import_react2.useRef)(null);
  const filterInputRef = (0, import_react2.useRef)(null);
  const frontPortRef = (0, import_react2.useRef)(null);
  const frontEditBtnRef = (0, import_react2.useRef)(null);
  const presetBtnRef = (0, import_react2.useRef)(null);
  const mountedRef = (0, import_react2.useRef)(true);
  const busyRef = (0, import_react2.useRef)(false);
  const lastMutationDoneAtRef = (0, import_react2.useRef)(0);
  const toastTimerRef = (0, import_react2.useRef)(null);
  const statusRef = (0, import_react2.useRef)(null);
  const portsLoadingRef = (0, import_react2.useRef)(false);
  const statusSeqRef = (0, import_react2.useRef)(0);
  const lastAppliedSeqRef = (0, import_react2.useRef)(0);
  statusRef.current = status;
  portsLoadingRef.current = portsLoading;
  const showToast = (0, import_react2.useCallback)((next, durationMs = 3600) => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast(next);
    const timeout = next.action ? 7e3 : next.kind === "error" ? 1e4 : durationMs;
    toastTimerRef.current = setTimeout(() => {
      if (mountedRef.current) setToast(null);
    }, timeout);
  }, []);
  const applyStatusIfFresh = (0, import_react2.useCallback)((seq, next) => {
    if (seq < lastAppliedSeqRef.current) return;
    lastAppliedSeqRef.current = seq;
    setStatus(next);
    setStatusError(null);
  }, []);
  (0, import_react2.useEffect)(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);
  (0, import_react2.useEffect)(() => {
    if (!status || frontTouched || frontEditorOpen) return;
    setFrontHostDraft(status.front.host);
    setFrontPortDraft(String(status.front.configuredPort));
  }, [status, frontTouched, frontEditorOpen]);
  (0, import_react2.useEffect)(() => {
    if (!frontEditorOpen) return void 0;
    const timer = setTimeout(() => {
      frontPortRef.current?.focus();
      frontPortRef.current?.select();
    }, 0);
    return () => clearTimeout(timer);
  }, [frontEditorOpen]);
  (0, import_react2.useEffect)(() => {
    let disposed = false;
    let inFlight = false;
    const tick = async (force = false) => {
      if (disposed || inFlight || document.hidden || !isActive()) return;
      if (busyRef.current && !force) return;
      inFlight = true;
      const seq = ++statusSeqRef.current;
      const startedAt = Date.now();
      try {
        const next = await api.status();
        if (!disposed && startedAt >= lastMutationDoneAtRef.current && (!busyRef.current || force)) {
          applyStatusIfFresh(seq, next);
        }
      } catch (err) {
        if (!disposed) setStatusError(describeError(err, t));
      } finally {
        inFlight = false;
      }
    };
    void tick(true);
    const timer = setInterval(() => {
      void tick(false);
    }, 1e3);
    const onVisibility = () => {
      if (!document.hidden) void tick(true);
    };
    document.addEventListener("visibilitychange", onVisibility);
    const unsubActive = props.subscribeActive?.(() => {
      void tick(true);
    });
    return () => {
      disposed = true;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibility);
      unsubActive?.();
    };
  }, [api, applyStatusIfFresh, isActive, props.subscribeActive, t]);
  const loadPorts = (0, import_react2.useCallback)(async (force = false) => {
    if (portsLoadingRef.current) return;
    portsLoadingRef.current = true;
    setPortsLoading(true);
    try {
      const result = await api.ports(force);
      if (!mountedRef.current) return;
      setPorts(result);
      setPortsError(null);
    } catch (err) {
      if (mountedRef.current) setPortsError(describeError(err, t));
    } finally {
      portsLoadingRef.current = false;
      if (mountedRef.current) setPortsLoading(false);
    }
  }, [api, t]);
  (0, import_react2.useEffect)(() => {
    void loadPorts(false);
  }, [loadPorts]);
  const refreshStatusQuiet = (0, import_react2.useCallback)(async (signal) => {
    const seq = ++statusSeqRef.current;
    try {
      const next = await api.status(signal);
      if (mountedRef.current) {
        applyStatusIfFresh(seq, next);
      }
    } catch {
    }
  }, [api, applyStatusIfFresh]);
  const runMutation = (0, import_react2.useCallback)(async (fn, opts) => {
    if (busyRef.current) return null;
    const prev = statusRef.current;
    statusSeqRef.current += 1;
    busyRef.current = true;
    setBusy(true);
    setFrontEditorError(null);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast(null);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12e3);
    try {
      const next = await fn(controller.signal);
      if (!mountedRef.current) return next;
      applyStatusIfFresh(statusSeqRef.current, next);
      const lastErr = opts?.checkLastError && next.lastError ? next.lastError : null;
      if (lastErr) {
        const msg = describeError(lastErr, t);
        if (opts?.inlineTarget === "front" && frontEditorOpen && !next.startupRetrying) {
          setFrontEditorError(msg);
        } else if (!next.startupRetrying) {
          showToast({ kind: "error", text: msg });
        } else if (opts?.inlineTarget === "front") {
          opts.onSuccess?.(next);
        }
      } else {
        if (next.warningCode === "PERSIST_FAILED") {
          const text = opts?.formatResult?.(next, prev);
          showToast({ kind: "error", text: text?.text ?? t("persistWarningBanner") }, 7e3);
        } else {
          const feedback = opts?.formatResult?.(next, prev);
          if (feedback) showToast({ kind: feedback.kind, text: feedback.text });
        }
        opts?.onSuccess?.(next);
      }
      api.ports(false).then((res) => {
        if (mountedRef.current) setPorts(res);
      }).catch(() => {
      });
      return next;
    } catch (err) {
      if (mountedRef.current) {
        const msg = controller.signal.aborted ? t("errTimeout") : describeError(err, t);
        if (opts?.inlineTarget === "front") setFrontEditorError(msg);
        else showToast({ kind: "error", text: msg }, 6500);
        void refreshStatusQuiet();
      }
      return null;
    } finally {
      clearTimeout(timer);
      if (mountedRef.current) {
        lastMutationDoneAtRef.current = Date.now();
        busyRef.current = false;
        setBusy(false);
      }
    }
  }, [api, applyStatusIfFresh, frontEditorOpen, refreshStatusQuiet, showToast, t]);
  const doSwitch = (0, import_react2.useCallback)(async (raw) => {
    const value = raw.trim();
    if (!value) {
      targetInputRef.current?.focus();
      targetInputRef.current?.select();
      return;
    }
    await runMutation(
      (signal) => api.switchTarget(value, signal),
      {
        checkLastError: false,
        formatResult: (next) => {
          if (next.warningCode === "PERSIST_FAILED") {
            return { kind: "error", text: t("targetAppliedPersistFailed") };
          }
          if (!next.running) {
            return { kind: "info", text: t("switchSavedWhileStopped", { target: next.target.endpoint }) };
          }
          return {
            kind: "success",
            text: t("switchSuccess", { front: next.front.endpoint, target: next.target.endpoint })
          };
        },
        onSuccess: () => setTargetDraft((cur) => cur.trim() === value ? "" : cur)
      }
    );
  }, [api, runMutation, t]);
  const closeFrontEditor = (0, import_react2.useCallback)((restoreFocus = true) => {
    setFrontEditorOpen(false);
    setFrontEditorError(null);
    setFrontTouched(false);
    if (restoreFocus) focusEl(frontEditBtnRef.current);
  }, []);
  const closePresetForm = (0, import_react2.useCallback)((restoreFocus = true) => {
    setPresetFormOpen(false);
    setPresetName("");
    if (restoreFocus) focusEl(presetBtnRef.current);
  }, []);
  (0, import_react2.useEffect)(() => {
    const onKeyDown = (e) => {
      if (!isActive() || document.hidden || e.defaultPrevented || e.isComposing || e.keyCode === 229) return;
      const el = e.target;
      if (el?.closest?.('[role="dialog"], [role="menu"]')) return;
      if (e.key === "Escape") {
        if (helpOpen) {
          setHelpOpen(false);
          focusEl(el);
          return;
        }
        if (frontEditorOpen) {
          closeFrontEditor(true);
          return;
        }
        if (presetFormOpen) {
          closePresetForm(true);
          return;
        }
        const active = document.activeElement;
        if (active === filterInputRef.current) {
          setFilter("");
          active.blur();
          return;
        }
        if (active === targetInputRef.current) {
          active.blur();
          return;
        }
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
      if (document.querySelector('[aria-modal="true"]')) return;
      if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || el.isContentEditable)) return;
      const inForm = frontEditorOpen || presetFormOpen;
      const key = e.key.toLowerCase();
      if (key === "t" && !inForm) {
        e.preventDefault();
        targetInputRef.current?.focus();
        targetInputRef.current?.select();
      } else if (key === "/" && !inForm) {
        e.preventDefault();
        filterInputRef.current?.focus();
        filterInputRef.current?.select();
      } else if (key === "r" && !inForm && !portsLoadingRef.current) {
        e.preventDefault();
        void loadPorts(true);
      } else if (e.key === "?" && !inForm) {
        e.preventDefault();
        setHelpOpen((v) => !v);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [closeFrontEditor, closePresetForm, frontEditorOpen, helpOpen, isActive, loadPorts, presetFormOpen]);
  const filteredListeners = (0, import_react2.useMemo)(() => {
    const list = ports?.items ?? [];
    const q = filter.trim().toLowerCase();
    if (!q) return list;
    return list.filter((l) => {
      const hk = hintKey(l.hint);
      const hintText = hk ? t(hk).toLowerCase() : "";
      return String(l.port).includes(q) || l.process.toLowerCase().includes(q) || l.host.toLowerCase().includes(q) || hintText.includes(q);
    });
  }, [ports, filter, t]);
  const onCopy = async (text) => {
    const ok = await writeClipboard(text);
    showToast(ok ? { kind: "success", text: t("copied") } : { kind: "error", text: t("copyFailed") });
  };
  const submitFrontEdit = (override) => {
    const isReset = Boolean(override);
    const host = override ? override.host : frontHostDraft.trim();
    const rawPort = override ? String(override.port) : frontPortDraft.trim();
    const portNum = override ? override.port : Number(rawPort);
    if (!/^\d+$/.test(rawPort) || !Number.isInteger(portNum) || portNum < 1 || portNum > 65535) {
      setFrontEditorError(t("errINVALID_PORT", { port: rawPort }));
      focusEl(frontPortRef.current);
      return;
    }
    if (!host) {
      setFrontEditorError(t("errINVALID_ENDPOINT"));
      return;
    }
    const wasRunning = Boolean(statusRef.current?.running);
    void runMutation(
      async (signal) => {
        const saved = await api.setFront({ host, port: portNum }, signal);
        if (!wasRunning || !saved.running) {
          return api.start(signal);
        }
        return saved;
      },
      {
        checkLastError: true,
        inlineTarget: "front",
        formatResult: (next, prev) => {
          if (next.warningCode === "PERSIST_FAILED") {
            return { kind: "error", text: t("frontSavedPersistFailed", { endpoint: next.front.endpoint }) };
          }
          if (next.lastError && !next.startupRetrying) {
            return null;
          }
          if (isReset) {
            return { kind: "success", text: t("resetDefaultSuccess", { endpoint: next.front.endpoint }) };
          }
          const oldEp = prev?.front.endpoint;
          if (oldEp && oldEp !== next.front.endpoint) {
            return { kind: "info", text: t("frontSaveSuccessWithOld", { endpoint: next.front.endpoint, old: oldEp }) };
          }
          return { kind: "success", text: t("frontSaveSuccess", { endpoint: next.front.endpoint }) };
        },
        onSuccess: (next) => {
          setFrontTouched(false);
          setFrontHostDraft(next.front.host);
          setFrontPortDraft(String(next.front.configuredPort));
          closeFrontEditor(true);
        }
      }
    );
  };
  const onApplyFront = (e, override) => {
    e.preventDefault();
    submitFrontEdit(override);
  };
  const onSavePreset = (e) => {
    e.preventDefault();
    const name = presetName.trim();
    if (!status || !name || busyRef.current) return;
    const targetStr = formatEndpoint(status.target.host, status.target.port);
    void runMutation(
      (signal) => api.savePreset({ name, target: targetStr }, signal),
      {
        checkLastError: false,
        formatResult: () => ({ kind: "success", text: t("presetSavedMsg", { name }) }),
        onSuccess: () => closePresetForm(true)
      }
    );
  };
  const onDeletePreset = (preset) => {
    void runMutation(
      (signal) => api.deletePreset(preset.id, signal),
      {
        checkLastError: false,
        onSuccess: () => {
          showToast({
            kind: "info",
            text: t("deletedPresetMsg", { name: preset.name }),
            action: {
              label: t("undo"),
              onClick: () => {
                void runMutation(
                  (signal) => api.savePreset({
                    id: preset.id,
                    name: preset.name,
                    target: formatEndpoint(preset.host, preset.port)
                  }, signal),
                  { checkLastError: false }
                );
              }
            }
          });
        }
      }
    );
  };
  const healthTag = !status || !status.running ? null : status.target.health === "reachable" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "psb-tag psb-tag-success", children: t("healthReachable") }) : status.target.health === "unreachable" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "psb-tag psb-tag-warning", children: t("healthUnreachable") }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "psb-tag psb-tag-neutral", children: t("healthUnknown") });
  const browserUrl = status ? frontBrowserUrl(status.front.host, status.front.port) : "http://127.0.0.1:12480/";
  const isDefaultFront = Boolean(status && status.front.host === "127.0.0.1" && status.front.configuredPort === 12480);
  const draftFrontNonLoopback = !isLoopbackHost(frontHostDraft);
  return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "psb-page", children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "psb-container", children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "psb-head", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "psb-head-left", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h1", { className: "psb-title", children: t("title") }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { className: "psb-subtitle", children: t("subtitle") })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "psb-head-actions", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(
          "button",
          {
            type: "button",
            className: "psb-btn psb-btn-sm psb-btn-outline",
            onClick: () => setHelpOpen((v) => !v),
            "aria-expanded": helpOpen,
            "aria-controls": "psb-shortcut-help",
            children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "psb-kbd", "aria-hidden": "true", children: "?" }),
              t("shortcuts")
            ]
          }
        ),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "psb-status-toggle", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: `psb-dot ${status?.running ? "psb-dot-ok" : "psb-dot-idle"}`, "aria-hidden": "true" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { "aria-hidden": "true", children: !status ? t("statusLoading") : status.running ? t("running") : t("stopped") }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
            Switch,
            {
              checked: Boolean(status?.running),
              disabled: busy || !status,
              label: t("frontDoorSwitchLabel"),
              title: status?.running ? t("stop") : t("start"),
              onChange: (next) => {
                void runMutation(
                  (signal) => next ? api.start(signal) : api.stop(signal),
                  {
                    checkLastError: next,
                    formatResult: next ? (s) => s.running ? { kind: "success", text: `${t("running")} \xB7 ${s.front.endpoint}` } : null : () => ({ kind: "info", text: t("stopped") })
                  }
                );
              }
            }
          )
        ] }),
        !status ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
          "button",
          {
            type: "button",
            className: "psb-btn psb-btn-sm psb-btn-primary",
            disabled: true,
            children: t("statusLoading")
          }
        ) : !status.running && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
          "button",
          {
            type: "button",
            className: "psb-btn psb-btn-sm psb-btn-primary",
            disabled: busy,
            onClick: () => void runMutation((signal) => api.start(signal), {
              checkLastError: true,
              formatResult: (s) => s.running ? { kind: "success", text: `${t("running")} \xB7 ${s.front.endpoint}` } : null
            }),
            children: t("start")
          }
        )
      ] })
    ] }),
    helpOpen && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "psb-card", role: "region", "aria-label": t("shortcuts"), id: "psb-shortcut-help", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "psb-card-head", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", { className: "psb-card-title", children: t("shortcuts") }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "psb-btn psb-btn-sm psb-btn-ghost", onClick: () => setHelpOpen(false), children: t("dismiss") })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "psb-kbd-grid", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "psb-kbd-item", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "psb-kbd", children: "t" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: t("kbdTarget") })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "psb-kbd-item", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "psb-kbd", children: "/" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: t("kbdFilter") })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "psb-kbd-item", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "psb-kbd", children: "r" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: t("kbdRefresh") })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "psb-kbd-item", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "psb-kbd", children: "Enter" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: t("kbdEnter") })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "psb-kbd-item", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "psb-kbd", children: "Esc" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: t("kbdEsc") })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "psb-kbd-item", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "psb-kbd", children: "?" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: t("kbdHelp") })
        ] })
      ] })
    ] }),
    statusError && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "psb-banner psb-banner-error", role: "alert", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "psb-banner-text", children: statusError }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "psb-banner-actions", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "psb-btn psb-btn-sm psb-btn-outline", onClick: () => void refreshStatusQuiet(), children: t("retry") }) })
    ] }),
    (() => {
      const errKey = status?.lastError ? `${status.lastError.code}:${status.lastError.message}` : null;
      if (!status?.lastError || status.running || errKey && errKey === dismissedErrKey) return null;
      return status.startupRetrying ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "psb-banner psb-banner-warn", role: "status", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "psb-banner-text", children: t("autoRetryHint", { port: status.front.configuredPort }) }) }) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "psb-banner psb-banner-error", role: "alert", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "psb-banner-text", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: t("frontBannerTitle") }),
          " \u2014 ",
          describeError(status.lastError, t),
          status.lastError.code === "EADDRINUSE" && ` ${t("autoRetryExhausted", { endpoint: formatEndpoint(status.front.host, status.front.configuredPort) })}`
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "psb-banner-actions", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
            "button",
            {
              type: "button",
              className: "psb-btn psb-btn-sm psb-btn-outline",
              disabled: busy,
              onClick: () => void runMutation((signal) => api.start(signal), {
                checkLastError: true,
                formatResult: (s) => s.running ? { kind: "success", text: `${t("running")} \xB7 ${s.front.endpoint}` } : null
              }),
              children: t("retry")
            }
          ),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
            "button",
            {
              type: "button",
              className: "psb-icon-btn",
              "aria-label": t("dismiss"),
              title: t("dismiss"),
              onClick: () => {
                if (errKey) setDismissedErrKey(errKey);
              },
              children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(IconX, { size: 13 })
            }
          )
        ] })
      ] });
    })(),
    status?.warning && status.warningCode !== "PERSIST_FAILED" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "psb-banner psb-banner-warn", role: "status", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "psb-banner-text", children: status.warning }) }),
    status?.warning && status.warningCode === "PERSIST_FAILED" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "psb-banner psb-banner-warn", role: "status", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "psb-banner-text", children: t("persistWarningBanner") }) }),
    status && !isLoopbackHost(status.front.host) && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "psb-banner psb-banner-warn", role: "status", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "psb-banner-text", children: t("frontSecurityHint") }) }),
    toast && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: `psb-banner psb-toast-banner ${toast.kind === "error" ? "psb-banner-error" : toast.kind === "success" ? "psb-banner-success" : "psb-banner-info"}`, role: toast.kind === "error" ? "alert" : "status", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "psb-banner-text", children: toast.text }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "psb-banner-actions", children: [
        toast.action && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "psb-btn psb-btn-sm psb-btn-primary", onClick: () => {
          const fn = toast.action?.onClick;
          setToast(null);
          fn?.();
        }, children: toast.action.label }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "psb-icon-btn", "aria-label": t("dismiss"), onClick: () => setToast(null), children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(IconX, { size: 13 }) })
      ] })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", { className: "psb-card", "aria-label": t("title"), children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "psb-flow", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "psb-node", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "psb-node-label", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: t("frontDoor") }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { style: { display: "inline-flex", gap: 6, alignItems: "center" }, children: [
              !status && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "psb-tag psb-tag-outline", children: t("statusLoading") }),
              status && !status.running && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "psb-tag psb-tag-outline", children: t("stopped") }),
              status && !isLoopbackHost(status.front.host) && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "psb-tag psb-tag-warning", children: t("nonLoopbackFrontTag") }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "psb-tag psb-tag-info", children: isDefaultFront ? t("defaultEditable") : t("customizedTag") })
            ] })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "psb-node-addr psb-mono", children: status?.front.endpoint ?? "\u2014" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "psb-node-sub", children: t("frontDoorCaption") }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "psb-node-actions", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(
              "button",
              {
                ref: frontEditBtnRef,
                type: "button",
                className: "psb-btn psb-btn-sm psb-btn-outline",
                "aria-expanded": frontEditorOpen,
                "aria-controls": "psb-front-editor",
                onClick: () => {
                  if (frontEditorOpen) {
                    closeFrontEditor(true);
                  } else {
                    setFrontHostDraft(status?.front.host ?? "127.0.0.1");
                    setFrontPortDraft(String(status?.front.configuredPort ?? 12480));
                    setFrontTouched(false);
                    setFrontEditorError(null);
                    setFrontEditorOpen(true);
                  }
                },
                children: [
                  /* @__PURE__ */ (0, import_jsx_runtime.jsx)(IconEdit, { size: 13 }),
                  t("editFrontDoor")
                ]
              }
            ),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", { type: "button", className: "psb-btn psb-btn-sm psb-btn-ghost", disabled: !status, onClick: () => {
              if (status) void onCopy(status.front.endpoint);
            }, children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)(IconCopy, { size: 13 }),
              t("copy")
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", { type: "button", className: "psb-btn psb-btn-sm psb-btn-ghost", disabled: !status, onClick: () => void onCopy(browserUrl), children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)(IconCopy, { size: 13 }),
              t("copyUrl")
            ] }),
            status?.running ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("a", { className: "psb-btn psb-btn-sm psb-btn-ghost", href: browserUrl, target: "_blank", rel: "noopener noreferrer", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)(IconExternal, { size: 13 }),
              t("openBrowser")
            ] }) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", { type: "button", className: "psb-btn psb-btn-sm psb-btn-ghost", disabled: true, title: t("stopped"), children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)(IconExternal, { size: 13 }),
              t("openBrowser")
            ] })
          ] })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "psb-flow-arrow", "aria-hidden": "true", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "psb-flow-arrow-label", children: t("newConnections") }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("svg", { width: "28", height: "24", viewBox: "0 0 28 24", fill: "none", stroke: "currentColor", strokeWidth: "1.8", strokeLinecap: "round", strokeLinejoin: "round", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M3 12h20M17 6l6 6-6 6" }) })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "psb-node psb-node-target", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "psb-node-label", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: t("target") }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { style: { display: "inline-flex", gap: 6, alignItems: "center" }, children: [
              status && status.target.checkedAt > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { style: { fontWeight: 400, color: "var(--dsw-alias-label-caption)" }, children: t("lastProbe", { time: formatClock(status.target.checkedAt) }) }),
              healthTag
            ] })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "psb-node-addr psb-mono", children: status?.target.endpoint ?? "\u2014" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "psb-node-sub", children: t("targetCaption") }),
          status && !isLoopbackHost(status.target.host) && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "psb-node-sub", children: t("nonLoopbackTargetHint") }),
          status?.running && status.target.health === "unreachable" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "psb-node-sub", children: t("targetUnreachableHint") })
        ] })
      ] }),
      frontEditorOpen && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("form", { id: "psb-front-editor", onSubmit: (e) => onApplyFront(e), className: "psb-section-row", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "psb-front-form", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "psb-field", style: { flex: "1 1 150px" }, children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", { className: "psb-field-label", htmlFor: "psb-front-host-inline", children: t("frontHostLabel") }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "psb-input-wrap", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
              "input",
              {
                id: "psb-front-host-inline",
                className: "psb-input psb-mono",
                value: frontHostDraft,
                spellCheck: false,
                autoComplete: "off",
                onChange: (e) => {
                  setFrontHostDraft(e.target.value);
                  setFrontTouched(true);
                  setFrontEditorError(null);
                }
              }
            ) })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "psb-field", style: { flex: "0 1 130px" }, children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", { className: "psb-field-label", htmlFor: "psb-front-port-inline", children: t("frontPortLabel") }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "psb-input-wrap", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
              "input",
              {
                id: "psb-front-port-inline",
                ref: frontPortRef,
                className: "psb-input psb-mono",
                value: frontPortDraft,
                inputMode: "numeric",
                autoComplete: "off",
                onChange: (e) => {
                  setFrontPortDraft(e.target.value);
                  setFrontTouched(true);
                  setFrontEditorError(null);
                }
              }
            ) })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "submit", className: "psb-btn psb-btn-primary", disabled: busy, children: status?.running ? t("save") : t("saveAndStart") }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
            "button",
            {
              type: "button",
              className: "psb-btn psb-btn-ghost",
              disabled: busy,
              onClick: () => closeFrontEditor(true),
              children: t("cancel")
            }
          ),
          !isDefaultFront && status && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
            "button",
            {
              type: "button",
              className: "psb-btn psb-btn-ghost",
              disabled: busy,
              title: "127.0.0.1:12480",
              onClick: (e) => onApplyFront(e, { host: "127.0.0.1", port: 12480 }),
              children: t("resetDefaultFront")
            }
          )
        ] }),
        draftFrontNonLoopback && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "psb-banner psb-banner-warn", role: "status", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "psb-banner-text", children: t("frontSecurityHint") }) }),
        frontEditorError && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "psb-banner psb-banner-error", role: "alert", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "psb-banner-text", children: frontEditorError }) }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { className: "psb-card-desc", children: t("frontEditHint") })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "psb-divider" }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(
        "form",
        {
          className: "psb-section-row",
          onSubmit: (e) => {
            e.preventDefault();
            void doSwitch(targetDraft);
          },
          children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", { className: "psb-row-label", htmlFor: "psb-target-input", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: t("switchLabel") }) }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "psb-switch-row", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "psb-input-wrap", children: [
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
                  "input",
                  {
                    id: "psb-target-input",
                    ref: targetInputRef,
                    className: "psb-input psb-mono",
                    value: targetDraft,
                    placeholder: t("targetPlaceholder"),
                    spellCheck: false,
                    autoComplete: "off",
                    onChange: (e) => setTargetDraft(e.target.value)
                  }
                ),
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "psb-kbd", "aria-hidden": "true", children: "t" })
              ] }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "submit", className: "psb-btn psb-btn-primary", disabled: busy, children: t("switchButton") })
            ] })
          ]
        }
      ),
      status && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "psb-section-row", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "psb-row-label", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: t("presets") }) }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "psb-chips", children: [
          status.presets.map((p) => {
            const isCurrent = sameEndpoint(p, status.target);
            return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "psb-chip", "data-active": isCurrent ? "true" : "false", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(
                "button",
                {
                  type: "button",
                  className: "psb-chip-btn",
                  disabled: busy,
                  "aria-pressed": isCurrent,
                  title: formatEndpoint(p.host, p.port),
                  onClick: () => {
                    if (!isCurrent) void doSwitch(formatEndpoint(p.host, p.port));
                  },
                  children: [
                    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "psb-chip-name", title: p.name, children: p.name }),
                    p.name !== String(p.port) && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "psb-chip-port", children: p.port })
                  ]
                }
              ),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
                "button",
                {
                  type: "button",
                  className: "psb-chip-del",
                  "aria-label": `${t("deletePreset")}: ${p.name}`,
                  title: t("deletePreset"),
                  disabled: busy,
                  onClick: () => onDeletePreset(p),
                  children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(IconX, { size: 11 })
                }
              )
            ] }, p.id);
          }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(
            "button",
            {
              ref: presetBtnRef,
              type: "button",
              className: "psb-btn psb-btn-sm psb-btn-ghost",
              onClick: () => presetFormOpen ? closePresetForm(true) : setPresetFormOpen(true),
              "aria-expanded": presetFormOpen,
              "aria-controls": "psb-preset-form",
              children: [
                "+ ",
                t("savePreset")
              ]
            }
          )
        ] }),
        presetFormOpen && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("form", { id: "psb-preset-form", onSubmit: onSavePreset, className: "psb-switch-row", style: { marginTop: 4 }, children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "psb-input-wrap", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
            "input",
            {
              className: "psb-input",
              value: presetName,
              placeholder: t("presetNamePlaceholder"),
              "aria-label": t("presetNameLabel"),
              maxLength: 24,
              autoFocus: true,
              onChange: (e) => setPresetName(e.target.value)
            }
          ) }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "submit", className: "psb-btn psb-btn-sm psb-btn-primary", disabled: busy || !presetName.trim(), children: t("save") }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "psb-btn psb-btn-sm psb-btn-ghost", disabled: busy, onClick: () => closePresetForm(true), children: t("cancel") })
        ] })
      ] }),
      status && status.recentTargets.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "psb-section-row", style: { gap: 6 }, children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "psb-row-label", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: t("recent") }) }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "psb-chips", children: status.recentTargets.map((r) => {
          const isCurrent = sameEndpoint(r, status.target);
          return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
            "button",
            {
              type: "button",
              className: "psb-btn psb-btn-sm psb-btn-outline psb-mono",
              disabled: busy || isCurrent,
              onClick: () => void doSwitch(formatEndpoint(r.host, r.port)),
              children: formatEndpoint(r.host, r.port)
            },
            `${r.host}:${r.port}`
          );
        }) })
      ] })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "psb-stats", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "psb-stat", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "psb-stat-label", children: t("statsActive") }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "psb-stat-value psb-mono", children: status?.stats.activeConnections ?? 0 }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "psb-stat-sub", children: !status ? t("statusLoading") : !status.running ? t("stopped") : status.stats.pendingConnections > 0 ? t("statsPending", { n: status.stats.pendingConnections }) : t("running") })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "psb-stat", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "psb-stat-label", children: t("statsSessions") }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "psb-stat-value psb-mono", children: status?.stats.acceptedTotal ?? 0 }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "psb-stat-sub", children: t("statsFailed", { n: status?.stats.failedTotal ?? 0 }) })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "psb-stat", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "psb-stat-label", children: [
          "\u2191 ",
          t("statsUp")
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "psb-stat-value psb-mono", children: formatBytes(status?.stats.bytesUp ?? 0) })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "psb-stat", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "psb-stat-label", children: [
          "\u2193 ",
          t("statsDown")
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "psb-stat-value psb-mono", children: formatBytes(status?.stats.bytesDown ?? 0) })
      ] })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "psb-body-grid", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", { className: "psb-card", "aria-label": t("localPorts"), children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "psb-card-head", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "psb-card-title-wrap", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", { className: "psb-card-title", children: t("localPorts") }),
            ports && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "psb-tag psb-tag-neutral", children: ports.total })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "psb-card-actions", children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", { type: "button", className: "psb-btn psb-btn-sm psb-btn-ghost", disabled: portsLoading, onClick: () => void loadPorts(true), title: t("refresh"), children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)(IconRefresh, { size: 13 }),
            portsLoading ? t("scanning") : t("refresh")
          ] }) })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", { className: "psb-card-desc", children: [
          t("localPortsDesc"),
          ports?.scannedAt ? ` \xB7 ${t("scannedAt", { time: formatClock(ports.scannedAt) })}` : ""
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "psb-input-wrap", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
            "input",
            {
              ref: filterInputRef,
              className: "psb-input",
              value: filter,
              placeholder: t("filterPlaceholder"),
              "aria-label": t("filterPlaceholder"),
              onChange: (e) => setFilter(e.target.value)
            }
          ),
          filter && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "psb-icon-btn", "aria-label": t("filterClear"), onClick: () => setFilter(""), children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(IconX, { size: 12 }) }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "psb-kbd", "aria-hidden": "true", children: "/" })
        ] }),
        portsError && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "psb-banner psb-banner-warn", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "psb-banner-text", children: portsError }) }),
        ports?.truncated && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { className: "psb-card-desc", children: t("portsTruncated") }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "psb-list", children: !ports && portsLoading ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "psb-empty", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: t("scanning") }) }) : filteredListeners.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "psb-empty", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: filter ? t("noPortsMatch") : t("noPorts") }),
          filter && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "psb-btn psb-btn-sm psb-btn-outline", onClick: () => setFilter(""), children: t("clearFilter") })
        ] }) : filteredListeners.map((l) => {
          const hk = hintKey(l.hint);
          const targetEp = formatEndpoint(l.connectHost, l.port);
          return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "psb-port-row", "data-target": l.isTarget ? "true" : "false", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "psb-port-main", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "psb-port-line1", children: [
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "psb-port-num psb-mono", children: l.port }),
                hk && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "psb-tag psb-tag-info", children: t(hk) }),
                l.isTarget && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "psb-tag psb-tag-success", children: t("currentTarget") }),
                l.isFrontDoor && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "psb-tag psb-tag-neutral", children: t("frontDoorBadge") }),
                !l.loopbackOnly && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "psb-tag psb-tag-warning", title: l.host, children: t("nonLoopbackBadge") })
              ] }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "psb-port-proc", title: `${l.process} \xB7 ${l.host}`, children: [
                l.process,
                l.pid !== null ? ` \xB7 PID ${l.pid}` : "",
                " \xB7 ",
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "psb-mono", children: l.host })
              ] })
            ] }),
            l.isFrontDoor ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "psb-tag psb-tag-outline", children: "\u2014" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
              "button",
              {
                type: "button",
                className: `psb-btn psb-btn-sm ${l.isTarget ? "psb-btn-ghost" : "psb-btn-outline"}`,
                disabled: busy || l.isTarget,
                onClick: () => void doSwitch(targetEp),
                children: l.isTarget ? t("currentTarget") : t("usePort")
              }
            )
          ] }, `${l.port}-${l.connectHost}-${l.pid ?? ""}`);
        }) })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", { className: "psb-card", "aria-label": t("connections"), children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "psb-card-head", children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "psb-card-title-wrap", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", { className: "psb-card-title", children: t("connections") }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "psb-tag psb-tag-neutral", children: status?.stats.activeConnections ?? 0 })
        ] }) }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { className: "psb-card-desc", children: t("connectionsDesc") }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "psb-conn-list", children: !status || status.sessions.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "psb-empty", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: t("noConnections", { endpoint: status?.front.endpoint ?? "127.0.0.1:12480" }) }) }) : [...status.sessions].reverse().map((s) => {
          const isOldTarget = s.targetPort !== status.target.port || s.targetHost !== status.target.host;
          const isOldListenPort = Boolean(s.listenPort && status.front.port && s.listenPort !== status.front.port);
          return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "psb-conn-row", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "psb-conn-top", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "psb-mono", style: { fontWeight: 600 }, children: [
                "#",
                s.id
              ] }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { style: { color: "var(--dsw-alias-label-tertiary)" }, children: formatDuration(Date.now() - s.openedAt) })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "psb-conn-route psb-mono", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: s.client }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { "aria-hidden": "true", children: "\u2192" }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { style: { color: "var(--dsw-alias-label-primary)" }, children: s.target }),
              isOldListenPort && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "psb-tag psb-tag-info", children: t("fromOldPortTag", { port: s.listenPort }) }),
              isOldTarget && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "psb-tag psb-tag-warning", children: t("pinnedTag") })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "psb-conn-meta psb-mono", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
                "\u2191 ",
                formatBytes(s.bytesUp)
              ] }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
                "\u2193 ",
                formatBytes(s.bytesDown)
              ] })
            ] })
          ] }, s.id);
        }) })
      ] })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", { className: "psb-card", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(
        "button",
        {
          type: "button",
          className: "psb-adv-toggle",
          "aria-expanded": advancedOpen,
          "aria-controls": "psb-advanced-body",
          onClick: () => setAdvancedOpen((v) => !v),
          children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "psb-card-title-wrap", style: { display: "inline-flex", flexDirection: "column", alignItems: "flex-start", gap: 2 }, children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "psb-card-title", children: t("advanced") }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "psb-card-desc", children: t("advancedDesc") })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)(IconChevron, { size: 16, open: advancedOpen })
          ]
        }
      ),
      advancedOpen && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { id: "psb-advanced-body", className: "psb-section-row", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "psb-divider" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "psb-pref-row", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "psb-pref-text", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "psb-pref-title psb-mono", children: status?.front.endpoint ?? "127.0.0.1:12480" }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "psb-pref-desc", children: t("frontEditHint") })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
            "button",
            {
              type: "button",
              className: "psb-btn psb-btn-outline",
              disabled: busy || isDefaultFront || !status,
              title: "127.0.0.1:12480",
              onClick: (e) => onApplyFront(e, { host: "127.0.0.1", port: 12480 }),
              children: t("resetDefaultFront")
            }
          )
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "psb-divider" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "psb-pref-row", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "psb-pref-text", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "psb-pref-title", children: t("autoStartLabel") }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "psb-pref-desc", children: t("autoStartDesc") })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
            Switch,
            {
              checked: status?.autoStart ?? true,
              disabled: busy || !status,
              label: t("autoStartLabel"),
              onChange: (next) => {
                void runMutation((signal) => api.setAutoStart(next, signal), { checkLastError: false });
              }
            }
          )
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "psb-divider" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "psb-section-row", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "psb-card-head", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", { className: "psb-card-title", children: t("activity") }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
              "button",
              {
                type: "button",
                className: "psb-btn psb-btn-sm psb-btn-ghost",
                onClick: () => void runMutation((signal) => api.clearLogs(signal), { checkLastError: false }),
                children: t("clearLogs")
              }
            )
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "psb-logs psb-mono", children: !status || status.logs.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "psb-empty", children: t("noLogs") }) : [...status.logs].reverse().map((log, idx) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "psb-log-line", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "psb-log-time", children: formatClock(log.time) }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: `psb-log-msg ${log.level === "error" ? "psb-log-error" : log.level === "warn" ? "psb-log-warn" : ""}`, children: log.message })
          ] }, `${log.time}-${idx}`)) })
        ] })
      ] })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { className: "psb-note", children: t("l4Note") })
  ] }) });
}

// src/client/styles.ts
var STYLES = `
.psb-page {
  --psb-inset: clamp(20px, 3.5vw, 40px);
  box-sizing: border-box;
  width: 100%;
  height: 100%;
  overflow-y: auto;
  overflow-x: hidden;
  background: var(--dsw-alias-bg-base);
  color: var(--dsw-alias-label-primary);
  font-family: var(--dsw-font-family, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif);
  font-size: 14px;
  line-height: 20px;
}
.psb-page *, .psb-page *::before, .psb-page *::after { box-sizing: border-box; }
.psb-page { container-type: inline-size; }
.psb-mono { font-family: var(--dsw-font-markdown-code-font-family, var(--ds-font-family-code, ui-monospace, SFMono-Regular, Menlo, Consolas, monospace)); }

.psb-container {
  max-width: 980px;
  margin: 0 auto;
  padding: 26px var(--psb-inset) 48px;
  display: flex;
  flex-direction: column;
  gap: 18px;
}
[data-platform="darwin"] .psb-container { padding-top: calc(26px + var(--dsh-frame-top-clearance, 0px)); }
.psb-toast-banner {
  position: sticky;
  top: 6px;
  z-index: 20;
  background: var(--dsw-alias-bg-layer-1);
  box-shadow: 0 4px 16px color-mix(in srgb, var(--dsw-alias-bg-base) 45%, transparent);
}

.psb-head {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  justify-content: space-between;
  gap: 14px;
  padding-top: 4px;
}
.psb-head-left { min-width: 0; display: flex; flex-direction: column; gap: 4px; }
.psb-title { margin: 0; font-size: 20px; line-height: 28px; font-weight: 600; color: var(--dsw-alias-label-primary); letter-spacing: -0.01em; }
.psb-subtitle { margin: 0; font-size: 13px; line-height: 20px; color: var(--dsw-alias-label-secondary); }
.psb-head-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; }
.psb-status-toggle {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 5px 10px;
  border-radius: var(--dsw-radius-md, 8px);
  background: var(--dsw-alias-bg-layer-1);
  border: 0.5px solid var(--dsw-alias-border-l2);
  font-size: 12px;
  line-height: 18px;
  color: var(--dsw-alias-label-secondary);
}

.psb-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  border: none;
  border-radius: var(--dsw-radius-md, 8px);
  cursor: pointer;
  font: inherit;
  font-size: 13px;
  line-height: 20px;
  font-weight: 500;
  color: var(--dsw-alias-label-primary);
  background: transparent;
  height: 34px;
  padding: 0 13px;
  white-space: nowrap;
  text-decoration: none;
}
.psb-btn:disabled { cursor: not-allowed; opacity: 0.45; }
.psb-btn:focus-visible, .psb-input:focus-visible, .psb-chip-btn:focus-visible, .psb-switch:focus-visible,
.psb-icon-btn:focus-visible, .psb-adv-toggle:focus-visible, .psb-chip-del:focus-visible {
  outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary));
  outline-offset: 2px;
}
.psb-btn-sm { height: 28px; font-size: 12px; line-height: 18px; padding: 0 10px; border-radius: var(--dsw-radius-sm, 6px); }
.psb-btn-primary { background: var(--dsw-alias-button-primary-fill); color: var(--dsw-alias-label-primary-foreground); }
.psb-btn-outline { box-shadow: inset 0 0 0 0.5px var(--dsw-alias-border-l3); background: var(--dsw-alias-bg-layer-1); }
.psb-btn-ghost { color: var(--dsw-alias-label-secondary); }
@media (hover: hover) {
  .psb-btn-primary:hover:not(:disabled) { background: var(--dsw-alias-button-primary-hover); }
  .psb-btn-outline:hover:not(:disabled), .psb-btn-ghost:hover:not(:disabled) { background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-primary); }
}
.psb-btn:not(:disabled):active { background: var(--dsw-alias-interactive-bg-active); }

.psb-icon-btn {
  display: inline-flex; align-items: center; justify-content: center;
  width: 24px; height: 24px; padding: 0; border: none; border-radius: var(--dsw-radius-xs, 4px);
  background: transparent; color: var(--dsw-alias-label-tertiary); cursor: pointer;
}
@media (hover: hover) { .psb-icon-btn:hover { background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-primary); } }

.psb-switch {
  box-sizing: border-box; position: relative; flex: 0 0 auto; width: 34px; height: 20px; padding: 2px;
  border: 0; border-radius: 999px; background: var(--dsw-alias-border-l3); cursor: pointer;
}
.psb-switch[aria-checked="true"] { background: var(--dsw-alias-brand-primary); }
.psb-switch:disabled { cursor: default; opacity: 0.5; }
.psb-switch-thumb {
  display: block; width: 16px; height: 16px; border-radius: 50%;
  background: var(--dsw-alias-switch-thumb); transition: transform 120ms ease;
}
.psb-switch[aria-checked="true"] .psb-switch-thumb { transform: translateX(14px); background: var(--dsw-alias-label-primary-foreground); }

.psb-card {
  background: var(--dsw-alias-bg-layer-1);
  border: 0.5px solid var(--dsw-alias-border-l2);
  border-radius: var(--dsw-radius-lg, 12px);
  padding: 18px 20px;
  display: flex;
  flex-direction: column;
  gap: 14px;
  min-width: 0;
}
.psb-card-head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; }
.psb-card-title-wrap { display: flex; align-items: center; gap: 8px; min-width: 0; }
.psb-card-title { margin: 0; font-size: 14px; line-height: 20px; font-weight: 600; color: var(--dsw-alias-label-primary); }
.psb-card-desc { margin: 0; font-size: 12px; line-height: 18px; color: var(--dsw-alias-label-tertiary); }
.psb-card-actions { display: flex; align-items: center; gap: 8px; }

.psb-tag {
  display: inline-flex; align-items: center; border-radius: 999px; padding: 1px 8px;
  font-size: 11px; line-height: 17px; font-weight: 500; white-space: nowrap;
}
.psb-tag-outline { border: 0.5px solid var(--dsw-alias-border-l3); color: var(--dsw-alias-label-tertiary); }
.psb-tag-neutral { background: var(--dsw-alias-bg-module-platform); color: var(--dsw-alias-label-secondary); }
.psb-tag-success { background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 12%, transparent); color: var(--dsw-alias-state-success-primary); }
.psb-tag-info { background: color-mix(in srgb, var(--dsw-alias-state-business-primary) 12%, transparent); color: var(--dsw-alias-state-business-primary); }
.psb-tag-warning { background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 14%, transparent); color: var(--dsw-alias-label-primary); }

.psb-dot { width: 7px; height: 7px; border-radius: 50%; display: inline-block; flex: 0 0 auto; }
.psb-dot-ok { background: var(--dsw-alias-state-success-primary); }
.psb-dot-idle { background: var(--dsw-alias-state-idle-primary); }
.psb-dot-warn { background: var(--dsw-alias-state-warn-primary); }

.psb-banner {
  display: flex; align-items: flex-start; justify-content: space-between; gap: 12px;
  padding: 10px 14px; border-radius: var(--dsw-radius-md, 8px); font-size: 13px; line-height: 19px;
  color: var(--dsw-alias-label-primary);
  border-left: 3px solid transparent;
}
.psb-banner-text { min-width: 0; overflow-wrap: anywhere; }
.psb-banner-actions { display: flex; align-items: center; gap: 6px; flex: 0 0 auto; }
.psb-banner-warn { background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 10%, transparent); border-left-color: var(--dsw-alias-state-warn-primary); }
.psb-banner-error { background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 10%, transparent); border-left-color: var(--dsw-alias-state-error-primary); }
.psb-banner-success { background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 10%, transparent); border-left-color: var(--dsw-alias-state-success-primary); }
.psb-banner-info { background: color-mix(in srgb, var(--dsw-alias-state-business-primary) 10%, transparent); border-left-color: var(--dsw-alias-state-business-primary); }

.psb-flow { display: grid; grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr); align-items: stretch; gap: 14px; }
@media (max-width: 680px) { .psb-flow { grid-template-columns: minmax(0, 1fr); } .psb-flow-arrow svg { transform: rotate(90deg); } .psb-flow-arrow { flex-direction: column; } }
.psb-node {
  border: 0.5px solid var(--dsw-alias-border-l2);
  border-radius: var(--dsw-radius-md, 8px);
  background: var(--dsw-alias-bg-layer-2);
  padding: 14px 16px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
}
.psb-node-target { border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 35%, var(--dsw-alias-border-l2)); }
.psb-node-label { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; font-size: 12px; color: var(--dsw-alias-label-secondary); font-weight: 500; }
.psb-node-addr { font-size: 21px; line-height: 28px; font-weight: 600; color: var(--dsw-alias-label-primary); overflow-wrap: anywhere; letter-spacing: -0.01em; }
.psb-node-sub { font-size: 12px; line-height: 17px; color: var(--dsw-alias-label-tertiary); }
.psb-node-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin-top: 2px; }
.psb-flow-arrow {
  display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px;
  color: var(--dsw-alias-brand-primary); padding: 0 4px; min-width: 64px;
}
.psb-flow-arrow-label { font-size: 11px; line-height: 15px; color: var(--dsw-alias-label-tertiary); white-space: nowrap; }

.psb-divider { height: 0.5px; background: var(--dsw-alias-border-l1); }

.psb-switch-row { display: flex; align-items: center; gap: 10px; }
.psb-input-wrap {
  flex: 1; min-width: 0; display: flex; align-items: center; gap: 8px;
  height: 36px; padding: 0 10px;
  border: 0.5px solid var(--dsw-alias-border-l3);
  border-radius: var(--dsw-radius-md, 8px);
  background: var(--dsw-alias-bg-base);
}
.psb-input-wrap:focus-within { border-color: var(--dsw-alias-state-business-primary); }
.psb-input {
  flex: 1; min-width: 0; border: none; outline: none; background: transparent;
  color: var(--dsw-alias-label-primary); font: inherit; font-size: 13px; line-height: 20px; padding: 0;
}
.psb-input::placeholder { color: var(--dsw-alias-label-caption); opacity: 1; }
.psb-input:focus-visible { outline: none; }
.psb-input-wrap:has(.psb-input:focus-visible) { outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary)); outline-offset: 2px; }
@media (pointer: coarse) { .psb-input { font-size: 16px; } }

.psb-kbd {
  display: inline-flex; align-items: center; justify-content: center;
  min-width: 20px; height: 20px; padding: 0 5px;
  border-radius: 4px; border: 0.5px solid var(--dsw-alias-border-l3);
  background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-tertiary);
  font-size: 11px; line-height: 14px; font-family: var(--dsw-font-family, sans-serif);
}

.psb-section-row { display: flex; flex-direction: column; gap: 8px; }
.psb-row-label { display: flex; align-items: center; justify-content: space-between; font-size: 12px; color: var(--dsw-alias-label-secondary); font-weight: 500; }
.psb-chips { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.psb-chip {
  display: inline-flex; align-items: center; gap: 4px;
  padding: 0 4px 0 0; height: 30px;
  max-width: 100%;
  border-radius: 999px;
  border: 0.5px solid var(--dsw-alias-border-l3);
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary);
  font-size: 12px; line-height: 18px;
}
.psb-chip-btn {
  display: inline-flex; align-items: center; gap: 6px;
  height: 28px; padding: 0 10px; border: none; border-radius: 999px;
  background: transparent; color: inherit; font: inherit; font-size: 12px; line-height: 18px; cursor: pointer;
}
.psb-chip-btn:disabled { cursor: default; opacity: 0.6; }
.psb-chip-name { font-weight: 500; max-width: 160px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.psb-chip-port { color: var(--dsw-alias-label-secondary); font-family: var(--dsw-font-markdown-code-font-family, var(--ds-font-family-code, ui-monospace, monospace)); }
@media (hover: hover) {
  .psb-chip:hover { background: var(--dsw-alias-interactive-bg-hover); border-color: var(--dsw-alias-border-l2); }
  .psb-chip[data-active="true"]:hover { background: color-mix(in srgb, var(--dsw-alias-brand-primary) 16%, transparent); }
}
.psb-chip[data-active="true"] {
  background: color-mix(in srgb, var(--dsw-alias-brand-primary) 12%, transparent);
  border-color: var(--dsw-alias-brand-primary);
}
.psb-chip-del {
  display: inline-flex; align-items: center; justify-content: center;
  width: 26px; height: 26px; padding: 0; border: none; border-radius: 50%; flex: 0 0 auto;
  background: transparent; color: var(--dsw-alias-label-tertiary); cursor: pointer;
}
.psb-chip-del:focus-visible { outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary)); }
@media (hover: hover) { .psb-chip-del:hover { background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 15%, transparent); color: var(--dsw-alias-state-error-primary); } }

.psb-stats { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; }
@media (max-width: 680px) { .psb-stats { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
.psb-stat {
  background: var(--dsw-alias-bg-layer-1); border: 0.5px solid var(--dsw-alias-border-l2);
  border-radius: var(--dsw-radius-md, 8px); padding: 12px 14px; display: flex; flex-direction: column; gap: 4px;
}
.psb-stat-label { font-size: 12px; line-height: 17px; color: var(--dsw-alias-label-tertiary); }
.psb-stat-value { font-size: 20px; line-height: 26px; font-weight: 600; color: var(--dsw-alias-label-primary); }
.psb-stat-sub { font-size: 11px; line-height: 16px; color: var(--dsw-alias-label-tertiary); }

.psb-body-grid { display: grid; grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr); gap: 18px; align-items: start; }
@media (max-width: 900px) { .psb-body-grid { grid-template-columns: minmax(0, 1fr); } }

.psb-list { display: flex; flex-direction: column; max-height: 360px; overflow-y: auto; border: 0.5px solid var(--dsw-alias-border-l1); border-radius: var(--dsw-radius-md, 8px); }
.psb-port-row {
  display: flex; align-items: center; justify-content: space-between; gap: 10px;
  padding: 9px 12px; border-bottom: 0.5px solid var(--dsw-alias-border-l1); min-width: 0;
}
.psb-port-row:last-child { border-bottom: none; }
.psb-port-row[data-target="true"] { background: color-mix(in srgb, var(--dsw-alias-brand-primary) 6%, transparent); }
@media (hover: hover) { .psb-port-row:hover { background: var(--dsw-alias-interactive-bg-hover); } }
.psb-port-row[data-target="true"]:hover { background: color-mix(in srgb, var(--dsw-alias-brand-primary) 10%, transparent); }
.psb-port-main { min-width: 0; display: flex; flex-direction: column; gap: 3px; }
.psb-port-line1 { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
.psb-port-num { font-size: 14px; font-weight: 600; color: var(--dsw-alias-label-primary); }
.psb-port-proc { font-size: 12px; line-height: 16px; color: var(--dsw-alias-label-tertiary); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

.psb-conn-list { display: flex; flex-direction: column; max-height: 320px; overflow-y: auto; border: 0.5px solid var(--dsw-alias-border-l1); border-radius: var(--dsw-radius-md, 8px); }
.psb-conn-row { padding: 9px 12px; border-bottom: 0.5px solid var(--dsw-alias-border-l1); display: flex; flex-direction: column; gap: 4px; }
.psb-conn-row:last-child { border-bottom: none; }
.psb-conn-top { display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: 12px; }
.psb-conn-route { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; font-size: 12px; color: var(--dsw-alias-label-secondary); min-width: 0; overflow-wrap: anywhere; }
.psb-conn-meta { display: flex; flex-wrap: wrap; gap: 10px; font-size: 11px; color: var(--dsw-alias-label-tertiary); }

.psb-empty { padding: 24px 14px; text-align: center; font-size: 12px; line-height: 18px; color: var(--dsw-alias-label-tertiary); display: flex; flex-direction: column; align-items: center; gap: 8px; }

.psb-adv-toggle {
  width: 100%; display: flex; align-items: center; justify-content: space-between; gap: 12px;
  background: transparent; border: none; padding: 0; cursor: pointer; font: inherit; color: inherit; text-align: left;
}
.psb-front-form { display: flex; flex-wrap: wrap; align-items: flex-end; gap: 12px; }
.psb-field { display: flex; flex-direction: column; gap: 5px; min-width: 120px; }
.psb-field-label { font-size: 12px; color: var(--dsw-alias-label-secondary); }
.psb-pref-row { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 14px; }
.psb-pref-text { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.psb-pref-title { font-size: 13px; font-weight: 500; color: var(--dsw-alias-label-primary); overflow-wrap: anywhere; }
.psb-pref-desc { font-size: 12px; color: var(--dsw-alias-label-tertiary); }

.psb-logs { max-height: 200px; overflow-y: auto; border-radius: var(--dsw-radius-sm, 6px); background: var(--dsw-alias-bg-base); border: 0.5px solid var(--dsw-alias-border-l1); padding: 8px 10px; display: flex; flex-direction: column; gap: 4px; }
.psb-log-line { display: flex; align-items: baseline; gap: 8px; font-size: 12px; line-height: 17px; overflow-wrap: anywhere; }
.psb-log-time { color: var(--dsw-alias-label-tertiary); flex: 0 0 auto; }
.psb-log-msg { color: var(--dsw-alias-label-secondary); }
.psb-log-error { color: var(--dsw-alias-label-primary); font-weight: 600; }
.psb-log-warn { color: var(--dsw-alias-label-primary); }

@media (pointer: coarse) {
  .psb-btn { min-height: 38px; }
  .psb-btn-sm { min-height: 38px; }
  .psb-icon-btn { width: 32px; height: 32px; }
  .psb-chip-del { width: 32px; height: 32px; }
}

/* Container queries adapt to DSH column width even when the window itself is wide. */
@container (max-width: 680px) {
  .psb-flow { grid-template-columns: minmax(0, 1fr); }
  .psb-flow-arrow { flex-direction: row; }
  .psb-flow-arrow svg { transform: rotate(90deg); }
  .psb-stats { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
@container (max-width: 900px) {
  .psb-body-grid { grid-template-columns: minmax(0, 1fr); }
}
@container (max-width: 640px) {
  .psb-kbd-grid { grid-template-columns: minmax(0, 1fr); }
}

.psb-kbd-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px 20px; }
@media (max-width: 640px) { .psb-kbd-grid { grid-template-columns: minmax(0, 1fr); } }
.psb-kbd-item { display: flex; align-items: center; gap: 10px; font-size: 12px; color: var(--dsw-alias-label-secondary); }
.psb-note { margin: 0; font-size: 12px; line-height: 18px; color: var(--dsw-alias-label-tertiary); }
`;

// src/client/index.tsx
var inject = ["slots", "locale", "connection"];
function apply(ctx) {
  const NS = LOCALE_NS;
  ctx.effect(() => ctx.locale.register(NS, { zh, en }), "port-switchboard: dictionaries");
  const t = ctx.locale.bind(NS);
  ctx.effect(() => {
    const styleEl = document.createElement("style");
    styleEl.setAttribute("data-plugin", PACKAGE_NAME);
    styleEl.textContent = STYLES;
    document.head.appendChild(styleEl);
    return () => {
      styleEl.remove();
    };
  }, "port-switchboard: styles");
  const connection = ctx.get("connection");
  const api = createApi(connection);
  const layout = ctx.get("layout");
  const isActive = () => {
    const info = layout?.panelInfo?.getSnapshot();
    if (!info) return true;
    return info.activePanelId === PANEL_ID;
  };
  const subscribeActive = (listener) => {
    const sub = layout?.panelInfo?.subscribe;
    if (!sub || !layout?.panelInfo) return () => {
    };
    let wasActive = isActive();
    return sub(() => {
      const nowActive = isActive();
      if (nowActive && !wasActive) listener();
      wasActive = nowActive;
    });
  };
  ctx.effect(() => () => {
    if (isActive()) {
      try {
        layout?.selectPanel?.(null);
      } catch {
      }
    }
  }, "port-switchboard: leave panel on dispose");
  ctx.slots.inject("sidebar.panellist", () => ctx.slots.register({
    name: "sidebar.panellist",
    id: PANEL_ID,
    order: 20,
    label: () => t("panel"),
    locale: NS
  }, PanelIcon));
  ctx.slots.inject("main", () => ctx.slots.register({
    name: "main",
    key: PANEL_ID,
    locale: NS,
    inject: () => ({
      api,
      isActive,
      subscribeActive
    })
  }, SwitchboardPage));
}

    return module.exports;
  }
});
