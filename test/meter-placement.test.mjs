// 2026-12-23「切换 session 后插件消失」排查：
// 1) 原生 ContextMeter 的查找必须限定在当前 composer，不能用全局 querySelector
//    （否则多 composer / 过渡期间会把按钮搬进隐藏容器）；
// 2) 找不到原生环时不能放弃：先观察 composer 子树 + 1s 兜底重试；
// 3) 原生环/触发器只在当前 composer 确实有替代按钮时才隐藏，否则保留原生环兜底。
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const src = readFileSync(new URL('../lib/client.js', import.meta.url), 'utf8')

test('findOriginalMeterRoot 只在传入的 composer 内查找', () => {
	const start = src.indexOf('function findOriginalMeterRoot(')
	const end = src.indexOf('\n\t\t/**', start + 10)
	const body = src.slice(start, end)
	assert.ok(body.includes('findOriginalMeterRoot(scope)'))
	assert.ok(body.includes('scope.querySelector') || body.includes('root.querySelector'))
	assert.ok(!body.includes('document.querySelector(".JObwrW_root")'), '仍是全局 querySelector')
})

test('定位 effect：先挂观察器再找锚点，并有 1s 兜底重试', () => {
	const start = src.indexOf('// DOM 就位：')
	const end = src.indexOf('// 服务状态：', start)
	const body = src.slice(start, end)
	assert.ok(body.includes('const scopeFor = () =>'), '缺少 composer 作用域解析')
	assert.ok(body.includes("ours.closest('[data-conversation-region=\"composer\"]')"), '未按 composer region 限定作用域')
	assert.ok(body.includes('setInterval(place, 1000)'), '缺少兜底重试定时器')
	assert.ok(body.indexOf('observeScope(scope)') < body.indexOf('findOriginalMeterRoot(scope)'), '观察器应在查找锚点之前安装')
	assert.ok(body.includes('scopeObserver.observe(el, { childList: true, subtree: true })'), '应观察 composer 子树')
	assert.ok(body.includes('window.clearInterval(timer)'), '卸载时应清理重试定时器')
})

test('原生环/触发器仅在同 composer 有替代按钮时隐藏，否则保留兜底', () => {
	assert.ok(src.includes('[data-conversation-region="composer"]:has([data-dsh-api-balance]) .JObwrW_root{display:none!important}'))
	assert.ok(src.includes('[data-conversation-region="composer"]:has([data-dsh-api-balance]) button[aria-haspopup="dialog"]'))
	assert.ok(!src.includes('".JObwrW_root:not(:has([data-dsh-api-balance])){display:none!important}"'), '仍有全局隐藏规则')
	assert.ok(!src.includes("'button[aria-haspopup=\"dialog\"]:has(> svg[viewBox=\"0 0 14 14\"]):not([data-dsh-api-balance]){display:none!important}'"), '触发器隐藏规则未限定 composer')
})
