/** Pure address and port parsing/validation — language- and platform-agnostic. */

import { SwitchboardError } from "./errors.ts";
import type { Endpoint, ListenerInfo } from "./types.ts";

export const DEFAULT_FRONT_HOST = "127.0.0.1";
export const DEFAULT_FRONT_PORT = 12480;
export const DEFAULT_TARGET_HOST = "127.0.0.1";
export const DEFAULT_TARGET_PORT = 3000;

export function validatePort(
  port: unknown,
  { allowZero = false }: { allowZero?: boolean } = {},
): number {
  const value = typeof port === "string" && /^\d+$/.test(port.trim()) ? Number(port.trim()) : port;
  const min = allowZero ? 0 : 1;
  if (typeof value !== "number" || !Number.isInteger(value) || value < min || value > 65535) {
    throw new SwitchboardError(
      "INVALID_PORT",
      `Port must be an integer between ${min} and 65535 (got ${JSON.stringify(port ?? null)}).`,
      { port: String(port ?? "") },
    );
  }
  return value;
}

export function normalizeHost(host: unknown): string {
  if (typeof host !== "string") {
    throw new SwitchboardError(
      "INVALID_HOST",
      "Host must be a string such as 127.0.0.1 or localhost.",
    );
  }
  let value = host.trim();
  if (value.startsWith("[") && value.endsWith("]") && value.includes(":")) {
    value = value.slice(1, -1);
  }
  if (!value) throw new SwitchboardError("INVALID_HOST", "Host cannot be empty.");
  if (value.length > 253 || /[\s\x00-\x1f\x7f/\\?#@\[\]]/.test(value)) {
    throw new SwitchboardError(
      "INVALID_HOST",
      `Host must be a hostname or IP address, got ${JSON.stringify(host)}.`,
      { host },
    );
  }
  if (value.includes(":")) {
    // URL validates IPv6 literals without a Node dependency. A link-local zone
    // is valid for a socket address but cannot be part of a URL literal.
    const address = value.replace(/%[\w.-]+$/, "");
    try {
      new URL(`http://[${address}]/`);
    } catch {
      throw new SwitchboardError("INVALID_HOST", "Invalid IPv6 address.", { host });
    }
  }
  return value;
}

export function connectHost(host: unknown): string {
  const value = normalizeHost(host);
  if (value === "0.0.0.0" || value === "*") return "127.0.0.1";
  if (value === "::") return "::1";
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(value);
  if (mapped) return mapped[1]!;
  return value;
}

export function formatEndpoint(host: string, port: number): string {
  return host.includes(":") && !host.startsWith("[") ? `[${host}]:${port}` : `${host}:${port}`;
}

export function frontBrowserUrl(host: string, port: number): string {
  return `http://${formatEndpoint(connectHost(host), port)}/`;
}

export function isLoopbackHost(host: string): boolean {
  const h = host.trim().toLowerCase();
  if (h === "localhost" || h === "::1" || h === "[::1]") return true;
  const parts = h.split(".");
  return (
    parts.length === 4 &&
    parts[0] === "127" &&
    parts.slice(1).every((octet) => /^(0|[1-9]\d{0,2})$/.test(octet) && Number(octet) <= 255)
  );
}

export function canonicalHost(host: string): string {
  const h = host.trim().toLowerCase();
  return h === "localhost" ? "127.0.0.1" : h;
}

export function sameEndpoint(a: Endpoint, b: Endpoint): boolean {
  return a.port === b.port && canonicalHost(a.host) === canonicalHost(b.host);
}

export function parseEndpoint(input: unknown, defaultHost = DEFAULT_TARGET_HOST): Endpoint {
  if (typeof input === "number") {
    return { host: connectHost(defaultHost), port: validatePort(input) };
  }
  if (input && typeof input === "object") {
    const obj = input as Record<string, unknown>;
    if (obj.host !== undefined || obj.port !== undefined) {
      return {
        host: connectHost(obj.host === undefined ? defaultHost : obj.host),
        port: validatePort(obj.port),
      };
    }
    if (typeof obj.target === "string" || typeof obj.target === "number") {
      return parseEndpoint(obj.target, defaultHost);
    }
  }
  if (typeof input !== "string") {
    throw new SwitchboardError(
      "INVALID_ENDPOINT",
      "Target must be a port like 3000 or an address like 127.0.0.1:3000.",
    );
  }
  const text = input.trim();
  if (!text) throw new SwitchboardError("INVALID_ENDPOINT", "Target endpoint cannot be empty.");

  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(text)) {
    let url: URL;
    try {
      url = new URL(text);
    } catch {
      throw new SwitchboardError(
        "INVALID_ENDPOINT",
        `Invalid URL target: ${JSON.stringify(text)}.`,
        {
          input: text,
        },
      );
    }
    // URL strips an explicit scheme-default port (e.g. :80 or :443).
    // Only inspect the authority, never a password, path, query or fragment.
    const authority = text.slice(text.indexOf("://") + 3).split(/[/?#\\]/, 1)[0];
    const port = url.port || /:(\d+)$/.exec(authority)?.[1];
    if (!port) {
      throw new SwitchboardError(
        "INVALID_ENDPOINT",
        "Include an explicit port in the target URL (for example http://127.0.0.1:3000).",
        { input: text },
      );
    }
    return { host: connectHost(url.hostname), port: validatePort(port) };
  }

  if (/^\d+$/.test(text)) {
    return { host: connectHost(defaultHost), port: validatePort(Number(text)) };
  }

  let host: string;
  let portText: string;
  if (text.startsWith("[")) {
    const end = text.indexOf("]");
    if (end === -1 || text[end + 1] !== ":" || !text.slice(1, end).includes(":")) {
      throw new SwitchboardError(
        "INVALID_ENDPOINT",
        "Use [IPv6]:PORT syntax for IPv6 targets, e.g. [::1]:8888.",
        { input: text },
      );
    }
    host = text.slice(1, end);
    portText = text.slice(end + 2);
  } else if (text.split(":").length === 2) {
    const idx = text.lastIndexOf(":");
    host = text.slice(0, idx);
    portText = text.slice(idx + 1);
  } else {
    throw new SwitchboardError(
      "INVALID_ENDPOINT",
      `Use PORT, HOST:PORT, or [IPv6]:PORT (got ${JSON.stringify(input)}).`,
      { input: String(input) },
    );
  }

  return {
    host: connectHost(host || defaultHost),
    port: validatePort(/^\d+$/.test(portText.trim()) ? Number(portText.trim()) : portText),
  };
}

/** A stopped front door still reserves its configured port for the self-loop guard. */
export function listenerRouting(
  listener: Pick<ListenerInfo, "connectHost" | "port">,
  configuredPort?: number,
  boundPort?: number,
  boundHost?: string,
) {
  const conflicts = listener.port === configuredPort || listener.port === boundPort;
  const isFrontDoor =
    listener.port === boundPort &&
    !!boundHost &&
    sameEndpoint(
      { host: listener.connectHost, port: listener.port },
      { host: connectHost(boundHost), port: boundPort },
    );
  return { isFrontDoor, conflicts };
}

export function assertNoSelfLoop(listenPort: number | null | undefined, targetPort: number): void {
  if (listenPort && listenPort === targetPort) {
    throw new SwitchboardError(
      "SELF_LOOP",
      `Front door and target cannot both use port ${targetPort} (that would loop back into itself).`,
      { port: targetPort },
    );
  }
}
