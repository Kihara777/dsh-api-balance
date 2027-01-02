import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const INDEX_PATH = new URL('../lib/index.js', import.meta.url)
const source = readFileSync(INDEX_PATH, 'utf8')

test('registerRpcRoute 声明 requestBody: buffered（DSH 0.3 必填）', () => {
  const at = source.indexOf('function registerRpcRoute(')
  assert.ok(at > 0, '没有找到 registerRpcRoute')
  const block = source.slice(at, at + 1600)
  assert.match(block, /methods: \["POST"\]/)
  assert.match(block, /requestBody: "buffered"/, 'DSH 0.3 不会缓冲未声明 requestBody 的请求体，request.json() 会失败')
})

test('query 与 holidays 两条 RPC 路由都走 registerRpcRoute，method 与 endpoint 一致', () => {
  for (const [path, method] of [
    ['/api/api-balance/query', 'api-balance/query'],
    ['/api/api-balance/holidays', 'api-balance/holidays'],
  ]) {
    const at = source.indexOf(`path: "${path}"`)
    assert.ok(at > 0, `没有找到 ${path} 路由`)
    const before = source.slice(Math.max(0, at - 80), at)
    assert.match(before, /registerRpcRoute\(ctx, \{/, `${path} 没有走 registerRpcRoute`)
    assert.match(source.slice(at, at + 200), new RegExp(`method: "${method}"`))
  }
})
