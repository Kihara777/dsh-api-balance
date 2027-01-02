# 维护日志

中文 | [English](docs/MAINTENANCE.en.md) | [日本語](docs/MAINTENANCE.ja.md) | [偽中国語](docs/MAINTENANCE.pcn.md)

dsh-api-balance 软件更新维护日志。

## 2027-01-02T21:34:09+09:00

**摘要**：release 0.4.0-rc.1.2 — 中国法定节假日低谷计费、7 套节日主题、开发者开关与文档截图

- `package.json` 0.4.0-rc.1.2；tag `v0.4.0-rc.1.2` 与分支 `release/v0.4.0-rc.1.2` 指向本次发布的提交
- 自 0.4.0-rc.1.1 起的 21 个提交：中国法定节假日全天低谷计费（`lib/holidays.js`、`/api/api-balance/holidays` RPC、holiday-cn 数据源、6h TTL / 缓存 / 降级、三态 peak/holiday/offpeak）、7 套节日主题色（+fallback）整面板主题化与 OKLab 8 档图表、节假日三语语音、开发者「强制节假日主题」与 HUD/debug 的 holiday 状态、开发者模式总开关、图标重设计（双轨计量环）、徽章只留面板头部一处、九张暗色截图重拍
- `npm test` 140 项全过；WCAG 117 状态 0 违规（sourceHash 与当前源码一致）；`npm pack` 36 文件 / 1,118,057 B
- 四语 README 与 AGENTS.md 的版本 / 分支 / tag 引用同步为 0.4.0-rc.1.2

## 2027-01-02T17:20:00+09:00

**摘要**：docs(screenshots): 三语界面截图重拍（暗色主题，含节假日主题与开发者 UI）

- `docs/screenshots/{panel,voice,about}-{zh,en,ja}.png` 全部用新版插件在暗色主题下重拍（1200×1000 视口 @2x；余额 tab / 语音模型 tab / 关于 tab）
- 数据沿用 wcag-audit 的 mock（baseValue / voiceConfig）＋ 节假日 mock（今天=元旦），不暴露真实余额
- about 现在显示 0.4.0-rc.1.1 / MITNC-1.1 / ^0.4.0-rc.1 / 节假日数据 NateScarlet/holiday-cn 行
- 无代码改动（WCAG sourceHash 未变，无需重跑）；`npm test` 140 项全过

## 2027-01-02T17:02:00+09:00

**摘要**：fix(holiday): 节假日徽章只留面板头部一处（图表标题旁不再重复）

- `UsageChart` 不再渲染 holiday 徽章（`billingBadge(t, peak ? "peak" : null)`，去掉 holidayLabel prop）；图表配色仍按节日主题
- 面板头部（tabs 旁）的「<节日名>」徽章保留；aria/说明不变
- README 四语同步；`npm test` 140 项全过；WCAG 117 状态 0 违规（节假日页面现在只有面板头部 1 处徽章）

## 2027-01-02T16:30:00+09:00

**摘要**：feat(dev): 开发者模式总开关——关闭即上锁，需再次连点版本号 7 次启用

- 开发者页顶部新增「开发者模式」总开关（pill 按钮「开（点击关闭）」，aria-pressed=true，title 提示后果）；点击 → `updateDev({ unlocked: false })` 并切回「关于」tab（既有 effect 在 unlocked 变 false 时把 settingsTab 调回 about）
- 锁定后「开发者」tab 与所有 dev 覆盖（强制峰/节假日/余额/用量数字/HUD）全部不生效（都以 devUnlocked 为前提）
- 再次启用仍走「关于」页连点版本号 7 次（tapVersion 原有路径）
- 三语字典 dev.masterLabel / dev.masterOn / dev.masterHint；`npm test` 140 项全过；WCAG 117 状态 0 违规（developer 两子页覆盖新开关）

## 2027-01-02T16:18:00+09:00

**摘要**：feat(dev-ui) — 开发者「界面」加节假日主题强制（7 节日 + fallback / 关闭）；HUD 与 debug 加 holiday 状态

- `dev.forceHoliday`（auto / off / `new-year` `spring-festival` `qingming` `labour-day` `dragon-boat` `mid-autumn` `national-day` `holiday-default`）：选节日按该主题着色（不看今天是不是节假日），选「关闭」不显示节假日状态；`readDevConfig` 白名单校验、`devOptionsActive` 计入
- 「界面」页新增「强制节假日主题」选择行 + 提示；优先级：强制节假日 > 强制高峰/低谷（强制高峰仍盖掉自动节假日）
- 调试对象加 `holiday: {auto, forced, theme, shown}`；HUD 文本加 `holiday .../theme`
- `npm test` 140 项全过；WCAG 117 状态 0 违规（含中文节假日模式；developer-ui 状态覆盖新增的「强制节假日主题」行）

## 2027-01-02T16:10:00+09:00

**摘要**：feat(holiday-theme) — 节假日按节日换主题色（7 套 + fallback）并整面板主题化

- 节日主题表 `HOLIDAY_THEMES`（GPT 设计师）：元旦晴空蓝 / 春节琥珀金 / 清明柳绿 / 劳动鸢尾紫 / 端午青碧 / 中秋靛蓝 / 国庆锦绣紫 + fallback 远山蓝，浅/深各一套；春节、国庆刻意避开高峰红（色相 38–43° / 316–319°）
- 图表 8 档改 OKLab 插值（chart1→chart8）；对比度：text/surface、text/bg、onAccent/accent ≥4.5:1，accent/track/chart1 对 surface ≥3:1
- 整面板主题化：`data-holiday-theme` 挂在面板根与发送键旁的用量环；CSS 变量覆盖 `--dsw-specific-menu`、`--dsw-alias-border-*`、`--dsw-alias-interactive-bg-hover`、`--dsw-alias-brand-primary`、`--dshAb-primary-bg/text`；标签选中态（主题底+文字+2px 指示条）、环旁百分比色；多个节日按固定优先级取一个主题
- 徽章去掉「· 全天低谷」后缀（只显示节日名，如「元旦」）；语音/aria/提示语仍保留「全天低谷计费」说明
- 测试：新增 `test/holiday-theme.test.mjs`（数据完整性、对比度、色相、接线）；`npm test` 140 项全过；WCAG 117 状态 0 违规（中文节假日模式 22 状态，holiday 探针 6.56 / 8.28）

## 2027-01-02T14:25:00+09:00

**摘要**：feat(holidays) — 中国法定节假日全天低谷计费（晴空蓝第三种颜色 + 语音 + 自动更新的数据源）

- 判定依官方定价页脚注：周一至周五（**不含中国法定节假日**）09:00–12:00、14:00–18:00 为高峰，其余（含周末及中国法定节假日全天）低谷；三态 `peak / holiday / offpeak`
- host：新增 `lib/holidays.js`（解析/合并/北京日期）与 `/api/api-balance/holidays` RPC（`api-balance/holidays`）；数据源 NateScarlet/holiday-cn（MIT），6 小时 TTL 拉当年±1 年 JSON，缓存 `$DSH_HOME/api-balance-holidays.json`，失败退盘标 stale，客户端降级按普通峰谷
- client：`billingState()` 三态；节假日表 localStorage 缓存、6 小时刷新；环/进度条/明细点/图表/加载动画改晴空蓝（浅 #0066CC / 深 #79BDFF）；面板与图表头部显示带日历图标的「<节日名>」徽章；关于页加数据来源行
- 语音：语音包新增 `holiday` 片段；中文「现在是法定假日时段，请注意休息哦～」，en/ja 不提休息；问候后与状态切换播报（边界播报三态化）
- 测试：新增 `test/holidays.test.mjs`、`test/release-metadata.test.mjs` 加 files 覆盖守护；`npm test` 136 项全过；WCAG 117 状态 0 违规（含中文节假日模式 22 个状态，day 固定 mock）
- 图标：GPT 设计师（gpt-6.3-astra）按「双轨计量环」重设计 `icon.svg`（外环红→琥珀→绿渐变 + 一段晴空蓝表示法定节假日；内环用量进度；中心琥珀刻度），并渲染 `assets/icon-180.png`（180×180）

## 2026-12-28T18:52:32+09:00

**摘要**：release 0.4.0-rc.1.1 — 语音服务状态显示 CPU/GPU 后端

- `readVoiceBackend` 改 `journalctl --grep backend: -n 1 --reverse`（原 `-n 200` 窗口被 TTS 输出挤出→null→只显示「正常」）；「状态」页第一屏加本机语音服务状态块
- 新增 `test/voice-backend-status.test.mjs`；`npm test` 126 项全过；WCAG 95 状态 0 违规
- 验证：本机后端读取实测 `backend: CPU`（与截图「降级：后端 CPU」一致）；重启 breeze-tts 后 `Vulkan0`（同一读取路径）

| 提交 | 说明 |
|------|------|
| `3f61e5b` | fix(voice-status): 后端读取改用 journalctl --grep/--reverse；「状态」页第一屏加本机语音服务状态块 |
| `e9128f4` | chore(release): 0.4.0-rc.1.1 — 版本与文档引用同步 |
| 本条目 | docs(MAINTENANCE): 记录 0.4.0-rc.1.1 发布 |

## 2026-12-28T17:57:25+09:00

**摘要**：release 0.4.0-rc.1 — 只支持 DSH 0.4 宿主（^0.4.0-rc.1）

- `engines.dsh`、`peerDependencies`/`devDependencies` 的 `@deepseek-ai/dsh-credentials` 收紧为 `^0.4.0-rc.1`/`0.4.0-rc.1`（0.3 宿主不再安装）
- 自 0.3.0-rc.4.3 起：turn-jumper 所有定位平滑滚动、滚不动判定等滚动停稳、近底部向上跳先脱离跟随尾部；无会话首页隐藏 DSH 开发者工具 launcher；余额缓存与首次轮询重试；许可改为 MITNC-1.1
- 判据：`npm test` 124 项全过；WCAG 95 状态 0 违规；`npm pack` / `publish --dry-run` 通过；turn-jumper 定位浏览器实测已验；四语版本引用同步

| 提交 | 说明 |
|------|------|
| `3565d91` | chore(release): 0.4.0-rc.1 — engines/peer 收紧为 ^0.4.0-rc.1；版本与文档引用同步 |
| 本条目 | docs(MAINTENANCE): 记录 0.4.0-rc.1 发布 |

## 2026-12-23T17:14:59+09:00

**摘要**：修复切会话或首次轮询失败时用量环右侧余额文字缺失

- 根因：切换会话会让 ApiBalanceMeter 重新挂载，balance 从 null 开始（旧值不跨实例），右侧先只剩百分比约 1–2 秒；首次挂载轮询失败时旧实现静默返回，要等满 15 分钟下一次轮询才回来。
- 修复：`lib/client.js` 加模块级最近成功余额缓存（1 小时 TTL）初始化 state，成功路径统一走 `rememberBalance`；挂载轮询失败按 3s/10s/30s 短退避重试，卸载时清 timer。
- 判据：`npm test` 121 项全过（新增 `test/balance-cache.test.mjs`）；WCAG 审计 95 状态 0 违规 0 目标尺寸失败（`scripts/wcag-audit.mjs` 会话选择加未选中会话兜底，报告刷新）；真机验证：离开会话再切回 230ms 内显示 `56% - ¥344.06`；首次 query 模拟 500 后 3015ms 重试成功。

