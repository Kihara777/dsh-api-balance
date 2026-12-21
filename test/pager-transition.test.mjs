// 过渡与「打断」的判据测试：node test/pager-transition.test.mjs
//
// 覆盖三个动画点：翻页区（Pager）的高度与位移、弹出面板（「用量 ↔ 余额」
// 切换）的高度——两处高度共用 `heightTransition`，所以这里测的是那份唯一
// 来源，两处都跟着受约束。
//
// 为什么需要这个测试：高度过渡这条要求有一半是**无障碍**——系统开了
// 「减少动态效果」时必须直接跳变。如果只测「过渡字符串里有 height」，
// 一个永远返回 "height 220ms ease" 的实现也能过，而那正是因为
// 「用户要求减少动态效果却被动画冒犯」的那种 bug。所以规约的两端都要钉：
// 普通情况有过渡、reduce 情况必须是 "none"，且 media query 读不到/抛异常
// 时不能把功能关掉。
//
// 另外两条要求也在这里钉住：
// - **非线性**：曲线必须是 cubic-bezier（不是默认 ease）；
// - **宽度跟随内容**：面板宽度来自内容包裹层的 max-content 实测，不靠递增的
//   测量状态，也不存在「面板宽 ↔ 图表宽」的正反馈。
//
// 覆盖范围（不冒充）：这里验证纯逻辑与源码结构契约。真实浏览器里的插值、
// 宽度跟随与拖拽切换要靠页面实测，不在本文件内。

import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";

import { CLIENT_PATH, extractFunction } from "./voice-toolkit.mjs";

const source = readFileSync(CLIENT_PATH, "utf8");

/** 常量值从源码里取（单一来源）；取不到直接抛错，不许静默。 */
function constValue(name) {
	const match = new RegExp(`const ${name} = "([^"]+)";`).exec(source);
	if (match === null) throw new Error(`抽取失败：找不到 const ${name}`);
	return match[1];
}

/** 数字常量（如 PANEL_MOTION_MS）——单独一个提取器，别和字符串混。 */
function constNumber(name) {
	const match = new RegExp(`const ${name} = (\\d+);`).exec(source);
	if (match === null) throw new Error(`抽取失败：找不到 const ${name}`);
	return Number(match[1]);
}

const EASE_OUT = constValue("EASE_OUT");
const PANEL_MOTION_MS = constNumber("PANEL_MOTION_MS");

function load() {
	const text = `
		const EASE_OUT = ${JSON.stringify(EASE_OUT)};
		const PANEL_MOTION_MS = ${PANEL_MOTION_MS};
		${extractFunction(source, "prefersReducedMotion")}
		${extractFunction(source, "heightTransition")}
		${extractFunction(source, "pagerSlideTransition")}
		${extractFunction(source, "panelMotionTransition")}
		return {
			prefersReducedMotion,
			heightTransition,
			pagerSlideTransition,
			panelMotionTransition,
		};
	`;
	return new Function(text)();
}

/** 假 window：只需要 matchMedia。 */
function withWindow(win, fn) {
	const previous = globalThis.window;
	if (win === undefined) delete globalThis.window;
	else globalThis.window = win;
	try {
		return fn();
	} finally {
		if (previous === undefined) delete globalThis.window;
		else globalThis.window = previous;
	}
}

const mediaWindow = (matches) => ({ matchMedia: () => ({ matches }) });

// ── 媒体查询读取 ─────────────────────────────────────────────────────
test("系统要求减少动态效果时返回 true", () => {
	const { prefersReducedMotion } = load();
	withWindow(mediaWindow(true), () => assert.equal(prefersReducedMotion(), true));
});

test("系统未要求时返回 false（默认要有过渡）", () => {
	const { prefersReducedMotion } = load();
	withWindow(mediaWindow(false), () => assert.equal(prefersReducedMotion(), false));
});

test("反证：matchMedia 缺失或抛异常时按「不减少」处理（不能因读不到偏好就关掉过渡）", () => {
	const { prefersReducedMotion } = load();
	withWindow({}, () => assert.equal(prefersReducedMotion(), false));
	withWindow({ matchMedia: () => { throw new Error("SecurityError"); } }, () =>
		assert.equal(prefersReducedMotion(), false),
	);
	const previous = globalThis.window;
	delete globalThis.window;
	try {
		assert.equal(prefersReducedMotion(), false, "无 window（非浏览器）时不应抛 ReferenceError");
	} finally {
		if (previous !== undefined) globalThis.window = previous;
	}
});

