import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { isIP } from 'node:net'
import vm from 'node:vm'

const server = readFileSync(new URL('../lib/index.js', import.meta.url), 'utf8')
const client = readFileSync(new URL('../lib/client.js', import.meta.url), 'utf8')

test('SSRF：IPv4-mapped IPv6 十六进制形式也被拦截', () => {
  const start = server.indexOf('function parseIpv6Groups')
  const end = server.indexOf('/**\n * 校验 TTS 目标 URL', start)
  assert.ok(start >= 0 && end > start, '找不到 isBlockedAddress 源码块')
  const ctx = vm.createContext({ isIP })
  const blocked = vm.runInContext(
    `${server.slice(start, end)}\n;isBlockedAddress`,
    ctx,
  )
  assert.equal(blocked('::ffff:7f00:1'), true, '::ffff:7f00:1 必须拦截')
  assert.equal(blocked('0:0:0:0:0:ffff:7f00:1'), true, '展开的 IPv4-mapped 必须拦截')
  assert.equal(blocked('::ffff:a9fe:a9fe'), true, '169.254.169.254 映射必须拦截')
  assert.equal(blocked('::ffff:127.0.0.1'), true, '点分 IPv4-mapped 必须拦截')
  assert.equal(blocked('::1'), true)
  assert.equal(blocked('fe80::1'), true)
  assert.equal(blocked('8.8.8.8'), false)
  assert.equal(blocked('2606:4700:4700::1111'), false)
  assert.ok(server.includes('redirect: "manual"'), 'TTS fetch 必须禁止跟随重定向')
  assert.ok(server.includes('tts upstream redirect blocked'))
})

test('隐私：只外发 userToken 精确候选，且只接受明确验证成功', () => {
  assert.ok(!server.includes('while ((match = valueRe.exec(text)) !== null) push(1, match[1])'))
  assert.ok(!server.includes('push(3, match[0])'))
  assert.ok(server.includes('verifyPlatformToken(token, signal)) === true'))
  assert.ok(server.includes('redactDebugPayload'))
  assert.ok(server.includes('API_BALANCE_TTS_DEBUG_FULL'))
  assert.ok(!client.includes('return fetch(\'${origin}/api/api-balance/token\''))
})

test('隐私：tts-debug 默认脱敏对话正文，保留结构字段', () => {
  const start = server.indexOf('const DEBUG_REDACT_KEYS')
  const end = server.indexOf('function readTokenFile', start)
  assert.ok(start >= 0 && end > start, '找不到 redactDebugPayload 源码块')
  const ctx = vm.createContext({})
  const redact = vm.runInContext(
    `${server.slice(start, end)}\n;redactDebugPayload`,
    ctx,
  )
  const out = redact({
    route: 'speak',
    chain: [{ cls: 'flowItem', head: '这是一段私密对话' }],
    speakText: { len: 12, head: '私密开头', tail: '私密结尾' },
  })
  const text = JSON.stringify(out)
  assert.ok(!text.includes('私密'), '脱敏后仍含对话正文')
  assert.ok(text.includes('flowItem'), '结构字段应保留')
  assert.ok(text.includes('speak'), '路由字段应保留')
})

test('可靠性：zip 解压有单文件/总大小上限；失败原因成功后清理', () => {
  assert.ok(server.includes('async (data, limit)'))
  assert.ok(server.includes('zip entry exceeds size limit'))
  assert.ok(server.includes('totalBytes > VOICEPACK_MAX_BYTES'))
  assert.ok(client.includes('setFailureReason(null)'))
  assert.ok(client.includes('failureMessage !== "" ? failureMessage : t("status.failureEmpty")'))
})