| 提交 | 说明 |
|------|------|
| `e7a64c9` | fix(client): 余额缓存与首次轮询重试，切换会话后保留余额文字 |
| 本条目 | docs(MAINTENANCE): 记录余额文字缓存与轮询重试 |

## 2026-12-23T13:35:00+09:00

**摘要**：发布 0.3.0-rc.4.3（插件索引安装、通用提示词、Vulkan 验证收尾）

- 变更：`91bd116` 文档加入 DSH 插件索引安装；`c7b325a` 清理无 Breeze 文案、新增三语通用智能体提示词与 `docs/AGENT_PROMPT.md`、补 Vulkan 容器验证记录；版本与四语文档同步 `0.3.0-rc.4.3`。
- 判据：`npm test` 117 项全过；WCAG 95 状态 0 违规；`npm pack` / `publish --dry-run` / 默认安装通过；GPU Vulkan0（Debian sid 容器）与 CPU 回退（Debian 12 容器）已验证；#2/#3 已关闭。

| 提交 | 说明 |
|------|------|
| `722148c` | chore(release): 0.3.0-rc.4.3 |
| 本条目 | docs(MAINTENANCE): 记录 0.3.0-rc.4.3 发布 |

## 2026-12-23T11:30:00+09:00

**摘要**：issue 2/3 收尾——无 Breeze 文案清理、通用智能体提示词、Vulkan 容器验证

- issue 2 收尾：`apiErr.modelDisabled` 三语去掉裸露的 `DSH_VOICE_MODEL_STATE`；新增 `test/no-breeze-copy.test.mjs` 覆盖三语无环境变量/NixOS 术语、朗读失败指引、浏览器回落语言与异步 `voice-status`；无 Breeze 中文界面拦截实测显示「连不上（unreachable）」且无违禁词、无 pageerror。
- issue 3 的交付改为通用智能体提示词：设置页 `voice.agentPromptText` 三语扩充「已有服务可跳过」「容器/WSL Vulkan 回落如实报告」「Linux/Windows/macOS 自启动」；新增独立 [docs/AGENT_PROMPT.md](AGENT_PROMPT.md)（与设置页逐字同步，`test/agent-prompt.test.mjs` 校验），README 与四语文档只留指引。
- GPU/Vulkan：Debian sid 容器（glibc 2.44、Mesa 26.3.2、透传 `/dev/dri` + `/dev/kfd`）用官方 v0.1.7 二进制 + q8_0 模型验证 **Vulkan0**：首块 143 ms、MP3 合成 200/18480 bytes；Debian 12 bookworm 的旧 Mesa 不支持 Strix Halo（回退 CPU），宿主 Mesa 挂入也因 glibc 过旧失败；`docs/breeze-managed-validation.md` 与 README/四语文档已更新。
- 验证：`npm test` 117 项全过；WCAG 审计 95 状态 0 违规 / 0 目标尺寸失败，报告刷新。

| 提交 | 说明 |
|------|------|
| `c7b325a` | fix(voice): 通用智能体提示词与无 Breeze 文案收尾，补 Vulkan 验证记录 |
| 本条目 | docs(MAINTENANCE): 记录 issue 2/3 收尾与 Vulkan 验证 |

## 2026-12-23T10:20:00+09:00

**摘要**：修正语音状态与描述——去掉「后端没量到」、NixOS 中性化、移除 G41 声线

- 状态：健康但未读到后端日志时只显示「正常」（三语同步），不再加「（后端没量到）」括号，颜色按正常处理。
- NixOS 描述中性化：文档把 NixKits 模块写成只生成同一份 `config.json`（并由它管理 Breeze 服务），非 NixOS 可按同一 schema 手写；「使用默认音色（NixOS）」去掉 NixOS；克隆提示去掉「不会进入 Nix store」；智能体提示词描述与第 5 步去掉 NixOS 专属说法，提示词不再按平台 / NixOS 隐藏（只保留未启用内置且非声明式生成）；NixOS 托管提示与 breeze-runtime 报错同步改写。
- G41：移除 UI 问候提示里的「本地 G41 声线」、当前音色不再显示配置里的默认音色 id（私有本地内容）；README/四语文档/AGENTS/index 注释与测试夹具中的 g41 全部清掉。
- 验证：真实面板中文实测——模型页「正常」无括号；音色页「当前音色：默认」「使用默认音色」、克隆提示「不会写入项目或仓库」、无 G41/NixOS/Nix store；`npm test` 111 项全过（新增 test/description-neutrality.test.mjs 4 项）；WCAG 审计 95 状态 0 违规 / 0 目标尺寸失败，报告已更新。

| 提交 | 说明 |
|------|------|
| `93b513d` | fix(copy): 去掉后端没量到的括号，NixOS 描述中性化（NixKits 只生成配置），移除 G41 声线 |
| 本条目 | docs(MAINTENANCE): 记录文案中性化与 WCAG 报告刷新 |

## 2026-12-23T09:52:00+09:00

**摘要**：修复切换会话后用量环消失——定位自愈、作用域限定与原生环兜底

- 根因（结构性）：圆环按钮是通过把 React 节点搬进 composer dock 来替代原生 ContextMeter 的。旧逻辑有三处薄弱：① `findOriginalMeterRoot()` 全页 `querySelector`，多 composer/过渡期可能锚到别的环；② 只有成功找到原生环后才挂 `MutationObserver`，会话切换时原生环尚未挂载/被替换就直接放弃，之后没有重试；③ CSS 无条件隐藏原生环/触发器，一旦替代按钮不在（返回 null、插槽未渲染或节点丢失）整个位置就空了。刷新会重新挂载并重新就位，所以「刷新即恢复」。
- 修复：查找限定在当前 composer（`[data-conversation-region="composer"]` / `conversation.composer.bar`）；先观察 composer 子树再找锚点；1 秒兜底重试；仅当同 composer 存在 `[data-dsh-api-balance]` 时才用 composer 作用域规则隐藏原生环/触发器，否则保留原生环兜底。
- 验证（真实 DSH 会话 + 注入模拟竞态）：① 模拟挂载时找不到原生环（临时让 querySelector 对环/dialog 返回 null），旧代码按钮留在 slot，新代码在定时器/观察器后自动回到 composer dock（`inDock=true, inSlot=false`）；② body 前置伪 `.JObwrW_root` 诱饵时，按钮仍落在当前 composer 的原生环之后；③ 去掉替代按钮的 data 标记后，原生环计算样式由 `none` 恢复为 `flex`（兜底可见）；④ `npm test` 107 项全过（新增 test/meter-placement.test.mjs 3 项）；WCAG 审计 95 状态 0 违规 / 0 目标尺寸失败（报告已更新）。

| 提交 | 说明 |
|------|------|
| `dde5fed` | fix(client): 切换会话后圆环自愈并限定原生环查找范围 |
| 本条目 | docs(MAINTENANCE): 记录切换会话圆环消失修复与 WCAG 报告刷新 |

## 2026-12-23T08:56:00+09:00

**摘要**：界面设置分可用/弃用标签、按钮固定高度并折叠溢出文字、开发者内标签改名语音

- 「界面」设置新增内标签：可用 / 弃用；5 项可用设置留「可用」，底部统计条与疑问窗口整页滚动移入「弃用」；弃用行保留「已停用」说明。
- 面板按钮统一固定 24px 高度（box-sizing、line-height 18、2px 上下内边距、white-space nowrap、overflow hidden、text-overflow ellipsis），避免长译文与窄面板把按钮撑高。
- 开发者内标签「排查」改名「语音」（English: Debug→Voice，日本語: 診断→音声），与设置的「语音」标签一致。
- 验证：真实 DSH 会话语境（日本語 UI）设置「界面」内标签为「利用可能 / 非推奨」，弃用视图只含两项旧设置；面板内 11 个按钮实测高度全部 24px（non24=0）；解锁开发者模式后内标签为「音声 / 界面」；`npm test` 104 项全过（新增 3 项）；WCAG 审计 95 状态 0 违规 / 0 目标尺寸失败，报告已更新。

| 提交 | 说明 |
|------|------|
| `6d27468` | feat(ui): 界面设置分可用/弃用标签，按钮固定高度折叠文字，开发者排查改语音 |
| 本条目 | docs(MAINTENANCE): 记录界面标签/按钮样式调整与 WCAG 报告刷新 |

## 2026-12-23T08:30:00+09:00

**摘要**：修复 DSH 0.3 助理操作栏结构变化导致的播报按钮消失

- 根因：DSH 0.3 把助理操作栏的复制、反馈 slot、分支、用量 pill 拆进 slot 包装，外层直接子按钮从 4 个变成 2 个；旧 `findActionBars` 按「直接子按钮 ≥ 3」判断消息栏，整条助理消息被排除，所有播报按钮消失。
- 修复：识别 `[data-clock="end"]` 与 `[data-slot="conversation.chat.assistant-actions"]`，并限制在 `[data-turn-tail]` 内且排除代码块；用户栏 `data-clock="start"` 不选。
- 验证：真实会话中助理操作栏重新出现播报按钮（可见、位于复制/反馈/分支旁、order=-1），点击后切换为停止图标且无 pageerror；`npm test` 101 项全过（新增源码回归测试）；WCAG 审计 95 状态 0 违规/0 目标尺寸失败（报告同步更新）。

| 提交 | 说明 |
|------|------|
| `0acd5b7` | fix(speech): 适配 DSH 0.3 助理操作栏 slot 结构，恢复播报按钮 |
| 本条目 | docs(MAINTENANCE): 记录播报按钮修复与 WCAG 报告更新 |

## 2026-12-23T06:55:00+09:00

**摘要**：关于页加入作者狐莉和小爪与无障碍声明，更新三语截图

- 作者（`package.json.author`、关于页、LICENSE）改为 `狐莉和小爪`；关于页新增「无障碍声明」段与无障碍目标/未审计说明；README 与四语文档新增无障碍声明章节；NixKits 插件文档与索引作者同步。
- 重新截取 `about-zh/en/ja.png`（mock 作者与 debug 数据）；`npm test` 95 项全过。

| 提交 | 说明 |
|------|------|
| `bb7f077` | feat(about): 作者改为狐莉和小爪，加入无障碍声明 |
| `6e4cf5d` | docs: 更新含作者与无障碍声明的关于页三语截图 |

## 2026-12-23T06:30:00+09:00

**摘要**：精简关于页并更新三语截图

