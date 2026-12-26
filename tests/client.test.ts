import assert from 'node:assert/strict'
import test from 'node:test'
import { en, zh } from '../src/client/locales.ts'
import { ApiError } from '../src/client/api.ts'
import {
  describeError,
  formatBytes,
  formatClock,
  formatDuration,
  formatEndpoint,
  frontBrowserUrl,
  hintKey,
} from '../src/client/format.ts'
import type { LocaleKey, TranslateFn } from '../src/client/types.ts'

function makeT(dict: Record<string, string>): TranslateFn {
  return (key, params) => {
    const template = dict[key] ?? key
    if (!params) return template
    return template.replace(/\{(\w+)\}/g, (m, name: string) => (name in params ? String(params[name]) : m))
  }
}

test('zh and en dictionaries have identical keys and interpolation placeholders', () => {
  assert.deepEqual(Object.keys(zh).sort(), Object.keys(en).sort())
  for (const key of Object.keys(en) as Array<keyof typeof en>) {
    const enText: string = en[key]
    const zhText: string = zh[key]
    const placeholders = [...enText.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort()
    const zhPlaceholders = [...zhText.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort()
    assert.deepEqual(zhPlaceholders, placeholders, `placeholder mismatch for key ${key}`)
  }
})

test('format helpers produce clean human-readable values', () => {
  assert.equal(formatEndpoint('127.0.0.1', 12480), '127.0.0.1:12480')
  assert.equal(formatEndpoint('::1', 8888), '[::1]:8888')
  assert.equal(frontBrowserUrl('0.0.0.0', 12480), 'http://127.0.0.1:12480/')
  assert.equal(frontBrowserUrl('127.0.0.1', 12480), 'http://127.0.0.1:12480/')
  assert.equal(frontBrowserUrl('::', 12480), 'http://[::1]:12480/')
  assert.equal(formatBytes(0), '0 B')
  assert.equal(formatBytes(1024), '1.0 KB')
  assert.equal(formatBytes(5 * 1024 * 1024), '5.0 MB')
  assert.equal(formatDuration(5000), '5s')
  assert.equal(formatDuration(65_000), '1m 5s')
  assert.match(formatClock(1700000000000), /^\d{2}:\d{2}:\d{2}$/)
  assert.equal(hintKey('vite'), 'hintVite')
  assert.equal(hintKey(null), null)
})

test('describeError localizes Switchboard error codes in Chinese and English', () => {
  const tz = makeT(zh)
  const te = makeT(en)
  const loop = new ApiError('SELF_LOOP', 'raw loop message', { port: 12480 })
  assert.match(describeError(loop, tz), /12480/)
  assert.ok(!describeError(loop, tz).includes('raw loop message'))
  assert.match(describeError(loop, te), /12480/)

  const busy = new ApiError('EADDRINUSE', 'raw', { endpoint: '127.0.0.1:12480', keptEndpoint: '127.0.0.1:12480' })
  assert.match(describeError(busy, tz), /保持原前门/)
  assert.match(describeError(busy, te), /kept front door/)

  const unknown = new Error('socket hang up')
  assert.equal(describeError(unknown, te), 'socket hang up')
})
