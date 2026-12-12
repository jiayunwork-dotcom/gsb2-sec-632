import test from 'node:test'
import assert from 'node:assert/strict'
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { manifestFor } from './manifest-support.js'

const root = join(new URL('..', import.meta.url).pathname)
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm'
const DUMMY = {
  VITE_HEADING: '试排标题XYZ',
  VITE_BANNER: '试排横幅XYZ',
  VITE_PASS: '试排票XYZ',
  VITE_GUIDE: '试排交通XYZ',
}

function run(args, options = {}) {
  return spawnSync(npm, ['--silent', ...args], {
    cwd: root,
    encoding: 'utf8',
    env: { ...process.env, ...(options.env || {}) },
  })
}

function writeLocalFiles(files) {
  for (const [name, content] of Object.entries(files)) {
    writeFileSync(join(root, name), content)
  }
}

function removeLocalFiles(names) {
  for (const name of names) rmSync(join(root, name), { force: true })
}

function listDist() {
  return readdirSync(join(root, 'dist'), { recursive: true })
    .map(String)
    .filter((rel) => statSync(join(root, 'dist', rel)).isFile())
}

function readDistText() {
  const out = []
  for (const rel of listDist()) {
    if (rel.endsWith('.map')) continue
    const file = join(root, 'dist', rel)
    out.push(`${rel}\n${readFileSync(file, 'utf8')}`)
  }
  return out.join('\n')
}

const localFiles = ['.env', '.env.local', '.env.production.local', '.env.winter.local']

