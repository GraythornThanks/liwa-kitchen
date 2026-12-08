import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'

const ROOT = path.resolve(new URL('..', import.meta.url).pathname)
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'))
const gradle = fs.readFileSync(path.join(ROOT, 'android/app/build.gradle'), 'utf8')

const version = String(pkg.version || '1.0.0').trim()
const codeMatch = gradle.match(/versionCode\s+(\d+)/)
const versionCode = codeMatch ? Number(codeMatch[1]) : 1
const tag = `v${version}`

const apkInput = path.resolve(
  process.argv[2] || path.join(ROOT, 'android/app/build/outputs/apk/debug/app-debug.apk'),
)
if (!fs.existsSync(apkInput)) {
  console.error(`APK not found: ${apkInput}`)
  process.exit(1)
}

const publicOrigin = (
  process.env.PUBLIC_WEB_ORIGIN
  || process.env.VITE_PUBLIC_WEB_ORIGIN
  || 'http://134.175.43.231:29878'
).replace(/\/+$/, '')

const githubRepo = process.env.GITHUB_REPO || 'GraythornThanks/liwa-kitchen'
const notes =
  process.env.RELEASE_NOTES
  || '引入完善的账号与访问令牌认证系统，维护统一版本号，并支持 Android 客户端内直接检查、下载与安装最新安装包。'

const outDir = path.join(ROOT, 'dist-release')
fs.mkdirSync(outDir, { recursive: true })

const apkFileName = `liwa-kitchen-${tag}.apk`
const apkOutPath = path.join(outDir, apkFileName)
fs.copyFileSync(apkInput, apkOutPath)

const buf = fs.readFileSync(apkOutPath)
const sha256 = crypto.createHash('sha256').update(buf).digest('hex')
const sizeBytes = buf.length

const manifest = {
  version,
  versionCode,
  tag,
  publishedAt: new Date().toISOString(),
  fileName: apkFileName,
  sizeBytes,
  sha256,
  apkUrl: `${publicOrigin}/downloads/${apkFileName}`,
  latestUrl: `${publicOrigin}/downloads/liwa-kitchen.apk`,
  githubReleaseUrl: `https://github.com/${githubRepo}/releases/download/${tag}/${apkFileName}`,
  githubPageUrl: `https://github.com/${githubRepo}/releases/tag/${tag}`,
  notes,
}

const manifestPath = path.join(outDir, 'version.json')
fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8')

console.log(JSON.stringify({ ok: true, apkOutPath, manifestPath, manifest }, null, 2))
