// 2026-12-23 她的要求：
// 1) 语音状态正常时不再括号补「后端没量到」；
// 2) 描述里不要把 NixOS 写成特殊模式：NixKits 模块只生成同一份配置文件，非 NixOS 同样友好；
// 3) G41 声线是私有本地内容，不该出现在插件文案/描述里。
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'

const client = readFileSync(new URL('../lib/client.js', import.meta.url), 'utf8')

test('语音状态：健康且后端未知时只显示「正常」', () => {
	const values = [...client.matchAll(/"voice\.serviceOkNoBackend": "([^"]*)"/g)].map((m) => m[1])
	assert.deepEqual(values, ['正常', 'OK', '正常'])
	for (const value of values) assert.ok(!/后端|backend|バックエンド|measured|計測/i.test(value), `状态文案仍描述后端：${value}`)
})

test('不再把 NixOS 写成特殊模式（默认音色、克隆提示、提示词、智能体条件）', () => {
	assert.ok(!client.includes('使用默认音色（NixOS）'))
	assert.ok(!client.includes('Use default voice (NixOS)'))
	assert.ok(!client.includes('デフォルトの声を使用（NixOS）'))
	assert.ok(!client.includes('Nix store'), '仍含 Nix store 说法')
	assert.ok(!client.includes('非 Linux 或非 NixOS'), '智能体提示描述仍按 NixOS 排除')
	const start = client.indexOf('const showAgentPrompt =')
	const block = client.slice(start, client.indexOf(';', start) + 1)
	assert.ok(!block.includes('nixos'), '智能体提示仍在 NixOS 上隐藏')
	assert.ok(client.includes('NixKits 的 NixOS 声明式配置会生成同一份文件'), '提示词应说明 NixKits 只生成同一份配置')
})

test('G41 声线不出现在插件文案、README 或测试夹具', () => {
	assert.ok(!/\bG41\b/i.test(client), 'client 仍含 G41')
	const readmes = ['../README.md', '../docs/README.md', '../docs/README.en.md', '../docs/README.ja.md', '../docs/README.pcn.md', '../AGENTS.md']
	for (const rel of readmes) {
		const text = readFileSync(new URL(rel, import.meta.url), 'utf8')
		assert.ok(!/\bG41\b/i.test(text), `${rel} 仍含 G41`)
	}
	const testsDir = new URL('.', import.meta.url)
	for (const name of readdirSync(testsDir)) {
		if (!name.endsWith('.test.mjs')) continue
		const text = readFileSync(new URL(name, testsDir), 'utf8')
		assert.ok(!/['"`]g41['"`]/i.test(text), `${name} 夹具仍含 g41`)
	}
})

test('README 说明 NixKits 只生成配置文件且非 NixOS 可手写同一 schema', () => {
	const zh = readFileSync(new URL('../README.md', import.meta.url), 'utf8')
	assert.ok(zh.includes('任何系统也都可以用下面的 npm / GitHub 方式安装'))
	assert.ok(zh.includes('任何系统都可以按同样 schema 手写配置'))
	assert.ok(!zh.includes('当前正式部署方式'))
	const doc = readFileSync(new URL('../docs/README.md', import.meta.url), 'utf8')
	assert.ok(doc.includes('任何系统都可以按同样 schema 手写配置'))
	assert.ok(doc.includes('走同一条路径'))
})
