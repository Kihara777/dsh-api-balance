// 余额文字在切换会话/首次轮询失败时的回归（2026-12-23）：
// 切换会话后 ApiBalanceMeter 重新挂载，旧实现 balance 状态从 null 开始，
// 圆环右侧先只剩 `53%`（要等一次 RPC 回来）；首次 poll 若失败更会缺席 15 分钟。
// 现在：模块级缓存初始化 + 轮询失败短退避重试。
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { CLIENT_PATH } from "./voice-toolkit.mjs";

const source = readFileSync(CLIENT_PATH, "utf8");
const squash = (s) => s.replace(/\s+/g, " ");

test("余额缓存：模块级缓存与 TTL/重试常量存在", () => {
	assert.match(source, /const BALANCE_POLL_RETRY_MS = \[3000, 10000, 30000\];/);
	assert.match(source, /const BALANCE_CACHE_TTL_MS = 60 \* 60 \* 1000;/);
	assert.match(source, /let lastBalanceCache = null;/);
	assert.match(source, /let lastBalanceCacheAt = 0;/);
});

test("余额缓存：ApiBalanceMeter 用最近一次成功余额初始化", () => {
	assert.match(
		squash(source),
		/const \[balance, setBalance\] = react\.useState\(\(\) => \( lastBalanceCache !== null && Date\.now\(\) - lastBalanceCacheAt <= BALANCE_CACHE_TTL_MS \? lastBalanceCache : null \)\);/,
	);
	assert.match(source, /const \[balanceState, setBalanceState\] = react\.useState\(\(\) => \(balance !== null \? "ok" : "idle"\)\);/);
});

test("余额缓存：成功查询都写回缓存", () => {
	assert.ok(source.includes("const rememberBalance = (value) => {"), "缺少 rememberBalance");
	assert.match(
		squash(source),
		/lastBalanceCache = value; lastBalanceCacheAt = Date\.now\(\); setBalance\(value\); setBalanceState\("ok"\);/,
	);
	const calls = (source.match(/rememberBalance\(/g) ?? []).length;
	assert.ok(calls >= 3, `成功路径应都走 rememberBalance（实际 ${calls} 处调用）`);
	assert.equal((source.match(/setBalanceState\("ok"\)/g) ?? []).length, 1, 'setBalanceState("ok") 只应留在 rememberBalance 里');
});

test("余额轮询：失败短退避重试并在卸载时清理", () => {
	const effectStart = source.indexOf("const hungerPollRef = react.useRef(null);");
	assert.ok(effectStart > 0, "没找到 hungerPoll 的 effect");
	const effectEnd = source.indexOf("}, []);", effectStart);
	const effect = source.slice(effectStart, effectEnd);
	assert.match(effect, /if \(retries < BALANCE_POLL_RETRY_MS\.length\)/);
	assert.match(effect, /window\.setTimeout\(\(\) => \{/);
	assert.match(effect, /void poll\(\);/);
	assert.match(effect, /if \(retryTimer !== null\) window\.clearTimeout\(retryTimer\);/);
	assert.match(effect, /retries = 0;/);
});
