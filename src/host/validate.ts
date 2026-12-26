/** Shared address/port validation and formatting helpers for dsh-port-switchboard. */

import type { Endpoint } from '../shared/protocol.js'

export const DEFAULT_FRONT_HOST = '127.0.0.1'
export const DEFAULT_FRONT_PORT = 12480
export const DEFAULT_TARGET_HOST = '127.0.0.1'
export const DEFAULT_TARGET_PORT = 3000

export class SwitchboardError extends Error {
  readonly code: string
  readonly details: Record<string, unknown>

  constructor(code: string, message: string, details: Record<string, unknown> = {}) {
    super(message)
    this.name = 'SwitchboardError'
    this.code = code
    this.details = details
  }
}

/** Validate a TCP port number (integer in 1..65535, or 0 when allowZero is set). */
export function validatePort(port: unknown, { allowZero = false }: { allowZero?: boolean } = {}): number {
  const value = typeof port === 'string' && /^\d+$/.test(port.trim()) ? Number(port.trim()) : port
  const min = allowZero ? 0 : 1
  if (typeof value !== 'number' || !Number.isInteger(value) || value < min || value > 65535) {
    throw new SwitchboardError(
      'INVALID_PORT',
      `Port must be an integer between ${min} and 65535 (got ${JSON.stringify(port ?? null)}).`,
      { port: String(port ?? '') },
    )
  }
  return value
}

/** Normalize a host literal or name, accepting bracketed IPv6. */
export function normalizeHost(host: unknown): string {
  if (typeof host !== 'string') {
    throw new SwitchboardError('INVALID_HOST', 'Host must be a string such as 127.0.0.1 or localhost.')
  }
  let value = host.trim()
  if (value.startsWith('[') && value.endsWith(']')) value = value.slice(1, -1)
  if (!value) {
    throw new SwitchboardError('INVALID_HOST', 'Host cannot be empty.')
  }
  if (value.length > 253 || /\s/.test(value) || value.includes('/') || value.includes('://')) {
    throw new SwitchboardError('INVALID_HOST', `Host must be a hostname or IP address, got ${JSON.stringify(host)}.`, { host })
  }
  return value
}

/** Convert a wildcard bind address into one a local client can connect to. */
export function connectHost(host: string): string {
  const value = normalizeHost(host)
  if (value === '0.0.0.0' || value === '*') return '127.0.0.1'
  if (value === '::') return '::1'
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(value)
  if (mapped) return mapped[1]
  return value
}

/** Format an endpoint with brackets for IPv6 literals. */
export function formatEndpoint(host: string, port: number): string {
  return host.includes(':') && !host.startsWith('[') ? `[${host}]:${port}` : `${host}:${port}`
}

/**
 * Parse a user- or model-supplied target.
 * Accepts `3000`, `127.0.0.1:3000`, `localhost:5173`, `[::1]:8888`, `http://127.0.0.1:3000/path`,
 * or an object `{ host, port }`.
 */
export function parseEndpoint(input: unknown, defaultHost = DEFAULT_TARGET_HOST): Endpoint {
  if (typeof input === 'number') {
    return { host: connectHost(defaultHost), port: validatePort(input) }
  }
  if (input && typeof input === 'object') {
    const obj = input as Record<string, unknown>
    if (obj.host !== undefined || obj.port !== undefined) {
      return {
        host: connectHost(typeof obj.host === 'string' && obj.host.trim() ? obj.host : defaultHost),
        port: validatePort(obj.port),
      }
    }
    if (typeof obj.target === 'string' || typeof obj.target === 'number') {
      return parseEndpoint(obj.target, defaultHost)
    }
  }
  if (typeof input !== 'string') {
    throw new SwitchboardError('INVALID_ENDPOINT', 'Target must be a port like 3000 or an address like 127.0.0.1:3000.')
  }
  const text = input.trim()
  if (!text) {
    throw new SwitchboardError('INVALID_ENDPOINT', 'Target endpoint cannot be empty.')
  }

  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(text)) {
    let url: URL
    try {
      url = new URL(text)
    } catch {
      throw new SwitchboardError('INVALID_ENDPOINT', `Invalid URL target: ${JSON.stringify(text)}.`, { input: text })
    }
    if (!url.port) {
      throw new SwitchboardError(
        'INVALID_ENDPOINT',
        'Include an explicit port in the target URL (for example http://127.0.0.1:3000).',
        { input: text },
      )
    }
    return { host: connectHost(url.hostname), port: validatePort(Number(url.port)) }
  }

  if (/^\d+$/.test(text)) {
    return { host: connectHost(defaultHost), port: validatePort(Number(text)) }
  }

  let host: string
  let portText: string
  if (text.startsWith('[')) {
    const end = text.indexOf(']')
    if (end === -1 || text[end + 1] !== ':') {
      throw new SwitchboardError('INVALID_ENDPOINT', 'Use [IPv6]:PORT syntax for IPv6 targets, e.g. [::1]:8888.', { input: text })
    }
    host = text.slice(1, end)
    portText = text.slice(end + 2)
  } else if (text.split(':').length === 2) {
    const idx = text.lastIndexOf(':')
    host = text.slice(0, idx)
    portText = text.slice(idx + 1)
  } else {
    throw new SwitchboardError(
      'INVALID_ENDPOINT',
      `Use PORT, HOST:PORT, or [IPv6]:PORT (got ${JSON.stringify(input)}).`,
      { input: String(input) },
    )
  }

  return {
    host: connectHost(host || defaultHost),
    port: validatePort(/^\d+$/.test(portText.trim()) ? Number(portText.trim()) : portText),
  }
}

/** Guard against routing the front door into itself. */
export function assertNoSelfLoop(listenPort: number | null | undefined, targetPort: number): void {
  if (listenPort && listenPort === targetPort) {
    throw new SwitchboardError(
      'SELF_LOOP',
      `Front door and target cannot both use port ${targetPort} (that would loop back into itself).`,
      { port: targetPort },
    )
  }
}
