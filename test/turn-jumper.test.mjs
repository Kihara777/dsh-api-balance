// 「上一条 / 下一条提问」跳跃按钮的结构契约。
//
// 官方那颗圆钮只做「回到底部」，且「不跟随尾部」时一直挂着；这里换成上下两颗，
// 滚动时淡入、静置淡出，点击各自滚到最近的一条用户消息。
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { CLIENT_PATH } from "./voice-toolkit.mjs";

const source = readFileSync(CLIENT_PATH, "utf8");

test("按钮组挂在常驻 shell.overlay 上，与页面无关", () => {
	assert.ok(source.includes("function TurnJumper({ t })"), "缺少跳跃按钮组件");
	assert.ok(source.includes('id: "api-balance-turn-jumper"'), "没有注册到 shell.overlay");
	assert.ok(source.includes("[...document.querySelectorAll('[class*=\"userRow\"], [data-question-reply], [data-turn-trigger]')]"), "没有查询跳转目标行（用户消息/提问结果/触发节点）");
	assert.ok(source.includes('document.querySelector(\'[class*="scrollBody"]\')'), "没有定位会话滚动区");
});

test("官方「回到底部」让位：toBottomSlot 被隐藏", () => {
	assert.ok(source.includes('[class*="toBottomSlot"]{display:none !important}'), "官方圆钮没有被隐藏");
});

test("2026-12-28: 无会话页面（开始深度求索吧）不显示开发者工具 launcher", () => {
	assert.ok(
		source.includes(':root:not(:has([data-conversation-session])) button[aria-label*="NodeJS"]{display:none !important}'),
		"没有在无会话页面隐藏 DSH 开发者工具 launcher（NodeJS 诊断 / CPU 采样）",
	);
});

test("滚动时显示、静置后隐藏", () => {
	assert.ok(source.includes("setTimeout(() => setVisible(false), 2500)"), "缺少静置隐藏");
	assert.ok(source.includes('document.addEventListener("scroll", onScroll, { passive: true, capture: true })'), "没有在 document 捕获阶段监听滚动");
	assert.ok(source.includes('"data-visible": visible || booting ? "" : undefined'), "缺少可见性属性（含挂载期）");
	assert.ok(source.includes("setBooting(false), 4000"), "挂载期没有在 1.5s 后收尾");
});

test("上下各滚一条用户消息；没有下一条时退回底部", () => {
	assert.ok(source.includes("row.getBoundingClientRect().top - scrollerTop < -8"), "向上的目标筛选不对");
	assert.ok(source.includes("row.getBoundingClientRect().top - scrollerTop > 8"), "向下的目标筛选不对");
	assert.ok(source.includes("scroller.scrollTo({ top: scroller.scrollHeight, behavior: \"smooth\" })"), "没有兜底回到底部");
	assert.ok(source.includes("row.scrollIntoView({ block: \"start\", inline: \"nearest\" })"), "没有用原生滚动对齐目标行");
	assert.ok(source.includes("const before = scroller.scrollTop;"), "缺少写入前后对比");
	assert.ok(source.includes("function jumpToRow(scroller, row, isCurrent)"), "缺少对齐函数");
	assert.ok(source.includes("window.requestAnimationFrame(apply)"), "跳转没有多帧写入");
	assert.ok(source.includes("-webkit-tap-highlight-color:transparent"), "没有去掉系统的方形点击高亮");
	assert.ok(source.includes(".dshAbJumper button:active{background:"), "缺少自己的按下态");
});

test("连点与滚不动都有明确处理（不再闪一下弹回）", () => {
	assert.ok(source.includes("if (busyRef.current) return;"), "加载中没有挡住连点");
	assert.ok(source.includes("busyRef.current = true;"), "没有置加载中标记");
	assert.ok(source.includes("const jumpRef = react.useRef(0);"), "缺少跳转令牌");
	assert.ok(source.includes("() => jumpRef.current === token"), "旧跳转链路没有作废");
	assert.ok(source.includes("return Math.abs(scroller.scrollTop - before) > 1;"), "没有检测「写进去被改回」");
	assert.ok(source.includes("if (moved === false) setStuck(true);"), "滚不动时没有停住");
	assert.ok(source.includes("disabled: stuck,"), "滚不动时按钮没有禁用");
	assert.ok(source.includes('"jump.stuck"'), "缺少滚不动的提示文案");
});

