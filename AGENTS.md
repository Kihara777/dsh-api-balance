# AGENTS.md — 用量环（dsh-api-balance）智能体部署指南

本文件写给接手部署、升级或验收的编码智能体。先读本页，再动手。

## 版本与兼容性

- 插件显示名：**用量环**（英文 Usage ring，日文 使用量リング）；npm 包名 `@kihara777/dsh-api-balance`。
- 当前 release：`0.4.0-rc.1.2`（兼容当前 DSH `0.4.0-rc.1`，只支持 0.4 宿主）；`engines.dsh = "^0.4.0-rc.1"`。
- 部署前先用 `dsh --version` 确认宿主版本；不满足 `engines.dsh` 时不要强行安装。
- **三条安装路线只能选一条**：它们都会注册同一个 `api-balance` entry id，叠加会重复注册。
- 稳定版从 npm 安装 / 由 Nix 锁定；`main` 分支是持续开发的不稳定版，release 快照在 `release/v0.4.0-rc.1.2` 分支和 `v0.4.0-rc.1.2` tag。

## 路线 A：npm（推荐）

```bash
dsh plugin --profile web add @kihara777/dsh-api-balance
# 需要精确版本时：
dsh plugin --profile web add @kihara777/dsh-api-balance@0.4.0-rc.1.2
```

包内 `dsh.bundle` 指向 `cordis.patch.yml`，安装后作为 profile 的一个 layer 激活。
卸载：`dsh plugin --profile web remove @kihara777/dsh-api-balance`。

## 路线 B：GitHub 源码（main 为不稳定版）

```bash
dsh plugin --profile web add github:Kihara777/dsh-api-balance
# 可复现地锁定某个 commit：
dsh plugin --profile web add 'github:Kihara777/dsh-api-balance#<40位commit>'
```

纯 JS 插件，无 `prepare` 构建脚本；`main` 不保证可复现，发布给用户请优先路线 A 或 C。

## 路线 C：NixOS 声明式（NixKits）

在 NixKits 的 `nixkits.dsh.plugins.packages` 中声明（**不要**再同时走路线 A/B）：

```nix
{
  nixkits.dsh.plugins.packages = [{
    # 稳定版：NixKits 从 npm 包锁定（0.4.0-rc.1.2）
    package = pkgs.dsh-api-balance;
    # 本地/尝鲜：从 GitHub main 构建，不走 npm
    # package = pkgs.dsh-api-balance-unstable;
    id = "api-balance";
    name = "@kihara777/dsh-api-balance";
    config = {
      # 可选（默认值即下列值）：
      # apiKeyEnv = "DEEPSEEK_API_KEY";     # credential-ref，回退进程环境变量
      # baseURL = "https://api.deepseek.com";
      # browserScan = true;                 # 本机 Chromium 系浏览器令牌扫描
      # browserScanIntervalMs = 21600000;   # 6 小时节流
    };
  }];
}
```

**本机（狐莉）当前约定：`/etc/nixos/system/software/dsh.nix` 使用 `pkgs.dsh-api-balance-unstable`。**

部署步骤（NixOS）：

1. 修改配置 → 先构建：`nixos_apply stage=build flakeDir=/etc/nixos`（失败会留在上一代）。
2. 再激活：`nixos_apply stage=switch flakeDir=/etc/nixos justification="..."`；查 `/run/nixos-apply/<unit>.status` 等到 `done ... exit=0`。
3. **插件更新后必须重启 dsh**：激活本身不一定重启 dsh 进程。用 `nixos_shell`（`sudo: true`）执行 `systemctl restart dsh`。
4. 验收产品而不是验收系统代际：核对 `systemctl show dsh -p ExecMainStartTimestamp` 确实变了、`readlink /run/dsh/current` 指向新包、运行中包的 `package.json` 版本正确。

## 运行配置与凭据

