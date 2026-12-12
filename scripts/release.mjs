// 发布构建插件：
// 1. 发布期（production / winter）只认 .env.[mode] 定稿，
//    .env、.env.local、.env.[mode].local、命令环境里的同名试排字一律不进产物；
// 2. 发布产物不允许出现映射文件、映射链接或源码原文；
// 3. 记录本次发布直接用到的文案清单，供 proof / notify 使用。
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createResolver, isViteKey, loadFinalized } from './env.mjs'

export const RELEASE_MODES = new Set(['production', 'winter'])
export const PROOF_DIR = join(
  dirname(fileURLToPath(import.meta.url)),
  '..',
  '.proof',
)
export const MANIFEST_FILE = join(PROOF_DIR, 'manifest.json')

const ENV_USE_RE = /import\.meta\.env\.(VITE_[A-Z0-9_]+)/g
const HTML_ENV_RE = /%(VITE_[A-Z0-9_]+)%/g
const SOURCING_URL_RE = /\n?\/\/[#@]\s*sourceMappingURL=[^\n]*/g

function relativeSource(root, id) {
  const rel = relative(root, id).replaceAll('\\', '/')
  const at = rel.indexOf('src/')
  return at >= 0 ? rel.slice(at) : rel
}

export function releaseCopyPlugin(root, mode) {
  const isRelease = RELEASE_MODES.has(mode)
  const finalized = isRelease ? loadFinalized(root, mode) : {}
  const resolver = createResolver(finalized)
  const define = {}
  for (const key of Object.keys(finalized)) {
    if (isViteKey(key)) {
      define[`import.meta.env.${key}`] = JSON.stringify(resolver.resolve(key))
    }
  }

  return {
    name: 'tour-release',
    // 在 config 阶段就定稿 define：HTML 的 %VITE_X% 替换与 JS 的
    // import.meta.env.VITE_X 静态替换都读这份值，命令环境的同名项被覆盖。
    config() {
      if (!isRelease) return {}
      return { define, build: { sourcemap: false } }
    },
    configResolved(config) {
      // 再兜一道，确保 env 视图也是定稿值。
      if (!isRelease) return
      config.env = { ...config.env }
      for (const key of Object.keys(finalized)) {
        if (isViteKey(key)) config.env[key] = resolver.resolve(key)
      }
      config.build = { ...config.build, sourcemap: false }
      const client = config.environments?.client
      if (client?.build) client.build = { ...client.build, sourcemap: false }
    },
    generateBundle(_options, bundle) {
      if (!isRelease) return
      const rows = []
      const seen = new Set()
      const addRow = (file, source, key) => {
        const sig = `${file}\u0000${source}\u0000${key}`
        if (seen.has(sig)) return
        seen.add(sig)
        rows.push({ file, source, key })
      }

      // HTML 里的 %VITE_X%（页面标题）。
      const htmlSource = relativeSource(root, join(root, 'index.html'))
      const htmlText = readFileSync(join(root, 'index.html'), 'utf8')
      for (const hit of htmlText.matchAll(HTML_ENV_RE)) {
        addRow('index.html', htmlSource, hit[1])
      }

      // 脚本里的 import.meta.env.VITE_X，按实际落点的产物记录。
      for (const [fileName, output] of Object.entries(bundle)) {
        if (output.type !== 'chunk') continue
        const modules = output.modules || {}
        for (const id of Object.keys(modules)) {
          if (!id.replaceAll('\\', '/').includes('/src/')) continue
          const text = readFileSync(id, 'utf8')
          const source = relativeSource(root, id)
          for (const hit of text.matchAll(ENV_USE_RE)) {
            addRow(fileName, source, hit[1])
          }
        }
      }
      rows.sort((a, b) =>
        a.file === b.file
          ? a.source === b.source
            ? a.key.localeCompare(b.key)
            : a.source.localeCompare(b.source)
          : a.file.localeCompare(b.file),
      )

      // 强制清掉一切映射产物与映射链接（即使外部强行开了 sourcemap）。
      for (const [fileName, output] of Object.entries(bundle)) {
        if (fileName.endsWith('.map')) {
          delete bundle[fileName]
          continue
        }
        if (output.type === 'chunk' && typeof output.code === 'string') {
          output.code = output.code.replace(SOURCING_URL_RE, '')
        } else if (
          output.type === 'asset' &&
          typeof output.source === 'string'
        ) {
          output.source = output.source.replace(SOURCING_URL_RE, '')
        }
      }

      mkdirSync(PROOF_DIR, { recursive: true })
      writeFileSync(
        MANIFEST_FILE,
        JSON.stringify(
          {
            mode,
            builtAt: new Date().toISOString(),
            finalized,
            entries: rows,
          },
          null,
          2,
        ),
      )
    },
  }
}
