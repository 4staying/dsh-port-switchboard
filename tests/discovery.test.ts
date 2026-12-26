import assert from 'node:assert/strict'
import net from 'node:net'
import test from 'node:test'
import {
  decodeProcAddress,
  parseLsofFieldOutput,
  parseNetstatWindows,
  parseProcNetTcp,
  scanListeners,
} from '../src/host/discovery.ts'

test('decodeProcAddress handles IPv4, IPv6 loopback and IPv4-mapped', () => {
  assert.equal(decodeProcAddress('0100007F', false), '127.0.0.1')
  assert.equal(decodeProcAddress('00000000', false), '0.0.0.0')
  assert.equal(decodeProcAddress('00000000000000000000000001000000', true), '::1')
  assert.equal(decodeProcAddress('0000000000000000FFFF00000100007F', true), '127.0.0.1')
})

test('parseProcNetTcp extracts only LISTEN rows', () => {
  const text = [
    '  sl  local_address rem_address   st tx_queue rx_queue tr tm->when retrnsmt   uid  timeout inode',
    '   0: 0100007F:1F90 00000000:0000 0A 00000000:00000000 00:00000000 00000000  1000        0 12345 1 0000000000000000 100 0 0 10 0',
    '   1: 0100007F:1F90 0100007F:ABCD 01 00000000:00000000 00:00000000 00000000  1000        0 12346 1 0000000000000000 100 0 0 10 0',
  ].join('\n')
  assert.deepEqual(parseProcNetTcp(text, false), [{ host: '127.0.0.1', port: 8080, inode: '12345' }])
})

test('lsof and netstat parsers extract listeners and process names', () => {
  const lsof = ['p123', 'cnode', 'n127.0.0.1:3000', 'p456', 'cPython.exe', 'n[::1]:8888'].join('\n')
  assert.deepEqual(parseLsofFieldOutput(lsof), [
    { host: '127.0.0.1', port: 3000, pid: 123, process: 'node' },
    { host: '::1', port: 8888, pid: 456, process: 'Python' },
  ])
  const netstat = [
    '  TCP    127.0.0.1:5173       0.0.0.0:0              LISTENING       777',
    '  TCP    127.0.0.1:5173       127.0.0.1:5555         ESTABLISHED     777',
  ].join('\r\n')
  assert.deepEqual(parseNetstatWindows(netstat), [
    { host: '127.0.0.1', port: 5173, pid: 777, process: '—' },
  ])
})

test('scanListeners discovers a real local TCP listener on this machine', async (t) => {
  const server = net.createServer()
  const port = await new Promise<number>((resolve) => server.listen({ host: '127.0.0.1', port: 0 }, () => {
    const addr = server.address()
    resolve(typeof addr === 'object' && addr ? addr.port : 0)
  }))
  t.after(() => new Promise<void>((resolve) => {
    server.close(() => resolve())
    
  }))

  const result = await scanListeners()
  const found = result.listeners.find((l) => l.port === port)
  assert.ok(found, `expected port ${port} in discovered listeners (${result.listeners.length} found, source=${result.source})`)
  assert.equal(found.connectHost, '127.0.0.1')
})
