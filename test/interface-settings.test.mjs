// 2026-12-23 她定的界面约定：
// 1) 设置的「界面」标签里，按钮分「可用」与「弃用」两个内标签；
// 2) 按钮固定高度并折叠溢出文字；
// 3) 开发者模式的内标签「排查」改名「语音」，与设置外层标签一致。
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const src = readFileSync(new URL('../lib/client.js', import.meta.url), 'utf8')

test('设置「界面」按可用/弃用分内标签', () => {
	assert.ok(src.includes('const [interfaceTab, setInterfaceTab] = react.useState("available")'))
	assert.ok(src.includes('"settings.interfaceAvailable"'))
	assert.ok(src.includes('"settings.interfaceDeprecated"'))
	assert.ok(src.includes('...(interfaceTab === "deprecated" ? deprecatedRows : availableRows)'))
	// 两条官方已接管的旧设置都归在弃用分组，不再混在可用列表里。
	const dep = src.slice(src.indexOf('const deprecatedRows = ['), src.indexOf('const interfaceBody ='))
	assert.ok(dep.includes('settings.statsLabel'), '底部统计条应在弃用组')
	assert.ok(dep.includes('settings.questionScrollLabel'), '整页滚动应在弃用组')
	const avail = src.slice(src.indexOf('const availableRows = ['), src.indexOf('const deprecatedRows = ['))
	assert.ok(avail.includes('settings.enterLabel'), '回车开关应在可用组')
	assert.ok(avail.includes('settings.jumpLabel'), '会话跳跃应在可用组')
})

test('按钮固定 24px 高度并折叠溢出文字', () => {
	assert.ok(src.includes('.dshAbPanel button{box-sizing:border-box;height:24px !important;min-height:24px;'))
	assert.ok(/\.dshAbPanel button\{[^}]*white-space:nowrap;overflow:hidden;text-overflow:ellipsis/.test(src))
})

test('开发者「排查」内标签改名为「语音」，与设置标签一致', () => {
	const zh = src.slice(src.indexOf('"settings.voice": "语音"'), src.indexOf('"settings.voice": "语音"') + 120000)
	// 直接检查三语字典：settings.voice 与 dev.tabDebug 在各自语言里同名。
	for (const [voice, debug] of [['"settings.voice": "语音"', '"dev.tabDebug": "语音"'], ['"settings.voice": "Voice"', '"dev.tabDebug": "Voice"'], ['"settings.voice": "音声"', '"dev.tabDebug": "音声"']]) {
		assert.ok(src.includes(voice), `缺少外层标签 ${voice}`)
		assert.ok(src.includes(debug), `内层标签未对齐：${debug}`)
	}
	assert.ok(!src.includes('"dev.tabDebug": "排查"'), '旧标签「排查」仍存在')
})
