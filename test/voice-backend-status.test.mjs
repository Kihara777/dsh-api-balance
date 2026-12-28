// 语音服务状态（2026-12-28）：日志窗口 bug + 状态页展示。
//
// 原来的 readVoiceBackend 只看 journalctl 最近 200 行；`backend:` 只在 Breeze
// 启动时打一行，之后的 TTS 输出很快把它挤出窗口（本机实测：3488 行日志，最近
// 一条在 235 行之前），于是读成 null、界面只显示「正常」——看不出跑在 GPU 还是
// 回落到了 CPU。
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const server = readFileSync(new URL("../lib/index.js", import.meta.url), "utf8");
const client = readFileSync(new URL("../lib/client.js", import.meta.url), "utf8");

test("readVoiceBackend 让 journalctl 过滤并倒序取最新一条，不靠最后 200 行窗口", () => {
	const start = server.indexOf("const readVoiceBackend =");
	assert.ok(start > 0, "找不到 readVoiceBackend");
	const end = server.indexOf("const disposeVoiceStatus", start);
	assert.ok(end > start, "找不到 readVoiceBackend 的结尾（disposeVoiceStatus）");
	const block = server.slice(start, end);
	assert.ok(block.includes('"--grep"'), "应由 journalctl 按 MESSAGE 过滤 backend 行");
	assert.ok(block.includes('"--reverse"'), "应倒序取最新一条匹配行");
	assert.ok(block.includes('"-n", "1"'), "只取最新一条匹配行");
	assert.ok(!block.includes('"-n", "200"'), "不得只看最近 200 行（TTS 输出会把它挤出窗口）");
});

test("「状态」页第一屏展示本机语音服务状态块（复用 VoiceServiceStatus）", () => {
	const start = client.indexOf("const componentsPage = react.createElement(");
	assert.ok(start > 0, "找不到状态页的 componentsPage");
	const block = client.slice(start, client.indexOf("headline,", start));
	assert.ok(block.includes("VoiceServiceStatus"), "状态页第一屏没有渲染语音服务状态块");
});