- 关于页去掉重复的「关于用量环」标题、包名、简介与「主页」（主页与仓库指向同一仓库）；许可改显示 `MITNC-1.0`；保留版本（可连点）、作者、仓库、许可、DSH 兼容、配置文件、开发者状态与刷新按钮。
- 四语文档/README/AGENTS 同步描述；headless 重截 `about-zh/en/ja.png`（mock 数据、纯色背景）；`npm test` 94 项全过。

| 提交 | 说明 |
|------|------|
| `73a1216` | fix(settings): 精简关于页，去除重复标题/包名/简介/主页信息 |
| `d1c7dd9` | docs: 更新精简后的关于页三语截图 |

## 2026-12-23T05:45:00+09:00

**摘要**：About 标签、Android 式开发者模式、界面调试与文档图标/三语截图

- 设置页新增「关于」标签：包名、版本、作者、简介、主页、仓库、许可、DSH 兼容、配置文件、开发者模式状态；连续点击版本号 7 次（2 秒内）解锁隐藏的「开发者」标签（Android 式）。
- 语音「排查」子标签迁入开发者菜单：排查（暂停注入探针、导出调试信息、重置开发者选项）+ 界面（强制高峰/低谷计费、强制余额/用量有效或失效并显示调试数字、界面调试信息与 HUD、脱敏浏览器登录扫描报告）。任一开发者选项启用时设置按钮显示「开发者模式」。
- 强制禁用：配置文件 `devMode: false`（NixKits `services.dsh-voice.devMode = false` 声明式写入）或 `DSH_API_BALANCE_DEV_MODE=0`；禁用时开发者标签隐藏、连击版本号只提示。新增 `/api/api-balance/debug`（版本/配置/脱敏扫描报告，不含令牌）。
- 文档：README 与四语文档顶部展示插件图标；新增 zh/en/ja 界面截图（panel/voice/about，共 9 张，headless 实测），README/AGENTS/四语文档补 About/开发者模式与配置 schema；文案 421 条。
- 测试：新增 `test/about-developer.test.mjs`；`npm test` 94 项全过；真机 headless 验证 About、7 连击、强制峰谷/有效失效/调试数字/HUD、按钮标签、配置强制禁用与提示；`/debug` 探针验证版本、devMode 强制禁用与脱敏；`npm pack` 31 文件 1.2 MB。

| 提交 | 说明 |
|------|------|
| `99d17b9` | feat(settings): About 标签、Android 式开发者模式与界面调试 |
| `f27a718` | docs: 插件图标、三语界面截图与 About/开发者模式说明 |

## 2026-12-23T04:52:00+09:00

**摘要**：README/四语文档顶部添加 Awesome DSH Plugin 与 npm 版本徽章

- 依据 awesome-dsh-plugin README 的官方 Badge 段加入 `https://awesome-dsh-plugin.com/badge.svg` 链接；同时加 npm 版本徽章（当前显示 0.3.0-rc.4；下载量徽章在 npm 统计尚未就绪时显示 package not found/too new，暂不加）。文档改动，`npm test` 91 项全过。

| 提交 | 说明 |
|------|------|
| `6183510` | docs(readme): 添加 Awesome DSH Plugin 与 npm 版本徽章 |

## 2026-12-23T04:45:00+09:00

**摘要**：用户配置目录 voice 配置文件兼容层与智能体配置提示词

- 新增 `~/.config/dsh-api-balance/config.json`（`XDG_CONFIG_HOME` / `DSH_API_BALANCE_CONFIG` 覆盖）读取：`source` + `voice.{endpoint,id,instruction,service,modelState,defaultModel,modelDirs}`；优先级 env > 文件 > 默认；外部模式识别包含配置文件字段与 `source: "nixos"`；`speech` 的 `instructions` 支持文件设置。
- 外部 / NixOS 模式：设置页「模型」只保留当前模型只读信息、服务状态、朗读与克隆音色；模型切换控件只在插件内置托管模式显示。
- 新增智能体配置提示词（三语，含配置 schema/校验/许可提醒）：当未启用内置 Breeze、非 NixOS 声明式配置，且平台非 Linux 或非 NixOS 时，在模型页显示可复制提示词（`voice.agentPrompt*`，字典 361 键）。
- 测试：新增 `test/voice-config-file.test.mjs`（配置文件读取/非法 JSON/路径优先级 + 静态约束）；`npm test` 91 项全过；集成探针验证 file 字段、declarative 标记、env 覆盖与 instruction 传入 Breeze。NixKits 声明式生成同步待提交。

| 提交 | 说明 |
|------|------|
| `149c4e4` | feat(voice): 用户配置目录 voice 配置文件兼容层与智能体配置提示词 |

## 2026-12-23T04:05:00+09:00

**摘要**：下一版本 0.3.0-rc.4.1 准备（peerDependencies、Breeze 不可达提示）

- `@deepseek-ai/dsh-credentials` 从 `dependencies` 迁到 `peerDependencies ^0.3.0-rc.4` + `devDependencies 0.3.0-rc.4`（官方 DSH 包共享实例约定）；lock 同步 engines `^0.3.0-rc.4`；发布元数据测试断言 peer/dev/files。
- 朗读遇到 `breeze-unreachable` 时 toast 改为可操作提示（去设置安装本地 Breeze 或开启浏览器回落），三语新增 `speech.breezeUnreachableHint`（字典 355 键）。
- 版本升到 `0.3.0-rc.4.1`（当前 DSH 0.3.0-rc.4 的修复版）；README/AGENTS/四语文档版本、安装命令、release 分支/tag 引用同步。
- 验证：`npm test` 89 项全过；隔离 DSH_HOME 用 pnpm 安装本地 tarball 成功、`--dump-config` 可见插件层（pnpm 仍提示缺失 peer——DSH profile 里由宿主运行时提供，属预期）；`npm pack` 22 文件 327.1 kB。
- 待办：npm/GitHub Release 尚未发布（需拍板后走 2FA）；发布后更新 NixKits 稳定封装到 npm 0.3.0-rc.4.1。

| 提交 | 说明 |
|------|------|
| `ab4b2c9` | fix(release): 下一版本 0.3.0-rc.4.1 准备 |

## 2026-12-23T00:15:00+09:00

**摘要**：Breeze 托管子进程启动失败快速上报

- `breeze-runtime.js` 记录 `spawnError`，`waitHealthy` 首轮检查；二进制不可执行/不存在时立即以 `managedStartFailed` 报错，不再等 120 秒健康超时；新增回归测试。
- 验证：`npm test` 89 项全过；坏二进制启动在 <300ms 内失败。

| 提交 | 说明 |
|------|------|
| `00b7b61` | fix(breeze): 托管子进程启动失败立即可见 |

## 2026-12-22T23:58:00+09:00

**摘要**：插件托管本地 Breeze 运行时（Linux x64）与无服务降级修补

- 新增 `lib/breeze-runtime.js`：下载并校验官方 v0.1.7 linux-x64-vulkan 运行时（72,505,162 字节）+ 解压 + 子进程管理（回环端口自动避让、健康检查、backend 日志解析、pid 接管、自动重启上限、退出清理）；仅 `linux/x64`，glibc ≥ 2.35、AVX2，NixOS 默认拒绝托管（提示用 NixKits `services.dsh-voice`）。
- 插件 host：`/voice-config` 增加 `managedAction` install/start/stop/restart 与 `acceptLicense`；托管模式模型切换直接重启子进程并回滚；`/voice-status` 改异步 journalctl 且用 `DSH_VOICE_SERVICE`，托管模式读子进程日志；未设 `DSH_VOICE_ID` 时省略 `voice` 走 voice design（支持 `DSH_VOICE_INSTRUCTION`）；新增 `DSH_BREEZE_DATA_DIR` / `DSH_BREEZE_BINARY` 高级覆盖。
- 客户端：设置 → 语音 → 模型新增「本地 Breeze（插件托管）」面板（下载/启用、同意权重许可、启动/停用/重启、状态与端点）；模型默认选项改中性；浏览器回落语言跟随页面语言；`/voice-status` 自动刷新。
- 文档四语 + AGENTS 更新托管安装、平台/许可/安全边界；新增 `test/managed-breeze.test.mjs`（平台门槛 + 假 server 生命周期 + 静态断言）。
- 验证：`npm test` 88 项全过；假 Breeze 进程集成探针：start 202→running、speech 200（payload 无 voice）、model default 切换换 pid、stop 200 enabled=false pid=null、install 202→running；真实 72.5 MB 运行时下载/哈希/解压实测成功；**未在真实非 NixOS 机器上跑完整 UI/GPU 流程**。

| 提交 | 说明 |
|------|------|
| `e8a85a1` | feat(breeze): 插件托管本地 Breeze 运行时（Linux x64）+ 无服务降级修补 |

## 2026-12-22T23:25:00+09:00

**摘要**：用量环 0.3.0-rc.4 发布准备（DSH 元数据/图标、文档对齐、AGENTS 部署指南）

- 版本对齐 DSH `0.3.0-rc.4`，`engines.dsh ^0.3.0-rc.4`；新增 `locale/en.json` / `zh.json` / `ja.json`（标题「用量环」）与峰/谷渐变用量环图标 `icon.svg` + `assets/icon-180.png`；exports/files 补 locale、icon、docs、assets
- 四语 README/docs：删除「不提供 npm」说明，安装改为 npm / GitHub 源码 / NixKits 三路线，清理已归档语音包/TTS 旧章节并更新当前语音与多语言文案数（315）；新增 `AGENTS.md` 智能体部署指南
- 新增 `test/release-metadata.test.mjs`；`npm test` 85 项全过；`npm pack --dry-run` 包 303.4 kB（21 文件）

| 提交 | 说明 |
|------|------|
| `87fbc87` | chore(release): 用量环 0.3.0-rc.4 发布准备 |

## 2026-12-22T21:12:00+09:00

**摘要**：0.1.76——英日内层音色标签改名，避免与外层语音标签重名

- 真机日文界面发现外层「音声」与内层子标签「音声」重名；en 从 Voice 改为 Voice/Clone，ja 从 音声 改为 音色（与面板标题一致）；npm test 84 项全过

| 提交 | 说明 |
|------|------|
| `906da18` | fix(i18n): 英日内层音色标签改名，避免与外层语音标签重名 |

## 2026-12-22T21:05:00+09:00

**摘要**：0.1.75——修 serverErrorText 顶层 code 与 tr 被表格行变量遮蔽

- 真机验证抓到两处：clone 错误响应带顶层 code 而 serverErrorText 只读 reason/details；textOf 表格行回调参数名 tr 遮蔽模块翻译函数导致前缀 catch 退回原始 textContent。均已修并加回归断言；npm test 84 项全过

| 提交 | 说明 |
|------|------|
| `f7d0e17` | fix(i18n): serverErrorText 读顶层 code；表格行回调不再遮蔽翻译函数 tr |

## 2026-12-22T20:55:00+09:00

**摘要**：0.1.74——客户端硬编码清理 + 服务端错误三语映射

