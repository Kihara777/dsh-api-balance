# 无障碍审计报告 — WCAG 2.2 AA

- **标准**：Web Content Accessibility Guidelines 2.2，Level A + AA（56 条成功准则）
- **结论**：**通过（自审）** — 56 条准则中 47 条通过、9 条不适用
- **审计日期**：2026-12-23
- **审计对象**：`@kihara777/dsh-api-balance` 0.3.0-rc.4.1 的插件界面
- **机器可读结果**：[wcag-audit.json](wcag-audit.json)
- **审计方式**：axe-core 4.11.0 自动扫描 + 无头 Chromium 脚本检查 + 人工复核；测试项见 `test/wcag.test.mjs`，重新运行命令 `npm run audit:wcag`

## 范围

**在本报告范围内**（均有自动扫描或脚本证据）：

- 用量圆环弹出面板：「用量 / 余额 / 状态」三页（含分页指示点、图表、状态条与可展开组件）
- 设置页：界面 / 语音（模型、音色、朗读）/ 关于 / 开发者（排查、界面）
- 弹窗：充值说明、平台未登录提示、手动输入令牌表单
- 状态：强制高峰计费、强制余额/用量有效或失效及调试数字、界面调试 HUD、脱敏登录扫描信息
- 语言：中文 / English / 日本語；主题：浅色 / 深色（通过 DSH 主题 token 切换验证）
- 其他：320 CSS px 重排、文字间距覆盖、减少动态效果、键盘与焦点管理、24×24 CSS px 目标尺寸

**不在本报告范围内**：

- DSH 宿主页面外壳（侧栏、会话区、通用设置弹窗等）——由 DSH 自身维护
- 充值跳转的外部 `platform.deepseek.com` 页面
- 被 `LEGACY_VOICE_UI = false` 隐藏的旧语音包/后端设置界面
- 语音合成内容本身（Breeze 上游服务及其语音输出）

## 方法

1. **自动扫描**：对上述每个界面状态，在 zh/en/ja 与浅/深主题下运行 axe-core 全规则扫描（117 个状态/主题/语言组合）；并以同一脚本检查所有可见且可用的交互控件是否小于 24×24 CSS px。
2. **对比度复核**：axe 对半透明面板背景上的 118 个节点报告 `incomplete`（工具无法确定半透明背景的合成色）；用独立探针对主题文字色与实际合成背景计算对比度（见下表），全部 ≥4.5:1。
3. **键盘与焦点**：真实鼠标点击打开面板/弹窗；Esc 关闭；Tab/Shift+Tab 检查弹窗焦点陷阱；检查焦点进入面板、返回触发按钮、设置页返回按钮、分页指示点 Enter 切换、状态展开 Enter。
4. **目标尺寸**：逐个状态测量按钮、链接、输入框、select、textarea 与 `role=button/tab` 的矩形；关闭状态控件（inactive）不纳入。
5. **重排与文字间距**：320×640 视口检查面板边界与横向溢出；注入 1.5 倍行高、0.12em 字距、0.16em 词距、2em 段落间距后检查内容无裁切/横向溢出。
6. **减少动态效果**：`prefers-reduced-motion: reduce` 下切换分页，面板内不产生非加载类的过渡/位移动画。
7. **人工逐条核对**：56 条 A/AA 准则逐条填写状态与证据，见下表。

## 自动扫描结果

- 状态组合总数：**117**（含 zh/en/ja × 浅/深 × 各界面，及中文高峰模式、中文法定节假日模式、智能体提示词页面）
- axe violations：**0**
- 目标尺寸失败：**0**
- axe 手工复核项（半透明背景对比度）：**185** 个节点，均由独立探针复核通过

### 对比度探针

| 主题 | primary | secondary | ok | warn | danger | holiday |
|---|---|---|---|---|---|---|
| 浅色 | 18.66:1 | 5.73:1 | 4.95:1 | 4.96:1 | 5.66:1 | 6.56:1 |
| 深色 | 14.28:1 | 9.91:1 | 10.63:1 | 10.35:1 | 7.86:1 | 8.28:1 |

