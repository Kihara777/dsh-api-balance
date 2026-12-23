// 2026-12-23：issue 2 收尾——无 Breeze / 未启用模型切换时，三语文案不暴露
// NixOS 术语或裸露环境变量，浏览器回落语言跟随页面，voice-status 不再同步阻塞 Host。
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const client = readFileSync(new URL('../lib/client.js', import.meta.url), 'utf8')
const server = readFileSync(new URL('../lib/index.js', import.meta.url), 'utf8')

function values(key) {
	return [...client.matchAll(new RegExp(`"${key.replace('.', '\\.')}": ("(?:[^"\\\\]|\\\\.)*"),`, 'g'))].map((m) => JSON.parse(m[1]))
}

test('apiErr.modelDisabled 与 voice.modelUnsupported 三语不再裸露环境变量', () => {
	for (const key of ['apiErr.modelDisabled', 'voice.modelUnsupported']) {
		const v = values(key)
		assert.equal(v.length, 3, `${key} 应有三语`)
		for (const text of v) {
			assert.ok(!/DSH_VOICE_/.test(text), `${key} 仍含环境变量：${text}`)
			assert.ok(!/NixOS|Nix store/i.test(text), `${key} 仍含 NixOS 术语：${text}`)
		}
	}
})

test('朗读失败指引三语齐全且不含 NixOS/裸露环境变量', () => {
	const v = values('speech.breezeUnreachableHint')
	assert.equal(v.length, 3)
	for (const text of v) {
		assert.ok(!/DSH_VOICE_/.test(text))
		assert.ok(!/NixOS/i.test(text))
	}
})

test('浏览器回落语音跟随页面语言', () => {
	const start = client.indexOf('function speakByBrowser(')
	const block = client.slice(start, client.indexOf('\n\t\t}', start))
	assert.ok(block.includes('documentElement?.lang'))
	assert.ok(block.includes('ja-JP') && block.includes('en-US') && block.includes('zh-CN'))
})

test('voice-status 读取后端使用异步 execFile 与配置的 service 名', () => {
	const start = server.indexOf('const readVoiceBackend =')
	const block = server.slice(start, start + 1200)
	assert.ok(block.includes('execFile('), '应使用异步 execFile')
	assert.ok(!block.includes('execFileSync('), '不得同步阻塞 Host')
	assert.ok(block.includes('voiceServiceName()'), '应使用 DSH_VOICE_SERVICE / 配置的 service 名')
})
