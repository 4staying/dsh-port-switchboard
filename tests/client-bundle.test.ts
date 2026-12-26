import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import path from 'node:path'
import test from 'node:test'
import vm from 'node:vm'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

test('built dist/client.js registers with ModuleLoader and mounts sidebar/main slots cleanly', async () => {
  const code = await fs.readFile(path.join(root, 'dist/client.js'), 'utf8')
  interface ModuleRegistration {
    id: string
    factory: (req: (spec: string) => unknown) => Record<string, unknown>
  }
  const holder: { registration?: ModuleRegistration } = {}

  const appendedStyles: Array<{ remove: () => void; textContent: string }> = []
  const fakeDocument = {
    createElement: () => {
      const node = {
        textContent: '',
        setAttribute: () => {},
        remove: () => {
          const idx = appendedStyles.indexOf(node)
          if (idx !== -1) appendedStyles.splice(idx, 1)
        },
      }
      return node
    },
    head: {
      appendChild: (node: { textContent: string; remove: () => void }) => { appendedStyles.push(node) },
    },
  }

  vm.runInNewContext(code, {
    window: {
      __ModuleLoader__: {
        load: (reg: ModuleRegistration) => { holder.registration = reg },
      },
    },
    document: fakeDocument,
    console,
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
  }, { filename: 'dist/client.js' })

  const registration = holder.registration
  assert.ok(registration, 'ModuleLoader.load was not called')
  assert.equal(registration.id, 'dsh-port-switchboard')

  const reactStub = {
    useState: (init: unknown) => [typeof init === 'function' ? (init as () => unknown)() : init, () => {}],
    useEffect: () => {},
    useRef: (init: unknown) => ({ current: init }),
    useMemo: (fn: () => unknown) => fn(),
    useCallback: (fn: unknown) => fn,
  }
  const jsxStub = { jsx: () => ({}), jsxs: () => ({}), Fragment: 'Fragment' }
  const plugin = registration.factory((spec: string) => {
    if (spec === 'react') return reactStub
    if (spec === 'react/jsx-runtime') return jsxStub
    throw new Error(`Unexpected module request: ${spec}`)
  })

  assert.equal(Array.isArray(plugin.inject), true)
  assert.equal((plugin.inject as string[]).join(','), 'slots,locale,connection')
  assert.equal(typeof plugin.apply, 'function')

  const registeredSlots: Array<{ options: Record<string, unknown>; component: unknown }> = []
  const cleanups: Array<() => void> = []
  const dictsRegistered: Record<string, Record<string, Record<string, string>>> = {}
  const fakeCtx = {
    effect(cb: () => unknown) {
      const cleanup = cb()
      if (typeof cleanup === 'function') cleanups.push(cleanup as () => void)
    },
    get(name: string) {
      if (name === 'connection') {
        return { rpc: { call: async () => ({ ok: true, value: {} }) } }
      }
      if (name === 'layout') {
        return { panelInfo: { getSnapshot: () => ({ activePanelId: null }), subscribe: () => () => {} }, selectPanel: () => {} }
      }
      return undefined
    },
    locale: {
      register(ns: string, dicts: Record<string, Record<string, string>>) {
        dictsRegistered[ns] = dicts
        return () => {}
      },
      bind() {
        return (key: string) => key
      },
      subscribe() { return () => {} },
    },
    slots: {
      inject(key: string, cb: () => unknown) { cb(); return () => {} },
      register(options: Record<string, unknown>, component: unknown) {
        registeredSlots.push({ options, component })
        return () => {}
      },
    },
  }

  ;(plugin.apply as (ctx: unknown) => void)(fakeCtx)

  assert.ok(dictsRegistered.portSwitchboard)
  assert.ok(dictsRegistered.portSwitchboard.zh)
  assert.ok(dictsRegistered.portSwitchboard.en)
  assert.equal(appendedStyles.length, 1)
  assert.match(appendedStyles[0].textContent, /--dsw-alias-/)

  const sidebar = registeredSlots.find((r) => r.options.name === 'sidebar.panellist')
  const main = registeredSlots.find((r) => r.options.name === 'main')
  assert.ok(sidebar, 'sidebar.panellist registration missing')
  assert.equal(sidebar!.options.id, 'dsh-port-switchboard')
  assert.equal(typeof sidebar!.options.label, 'function')
  assert.equal((sidebar!.options.label as () => string)(), 'panel')
  assert.ok(main, 'main registration missing')
  assert.equal(main!.options.key, 'dsh-port-switchboard')
  assert.equal(typeof main!.options.inject, 'function')
  const injected = (main!.options.inject as () => Record<string, unknown>)()
  assert.equal(typeof injected.api, 'object')
  assert.equal(typeof injected.isActive, 'function')

  // All registered effect cleanups run without throwing (styles removed, panel navigation left if active).
  for (const cleanup of cleanups.splice(0).reverse()) cleanup()
  assert.equal(appendedStyles.length, 0)
})