（正常文本要求 ≥4.5:1；全部通过。`holiday` 探针读的是 `--dshAb-holiday-text`，即通用 fallback 主题；7 套节日的 text/surface、text/bg、onAccent/accent、accent/track/chart1 对比度由 `test/holiday-theme.test.mjs` 逐对验算。）

## 键盘、焦点与手工检查

| 检查项 | 结果 |
|---|---|
| 打开面板焦点进入面板 | 通过 |
| Esc 关闭面板且焦点回到圆环触发按钮 | 通过 |
| 分页指示点可 Tab 聚焦、Enter 切换、24×24 目标尺寸 | 通过 |
| 充值弹窗打开后焦点移入弹窗 | 通过 |
| 弹窗内 Tab/Shift+Tab 焦点陷阱 | 通过 |
| Esc 关闭弹窗且焦点回到「充值」按钮 | 通过 |
| 状态组件可展开按钮 Enter/Space 切换 | 通过 |
| 减少动态效果设置下分页无位移动画 | 通过 |
| 320 CSS px 重排无面板溢出 | 通过 |
| 文字间距覆盖下无裁切/溢出 | 通过 |
| 聚焦控件不被遮挡（中心命中检查） | 通过 |

## 逐条 WCAG 2.2 A/AA 成功准则

| 准则 | 级别 | 状态 | 证据 |
|---|---|---|---|
| 1.1.1 | A | 通过 | Decorative icons aria-hidden; chart role=img with data summary; status strip role=img with affected/day count; icon-only controls have accessible names. |
| 1.2.1 | A | 不适用 | No prerecorded audio-only or video-only content; TTS is live synthesized speech with a visible text equivalent. |
| 1.2.2 | A | 不适用 | No prerecorded synchronized media. |
| 1.2.3 | A | 不适用 | No prerecorded synchronized media. |
| 1.2.4 | AA | 不适用 | No live audio-only or video-only content; usage narration is generated from visible text and has a text equivalent. |
| 1.2.5 | AA | 不适用 | No prerecorded audio described content. |
| 1.3.1 | A | 通过 | Tabs use role=tab/aria-selected; dialogs have accessible names; form fields have labels/aria-label; balance dl structure fixed (definition-list/dlitem clean). |
| 1.3.2 | A | 通过 | DOM order matches visual order; tabs, settings and debug sections read in logical sequence. |
| 1.3.3 | A | 通过 | Instructions do not rely on color, shape, size or position alone. |
| 1.3.4 | AA | 通过 | No orientation lock; UI reflows in portrait/landscape and at 320px. |
| 1.3.5 | AA | 通过 | Input purposes are programmatically identified; token field is labelled and accepts paste. |
| 1.4.1 | A | 通过 | Peak badge/text and status labels carry text; chart/status graphics have text alternatives and legend. |
| 1.4.2 | A | 通过 | No auto-playing audio; narration is user-initiated. |
| 1.4.3 | AA | 通过 | axe-core color-contrast: 0 violations across zh/en/ja, light/dark; manual contrast probe ≥4.5:1 for primary/secondary/status text. |
| 1.4.4 | AA | 通过 | Text resizes with browser zoom; 320px reflow check passes without loss of content/function. |
| 1.4.5 | AA | 通过 | No images of text; labels are real text. |
| 1.4.10 | AA | 通过 | Reflow at 320 CSS px: panel fits viewport, no horizontal overflow; content scrolls vertically. |
| 1.4.11 | AA | 通过 | Non-text contrast: chart palette ≥3:1 on light/dark panels; pager dots use secondary token; focus ring 2px brand color. |
| 1.4.12 | AA | 通过 | Text-spacing override (1.5 line-height, 0.12em letter, 0.16em word, 2em paragraphs) causes no clipping/overflow. |
| 1.4.13 | AA | 通过 | Hover/focus content is supplemental; no essential content depends on hover. |
| 2.1.1 | A | 通过 | All controls are native buttons/inputs or role=button with Enter/Space; pager dots are tabbable; modal/panel Escape closes. |
| 2.1.2 | A | 通过 | No keyboard trap; Tab/Shift+Tab cycle within modal, Escape closes and returns focus. |
| 2.1.4 | A | 通过 | No character-key shortcuts. |
| 2.2.1 | A | 通过 | No time limit. |
| 2.2.2 | A | 通过 | Only loading spinner (progress indicator); no distracting auto-moving content. |
| 2.3.1 | A | 通过 | No flashing content. |
| 2.4.1 | A | 通过 | Plugin UI is a single popover; focus moves directly into panel/dialog, no repeated blocks. |
| 2.4.2 | A | 不适用 | Plugin is not a standalone web page; its dialog has an accessible name. |
| 2.4.3 | A | 通过 | Focus order follows content; opening focuses first tab; closing returns focus to ring trigger; settings back returns to settings button. |
| 2.4.4 | A | 通过 | Links use descriptive text (repository link names the repository). |
| 2.4.5 | AA | 不适用 | Single popover surface, not a multi-page set with multiple ways. |
| 2.4.6 | AA | 通过 | Headings/labels describe topic or purpose (tabs, section titles, form labels). |
| 2.4.7 | AA | 通过 | Visible 2px focus outline on buttons/links/inputs/selects/textareas/tabindex elements. |
| 2.4.10 | AA | 通过 | Content organized with tabs and labeled sections; section labels describe purpose. |
| 2.4.11 | AA | 通过 | Focus not obscured: focus-into-view works in scrollable panel; modal focus trap verified; focus-hit check passes. |
| 2.5.1 | A | 通过 | Drag/swipe pagination has button alternatives (pager dots); no path-based gestures required. |
| 2.5.2 | A | 通过 | Buttons activate on click (up); no down-event activation. |
| 2.5.3 | A | 通过 | Visible labels are included in accessible names (axe label-content-name-mismatch clean). |
| 2.5.4 | A | 通过 | No device motion or user motion actuation. |
| 2.5.7 | AA | 通过 | Pager drag has keyboard/button alternatives with 24px targets. |
| 2.5.8 | AA | 通过 | Target-size measurement: 0 controls below 24×24 CSS px across all audited states. |
| 3.1.1 | A | 通过 | Document language follows DSH locale; zh/en/ja audited. |
| 3.1.2 | AA | 通过 | Language of parts set by document language; model names/technical terms are proper nouns. |
| 3.2.1 | A | 通过 | No context change on focus. |
| 3.2.2 | A | 通过 | Changes occur on explicit activation; no unexpected form submission. |
| 3.2.3 | AA | 不适用 | Single popover surface; no repeated navigation across pages. |
| 3.2.4 | AA | 通过 | Controls with same function are identified consistently across views and languages. |
| 3.2.6 | A | 通过 | Help/feedback link is consistently placed in About (GitHub Issues). |
| 3.3.1 | A | 通过 | Errors are described in text (API errors, invalid WAV, missing token). |
| 3.3.2 | A | 通过 | Inputs have labels/instructions; token and clone fields labelled. |
| 3.3.3 | AA | 通过 | Error messages state the problem and next step (e.g., WAV only, unreachable service). |
| 3.3.4 | AA | 不适用 | No legal/financial transaction occurs in plugin UI; top-up opens external platform. |
| 3.3.7 | A | 通过 | No repeated data entry required in a single flow. |
| 3.3.8 | AA | 通过 | Authentication is token paste/OS browser scan; no cognitive test, CAPTCHA or memory test. |
| 4.1.2 | A | 通过 | axe-core name-role-value checks clean; native controls with ARIA states. |
| 4.1.3 | AA | 通过 | Toast uses role=status/aria-live=polite; modal status text aria-live=polite. |

## 限制与声明

- 本报告是**维护者自审**（自动工具 + 脚本 + 人工核对），不是第三方认证，也未进行真实残障用户/读屏器人工测试。
- 测试环境：NixOS、Chromium 151、axe-core 4.11.0、DSH 0.3.0-rc.4；不同 DSH 版本的主题 token 或宿主外壳可能影响页面对比度/结构与本报告结果，升级后应重跑 `npm run audit:wcag`。
- 关于页里的「无障碍开发声明」说明的是**开发过程**：本插件由狐莉在小爪的无障碍辅助下开发；它不等于本文件的**产品无障碍声明**。
- 反馈无障碍问题：<https://github.com/Kihara777/dsh-api-balance/issues>（请附浏览器、读屏器与复现步骤）。
