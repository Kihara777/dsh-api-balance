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
// - **支持打断**：拖动要能在切页动画中途接续，而不是先跳回整数页
//   （`translateXOf` + `pagerOffset` 的数学）。
//
// 覆盖范围（不冒充）：这里只验证纯逻辑（媒体查询读取 + 过渡字符串 +
// 位移换算）。真实浏览器里高度确实会插值、动画是否顺滑，要靠页面实测，
// 不在本文件内。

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
		${extractFunction(source, "translateXOf")}
		${extractFunction(source, "pagerOffset")}
		return {
			prefersReducedMotion,
			heightTransition,
			pagerSlideTransition,
			panelMotionTransition,
			translateXOf,
			pagerOffset,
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

// ── 打断：从当前视觉位置接续 ─────────────────────────────────────────
test("translateXOf：2D / 3D 矩阵取 translateX，none 与垃圾值按 0", () => {
	const { translateXOf } = load();
	assert.equal(translateXOf("none"), 0);
	assert.equal(translateXOf("matrix(1, 0, 0, 1, -220, 0)"), -220);
	assert.equal(translateXOf("matrix(1, 0, 0, 1, 37.5, 0)"), 37.5);
	assert.equal(
		translateXOf("matrix3d(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -220, 0, 0, 1)"),
		-220,
	);
	assert.equal(translateXOf("rotate(30deg)"), 0, "不认识的 transform 不能当数字");
	assert.equal(translateXOf(""), 0);
	assert.equal(translateXOf(undefined), 0);
});

test("pagerOffset：打断切页动画时从当前位置接续，不跳回整数页", () => {
	const { pagerOffset } = load();
	// 静止：当前页基准位
	assert.equal(pagerOffset(1, 300, null), -300);
	// 普通拖动：基准 + 手指位移
	assert.equal(pagerOffset(1, 300, { base: 0, dx: 40 }), -260);
	// 打断：按下时动画停在 -180（相对基准 +120），再拖 -30 → -210
	assert.equal(pagerOffset(1, 300, { base: 120, dx: -30 }), -210);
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

// ## 测量时必须先放开宽度（2026-12-04）
//
// 每页吃 `width: ${pageW}px`，而 `scrollWidth` 永远不小于那个宽度 ——
// 于是测量读到的是上一次的自己，宽度由「先打开的那一页」定死。
//
// 修法是先放开、量完收回。而这里要守三件事，少一件就会坏：
//   ① 外层容器也放开（否则子页被外层裁住，量到的还是旧值）
//   ② 用 auto 而不是 max-content（后者无限撑开，页内两栏会挤在一起）
//   ③ 放开的宽度必须收回（否则每页永久停在 auto，不再受 pageW 约束）
test('**页宽恒等于容器宽** —— 二者不可能背离', async () => {
  // 2026-12-04 的最后一击：页宽和容器宽曾是两个独立的数，于是
  //     页比容器宽 → marginLeft:auto 推右的元素被推出可见区（数字整列看不见）
  //     两侧交错   → 相邻两页的内容互相压
  //
  // 现在页宽 = 容器的 100%，位移按容器实测宽度算。
  const src = readFileSync(CLIENT_PATH, 'utf8')
  const pageAt = src.indexOf('alignSelf: "flex-start"')
  assert.ok(pageAt > 0, '没找到页节点')
  const pageBlock = src.slice(pageAt - 400, pageAt + 40)
  assert.match(pageBlock, /width: "100%"/, '页宽不是容器的 100%')
  assert.equal(/width: `\$\{pageW\}px`/.test(pageBlock), false, '页宽仍在用 pageW')
  // 位移按容器实测宽度
  assert.match(src, /pagerOffset\(pageIndex, viewportW, drag\)/, '位移没按容器实测宽度算')
})

test('**两个宽度各管一件事** —— 等宽与容器宽度不能共用一个变量', async () => {
  // 2026-12-04 的教训：一个 pageW 同时承担「各页等宽（拖动位移要用）」
  // 与「容器多宽」两种语义，于是
  //
  //     各页宽度不同 → 位移算错 → **两页叠在一起**
  //     容器按单页定宽 → 另一页被裁或右边留白
  //
  // 现在拆成：
  //     pageW         各页等宽（取所有页最宽者）
  //     pageContentW  当前页自己要多宽（报给面板，决定容器）
  const src = readFileSync(CLIENT_PATH, 'utf8')
  const at = src.indexOf('react.useLayoutEffect(() => {', src.indexOf('function Pager('))
  const block = src.slice(at, at + 2600)
  assert.match(block, /setPageW\(uniform\)/, '没有给「等宽」单独算一个值')
  assert.match(block, /setPageContentW\(own\)/, '没有给「当前页所需宽度」单独算一个值')
  assert.match(block, /onContentWidth\(own\)/, '没有把它报给面板')
})

test('测量前放开宽度，量完收回', async () => {
  const src = readFileSync(CLIENT_PATH, 'utf8')
  const at = src.indexOf('react.useLayoutEffect(() => {', src.indexOf('function Pager('))
  const block = src.slice(at, at + 3000)

  assert.match(block, /style\.width = "auto"/, '没有放开宽度')
  assert.match(block, /style\.width = previousWidth/, '没有收回宽度')
  // **外层不再放开** —— 它是 width:100%，跟着面板走（2026-12-04 解耦）
  const outerAt = src.indexOf('ref: viewportRef')
  assert.ok(outerAt > 0, '外层容器没有 ref')
  const outerBlock = src.slice(outerAt, outerAt + 700)
  assert.match(outerBlock, /width: "100%"/, '外层仍由 pageW 决定宽度')
  // **不许用 max-content** —— 它是「无限撑开」，会把页内布局挤坏
  assert.equal(block.includes('max-content'), false, '用了 max-content —— 会把两栏挤在一起')
})

// ## 标签行不许换行（2026-12-04）
//
// 这一行只有三个标签 + 一个「峰时计费」徽章 + 设置按钮。
// `wrap` 在低峰时刚好排得下、高峰时多出那个徽章就排不下 ——
// **于是设置按钮被挤到第二行**，而它只在一半时间出现，很难复现。
test('标签行不换行，设置按钮不被挤下去', () => {
  const src = readFileSync(CLIENT_PATH, 'utf8')
  const at = src.indexOf('const normalContent = react.createElement(')
  const block = src.slice(at, at + 4000)
  assert.match(block, /flexWrap: "nowrap"/, '标签行还会换行')
  assert.equal(/flexWrap: "wrap"/.test(block), false, '标签行仍写着 wrap')
  // 设置按钮必须被一个不收缩的容器包住
  assert.match(block, /flex: "0 0 auto", display: "flex" \} \}, settingsButton/, '设置按钮没有被保护')
})

// ## 图表不能参与「面板宽度」的决定（2026-12-04）
//
// 原来的循环：
//
//     面板宽度 ← 量内容 ← 内容里有 SVG(width 写死) ← 面板宽度
//
// 一个正反馈 —— 它会把面板顶到上限，也让「按当前页量宽度」不成立
// （量到的永远是上一轮自己撑出来的值）。
//
// 修法：SVG 用 `width: 100%`，显示宽度交给容器；`viewBox` 仍按内容坐标。
test('图表 SVG 跟着容器走，不写死像素宽', () => {
  const src = readFileSync(CLIENT_PATH, 'utf8')
  const at = src.indexOf('viewBox: `0 0 ${W} ${H}`')
  assert.ok(at > 0, '没找到图表的 svg')
  const block = src.slice(at, at + 900)
  assert.match(block, /width: "100%"/, 'svg 仍写着固定像素宽度')
  // **跳过注释** —— 那段注释里正写着「原来写死 width: W」这句反例。
  const code = block.split('\n').filter((l) => !l.trim().startsWith('//')).join('\n')
  assert.equal(/width: W\b/.test(code), false, 'svg 仍用 W 当显示宽度')
})

// ## 先声明后用（2026-12-04）
//
// 一天的两次事故都是它：
//   - index.js 里 hostId 在 credentials 之前取 → 插件整块不加载
//   - client.js 里 pagerNeedW 声明在下面 → **组件渲染抛异常 → 圆圈消失**
//
// 而两次的现象都离真因很远（404、插件消失）。所以钉一条静态判据：
// **每个 useState 的声明位置必须在使用它之前。**
test('**跨组件共享的 state 必须声明在用它之前**', () => {
  // 全量判「每个 state 是否先声明后用」不可行：`menu`、`active`、`state`
  // 这类名字在别处到处出现，正则分不清是哪个组件的。
  //
  // 所以只钉**真正会跨很远使用的那一个** —— 面板宽度与屏幕所需宽度。
  // 2026-12-04 的两次事故都出在这一类：声明在下面、引用在上面，
  // ReferenceError → **组件整个不渲染 → 圆圈消失**。
  const src = readFileSync(CLIENT_PATH, 'utf8')
  for (const name of ['pagerNeedW', 'panelWidth']) {
    const declAt = src.indexOf(`const [${name}, set`)
    const useAt = src.indexOf(`typeof ${name} ===`)
    assert.ok(declAt > 0, `${name} 没有声明`)
    if (useAt > 0) assert.ok(declAt < useAt, `${name} 在声明前被使用`)
  }
})

// ## 横滑要能从竖向列表上抢到手势（2026-12-04）
//
// 症状：第三标签第二屏是竖向滚动列表，**横滑回不到上一屏**。
// 两个原因：
//   ① `setPointerCapture` 写在 setState 的回调里 —— 那个回调不保证
//      在当前事件里同步执行，而 `event.currentTarget` 出了事件就失效，
//      于是 capture 静默失败（外面还有 try/catch 吞掉）。
//   ② 判据是「横向 > 纵向」—— 竖列表上手指总带纵向分量，列表先赢。
test('横滑判据在事件体内同步 capture，且留纵向余量', () => {
  const src = readFileSync(CLIENT_PATH, 'utf8')
  const at = src.indexOf('const onPointerMove = (event) => {')
  assert.ok(at > 0, '没找到 onPointerMove')
  const block = src.slice(at, at + 1600)
  // ① 不许把 setPointerCapture 放进 setDrag 的回调里
  assert.equal(/setDrag\(\s*\(current\)/.test(block), false, '还在 setState 回调里做副作用')
  assert.match(block, /event\.currentTarget\.setPointerCapture/, '没有同步 capture')
  // ② 判据要有余量（不是纯 > 纵向）
  assert.match(block, /\* 1\.2/, '判据没有给纵向留余量')
})

// ## 内容块不该由窗口宽度决定（2026-12-04）
//
// 「标签左、数值右」如果靠 `marginLeft: auto` 实现，就等于要求
// 「内容两端对齐 → 容器够宽 → 容器宽到窗口」——
// 于是「这一块该多宽」变成了「窗口有多大」。
//
// 测试形态：数值行用两列 grid + 固定列间距，块宽按内容取。
test('数值行用 grid 而不拉满', () => {
  const src = readFileSync(CLIENT_PATH, 'utf8')
  const at = src.indexOf('const metricRow = (label, value, extra) =>')
  assert.ok(at > 0, '没找到 metricRow')
  const block = src.slice(at, at + 1400)
  assert.match(block, /display: "grid"/, 'metricRow 还是 flex')
  assert.match(block, /gridTemplateColumns/, '没有两列定义')
  assert.match(block, /justifyContent: "start"/, '没有「不撑满」')
  // 值那一列不许再用 marginLeft: auto 拉右缘
  const valueAt = block.indexOf('textAlign: "right"')
  assert.ok(valueAt > 0, '值列没有 textAlign: right')
  assert.equal(/marginLeft: "auto"/.test(block), false, '还在用 marginLeft: auto 拉满')
})
