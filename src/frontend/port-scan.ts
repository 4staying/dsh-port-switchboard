import type { PortsResult, SwitchboardClientApi } from "../protocol/types.ts";
import { describeError } from "./format.ts";
import type { Translator } from "./i18n.ts";

/** Only the latest request owns the loading indicator and the last successful list. */
export function createPortScanner(
  client: Pick<SwitchboardClientApi, "ports">,
  onResult: (result: PortsResult) => void,
  onError: (error: string | null) => void,
  onLoading: (loading: boolean) => void,
  t: Translator,
) {
  let current: AbortController | null = null;

  function cancel() {
    current?.abort();
    current = null;
  }

  async function loadPorts(force = false, silent = false): Promise<void> {
    if (current && !force) return;
    cancel();
    const request = new AbortController();
    current = request;
    if (!silent) onLoading(true);
    try {
      const result = await client.ports(
        force,
        AbortSignal.any([request.signal, AbortSignal.timeout(12_000)]),
      );
      if (current !== request) return;
      if (!result.error) onResult(result);
      onError(result.error);
    } catch (err) {
      if (current === request) onError(describeError(err, t));
    } finally {
      if (current === request) {
        current = null;
        onLoading(false);
      }
    }
  }

  return { loadPorts, cancel };
}
