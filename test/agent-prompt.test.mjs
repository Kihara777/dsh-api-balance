// 2026-12-23：issue 3 的交付是「设置页提示词 + 独立 prompt 文件」。
// 独立文件必须与设置页的三语提示词逐字同步（单一来源是 lib/client.js）。
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const client = readFileSync(new URL('../lib/client.js', import.meta.url), 'utf8')
const prompts = [...client.matchAll(/"voice\.agentPromptText": ("(?:[^"\\]|\\.)*"),/g)].map((m) => JSON.parse(m[1]))
const promptDoc = readFileSync(new URL('../docs/AGENT_PROMPT.md', import.meta.url), 'utf8')

test('通用智能体提示词三语齐全且与 docs/AGENT_PROMPT.md 同步', () => {
	assert.equal(prompts.length, 3)
	for (const prompt of prompts) assert.ok(promptDoc.includes(prompt), 'AGENT_PROMPT.md 与设置页提示词不同步')
})

test('提示词覆盖平台分支、远程服务、已有服务、Vulkan 回退与配置文件', () => {
	for (const [i, prompt] of prompts.entries()) {
		const tag = `第 ${i + 1} 个提示词`
		assert.match(prompt, /\/v1\/audio\/speech/, `${tag} 缺少兼容接口`)
		assert.match(prompt, /\{configPath\}/, `${tag} 缺少配置文件路径`)
		assert.match(prompt, /127\.0\.0\.1/, `${tag} 缺少回环地址要求`)
		assert.match(prompt, /breeze-server/, `${tag} 缺少启动命令`)
		assert.match(prompt, /Linux/i, `${tag} 缺少 Linux 分支`)
		assert.match(prompt, /Windows/i, `${tag} 缺少 Windows 分支`)
		assert.match(prompt, /macOS/i, `${tag} 缺少 macOS/远程分支`)
		assert.match(prompt, /ARM/i, `${tag} 缺少 ARM 说明`)
		assert.match(prompt, /Vulkan/i, `${tag} 缺少 Vulkan 回退说明`)
		assert.ok(!/\bg41\b/i.test(prompt), `${tag} 不应包含私有声线`)
	}
})
