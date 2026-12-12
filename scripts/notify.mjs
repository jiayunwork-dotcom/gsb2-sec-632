// 查询某项文案的试改会影响哪些印制组。
// 只接受这一项的改稿（命令环境 / .env / .env.local / .env.[mode].local），
// 其他项一律照发布时定稿的值。输出与 proof 相同的 JSON 行。
import { existsSync, readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import {
  createResolver,
  isViteKey,
  loadOverrides,
  withOverrides,
} from './env.mjs'
import { MANIFEST_FILE } from './release.mjs'
import { proof } from './proof.mjs'

const REFERENCE_RE = /\$\{(VITE_[A-Z0-9_]+)\}/g

/**
 * 按“未展开的原文定义”建立引用图，返回直接用字里所有（直接或间接）
 * 依赖 changedKey 的文案名。只做图遍历，不展开值，
 * 因此没被用到的缺稿或循环不会在这里报错。
 */
function affectedKeys(defs, directKeys, changedKey) {
  const dependsOn = new Map()
  for (const key of Object.keys(defs)) {
    dependsOn.set(key, [...defs[key].matchAll(REFERENCE_RE)].map((m) => m[1]))
  }
  const affected = new Set()
  const visit = (key, trail) => {
    if (trail.has(key)) return // 环上的引用关系已在沿途记录，无需再走
    const next = new Set(trail)
    next.add(key)
    for (const ref of dependsOn.get(key) ?? []) {
      if (ref === changedKey || affected.has(ref)) {
        affected.add(key)
      } else if (!next.has(ref)) {
        visit(ref, next)
        if (affected.has(ref)) affected.add(key)
      }
    }
  }
  for (const key of directKeys) visit(key, new Set())
  affected.add(changedKey) // 查询项自身若也是直接用字，同样要通知
  return affected
}

export function notify(root, key) {
  if (!key) throw new Error('请给出改动的文案名')
  if (!isViteKey(key)) {
    throw new Error(`文案名须为 VITE_ 开头的大写字母、数字和下划线：${key}`)
  }
  if (!existsSync(MANIFEST_FILE)) {
    throw new Error('还没有发布记录，请先执行 npm run build')
  }
  const manifest = JSON.parse(readFileSync(MANIFEST_FILE, 'utf8'))
  const overrides = loadOverrides(root, manifest.mode)

  // 只取查询项这一条试改，其他项保持发布时的定稿原文。
  const trialDefs = withOverrides(
    manifest.finalized,
    Object.hasOwn(overrides, key) ? { [key]: overrides[key] } : {},
  )
  const releaseResolver = createResolver(manifest.finalized)
  const trialResolver = createResolver(trialDefs)

  // 实际查询触及的缺稿或循环引用才报错；没用到的不碍事。
  const releaseValue = releaseResolver.resolve(key)
  const trialValue = trialResolver.resolve(key)
  if (trialValue === releaseValue) return []

  const rows = proof()
  const directKeys = new Set(rows.map((row) => row.key))
  const affected = affectedKeys(manifest.finalized, directKeys, key)
  return rows.filter((row) => affected.has(row.key))
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log(JSON.stringify(notify(process.cwd(), process.argv[2])))
}
