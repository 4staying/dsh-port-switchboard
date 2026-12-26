/** Switchboard panel styles — all colors come from --dsw-alias-* theme tokens. */

export const STYLES = `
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
`
