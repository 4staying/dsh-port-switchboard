/** Structured error type shared across protocol, backend, adapters, and UI layers. */

export class SwitchboardError extends Error {
  readonly code: string;
  readonly details: Record<string, unknown>;

  constructor(
    code: string,
    message: string,
    details: Record<string, unknown> = {},
    options?: ErrorOptions,
  ) {
    super(message, options);
    this.name = "SwitchboardError";
    this.code = code;
    this.details = details;
  }
}

export function toSwitchboardError(err: unknown): SwitchboardError {
  if (err instanceof SwitchboardError) return err;
  const code =
    err && typeof (err as { code?: unknown }).code === "string"
      ? ((err as { code: string }).code as string)
      : "SWITCHBOARD_ERROR";
  return new SwitchboardError(code, err instanceof Error ? err.message : String(err));
}