- 客户端：语音服务状态/组件计数/候选无效/菜单导出全部接入 i18n；朗读按钮 aria-label 改 tr("speech.btnLabel")，识别与暂停清理改用 data-tts-speak/data-tts-btn；toast/错误/代码与表格拼句按当前语言；NOISE/用量/日期/菜单识别补英日关键词
- 服务端：voice-config、voice-clone、模型下载/切换、余额/用量查询错误加 code/reason + params；前端 serverErrorText 查 apiErr.<code>，未知回退原文；三语各 315 键、占位符一致；npm test 84 项全过（新增 test/localization.test.mjs）

| 提交 | 说明 |
|------|------|
| `3590327` | i18n: 清客户端可见硬编码并为服务端错误加三语映射 |

## 2026-12-22T20:25:00+09:00

**摘要**：0.1.73——语音设置拆成模型/音色/朗读/排查四个子标签

- `VoiceSettingsModal` 增加 `voiceTab` 子标签栏（tablist/aria-selected）；服务状态+模型在「模型」，克隆/默认音色在「音色」，自动播报/自动朗读/速度/回落在「朗读」，暂停注入/导出调试在「排查」；`BreezeVoiceSection` 按 section 渲染；三语文档与键同步；npm test 80 项全过

| 提交 | 说明 |
|------|------|
| `b0dbf9a` | feat(ui): 语音设置拆成模型/音色/朗读/排查四个子标签 |

## 2026-12-22T20:10:00+09:00

**摘要**：0.1.72——可见语音设置剩余硬编码中文接入三语

- 自动朗读/速度/回落/排查/导出调试全部改用 t("voice.*")，三语各补 20 键；可见语音设置非注释中文行=0；npm test 80 项全过

| 提交 | 说明 |
|------|------|
| `7e69a84` | i18n(voice): 可见语音设置剩余硬编码中文接入三语 |
| `09caa4b` | release: 0.1.72（可见语音设置三语化） |

## 2026-12-22T19:12:00+09:00

**摘要**：fix(ui): 当前模型标签显示激活的官方量化分支

- 真机点选 q4_k-dd2 后发现服务端已切但设置页仍显示「默认」；activeModelLabel 补 variant 分支，显示 activeVariantId/activeLabel；npm test 80 项全过

| 提交 | 说明 |
|------|------|
| `6c1a9d6` | fix(ui): 当前模型标签显示激活的官方量化分支 |

## 2026-12-22T18:55:00+09:00

**摘要**：审计 P1 修复 + 0.1.71 版本/依赖/测试/文档对齐

- `/tts` 补 IPv4-mapped IPv6 拦截与禁止重定向；浏览器扫描只外发 userToken 精确候选且仅 true 才落盘；tts-debug 默认脱敏；zip 解压有上限；失败原因成功后清除；连接平台改手动粘贴真实流程
- 版本 0.1.71，`dsh-credentials` 对齐宿主 0.3.0-rc.4；加 `npm test` 与 GitHub Actions；四语文档对齐当前语音 UI/归档旧入口；80 项测试全过

| 提交 | 说明 |
|------|------|
| `06b09c9` | fix(audit): 修 SSRF 绕过/候选外发/调试日志/zip 解压与失败提示 |
| `d9e2360` | chore: 版本 0.1.71 / 依赖 0.3.0-rc.4 / npm test + CI；文档对齐 |

## 2026-12-22T18:20:00+09:00

**摘要**：fix(voice): 官方模型下载支持 .part 断点续传

- 实测下载中 DSH 重启会留下 `.part`；改为保留前缀并算已有 sha256，用 HTTP Range 续下剩余字节；完整但校验失败才删除 `.part`
- 判据：`node test/breeze-voice.test.mjs` 过；续传实测在部署后记录

| 提交 | 说明 |
|------|------|
| `5801f08` | fix(voice): 官方模型下载支持 .part 断点续传 |

## 2026-12-22T18:04:24+09:00

**摘要**：feat(voice): 模型选择改为官方量化分支预设，按需下载校验

- 移除自定义路径：模型下拉列出 Breeze-TTS-2 官方 7 个量化分支，地址/大小/sha256 内置；首次选未缓存分支后台下载到 `~/.local/share/breeze-tts/models/`，校验后写状态并重启 breeze-tts，失败回滚并清理 `.part`
- `GET /voice-config` 返回安装进度，设置页显示下载百分比/重启中；四语文档同步；12 套测试全过

| 提交 | 说明 |
|------|------|
| `19cdad8` | feat(voice): 模型选择改为官方量化分支预设，按需下载校验 |

## 2026-12-22T17:33:06+09:00

**摘要**：feat(voice): 自定义 Breeze 模型/克隆音色，并修复长回复朗读不完整

- 新增 `/voice-config`（默认/自定义 .gguf 模型、默认/克隆音色）与 `/voice-clone`（WAV+逐字文本），模型切换通过状态文件重启 user 级 breeze-tts，失败自动回滚；克隆素材只存 `$DSH_HOME`（0600）
- 朗读改按 DSH 0.3 `turn-tail` / `data-chat-group-part="response"` 取当前 turn 全部回复，移除 500/180/400 字与 2000 字截断；修复 autoRead 传错对象与未定义 `toSpeak`
- 修复 3 个过期测试并新增 `test/breeze-voice.test.mjs`；12 套测试全过

| 提交 | 说明 |
|------|------|
| `62bdf88` | feat(voice): 自定义 Breeze 模型/克隆音色，并修复长回复朗读不完整 |
| `4ce297c` | docs: 记录 Breeze 模型切换与克隆音色（四语） |

## 2026-12-22T14:13:35+09:00

**摘要**：fix(server): query 路由声明 requestBody，恢复 DSH 0.3 下的余额/用量查询

- DSH 0.3 的 exact Fetch 路由要求 `requestBody`；缺失时 `requestBodyMode` 返回 undefined，HTTP 桥不缓冲请求体，`request.json()` 失败，余额查询固定 400，客户端显示「上一次请求失败」并切到状态页
- 补 `requestBody: "buffered"`；新增 `test/query-route.test.mjs`

| 提交 | 说明 |
|------|------|
| `2f16e82` | fix(server): /api/api-balance/query 路由声明 requestBody: buffered |

## 2026-12-21T17:54:54+09:00

**摘要**：fix(client): 疑问窗口滚动保留为停用设置行；事件列表交出横向手势

- 设置界面按底部统计条的样式恢复「疑问窗口整页滚动」置灰行，说明官方折叠内容方案更好；三语文案同步
- 状态页事件列表滚动容器补 `touch-action: pan-y`，横向手势不再被浏览器收走；拖动阈值 8→6px

| 提交 | 说明 |
|------|------|
| `fdcc997` | fix(client): 疑问窗口滚动保留为停用设置行；事件列表交出横向手势 |
| `952844b` | docs: 恢复疑问窗口整页滚动的已停用条目（四语） |

## 2026-12-21T15:55:52+09:00

**摘要**：fix(client): 面板/分页宽度按当前内容自适应，移除疑问窗口整页滚动

- 面板宽度与高度改由内容包裹层 `max-content` + 可用空间实测驱动（ResizeObserver / `offsetWidth`）；切换标签、分页、设置时自动收放
- Pager 改成当前页占文档流、其余页绝对定位且隐藏，宽度只由当前页决定；切页保留 220ms 滑动与高度过渡
- 移除「疑问窗口整页滚动」的设置、样式、多语言文案及残余引用（官方折叠内容已接管）
- 修复 `settingsButtonRef` hook 在 `context` 提前返回之后导致的 React #300（压力投影出现/消失时圆圈消失）；数值行允许折行不再被裁切

| 提交 | 说明 |
|------|------|
| `01f2e4b` | fix(client): 移除「疑问窗口整页滚动」；废弃测量逻辑改全 CSS 自适应 |
| `a4ae23d` | fix(client): 面板与分页按当前内容自适应宽度；补 hook 顺序修复 |
| `c9cfdc0` | docs: 同步移除疑问窗口滚动说明并更新面板自适应宽度描述（四语） |

## 2026-11-07T19:51:09+09:00

**摘要**：feat: 第三页服务状态 + 圆环读数 + 日语；fix: 移动端把手与 TTS 语言

- **圆环读数**：百分比后面接账户余额（`58% - ¥213.60`）。先接过「当日消耗」，她指出该是余额，改回 `balanceInfos[].totalBalance`；余额拿不到时只显示百分比
- **第三页「状态」**：代理 `status.deepseek.com`。该站是 FlashCat Status Page——无公开 JSON API（`api/v2/*` 全 404）、无 CORS 头，故走服务端两个桥
  - `/status`：RSS → 最近事件（60 秒缓存，失败也缓存，避免拖垮上游）
  - `/status/components`：`summary/active` + `summary/structure` 合成**树**（5 个主服务 + 对话服务下挂 3 子项）
  - `/status/events`：`change/list` 的 69 条按 offset/limit 分页
  - 主视图是可用性 + 30 天条带，副屏是事件；balance 失败时自动落到这一页
- **移动端把手**：窄屏下 `pI_x6G_frame` 是单列 `56px`（不含 `minmax`），`layoutFrame()` 跳过它 → 把手 left=0、折叠态读不到、压列写在错元素上。改为按 class 后缀 `_frame` 认 AppFrame；官方把侧栏做成抽屉（第一列恒 0）时**不渲染把手**
- **写回保留列结构**：折叠态恢复只换第一列，后两列原样带走——固定写 `56px` 会把三列写成单列（centerCol 714 → 585）
- **日语**：整张 ja 表 190 条，与 zh/en 逐键对齐。顺手修两处旧债：zh 里 `balance.accountInfo` 重复定义、en 表整条缺失
- **TTS 语言**：`speechLang` 只把 `zh` 补成 `zh-CN`，`en`/`ja` 原样透传 → 引擎按完整 BCP-47 匹配不到音色，落回中文声。补 `en-US`/`ja-JP`/`ko-KR`；问候语池按完整标签→主语言前缀→zh-CN 三级查
- 判据：三语键 190/190/190（缺 0 多 0）；`/status/components` 顶层 5 个、子项 3 个；390 宽 tap 三次 56/0/56；770 宽 56/714 → 0/770 → 56/714 全程三列

| 提交 | 说明 |
|------|------|
| `89495e9` | feat(server): 状态 RSS 桥 |
| `b99fe16` | fix(server): 先反转义再剥标签 |
| `16bd095` | feat(client): 第三页 |
| `ae51ff6` | feat(server): 组件可用性端点 |
| `c455585` | feat(client): 状态页两屏 |
| `85283bb` | feat(server): 组件端点改树 |
| `59e21c2` | feat(client): 对话服务可折叠 |
| `da738a2` | fix(client): 名字截断 + 事件分页 |
| `53ea136` | feat(client): 触底自动加载 |
| `81f18ff` | feat(client): 到底提示 |
| `a74062c` | feat(i18n): 日语本地化 |
| `6dc39c8` | fix(tts): 语言跟随界面 |

