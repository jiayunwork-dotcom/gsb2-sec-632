// 列出最近一次发布直接用到的文案（产物名 file、来源 source、文案名 key）。
// 数据来自发布时写入的清单，不再依赖 sourcemap。
import { existsSync, readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { MANIFEST_FILE } from './release.mjs'

export function proof() {
  if (!existsSync(MANIFEST_FILE)) {
    throw new Error('还没有发布记录，请先执行 npm run build')
  }
  const manifest = JSON.parse(readFileSync(MANIFEST_FILE, 'utf8'))
  const seen = new Set()
  const rows = []
  for (const row of manifest.entries) {
    const sig = `${row.file}\u0000${row.source}\u0000${row.key}`
    if (seen.has(sig)) continue
    seen.add(sig)
    rows.push({ file: row.file, source: row.source, key: row.key })
  }
  rows.sort((a, b) =>
    a.file === b.file
      ? a.source === b.source
        ? a.key.localeCompare(b.key)
        : a.source.localeCompare(b.source)
      : a.file.localeCompare(b.file),
  )
  return rows
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log(JSON.stringify(proof()))
}
