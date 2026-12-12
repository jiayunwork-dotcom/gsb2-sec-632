import test from 'node:test'
import assert from 'node:assert/strict'
import {
  createResolver,
  isViteKey,
  parseEnvText,
  withOverrides,
  EnvError,
} from '../scripts/env.mjs'

test('合法文案名只含 VITE_ 前缀与大写字母数字下划线', () => {
  assert.equal(isViteKey('VITE_HALL'), true)
  assert.equal(isViteKey('VITE_A1'), true)
  assert.equal(isViteKey('HALL'), false)
  assert.equal(isViteKey('vite_hall'), false)
  assert.equal(isViteKey('VITE_大厅'), false)
})

test('dotenv 文本解析忽略空行注释并去引号', () => {
  const parsed = parseEnvText(
    ['# 注释', '', 'VITE_A=甲', 'VITE_B="乙"', "VITE_C='丙'", 'ILLEGAL=丁'].join('\n'),
  )
  assert.deepEqual(parsed, { VITE_A: '甲', VITE_B: '乙', VITE_C: '丙' })
})

test('引用可以写在后面、多层引用、反复引用同一项', () => {
  const defs = {
    VITE_HEADING: '${VITE_SHOW}·${VITE_HALL}',
    VITE_BANNER: '${VITE_HEADING}展讯',
    VITE_SHOW: '河流',
    VITE_HALL: '芦花馆',
    VITE_PASS: '${VITE_HALL}${VITE_HALL}',
  }
  const resolver = createResolver(defs)
  assert.equal(resolver.resolve('VITE_BANNER'), '河流·芦花馆展讯')
  assert.equal(resolver.resolve('VITE_PASS'), '芦花馆芦花馆')
})

test('引用到缺稿项抛 EnvError', () => {
  const resolver = createResolver({ VITE_A: '${VITE_MISSING}' })
  assert.throws(() => resolver.resolve('VITE_A'), (err) => {
    assert.ok(err instanceof EnvError)
    assert.match(err.message, /VITE_MISSING/)
    return true
  })
})

test('循环引用（含自引用和多环）抛 EnvError', () => {
  assert.throws(
    () => createResolver({ VITE_A: '${VITE_A}' }).resolve('VITE_A'),
    EnvError,
  )
  assert.throws(
    () =>
      createResolver({
        VITE_A: '${VITE_B}',
        VITE_B: '${VITE_C}',
        VITE_C: '${VITE_A}',
      }).resolve('VITE_A'),
    EnvError,
  )
})

test('没被查询触及的缺稿和循环不碍事', () => {
  const defs = {
    VITE_OK: '正常',
    VITE_GONE: '${VITE_NO_SUCH_KEY}',
    VITE_C1: '${VITE_C2}',
    VITE_C2: '${VITE_C1}',
  }
  const resolver = createResolver(defs)
  assert.equal(resolver.resolve('VITE_OK'), '正常')
})

test('试改覆盖只替换指定项，其余保持定稿原文', () => {
  const finalized = { VITE_HALL: '陶仓', VITE_PASS: '${VITE_HALL}入场券' }
  const trial = withOverrides(finalized, { VITE_HALL: '旧码头' })
  assert.equal(createResolver(trial).resolve('VITE_PASS'), '旧码头入场券')
  assert.equal(createResolver(finalized).resolve('VITE_PASS'), '陶仓入场券')
})