## 2026-10-23T22:38:27+09:00

**摘要**：feat(client): 跳跃按钮有开关；收起侧栏不再限定全屏；首屏就有按钮

- 设置 → 界面 加「会话『上一条 / 下一条提问』按钮」一行（默认开），关掉后整组不渲染
- 收起侧栏改成与全屏并列的能力：把手任何状态下都在，点一次把展开的 280px 或图标条 56px 收成 0；全屏只剩「进入时自动收起」这一半
- 修「有时按钮不出现、切一次会话才正常」：轮询里无条件刷新 ready——`bind` 在滚动容器仍为 null 时直接 return，首屏永远等不到 ready
- 实测（headless 770x834，真实点击）：打开会话后立刻 jumper=true；非全屏 handle=true，cols 280px → 点一次 → 0px、centerLeft 0
- 判据：`turn-jumper` 9/9、`rail-drawer` 17/17，其余 6/6、5/5、10/10、4/4、6/6、1/1

| 提交 | 说明 |
|------|------|
| `cae96e9` | feat(client): 开关、非全屏收起、首屏按钮 |

## 2026-10-23T12:04:04+09:00

**摘要**：fix(speech): 片段之间预取，不再空等加载

- 现象：播报里「数字」与「个 token」这类固定片段之间的间隔过长
- 成因：逐段现场加载——语音包片段要 `new Audio` 后 `play()` 才开始下载，自定义 TTS 的每段数字还要一次 HTTP 往返；上一段播完才起下一段，中间就空出一截
- 改法：播放第 i 段时同时预取第 i+1 段（`prepare(i + 1)`）——语音包片段提前 `load()`（`preload=auto`），自定义 TTS 的音频并发取成 objectURL 并在播放时复用；新增 `playAudioElement` 播放已加载元素，带 15s 兜底超时
- 判据：`speech-dedupe` 4/4（新增预取断言），其余 6/6、5/5、10/10、16/16、7/7、6/6、1/1
- **未做听觉实测**：headless 环境无法验证真实听感，这条只到结构判据

| 提交 | 说明 |
|------|------|
| `ba6bb07` | fix(speech): 片段之间预取，不再空等加载 |

## 2026-10-23T09:52:50+09:00

**摘要**：fix(speech): 播报不再叠成两遍

- 现象：按日 / 按月播报时「入」「个 token」「人民币元」各听到两次
- 成因：`stopActiveSpeech` 只停了当前那一个音频与一次 `speechSynthesis.cancel`，而语音包是逐段 await 的队列——上一串没走完就起下一串，两段交错，听感就是每个词念两遍；图表两个页签点得快必然触发
- 改法：播报令牌 `speechToken`，`playParts` 每段之前检查，不是当前这轮就 return；按日 / 按月加 350ms 防抖；`speakHungry` 走同一条令牌
- 判据：`speech-dedupe` 3/3（令牌、防抖、pack 与 tts 互斥），其余 6/6、5/5、10/10、16/16、7/7、6/6、1/1

| 提交 | 说明 |
|------|------|
| `f0ccb4e` | fix(speech): 播报不再叠成两遍 |

## 2026-10-23T09:31:37+09:00

**摘要**：fix(client): 连点与「滚不动」不再反复闪烁

- 她报的「连续向上后怎么按都只闪一下弹回」，两个来源：连点会重复触发自动加载（多批历史一起拉）；写入被锚定改回时原来会连写三帧、每帧被弹回
- 改法：`busyRef` 在加载窗口内挡住后续点击；写入后隔一帧复核，没到位就置 `stuck`（按钮禁用 + 「这一屏滚不动了，先手动滑一下」），用户滚动一次自动恢复；再加跳转令牌，连点只认最后一次
- 实测（headless 770x834）：顶部点一次 rows 2→6；第二次点击后 mode=stuck、label 为「Cannot scroll here — scroll by hand first」，行位置不再抖动
- 判据：`turn-jumper` 7/7，其余 6/6、5/5、10/10、16/16、6/6、1/1

| 提交 | 说明 |
|------|------|
| `6e7b0b6` | fix(client): 连点与「滚不动」不再反复闪烁 |

## 2026-10-23T09:19:48+09:00

**摘要**：fix(client): 按下高亮跟随圆角；上一条跳转改成多帧写入

- 视觉：移动端默认 tap highlight 是方块，压在圆钮上露出四角。去掉系统层（`-webkit-tap-highlight-color:transparent`），自己画按下态，并给 button 加 `overflow:hidden` 让高亮被圆角裁掉
- 跳转：改成连续三帧写入、每帧按真实位置重算漂移；普通会话已到位
- **仍未达成**：加载更早的历史之后跳不过去——实测写入 `scrollTop = 2500` 读回 2569，DSH 的锚定逻辑会把程序化滚动改回锚点。README 的已知限制改成「手动上滑」，不再写「再点一次」
- 判据：`turn-jumper` 6/6，其余 6/6、5/5、10/10、16/16、6/6、1/1

| 提交 | 说明 |
|------|------|
| `3d4e128` | fix(client): 按下高亮跟随圆角；上一条跳转多帧写入 |

## 2026-10-23T07:58:36+09:00

**摘要**：feat(client): 上箭头自动展开折叠的历史，并区分图标

- 会话很长时历史分页挂上来（官方「Load earlier」），此前点「上一条」跳不动
- 点「上一条」且上方无可跳行时：替她点一次官方按钮，等 900ms 再跳（只自动加载一层，attempt 上限 1）
- 图标区分：此时上钮换双 V 形箭头、文案改「加载更早的提问」、带 data-api-balance-mode="load"；加载完变回单箭头
- 实测（headless 770x834）：滚到顶部 rows=4、官方按钮可用、上钮 mode=load 双箭头；点一次 rows 4→6（自动加载 2 条）、mode 回到 jump
- **未达成**：加载后的跳转不到位——新行落在 rowTops -2687 / -1331（scrollTop = 0 之上），虚拟列表把它们放在负偏移，看不到也滚不到。已写进 README 的已知限制
- 判据：turn-jumper 6/6，其余 6/6、5/5、10/10、16/16、6/6、1/1

| 提交 | 说明 |
|------|------|
| `225a791` | feat(client): 上箭头自动展开折叠的历史，并区分图标 |

## 2026-10-23T07:51:21+09:00

**摘要**：feat(client): 跳跃按钮停留 2.5s，淡入淡出复用图标栏那套缓动

- 停留 0.9s → 2.5s：滚动时一停手就消失，反而看不见
- 淡入淡出 200ms → 280ms，曲线改用 `var(--dsh-ab-rail-duration)` / `var(--dsh-ab-rail-ease)`，与全屏图标栏共用同一套非线性缓动，不再是第二套数字
- 实测（headless 逐帧采样）：`data-visible` 维持到 2505ms；淡出 opacity 1→0.75→0.54→0.37→0.25→0.17→0.11→0.07→0.05→0.03→0.02→0.01→0，约 230ms 先快后慢；computed transition 为 `opacity 0.28s cubic-bezier(0.22, 1, 0.36, 1)`
- 判据：`turn-jumper` 5/5，其余 6/6、5/5、10/10、16/16、6/6、1/1

| 提交 | 说明 |
|------|------|
| `214c41d` | feat(client): 跳跃按钮停留 2.5s，淡入淡出复用图标栏缓动 |

## 2026-10-23T07:37:26+09:00

**摘要**：feat(client): 会话里加「上一条 / 下一条提问」两颗圆钮

- 官方那颗右下角「回到底部」圆钮换成上下两颗：↑ 滚到视口上方最近的一条用户消息，↓ 滚到下方最近的一条，没有下一条时平滑滚到底部
- 滚动时淡入、静置 900ms 淡出；非线性缓动；尊重减少动效偏好
- 两处踩坑：目标行必须用 `scrollIntoView`（虚拟列表会把写进去的 `scrollTop` 按旧 offset 改回）；官方按钮用 `button[class*="toBottom"]` 精确选择（`[class*="toBottom"]` 会先命中 `toBottomSlot` 容器）
- 实测（headless 770x834，真实鼠标点击）：静置隐藏、滚动显示、900ms 自动隐藏；↑ 与 ↓ 都把目标行对齐到视口顶
- 判据：`turn-jumper` 5/5，其余 6/6、5/5、10/10、16/16、6/6、1/1

| 提交 | 说明 |
|------|------|
| `f488031` | feat(client): 会话里加「上一条 / 下一条提问」两颗圆钮 |

## 2026-10-21T12:28:43+09:00

**摘要**：docs: 全屏侧栏段落补齐缓动、留白与键盘行为

- 该条目此前只写到「藏起来 / 拉出」，缺最近三轮定下来的三件事：280ms 非线性缓动（快出慢停，减少动效时不动画）、隐藏时自动补齐左侧留白、手机上键盘弹出时页面高度跟随
- 术语对齐：正文里明确是「那一条 56px 图标栏」，不是 280px 会话列表——这一处此前被理解错过
- 判据：四语 `###` 段落数一致（各 9），pcn 无假名残留

| 提交 | 说明 |
|------|------|
| `bd6adbd` | docs(README): 全屏侧栏段落补齐缓动、留白与键盘行为 |

## 2026-10-21T12:26:40+09:00

**摘要**：feat(client): 图标栏显隐加非线性缓动

- 280ms、`cubic-bezier(0.22, 1, 0.36, 1)`（快出慢停）；padding 补偿同步过渡，内容不跳
- 只在插件改写列宽的那 360ms 挂 transition 属性，且**作用在 frame 自身**——写成派生选择器（带空格）匹配不到，实测踩过；官方 `[data-animating]`/拖拽另有规则，常挂会让拖拽黏手
- `prefers-reduced-motion: reduce` 时整段失效
- 逐帧实测（headless 770x834）：显出 0→14→26→35→42→46→50→52→53→56；收起 56→42→30→21→14→10→6→4→2→0
- 判据：`rail-drawer` 16/16，其余 6/6、5/5、10/10、6/6、1/1

| 提交 | 说明 |
|------|------|
| `980201d` | feat(client): 图标栏显隐加非线性缓动 |

## 2026-10-21T12:12:30+09:00

**摘要**：fix(client): 全屏隐藏图标栏后左右留白对齐

- 现象：压掉图标栏后内容左 10px、右 17px，看着左满右缺
- 根因：官方折叠态没为「左侧 0 宽度」做准备——右侧滚动条占位与容器内边距都还在
- 改法：压列时量出内容列自己的左右留白，把差额写进 `--dsh-ab-gutter`，由折叠态的 `centerCol{padding-left}` 补到左边；取消隐藏即移除。不写死滚动条宽度，差额里自然包含它
- 实测（headless 770x834）：composer 列 10/17 → **13/13**；row 29/33
- 判据：`rail-drawer` 15/15，其余 6/6、5/5、10/10、6/6、1/1

| 提交 | 说明 |
|------|------|
| `b65fcae` | fix(client): 全屏隐藏图标栏后左右留白对齐 |

