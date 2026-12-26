/** DSH Host plugin entry: runs the TCP switchboard and exposes an owner-only RPC channel. */

import { SwitchboardService, type SwitchboardRowConfig } from "../backend/service.ts";
import { RPC_CHANNEL } from "../protocol/types.ts";
import { createOwnerRpcHandler } from "./rpc.ts";

export interface HostContextLike {
  effect(callback: () => unknown, label?: string): unknown;
  provide?(name: string, value: unknown): unknown;
  get?(name: string): unknown;
  inject(services: string[], callback: (scope: any) => void): unknown;
  logger?: { warn?: (...args: unknown[]) => void; info?: (...args: unknown[]) => void };
}

export async function apply(
  ctx: HostContextLike,
  config: SwitchboardRowConfig = {},
): Promise<void> {
  const rowConfig = config && typeof config === "object" ? config : {};
  const profileCtx = ctx.get?.("profileContext") as { name?: unknown } | undefined;
  const profileName =
    typeof profileCtx?.name === "string" && profileCtx.name ? profileCtx.name : undefined;
  const service = new SwitchboardService({
    config: rowConfig,
    ...(profileName ? { profileName } : {}),
  });

  // Register cleanup before init so a partially initialized listener still closes on unload.
  // Cordis runs the outer callback immediately and uses its return value as the disposer.
  let disposed = false;
  ctx.effect(
    () => () => {
      disposed = true;
      return service.dispose();
    },
    "dsh-port-switchboard: tcp lifecycle",
  );

  if (typeof ctx.provide === "function") {
    const provide = ctx.provide.bind(ctx);
    ctx.effect(() => provide("portSwitchboard", service), "dsh-port-switchboard: service");
  }

  try {
    await service.init();
  } catch (err) {
    ctx.logger?.warn?.(
      `dsh-port-switchboard: initialization warning: ${err instanceof Error ? err.message : String(err)}`,
    );
  }

  if (disposed) return;

  // Bind RPC registration inside an injected child context so unload removes the route cleanly.
  // Deliberately no `tools` injection: routing is controlled from the left-sidebar panel only.
  ctx.inject(["connection", "webServer"], (scope) => {
    scope.connection.rpc.handle(RPC_CHANNEL, createOwnerRpcHandler(service));
  });
}