- **API Key**：默认从 DSH credentials 的 `DEEPSEEK_API_KEY` 读取（回退进程环境变量）。可用 `apiKeyEnv` 改名。
- **平台令牌**：默认自动扫描本机 Chromium 系浏览器登录态（可关 `browserScan = false`）；扫描不到时通过面板手动连接。令牌落盘 `$DSH_HOME/api-balance-token`（0600）。
- **语音（可选，外部服务模式）**：Breeze 服务由配置文件 `~/.config/dsh-api-balance/config.json` 或环境变量 `DSH_VOICE_ENDPOINT` / `DSH_VOICE_ID` / `DSH_VOICE_MODEL_STATE` 等指向；插件不依赖 NixOS，也不内置任何保存音色。NixKits 的 `services.dsh-voice` 只负责生成同一份配置（并管理 Breeze 服务）。模型分支下载/切换会写状态并重启 user 级 `breeze-tts`；克隆音色存 `$DSH_HOME/api-balance-voice-clone.{wav,txt}`（0600）。未设 `DSH_VOICE_ID` 时插件省略 `voice` 走 Breeze voice design。
- **语音（插件托管模式，非 NixOS Linux x64）**：没有 `DSH_VOICE_ENDPOINT` / `DSH_VOICE_SERVICE` / `DSH_VOICE_MODEL_STATE` 时，设置页「模型」显示「本地 Breeze（插件托管）」。点「下载并启用本地 Breeze（同意权重许可）」后，插件下载官方 v0.1.7 linux-x64-vulkan 运行时（约 72 MB，sha256 校验）到 `~/.local/share/breeze-tts/runtime/0.1.7/`，下载 `q8_0` 模型（约 3.6 GB，sha256 与断点续传）到 `~/.local/share/breeze-tts/models/`，以子进程启动 `breeze-server` 并只绑定 `127.0.0.1`（默认 8605，被占则自动找空闲端口）。配置存 `$DSH_HOME/api-balance-breeze.json`（0600）；日志 `$DSH_HOME/api-balance-breeze.log`；凭据/克隆音色仍在 DSH_HOME。设置页可启动 / 停用 / 重启、切换模型（直接重启子进程，不依赖 systemd）。DSH 退出时通过 effect 清理停掉子进程；异常残留用 pid 文件 + `/proc/<pid>/exe` 校验后接管或清理。
- **托管模式前置与边界**：仅 `linux/x64`；要求 glibc ≥ 2.35、AVX2 CPU；Vulkan loader（`libvulkan1`）或让 Breeze 回落 CPU（很慢）。NixOS 上不启用插件内置托管（由 NixKits `services.dsh-voice` 生成的配置文件或外部端点接管；非 NixOS 按同一 schema 手写配置）；macOS / ARM 无上游预编译；Windows 有上游 x64 zip 但暂未自动托管，可手动运行并设置 `DSH_VOICE_ENDPOINT`。模型权重适用 **BreezeBlue Research and Non-Commercial License**（非商用，代码 Apache 2.0、MP3 LGPL 2.0）：插件/仓库不打包、不重分发权重，只从官方 GitHub/HuggingFace 源下载并校验。Breeze 服务无鉴权，只能绑回环，不要对外暴露。
- **无 Breeze 时**：核心面板不受影响；设置页显示语音服务不可用，可点托管安装或启用「Breeze 连不上时回落浏览器语音」（回落语言跟随界面语言）。`DSH_VOICE_INSTRUCTION` 可设置 voice design 的声线描述。
- **用户配置文件（兼容层）**：`~/.config/dsh-api-balance/config.json`（`XDG_CONFIG_HOME`，`DSH_API_BALANCE_CONFIG` 可覆盖；权限建议 600）。字段：`source`（NixOS 声明式写 `"nixos"`）、`devMode`（`false` 强制禁用开发者模式）、`voice.{endpoint,id,instruction,service,modelState,defaultModel,modelDirs}`。优先级：环境变量 > 配置文件 > 内置默认。NixKits `services.dsh-voice` 通过 dsh `preStart` 声明式生成同一份文件并保留 env 注入；非 NixOS 用户可手写同一 schema。`devMode` 也可由 `DSH_API_BALANCE_DEV_MODE=0` 禁用；只能关不能强开。
- **外部 vs 自托管**：只有插件内置托管（managed）模式显示 Breeze 安装/启停/模型切换；配置文件/环境变量指向的外部服务只显示语音服务状态、朗读与克隆音色，模型默认由配置决定（`/voice-config` 的 modelMode API 保留兼容，但 UI 不暴露）。NixKits 的 NixOS 声明式配置只是生成同一份配置文件，和非 NixOS 手写配置走同一条路径。未启用内置且不是声明式生成配置时，所有平台都在设置页显示可复制的智能体配置提示词（`voice.agentPrompt*`），指导外部 Breeze 安装与写配置文件。
- **关于与开发者模式**：设置页外层标签为界面 / 语音 / 关于（+ 解锁后的「开发者」）。「关于」显示版本/作者（狐莉和小爪）/仓库/许可/DSH 兼容/配置文件/开发者状态与**无障碍开发声明**（声明的是开发过程：狐莉在小爪的无障碍辅助下开发，不是产品 WCAG 声明）；连续点击版本号 7 次（2 秒内，Android 式）解锁开发者标签。开发者菜单内层：「语音」（原语音「排查」迁入：暂停注入探针、导出 DOM/控制台/插件状态调试信息、重置开发者选项）与「界面」（强制峰谷计费、强制余额/用量有效或失效并显示调试数字、界面调试信息与 HUD 开关、脱敏浏览器登录扫描报告）。任一开发者选项启用时设置按钮文字变为「开发者模式」；选项存 `localStorage["dsh-api-balance-developer"]`。`/api/api-balance/debug` 返回版本、配置来源与脱敏扫描报告（仅计数/路径标签/耗时/分层，绝不返回令牌值）。
- **高级/测试**：`DSH_BREEZE_DATA_DIR` 覆盖数据目录（默认 `~/.local/share/breeze-tts`）；`DSH_BREEZE_BINARY` 指向自带 `breeze-server` 跳过运行时下载（NixOS 上若只测试托管流程可用它指向 `pkgs.breeze-tts` 的 wrapper，但正式 NixOS 仍用 `services.dsh-voice`）。
- **浏览器偏好**：自动播报、自动朗读、朗读速度、回落浏览器语音等是 localStorage 项，不走 `nixkits.dsh.settings`；需要声明式设置的只有上面的 host 配置。