## 2026-10-21T11:31:42+09:00

**摘要**：fix(client): 把手改管「那一条图标栏」，不再铺开会话列表

- 目标纠正：要隐藏/拉出的是左侧 56px 图标栏（官方折叠态），不是 280px 会话列表面板——此前的 `layout.toggleSidebar()` 让她一点把手就看到整个列表铺开
- 把手只切换「压列 0px」覆盖：隐藏 ↔ 露出官方 56px 图标条；只有官方折叠态才谈得上藏，列表展开成 280px 时不压列
- 若当前是 280px，把手先把列表折回图标条再藏
- 实测（headless 770x834 手机视口）：进全屏列 0px/centerLeft 0 → 点把手列 56px/centerLeft 56（图标栏出现）→ 再点回 0
- 判据：`rail-drawer` 14/14，其余 6/6、5/5、10/10、6/6、1/1

| 提交 | 说明 |
|------|------|
| `6ba8f5b` | fix(client): 把手改管「那一条图标栏」，不再铺开会话列表 |

## 2026-10-21T10:48:40+09:00

**摘要**：fix(client): 抽屉改挂常驻 overlay，全屏时跟随键盘

- 手机窄屏复现：会话头部的 utilities 槽位不渲染，抽屉组件没挂载——全屏后完全没有把手（headless 770x834 实测 `handle: null`）
- 改挂 AppFrame 常驻的 `shell.overlay`，把手不再依赖当前页面
- 全屏（`requestFullscreen`）后布局视口不随键盘缩小，内容被键盘盖住；全屏期间用 `visualViewport.height` 顶住 html 高度，退出即撤
- 同轮复现里点官方「Collapse sidebar」是正常的（280→0），这条不成立，推测真机上旧版残留
- 实测：全屏后把手出现、`centerLeft` 56→0、html 高度 834px；点把手 0→280；点官方折叠按钮 280→0；模拟键盘（834→534）html 高度跟随
- 判据：`rail-drawer` 13/13，其余 6/6、5/5、10/10、6/6、1/1

| 提交 | 说明 |
|------|------|
| `af105f7` | fix(client): 抽屉改挂常驻 overlay，全屏时用 visualViewport 适配键盘 |

## 2026-10-21T08:52:38+09:00

**摘要**：fix(client): 抽屉列解析与退出还原修正（headless 实测通过）

- 实测手段：headless chromium 153 + CDP 连本机 GUI，用 Fetch 拦截把插件 bundle 换成工作区新版，走真实「更多操作 → 切换全屏」路径
- 抓到错误一：`split(/\s+/)` 数 grid 列数——`minmax(400px, 1fr)` 内部自带空格，三列被拆成五段，`layoutFrame()` 恒为 null，抽屉形同不存在
- 抓到错误二：卸载清理把内联列写回快照，把 React 刚写好的展开态盖回折叠值
- 改法：frame 按「内联列含 `minmax(` 且首列是像素值」定位；压列用正则替换首个像素值；还原移到常驻 `fullscreenchange`，按「进全屏前是否展开」判断，并等视口回到 ≥1024 再 toggle
- 实测结果：进全屏 `centerLeft` 280→0、把手 `aria-expanded=false`；点把手 0→280、`true`；再点回 0；退出全屏回到 280
- 判据：`rail-drawer` 11/11，其余 6/6、5/5、10/10、6/6、1/1；**未覆盖真实宽屏全屏**（headless 全屏时视口变 800，走窄屏分支）

| 提交 | 说明 |
|------|------|
| `5a3f3c3` | fix(client): 抽屉列解析与还原修正 —— headless 实测通过 |

## 2026-10-21T08:35:11+09:00

**摘要**：fix(client): 全屏侧栏抽屉改为「只写不删」并跟随官方折叠标记

- 症状（实测截图）：点把手先展开了会话列表，再点也收不回，把手图标与侧栏真实状态相反
- 错误一：把 `getComputedStyle().gridTemplateColumns` 当基数——折叠动画进行中读到的是中间值，写回内联 `!important` 等于把动画钉死
- 错误二：用 `removeProperty("grid-template-columns")` 收回覆盖——那条声明归 React 管，删掉后 React 认为「值没变」不再重写，列宽退回 auto
- 改法：frame 定位改为「唯一一个带内联三列 `grid-template-columns` 的 div」（`[data-sidebar-collapsed]` 只在折叠时存在）；折叠状态由 `MutationObserver` 跟随该属性；折叠只压第一列 `0px`，展开把记下的官方值写回
- 判据：`rail-drawer` 10/10（含三条反证：旧选择器定位、读 computed 列宽、`removeProperty`），其余套件 6/6、5/5、10/10、6/6、1/1 全过；**页面观感与窄屏分支仍未实测（本机无浏览器控制）**

| 提交 | 说明 |
|------|------|
| `20d54cd` | fix(client): 全屏侧栏抽屉改为只写不删，跟随官方折叠标记 |

## 2026-10-21T08:11:13+09:00

**摘要**：feat(client): 全屏侧栏改用官方折叠 + 只压第一列

- 发现官方能力：`dsh-client-ui-layout` 提供 `layout.toggleSidebar()`，frame 写 `data-sidebar-collapsed`，折叠宽度 `collapsedWidth = data-windows-titlebar ? 0 : 56`（就是「占位条」）
- 折叠走官方接口（inject 加 `layout`）；折叠后把第一列压 `0px`、第二列改 `minmax(0,1fr)`，**其余列原样**（上一版全改 1fr 才弄坏布局）
- 覆盖用 `!important` 内联；退出全屏 `removeProperty` 清理；只还原「自己折的」
- 删除前两版遗留：fixed 覆盖层 CSS、rail 标记、`RAIL_MOTION_MS`、拖拽/延迟隐藏
- 判据：`rail-drawer` 8/8（官方接口、frame 定位、只改两列、清理、mineRef、反证旧 CSS 已删），其余套件全过；**窄屏分支未实测**

| 提交 | 说明 |
|------|------|
| `f925ce1` | feat(client): 全屏侧栏改用官方折叠 + 只压第一列 |

## 2026-10-21T08:03:33+09:00

**摘要**：revert(client): 撤回 grid 列塌缩 —— 它把会话页布局弄坏了

- 现象：内容被裁到视口左侧之外、rail 覆盖内容（截图确认）；这是上一版「把父容器第一列改成 0px」造成的
- 根因：改 `grid-template-columns` 后内容列仍按旧列宽计算，溢出到视口外；同时 rail 变覆盖层直接盖住内容
- 处置：撤回该改动，保留已知可接受的退化（侧栏收起后左侧留一条等宽空白）；收回/拉出、把手、延迟隐藏等行为不变
- 判据：`rail-drawer` 11/11（两条反证：源码不得再出现 `collapseGridColumn` / `data-dsh-ab-rail-host`），其余套件全过；**回滚后页面是否恢复需实测**

| 提交 | 说明 |
|------|------|
| `c797804` | revert(client): 撤回 grid 列塌缩 —— 它把会话页布局弄坏了 |

## 2026-10-21T07:55:27+09:00

**摘要**：fix(client): 只让 rail 脱离流不够 —— grid 第一列要塌缩为 0

- 实测：侧栏收起了但内容没往左移，左侧留宽 ≈ rail 宽度的空白
- 根因：列宽写在父元素的 `grid-template-columns` 上，`position: fixed` 只让 rail 脱离流，第一列仍占位
- 修复：沿祖先链找第一个 grid 容器，改成 `0px minmax(0, 1fr) …`；退出全屏写回原值
- 判据：`rail-drawer` 12/12（新增列塌缩与还原两条）；其余套件全过；**非 grid 布局未覆盖**

| 提交 | 说明 |
|------|------|
| `ecf3273` | fix(client): 只让 rail 脱离流不够 —— grid 第一列要塌缩为 0 |

## 2026-10-21T07:49:21+09:00

**摘要**：fix(client): 全屏留边时找不到 rail（几何判据放宽 + 多点采样）

- 根因：全屏后左右各 ~44px 黑边，rail 的 `left ≠ 0`，旧判据 `left <= 1` 返回 null → rail 没被标记、把手点了没反应
- 修复：抽出 `isRailBox` 纯函数（高 ≥60%、left ≤ min(72,12%v)、宽 ≤220）；`findLeftRail` 多点采样并宽容重试；**找不到就不渲染把手**
- 判据：`rail-drawer` 10/10（新增三条几何用例）；其余套件全过；**真实留边宽度未实测**，若 >72px 需再调

| 提交 | 说明 |
|------|------|
| `5cadad2` | fix(client): 全屏留边时找不到 rail —— 几何判据放宽 + 多点采样 |

## 2026-10-21T07:40:51+09:00

**摘要**：feat(client): 全屏时隐藏侧栏 + 边缘把手抽屉

- 全屏后 rail 变 `position: fixed` 覆盖层并滑出视口，主内容立刻占满宽度；离开全屏逐项还原
- 左缘把手：点按 / 键盘 / 横向拖拽拉出与收回，拖拽跟手、松手按半宽阈值；CSS transition 可打断
- 收起动画结束后才 `visibility: hidden`（否则空壳滑出）；`RAIL_MOTION_MS` 与 CSS 由测试断言同值
- 新设置项「全屏时隐藏侧栏」，默认开启、独立存储键与事件
- 判据：`rail-drawer` 7/7，其余套件全过；**真实全屏行为未实测**（无浏览器控制）

| 提交 | 说明 |
|------|------|
| `e9ddca2` | feat(client): 全屏时隐藏侧栏 + 边缘把手抽屉 |
| `8b9cce8` | docs: 四语同步 —— 全屏时隐藏侧栏 + 把手抽屉 |

## 2026-10-20T02:56:04+09:00

**摘要**：fix(client): 宽度卡住的最后一处 —— 测量 effect 的**陈旧闭包**

- 依赖去掉 `settingsOpen` 后回调仍读闭包变量：设置打开期间别的依赖（余额数据、resize）触发重跑时读到旧值 `false` → 测量执行 → 520 写回
- 修复：`settingsOpenRef` 每次渲染同步，effect 只读 ref——不放回依赖、也不再读旧值
- 判据：四个套件全过；**无单测**（React 闭包时序），如实记录
- 验证限制：需「设置停留期间发生过重跑」的场景实测

| 提交 | 说明 |
|------|------|
| `3dce8b7` | fix(client): 宽度卡住最后一个口子 —— 测量 effect 的陈旧闭包 |

## 2026-10-20T02:10:12+09:00

**摘要**：fix(client): 宽度测量改读**内容固有宽度**（临时 `width:auto`）

- 根子：`el.scrollWidth` 读的是「当前宽度被内容撑满」的值，会把瞬态（过渡中间值、设置视图的 520）当事实写回 `panelWidth`
- 修复：测量前临时 `el.style.width = "auto"`（shrink-to-fit）读内容自然宽度，读完恢复；配合已有的记录/恢复 effect
- 判据：四个套件全过；**仍无单测**（浏览器测量行为，Node 里没有布局引擎），如实记录
- 验证限制：无浏览器控制，需维护者实测「开设置 → 返回」

