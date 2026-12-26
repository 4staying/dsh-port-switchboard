import assert from 'node:assert/strict'
import net from 'node:net'
import test from 'node:test'
import { SwitchboardProxy } from '../src/host/proxy.ts'
import { SwitchboardError } from '../src/host/validate.ts'

function listen(server: net.Server, host = '127.0.0.1', port = 0): Promise<number> {
  return new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen({ host, port }, () => {
      const addr = server.address()
      resolve(typeof addr === 'object' && addr ? addr.port : port)
    })
  })
}

function closeServer(server: net.Server): Promise<void> {
  return new Promise((resolve) => {
    server.close(() => resolve())
    
  })
}

function startTagServer(tag: string): Promise<{ port: number; close: () => Promise<void> }> {
  const sockets = new Set<net.Socket>()
  const server = net.createServer({ allowHalfOpen: true }, (socket) => {
    sockets.add(socket)
    socket.setNoDelay(true)
    let buf = ''
    socket.on('data', (chunk) => {
      buf += chunk.toString('utf8')
      let idx: number
      while ((idx = buf.indexOf('\n')) !== -1) {
        const line = buf.slice(0, idx)
        buf = buf.slice(idx + 1)
        socket.write(`${tag}:${line}\n`)
      }
    })
    socket.on('end', () => socket.end())
    socket.on('error', () => {})
    socket.on('close', () => sockets.delete(socket))
  })
  return listen(server).then((port) => ({
    port,
    close: async () => {
      for (const s of sockets) s.destroy()
      await closeServer(server)
    },
  }))
}

function connectClient(port: number): Promise<net.Socket> {
  return new Promise((resolve, reject) => {
    const socket = net.createConnection({ host: '127.0.0.1', port, allowHalfOpen: false })
    socket.setNoDelay(true)
    socket.once('connect', () => {
      socket.removeListener('error', reject)
      socket.on('error', () => {})
      resolve(socket)
    })
    socket.once('error', reject)
  })
}

function exchange(socket: net.Socket, line: string): Promise<string> {
  return new Promise((resolve, reject) => {
    let buf = ''
    const timer = setTimeout(() => reject(new Error('exchange timed out')), 3000)
    const onData = (chunk: Buffer): void => {
      buf += chunk.toString('utf8')
      const idx = buf.indexOf('\n')
      if (idx !== -1) {
        clearTimeout(timer)
        socket.off('data', onData)
        socket.off('error', onError)
        resolve(buf.slice(0, idx))
      }
    }
    const onError = (err: Error): void => {
      clearTimeout(timer)
      socket.off('data', onData)
      reject(err)
    }
    socket.on('data', onData)
    socket.once('error', onError)
    socket.write(`${line}\n`)
  })
}

async function waitFor(predicate: () => boolean, timeoutMs = 2000): Promise<void> {
  const start = Date.now()
  while (Date.now() - start < timeoutMs) {
    if (predicate()) return
    await new Promise((r) => setTimeout(r, 20))
  }
  throw new Error('waitFor timed out')
}

test('TCP switchboard forwards, switches targets without dropping existing connections, and tracks stats', async (t) => {
  const a = await startTagServer('A')
  const b = await startTagServer('B')
  const logs: Array<{ level: string; msg: string }> = []
  const proxy = new SwitchboardProxy({ onLog: (level, msg) => logs.push({ level, msg }) })
  t.after(async () => {
    await proxy.dispose()
    await a.close()
    await b.close()
  })

  proxy.requestedHost = '127.0.0.1'
  proxy.requestedPort = 0
  proxy.setTarget('127.0.0.1', a.port)
  await proxy.start()
  const frontPort = proxy.boundPort!
  assert.ok(frontPort > 0)
  assert.equal(proxy.running, true)

  const c1 = await connectClient(frontPort)
  assert.equal(await exchange(c1, 'hello'), 'A:hello')
  await waitFor(() => proxy.snapshot().activeConnections === 1)

  // Switch target to B while c1 remains open.
  proxy.setTarget('127.0.0.1', b.port)
  const c2 = await connectClient(frontPort)
  assert.equal(await exchange(c2, 'hi'), 'B:hi')
  assert.equal(await exchange(c1, 'again'), 'A:again')
  assert.equal(proxy.snapshot().activeConnections, 2)
  const targets = proxy.snapshot().sessions.map((s) => s.targetPort).sort((x, y) => x - y)
  assert.deepEqual(targets, [a.port, b.port].sort((x, y) => x - y))

  c1.destroy()
  c2.destroy()
  await waitFor(() => proxy.snapshot().activeConnections === 0)
  const snap = proxy.snapshot()
  assert.equal(snap.activeConnections, 0)
  assert.ok(snap.acceptedTotal >= 2)
  assert.ok(snap.bytesUp > 0 && snap.bytesDown > 0)

  assert.throws(() => proxy.setTarget('127.0.0.1', frontPort), (err: unknown) => (err as SwitchboardError).code === 'SELF_LOOP')
})