## 无障碍与 WCAG 2.2 AA 测试

- **作者**：`狐莉和小爪`（`package.json.author`、关于页、LICENSE）。
- **产品无障碍声明**：审计报告 `docs/accessibility-audit.md`、机器可读结果 `docs/wcag-audit.json`；README 与四语文档展示 WCAG 2.2 AA 徽章并链接报告。关于页的「无障碍开发声明」是另一件事，不要混用。
- **测试项**：`test/wcag.test.mjs` 校验 56 条 A/AA 准则结论、axe 117 个状态零违规、目标尺寸 0 失败、15 项键盘/焦点/重排/文字间距手工检查、明暗主题对比度探针，以及报告 `sourceHash` 与当前 `lib/client.js` + `lib/index.js` 一致。
- **修改界面后**：必须运行 `npm run audit:wcag` 重跑审计并提交新的 `docs/wcag-audit.json`，否则 `npm test` 的哈希校验会失败。审计需要运行中的 DSH（默认 `http://harukax.lan:8625/`）、Chromium 与可进入会话的浏览器 profile；可用 `DSH_A11Y_URL` / `DSH_A11Y_CHROMIUM` / `DSH_A11Y_PROFILE` / `DSH_A11Y_TOKEN` 覆盖。依赖为 devDependencies 的 `axe-core` 与 `puppeteer-core`。

## 验收清单

在仓库里：

```bash
node --check lib/index.js && node --check lib/client.js
npm test                       # 111 项，node:test（含 WCAG 2.2 AA 报告/源码哈希/静态护栏）
npm run audit:wcag             # 改动界面后重跑真实界面 axe 审计并更新报告
npm pack --dry-run             # 确认 locale/icon/docs/assets 都在包里
```

部署后：

- 打开 WebUI → 用量圆环弹出面板能看到「用量 / 余额 / 状态」；
- ⚙ 设置 → 语音能看到「模型 / 音色 / 朗读」三个子标签（排查在开发者标签里）；
- 设置 → 关于显示版本/作者/许可，连点版本号 7 次解锁「开发者」标签；任一开发者选项启用时设置按钮显示「开发者模式」；
- 配置文件 `devMode: false`（或 `DSH_API_BALANCE_DEV_MODE=0`）时开发者标签隐藏，连点版本号只提示被强制禁用；
- 浏览器控制台无 pageerror；
- 认证后 `GET /api/api-balance/voice-config` 返回 `ok: true`；
- 插件管理器显示标题「用量环」、图标与三语描述。

## 常见故障

| 现象 | 先查 |
|------|------|
| `api-balance: API key 未配置` | 宿主 credentials 的 `DEEPSEEK_API_KEY` 或 `apiKeyEnv` 指向的变量 |
| 余额正常但用量未登录 | 浏览器扫描未命中：登录 platform.deepseek.com，或面板手动连接；`$DSH_HOME/api-balance-token` |
| 同一 entry 重复/配置冲突 | 是否同时用了 npm/GitHub 与 NixKits 两条路线 |
| 升级后行为没变 | dsh 进程没重启：核对 `ExecMainStartTimestamp`，不是只看 `/run/current-system` |
| 朗读失败/Breeze 不可用 | user 级 `breeze-tts`、`DSH_VOICE_ENDPOINT`；或设置 → 语音 → 排查导出调试信息 |

## 发布与分支（维护者）

- 发布版本跟随当前 DSH 版本；`main` 继续不稳定开发；release 分支 `release/v0.4.0-rc.1.2` 与 tag `v0.4.0-rc.1.2` 对应 npm `0.4.0-rc.1.2`。
- npm 发布前：干净工作树 → 全量测试 → `npm pack --dry-run` → `npm publish --access public --tag latest`。
- NixKits 的 `dsh-api-balance` 包装锁 npm tarball；`dsh-api-balance-unstable` 包装从 GitHub `main` 的 commit 构建。
- 依赖约定：`@deepseek-ai/dsh-credentials` 放在 `peerDependencies`（`^0.4.0-rc.1`）与 `devDependencies`（`0.4.0-rc.1`），运行时由 DSH 宿主提供；不要放回 `dependencies`。
