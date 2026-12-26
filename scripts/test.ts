/** Bundle TypeScript tests with esbuild and execute them with `node --test`. */

import { build } from 'esbuild'
import { spawn } from 'node:child_process'
import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

// Ensure tests always verify freshly built bundles.
await import('./build.ts')

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const testsDir = path.join(root, 'tests')
const outDir = path.join(root, '.test-build')
const files = (await fs.readdir(testsDir)).filter((f) => f.endsWith('.test.ts')).sort()
if (!files.length) throw new Error('No TypeScript test files found in tests/')

// Bundle into a workspace-local directory so spawned test workers always share the same view of the files.
await fs.rm(outDir, { recursive: true, force: true })
await fs.mkdir(outDir, { recursive: true })

try {
  const outFiles: string[] = []
  await Promise.all(files.map(async (file) => {
    const outfile = path.join(outDir, file.replace(/\.ts$/, '.mjs'))
    await build({
      entryPoints: [path.join(testsDir, file)],
      outfile,
      bundle: true,
      platform: 'node',
      format: 'esm',
      target: 'node22',
      packages: 'external',
      logLevel: 'warning',
    })
    outFiles.push(outfile)
  }))
  outFiles.sort()

  const env: NodeJS.ProcessEnv = { ...process.env }
  for (const key of ['http_proxy', 'https_proxy', 'HTTP_PROXY', 'HTTPS_PROXY', 'all_proxy', 'ALL_PROXY']) {
    delete env[key]
  }

  const code = await new Promise<number>((resolve, reject) => {
    const child = spawn(process.execPath, ['--test', '--test-reporter=spec', ...outFiles], {
      cwd: root,
      env,
      stdio: 'inherit',
    })
    const watchdog = setTimeout(() => {
      child.kill('SIGKILL')
      console.error('Test run exceeded 60s watchdog; killed.')
      resolve(1)
    }, 60_000)
    child.once('error', (err) => {
      clearTimeout(watchdog)
      reject(err)
    })
    child.once('exit', (exitCode) => {
      clearTimeout(watchdog)
      resolve(exitCode ?? 1)
    })
  })
  process.exitCode = code
} finally {
  await fs.rm(outDir, { recursive: true, force: true })
}
