import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync, readdirSync } from 'node:fs'

const root = new URL('../', import.meta.url)
const pkg = JSON.parse(readFileSync(new URL('package.json', root), 'utf8'))

test('发布元数据：三语 locale、图标、exports/files/engines 齐备', () => {
  for (const lang of ['en', 'zh', 'ja']) {
    const meta = JSON.parse(readFileSync(new URL(`locale/${lang}.json`, root), 'utf8')).meta
    assert.equal(typeof meta.title, 'string')
    assert.ok(meta.title.length > 0, `${lang} title 为空`)
    assert.equal(typeof meta.description, 'string')
    assert.ok(meta.description.length > 40, `${lang} description 太短`)
    assert.equal(meta.detail, undefined, 'README fallback 时不声明 meta.detail')
  }
  assert.equal(JSON.parse(readFileSync(new URL('locale/zh.json', root), 'utf8')).meta.title, '用量环')
  assert.ok(existsSync(new URL('icon.svg', root)))
  assert.ok(readFileSync(new URL('icon.svg', root), 'utf8').startsWith('<svg'))
  assert.ok(existsSync(new URL('assets/icon-180.png', root)))
  assert.equal(pkg.exports['./locale/*.json'], './locale/*.json')
  assert.equal(pkg.exports['./icon'], './icon.svg')
  assert.ok(pkg.files.includes('locale/*.json'))
  assert.ok(pkg.files.includes('icon.svg'))
  assert.ok(pkg.files.includes('docs'))
  assert.ok(pkg.files.includes('assets'))
  assert.equal(pkg.dsh.bundle.patch, './cordis.patch.yml')
  assert.equal(pkg.engines.dsh, '^0.4.0-rc.1')
  assert.equal(pkg.peerDependencies['@deepseek-ai/dsh-credentials'], '^0.4.0-rc.1')
  assert.equal(pkg.devDependencies['@deepseek-ai/dsh-credentials'], '0.4.0-rc.1')
  assert.equal(pkg.dependencies?.['@deepseek-ai/dsh-credentials'], undefined, '官方 dsh 包必须放 peerDependencies，不能放 dependencies')
  assert.ok(pkg.files.includes('lib/breeze-runtime.js'))
  assert.equal(pkg.publishConfig.access, 'public')
  assert.ok(existsSync(new URL('AGENTS.md', root)))
})

test('package.json 的 files 覆盖 lib/ 下全部模块（漏一个 = host 端 import 失败）', () => {
  const libFiles = readdirSync(new URL('lib/', root)).filter((f) => f.endsWith('.js')).map((f) => `lib/${f}`)
  const covered = (file) => pkg.files.includes(file) || pkg.files.includes('lib') || pkg.files.includes('lib/')
  for (const file of libFiles) {
    assert.ok(covered(file), `package.json files 缺 ${file} —— npm 打包会漏掉它，宿主 import 时 ERR_MODULE_NOT_FOUND`)
  }
})