// 本文件共用同一套 dist / .proof / 本机文案文件，整文件串行执行。
test.describe('发布与校样回归', { concurrency: 1 }, () => {
test.beforeEach(() => removeLocalFiles(localFiles))
test.after(() => {
  removeLocalFiles(localFiles)
  rmSync(join(root, '.proof'), { recursive: true, force: true })
  rmSync(join(root, 'dist'), { recursive: true, force: true })
})

test('常展发布：四处试排来源的同名试排字都不进 dist，且无映射与源码原文', () => {
  writeLocalFiles({
    '.env': `VITE_HEADING=${DUMMY.VITE_HEADING}\n`,
    '.env.local': `VITE_BANNER=${DUMMY.VITE_BANNER}\n`,
    '.env.production.local': `VITE_PASS=${DUMMY.VITE_PASS}\n`,
  })
  const build = run(['run', 'build'], { env: { VITE_GUIDE: DUMMY.VITE_GUIDE } })
  assert.equal(build.status, 0, build.stderr)

  const distText = readDistText()
  for (const value of Object.values(DUMMY)) {
    assert.ok(!distText.includes(value), `试排字漏进产物：${value}`)
  }
  assert.ok(!listDist().some((f) => f.endsWith('.map')), '发布产物含 .map')
  assert.ok(!distText.includes('sourceMappingURL'), '发布产物含映射链接')
  assert.ok(!distText.includes('src/'), '发布产物含源码路径')

  // 定稿四处文案分别落在标题、横幅、票面、交通提示。
  const html = readFileSync(join(root, 'dist', 'index.html'), 'utf8')
  assert.ok(html.includes('<title>纸上的河流·芦花馆</title>'))
  const guide = listDist().find((f) => f.startsWith('assets/guide-'))
  assert.ok(
    readFileSync(join(root, 'dist', guide), 'utf8').includes('芦花馆下车'),
  )
  const entry = listDist().find((f) => f.startsWith('assets/index-'))
  const entryText = readFileSync(join(root, 'dist', entry), 'utf8')
  assert.ok(entryText.includes('芦花馆展讯'))
  assert.ok(entryText.includes('芦花馆入场券'))
})

test('proof 按 JSON 格式列全最近一次发布的直接用字，三项相同才合成一行', () => {
  rmSync(join(root, '.proof'), { recursive: true, force: true })
  const missing = run(['run', 'proof'])
  assert.equal(missing.status, 1, '缺清单时应非零退出')
  const build = run(['run', 'build'])
  assert.equal(build.status, 0, build.stderr)

  const proof = run(['run', 'proof'])
  assert.equal(proof.status, 0, proof.stderr)
  const rows = JSON.parse(proof.stdout.trim())
  assert.deepEqual(
    rows,
    manifestFor('production').entries,
  )
  // 四项直接用字、JSON 三字段齐全。
  assert.equal(rows.length, 4)
  for (const row of rows) {
    assert.deepEqual(Object.keys(row).sort(), ['file', 'key', 'source'])
  }
  // 同一产物同一来源里两项文案各占一行，不被合并。
  const boardRows = rows.filter((r) => r.source === 'src/board.js')
  assert.deepEqual(
    boardRows.map((r) => r.key).sort(),
    ['VITE_BANNER', 'VITE_PASS'],
  )
})

test('常展改馆名：通知标题、横幅、票面三处，不通知交通组', () => {
  writeLocalFiles({
    '.env.local':
      'VITE_HALL=芦花新馆\nVITE_BANNER=其他改稿必须忽略\nVITE_GUIDE=交通改稿必须忽略\n',
  })
  const result = run(['run', 'notify', '--', 'VITE_HALL'])
  assert.equal(result.status, 0, result.stderr)
  const rows = JSON.parse(result.stdout.trim())
  assert.deepEqual(
    rows.map((r) => r.key).sort(),
    ['VITE_BANNER', 'VITE_HEADING', 'VITE_PASS'],
  )
  assert.ok(rows.every((r) => r.key !== 'VITE_GUIDE'))
  // 行必须是发布清单里的原行（深比较）。
  const manifestRows = manifestFor('production').entries
  for (const row of rows) {
    assert.ok(
      manifestRows.some((candidate) =>
        candidate.file === row.file &&
        candidate.source === row.source &&
        candidate.key === row.key),
    )
  }
})

test('常展馆名与站名同名：馆名改成引用站名时一处都不用通知', () => {
  writeLocalFiles({ '.env.local': 'VITE_HALL=${VITE_STOP}\n' })
  const result = run(['run', 'notify', '--', 'VITE_HALL'])
  assert.equal(result.status, 0, result.stderr)
  assert.deepEqual(JSON.parse(result.stdout.trim()), [])
})

test('冬展定稿独立：馆名引用站名要通知三处', () => {
  const build = run(['run', 'build', '--', '--mode', 'winter'])
  assert.equal(build.status, 0, build.stderr)
  assert.equal(manifestFor('winter').mode, 'winter')

  const html = readFileSync(join(root, 'dist', 'index.html'), 'utf8')
  assert.ok(html.includes('<title>火与釉·陶仓</title>'))

  writeLocalFiles({ '.env.winter.local': 'VITE_HALL=${VITE_STOP}\n' })
  const result = run(['run', 'notify', '--', 'VITE_HALL'])
  assert.equal(result.status, 0, result.stderr)
  const rows = JSON.parse(result.stdout.trim())
  assert.deepEqual(
    rows.map((r) => r.key).sort(),
    ['VITE_BANNER', 'VITE_HEADING', 'VITE_PASS'],
  )
  const manifestRows = manifestFor('winter').entries
  for (const row of rows) {
    assert.ok(
      manifestRows.some((candidate) =>
        candidate.file === row.file &&
        candidate.source === row.source &&
        candidate.key === row.key),
    )
  }
})

test('没变化的查询返回空数组', () => {
  writeLocalFiles({ '.env.local': 'VITE_GUIDE=旧码头下车\n' })
  const result = run(['run', 'notify', '--', 'VITE_GUIDE'])
  assert.equal(result.status, 0, result.stderr)
  assert.deepEqual(JSON.parse(result.stdout.trim()), [])
})

test('试改用到缺稿或循环引用时非零退出且不输出半张单', () => {
  const failingCases = [
    { '.env.local': 'VITE_HALL=${VITE_GONE}\n' },
    { '.env.local': 'VITE_HALL=${VITE_HALL}\n' },
    {
      '.env.local':
        'VITE_HALL=${VITE_X}\nVITE_X=${VITE_Y}\nVITE_Y=${VITE_X}\n',
    },
  ]
  for (const files of failingCases) {
    writeLocalFiles(files)
    const result = run(['run', 'notify', '--', 'VITE_HALL'])
    assert.notEqual(result.status, 0)
    assert.equal(result.stdout.trim(), '', '失败时不能给半张单')
  }
})

test('没用到的缺稿和循环不碍事', () => {
  writeLocalFiles({
    '.env.local':
      'VITE_GUIDE=旧码头下车\nVITE_EXTRA=${VITE_GONE}\nVITE_C1=${VITE_C2}\nVITE_C2=${VITE_C1}\n',
  })
  const result = run(['run', 'notify', '--', 'VITE_GUIDE'])
  assert.equal(result.status, 0, result.stderr)
  assert.deepEqual(JSON.parse(result.stdout.trim()), [])
})

test('notify 不改动发布内容，也不影响下一次试改', () => {
  const snapshot = listDist()
    .map((f) => `${f}:${readFileSync(join(root, 'dist', f), 'utf8')}`)
    .join('\n')
  const manifestBefore = readFileSync(
    join(root, '.proof', 'manifest.json'),
    'utf8',
  )
  writeLocalFiles({ '.env.local': 'VITE_HALL=芦花新馆\n' })
  const first = run(['run', 'notify', '--', 'VITE_HALL'])
  assert.equal(first.status, 0, first.stderr)
  const second = run(['run', 'notify', '--', 'VITE_HALL'])
  assert.equal(second.status, 0, second.stderr)
  assert.equal(first.stdout, second.stdout)

  const snapshotAfter = listDist()
    .map((f) => `${f}:${readFileSync(join(root, 'dist', f), 'utf8')}`)
    .join('\n')
  assert.equal(snapshot, snapshotAfter)
  assert.equal(
    manifestBefore,
    readFileSync(join(root, '.proof', 'manifest.json'), 'utf8'),
  )
})

test('临时展试排仍可用本机文案，默认不带映射，也不覆盖发布清单', () => {
  const outDir = mkdtempSync(join(tmpdir(), 'sample-dist-'))
  try {
    writeLocalFiles({
      '.env':
        'VITE_HALL=样品间\nVITE_STOP=电车站\nVITE_SHOW=版式预览\n' +
        'VITE_HEADING=${VITE_SHOW}·${VITE_HALL}\nVITE_BANNER=${VITE_HEADING}展讯\n' +
        'VITE_PASS=${VITE_HALL}入场券\nVITE_GUIDE=${VITE_STOP}下车\n',
    })
    const build = run([
      'run',
      'build',
      '--',
      '--mode',
      'sample',
      '--outDir',
      outDir,
      '--emptyOutDir',
    ])
    assert.equal(build.status, 0, build.stderr)
    const html = readFileSync(join(outDir, 'index.html'), 'utf8')
    assert.ok(html.includes('<title>版式预览·样品间</title>'))
    const files = readdirSync(outDir, { recursive: true }).map(String)
    assert.ok(!files.some((f) => f.endsWith('.map')))
    assert.ok(existsSync(join(root, '.proof', 'manifest.json')))
    assert.equal(manifestFor('winter').mode, 'winter')
  } finally {
    rmSync(outDir, { recursive: true, force: true })
  }
})

test('工作样可出 sourcemap，发布期 --sourcemap 仍被拦截', () => {
  const outDir = mkdtempSync(join(tmpdir(), 'work-dist-'))
  try {
    const work = run([
      'run',
      'build',
      '--',
      '--mode',
      'development',
      '--outDir',
      outDir,
      '--emptyOutDir',
      '--sourcemap',
    ])
    assert.equal(work.status, 0, work.stderr)
    assert.ok(
      readdirSync(outDir, { recursive: true }).some((f) => f.endsWith('.map')),
    )
  } finally {
    rmSync(outDir, { recursive: true, force: true })
  }

  const release = run(['run', 'build', '--', '--sourcemap'], {
    env: { VITE_HALL: '试排字Z' },
  })
  assert.equal(release.status, 0, release.stderr)
  assert.ok(!listDist().some((f) => f.endsWith('.map')))
  assert.ok(!readDistText().includes('sourceMappingURL'))
  assert.ok(!readDistText().includes('试排字Z'))
})

})
