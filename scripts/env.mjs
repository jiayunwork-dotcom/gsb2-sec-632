// 展务文案（VITE_ 环境变量）的读取与引用展开。
// 定稿文件格式：每行 `VITE_名称=值`，值里可用 ${VITE_名称} 引用其他项。
import { readFileSync } from 'node:fs'
import { existsSync } from 'node:fs'

const VITE_PREFIX = 'VITE_'
const REFERENCE_RE = /\$\{(VITE_[A-Z0-9_]+)\}/g

/** 只接受 VITE_ 开头的合法文案名（大写字母、数字、下划线）。 */
export function isViteKey(key) {
  return typeof key === 'string' && /^VITE_[A-Z0-9_]+$/.test(key)
}

/** 解析一份 dotenv 风格文本：每行 KEY=VALUE，忽略空行与注释。 */
export function parseEnvText(text) {
  const result = {}
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim()
    if (!line || line.startsWith('#')) continue
    const eq = line.indexOf('=')
    if (eq < 0) continue
    const key = line.slice(0, eq).trim()
    if (!isViteKey(key)) continue
    let value = line.slice(eq + 1).trim()
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1)
    }
    result[key] = value
  }
  return result
}

function readEnvFile(file) {
  try {
    return parseEnvText(readFileSync(file, 'utf8'))
  } catch (error) {
    if (error.code === 'ENOENT') return {}
    throw error
  }
}

/**
 * 试排覆盖值（不含定稿）。沿用 Vite 的合并顺序，后者覆盖前者：
 * .env -> .env.local -> .env.[mode].local -> 命令环境（process.env）。
 */
export function loadOverrides(root, mode) {
  const merged = {}
  for (const file of [
    `${root}/.env`,
    `${root}/.env.local`,
    `${root}/.env.${mode}.local`,
  ]) {
    if (existsSync(file)) Object.assign(merged, readEnvFile(file))
  }
  for (const [key, value] of Object.entries(process.env)) {
    if (isViteKey(key) && value !== undefined) merged[key] = value
  }
  return merged
}

/** 只读取指定 mode 的定稿文件 .env.[mode]。 */
export function loadFinalized(root, mode) {
  return readEnvFile(`${root}/.env.${mode}`)
}

export class EnvError extends Error {
  constructor(message) {
    super(message)
    this.name = 'EnvError'
  }
}

/**
 * 带引用展开、缺稿与循环检测的解析器。
 * 文案可以引用写在后面的项，也可以多层引用或反复引用同一项。
 */
export function createResolver(defs) {
  const resolved = new Map()
  const visiting = new Set()

  function resolve(key) {
    if (resolved.has(key)) return resolved.get(key)
    if (!Object.hasOwn(defs, key)) {
      throw new EnvError(`缺稿：${key}`)
    }
    if (visiting.has(key)) {
      throw new EnvError(`循环引用：${[...visiting, key].join(' -> ')}`)
    }
    visiting.add(key)
    const value = defs[key]
    const out = value.replace(REFERENCE_RE, (match, ref) => resolve(ref))
    visiting.delete(key)
    resolved.set(key, out)
    return out
  }

  return {
    resolve,
    /** 只展开实际查询到的项；未触及的缺稿/循环不报错。 */
    resolveAll(keys) {
      const values = {}
      for (const key of keys) values[key] = resolve(key)
      return values
    },
  }
}

/** 把试改覆盖值叠到定稿原文上（只替换查询项的定义，其余照发布时的样子）。 */
export function withOverrides(finalized, overrides) {
  return { ...finalized, ...overrides }
}
