![用量环图标](assets/icon-180.png)

# 用量环（dsh-api-balance）

中文 | [English](docs/README.en.md) | [日本語](docs/README.ja.md) | [偽中国語](docs/README.pcn.md)

[![WCAG 2.2 AA](https://img.shields.io/badge/WCAG_2.2-AA-2ea44f)](docs/accessibility-audit.md) [![Awesome DSH Plugin](https://awesome-dsh-plugin.com/badge.svg)](https://awesome-dsh-plugin.com) [![npm version](https://img.shields.io/npm/v/@kihara777/dsh-api-balance)](https://www.npmjs.com/package/@kihara777/dsh-api-balance)

作者：狐莉和小爪。DeepSeek Harness 的 API 用量余额插件「用量环」——在 webui 用量圆环与弹出面板中查看账户余额、用量明细、消耗图表、服务状态，支持峰谷 / 中国法定节假日低谷计费标记（7 套节日主题色）与本地 Breeze 语音播报。

### 界面截图（中文，暗色主题）

**余额面板**

![余额面板](docs/screenshots/panel-zh.png)

**语音设置**

![语音设置](docs/screenshots/voice-zh.png)

**关于**

![关于](docs/screenshots/about-zh.png)

其他语言截图：[English](docs/screenshots/panel-en.png) · [日本語](docs/screenshots/panel-ja.png)（页面内嵌见 [docs/README.en.md](docs/README.en.md) / [docs/README.ja.md](docs/README.ja.md)）。

## 安装

四种方式任选其一（都会注册同一个 `api-balance` entry id，**不可叠加**）。

### npm（推荐）

```bash
dsh plugin --profile web add @kihara777/dsh-api-balance
# 或锁定版本
dsh plugin --profile web add @kihara777/dsh-api-balance@0.4.0-rc.1.2
```

包内 `dsh.bundle` 指向 `cordis.patch.yml`，安装后即作为 profile 的一个 layer 激活。
卸载：`dsh plugin --profile web remove @kihara777/dsh-api-balance`。

### 从 GitHub 源码安装（main 为不稳定版）

```bash
dsh plugin --profile web add github:Kihara777/dsh-api-balance
```

需要可复现版本请走 npm 或 NixKits 锁定包；`main` 分支持续开发，不保证可复现。

### 声明式安装（NixKits）

可以通过 [NixKits](https://github.com/Kihara777/NixKits) 的 `nixkits.dsh` 模块声明式安装。NixKits 的 NixOS 模块只负责把插件与配置写进系统配置；任何系统也都可以用下面的 npm / GitHub 方式安装，语音配置仍是同一份 `config.json`。
`pkgs.dsh-api-balance` 从 npm 包锁定（0.4.0-rc.1.2），`pkgs.dsh-api-balance-unstable` 从 GitHub `main` 构建：

```nix
{
  nixkits.dsh.plugins.packages = [{
    # 稳定版：从 npm 包锁定
    package = pkgs.dsh-api-balance;
    # 本地/尝鲜：从 GitHub main 构建
    # package = pkgs.dsh-api-balance-unstable;
    id = "api-balance";
    name = "@kihara777/dsh-api-balance";
  }];
}
```

详见[完整文档](docs/README.md#安装)；智能体部署指南见 [`AGENTS.md`](AGENTS.md)。

### 插件索引（DSH 发现页）

在 DSH 打开「插件 → 实验性插件 → 自定义插件索引」，进入「发现」→「添加索引源」：
`https://kihara777.github.io/NixKits/index.json`，然后搜索「用量环」或 `@kihara777/dsh-api-balance` 并安装（确认框的版本来源应为 npm 注册表）。

### 语音（可选）

语音播报需要一个 Breeze-TTS-2 服务（兼容 `/v1/audio/speech`）。服务地址与音色由配置文件 / 环境变量指定，插件本身不依赖 NixOS：

- **外部 Breeze 服务（任意系统）**：在 `~/.config/dsh-api-balance/config.json` 写 `voice.endpoint` 等字段，或用 `DSH_VOICE_ENDPOINT` 环境变量。NixKits 的 `services.dsh-voice` 在 NixOS 上生成同一份配置文件（Breeze 服务也由它管理）；任何系统都可以按同样 schema 手写配置，或让设置页的智能体提示词代劳。
- **插件内置托管（非 NixOS Linux x64）**：安装插件后，在「⚙ 设置 → 语音 → 模型」点「下载并启用本地 Breeze（同意权重许可）」。插件会下载并校验官方 v0.1.7 运行时（约 72 MB）与 `q8_0` 模型（约 3.6 GB），在 `~/.local/share/breeze-tts` 下以子进程方式启动，只监听回环地址；可随时启动 / 停用 / 重启 / 切换模型。
- **配置文件（通用）**：`~/.config/dsh-api-balance/config.json`（遵循 `XDG_CONFIG_HOME`，`DSH_API_BALANCE_CONFIG` 可覆盖）保存 Breeze 连接默认值，字段为 `source`（可选）、`devMode`（`false` 强制禁用开发者模式）与 `voice.{endpoint,id,instruction,service,modelState,defaultModel,modelDirs}`。优先级：环境变量 > 配置文件 > 内置默认。NixKits 声明式生成的也是这份文件，非 NixOS 可手写同一份。
- **模式**：插件内置 Breeze 才显示完整 Breeze 配置（安装 / 启停 / 模型切换）；配置文件 / 环境变量指向的外部服务只显示语音服务状态、朗读与克隆音色，模型默认由配置决定。切换风味 = 启用内置 Breeze，或停用它并配置外部服务。
- **智能体提示词**：未启用内置 Breeze 且不是 NixKits 声明式生成配置时，设置页「模型」提供可复制的智能体提示词，让编码智能体帮忙安装/连接外部 Breeze 并写好配置文件；三语全文也可直接复制自 [docs/AGENT_PROMPT.md](docs/AGENT_PROMPT.md)。
- **许可**：模型权重适用 BreezeBlue Research and Non-Commercial License（非商用），插件不打包权重；参考音频请自备并取得相关方同意。
- **其他平台**：macOS / ARM 没有上游预编译；Windows 可手动运行上游 Breeze 并设置 `DSH_VOICE_ENDPOINT`。没有 Breeze 时用量、余额与状态页照常工作，朗读可在设置里开启浏览器语音回落。

- **托管路径验证（2026-12-23）**：在 Debian 12 容器（非 NixOS Linux x64）完成真实下载→启动→MP3 合成的端到端验证（CPU 回退后端）；并在 Debian sid 容器（Mesa 26.3.2，透传 `/dev/dri` + `/dev/kfd`）补验 **Vulkan0** 后端（首块 143 ms、MP3 合成 200/18480 字节）；记录见 [docs/breeze-managed-validation.md](docs/breeze-managed-validation.md)。

## 功能

- **余额 / 用量面板**：webui 用量圆环弹出面板内的「用量 / 余额 / 状态」三页切换
- **圆环读数**：底部用量圆环旁的百分比后接账户余额（`58% - ¥213.60`）；余额拉取失败时只显示百分比，不显示假数据
- **账户余额**：DeepSeek 官方 `GET /user/balance`（API key 认证）
- **用量明细**：当日 / 当月 / 30 日消耗（金额 + token + 分模型明细）与图表
- **服务状态页**：代理 `status.deepseek.com`（该站无公开 JSON API 且无 CORS 头，故走服务端桥）。主视图是各组件可用性 + 30 天条带，可折叠「对话服务」下的子项；副屏是历史事件（可刷新、滑到底自动续、到底有提示）。**接口失败时自动落到这一页**并说明原因
- **平台令牌自动获取**：默认从本机浏览器登录态自动扫描，手动连接为回退
- **语音播报**：Breeze-TTS 本地合成；设置页分「模型 / 音色 / 朗读」三个子标签，支持官方量化模型切换与自定义克隆音色（参考 WAV + 逐字文本），峰谷与法定节假日计费自动提示；外部服务通过配置文件 / 环境变量指定（NixKits 的 NixOS 声明式配置会生成同一份配置文件并管理 Breeze）；非 NixOS Linux x64 也可由插件下载并托管 Breeze 运行时，模型切换会重启对应服务
- **关于与开发者模式**：设置页新增「关于」标签（版本、作者、仓库、许可、DSH 兼容、配置文件、开发者状态）；连续点击版本号 7 次（Android 式）解锁隐藏的「开发者」标签。开发者页顶部有「开发者模式」总开关（关闭即上锁，需再次连点版本号 7 次启用）。开发者菜单内分「语音」（原语音排查：暂停注入探针、导出调试信息）与「界面」（强制峰谷计费、强制节假日主题（7 个节日 + 通用 fallback / 关闭）、强制余额 / 用量有效或失效并显示调试数字、界面调试信息与 HUD、脱敏的浏览器登录获取状态）。任一开发者选项启用时，设置按钮文字显示「开发者模式」。配置文件写 `"devMode": false`（或 NixKits `services.dsh-voice.devMode = false`、环境变量 `DSH_API_BALANCE_DEV_MODE=0`）可强制禁用；此时连点版本号只提示不可用。
- **多语言**：中文 / English / 日本語（三语逐键对齐）
- **峰谷 / 法定节假日计费**：按 DeepSeek 官方定价规则判定高峰（红）、普通低谷、中国法定节假日全天低谷（7 套节日主题色：元旦晴空蓝、春节琥珀金、清明节柳绿、劳动节鸢尾紫、端午节青碧、中秋节靛蓝、国庆节锦绣紫 + 通用 fallback；浅/深各一套，整面板主题化）；节假日数据来自 [NateScarlet/holiday-cn](https://github.com/NateScarlet/holiday-cn)，host 按 6 小时 TTL 自动拉取并缓存，法定节假日语音提醒与徽章
- **界面增强**：面板按内容自适应宽度、回车换行开关、右上「…」菜单切换全屏等

## 无障碍声明

本插件由狐莉在小爪的无障碍辅助下开发：小爪转述界面与截图、协助操作与验证，设计与验收由狐莉完成。

产品界面已完成 **WCAG 2.2 AA** 自审（axe-core 自动扫描 + 键盘/焦点/目标尺寸/重排/动效/对比度检查，覆盖中文 / English / 日本語与浅色 / 深色主题）：56 条 A/AA 准则中 47 条通过、9 条不适用。报告见 [docs/accessibility-audit.md](docs/accessibility-audit.md)，机器可读结果见 [docs/wcag-audit.json](docs/wcag-audit.json)；`npm test` 会校验报告与当前源码一致（改动界面后需 `npm run audit:wcag` 重跑）。范围与限制见报告：不含 DSH 宿主页面与外链充值页，是维护者自审而非第三方认证。无障碍问题请在 [GitHub Issues](https://github.com/Kihara777/dsh-api-balance/issues) 反馈。

## 开发

纯 JS 插件，无构建步骤（`lib/index.js` + `lib/client.js` 直接提交）：

```bash
npm install --legacy-peer-deps    # 安装依赖（peer 由宿主 dsh 在运行时提供）
npm test                          # node:test 全套测试
```

代码结构：

| 文件 | 作用 |
|------|------|
| `lib/index.js` | host 半部：端点、令牌管理、上游查询、节假日数据 |
| `lib/client.js` | client 半部：webui 面板与交互 |
| `lib/holidays.js` | 中国法定节假日数据：holiday-cn 解析 / 合并 / 北京日期判定 |
| `cordis.patch.yml` | bundle patch：供 `dsh plugin add` 注册本插件 |
| `locale/*.json` | 插件管理器展示元数据（en / zh / ja） |
| `icon.svg`、`assets/icon-180.png` | 用量环图标（插件管理器 / 市场卡片） |
| `test/` | node:test 测试；`test/localization.test.mjs` 覆盖三语键与错误码映射 |

当前发布为 `0.4.0-rc.1.2`（兼容当前 DSH `0.4.0-rc.1`，只支持 0.4 宿主）；`main` 是持续开发分支，release 快照在 `release/v0.4.0-rc.1.2` 分支与 `v0.4.0-rc.1.2` tag。

## 许可

[![License: MITNC-1.1](https://img.shields.io/badge/License-MITNC--1.1-red.svg)](https://github.com/the-shop/mitnc/blob/v1.1/LICENSE)

[MITNC-1.1](LICENSE)（MIT + No Capture License）

安全政策（含**已评估的外部报告清单**——误报不再重复受理）见 [`SECURITY.md`](SECURITY.md)。
每次修复与更新记在 [`MAINTENANCE.md`](MAINTENANCE.md)（四语）：写「改了什么、为什么、**怎么验证的**」。