test("折叠的历史会被自动加载，且上箭头换成双箭头", () => {
	assert.ok(source.includes("function olderButton()"), "缺少「加载更早」按钮的探测");
	assert.ok(source.includes("loader.click();"), "没有自动点加载");
	assert.ok(source.includes("step(-1, attempt + 1);"), "加载后没有重试跳转");
	assert.ok(source.includes("attempt < 1"), "没有限制只自动加载一层");
	assert.ok(source.includes("const loadMode = loadable && !ascend"), "缺少「需要加载」的图标状态");
	assert.ok(source.includes('"data-api-balance-mode": stuck ? "stuck" : loadMode ? "load" : "jump"'), "缺少图标模式标记");
	assert.ok(source.includes('t(stuck ? "jump.stuck" : loadMode ? "jump.loadEarlier" : "jump.prev")'), "文案没有跟着换");
});

test("两颗圆钮有可访问标签，且走非线性缓动", () => {
	assert.ok(source.includes('t(stuck ? "jump.stuck" : loadMode ? "jump.loadEarlier" : "jump.prev")'), "上一条缺少 aria-label");
	assert.ok(source.includes('t("jump.next")'), "下一条缺少 aria-label");
	assert.ok(source.includes("cubic-bezier(0.22,1,0.36,1)"), "淡入淡出没有缓动");
	assert.ok(source.includes("prefers-reduced-motion:reduce){.dshAbJumper{transition:none}}"), "没有尊重减少动效");
	assert.ok(source.includes("transition:opacity var(--dsh-ab-rail-duration,280ms) var(--dsh-ab-rail-ease,cubic-bezier(0.22,1,0.36,1))"), "淡入淡出没有复用图标栏那套缓动变量");
});

test("设置里有开关，关掉后整组按钮不出现", () => {
	assert.ok(source.includes('const JUMP_STORE_KEY = "dsh-api-balance-jump";'), "缺少存储键");
	assert.ok(source.includes("function jumpEnabled()"), "缺少读取");
	assert.ok(source.includes("function setJumpEnabled(enabled)"), "缺少写入");
	assert.ok(source.includes('settingRow("settings.jumpLabel", jumpOn, onToggleJump, "settings.jumpHint")'), "设置面板没有这一行");
	assert.ok(source.includes("if (!ready || !enabled) return null;"), "关掉后仍然渲染");
});

test("首屏就拿得到滚动容器（不必切一次会话）", () => {
	assert.ok(
		source.includes("setReady(next !== null);"),
		"轮询里没有无条件刷新 ready",
	);
});

test("2026-12-28: 按钮组横排并悬在目标条/待发送队列上沿（不置顶、不挡它们）", () => {
	assert.ok(source.includes("flex-direction:row"), "没有改为左右排列");
	assert.ok(source.includes("[data-goal-bar]") && source.includes("[data-queue-dock]"), "没有探测目标条/待发送队列 dock 的位置");
	assert.ok(source.includes("[data-composer-seat]"), "没有用 composer 座位（包住所有 dock 卡）作锚点");
	assert.ok(source.includes("anchorBottom"), "缺少底部锚点（悬在 dock 上沿之上）");
	assert.ok(!source.includes("anchorTop"), "不应再置顶");
	assert.ok(source.includes("[data-question-reply]"), "没有把交互式提问结果作为跳转目标");
	assert.ok(source.includes("[data-turn-trigger]"), "没有把收到执行请求/触发节点作为跳转目标");
});

test("2026-12-28: 所有定位都有移动动画（不再只有回到底部是平滑的）", () => {
	const at = source.indexOf("function jumpToRow(scroller, row, isCurrent)");
	assert.ok(at > 0, "缺少对齐函数");
	const block = source.slice(at, at + 2600);
	assert.ok(block.includes('behavior: "smooth"'), "定位没有走平滑滚动");
	assert.ok(block.includes("prefersReducedMotion"), "减少动效时没有回退瞬时");
	assert.ok(block.includes("FOLLOW_NEAR_FLOOR_PX") && block.includes("FOLLOW_ESCAPE_PX"), "近底部向上跳前没有先脱离「跟随尾部」区");
	assert.ok(source.includes("lastScrollAtRef"), "判「滚不动」时没有等 scroll 静下来");
	assert.ok(source.includes("checkSettled"), "缺少滚动落定后的复检");
});
