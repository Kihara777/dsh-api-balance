import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const INDEX_PATH = new URL('../lib/index.js', import.meta.url)
const source = readFileSync(INDEX_PATH, 'utf8')

test('api-balance/query 的 exact fetch 路由声明 requestBody: buffered（DSH 0.3 必填）', () => {
  const at = source.indexOf('path: "/api/api-balance/query"')
  assert.ok(at > 0, '没有找到 query 路由')
  const block = source.slice(at, at + 600)
  assert.match(block, /methods: \["POST"\]/)
  assert.match(block, /requestBody: "buffered"/, 'DSH 0.3 不会缓冲未声明 requestBody 的请求体，request.json() 会失败')
})