// ── 过渡字符串 ───────────────────────────────────────────────────────
test("普通情况：高度与位移都带 220ms 过渡", () => {
	const { heightTransition, pagerSlideTransition } = load();
	assert.match(heightTransition(false), /^height 220ms /);
	assert.match(pagerSlideTransition(false), /^transform 220ms /);
});

test("非线性：两条过渡都用 cubic-bezier，而不是默认的 ease", () => {
	const { heightTransition, pagerSlideTransition } = load();
	for (const [name, value] of [
		["height", heightTransition(false)],
		["transform", pagerSlideTransition(false)],
	]) {
		assert.match(value, /cubic-bezier\(0\.22, 1, 0\.36, 1\)/, `${name} 应当使用统一曲线`);
		assert.doesNotMatch(value, /\bease\s*$/, `${name} 不应退回默认 ease`);
	}
});

test("反证：减少动态效果时**两者都**是 none（不能只关掉一半）", () => {
	const { heightTransition, pagerSlideTransition } = load();
	assert.equal(heightTransition(true), "none");
	assert.equal(pagerSlideTransition(true), "none");
});

// ── 面板显隐 / 尺寸扩张 ──────────────────────────────────────────────
test("面板显隐：高度/宽度/透明度/缩放共用同一时长与曲线", () => {
	const { panelMotionTransition } = load();
	const value = panelMotionTransition(false);
	for (const prop of ["height", "width", "opacity", "transform"]) {
		assert.match(
			value,
			new RegExp(`${prop} ${PANEL_MOTION_MS}ms cubic-bezier\\(0\\.22, 1, 0\\.36, 1\\)`),
			`${prop} 应当与其它三条共用同一时间轴`,
		);
	}
});

test("反证：减少动态效果时面板显隐也直接跳变（不在淡出里播缩放）", () => {
	const { panelMotionTransition } = load();
	assert.equal(panelMotionTransition(true), "none");
});

// ## 同一面板里的明细行必须同一形态（2026-12-04）
//
// 症状（她指出的第一处明显问题）：
//
//     ■ 系统提示词        ← 标签在左
//     ~13k               ← **数值换到下一行，也在左**
//
// 原因：`dt` / `dd` 都是块级元素，各占一行；而同一面板里「余额」
// 那几条用的是 flex + 一行两端。**两套形态并存，看起来就是没对齐。**
test('用量明细行是一行两端，不是上下两行', () => {
  const src = readFileSync(CLIENT_PATH, 'utf8')
  // 有两个 USAGE_ROWS.map：第一个算分段宽度，第二个才是渲染。
  const at = src.indexOf('USAGE_ROWS.map((row) =>', src.indexOf('USAGE_ROWS.map((row) =>') + 1)
  assert.ok(at > 0, '没找到用法明细行')
  const block = src.slice(at, at + 2600)
  assert.match(block, /display: "flex"/, '仍是块级上下两行')
  assert.match(block, /marginLeft: "auto"/, '数值没有推到右缘')
})

// ## 数值不被裁切（2026-12-04）
//
// 症状：「金额  10.24 CNY」在面板右缘显示成「10.24 CN'」——
// 最后一位被切掉。
//
// 原因：数值是 `whiteSpace: nowrap`，面板宽度不够时它从右边溢出，
// 被面板的 overflow 裁掉。
//
// 她定的：**这一块本就是左右两部分** —— 够宽一行两端，
// 不够宽折到第二行，而不是被切半截。
test('明细行的数值可以折行，不被裁切', () => {
  const src = readFileSync(CLIENT_PATH, 'utf8')
  const at = src.indexOf('const metricRow = (label, value, extra) =>')
  assert.ok(at > 0, '没找到 metricRow')
  const block = src.slice(at, at + 1300)
  assert.equal(/whiteSpace: "nowrap"/.test(block), false, '数值仍被强制一行（会被裁切）')
  assert.match(block, /overflowWrap: "anywhere"/, '没有允许折行')
  assert.match(block, /textAlign: "right"/, '折行后没有右对齐')
})

