/** Build the TypeScript Host and Client sources into self-contained distributable artifacts. */

import { build } from 'esbuild'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs/promises'
import path from 'node:path'
import vm from 'node:vm'
import { fileURLToPath } from 'node:url'
import { PACKAGE_NAME } from '../src/shared/protocol.ts'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const distDir = path.join(root, 'dist')

async function buildHost(): Promise<void> {
  const outfile = path.join(distDir, 'index.js')
  await build({
    entryPoints: [path.join(root, 'src/host/index.ts')],
    outfile,
    bundle: true,
    platform: 'node',
    format: 'esm',
    target: 'node22',
    sourcemap: false,
    legalComments: 'eof',
    logLevel: 'warning',
  })

  const code = await fs.readFile(outfile, 'utf8')
  const imports = [...code.matchAll(/\bfrom\s*["']([^"']+)["']/g)].map((m) => m[1])
  for (const spec of imports) {
    if (!spec.startsWith('node:')) {
      throw new Error(`Host bundle contains non-builtin import "${spec}" — packages must be self-contained.`)
    }
  }
  execFileSync(process.execPath, ['--check', outfile], { stdio: 'pipe' })
  console.log(`Built dist/index.js (${Buffer.byteLength(code)} bytes, external imports: ${[...new Set(imports)].join(', ') || 'none'})`)
}

async function buildClient(): Promise<void> {
  const result = await build({
    entryPoints: [path.join(root, 'src/client/index.tsx')],
    bundle: true,
    platform: 'browser',
    format: 'cjs',
    target: 'es2022',
    jsx: 'automatic',
    external: ['react', 'react/jsx-runtime'],
    write: false,
    sourcemap: false,
    legalComments: 'eof',
    logLevel: 'warning',
  })
  const inner = result.outputFiles[0].text

  const requires = [...inner.matchAll(/\brequire\(\s*["']([^"']+)["']\s*\)/g)].map((m) => m[1])
  for (const spec of requires) {
    if (spec !== 'react' && spec !== 'react/jsx-runtime') {
      throw new Error(`Client bundle requested non-baseline module "${spec}"; only react is allowed.`)
    }
  }

  const wrapped = `window.__ModuleLoader__.load({
  id: ${JSON.stringify(PACKAGE_NAME)},
  factory(require) {
    var module = { exports: {} };
    var exports = module.exports;
${inner}
    return module.exports;
  }
});
`
  new vm.Script(wrapped, { filename: 'dist/client.js' }) // syntax check without executing browser globals
  const outfile = path.join(distDir, 'client.js')
  await fs.writeFile(outfile, wrapped, 'utf8')
  console.log(`Built dist/client.js (${Buffer.byteLength(wrapped)} bytes, externals: ${[...new Set(requires)].join(', ') || 'none'})`)
}

await fs.mkdir(distDir, { recursive: true })
await Promise.all([buildHost(), buildClient()])
