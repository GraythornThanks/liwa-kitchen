import fs from 'node:fs'
import path from 'node:path'

const ROOT = path.resolve(new URL('..', import.meta.url).pathname)
const pkgPath = path.join(ROOT, 'package.json')
const gradlePath = path.join(ROOT, 'android/app/build.gradle')

const arg = (process.argv[2] || '').trim()
if (!arg) {
  console.error('Usage: node scripts/bump-version.mjs <patch|minor|major|x.y.z> [--code <n>]')
  process.exit(1)
}

const codeIdx = process.argv.indexOf('--code')
const explicitCode = codeIdx >= 0 ? Number(process.argv[codeIdx + 1]) : null

const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'))
const currentVersion = String(pkg.version || '1.0.0').trim()
const parts = currentVersion.split('.').map(n => Number(n) || 0)

let nextVersion = arg
if (arg === 'patch') {
  nextVersion = `${parts[0]}.${parts[1]}.${(parts[2] || 0) + 1}`
} else if (arg === 'minor') {
  nextVersion = `${parts[0]}.${(parts[1] || 0) + 1}.0`
} else if (arg === 'major') {
  nextVersion = `${(parts[0] || 0) + 1}.0.0`
} else if (!/^\d+\.\d+\.\d+$/.test(arg)) {
  console.error(`Invalid version specifier: ${arg}`)
  process.exit(1)
}

let gradle = fs.readFileSync(gradlePath, 'utf8')
const codeMatch = gradle.match(/versionCode\s+(\d+)/)
const currentCode = codeMatch ? Number(codeMatch[1]) : 1
const nextCode =
  explicitCode && Number.isInteger(explicitCode) && explicitCode > 0
    ? explicitCode
    : currentCode + 1

pkg.version = nextVersion
fs.writeFileSync(pkgPath, `${JSON.stringify(pkg, null, 2)}\n`, 'utf8')

gradle = gradle
  .replace(/versionCode\s+\d+/, `versionCode ${nextCode}`)
  .replace(/versionName\s+"[^"]*"/, `versionName "${nextVersion}"`)
fs.writeFileSync(gradlePath, gradle, 'utf8')

console.log(
  JSON.stringify(
    {
      previousVersion: currentVersion,
      version: nextVersion,
      previousVersionCode: currentCode,
      versionCode: nextCode,
      tag: `v${nextVersion}`,
    },
    null,
    2,
  ),
)