| 提交 | 说明 |
|------|------|
| `1ae40d9` | fix(client): 宽度测量改读内容固有宽度 —— 不再把瞬态当事实 |

## 2026-10-19T08:39:44+09:00

**摘要**：fix(client): 设置关闭后宽度卡住的**自锁点**（关闭瞬间测量读到过渡值）

- 上一版只堵「设置期间写入」；真正自锁在关闭时：`scrollWidth` 读到 520→旧宽的过渡中间值并写回 `panelWidth`，目标又被改回 520
- 修复：测量 effect 依赖移除 `settingsOpen`；新增记录/恢复 effect，关闭时直接写回打开前的宽度
- 判据：四个套件全过；**无单测**（渲染 × CSS 过渡交互），如实记录
- 验证限制：无浏览器控制，需维护者实测「开设置 → 返回」

| 提交 | 说明 |
|------|------|
| `63462dd` | fix(client): 设置关闭后宽度卡住的自锁点 —— 关闭瞬间的测量会读到过渡中的宽度 |

## 2026-10-19T08:29:50+09:00

**摘要**：fix(client): 关闭设置后宽度不回缩（测量把设置视图宽度写进 panelWidth）

- 根因：宽度测量与定位共用 effect，设置视图期间因 `balance`/resize 重跑时，把设置视图的 scrollWidth（约 520）写进了 `panelWidth`，关闭后宽度卡住
- 修复：内容宽度只在**非设置视图**测量；依赖加 `settingsOpen`，关闭时重测普通视图并过渡回原宽
- 判据：四个套件全过；**同样没有单测覆盖**（React 测量时序），如实记录
- 验证限制：无浏览器控制，需刷新后「开设置 → 返回」实测

| 提交 | 说明 |
|------|------|
| `a2a0a0a` | fix(client): 关闭设置后宽度不回缩 —— 测量把设置视图宽度写进了 panelWidth |

## 2026-10-19T08:16:41+09:00

**摘要**：fix(client): 面板首次打开位置错位（定位 effect 缺 `panelMounted` 依赖）

- 根因：上一轮延迟挂载后，首次 `open` 时 DOM 尚未出现，`panelRef` 为 null → effect 早退，位置停在 `0/0`
- 修复：effect 依赖加 `panelMounted`；位置初值改 null，未定位时 `visibility: hidden`（宁可晚一帧，不显示错位面板）
- 判据：现有四个套件全过；**这类时序缺陷没有单测覆盖**，如实记录
- 验证限制：无浏览器控制，刷新后首次打开仍需维护者实测

| 提交 | 说明 |
|------|------|
| `4a0ac8a` | fix(client): 面板首次打开位置错位 —— 定位 effect 缺 panelMounted 依赖 |

## 2026-10-18T12:46:23+09:00

**摘要**：feat(client): 设置内联进面板并扩张尺寸；面板显隐改为可打断的过渡

- `SettingsModal` → `SettingsContent`：去掉 overlay/外壳，⚙ 时面板原地扩张到 `min(520, 可用宽)`，返回缩回
- 关闭面板时不立即切回常规视图——收起动画期间内容不变，卸载后再复位，避免淡出里闪回
- 显隐：打开先以隐藏态挂载、双 rAF 后切可见（否则无可插值起点）；关闭保留 DOM 到过渡结束，快速开关从当前值接续
- 焦点：设置视图 autoFocus「返回」、关闭后还给 ⚙；⚙ 改用 `aria-expanded`
- 判据：`pager-transition` 10/10、其余 6/6、5/5、6/6、音色全过；**观感未实测**

| 提交 | 说明 |
|------|------|
| `02484c8` | feat(client): 设置内联进面板并扩张尺寸；面板显隐改为可打断的过渡 |
| `ae4ac31` | docs: 四语同步 —— 设置内联 + 面板显隐动画 |

## 2026-10-18T12:42:14+09:00

**摘要**：fix(usage): 平台接口回 HTTP 200 空 body 时给出可读错误

- 根因不是令牌失效：网关偶发回 200 + 空 body，旧实现 `response.json()` 抛出「Unexpected end of JSON input」
- `readJsonSafely` 三态解析；用量窗口空响应先重试一次（400ms）再给可读文案
- 历史月份与余额同样处理；`verifyPlatformToken` 改三态，无法判定时乐观保留
- 顺手修 `fetchWithTimeout`：外部 signal 一传就吞掉超时，改用 `AbortSignal.any`
- 判据：`usage-body` 6/6，其余套件全过；**真实平台空响应未复现**

| 提交 | 说明 |
|------|------|
| `d8f8be3` | fix(usage): 平台接口回 HTTP 200 空 body 时给出可读错误 |

## 2026-10-18T12:25:46+09:00

**摘要**：feat(client): 动画统一非线性缓动 + 切页动画可打断

- 统一 `EASE_OUT = cubic-bezier(0.22, 1, 0.36, 1)`；旋转加载圈**刻意 linear**（匀速才是对的）
- 打断：pointerdown 读 computed transform 当基准（`translateXOf` 解析矩阵），位移走 `pagerOffset`——按下不再跳回整数页
- 高度过渡本由 CSS transition 承载，目标值再变即从当前插值续
- 判据：`pager-transition` 8/8（cubic-bezier 必须、矩阵解析、打断不跳回），其余 6/6、5/5、音色全过；**观感与真机手感未实测**

| 提交 | 说明 |
|------|------|
| `fb9ff2b` | feat(client): 动画统一改为非线性缓动，并让切页动画可被打断 |
| `26f672f` | docs: 四语同步 —— 非线性缓动 + 可打断 |

## 2026-10-18T11:55:18+09:00

**摘要**：验证：高度过渡「看不到」是误判——已生效，无代码改动

- 判据 1：dsh 已重启（`ActiveEnterTimestamp` 02:15:38 UTC，正是上一轮排的那次）
- 判据 2：用 `launch-token` 经 curl 取服务端实际 bundle，`panelContentRef` / `usePrefersReducedMotion` 均在（`rev=e34c17081b65`）——刷新即新代码
- 维护者确认「已生效，刚才误判」；预设的两项增强（280ms + tab 同步测量）无证据支撑，未实施
- 文档：新增「所有过渡都刻意尊重减少动态效果」的集中说明，并写明排查顺序

| 提交 | 说明 |
|------|------|
| `56b10aa` | docs: 补充「减少动态效果」的集中说明（所有过渡都刻意尊重它） |

## 2026-10-18T11:11:11+09:00

**摘要**：feat(client): 「用量 ↔ 余额」切换的面板高度也加 220ms 过渡

- 面板改显式 height + 过渡；ResizeObserver 观察内容层，余额数据到达/换行也跟随，不只标签切换
- 高度 = 内容实测 + computed padding，按 maxHeight 钳制；首帧自然高度落位不产生动画，关闭清回 null
- `pagerHeightTransition` 改名 `heightTransition`、reduce 订阅抽成 `usePrefersReducedMotion`——两处动画共用一份策略
- 判据：`pager-transition` 5/5、`fullscreen-menu` 6/6、`header-menu-toggle` 5/5、音色全过；**真实插值与真机观感未实测**

| 提交 | 说明 |
|------|------|
| `041cae1` | feat(client): 「用量 ↔ 余额」切换的面板高度也加 220ms 过渡 |
| `b462928` | docs: 四语同步 —— 面板高度过渡 |

## 2026-10-18T10:50:13+09:00

**摘要**：feat(client): 翻页区高度变化加 220ms 过渡，并尊重「减少动态效果」

- 视口容器 `transition: height 220ms ease`，与页位移同长；首帧 auto→数值不可插值，故不产生动画
- 订阅 `prefers-reduced-motion`（含旧 Safari 回退），reduce 时高度与位移**同时**直接跳变
- 判据：`test/pager-transition.test.mjs` 5/5（含「只关一半」的反证），另两个测试 6/6、5/5；**真实插值与真机观感未实测**

| 提交 | 说明 |
|------|------|
| `2c6a833` | feat(client): 翻页区高度变化加 220ms 过渡，并尊重「减少动态效果」 |
| `1cd453d` | docs: 四语同步 —— 翻页区高度过渡 |

## 2026-10-18T08:53:18+09:00

**摘要**：feat(client): 设置里加「右上菜单切换全屏」开关；开关区自适应 1/2/3 列

- 开关默认开，关掉后菜单那一行直接不出现（不留死项）；本页即时生效靠自派发 CustomEvent——`storage` 只在别的标签页触发
- 开关区改 grid：弹窗 520px 下 3 列需 470px、4 列需 630px，故宽屏 3 / 中等 2 / 手机 1，最多 3 列
- 每项改卡片（标题与开关同行、说明在下），按钮补 `aria-labelledby`——屏幕阅读器不再只读「开/关」
- 判据：`test/header-menu-toggle.test.mjs` 5/5（含两条反证），旧 6/6 仍绿；**视觉与真机旋转未实测**

| 提交 | 说明 |
|------|------|
| `b30dd88` | feat(client): 设置里加「右上菜单切换全屏」开关；开关区改为自适应 1/2/3 列 |
| `6af1a53` | docs: 四语同步 —— 开关 + 自适应列数 |

## 2026-10-18T08:22:45+09:00

**摘要**：feat(client): 右上「更多操作」菜单新增「**切换全屏**」

- 菜单的行与开合状态归 `@deepseek-ai/dsh-session-log-export`，slots 契约里没有 menu-item 贡献点——只能**注入**：菜单打开时把一行 primitives `MenuItemButton` portal 进它的 items 容器
- 落点是 `role="presentation"` 的 viewport，**不是**第一个子元素（那是 `aria-hidden` 的材质层）；认菜单靠 anchor 的 `aria-busy`（该插件恒设）或 `aria-label` 匹配 /更多|more/，两条都不中就不注入（不往 open-in-app 的下拉里塞一行）
- 键盘一行没写：官方 Menu 用 `querySelectorAll("button:not(:disabled)")` 实时查 DOM，注入行自动进入 ArrowUp/Down、Home/End、Tab 选中与 Escape 关闭；关菜单仍归 owner——点一次 anchor（onClick 即 toggle）再把焦点还给它，避免菜单卸载后焦点掉到 body
- 文案随 `fullscreenchange` 在「切换全屏 / 退出全屏」间切换；`documentElement.requestFullscreen` 不存在（如 iOS Safari）时该项不出现，而不是给一个点了没反应的行
- 判据：`node test/fullscreen-menu.test.mjs` 6/6——用上游 DOM 结构驱动判据，含两条反证（无 `aria-busy` 且 label 不符的菜单必须被拒绝；缺 viewport 必须放弃而非塞进材质层）
- **验证限制**：没有浏览器控制，视觉与真机手势**未实测**；上游结构契约来自源码核对而非运行时观测——升级 dsh 后若这项静默消失，先查那四条判据

