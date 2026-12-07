/**
 * 把 import-recipes/build.ts（及其依赖的系统 core 代码）打包后执行：
 *   node scripts/import-recipes/run.mjs [输出路径.json]
 *
 * esbuild / vite 都不是本脚本的直接依赖，这里借 vite 的依赖树拿到 esbuild。
 */
import { createRequire } from 'node:module'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const require = createRequire(import.meta.url)
const viteRequire = createRequire(require.resolve('vite/package.json', { paths: [root] }))
const esbuild = viteRequire('esbuild')

const outDir = mkdtempSync(join(tmpdir(), 'cookbook-import-'))
const outFile = join(outDir, 'build.mjs')

try {
  await esbuild.build({
    entryPoints: [join(root, 'scripts/import-recipes/build.ts')],
    outfile: outFile,
    bundle: true,
    platform: 'node',
    format: 'esm',
    target: 'node20',
    alias: { '@': join(root, 'src') },
    logLevel: 'error',
  })
  await import(pathToFileURL(outFile).href)
} finally {
  rmSync(outDir, { recursive: true, force: true })
}