// ## 面板宽度上限只由屏幕空间决定（2026-12-04）
//
// 原来还额外 `Math.min(640, …)`，于是 640 成了真正的瓶颈：
// 「金额  10.69 CNY」这种两端对齐装不下，数值从右边溢出被裁掉
// （显示成 `10.69 CN'`）。
//
// 她定的是「装得下就够」。所以上限只该由**屏幕空间**决定。
test('面板可用宽度没有写死的像素上限', () => {
  const src = readFileSync(CLIENT_PATH, 'utf8')
  const at = src.indexOf('const spaceRight = Math.round(anchor.right')
  assert.ok(at > 0, '没找到可用宽度的计算')
  const block = src.slice(at, at + 400)
  assert.equal(/Math\.min\(640/.test(block), false, '还有 640 的固定上限')
  // 仍要受「视口 − 24」与锚点空间约束（不出屏）
  assert.match(block, /window\.innerWidth - 24/, '没有视口约束')
  assert.match(block, /spaceRight/, '没有锚点空间约束')
})

// ## 自适应宽度：内容决定面板宽度（2026-12-21 重写）
//
// 上一版靠 panelWidth 状态、scrollWidth 测量和「每页等宽」三条链互相追赶，
// 先后出现只增不减、图表正反馈、切换标签宽度不缩回。现在只有一个来源：
// 内容包裹层 width:max-content + maxWidth 可用空间，ResizeObserver 把它的
// 实测宽度写回 panelWidth；内容变，面板自己跟着变。
test('面板宽度由内容包裹层的 max-content 实测驱动，不再临时改 width 去量', () => {
  const src = readFileSync(CLIENT_PATH, 'utf8')
  assert.match(src, /const contentW = content\.offsetWidth;/, '没有用 offsetWidth 实测内容宽度')
  assert.doesNotMatch(src, /const contentW = content\.getBoundingClientRect\(\)\.width;/, '读数会受面板缩放影响')
  assert.match(src, /width: settingsOpen[\s\S]{0,80}: "max-content"/, '内容包裹层没有设为 max-content')
  assert.match(src, /maxWidth: `\$\{panelContentMaxWidth\}px`/, '内容包裹层没有可用空间上限')
  assert.match(src, /new ResizeObserver\(sync\)/, '内容变化没有观察器')
})

// 当前页占流：非当前页不参与宽度
test('Pager 只让当前页占据文档流，其余页绝对定位且隐藏', () => {
  const src = readFileSync(CLIENT_PATH, 'utf8')
  const at = src.indexOf('function Pager({ pages, pageIndex, onPageChange, t })')
  assert.ok(at > 0, '没找到 Pager')
  const block = src.slice(at, at + 12000)
  assert.match(block, /position: active \? "relative" : "absolute"/, '非当前页仍在文档流里')
  assert.match(block, /visibility: visible \? "visible" : "hidden"/, '非当前页没有隐藏')
  assert.match(block, /width: "100%"/, '页宽没有跟随容器')
  assert.doesNotMatch(block, /\[pageW, setPageW\]/, '还留着按页登记的宽度状态')
  assert.doesNotMatch(block, /fitPage/, '还残留旧的 fitPage 特判')
})

// 图表与图例不能反过来决定面板宽度
test('图表 SVG 与图例不参与 max-content 宽度计算', () => {
  const src = readFileSync(CLIENT_PATH, 'utf8')
  assert.match(src, /position: "relative", height: H, marginTop: "4px"/, '图表缺少固定高度外壳')
  assert.match(src, /preserveAspectRatio: "none"/, 'SVG 可能被纵向留白')
  assert.match(src, /width: 0,/, '图例仍会把自己的总宽撑给面板')
  assert.match(src, /minWidth: "100%"/, '图例没有让宽度跟随父级')
})

// 竖向滚动的列表自己就是滚动容器：touch-action 必须写在它身上
test('状态事件列表作为滚动容器时也把横向手势留给 Pager', () => {
  const src = readFileSync(CLIENT_PATH, 'utf8')
  const at = src.indexOf('maxHeight: "260px"')
  assert.ok(at > 0, '没找到事件列表滚动容器')
  const block = src.slice(at, at + 400)
  assert.match(block, /touchAction: "pan-y"/, '滚动容器没声明 pan-y，横向手势会被浏览器收走')
})