| 提交 | 说明 |
|------|------|
| `8169254` | feat(client): 右上「更多操作」菜单新增「切换全屏」 |

## 2026-10-08T16:38:01+09:00

**摘要**：fix(mobile): 键盘守护改成「**默认不可编辑** + 吞掉程序性 focus」

- 她报「又失效了」：上一版「focusout 才武装、聚焦落空后压回」**时序上追不上**——React 一次 commit 就能写回 `contenteditable` 再 `focus()`，而键盘在 focus 那一刻已被请求
- 程序性 `focus()` 直接吞掉（窄补丁：只吞输入框及其子节点、只在无用户意图时；异常路径放行走原逻辑）
- 意图窗口 700ms：点按 / 按键 / 输入打开并续期；**正在编辑的绝不压回**（否则当场断输入）
- 判据：新增 **C12 · 同帧竞态**——ON 臂焦点未落入且属性压回 `false`，OFF 臂聚焦成功并有 2 条可编辑焦点事件；全量 15/15

| 提交 | 说明 |
|------|------|
| `a463488` | fix(mobile): 键盘守护改成「默认不可编辑 + 吞掉程序性 focus」 |
| `43f4d18` | docs: 四语同步守护机制（顺带清掉 pcn 里两处游离假名） |

## 2026-10-05T14:20:10+09:00

**摘要**：fix(client): 疑问窗口渐隐改为**滚动感知**（题干上下两端）

- 题干上下边界都渐隐，且只有那一侧真有内容时才淡（`none` / `start` / `end` / `middle` 四态）
- 卡片只淡顶边——整块 mask 会把吸附按钮一起淡掉；按钮下方另用同底色补片收口
- 判据：构建产物跑 14 条界面判据（含滚动三态断言）全过

| 提交 | 说明 |
|------|------|
| `f39c816` | fix(client): 疑问窗口渐隐改为**滚动感知**（顶部 + 底部），并补上按钮下方的缝 |

## 2026-10-05T13:58:13+09:00

**摘要**：fix(client): 疑问窗口底部加渐隐遮罩 —— 题干下边界与吸附按钮上方不再「一刀切」

- 题干下边界用 `mask` 渐隐；吸附按钮上方用 `::before` 画一条渐变带
- 渐变色取卡片**实际底色**（浅 `rgb(255,255,255)` / 深 `rgb(44,44,46)`）——写死会在深色下露馅
- 判据：题干下边界 30px 平均亮度 59.93 → 45.92（约暗 23%），渐隐区之上不变；部署版同断言实测 FAIL

| 提交 | 说明 |
|------|------|
| `4cf04a0` | fix(client): 疑问窗口底部加渐隐遮罩 —— 题干下边界与吸附按钮上方不再「一刀切」 |

## 2026-10-05T13:22:34+09:00

**摘要**：fix(client): 底部统计条横向滚动**停用**；疑问窗口长题干不再遮挡选项

- 统计条：dsh 0.2.0 已把每个指标做成**可点击的 pill**（点开是「会话统计」对话框），行内滚动不再适用且会与 pill 的手势相抢
- 不再注入样式、设置行置灰并写明官方方案；旧注入由 `retireStatsScrollCss()` 清理
- 疑问窗口：长题干下 header 实测 948px 而卡片可见区仅 398px，吸顶的不透明 header 成了挡板
- 改为 header 限高（≤40vh）自滚、不吸顶，选项回到视口内

| 提交 | 说明 |
|------|------|
| `e6d638c` | fix(client): 统计条横向滚动停用 + 疑问窗口题干不再遮挡选项 |

## 2026-10-05T07:13:39+09:00

**摘要**：fix(mobile): 键盘守护改成「不让 focus 落在可编辑元素上」

- 实测真实 `focusin` **不可取消**（原 `preventDefault` 是死代码）
- 软键盘在 `focus` 那一刻就被请求——一次会话切换应用会连续聚焦两次，事后的 blur 只是补救
- 现让输入框在用户点按前保持不可编辑；点按/按键即刻恢复，焦点离开重新武装
- 判据：切换会话期间「focus 落到可编辑输入框」次数 0（旧版 2），点按后仍可输入

| 提交 | 说明 |
|------|------|
| `7adb94a` | fix(mobile): 键盘守护改成「不让 focus 落在可编辑元素上」 |

## 2026-10-03T07:18:53+09:00

**摘要**：fix(client): 界面改进两项**静默失效**

- 统计条横向滚动**自 dsh 0.1.5 起就没生效过**：上游把样式模块由 `StatsLine.module.css` 改名为 `StatsPills.module.css`，插件只认旧名 → 找不到样式标签 → 重试 5 次后自我移除，而设置里那行仍显示 On
- 三个 token 在 0.2.0 已不存在：`--dsw-alias-separator-primary` 无 fallback → 退化成 `currentColor`＝文字色；danger / warning 靠硬编码兜住
- 现两个模块名都试，并按 0.2.0 原生对应补链（硬编码值保留给 0.1.x）

| 提交 | 说明 |
|------|------|
| `8dab668` | fix(client): 界面改进两项失效修复 —— 统计条模块改名 + 三个已不存在的 token |

## 2026-10-03T06:24:10+09:00

**摘要**：fix(client): 面板 / 弹窗材质按 0.2.0 原生配方重写；回车交换的安装移出组件生命周期

- 0.2.0 把 `--dsw-specific-menu` 从实色换成**半透明 fill**，原生浮层还要叠 `backdrop-filter: var(--dsw-menu-backdrop-filter)` 才成形——沿用旧配方等于面板真的透明
- 模态弹窗改用不透明 `--dsw-alias-bg-layer-2` + elevation；两种材质不可混用
- composer 改成链式槽位后，提问 / 审批 / 子代理接管 composer 时圆圈组件随槽位卸载、交换器被一并摘掉，而界面看着完全正常
- 现改为在 `apply()` 中安装

| 提交 | 说明 |
|------|------|
| `cc89c43` | fix(client): 回车交换的安装移出组件生命周期 |
| `700fbbc` | fix(client): 面板/弹窗材质按 0.2.0 的原生配方重写 —— 菜单不再透明 |

## 2026-09-28T13:06:27+09:00

**摘要**：fix(voice): 音色按「话的变体」选择

- 请求普通话时不再挑到粤语音色
- 带回归测试 `test/voice-selection.test.mjs`

| 提交 | 说明 |
|------|------|
| `76ea584` | fix(voice): 音色按「话的变体」选择 —— 普通话请求不再挑到粤语音色 |

## 2026-09-16T14:49:41+09:00

**摘要**：dsh-api-balance 0.1.1 — 新包：API 用量余额插件

- webui 用量圆圈弹出面板内的「用量 / 余额」标签切换
- 账户余额、用量明细、平台令牌自动获取、语音播报

| 提交 | 说明 |
|------|------|
| `c47f857` | feat: dsh-api-balance — API 用量余额插件 |

| 软件名 | 版本 |
|--------|------|
| dsh-api-balance | 新增 v0.1.1 |

## 2026-10-23T23:14:22+09:00

**摘要**：fix(client): 进入会话就先亮一次，不必等滚动

- 症状：每次刷新后都看不到按钮，切一次会话才出现
- 根因：按钮只由 scroll 事件点亮，而进入会话时页面通常没有滚动事件（内容已渲染、位置已定），visible 一直是 false，按钮存在但 opacity 0；切换会话会触发一次滚动，所以看起来「切一下就好」
- 改法：挂载后先亮 4s（booting，这段不看滚动）；滚动容器一出现就置 ready 并主动 reveal 一次（shownRef 保证每次进会话只亮一次）
- 实测（headless 770x834，拦截加载工作区源码）：进会话 250ms data-visible=true（淡入中）→ 1.35s opacity=1 → 4.5s 淡出
- **验证脚本的坑**：此前几次「修复无效」的实测跑的是部署版（脚本没有 Fetch 拦截），不是功能没生效；本项以本次结论为准
- 判据：turn-jumper 9/9，其余 6/6、5/5、10/10、17/17、4/4、6/6、1/1

| 提交 | 说明 |
|------|------|
| 86d7045 | fix(client): 进入会话就先亮一次 |
| e828738 | test: 挂载期收尾断言改为 4s |


## 2026-10-23T23:22:59+09:00

**摘要**：feat(client): 把手贴到侧栏右边缘，跟着列宽走

- 狐莉指出把手应该贴在**元素边缘**，而不是钉在屏幕边缘
- 新增 inlineFirstPx() 读 frame 内联列宽的第一列；sync 里跟随更新 edge（相同值不重渲染）；把手 left 用 edge
- 实测（headless 770x834，拦截加载工作区源码）：侧栏展开 cols=280px、把手 left=280；点一次收起 cols=0px、把手 left=0
- **未做**：按住拖出。那一版（pointerdown/move/up 跟手）实测把组件打崩（handle 完全不渲染），已回退，只保留风险最低的贴边这一半
- 判据：rail-drawer 18/18，其余 6/6、5/5、10/10、4/4、9/9、6/6、1/1

| 提交 | 说明 |
|------|------|
| 58ca6ad | feat(client): 把手贴到侧栏右边缘 |


## 2026-10-23T23:43:49+09:00

**摘要**：fix(client): 滚动监听改到 document 捕获阶段，滚动一次就点亮

- 症状：刷新后按钮短暂显示，一旦隐藏就再怎么滚都不出现，除非切会话
- 根因：scroll 绑在 scrollBody 上，而真正滚动的元素未必是它（此前就发现写它的 scrollTop 会被改回，说明有另一层接管滚动）。手指滚动它收不到，reveal 从不触发；切会话重新挂载，于是又看见 booting 那 4 秒
- 改法：在 document 上以捕获阶段监听 scroll（scroll 不冒泡，但捕获能拿到任意后代），换容器也不必重新绑定；轮询只负责 ready 与首次点亮
- 实测（headless 770x834，拦截源码 + 真滚轮）：进会话 handle 在、left=280；4.5s 后 visible=false；滚轮滚一下 visible=true；点一次收起 cols=0px、left=0
- 判据：turn-jumper 9/9，其余 6/6、5/5、10/10、18/18、4/4、6/6、1/1

| 提交 | 说明 |
|------|------|
| 27480b6 | fix(client): 滚动监听改到 document 捕获阶段 |


## 2026-10-26T04:19:09+09:00

**摘要**：docs: 撤下演示视频，仓库回到之前的形态

- 狐莉决定放弃视频方向；按她的选择，同时移除 `docs/media/` 三个视频（共 5.4MB）与四语 README 的「演示片」段落
- 片段仍可从 git 历史（`bf3f301`、`07b8102` 之前）找回
- 判据：四语 README 的 `###` 段落数一致（各 10），全文不再引用 `media/demo*`

| 提交 | 说明 |
|------|------|
| （本次） | docs: 撤下演示视频 |

