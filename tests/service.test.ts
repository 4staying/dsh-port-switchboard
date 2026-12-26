import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import net from 'node:net'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { StateStore, type StateDefaults } from '../src/host/store.ts'
import { SwitchboardService } from '../src/host/service.ts'
import { createRpcHandler } from '../src/host/rpc.ts'
import { buildSwitchboardTool } from '../src/host/tool.ts'

const OWNER = { principal: { kind: 'owner' } }
const NON_OWNER = { principal: { kind: 'guest' } }

function listenTag(tag: string): Promise<{ port: number; close: () => Promise<void> }> {
  const server = net.createServer((s) => {
    s.on('data', (d) => s.write(`${tag}:${d.toString()}`))
    s.on('error', () => {})
  })
  return new Promise((resolve) => server.listen({ host: '127.0.0.1', port: 0 }, () => {
    const addr = server.address()
    const port = typeof addr === 'object' && addr ? addr.port : 0
    resolve({
      port,
      close: () => new Promise((r) => { server.close(() => r());  }),
    })
  }))
}

function request(port: number, text: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const s = net.createConnection({ host: '127.0.0.1', port })
    let out = ''
    s.setTimeout(3000, () => reject(new Error('timeout')))
    s.on('connect', () => s.write(text))
    s.on('data', (d) => { out += d.toString(); s.end() })
    s.on('end', () => { s.destroy(); resolve(out) })
    s.on('error', reject)
  })
}

test('StateStore persists atomically and quarantines corrupt files without crashing', async (t) => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'psb-store-'))
  t.after(() => fs.rm(dir, { recursive: true, force: true }))
  const file = path.join(dir, 'state.json')
  const defaults: StateDefaults = { front: { host: '127.0.0.1', port: 12480 }, target: { host: '127.0.0.1', port: 3000 } }
  const store = new StateStore(file)

  const initial = await store.load(defaults)
  assert.equal(initial.warning, null)
  assert.equal(initial.state.target?.port, 3000)

  await store.save({ ...initial.state, target: { host: '127.0.0.1', port: 5173 }, autoStart: false })
  const reloaded = await store.load(defaults)
  assert.equal(reloaded.state.target?.port, 5173)
  assert.equal(reloaded.state.autoStart, false)

  await fs.writeFile(file, '{ not valid json', 'utf8')
  const recovered = await store.load(defaults)
  assert.ok(recovered.warning)
  assert.equal(recovered.state.target?.port, 3000)
  await fs.access(`${file}.invalid`)

  await Promise.all([1, 2, 3, 4, 5].map((n) => store.save({ ...recovered.state, autoStart: n % 2 === 0 })))
  const parsed = JSON.parse(await fs.readFile(file, 'utf8'))
  assert.equal(typeof parsed.autoStart, 'boolean')
})

test('SwitchboardService, RPC bridge, and agent tool share identical switch semantics and persistence', async (t) => {
  const a = await listenTag('A')
  const b = await listenTag('B')
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'psb-svc-'))
  const file = path.join(dir, 'state.json')
  const service = new SwitchboardService({
    config: { port: 0, targetPort: a.port, autoStart: true },
    statePath: file,
  })
  t.after(async () => {
    await service.dispose()
    await a.close()
    await b.close()
    await fs.rm(dir, { recursive: true, force: true })
  })

  await service.init()
  const s0 = service.getStatus({ probe: false })
  assert.equal(s0.running, true)
  assert.equal(s0.target.port, a.port)
  assert.equal(await request(s0.front.port, 'morning'), `A:morning`)

  // Switch through the agent tool alone.
  const tool = buildSwitchboardTool(service)
  const toolRes = await tool.execute({ action: 'switch', target: String(b.port) })
  assert.equal(toolRes.ok, true)
  assert.equal(toolRes.target, `127.0.0.1:${b.port}`)

  // Compare state seen by RPC status (the UI path).
  const rpc = createRpcHandler(service)
  const rpcStatus = await rpc('status', { probe: false }, new AbortController().signal, OWNER)
  assert.equal(rpcStatus.ok, true)
  if (rpcStatus.ok) assert.equal((rpcStatus.value as { target: { port: number } }).target.port, b.port)
  assert.equal(await request(s0.front.port, 'afternoon'), `B:afternoon`)

  // Self-loop through both paths fails consistently and leaves target untouched.
  const rpcLoop = await rpc('switch', { target: String(s0.front.port) }, new AbortController().signal, OWNER)
  assert.equal(rpcLoop.ok, false)
  if (!rpcLoop.ok) assert.equal(rpcLoop.error.code, 'SELF_LOOP')
  const toolLoop = await tool.execute({ action: 'switch', target: String(s0.front.port) })
  assert.equal(toolLoop.ok, false)
  assert.equal(toolLoop.code, 'SELF_LOOP')
  assert.equal(service.getStatus({ probe: false }).target.port, b.port)

  // Non-owner peers are denied.
  const denied = await rpc('switch', { target: String(a.port) }, new AbortController().signal, NON_OWNER)
  assert.equal(denied.ok, false)
  if (!denied.ok) assert.equal(denied.error.code, 'port-switchboard/forbidden')

  const badAction = await tool.execute({ action: 'explode' })
  assert.equal(badAction.ok, false)
  const ports = await tool.execute({ action: 'ports', query: String(a.port) })
  assert.equal(ports.ok, true)
  assert.ok((ports.listeners as Array<{ port: number }>).some((l) => l.port === a.port))
  const stopRes = await tool.execute({ action: 'stop' })
  assert.equal(stopRes.running, false)
  const startRes = await tool.execute({ action: 'start' })
  assert.equal(startRes.running, true)

  await rpc('savePreset', { name: 'Vite dev', target: `${b.port}` }, new AbortController().signal, OWNER)
  const savedText = JSON.parse(await fs.readFile(file, 'utf8'))
  assert.equal(savedText.target.port, b.port)
  assert.ok(savedText.presets.some((p: { name: string }) => p.name === 'Vite dev'))

  await service.stop()
  const service2 = new SwitchboardService({ config: { port: 0 }, statePath: file })
  await service2.init()
  try {
    assert.equal(service2.getStatus({ probe: false }).target.port, b.port)
    assert.ok(service2.getStatus({ probe: false }).presets.some((p) => p.name === 'Vite dev'))
  } finally {
    await service2.dispose()
  }
})

test('Tool parameters and output schemas stay inside the enforced JSON Schema subset', () => {
  const service = new SwitchboardService({ config: {}, statePath: path.join(os.tmpdir(), 'unused-psb-schema-check.json') })
  const tool = buildSwitchboardTool(service)
  const allowed = new Set(['type', 'oneOf', 'properties', 'required', 'additionalProperties', 'items', 'enum', 'const', 'description', 'title', 'default', 'examples'])
  const check = (node: Record<string, unknown>): void => {
    assert.equal(typeof node, 'object')
    for (const k of Object.keys(node)) assert.ok(allowed.has(k), `disallowed schema keyword ${k}`)
    if (node.properties) Object.values(node.properties as Record<string, Record<string, unknown>>).forEach(check)
    if (node.items) check(node.items as Record<string, unknown>)
  }
  check(tool.parameters)
  check(tool.output.schema)
  assert.equal(tool.parameters.type, 'object')
  assert.ok(Array.isArray(tool.parameters.required))
})
