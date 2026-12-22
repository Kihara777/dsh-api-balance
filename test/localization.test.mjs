import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'

const client = readFileSync(new URL('../lib/client.js', import.meta.url), 'utf8')
const server = readFileSync(new URL('../lib/index.js', import.meta.url), 'utf8')

function extractObject(source, name) {
  const start = source.indexOf(`const ${name} = {`)
  assert.ok(start >= 0, `找不到 ${name} 字典`)
  const open = source.indexOf('{', start)
  let depth = 0
  let quote = null
  let escaped = false
  let end = open
  for (let i = open; i < source.length; i += 1) {
    const ch = source[i]
    if (quote !== null) {
      if (escaped) escaped = false
      else if (ch === '\\') escaped = true
      else if (ch === quote) quote = null
      continue
    }
    if (ch === '"' || ch === "'" || ch === '`') { quote = ch; continue }
    if (ch === '{') depth += 1
    else if (ch === '}') {
      depth -= 1
      if (depth === 0) { end = i + 1; break }
    }
  }
  return vm.runInNewContext(`(${source.slice(open, end)})`)
}

const dicts = {
  zh: extractObject(client, 'zh'),
  en: extractObject(client, 'en'),
  ja: extractObject(client, 'ja'),
}

test('三语字典键集一致、占位符一致、en 无 CJK 残留', () => {
  const zhKeys = Object.keys(dicts.zh).sort()
  assert.deepEqual(Object.keys(dicts.en).sort(), zhKeys)
  assert.deepEqual(Object.keys(dicts.ja).sort(), zhKeys)
  const placeholders = (value) => [...String(value).matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(',')
  for (const key of zhKeys) {
    for (const lang of ['en', 'ja']) {
      assert.equal(placeholders(dicts[lang][key]), placeholders(dicts.zh[key]), `${lang}:${key} 占位符不一致`)
    }
  }
  for (const [key, value] of Object.entries(dicts.en)) {
    assert.ok(!/[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff]/.test(value), `en:${key} 仍含 CJK`)
  }
})

test('静态 t()/tr() 引用的键在三语字典里都存在', () => {
  const keys = new Set()
  for (const match of client.matchAll(/\b(?:t|tr)\(\s*"([^"]+)"/g)) keys.add(match[1])
  for (const key of keys) {
    for (const lang of ['zh', 'en', 'ja']) {
      assert.equal(typeof dicts[lang][key], 'string', `${lang} 缺少 ${key}`)
    }
  }
})

test('服务端错误码都能被 apiErr.<code> 三语映射命中', () => {
  const codes = new Set()
  for (const match of server.matchAll(/(?:code|reason):\s*"([A-Za-z][A-Za-z0-9]+)"/g)) codes.add(match[1])
  for (const match of server.matchAll(/error\.code\s*=\s*"([A-Za-z][A-Za-z0-9]+)"/g)) codes.add(match[1])
  for (const match of server.matchAll(/reason:\s*[^\n]*?\?\s*"([A-Za-z][A-Za-z0-9]+)"\s*:\s*"([A-Za-z][A-Za-z0-9]+)"/g)) {
    codes.add(match[1])
    codes.add(match[2])
  }
  for (const code of codes) {
    if (code === 'internal') continue
    for (const lang of ['zh', 'en', 'ja']) {
      assert.equal(typeof dicts[lang][`apiErr.${code}`], 'string', `${lang} 缺少 apiErr.${code}`)
    }
  }
})

test('朗读按钮识别与派发走语言无关标记，关键可见文案已接 i18n', () => {
  assert.ok(!client.includes('aria-label", "朗读这一条"'))
  assert.ok(client.includes('btn.setAttribute("aria-label", tr("speech.btnLabel"))'))
  assert.ok(client.includes('btn.setAttribute("data-tts-speak", "1")'))
  assert.ok(client.includes('btn.setAttribute("data-tts-btn", "1")'))
  assert.ok(client.includes('k.getAttribute("data-tts-speak") === "1"'))
  assert.ok(client.includes('tr("speech.debugExported")'))
  assert.ok(client.includes('tr("speech.pausedToast")'))
  assert.ok(client.includes('t("voice.serviceUnreachable"'))
  assert.ok(client.includes('t("status.componentCount"'))
  assert.ok(client.includes('t("balance.scanInvalidCandidates"'))
  assert.ok(client.includes('t("voice.exportDebug")'))
  assert.ok(client.includes('serverErrorText(data, `HTTP ${resp.status}`)'))
  assert.ok(client.includes('typeof value.code === "string"'), 'serverErrorText 未读取服务端顶层 code')
  assert.ok(!client.includes('.map((tr) =>'), '表格行回调又遮蔽了模块级 tr 翻译函数')
  assert.ok(client.includes('.map((row) =>'))
  assert.ok(server.includes('details: { reason: "apiKeyMissing"'))
  assert.ok(server.includes('code: "modelSwitchFailed"'))
  assert.ok(server.includes('code: "cloneAudioNotWav"'))
})
