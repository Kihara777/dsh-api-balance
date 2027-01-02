![用量环图标](../assets/icon-180.png)

# 用量环（dsh-api-balance）


中文 | [English](README.en.md) | [日本語](README.ja.md) | [偽中国語](README.pcn.md)

[![WCAG 2.2 AA](https://img.shields.io/badge/WCAG_2.2-AA-2ea44f)](accessibility-audit.md) [![Awesome DSH Plugin](https://awesome-dsh-plugin.com/badge.svg)](https://awesome-dsh-plugin.com) [![npm version](https://img.shields.io/npm/v/@kihara777/dsh-api-balance)](https://www.npmjs.com/package/@kihara777/dsh-api-balance)

API 用量余额插件（DeepSeek Harness）——在 webui 用量圆圈（发送按钮左侧的上下文已用显示）的弹出面板中提供「用量 / 余额」标签切换。

## 基本信息

| 项目 | 值 |
|------|-----|
| 类型 | DSH Host + Client 插件 |
| 包名 | `@kihara777/dsh-api-balance` |
| 版本 | `0.4.0-rc.1.1` |
| 许可 | MITNC-1.1 |
| 作者 | 狐莉和小爪 |
| 数据源 | DeepSeek 官方 `GET /user/balance`（API key 认证）+ 平台控制台用量接口（平台会话令牌认证） |

## 功能

- **用量**：原有内容（上下文占用与细分）
- **余额**：当前 API KEY 的账户信息（key 尾号、余额是否充足、各币种总余额 / 充值余额 / 赠送余额），并含消耗明细与用量图表——消耗明细为同一区域水平翻页（第 1 页：当日 / 当月 / 30 日；第 2 页：分模型明细 + 按日 / 按月图表），上方为类手机主屏幕的页面指示点（可点按，支持横向拖拽/滑动翻页），区域高度随当前页内容自动增减（切换页面即回收，带 220ms 非线性缓动、可被拖动或连续切页打断；系统开启「减少动态效果」时直接跳变）、自身不滚动（完整内容依赖面板自身的纵向滚动）
- Host 端 30 秒 TTL 缓存；API key 按 `apiKeyEnv`（默认 `DEEPSEEK_API_KEY`）走 `credentials` 服务解析，回退进程环境变量

### 平台令牌获取（两级，全自动优先）

- **本机浏览器自动扫描（默认开启）**：host 直接读取本机 Chromium 系浏览器（Edge / Chrome / Brave / Chromium / Vivaldi / Opera，各 Profile）的 `Local Storage/leveldb`——先按 LevelDB 表结构精确解析（footer → index → 数据块 → snappy 解压 → 条目遍历）读出 `userToken`，解析失败时仅回退 userToken 标记邻近的 JSON value（不再把任意 "value"/base64 候选外发平台）——命中即落盘 `$DSH_HOME/api-balance-token`（0600）。用户在本机浏览器登录过平台即无感获取；节流默认每 6 小时最多扫描一次（`browserScanIntervalMs` 可配，`browserScan = false` 关闭），令牌失效（40003/401）后下次查询立即重扫。
- **未登录检测与登录引导**：扫描未命中时面板自动弹出「未检测到平台登录」提示——「前往登录」在新标签页打开登录页并轮询自动拾取令牌；手动输入令牌仅作为弹窗内的二级备选（不想登录时使用）。已连接后面板显示灰显「✓ 已登录」按钮与令牌来源（本机浏览器自动获取 / 手动连接）；每次手动刷新在无令牌时也会自动快扫检查登录态，无需点任何按钮。

### 界面设置（⚙ 设置 → 界面）

设置不再是独立弹窗：点面板右上「⚙ 设置」，**同一个面板原地扩张**成设置视图（宽度到 `min(520px, 94vw)`、高度随内容），「返回」缩回原视图与尺寸。面板本身的显示/隐藏也是 220ms 非线性过渡（透明度 + 从右下角轻微缩放），快速开关会从当前状态接续而不重播。

「界面」内分「可用 / 弃用」两个内标签：**可用**是当前生效的开关（回车键、移动端键盘、右上菜单全屏、收起侧栏、会话跳转）；**弃用**是官方已接管的旧设置（底部统计条、疑问窗口整页滚动），保留置灰说明。

- **底部统计条**：**已停用** —— 官方界面改成了更好的方案：统计条上每个指标都是**可点击的信息块**，点开即显示完整指标（模型用时、首 token 平均、输出速度、token、缓存命中）。设置里那一行保留并置灰，便于知道它去哪了；旧版本注入的样式会自动清理。
- **疑问窗口整页滚动**：**已停用** —— 官方界面改成了更好的方案：长题干会折叠，不再挤压选项，比我们的整页滚动更优雅；设置里保留置灰的一行，便于知道它去哪了。
- **回车键行为**：回车换行、Shift+回车发送（默认开启；DSH 原生为回车发送）；关闭后恢复原生行为。仅作用于会话输入框，不干扰其他输入。
- **移动端会话切换不弹键盘**：触屏设备上，输入框**默认不可编辑**——DSH 在切换会话、新建会话时会程序性聚焦输入框，而只有落在**可编辑**元素上的聚焦才会唤出软键盘（真实 `focusin` 不可取消，等 `focus` 之后再 blur 已经来不及）。守卫生效期间，对输入框的程序性 `focus()` **被直接吞掉**（键盘是在 focus 那一刻被请求的，拦在它前面才叫拦；「同一帧里把属性写回可编辑再聚焦」这种竞态因此关死）。你亲手点按/按键打开 700ms 的意图窗口，输入期间持续续期，窗口过后自动重新闭上；点按后输入完全正常。默认开启，可在此关闭。
- **右上菜单「切换全屏」**：会话头部右上「…」菜单里的「切换全屏」项（见下节）默认显示；关闭后该项从菜单里消失，而不是留一个点了没反应的项。
- **收起侧栏（全屏与非全屏都可用）**：屏幕左缘常驻一枚把手，点按或键盘（Enter/Space）就把左侧那条边栏收成 0、内容占满整宽；再点收回。**进入全屏时会自动收起**，但收起本身不限全屏——平时想沉浸也可以直接收。开合走 280ms 非线性缓动（快出慢停，系统开启「减少动效」时不动画），隐藏时自动补齐左侧留白，内容不会左右偏斜；手机上键盘弹出时页面高度跟着收缩。把手只管这一列的显隐，不会把会话列表整个铺开。默认开启，可在此关闭；退出全屏自动恢复原样。
上述设置项（底部统计条除外）均默认开启，并持久化于浏览器 localStorage。

开关区的**列数自适应**：宽屏 3 列、中等宽度 2 列、手机 1 列——每格至少 150px，容器装得下几列就排几列，旋转屏幕或分屏时跟着变，不需要手动切布局。

### 右上菜单：切换全屏

会话头部右上「…」（更多操作）下拉里多一项「**切换全屏**」——手机浏览器上会把地址栏与标签栏一起收起来，页面占满屏幕；进入全屏后该项变成「退出全屏」。它读写的是浏览器自己的全屏状态，不存任何插件状态。

- 键盘可达：↑/↓ 走到该项、Tab 选中、Esc 照常关闭菜单；选中后焦点回到「…」按钮（菜单卸载时不把焦点丢在 body 上）。
- 能力检测：`documentElement.requestFullscreen` 不存在时不出现（例如 iOS Safari 只给 `<video>` 全屏）。
- 该项是**注入**进官方「…」菜单的：官方菜单的行与开合状态归 `@deepseek-ai/dsh-session-log-export` 所有，没有 menu-item 贡献点；注入行仍由官方 Menu 的键盘遍历接管（见 `lib/client.js` 的 `findMoreActionsMenu`）。
- 开关在「界面设置」里（默认开启）：关掉后整行不再出现。

### 会话跳转：上一条 / 下一条提问

官方那颗右下角的「回到底部」圆钮只做一件事，而且「不跟随尾部」时一直挂着。这里把它换成**上下两颗圆钮**：

- **↑**：滚到当前视口上方最近的一条用户消息（就是你发出去的那段话）；
- **↓**：滚到下方最近的一条；前面没有下一句时平滑滚到底部。

- 会话很长、更早的提问还没挂上来时，↑ 会变成**双箭头**（文案「加载更早的提问」）：点一下会先替你把官方那批历史拉下来，再往下跳。
  - 已知限制：加载后 DSH 会把滚动位置锚回原处（实测写入 scrollTop = 2500 读回 2569），新内容停在视口上方、程序化跳不过去。**此时手动上滑**即可看到更早的提问；连点在加载窗口内会被忽略，跳不动时上钮会变灰并提示「这一屏滚不动了，先手动滑一下」，你滚动一次即自动恢复。

可在「界面设置 → 会话『上一条 / 下一条提问』按钮」里整体关闭。

两颗只在**滚动时出现**，手指/滚轮停下约 2.5 秒后自动淡出（淡入淡出 280ms，与图标栏同一套非线性曲线），把画面还给内容；淡入淡出走非线性缓动，系统开着「减少动效」时不淡。

- 目标行用浏览器原生 `scrollIntoView` 对齐，不写死 `scrollTop`——DSH 的消息列表是虚拟列表，写进去的 `scrollTop` 会在下一帧按旧偏移改回。
- 官方那颗圆钮被样式隐藏（`[class*="toBottomSlot"]`），它的处理逻辑不参与，也不再占位。
- 按钮组挂常驻 overlay，切会话时自动跟随新的滚动容器；不在会话页时不出现。

### 峰谷计费标记

DeepSeek 现行峰谷计费规则（官方定价页脚注）为：**高峰 = 周一至周五（不含中国法定节假日）北京时间 09:00–12:00、14:00–18:00，其余时间（含周末及中国法定节假日全天）按低谷价**。计费状态有三种视觉：**高峰**时用量圈（发送键左侧的环形按钮）、用量页上下文进度条与各明细色块、刷新/加载动画、用量图表统一转为红色系——图表内不同模型用不同的红档色调（红但可分，图例同步）；图表标题旁出现「峰时计费」红色标记（悬停显示时段说明）。**法定节假日（全天低谷）**时改用第三种颜色**晴空蓝**（浅色主题 #0066CC / 深色主题 #79BDFF）：用量圈、进度条、明细色点、图表与刷新动画同步变蓝，面板与图表标题旁出现带日历图标的「<节日名> · 全天低谷」蓝色标记（中文界面显示节日名，en/ja 界面显示对应译名）；悬停与无障碍标签说明当天全天低谷、不会进入高峰时段。**普通低谷**沿用常规配色。变蓝/变红按官方时段自动触发与解除（每 30 秒复核跨时段边界），无需手动刷新；高峰开始与结束自动播报提示（本地 Breeze 语音；不可达时按设置回落浏览器语音）。点击「余额」标签（手动刷新）的问候语音之后也追加高峰/节假日提示。进入法定节假日时（状态切换或问候后）中文播报「现在是法定假日时段，请注意休息哦～」，英文/日文略去「休息」，只说今天是中国法定节假日、全天低谷计费；语音包可录制 `holiday` 片段，缺失时用 TTS 兜底。节假日数据来自 [NateScarlet/holiday-cn](https://github.com/NateScarlet/holiday-cn)（MIT，CI 每天抓国务院公告 gov.cn）：host 端按 6 小时 TTL 拉取当年及相邻年度 JSON 并缓存到 `$DSH_HOME/api-balance-holidays.json`（无凭据、无账户信息），客户端 localStorage 再缓存一份；拉不到时保留上一份缓存，再没有就按普通峰谷判定（周末与无数据时只走普通峰谷）。「关于」页有数据来源一行。

### 语音播报

点击用量图表「按日 / 按月」切换按钮即播报对应视图的语音用量，内容为：入（缓存未命中输入）、缓存命中、出、金额（币种）——与官方用量页的分项口径一致；播报语言跟随 DSH 界面语言（zh / en / ja），统一走本地 Breeze（不可达时可选择回落浏览器语音）。「⚙ 设置 → 语音」内部再分三个子标签（原「排查」已迁入开发者菜单）：

- **模型**：语音服务状态 + Breeze 模型选择与量化分支切换（见下；仅插件内置托管模式提供切换）
- **音色**：默认音色 / 已保存的克隆音色 / 上传 WAV 与逐字文本保存克隆（见下）
- **朗读**：自动播报开关、每轮结束自动朗读、朗读速度、Breeze 不可达时回落浏览器语音

> 旧的 TTS 后端选择、浏览器音色选择、语音包库与制作器入口当前由 `LEGACY_VOICE_UI = false` 归档，不在设置页显示；语音统一走 Breeze 单链路，相关接口与数据代码保留。

#### Breeze 模型与克隆音色（2026-12-22）

- **模型**：默认选项使用当前部署的默认模型（外部服务由配置文件 / 环境变量决定，例如 NixKits 生成的 `DSH_VOICE_DEFAULT_MODEL`；插件托管为 `q8_0`）；其余选项是 Breeze-TTS-2 官方仓库的量化分支（`f16` / `q8_0` / `q8_0-dd2` / `q8_0-dd4` / `q6_k` / `q4_k` / `q4_k-dd2`），官方下载地址与 sha256 已内置，用户只选分支、不填路径。模型切换界面只在插件内置托管模式下提供：首次选择会下载并校验到 `~/.local/share/breeze-tts/models/`（支持断点续传）并重启托管的子进程（界面显示下载进度/重启中），失败回滚到切换前的模型且不留下半截文件；外部服务模式下模型由配置文件 / 环境变量决定（见下）。
- **音色**：音色由 `DSH_VOICE_ID` 指定；未设置时默认省略请求里的 `voice`，由 Breeze 做 voice design（上游说明每次会略有变化；可用 `DSH_VOICE_INSTRUCTION` 指定声线描述）。插件不内置任何保存音色，可设置自己的保存音色名。**自定义克隆音色**上传参考 WAV 与逐字文本，保存后立即生效（跨请求稳定）。参考音频/文本只保存在 `$DSH_HOME/api-balance-voice-clone.{wav,txt}`（0600）；切换模型不会删除克隆音色。

#### Breeze 服务与托管（2026-12-22）

语音能力需要一个 Breeze-TTS-2 服务（提供兼容的 `/v1/audio/speech`）。插件本身不依赖 NixOS，服务地址与音色由配置文件 / 环境变量指定：

- **外部 Breeze 服务（任意系统）**：在配置文件里写 `voice.endpoint` 等字段，或用环境变量 `DSH_VOICE_ENDPOINT` / `DSH_VOICE_ID` / `DSH_VOICE_SERVICE` / `DSH_VOICE_MODEL_STATE` / `DSH_VOICE_DEFAULT_MODEL` / `DSH_VOICE_MODEL_DIRS` 指向它。NixKits 的 `services.dsh-voice` 在 NixOS 上生成同一份配置文件（Breeze 服务也由它管理）；任何系统都可以按同样 schema 手写配置。
- **配置文件（通用）**：`~/.config/dsh-api-balance/config.json`（`XDG_CONFIG_HOME`，`DSH_API_BALANCE_CONFIG` 可覆盖，权限建议 600）保存 Breeze 连接默认值：`source`（可选；NixKits 声明式为 `"nixos"`）、`devMode`（`false` 强制禁用开发者模式）与 `voice.{endpoint,id,instruction,service,modelState,defaultModel,modelDirs}`。优先级：环境变量 > 配置文件 > 内置默认。NixKits 声明式生成的是同一份文件，非 NixOS 可手写同一份。
- **模式与配置**：只有插件内置托管模式显示 Breeze 安装 / 启停 / 模型切换；配置文件 / 环境变量指向的外部服务只显示语音服务状态、朗读与克隆音色，不提供模型切换（模型默认由配置决定）。NixKits 的 NixOS 声明式配置与非 NixOS 手写配置走同一条路径。停用内置并配置外部服务即可切换风味。
- **智能体提示词**：未启用内置 Breeze 且不是 NixKits 声明式生成配置时（所有平台一致），设置页「模型」显示可复制的智能体提示词，指导编码智能体安装 / 连接外部 Breeze 并写入配置文件（含 schema、校验与许可提醒）；三语全文见 [AGENT_PROMPT.md](AGENT_PROMPT.md)。
- **插件内置托管（非 NixOS Linux x64）**：没有这些外部配置时，设置页「模型」显示「本地 Breeze（插件托管）」。点「下载并启用本地 Breeze（同意权重许可）」后，插件下载并校验官方 v0.1.7 `linux-x64-vulkan` 运行时（约 72 MB）与 `q8_0` 模型（约 3.6 GB）到 `~/.local/share/breeze-tts/`，以子进程运行 `breeze-server`，只绑定 `127.0.0.1`（默认 8605，被占则自动找空闲端口），并提供启动 / 停用 / 重启与模型切换；DSH 退出时通过 effect 清理停止子进程。前置：glibc ≥ 2.35、支持 AVX2 的 x86_64 CPU、Vulkan loader（`libvulkan1`，无 GPU 时可回落 CPU，但很慢）。
- **内置托管不适用**：NixOS（由配置文件 / 外部服务接管，NixKits `services.dsh-voice` 生成的配置走同一路径；非 NixOS 可按同一 schema 手写）；macOS / ARM 无上游预编译；Windows 有上游 x64 zip，但当前未自动托管，可手动运行 `breeze-server` 并设置 `DSH_VOICE_ENDPOINT`（模型切换不可用）。
- **许可**：运行时源码 Apache 2.0（MP3 编码器 LGPL 2.0）；模型权重是 **BreezeBlue Research and Non-Commercial License**（非商用）。插件/仓库不打包、不重分发权重，只从官方 GitHub / HuggingFace 地址下载并校验 sha256；参考音频需自行确认同意。
- **安全**：Breeze 服务无鉴权，只监听回环；不要把它暴露到网络。运行日志写入 `$DSH_HOME/api-balance-breeze.log`（0600），配置 `$DSH_HOME/api-balance-breeze.json`（0600）。
- **没有 Breeze 时**：用量、余额、状态页照常工作；语音服务状态显示「连不上」，设置里可安装托管 Breeze，或到「朗读」子标签打开「Breeze 连不上时回落浏览器语音」（回落语言跟随界面语言）；默认回落关闭，点朗读会弹失败提示。
- **高级**：`DSH_BREEZE_DATA_DIR` 覆盖数据目录；`DSH_BREEZE_BINARY` 指向自带 `breeze-server` 可跳过运行时下载（测试/高级部署）。

### 界面截图（中文，暗色）

**余额面板**

![余额面板](screenshots/panel-zh.png)

**语音设置**

![语音设置](screenshots/voice-zh.png)

**关于**

![关于](screenshots/about-zh.png)

- **托管路径验证（2026-12-23）**：Debian 12 容器（非 NixOS Linux x64）完成真实下载→启动→MP3 合成端到端验证（CPU 回退后端）；Debian sid 容器（Mesa 26.3.2，透传 `/dev/dri` + `/dev/kfd`）补验 Vulkan0 后端（首块 143 ms、MP3 200/18480 字节），见 [breeze-managed-validation.md](breeze-managed-validation.md)。

### 关于与开发者模式

- **关于**：设置页第三个标签显示版本、作者、仓库、许可、DSH 兼容范围、配置文件与开发者模式状态；版本号可连续点击 7 次（Android 式，2 秒内）解锁隐藏的「开发者」标签。
- **开发者菜单**：内分「语音」（原语音排查：暂停朗读按钮注入、导出 DOM / 控制台 / 插件状态调试信息、重置开发者选项）与「界面」（强制高峰 / 低谷计费、强制余额 / 用量有效或失效并显示调试数字、界面调试信息与 HUD、按钮开关；以及脱敏的浏览器登录扫描状态：计数、路径标签、耗时与分层，不含任何令牌值）。
- **按钮文字**：任何开发者选项启用时，设置按钮从「⚙ 设置」显示为「开发者模式」；选项仅存于本浏览器 localStorage。
- **强制禁用**：配置文件写 `"devMode": false`（NixKits `services.dsh-voice.devMode = false` 会声明式写入）或设 `DSH_API_BALANCE_DEV_MODE=0`；此时开发者标签隐藏、选项不生效，连续点击版本号只提示已被强制禁用。

## 无障碍声明

本插件由狐莉在小爪的无障碍辅助下开发：小爪转述界面与截图、协助操作与验证，设计与验收由狐莉完成。

产品界面已完成 **WCAG 2.2 AA** 自审（axe-core 自动扫描 + 键盘/焦点/目标尺寸/重排/动效/对比度检查，覆盖中文 / English / 日本語与浅色 / 深色主题）：56 条 A/AA 准则中 47 条通过、9 条不适用。报告见 [accessibility-audit.md](accessibility-audit.md)，机器可读结果见 [wcag-audit.json](wcag-audit.json)；`npm test` 会校验报告与当前源码一致（改动界面后需 `npm run audit:wcag` 重跑）。范围与限制见报告：不含 DSH 宿主页面与外链充值页，是维护者自审而非第三方认证。无障碍问题请在 [GitHub Issues](https://github.com/Kihara777/dsh-api-balance/issues) 反馈。

## 安装

四种方式，**择一即可**——它们都会注册同一个 `api-balance` entry id，不要叠加。

### 方式 A：npm（推荐）

```bash
dsh plugin --profile web add @kihara777/dsh-api-balance
# 或锁定版本
dsh plugin --profile web add @kihara777/dsh-api-balance@0.4.0-rc.1.1
```

包内 `dsh.bundle` 指向 `cordis.patch.yml`，安装后即作为 profile 的一个 layer 激活。
卸载：`dsh plugin --profile web remove @kihara777/dsh-api-balance`。

### 方式 B：GitHub 源码（main 为不稳定版）

```bash
dsh plugin --profile web add github:Kihara777/dsh-api-balance
```

需要可复现版本请走 npm 或 NixKits 锁定包；`main` 分支持续开发，不保证可复现。

### 方式 C：声明式（NixKits 模块）

```nix
{
  nixkits.dsh.plugins.packages = [{
    # 稳定：NixKits 从 npm 包锁定（0.4.0-rc.1.1）
    package = pkgs.dsh-api-balance;
    # 尝鲜/本地开发：从 GitHub main 构建
    # package = pkgs.dsh-api-balance-unstable;
    id = "api-balance";
    name = "@kihara777/dsh-api-balance";
    # config 可选：
    #   apiKeyEnv = "DEEPSEEK_API_KEY";   # credential-ref
    #   baseURL = "https://api.deepseek.com";
    #   browserScan = true;               # 本机浏览器自动扫描
    #   browserScanIntervalMs = 21600000; # 扫描节流（默认 6 小时）
  }];
}
```

**不要与方式 A/B/D 同时使用**——注册同一 entry id 会重复。

> 任何系统都可以用方式 A/B 安装；NixKits 的 NixOS 模块只负责把插件与配置写进系统配置（语音部分就是同一份 `config.json`），非 NixOS 使用同一份配置 schema 接入语音服务。

> 版本可复现性：方式 A 走 npm 精确版本，方式 C 由 Nix 锁定；方式 B 的 git 解析不受 `flake.lock` 约束。

### 方式 D：插件索引（DSH 发现页）

在 DSH 打开「插件 → 实验性插件 → 自定义插件索引」，进入「发现」→「添加索引源」：
`https://kihara777.github.io/NixKits/index.json`，然后搜索「用量环」或 `@kihara777/dsh-api-balance` 并安装（确认框的版本来源应为 npm 注册表）。

**不要与方式 A/B/C 同时使用**——注册同一 entry id 会重复。

## 注意

- 余额数据来自 DeepSeek 官方接口，用量数据来自平台控制台内部接口——两者认证方式不同（API key / 平台会话令牌），任一认证缺失时对应视图显示未登录态而非报错。
- 自动扫描只读取本机浏览器已登录的令牌，不采集任何浏览器外数据；令牌文件以 `0600` 权限落盘。
- 面板为页面级弹层（document 级 fixed portal，不受会话区域裁剪，横屏/窄屏均不越界）；高度按「锚点上方可用空间」自动钳制（手机横屏时避开顶栏遮挡）；宽度与高度都由当前内容实测驱动——切换标签、切换分页或进入/离开设置时，按当前内容自然宽度重新适配（上限由锚点左侧空间与视口决定，无固定像素上限）；可用宽度不足时内容自动折行、面板自身仍由纵向滚动条承载，不产生横向滚动。
- 面板高度在新旧内容之间带 220ms 非线性缓动（「用量 ↔ 余额」切换、余额数据到达时都跟随；进行中的过渡会被下一次变化从当前位置接续）：高度显式测量后由 CSS 插值，不再瞬间跳变；系统开启「减少动态效果」时直接跳变。内容仍超过最大高度时由面板内部滚动承载，过渡只作用于高度本身。面板的**显示与隐藏**走同一条时间轴（透明度 + 从右下角轻微缩放）：打开时先以隐藏态挂载再切显示（否则没有可插值的起点），收起时 DOM 留到过渡结束才卸载；快速开关从当前状态接续。
- 所有过渡（翻页区高度、面板高度、页位移）都**刻意尊重**系统「减少动态效果」：该设置开启时直接跳变、不播动画——这是给前庭敏感用户的取舍，**不是失效**。Android 上可在「设置 → 无障碍 → 移除动画」（或开发者选项里的动画缩放为 0）确认；排查「看不到动画」时先看这一项，再怀疑代码。

### 设置存储层

界面与朗读偏好（语音提醒、每轮自动朗读、朗读速度、回落浏览器语音、回车换行 + Shift+回车发送、移动端会话切换不弹键盘等）为**浏览器 localStorage 状态**：每浏览器独立、默认开启、在插件 `⚙ 设置` 面板内即时切换即持久化。Breeze 模型与克隆音色保存在宿主机（模型状态 / `DSH_HOME` 文件）。它们**不经过** DSH 宿主设置系统（`settings.register` / `settings.yaml`），故 `nixkits.dsh.settings` **不提供**对这些项的声明式覆盖——这类"每浏览器偏好"请按设备在面板内配置。宿主侧插件参数（`apiKeyEnv` / `baseURL` / `browserScan` / `browserScanIntervalMs`）仍经 `nixkits.dsh.plugins.packages[].config` 声明式设置。

### 上游提案与生态

- 本插件曾对宿主 `StatsLine` 会话统计条做**横向可滚动**优化（移动/竖屏触摸与大字体场景下以行内滚动取代省略截断），并向上游提过提案：GitHub Discussion [deepseek-ai/deepseek-harness #5458](https://github.com/deepseek-ai/deepseek-harness/discussions/5458)。**该优化已停用**——官方把统计条改成了可点击的信息块（见上文「底部统计条」），行内滚动不再适用；这条提案保留为历史记录。
- PR-ready 改动位于本仓库 fork `Kihara777/deepseek-harness` 的 `draft/statline-overflow-scroll` 分支（local commit `e5ece63`，改动 `packages/client/ui-chat` 三个文件，CSS+TSX+2 组件测试）；待上游开放外部 PR 即转正。插件侧以上游一致做法后可移除对宿主 `.root` 的运行时样式注入。
- 仓库已关联官方 `dsh-plugin` 生态话题，便于按插件生态检索发现本插件。
