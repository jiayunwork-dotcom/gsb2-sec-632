import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const root = join(new URL('..', import.meta.url).pathname)

/** 读取发布插件写出的清单（路径在 dist 之外，不属于公开产物）。 */
export function manifestFor(mode) {
  const manifest = JSON.parse(
    readFileSync(join(root, '.proof', 'manifest.json'), 'utf8'),
  )
  if (manifest.mode !== mode) {
    throw new Error(`清单 mode 为 ${manifest.mode}，期望 ${mode}`)
  }
  return manifest
}