test('half-close propagates cleanly for HTTP/1.0 style request-response', async (t) => {
  let received = ''
  const server = net.createServer({ allowHalfOpen: true }, (socket) => {
    socket.on('data', (chunk) => { received += chunk.toString('utf8') })
    socket.on('end', () => {
      socket.end('HTTP/1.0 200 OK\r\nContent-Length: 5\r\nConnection: close\r\n\r\nhello')
    })
    socket.on('error', () => {})
  })
  const upstreamPort = await listen(server)
  const proxy = new SwitchboardProxy()
  t.after(async () => {
    await proxy.dispose()
    await closeServer(server)
  })
  proxy.requestedPort = 0
  proxy.setTarget('127.0.0.1', upstreamPort)
  await proxy.start()

  const client = net.createConnection({ host: '127.0.0.1', port: proxy.boundPort!, allowHalfOpen: true })
  const response = await new Promise<string>((resolve, reject) => {
    let text = ''
    client.on('data', (c) => { text += c.toString('utf8') })
    client.on('end', () => { client.end(); resolve(text) })
    client.on('error', reject)
    client.once('connect', () => {
      client.write('GET / HTTP/1.0\r\n\r\n')
      client.end()
    })
  })
  assert.match(response, /200 OK/)
  assert.match(received, /GET \/ HTTP/)
  await waitFor(() => proxy.snapshot().activeConnections === 0)
})

test('setFront rolls back cleanly on EADDRINUSE and keeps serving on the old front door', async (t) => {
  const a = await startTagServer('A')
  const blocker = net.createServer()
  const blockedPort = await listen(blocker)
  const proxy = new SwitchboardProxy()
  t.after(async () => {
    await proxy.dispose()
    await closeServer(blocker)
    await a.close()
  })

  proxy.requestedPort = 0
  proxy.setTarget('127.0.0.1', a.port)
  await proxy.start()
  const originalPort = proxy.boundPort!

  await assert.rejects(
    proxy.setFront({ host: '127.0.0.1', port: blockedPort }),
    (err: unknown) => (err as SwitchboardError).code === 'EADDRINUSE' && /Kept previous front door/.test((err as Error).message),
  )
  assert.equal(proxy.running, true)
  assert.equal(proxy.boundPort, originalPort)

  const c = await connectClient(originalPort)
  assert.equal(await exchange(c, 'still-works'), 'A:still-works')
  c.destroy()

  // Move to a free port: old listener stops accepting, new one serves.
  const probe = net.createServer()
  const freePort = await listen(probe)
  await closeServer(probe)

  await proxy.setFront({ host: '127.0.0.1', port: freePort })
  assert.equal(proxy.boundPort, freePort)
  const c2 = await connectClient(freePort)
  assert.equal(await exchange(c2, 'moved'), 'A:moved')
  c2.destroy()

  await assert.rejects(connectClient(originalPort), (err: unknown) => (err as NodeJS.ErrnoException).code === 'ECONNREFUSED')

  await assert.rejects(
    proxy.setFront({ host: '127.0.0.1', port: a.port }),
    (err: unknown) => (err as SwitchboardError).code === 'SELF_LOOP',
  )

  // stop releases port and disconnects active connections; start restores.
  const c3 = await connectClient(freePort)
  await exchange(c3, 'one')
  await proxy.stop()
  assert.equal(proxy.running, false)
  assert.equal(proxy.snapshot().activeConnections, 0)
  await assert.rejects(connectClient(freePort), (err: unknown) => (err as NodeJS.ErrnoException).code === 'ECONNREFUSED')

  await proxy.start()
  assert.equal(proxy.running, true)
  assert.equal(proxy.boundPort, freePort)
  const c4 = await connectClient(freePort)
  assert.equal(await exchange(c4, 'restarted'), 'A:restarted')
  c4.destroy()

  const dead = net.createServer()
  const deadPort = await listen(dead)
  await closeServer(dead)
  proxy.setTarget('127.0.0.1', deadPort)
  const failing = await connectClient(freePort)
  await new Promise<void>((resolve) => {
    if (failing.destroyed) resolve()
    else failing.once('close', () => resolve())
  })
  assert.ok(proxy.snapshot().failedTotal >= 1)
})
