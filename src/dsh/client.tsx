/** DSH browser client entry: mounts the Port switchboard sidebar entry and main page. */

import * as React from "react";
import { PANEL_ID, type SwitchboardClientApi } from "../protocol/types.ts";
import {
  PanelIcon,
  SwitchboardPage,
  createTranslator,
  en,
  zh,
  type Translator,
} from "../frontend/index.ts";
import { createDshClient } from "./transport.ts";

const panel = PANEL_ID;

class Boundary extends React.Component<
  { children: React.ReactNode; report: (e: unknown) => void; t: Translator },
  { error?: string }
> {
  state: { error?: string } = {};

  static getDerivedStateFromError(e: unknown) {
    return { error: e instanceof Error ? e.message : String(e) };
  }

  componentDidCatch(e: unknown) {
    this.props.report(e);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div role="alert" style={{ padding: 16 }}>
        {this.props.t("renderFailed", { error: this.state.error })}
        <div style={{ marginTop: 8 }}>
          <button type="button" onClick={() => this.setState({ error: undefined })}>
            {this.props.t("retry")}
          </button>
        </div>
      </div>
    );
  }
}

export const inject = ["slots", "locale", "connection"];

export function apply(ctx: any): void {
  ctx.effect(() => ctx.locale.register(panel, "en", en));
  ctx.effect(() => ctx.locale.register(panel, "zh", zh));
  const t: Translator = createTranslator(ctx.locale.bind(panel));

  const client: SwitchboardClientApi = createDshClient(() => ctx.get("connection"));
  type LayoutLike =
    | {
        panelInfo?: {
          getSnapshot(): { activePanelId: string | null };
          subscribe(listener: () => void): () => void;
        };
        selectPanel?(panelId: string | null): void;
      }
    | undefined;
  // Resolve lazily: layout may be provided after apply() even though listed in dsh.client.inject.
  const readLayout = (): LayoutLike => ctx.get("layout") as LayoutLike;

  const isActive = (): boolean => {
    const info = readLayout()?.panelInfo?.getSnapshot();
    if (!info) return true;
    return info.activePanelId === panel;
  };

  const subscribeActive = (listener: () => void): (() => void) => {
    const layout = readLayout();
    const sub = layout?.panelInfo?.subscribe;
    if (!sub || !layout?.panelInfo) return () => {};
    let wasActive = isActive();
    return sub.call(layout.panelInfo, () => {
      const nowActive = isActive();
      if (nowActive && !wasActive) listener();
      wasActive = nowActive;
    });
  };

  ctx.effect(() => () => {
    if (typeof document !== "undefined") {
      document.getElementById("dsh-port-switchboard-styles")?.remove();
    }
    if (isActive()) {
      try {
        readLayout()?.selectPanel?.(null);
      } catch {
        // Ignore navigation errors on teardown.
      }
    }
  });

  const mountUi = (scope: any) => {
    scope.slots.inject("sidebar.panellist", () =>
      scope.slots.register(
        {
          name: "sidebar.panellist",
          id: panel,
          order: 20,
          label: () => t("name"),
        },
        PanelIcon,
      ),
    );
    scope.slots.inject("main", () =>
      scope.slots.register({ name: "main", key: panel, locale: panel }, (p: any) => {
        return (
          <PanelSlot
            slotT={p?.t}
            fallbackT={t}
            client={client}
            isActive={isActive}
            subscribeActive={subscribeActive}
          />
        );
      }),
    );
  };

  mountUi(ctx);
}

function PanelSlot({
  slotT,
  fallbackT,
  client,
  isActive,
  subscribeActive,
}: {
  slotT?: (key: string, params?: Record<string, unknown>) => string;
  fallbackT: Translator;
  client: SwitchboardClientApi;
  isActive: () => boolean;
  subscribeActive: (fn: () => void) => () => void;
}) {
  const translate = React.useMemo(
    () => (slotT ? createTranslator(slotT) : fallbackT),
    [slotT, fallbackT],
  );
  return (
    <Boundary
      t={translate}
      report={(e) => {
        try {
          console.error("[dsh-port-switchboard] render failed", e);
        } catch {
          // Ignore logging errors.
        }
      }}
    >
      <SwitchboardPage
        client={client}
        t={translate}
        isActive={isActive}
        subscribeActive={subscribeActive}
      />
    </Boundary>
  );
}
