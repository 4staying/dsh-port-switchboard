import assert from 'node:assert/strict'
import test from 'node:test'
import {
  assertNoSelfLoop,
  connectHost,
  formatEndpoint,
  parseEndpoint,
  SwitchboardError,
  validatePort,
} from '../src/host/validate.ts'

test('parseEndpoint accepts ports, host:port, IPv6 brackets and URLs', () => {
  assert.deepEqual(parseEndpoint('3000'), { host: '127.0.0.1', port: 3000 })
  assert.deepEqual(parseEndpoint(5173), { host: '127.0.0.1', port: 5173 })
  assert.deepEqual(parseEndpoint('localhost:5173'), { host: 'localhost', port: 5173 })
  assert.deepEqual(parseEndpoint('[::1]:8888'), { host: '::1', port: 8888 })
  assert.deepEqual(parseEndpoint('http://127.0.0.1:3000/app?x=1'), { host: '127.0.0.1', port: 3000 })
  assert.deepEqual(parseEndpoint('0.0.0.0:8080'), { host: '127.0.0.1', port: 8080 })
  assert.deepEqual(parseEndpoint('5173', '192.168.1.5'), { host: '192.168.1.5', port: 5173 })
  assert.deepEqual(parseEndpoint({ host: '[::1]', port: 9000 }), { host: '::1', port: 9000 })
})

test('parseEndpoint rejects invalid input with stable error codes', () => {
  for (const bad of ['', 'abc', '0', '70000', '[::1]', '::1', 'http://127.0.0.1/path', '1:2:3']) {
    assert.throws(() => parseEndpoint(bad), (err: unknown) => err instanceof SwitchboardError)
  }
  assert.throws(() => validatePort(1.5), (err: unknown) => (err as SwitchboardError).code === 'INVALID_PORT')
})

test('connectHost maps wildcards and formatEndpoint brackets IPv6', () => {
  assert.equal(connectHost('0.0.0.0'), '127.0.0.1')
  assert.equal(connectHost('::'), '::1')
  assert.equal(connectHost('::ffff:127.0.0.1'), '127.0.0.1')
  assert.equal(formatEndpoint('::1', 8080), '[::1]:8080')
  assert.equal(formatEndpoint('127.0.0.1', 8080), '127.0.0.1:8080')
})

test('assertNoSelfLoop blocks identical front and target port', () => {
  assert.throws(() => assertNoSelfLoop(12480, 12480), (err: unknown) => (err as SwitchboardError).code === 'SELF_LOOP')
  assert.doesNotThrow(() => assertNoSelfLoop(12480, 3000))
})
