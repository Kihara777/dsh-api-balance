# 維護記録

[中文](../MAINTENANCE.md) | [English](MAINTENANCE.en.md) | [日本語](MAINTENANCE.ja.md) | 偽中国語

dsh-api-balance 軟件更新維護記録。

## 2027-01-02T21:34:09+09:00

**摘要**：release 0.4.0-rc.1.2 — 中国法定祝日 終日低谷課金、7 套祝日主題、開発者 switch、docs 截图 更新

- `package.json` 0.4.0-rc.1.2。tag `v0.4.0-rc.1.2` 与 分支 `release/v0.4.0-rc.1.2` 本 release commit 指
- 0.4.0-rc.1.1 以降 21 commit：中国法定祝日 終日低谷課金（`lib/holidays.js`、`/api/api-balance/holidays` RPC、holiday-cn data 源、6h TTL / cache / fallback、peak/holiday/offpeak 三状態）、7 套祝日主題色（+fallback）全 panel 主題化 与 OKLab 8 档 chart、祝日 三言語音声、開発者「祝日主題強制」与 HUD/debug holiday 状態、開発者 mode master switch、icon 再設計（双轨 meter ring）、祝日 badge 只 panel header 1 箇所、暗色 screenshot 9 枚 再撮
- `npm test` 140 件 全通過；WCAG 117 状態 0 違反（sourceHash 現 source 一致）；`npm pack` 36 file / 1,118,057 B
- 四言語 README 与 AGENTS.md 版 / 分支 / tag 参照 0.4.0-rc.1.2 同期

## 2027-01-02T17:20:00+09:00

**摘要**：docs(screenshots): 三言語 界面截图 再撮（暗色 theme、祝日 theme 與 開発者 UI 含）

- `docs/screenshots/{panel,voice,about}-{zh,en,ja}.png` 全 新版 plugin 暗色 theme 再撮（1200×1000 viewport @2x。残高 tab / 音声 model tab / 概要 tab）
- data wcag-audit mock（baseValue / voiceConfig）＋ 祝日 mock（今日=元旦）流用、実残高 出 不
- 概要 0.4.0-rc.1.1 / MITNC-1.1 / ^0.4.0-rc.1 / 祝日 data NateScarlet/holiday-cn 行 表示
- コード変更 無（WCAG sourceHash 不変、再実行 不要）；`npm test` 140 件 全通過

## 2027-01-02T17:02:00+09:00

**摘要**：fix(holiday): 祝日 badge 只 面板 header 一箇所（chart 標題横 重複 削除）

- `UsageChart` 不描画 祝日 badge（`billingBadge(t, peak ? "peak" : null)`、holidayLabel prop 削除）。chart 配色 祝日 theme 維持
- panel header（tab 横）「<祝日名>」badge 維持。aria/tooltip 不変
- 四言語 README 同期；`npm test` 140 件 全通過。WCAG 117 状態 0 違反（祝日 page badge 只 panel header 1 箇所）

## 2027-01-02T16:30:00+09:00

**摘要**：feat(dev): 開発者 mode master switch——オフ 時 lock、再 版本号 7 連打 必要

- 開発者 page 上部「開発者 mode」master switch 追加（pill button「オン（クリックでオフ）」、aria-pressed=true、title 結果 説明）；click → `updateDev({ unlocked: false })` 與「概要」tab へ戻る（既存 effect が settingsTab を about へ）
- lock 後「開発者」tab 與 全 dev override（強制峰/祝日/残高/使用量 数値/HUD）無効（全部 devUnlocked 前提）
- 再有効化 従来 同「概要」版番号 7 連打（既存 tapVersion 経路）
- 三言語 key dev.masterLabel / dev.masterOn / dev.masterHint；`npm test` 140 件 全通過。WCAG 117 状態 0 違反（開発者 2 子 tab 新 switch 確認）

## 2027-01-02T16:18:00+09:00

**摘要**：feat(dev-ui) — 開発者「界面」加 法定祝日 theme 強制（7 祝日 + fallback / オフ）、HUD/debug 加 holiday 状態

- `dev.forceHoliday`（auto / off / `new-year` `spring-festival` `qingming` `labour-day` `dragon-boat` `mid-autumn` `national-day` `holiday-default`）：祝日選択 時 今日 祝日 不 也 該 theme 表示、「オフ」時 祝日状態 非表示。`readDevConfig` 白名单検証、`devOptionsActive` 計上
- 「界面」tab 「法定祝日 theme 強制」選択行 + hint 追加。優先順位：強制祝日 > 強制峰/低谷（強制峰 自動祝日 仍 抑止）
- debug object `holiday: {auto, forced, theme, shown}`、HUD `holiday .../theme` 追加
- `npm test` 140 件 全通過。WCAG 117 状態 0 違反（中文 法定祝日 mode 含、developer-ui 状態 新「法定祝日テーマ強制」行 覆盖）

## 2027-01-02T16:10:00+09:00

**摘要**：feat(holiday-theme) — 祝日毎 theme 色（7 套 ＋ fallback）、panel 全体的 theme 化

- 祝日 theme 表 `HOLIDAY_THEMES`（GPT designer）：元日 晴空藍 / 春節 琥珀金 / 清明節 柳緑 / 労働節 菖蒲紫 / 端午節 青碧 / 中秋節 月華藍 / 国慶節 錦紫 ＋ fallback 遠山藍、light/dark 各一。春節 與 国慶節 故意 峰赤 回避（色相 38–43° / 316–319°）
- chart 8 段 OKLab 補間（chart1→chart8）変更。contrast：text/surface、text/bg、onAccent/accent ≥4.5:1、accent/track/chart1 vs surface ≥3:1
- panel 全体 theme 化：`data-holiday-theme` を panel 根 與 送信 key 左 用量環 付与。CSS 変数 `--dsw-specific-menu`・`--dsw-alias-border-*`・`--dsw-alias-interactive-bg-hover`・`--dsw-alias-brand-primary`・`--dshAb-primary-bg/text` 上書き。選択 tab（theme 色 地＋文字＋2px 指示条）、環横 割合色。複数祝日名 固定優先順位 一つ選択
- badge 接尾辞「· 終日低谷」廃止（祝日名 のみ、例「元旦」）。音声・aria・tooltip は「終日オフピーク」説明 残存
- test：`test/holiday-theme.test.mjs` 追加（data 完全性・contrast・色相・配線）；`npm test` 140 件 全通過。WCAG 117 状態 0 違反（中文 法定祝日 mode 22 状態、holiday probe 6.56 / 8.28）

## 2027-01-02T14:25:00+09:00

**摘要**：feat(holidays) — 中国法定祝日 全日低谷 課金（第三色 晴空藍 ＋ 音声 ＋ 自動更新 data 出典）

- 判定 官方価格頁脚注 従：週一〜週五（**中国法定祝日 除**）09:00–12:00、14:00–18:00 峰、其余（週末 及 中国法定祝日終日 含）低谷；三状態 `peak / holiday / offpeak`
- host：`lib/holidays.js`（解析・統合・北京日付）與 `/api/api-balance/holidays` RPC（`api-balance/holidays`）追加。data 出典 NateScarlet/holiday-cn（MIT）、六 時間 TTL 当年±1 年 JSON 取得、`$DSH_HOME/api-balance-holidays.json` cache、失敗 時 disk 退避 與 stale 付与、client 通常峰谷判定 fallback
- client：`billingState()` 三状態。祝日表 localStorage cache、六 時間 毎 更新。環・進捗 bar・明細点・chart・load 動画 晴空藍（light #0066CC / dark #79BDFF）。panel 與 chart 見出 日历図標付「<祝日名>」badge。概要頁 data 出典 行 追加
- 音声：音声 pack `holiday` segment 追加。中国語「现在是法定假日时段，请注意休息哦～」、en/ja 休息 言及 不。挨拶 後 與 状態切替 時 朗読（境界通知 三状態化）
- test：`test/holidays.test.mjs` 追加、`test/release-metadata.test.mjs` 加 files 覆盖 守護。`npm test` 136 件 全通過。WCAG 117 状態 0 違反（中文 法定祝日 mode 22 状態 含、今日=祝日 mock）
- icon：GPT designer（gpt-6.3-astra）「双軌計量環」再設計 `icon.svg`（外環 紅→琥珀→緑 gradient ＋ 法定祝日 晴空藍 区間、内環 用量進捗、中央 琥珀 残高 dot）、`assets/icon-180.png`（180×180）出力

## 2026-12-28T18:52:32+09:00

**摘要**：release 0.4.0-rc.1.1 — 音声服務状態 表示 CPU/GPU 後端

- `readVoiceBackend` 改 `journalctl --grep backend: -n 1 --reverse`（舊 `-n 200` 窗口被 TTS 輸出挤出→null→只表示「正常」）；「状態」頁 第一屏 加 本機 音声服務状態 塊
- 追加 `test/voice-backend-status.test.mjs`；`npm test` 126 件 全通過；WCAG 95 状態 0 違反
- 検証：本機 後端読取 `backend: CPU`（「低下中：後端 CPU」截图一致）；breeze-tts 再起動後 `Vulkan0`（同読取経路）

| 提交 | 説明 |
|------|------|
| `3f61e5b` | fix(voice-status): 後端読取 改 journalctl --grep/--reverse；「状態」頁 第一屏 加 本機 音声服務状態 塊 |
| `e9128f4` | chore(release): 0.4.0-rc.1.1 — 版本与 docs 参照 同期 |
| 本条目 | docs(MAINTENANCE): 0.4.0-rc.1.1 布版 記録 |

## 2026-12-28T17:57:25+09:00

**摘要**：公開 0.4.0-rc.1 — DSH 0.4 宿主専用（^0.4.0-rc.1）

- `engines.dsh` 與 `peerDependencies`/`devDependencies` 的 `@deepseek-ai/dsh-credentials` 収緊為 `^0.4.0-rc.1`/`0.4.0-rc.1`（0.3 宿主 不再 安装）
- 自 0.3.0-rc.4.3 起：turn-jumper 全定位 平滑滾動、滾不動判定 等待滾動停穩、近底部 向上跳 先脱離 跟随尾部；無会話 首頁 隠藏 DSH 開発者工具 launcher；残額 cache 與 初回 poll 重試；許可 MITNC-1.1 変更
- 判準：`npm test` 124 項全部通過；WCAG 95 状態 0 違規；`npm pack` / `publish --dry-run` 通過；turn-jumper 定位 実測已驗；四語 版本引用 同期

| 提交 | 説明 |
|------|------|
| `3565d91` | chore(release): 0.4.0-rc.1 — engines/peer 収緊為 ^0.4.0-rc.1；版本與 docs 引用 同期 |
| 本条目 | docs(MAINTENANCE): 0.4.0-rc.1 公開 記録 |

## 2026-12-23T17:14:59+09:00

**摘要**：切替 session 又 初回 poll 失敗時 用量環右側 残高文字 欠落 修正

- 根因：session 切替 時 ApiBalanceMeter 再 mount、balance 為 null 開始（旧値 跨 instance 共有無）、右側 約 1–2 秒 只 百分比 表示；初回 mount poll 失敗時 旧実装 無音 return、15 分後 下次 poll 待機。
- 修正：`lib/client.js` module-level 直近成功残高 cache（1 時間 TTL）state 初期化 使用、成功経路 `rememberBalance` 統一；mount poll 失敗 3s/10s/30s 短退避 再試行、unmount 時 timer 解除。
- 判準：`npm test` 121 項 全通過（`test/balance-cache.test.mjs` 新設）；WCAG 監査 95 状態 0 違反 0 目標尺寸失敗（`scripts/wcag-audit.mjs` session 選択 未選択 session fallback 追加、報告更新）；実機確認：session 復帰 230ms 以内 `56% - ¥344.06` 表示；初回 query 500 模擬後 3015ms 再試行成功。

| 提交 | 説明 |
|------|------|
| `e7a64c9` | fix(client): 残高 cache 與 初回 poll 再試行 切替 session 後 残高文字 保持 |
| 本条 | docs(MAINTENANCE): 残高文字 cache 與 poll 再試行 記録 |

## 2026-12-23T13:35:00+09:00

**摘要**：0.3.0-rc.4.3 公開（plugin index install、汎用 prompt、Vulkan 検証 収尾）

- 変更：`91bd116` DSH plugin index install 文書 追加；`c7b325a` Breeze 無時 文案 整理、三語言 汎用 agent prompt 與 `docs/AGENT_PROMPT.md` 追加、Vulkan container 検証 記録；版 與 四語言 docs `0.3.0-rc.4.3` 同期。
- 判据：`npm test` 117 項全過；WCAG 95 状態 0 違反；`npm pack` / `publish --dry-run` / 既定 install 通過；GPU Vulkan0（Debian sid container）與 CPU fallback（Debian 12 container）検証済；#2/#3 close 済。

| 提交 | 説明 |
|------|------|
| `722148c` | chore(release): 0.3.0-rc.4.3 |
| 本条 | docs(MAINTENANCE): 0.3.0-rc.4.3 公開 記録 |

## 2026-12-23T11:30:00+09:00

**摘要**：issue 2/3 収尾——Breeze 無時文案 整理、汎用 agent prompt、Vulkan container 検証

- issue 2：`apiErr.modelDisabled` 三語言 `DSH_VOICE_MODEL_STATE` 露出 除去；`test/no-breeze-copy.test.mjs` 追加（三語言 環境変数/NixOS 用語 無、失敗案内、browser fallback 語言、非同期 `voice-status`）；Breeze 無 中国語 UI 実測「连不上（unreachable）」表示・禁止語 無・pageerror 無。
- issue 3 汎用 agent prompt 変更：`voice.agentPromptText` 三語言 拡充（既存 service 時 省略、container/WSL Vulkan→CPU 回落 如実 報告、OS 別 自動起動）；独立 [docs/AGENT_PROMPT.md](AGENT_PROMPT.md) 追加、`test/agent-prompt.test.mjs` 設定頁 逐字 同期 検証、README 與 四語言 docs 案内 のみ。
- GPU/Vulkan：Debian sid container（glibc 2.44、Mesa 26.3.2、`/dev/dri` + `/dev/kfd` 透過）公式 v0.1.7 binary + q8_0 model の **Vulkan0** 検証（初回音声 143 ms、MP3 200/18480 bytes）；Debian 12 bookworm 旧 Mesa Strix Halo 非対応（CPU fallback）、宿主 Mesa 亦 glibc 不足 失敗；`docs/breeze-managed-validation.md` 與 README/四語言 docs 更新。
- 検証：`npm test` 117 項全過；WCAG 監査 95 状態 0 違反 / 0 target size 失敗、報告 更新。

| 提交 | 説明 |
|------|------|
| `c7b325a` | fix(voice): 汎用 agent prompt、Breeze 無時 文案 整理、Vulkan 検証 記録 |
| 本条 | docs(MAINTENANCE): issue 2/3 収尾 與 Vulkan 検証 記録 |

## 2026-12-23T10:20:00+09:00

**摘要**：修正 音声 status 與 文言——削除「后端没量到」、NixOS 表現 中立化、G41 声線 除去

- status：健康 且 backend log 未取得 時 「正常」 のみ 表示（三語言 同期）、「（后端没量到）」 括弧 廃止、正常色 使用。
- NixOS 表現 中立化：docs NixKits module 同 `config.json` 生成 だけ（Breeze service 管理者 NixKits）記載、非 NixOS 同 schema 手写 可。
- 「使用默认音色（NixOS）」 NixOS 削除、clone 説明 Nix store 削除、agent prompt 説明 與 手順 5 NixOS 固有 表現 削除、prompt platform/NixOS 非表示 不（管理有効・宣言設定 時 のみ 非表示）、NixOS 管理 hint 與 breeze-runtime error 文 更新。
- G41：挨拶 hint「本地 G41 声線」削除、現在音色 設定済 default 音色 id（私有 local 内容）表示 不。README/四語言 docs/AGENTS/index comment/test fixture g41 全削除。
- 検証：実 panel 中国語 model 頁「正常」括弧無、音色頁「当前音色：默认」「使用默认音色」、clone 説明「不会写入项目或仓库」、G41/NixOS/Nix store 無；`npm test` 111 項全過（test/description-neutrality.test.mjs 4 項追加）；WCAG 監査 95 状態 0 違反 / 0 target size 失敗、報告 更新済。

| 提交 | 説明 |
|------|------|
| `93b513d` | fix(copy): 未計測括弧削除、NixOS 表現 中立化、G41 声線 除去 |
| 本条 | docs(MAINTENANCE): 文言 中立化 與 WCAG 報告 更新 記録 |

## 2026-12-23T09:52:00+09:00

**摘要**：session 切替後 使用量 ring 消失 修正——配置 自己修復、composer scope 限定、native ring fallback

- 構造的根因：ring button React node composer dock 移動 原生 ContextMeter 置換。旧 logic 弱點 3：① `findOriginalMeterRoot()` 全 document `querySelector`、多 composer/過渡期 別 ring 可能；② 原生 ring 找到時 才 `MutationObserver` 設置、session 切替時 ring 未 mount/置換中 配置 放棄、再試行 無；③ CSS 原生 ring/trigger 無条件 非表示、替代 button DOM 不在（null 返却・slot 未描画・node 消失）時 位置 空。refresh 再 mount/再配置 所以「refresh 回復」。
- 修正：検索 現在 composer（`[data-conversation-region="composer"]` / `conversation.composer.bar`）限定；anchor 探索前 composer subtree 観察；1 秒 fallback 再試行；同 composer `[data-dsh-api-balance]` 存在時 のみ composer scope CSS 原生 ring/trigger 隠、無 時 native ring fallback 残。
- 検証（実 DSH session + 競合注入）：① mount 時 ring 不在 模擬（querySelector ring/dialog selector null）——旧 code button slot 残、新 code observer/timer composer dock 自己修復（`inDock=true, inSlot=false`）；② body 先頭 偽 `.JObwrW_root` 誘餌 置 時 も button 現在 composer 実 ring 直後 配置；③ 替代 button data 属性 外 時 native ring computed display `none` → `flex` 復帰；④ `npm test` 107 項全過（test/meter-placement.test.mjs 3 項追加）；WCAG 監査 95 状態 0 違反 / 0 target size 失敗（報告更新）。

| 提交 | 説明 |
|------|------|
| `dde5fed` | fix(client): session 切替後 ring 配置 自己修復 與 native ring 検索 scope 限定 |
| 本条 | docs(MAINTENANCE): session 切替 ring 消失 修正 與 WCAG 報告 更新 記録 |

## 2026-12-23T08:56:00+09:00

**摘要**：Interface 設定 可用/棄用 分割、button 固定高 與 overflow 折返、Developer「診断」→「音声」改称

- Interface 設定 内 tab「利用可能 / 非推奨」追加：利用可 5 項目 残、下部 stats bar 與 質問 dialog 全頁 scroll ～ 非推奨 移動、停止中 説明 保留。
- Panel button 24px 固定高 統一（box-sizing、line-height 18、上下 2px padding、white-space nowrap、overflow hidden、text-overflow ellipsis）、長訳文 與 狭 panel 対策。
- Developer mode 内 tab「診断」→「音声」改称（English: Debug→Voice）、設定「音声」tab 同名。
- 検証：実 DSH session（日本語 UI）Interface 内 tab「利用可能 / 非推奨」、非推奨 view 旧設定 2 項目 のみ；panel 内 11 button 実測高 全部 24px（non24=0）；Developer mode 解除後 内 tab「音声 / 界面」；`npm test` 104 項全過（3 項追加）；WCAG 監査 95 状態 0 違反 / 0 target size 失敗、報告 更新済。

| 提交 | 説明 |
|------|------|
| `6d27468` | feat(ui): Interface 設定 利用可能/非推奨 tab、固定高 button、Developer 診断→音声 |
| 本条 | docs(MAINTENANCE): UI tab/button 変更 與 WCAG 報告 更新 記録 |

## 2026-12-23T08:30:00+09:00

**摘要**：DSH 0.3 assistant 操作 bar 構造変更 起因 朗読 button 消失 修正

- 根因：DSH 0.3 copy・feedback slot・branch・usage pill を slot wrapper 内 移動、操作 bar 直接子 button 4 個 → 2 個 減少。旧 `findActionBars` message bar「直接子 button ≥ 3」要求、全 assistant message 除外、朗読 button 全消失。
- 修正：`[data-clock="end"]` 與 `[data-slot="conversation.chat.assistant-actions"]` 認識、`[data-turn-tail]` 内 且 code block 外 限定；user bar（`data-clock="start"`）選択 不。
- 検証：実 session assistant 操作 bar 朗読 button 再表示（可視、copy/feedback/branch 隣、order=-1）；click 時 stop icon 切替、pageerror 無；`npm test` 101 項全過（静的 regression test 追加）；WCAG 監査 95 状態 0 違反/0 target size 失敗（報告 更新）。

| 提交 | 説明 |
|------|------|
| `0acd5b7` | fix(speech): DSH 0.3 assistant 操作 bar slot 構造 対応、朗読 button 復旧 |
| 本条 | docs(MAINTENANCE): 朗読 button 修正 與 WCAG 報告 更新 記録 |

## 2026-12-23T06:55:00+09:00

**摘要**：概要 作者 狐莉和小爪 変更、無障礙声明 追加、三語 screenshot 更新

- 作者（`package.json.author`、概要頁、LICENSE）`狐莉和小爪` 変更；概要「無障礙声明」節 追加（目標 與 未監査 注記）；README 與 四語 docs 無障礙声明 章 追加；NixKits plugin docs 與 索引 作者 同期。
- `about-zh/en/ja.png` 再撮影（mock 作者・debug data）；`npm test` 95 項全過。

| 提交 | 説明 |
|------|------|
| `bb7f077` | feat(about): 作者 狐莉和小爪 変更、無障礙声明 追加 |
| `6e4cf5d` | docs: 作者 與 無障礙声明 含 概要 screenshot 更新 |

## 2026-12-23T06:30:00+09:00

**摘要**：概要頁 簡素化 與 三語 screenshot 更新

- 概要頁 重複「用量環 概要」標題・package 名・説明・homepage（repo 同一）削除；license `MITNC-1.0` 表示；保留 版（連打可）・作者・repo・license・DSH 互換・設定 file・開発者 状態・更新 button。
- 四語 docs/README/AGENTS 同期；headless `about-zh/en/ja.png` 再撮影（mock data・単色背景）；`npm test` 94 項全過。

| 提交 | 説明 |
|------|------|
| `73a1216` | fix(settings): 概要頁 簡素化（重複 title/package/説明/homepage 削除） |
| `d1c7dd9` | docs: 簡素化後 概要 screenshot 更新 |

## 2026-12-23T05:45:00+09:00

**摘要**：概要 標籤、Android 式 開発者 mode、界面 debug、文書 icon 與 三語 screenshot

- 設定 追加「概要」標籤（package、版、作者、説明、homepage、repo、license、DSH 互換、設定 file、開発者 状態）。版本号 2 秒内 7 回 click、隠 開発者 標籤 解放。
- 音声「診断」子標籤 開発者 menu 移転：診断（注入探針 一時停止、debug 情報 export、開発者 option reset）與 界面（ピーク/オフピーク 強制、残高/使用量 有効・無効 強制 與 debug 数値、界面 debug 情報 與 HUD、脱敏 browser login scan report）。何れ 開発者 option 有効時、設定 button「開発者モード」表示。
- 強制無効：設定 `devMode: false`（NixKits `services.dsh-voice.devMode = false`）或 `DSH_API_BALANCE_DEV_MODE=0`；無効時 開発者 標籤 非表示、版本号 連打 只 無効 旨 表示。追加 `/api/api-balance/debug`（版/設定/脱敏 scan、token 不含）。
- 文書：README 與 四語 docs 上部 plugin icon 表示、zh/en/ja 界面 screenshot（panel/voice/about、計 9 枚、headless 実測）追加。README/AGENTS/docs 概要/開発者 mode 與 設定 schema 追記。辞書 421 key。
- 検証：新規 `test/about-developer.test.mjs`；`npm test` 94 項全過；headless 概要・7 連打・強制 peak/有効無効/debug 数値/HUD・button 表示・設定強制無効 與 hint 確認；debug 探針 版・devMode 強制無効・脱敏 確認；`npm pack` 31 file 1.2 MB。

| 提交 | 説明 |
|------|------|
| `99d17b9` | feat(settings): 概要 標籤、Android 式 開発者 mode 與 界面 debug |
| `f27a718` | docs: plugin icon、三語 screenshot、概要/開発者 mode 文書 |

## 2026-12-23T04:52:00+09:00

**摘要**：README・四語 docs 上部 Awesome DSH Plugin 與 npm 版 badge 追加

- awesome-dsh-plugin README 公式 Badge 段 `https://awesome-dsh-plugin.com/badge.svg` 與 npm 版 badge（現在 0.3.0-rc.4）追加。downloads badge npm 統計 未整備 package not found/too new 表示 為 見送。docs 只、`npm test` 91 項全過。

| 提交 | 説明 |
|------|------|
| `6183510` | docs(readme): Awesome DSH Plugin 與 npm 版 badge 追加 |

## 2026-12-23T04:45:00+09:00

**摘要**：user config 目录 voice 設定 file 互換層 與 agent 設定 prompt

- 追加 `~/.config/dsh-api-balance/config.json`（`XDG_CONFIG_HOME` / `DSH_API_BALANCE_CONFIG` 上書き）読取：`source` + `voice.{endpoint,id,instruction,service,modelState,defaultModel,modelDirs}`；優先順位 env > file > default；外部 mode 判定 設定 file 項目 與 `source: "nixos"` 含；`speech` `instructions` file 設定 対応。
- 外部/NixOS mode：model 頁 現在 model 読取表示・service 状態・朗読・clone 音色 のみ；model 切替 control 只 plugin 管理 mode 表示。
- 三語 agent 設定 prompt（schema/検証/license 注意）追加：管理 Breeze 無効・NixOS 宣言設定 非・platform 非 Linux 或 非 NixOS 時 model 頁 copy 可能 prompt 表示（`voice.agentPrompt*`、辞書 361 key）。
- 検証：新規 `test/voice-config-file.test.mjs`（設定読取/不正 JSON/path 優先順位 + static 制約）；`npm test` 91 項全過；統合 probe file 項目・declarative marker・env 上書き・instruction 転送 確認。NixKits 宣言生成 次 commit。

| 提交 | 説明 |
|------|------|
| `149c4e4` | feat(voice): 設定 file 互換層 + agent 設定 prompt |

## 2026-12-23T04:05:00+09:00

**摘要**：次版 0.3.0-rc.4.1 準備（peerDependencies、Breeze 不到 hint）

- `@deepseek-ai/dsh-credentials` `dependencies` → `peerDependencies ^0.3.0-rc.4` + `devDependencies 0.3.0-rc.4` 移行（DSH 公式 共有 instance 規約）；lock engines `^0.3.0-rc.4` 同期；release-metadata test peer/dev/files 検査。
- 朗読 `breeze-unreachable` 時 toast 操作可能 hint 変更（本地 Breeze install 或 browser fallback 有効化）；三語 `speech.breezeUnreachableHint` 追加（355 key）。
- 版 `0.3.0-rc.4.1`（現行 DSH 0.3.0-rc.4 向 修正版）更新；README/AGENTS/四語 docs 版・install command・release 分岐/tag 参照 同期。
- 検証：`npm test` 89 項全過；隔離 DSH_HOME ローカル tarball pnpm 導入成功、`--dump-config` plugin layer 確認（pnpm peer 欠如 警告、DSH profile 宿主提供 想定内）；`npm pack` 22 file 327.1 kB。
- 未了：npm/GitHub Release 未発行（判断後 2FA 実施）；発行後 NixKits 安定版 wrapper npm 0.3.0-rc.4.1 更新。

| 提交 | 説明 |
|------|------|
| `ab4b2c9` | fix(release): 次版 0.3.0-rc.4.1 準備 |

## 2026-12-23T00:15:00+09:00

**摘要**：管理下 Breeze 子 process 起動失敗 即時 上報

- `breeze-runtime.js` `spawnError` 追加、`waitHealthy` 先頭 確認；実行不可/不存在 binary 120 秒 health 待 不、即 `managedStartFailed` 失敗；回帰 test 追加。
- 検証：`npm test` 89 項全過；bad binary 起動 <300ms 失敗。

| 提交 | 説明 |
|------|------|
| `00b7b61` | fix(breeze): 管理子 process 起動失敗 即時化 |

## 2026-12-22T23:58:00+09:00

**摘要**：本地 Breeze runtime 插件托管（Linux x64）與 無 service fallback 改善

- 追加 `lib/breeze-runtime.js`：公式 v0.1.7 linux-x64-vulkan runtime（72,505,162 byte）download・検証・展開、子 process 管理（loopback port 自動退避、health check、backend log 解析、pid 引継、再起動上限、終了時清理）；`linux/x64` のみ、glibc ≥ 2.35、AVX2、NixOS 既定 管理 mode 拒否（NixKits `services.dsh-voice` 案内）。
- host：`/voice-config` `managedAction` install/start/stop/restart 與 `acceptLicense` 追加；管理 model 切替 子 process 再起動 + rollback；`/voice-status` 非同期 journalctl 與 `DSH_VOICE_SERVICE` 使用、管理 mode 子 log 読取；`DSH_VOICE_ID` 未設定時 `voice` 省略 voice design（`DSH_VOICE_INSTRUCTION` 対応）；`DSH_BREEZE_DATA_DIR` / `DSH_BREEZE_BINARY` 上級上書き。
- client：設定 → 音声 → model「本地 Breeze（plugin 托管）」panel（download/有効化、license 同意、起動/無効化/再起動、状態 與 endpoint）；既定 model 表記 中立化；browser fallback 語言 page 語言 追従；`/voice-status` 自動更新。
- 四語 docs 與 AGENTS 管理 install、platform/license/security 境界 追記；`test/managed-breeze.test.mjs` 追加（platform 判定 + 偽 server lifecycle + static 断言）。
- 検証：`npm test` 88 項全過；偽 Breeze 統合 probe（start 202→running、speech 200 voice 無、model default 切替 pid 変更、stop 200 enabled=false pid=null、install 202→running）；実 72.5 MB download/検証/展開 成功；**実際 非 NixOS 実機 UI/GPU 通し実行 未実施**。

| 提交 | 説明 |
|------|------|
| `e8a85a1` | feat(breeze): 本地 Breeze runtime 插件托管（Linux x64）+ fallback 改善 |

## 2026-12-22T23:25:00+09:00

**摘要**：用量環 0.3.0-rc.4 發布準備（DSH 元数据/図標、docs 整合、AGENTS 導入指南）

- 版 DSH `0.3.0-rc.4` 整合、`engines.dsh ^0.3.0-rc.4`；追加 `locale/en.json` / `zh.json` / `ja.json`（標題「用量環」）與峰/谷 gradient 用量環図標 `icon.svg` + `assets/icon-180.png`；exports/files locale、icon、docs、assets 追加
- 四語 README/docs：「npm 未提供」注記 削除、導入 npm / GitHub 源码 / NixKits 三経路 変更、帰档済 音声 pack/TTS 旧節 削除、現行音声 與 文案数（315）反映；`AGENTS.md` 智能体導入指南 追加
- `test/release-metadata.test.mjs` 追加；`npm test` 85 項全過；`npm pack --dry-run` 303.4 kB（21 file）

| 提交 | 説明 |
|------|------|
| `87fbc87` | chore(release): 用量環 0.3.0-rc.4 發布準備 |

## 2026-12-22T21:12:00+09:00

**摘要**：0.1.76——英日 内側音色標籤 改名、外層音声標籤 重複 回避

- 実画面 日本語 UI 外層「音声」與内側「音声」重複；en Voice → Voice/Clone、ja 音声 → 音色（panel title 一致）；npm test 84 項全過

| 提交 | 説明 |
|------|------|
| `906da18` | fix(i18n): 内側音色標籤 重複 修正 |

## 2026-12-22T21:05:00+09:00

**摘要**：0.1.75——serverErrorText 頂層 code 與 tr 遮蔽 修復

- 真機検証 2 件 発見：clone error 応答 top-level code 有、serverErrorText reason/details のみ 読；textOf 表格行 callback 引数 tr が module 翻訳関数 遮蔽、外側 catch 原始 textContent 返却。修復 + 回帰 assertion 追加；npm test 84 項全過

| 提交 | 説明 |
|------|------|
| `f7d0e17` | fix(i18n): 頂層 code 読取・tr 遮蔽回避 |

## 2026-12-22T20:55:00+09:00

**摘要**：0.1.74——client 硬编码 整理 + server error 三言語 mapping

- client：音声 service 状態/component 数/候補無効/menu export i18n；朗読 button aria-label tr("speech.btnLabel")、識別 與 一時停止掃除 data-tts-speak/data-tts-btn；toast/error/コード・表 朗読文 現言語；NOISE/使用量/日付/menu regex 英日 keyword 追加
- server：voice-config/voice-clone/model DL・切替/残高・使用量 error code/reason + params；serverErrorText apiErr.<code> 解決、未知 原文 fallback；各言語 315 key、placeholder 一致；npm test 84 項全過（test/localization.test.mjs 追加）

| 提交 | 説明 |
|------|------|
| `3590327` | i18n: client 硬编码整理 + server error 三言語化 |

## 2026-12-22T20:25:00+09:00

**摘要**：0.1.73——音声設定 4 子標籤 分割（model/音声/朗読/診断）

- `VoiceSettingsModal` 追加 `voiceTab` 標籤欄（tablist/aria-selected）；service 状態+model、clone/default 音声、自動朗読/速度/fallback、一時停止/debug export 各標籤 配置；`BreezeVoiceSection` section 別 描画；三言語 docs/key 同期；npm test 80 項全過

| 提交 | 説明 |
|------|------|
| `b0dbf9a` | feat(ui): 音声設定 4 子標籤 分割 |

## 2026-12-22T20:10:00+09:00

**摘要**：0.1.72——可視音声設定 残 硬编码 中国語 三言語化

- 自動朗読/速度/fallback/診断/export t("voice.*") 置換；各言語 20 key 追加；可視音声設定 非 comment 中国語行=0；npm test 80 項全過

| 提交 | 説明 |
|------|------|
| `7e69a84` | i18n(voice): 可視音声設定 残 硬编码 中国語 三言語化 |
| `09caa4b` | release: 0.1.72（音声設定 三言語化） |

## 2026-12-22T19:12:00+09:00

**摘要**：fix(ui): 現在 model label 有効 公式量化 variant 表示

- 実画面 q4_k-dd2 選択後 server 切替済 設定頁 仍「default」表示；activeModelLabel 補 variant 分岐、activeVariantId/activeLabel 表示；npm test 80 項全過

| 提交 | 説明 |
|------|------|
| `6c1a9d6` | fix(ui): 現在 model label 有効 公式量化 variant 表示 |

## 2026-12-22T18:55:00+09:00

**摘要**：監査 P1 修復 + 0.1.71 版/依存/test/docs 整合

- `/tts` IPv4-mapped IPv6 遮断 與 重定向 禁止；browser scan 拡 userToken 精确候補 のみ 外送、true 検証 のみ 保存；tts-debug 会話本文 既定 mask；zip 解凍 上限 付；失敗理由 成功時 消去；接続 実際 可動 手動 paste flow 変更
- 版 0.1.71、`dsh-credentials` host 0.3.0-rc.4 整合；`npm test` 與 GitHub Actions 追加；四語 docs 現行音声 UI/帰档旧入口 同期；80 test 全過

| 提交 | 説明 |
|------|------|
| `06b09c9` | fix(audit): SSRF/候補外送/debug log/zip 上限/失敗理由 |
| `d9e2360` | chore: 0.1.71 / 依存 0.3.0-rc.4 / npm test + CI；docs |

## 2026-12-22T18:20:00+09:00

**摘要**：fix(voice): 公式 model .part download 中断再開 対応

- DSH 再起動 .part 残留 実測；先頭 保持 sha256 計算、HTTP Range 残 bytes 続得；完全 検証失敗 .part のみ削除
- 判据：`node test/breeze-voice.test.mjs` 過；再開実測 配備後 記録

| 提交 | 説明 |
|------|------|
| `5801f08` | fix(voice): 公式 model .part download 中断再開 対応 |

## 2026-12-22T18:04:24+09:00

**摘要**：feat(voice): model 選択 公式量化 variant 预设、按需 download 検証

- 自訂 path 入力 削除：dropdown Breeze-TTS-2 公式 7 量化 variant 表示、URL/大小/sha256 内蔵；初回選択時 `~/.local/share/breeze-tts/models/` へ 後台 download、検証後 状態 file 書 breeze-tts 再起動、失敗時 rollback 與 `.part` 削除
- `GET /voice-config` install 進捗 返、設定頁 download 率/再起動中 表示；四語 docs 同期；12 test suite 全過

| 提交 | 説明 |
|------|------|
| `19cdad8` | feat(voice): 公式量化 variant 预设選択、按需 download 検証 |

## 2026-12-22T17:33:06+09:00

**摘要**：feat(voice): Breeze 自訂 model/克隆音色、長文朗読 不完全 修復

- `/voice-config`（default/自訂 .gguf model、default/克隆音色）與 `/voice-clone`（WAV + 逐字文本）追加；model 切替 状態 file 書 user 級 breeze-tts 再起動、失敗時 自動 rollback；克隆素材 `$DSH_HOME`（0600）のみ保存
- 朗読 DSH 0.3 `turn-tail` / `data-chat-group-part="response"` 経由 現 turn 全 response 取得、500/180/400 字 與 2000 字 打切 撤去；autoRead 対象誤用 與 未定義 `toSpeak` 修復
- 陳腐化 test 3 件 修復、`test/breeze-voice.test.mjs` 追加；12 套 test 全過

| 提交 | 説明 |
|------|------|
| `62bdf88` | feat(voice): Breeze 自訂 model/克隆音色、長文朗読 不完全 修復 |
| `4ce297c` | docs: Breeze model 切替 與 克隆音色 記録（四語） |

## 2026-12-22T14:13:35+09:00

**摘要**：fix(server): query 路 宣言 requestBody、DSH 0.3 下 残高/用量 照会 復旧

- DSH 0.3 exact Fetch 路 要求 `requestBody`；未宣言時 `requestBodyMode` undefined 返却、HTTP 橋 請求体 不缓冲、`request.json()` 失敗、残高照会 固定 400、客户端「前回 request 失敗」表示 状態頁 切替
- `requestBody: "buffered"` 追加；`test/query-route.test.mjs` 新設

| 提交 | 説明 |
|------|------|
| `2f16e82` | fix(server): /api/api-balance/query 路 requestBody: buffered 宣言 |

## 2026-12-21T17:54:54+09:00

**摘要**：fix(client): 疑問 window scroll 停用設定行 保持；事件一覧 横向手勢 Pager 返却

- 設定界面 下部統計条 同様 停用様式 以「疑問 window 整頁 scroll」置灰行 復活、官方折畳内容方案 更優 説明；三言語文案 同期
- 状態頁 事件一覧 scroll 容器 補 `touch-action: pan-y`、横向手勢 瀏覽器 収走 不；拖动閾値 8→6px

| 提交 | 説明 |
|------|------|
| `fdcc997` | fix(client): 疑問 window scroll 停用設定行 保持；事件一覧 横向手勢 Pager 返却 |
| `952844b` | docs: 復活 疑問 window 整頁 scroll 停用入口（四語） |

## 2026-12-21T15:55:52+09:00

**摘要**：fix(client): 面板/分頁幅 追従現内容自適応、削除疑問窓口整頁滚動

- 面板幅與高 改由内容包裹層 `max-content` + 可用空間実測駆動（ResizeObserver / `offsetWidth`）、tab・page・設定切替時 自動伸縮
- Pager 改為 當前頁占文書流、他頁 絶対定位且隠、幅 只依賴當前頁；切頁 220ms slide 與高度遷移 保持
- 削除疑問窓口整頁滚動 設定・様式・多言語文案及残存参照（官方折畳内容 UI 代替）
- 修 `settingsButtonRef` hook 在 `context` 提前返回後 導致 React #300（圧力投影出現/消失時 円圈消失）；数値行 折行可、裁切不

| 提交 | 説明 |
|------|------|
| `01f2e4b` | fix(client): 削除「疑問窓口整頁滚動」；廃棄測量論理改全 CSS 自適応 |
| `a4ae23d` | fix(client): 面板與分頁 追従現内容自適応幅；補 hook 順序修正 |
| `c9cfdc0` | docs: 同期削除疑問窓口滚動説明並更新面板自適応幅描述（四語） |

## 2026-11-07T19:51:09+09:00

**摘要**：feat: 第三頁 服務状態 + 円環表示 + 日本語; fix: 移動端 把手 與 TTS 語言

- **円環表示**：百分率 後 帳戸残高 併記（`58% - ¥213.60`）。一度「当日消耗」表示、彼女 指摘 残高 可 修正（`balanceInfos[].totalBalance`）。残高 取得 不可 時 百分率 只
- **第三頁「状態」**：`status.deepseek.com` 代理。FlashCat Status Page 故、公開 JSON API 無（`api/v2/*` 全部 404）、CORS header 無、宿主側 二 橋 経由
  - `/status`：RSS → 最近 事件（60 秒 緩存、失敗 也 緩存、壊 上流 連打 避）
  - `/status/components`：`summary/active` 與 `summary/structure` 合成 **樹**（上層 5 服務、会話服務 下 3 子組件）
  - `/status/events`：`change/list` 69 件 offset/limit 頁送
  - 主視図 稼働率 + 30 日帯、第二頁 事件。残高 失敗 時 自動的 此頁
- **移動端 把手**：狭幅 `pI_x6G_frame` 単列 `56px`（`minmax` 含 不）故 `layoutFrame()` 飛越 → 把手 left=0、折畳 状態 読 不、圧列 誤要素 書込。class 接尾辞 `_frame` 依 AppFrame 認識 変更。宿主 側欄 引出入（第一列 常 0）時 **把手 描画 不**
- **書戻 列構造 保持**：折畳 復帰 時 第一列 只 交換、後二列 原様。`56px` 只 書 三列 → 単列（centerCol 714 → 585）
- **日本語**：ja 表 190 件、zh/en 與 鍵一致。同時 旧 負債 二件 修正：zh `balance.accountInfo` 二重定義、en 全欠落
- **TTS 語言**：`speechLang` `zh` 只 `zh-CN` 変換、`en`/`ja` 素通 → 完全 BCP-47 一致 引擎 音声 見 不、中国語 声 落。`en-US`/`ja-JP`/`ko-KR` 追加。挨拶 pool 完全 tag → 主言語 → zh-CN 順 解決
- 判定：鍵一致 190/190/190（欠 0 過 0）、`/status/components` 上層 5 + 子 3、390px 三回 tap 56/0/56、770px 56/714 → 0/770 → 56/714 三列 維持

| 提交 | 説明 |
|------|------|
| `89495e9` | feat(server): 状態 RSS 橋 |
| `b99fe16` | fix(server): 先 逆転義 後 標籤 剥 |
| `16bd095` | feat(client): 第三頁 |
| `ae51ff6` | feat(server): 組件 稼働率 端点 |
| `c455585` | feat(client): 状態 二画面 |
| `85283bb` | feat(server): 組件 端点 樹化 |
| `59e21c2` | feat(client): 会話服務 折畳 可能 |
| `da738a2` | fix(client): 名前 切詰 + 事件 頁送 |
| `53ea136` | feat(client): 末尾 到達 自動読込 |
| `81f18ff` | feat(client): 到底 案内 |
| `a74062c` | feat(i18n): 日本語 本地化 |
| `6dc39c8` | fix(tts): 語言 界面 追従 |

## 2026-10-23T22:38:27+09:00

**摘要**：feat(client): 跳躍 button switch、非全屏 収納、初期画面 button

- 界面設定「会話『前 / 次 質問』button」行 追加（既定 on）。off 時 群 全体 非表示
- 側欄 収納 全屏 與 対等 機能 化：handle 常時 存在、一度押 展開中 280px 與 図標列 56px 0 化。全屏「入時 自動 収納」半分 担
- 「button 出 不 場合 有、session 切替 直」修正：polling ready 無条件 更新——scroll container null 間 `bind` 即 return、初期画面 永久 ready 不
- 実測（headless 770x834、実 click）：会話 開 直後 jumper=true。非全屏 handle=true、cols 280px → 一度押 → 0px、centerLeft 0
- 判据：`turn-jumper` 9/9、`rail-drawer` 17/17、他 6/6、5/5、10/10、4/4、6/6、1/1

| 提交 | 説明 |
|------|------|
| `cae96e9` | feat(client): switch、全屏外 収納、初期画面 button |

## 2026-10-23T12:04:04+09:00

**摘要**：fix(speech): segment 間 先読、読込待 無

- 症状：数字 與「token」等 固定 segment 間隔 長 過
- 原因：毎回 其場 読込——音声 pack segment `new Audio` 後 `play()` 初 download 開始、custom TTS 数字 毎回 HTTP 往復 必要。前 segment 終 後 次 開始、間 空白 発生
- 対策：segment i 再生中 i+1 先読（`prepare(i + 1)`）。pack `preload=auto` `load()`、custom TTS 並行取得 objectURL 再利用。`playAudioElement` 追加、読込済 element 15 秒 保険 付 再生
- 判据：`speech-dedupe` 4/4（先読 断言 追加）、他 6/6、5/5、10/10、16/16、7/7、6/6、1/1
- **聴感 実測 無**：headless 環境 実際 聞 判定 不 可。此処 構造 判据 迄

| 提交 | 説明 |
|------|------|
| `ba6bb07` | fix(speech): segment 間 先読 |

## 2026-10-23T09:52:50+09:00

**摘要**：fix(speech): 音声 二重 重 不

- 症状：日別 / 月別 読上「入」「token」「人民元」各 二回 聞
- 原因：`stopActiveSpeech` 現在 音声 與 `speechSynthesis.cancel` 一回 停止 限定。音声 pack 逐次 await queue、前列 終 前 次 開始 二列 交錯——chart tab 早押 必 発生
- 対策：読上 token `speechToken` 導入、`playParts` 各 segment 前 確認 置換 済 場合 return。日別 / 月別 350ms debounce。`speakHungry` 同 token 使用
- 判据：`speech-dedupe` 3/3（token、debounce、pack 與 tts 排他）、他 6/6、5/5、10/10、16/16、7/7、6/6、1/1

| 提交 | 説明 |
|------|------|
| `f0ccb4e` | fix(speech): 音声 二重 再生 解消 |

## 2026-10-23T09:31:37+09:00

**摘要**：fix(client): 連続 tap 與「scroll 不能」再 点滅 不

- 報告「連続 上 押、何度押 一瞬 光 元 戻 只」二 原因：連続 tap 自動 load 再 触发（複数 batch 一度 引）、書込 scrollTop anchor 戻 場合 旧実装 三 frame 書続 毎回 弾
- 対策：load 中 `busyRef` tap 無視。書込 一 frame 後 再確認、届 不 場合 `stuck` 化 button 無効（「此画面 scroll 不能 — 先 手動 scroll」）。一度 scroll 元 戻。更 跳転 token 最新 試行 有効
- 実測（headless 770x834）：最上部 一度押 rows 2→6。次 tap 後 mode=stuck 該 label、行位置 揺 無
- 判据：`turn-jumper` 7/7、他 6/6、5/5、10/10、16/16、6/6、1/1

| 提交 | 説明 |
|------|------|
| `6e7b0b6` | fix(client): 連続 tap 與 stuck 移動 |

## 2026-10-23T09:19:48+09:00

**摘要**：fix(client): 押下 highlight 円 沿、移動 複数 frame 書込

- 見：mobile 既定 tap highlight 四角、丸 button 角 出。system 層 外（`-webkit-tap-highlight-color:transparent`）、押下状態 自前 描、`overflow:hidden` 円 沿 切取
- 移動 三 frame 書込、毎回 其時点 位置 差分 再計算。通常 会話 届
- **未達 継続**：古 履歴 load 後 届 不——`scrollTop = 2500` 書 2569 返、DSH anchor 処理 program scroll 戻。README 既知 制限「再押」→「手動 上 scroll」修正
- 判据：`turn-jumper` 6/6、他 6/6、5/5、10/10、16/16、6/6、1/1

| 提交 | 説明 |
|------|------|
| `3d4e128` | fix(client): 押下 highlight 與 複数 frame 移動 |

## 2026-10-23T07:58:36+09:00

**摘要**：feat(client): 上矢印 折畳履歴 自動 展開、其間 icon 変化

- 会話 長 時 履歴 page 単位 読込（公式「以前 message load」）、以前「前」移動 不
- 上 移動可能 行 無 且 公式 button 使用可能 時、一度 押、900ms 待 再度 移動（自動 load 一層 限定、attempt 上限 1）
- 上 button 二重山形 変化、label「以前 message load」、data-api-balance-mode="load" 付。load 後 単一山形 戻
- 実測（headless 770x834）：最上部 rows=4、公式 button 有効、上 button load mode 二重山形。一度押 rows 4→6、mode jump 戻
- **未達**：load 後 移動 届 不——新行 rowTops -2687 / -1331（scrollTop = 0 上）位置、仮想 list 負 offset 置 為 表示 移動 不 可。README 既知 制限 記載
- 判据：turn-jumper 6/6、他 6/6、5/5、10/10、16/16、6/6、1/1

| 提交 | 説明 |
|------|------|
| `225a791` | feat(client): 上矢印 折畳履歴 自動 展開 |

## 2026-10-23T07:51:21+09:00

**摘要**：feat(client): 跳躍 button 滞留 2.5 秒、fade 図標列 同 easing 共用

- 滞留 0.9 秒 → 2.5 秒：scroll 停止 瞬間 消、見 不
- fade 200ms → 280ms、`var(--dsh-ab-rail-duration)` / `var(--dsh-ab-rail-ease)` 使用、全屏 図標列 同 非線形 curve 統一（別 数値 持 不）
- 実測（headless、frame 単位 sampling）：`data-visible` 2505ms 迄 維持。fade 1→0.75→0.54→0.37→0.25→0.17→0.11→0.07→0.05→0.03→0.02→0.01→0 約 230ms、速 出 徐 止。computed transition `opacity 0.28s cubic-bezier(0.22, 1, 0.36, 1)`
- 判据：`turn-jumper` 5/5、他 6/6、5/5、10/10、16/16、6/6、1/1

| 提交 | 説明 |
|------|------|
| `214c41d` | feat(client): 滞留 2.5 秒 與 図標列 easing 共用 |

## 2026-10-23T07:37:26+09:00

**摘要**：feat(client): 会話 前質問 / 次質問 丸 button 二 追加

- 公式 右下「最下部 戻」丸 button 上下 二 置換：↑ viewport 上 最近 用戸 message、↓ 下 最近 者。次 無 時 滑 最下部
- scroll 中 fade in、停止 900ms fade out。非線形 easing、減少動效 尊重
- 二 落穴：目標行 `scrollIntoView` 必須（仮想 list 書込 `scrollTop` 旧 offset 戻）、公式 button `button[class*="toBottom"]` 精密 選択（`[class*="toBottom"]` `toBottomSlot` 先 拾）
- 実測（headless 770x834、実 mouse 操作）：静止 非表示、scroll 表示、900ms 自動 非表示。↑↓ 共 目標行 viewport 上端 整
- 判据：`turn-jumper` 5/5、他 6/6、5/5、10/10、16/16、6/6、1/1

| 提交 | 説明 |
|------|------|
| `f488031` | feat(client): 前 / 次 質問 button |

## 2026-10-21T12:28:43+09:00

**摘要**：docs: 全屏側欄 条項 緩動・余白・keyboard 補足

- 該条項 以前「隠・引出」迄 記述、最近 三輪 確定 三件 欠：280ms 非線形 easing（速 出 徐 止。減少動效 時 動 不）、隠 時 左余白 自動 補正、手機 keyboard 表示 伴 本文 高 追従
- 用語 整：本文 指 56px 図標列、280px session list 非——以前 此処 取違 有
- 判据：四言語 `###` 見出 数 一致（各 9）、pcn 仮名 残留 無

| 提交 | 説明 |
|------|------|
| `bd6adbd` | docs(README): 全屏側欄 条項 緩動・余白・keyboard 補足 |

## 2026-10-21T12:26:40+09:00

**摘要**：feat(client): 図標列 表示・非表示 非線形 easing

- 280ms、`cubic-bezier(0.22, 1, 0.36, 1)`（速 出 徐 止）。padding 補償 同時 遷移、内容 飛 不
- transition 属性 插件 列幅 書換 360ms 間 限定 付、且 **frame 自身** 付——子孫 selector（空白 有）一致 不、実測 踏。公式 `[data-animating]`／drag 時 別規則 有、付 放 時 drag 粘
- `prefers-reduced-motion: reduce` 時 全体 無効
- frame 単位 実測（headless 770x834）：表示 0→14→26→35→42→46→50→52→53→56、収納 56→42→30→21→14→10→6→4→2→0
- 判据：`rail-drawer` 16/16、他 6/6、5/5、10/10、6/6、1/1

| 提交 | 説明 |
|------|------|
| `980201d` | feat(client): 図標列 非線形 easing |

## 2026-10-21T12:12:30+09:00

**摘要**：fix(client): 全屏 図標列 隠 後、左右 余白 揃

- 症状：図標列 圧縮 後、内容 左 10px・右 17px、左詰 見
- 原因：公式 折畳 layout「左列 0 幅」想定 無——右側 scrollbar 分 與 container 内余白 残、左側 何 残 不
- 改法：圧縮時 内容列 自身 左右余白 測定、差 `--dsh-ab-gutter` 書、折畳状態 `centerCol{padding-left}` 左 補。非表示 解除 時 変数 外。scrollbar 幅 固定 不——差 中 自然 含
- 実測（headless 770x834）：composer 列 10/17 → **13/13**、row 29/33
- 判据：`rail-drawer` 15/15、他 6/6、5/5、10/10、6/6、1/1

| 提交 | 説明 |
|------|------|
| `b65fcae` | fix(client): 図標列 隠 後 左右余白 揃 |

## 2026-10-21T11:31:42+09:00

**摘要**：fix(client): 把手 図標列 只管、session list 展開 不

- 目標 修正：隠・引出 対象 左 56px 図標列（公式 折畳状態）、280px session panel 非。以前 `layout.toggleSidebar()` 一 click 一覧全体 展開
- 把手「先頭列 0px 圧縮」覆蓋 只 切替：非表示 ⟷ 公式 56px 図標列。隠 可能 公式 折畳状態 時 限定、一覧 280px 展開 時 圧縮 不
- 一覧 280px 時、先 図標列 折畳 後 隠
- 実測（headless 770x834 手機視口）：全屏 列 0px / centerLeft 0 → 把手 押 56px / centerLeft 56（図標列 出現）→ 再押 0
- 判据：`rail-drawer` 14/14、他 6/6、5/5、10/10、6/6、1/1

| 提交 | 説明 |
|------|------|
| `6ba8f5b` | fix(client): 把手 図標列 只管 |

## 2026-10-21T10:48:40+09:00

**摘要**：fix(client): drawer 常駐 overlay 搭載、全屏時 keyboard 追従

- 手機窄幅 viewport 再現：session header utilities slot 不描画、drawer 未 mount——全屏 把手 完全不現（headless 770x834 `handle: null`）
- AppFrame 常駐 slot `shell.overlay` 搭載変更、把手 現 page 非依存
- `requestFullscreen` 後 layout viewport keyboard 縮 不、内容 隠。全屏中 `visualViewport.height` 根高固定、解除時 撤去
- 同再現 公式「Collapse sidebar」正常（280→0）、該報告 再現 不、端末側 旧 bundle 推測
- 実測：全屏 後 把手 出現、`centerLeft` 56→0、根高 834px；把手 押 0→280；公式 折畳 280→0；keyboard 模擬（834→534）根高 追従
- 判据：`rail-drawer` 13/13、他 6/6、5/5、10/10、6/6、1/1

| 提交 | 説明 |
|------|------|
| `af105f7` | fix(client): 常駐 overlay 化 與 visualViewport 追従 |

## 2026-10-21T08:52:38+09:00

**摘要**：fix(client): 格子列 解析 與 全屏解除時 復元 修正（headless 実測 通過）

- 実測手段：headless chromium 153 + CDP 本機 GUI 接続、Fetch 插件 bundle 工作区新版 差替、実際「他操作 → 全屏切替」経路 操作
- 錯誤一：`split(/\s+/)` 格子列数 計上——`minmax(400px, 1fr)` 内部 空白 持、三列 五分割、`layoutFrame()` 常 null、drawer 存在 同等 無
- 錯誤二：unmount 後始末 内聯列 snapshot 書戻、React 直後 書 展開状態 折畳値 上書
- 改法：frame「内聯列 `minmax(` 含 且 先頭列 pixel 値」特定；先頭列 圧縮 該一値 正規表現 置換；復元 常駐 `fullscreenchange` 移行、「全屏入前 展開 有無」判断、viewport 1024 以上 復帰 待 後 toggle
- 実測：全屏入 `centerLeft` 280→0、把手 `aria-expanded=false`；把手 0→280、`true`；再押 0；全屏解除 280 復帰
- 判据：`rail-drawer` 11/11、他 6/6、5/5、10/10、6/6、1/1；**実機 広画面 全屏 未確認**（headless 全屏時 viewport 800、窄幅 branch 通過）

| 提交 | 説明 |
|------|------|
| `5a3f3c3` | fix(client): 列解析 與 復元 修正 —— headless 実測済 |

## 2026-10-21T08:35:11+09:00

**摘要**：fix(client): 全屏側欄 drawer「只写不刪」化、官方折畳標記 追従

- 症状（実測 screenshot）：把手 押 時 先 会話 list 展開、再押 也 収納 不能、把手 icon 側欄 実状態 相反
- 錯誤一：`getComputedStyle().gridTemplateColumns` 基数 使用——折畳 animation 進行中 中間値 読取、内聯 `!important` 書戻 等 於 animation 固定
- 錯誤二：`removeProperty("grid-template-columns")` 覆蓋 收回——該 declaration React 管理、削除後 React「値 不変」判断 再書 不、列幅 auto 退行
- 改法：frame 定位「唯一 内聯 三列 `grid-template-columns` 持 div」変更（`[data-sidebar-collapsed]` 折畳時 限定 存在）；折畳状態 `MutationObserver` 該属性 追従；折畳時 第一列 只 `0px` 圧縮、展開時 記録 官方値 書戻
- 判据：`rail-drawer` 10/10（三 反証 含：旧 selector 定位・computed 列幅 読取・`removeProperty`）、他 suite 6/6、5/5、10/10、6/6、1/1 全通過；**画面 観感 與 窄幅 branch 未実測（本機 browser 控制 無）**

| 提交 | 説明 |
|------|------|
| `20d54cd` | fix(client): 全屏側欄 drawer 只写不刪 化、官方折畳標記 追従 |

## 2026-10-21T08:11:13+09:00

**摘要**：feat(client): 全屏側欄 公式折畳 変更 + 第 1 列 丈 0 化

- 公式能力 発見：`dsh-client-ui-layout` `layout.toggleSidebar()` 提供、frame `data-sidebar-collapsed` 付、折畳幅 `collapsedWidth = data-windows-titlebar ? 0 : 56`（此 即「占位条」）
- 折畳 公式 API 経由（inject `layout` 追加）；折畳後 第 1 列 `0px`、第 2 列 `minmax(0,1fr)`、**他列 原様**（全部 1fr 化 前回 layout 破壊 原因）
- 上書 `!important` inline、終了時 `removeProperty`；自 折畳 場合 丈 戻
- 前 2 版 残骸 削除：fixed overlay CSS、rail marker、`RAIL_MOTION_MS`、drag/遅延非表示
- 判据：`rail-drawer` 8/8、他 suite 通過；**狭幅 branch 未実測**

| 提交 | 説明 |
|------|------|
| `f925ce1` | feat(client): 公式折畳 + 第 1 列 0 化 |

## 2026-10-21T08:03:33+09:00

**摘要**：revert(client): grid 列潰 撤回 —— session page layout 破壊

- 症状：内容 viewport 左外 溢出 裁切、rail 内容 覆（screenshot 確認）。前版「親第 1 列 0px」原因
- 原因：`grid-template-columns` 書換 後 内容列 旧列幅 計算 溢出。fixed rail 其上 重
- 対応：該変更 撤回、既知 許容 劣化（畳後 rail 幅 空白 残）保持。開閉・把手・遅延非表示 不変
- 判据：`rail-drawer` 11/11（反証 2 件：`collapseGridColumn` / `data-dsh-ab-rail-host` 再導入 不）、他 suite 通過；**page 復帰 実機確認 要**

| 提交 | 説明 |
|------|------|
| `c797804` | revert(client): grid 列潰 撤回 |

## 2026-10-21T07:55:27+09:00

**摘要**：fix(client): rail 流 外 丈 不足 —— grid 第 1 列 0 潰

- 実測：側欄 畳 成 功、本文 左 移動 不、左 側 rail 幅 空白 残留
- 原因：列幅 親 `grid-template-columns` 在、`position: fixed` rail 流 外 丈、第 1 列 場所 確保 残
- 修正：祖先 最初 grid 容器 求、`0px minmax(0, 1fr) …` 変更；全屏終了時 元値 書戻
- 判据：`rail-drawer` 12/12（潰/復元 2 件 追加）；他 suite 通過；**grid 以外 layout 未対応**

| 提交 | 説明 |
|------|------|
| `ecf3273` | fix(client): grid 第 1 列 潰 本文 幅 一杯 |

## 2026-10-21T07:49:21+09:00

**摘要**：fix(client): 全屏 letterbox 時 rail 発見不能（幾何判据 緩和 + 多点 sampling）

- 原因：全屏 左右 ~44px 黒帯、rail `left` 0 非、`left <= 1` 判据 null 返 → rail 標記 無、把手 無反応
- 修正：純関数 `isRailBox`（高 ≥60%、left ≤ min(72,12%v)、幅 ≤220）、`findLeftRail` 多点 sampling + retry；**rail 無時 把手 描画 不**
- 判据：`rail-drawer` 10/10（幾何 case 3 件 追加）；他 suite 通過；**実際 黒帯幅 未実測**、72px 超時 再調整 要

| 提交 | 説明 |
|------|------|
| `5cadad2` | fix(client): 全屏黒帯時 rail 発見 |

## 2026-10-21T07:40:51+09:00

**摘要**：feat(client): 全屏時 側欄 隠 + 左縁把手 drawer

- 全屏中 rail `position: fixed` 覆層 化、画面外 滑出。本文 即座 幅 一杯 占；終了時 全 属性 原 戻
- 左縁 把手：tap / keyboard / 横 drag 引 出・収納。drag 指 追従、離時 半幅 阈值 決定；CSS transition 中断 可能
- `visibility: hidden` 滑出 終後（否 空殻 滑）；`RAIL_MOTION_MS` 與 CSS 値 同 値 測試 断言
- 新設定「全屏時 側欄 隠」、預設有効、専用 保存 key 與 event
- 判据：`rail-drawer` 7/7、他 suite 通過；**実際 全屏動作 未実測**（browser 制御 無）

| 提交 | 説明 |
|------|------|
| `e9ddca2` | feat(client): 全屏時 側欄 隠 + 把手 drawer |
| `8b9cce8` | docs: 四語同期 —— 全屏時 drawer |

## 2026-10-20T02:56:04+09:00

**摘要**：fix(client): 幅 卡 最終漏口 —— 計測 effect **陳旧 closure**

- `settingsOpen` 依存 除外 後 亦 callback 変数 読：設定表示中 他依存（余額數據、resize）再実行時 旧値 `false` 読、計測 走 520 書戻
- 修正：`settingsOpenRef` 毎 render 同期、effect ref 丈 読——依存 戻 不、旧値 読 不
- 判据：既存 4 suite 全通過；**unit test 無**（React closure timing）、其儘 記録
- 検証限界：設定表示中 再実行 起 状況 実機確認 要

| 提交 | 説明 |
|------|------|
| `3dce8b7` | fix(client): 幅 最終漏口 —— 計測 effect 陳旧 closure |

## 2026-10-20T02:10:12+09:00

**摘要**：fix(client): 幅計測 **内容固有幅** 変更（一時 `width:auto`）

- 根：`el.scrollWidth` 「現在幅 内容 埋 値」返、故 過渡値・設定 view 520 事実 扱 `panelWidth` 書戻
- 修正：計測前 一時 `el.style.width = "auto"`（shrink-to-fit）内容自然幅 読、直後 戻；既存 記録/復元 effect 併用
- 判据：既存 4 suite 全通過；**unit test 依然 無**（browser 計測挙動、Node layout engine 無）、其儘 記録
- 検証限界：browser 制御 無、「設定開 → 戻」実機確認 要

| 提交 | 説明 |
|------|------|
| `1ae40d9` | fix(client): 内容固有幅 計測 —— 過渡値 事実 扱 不 |

## 2026-10-19T08:39:44+09:00

**摘要**：fix(client): 設定閉後 幅 卡住 **自鎖点**（閉瞬間 計測 遷移中値 読取）

- 前版 「設定表示中 書込」 丈 塞；実際 自鎖 閉時：`scrollWidth` 520→旧幅 遷移中間値 読、`panelWidth` 書戻、目標 520 戻
- 修正：計測 effect 依存 `settingsOpen` 除外；記録/復元 effect 追加、閉時 開前 幅 其儘 書戻
- 判据：既存 4 suite 全通過；**unit test 無**（描画 × CSS 遷移 相互作用）、其儘 記録
- 検証限界：browser 制御 無、「設定開 → 戻」実機確認 要

| 提交 | 説明 |
|------|------|
| `63462dd` | fix(client): 幅 卡 自鎖点 —— 閉瞬間 計測 遷移中値 読取 |

## 2026-10-19T08:29:50+09:00

**摘要**：fix(client): 設定閉後 幅 不回縮（計測 設定 view 幅 `panelWidth` 書込）

- 原因：幅計測 定位 effect 同居、設定 view 中 `balance`／resize 再実行時 設定内容 幅（約 520）`panelWidth` 保存、閉後 縮 不
- 修正：内容幅 計測 **設定 view 以外** 限定；依存 `settingsOpen` 追加、閉時 通常 view 再計測 元幅 戻
- 判据：既存 4 suite 全通過；**此亦 unit test 無**（React 計測 timing）——其儘 記録
- 検証限界：browser 制御 無、再読込後「設定開 → 戻」実測 要

| 提交 | 説明 |
|------|------|
| `a2a0a0a` | fix(client): 設定閉後 幅 不回縮 —— 計測 設定幅 漏出 |

## 2026-10-19T08:16:41+09:00

**摘要**：fix(client): panel 初回開時 位置偏移（定位 effect `panelMounted` 依存 欠落）

- 原因：前回 遅延 mount 後、最初 `open` 時 DOM 未存在 `panelRef` null、定位 effect 早期 return、位置 `0/0` 残留
- 修正：effect 依存 `panelMounted` 追加；位置初期値 null、配置迄 `visibility: hidden`（一 frame 遅 方、偏移 panel 良）
- 判据：既存 4 suite 全通過；**此種 timing 不具合 unit test 無**（其儘 記録）
- 検証限界：browser 制御 無、再読込後 初回 open 実機確認 要

| 提交 | 説明 |
|------|------|
| `4a0ac8a` | fix(client): 初回 open 位置偏移 —— 定位 effect `panelMounted` 欠落 |

## 2026-10-18T12:46:23+09:00

**摘要**：feat(client): 設定 panel 内 内聯化 拡張；panel 表示/非表示 中斷可能 遷移 化

- `SettingsModal` → `SettingsContent`：overlay 與 外殻 廃止；⚙ 同一 panel `min(520, 利用可能幅)` 迄 拡張、戻 縮
- panel 閉時 即座 通常 view 戻 不——fade-out 中 内容 保持、unmount 後 reset
- 表示/非表示：非表示状態 mount、二重 rAF 後 可視 切替（否則 補間起点 無）；閉時 遷移終了迄 DOM 残置、急速 開閉 現在値 続
- focus：設定 view「戻」autoFocus、閉後 ⚙ 帰；⚙ `aria-expanded` 使用
- 判据：`pager-transition` 10/10、他 6/6・5/5・6/6・音色 全通過；**見栄 未実測**

| 提交 | 説明 |
|------|------|
| `02484c8` | feat(client): 設定 panel 内 内聯化 拡張；中斷可能 表示/非表示 |
| `ae4ac31` | docs: 四語同期 —— 設定内聯化 與 panel 表示/非表示 |

## 2026-10-18T12:42:14+09:00

**摘要**：fix(usage): platform HTTP 200 + 空 body 返時 読可能 error 表示

- 原因 token 失効 非：gateway 時折 200 + 空 body 返、旧 `response.json()` 「Unexpected end of JSON input」投
- `readJsonSafely` 三態解析；用量 window 空応答 一度 retry（400ms）後 読可能 文案
- 履歴月 與 余額 endpoint 同様 処理；`verifyPlatformToken` 三態 化、判定不能時 local token 保持
- 併 `fetchWithTimeout` 修正：signal 渡時 timeout 無効化、`AbortSignal.any` 使用
- 判据：`usage-body` 6/6、他 suite 通過；**実際 空応答 再現 無**

## 2026-10-18T12:25:46+09:00

**摘要**：feat(client): 全 animation 非線形 easing 統一 + 頁切替 animation 中斷 可

- `EASE_OUT = cubic-bezier(0.22, 1, 0.36, 1)` 高度・移動・dot・録音 pulse 統一；回転 loader **意図的 linear 維持**（等速回転 正解）
- 中斷：pointerdown computed transform 読取 drag 基準（`translateXOf` matrix/matrix3d 解析）、`pagerOffset` = 頁基準 + base + dx——押時 整数頁 跳戻 不
- 高度 transition（頁切替・面板）元々 CSS transition、目標値 変時 現在補間値 続——文書 與 test 注記 明記
- 判据：`pager-transition` 8/8（「cubic-bezier 必須・ease 不可」「2D/3D/none/不正値」「中斷 跳戻 不」含）、他 6/6・5/5、音色 全通過；**曲線 見栄 與 実機 中斷感 未実測**

| 提交 | 説明 |
|------|------|
| `fb9ff2b` | feat(client): 全 animation 非線形、頁切替 中斷 可 |
| `26f672f` | docs: 四語同期 —— 非線形 easing 與 中斷 |

## 2026-10-18T11:55:18+09:00

**摘要**：検証：高度 transition「見 不」誤認——実際 有効、code 変更 無

- 判据 1：dsh 再起動済（`ActiveEnterTimestamp` 02:15:38 UTC、前回 仕掛 再起動 其物）
- 判据 2：`launch-token` 以 curl 配信中 bundle 取得——`panelContentRef` / `usePrefersReducedMotion` 存在（`rev=e34c17081b65`）。即 再読込 以 新 code
- 維護者「既 有効、先程 誤認」確認；予定 二強化（280ms・tab 同期計測）根拠 無 故 未実施
- 文書：「全 transition 視差軽減 意図的尊重」集約説明 追加、確認順 明記

| 提交 | 説明 |
|------|------|
| `56b10aa` | docs: 「減少動態効果」集約説明（全 transition 意図的尊重） |

## 2026-10-18T11:11:11+09:00

**摘要**：feat(client): 「用量 ↔ 余額」切替時 面板高度 220ms transition 追加

- 面板 明示 height + transition 化；ResizeObserver 内容層 監視、余額數據到着・折返 追従（標籤切替 限定 非）
- 高度 = 実測内容 + computed padding、maxHeight clamp；初回 自然高度 維持（animation 不）、閉時 null 戻
- `pagerHeightTransition` → `heightTransition` 改名、reduce 購読 `usePrefersReducedMotion` 抽出——二 animation 点 同一方針 共有
- 判据：`pager-transition` 5/5、`fullscreen-menu` 6/6、`header-menu-toggle` 5/5、音色選択 全通過；**実際 補間 與 実機 見栄 未実測**

| 提交 | 説明 |
|------|------|
| `041cae1` | feat(client): 「用量 ↔ 余額」切替時 面板高度 220ms transition |
| `b462928` | docs: 四語同期 —— 面板高度 transition |

## 2026-10-18T10:50:13+09:00

**摘要**：feat(client): 翻頁区域 高度変化 220ms transition 追加、「減少動態効果」尊重

- viewport 容器 `transition: height 220ms ease`、頁移動 同長；初回 auto→数値 補間 不能 故 animation 不
- `prefers-reduced-motion` 購読（旧 Safari fallback 付）；reduce 時 高度 與 移動 **両方** 即時 jump
- 判据：`test/pager-transition.test.mjs` 5/5（「片側 丈 無効」反例 含）、他 suite 6/6・5/5；**実際 補間 與 実機 見栄 未実測**

| 提交 | 説明 |
|------|------|
| `2c6a833` | feat(client): 翻頁区域 高度 220ms animation、「減少動態効果」尊重 |
| `1cd453d` | docs: 四語同期 —— 翻頁 高度 transition |

## 2026-10-18T08:53:18+09:00

**摘要**：feat(client): 設定 内 右上 menu 全屏行 switch 追加；switch 区域 1/2/3 列 自動可変

- 預設有効、off 時 menu 行 全 消失（無反応項目 残 不）；同 page 即時反映 自前 CustomEvent 発行——`storage` 他 tab 限定 発火
- switch 区域 grid 化：dialog 520px 下 3 列 470px・4 列 630px 必要、故 広 3 / 中間 2 / 手機 1、最大 3 列
- 各項目 card 化（title 與 switch 同行、説明 下）、`aria-labelledby` 追加——screen reader「開/関」丈 読 事 無
- 判据：`test/header-menu-toggle.test.mjs` 5/5（反例 2 件 含）、既存 6/6 緑；**見栄 與 実機回転 未実測**

| 提交 | 説明 |
|------|------|
| `b30dd88` | feat(client): 設定 内 右上 menu 全屏行 switch；switch 区域 1/2/3 列 自動可変 |
| `6af1a53` | docs: 四語同期 —— switch 與 自動列数 |

## 2026-10-18T08:22:45+09:00

**摘要**：feat(client): 右上「更多操作」menu **全屏切替** 一行 追加

- menu 行 與 開閉状態 `@deepseek-ai/dsh-session-log-export` 所有、slots 契約 内 menu-item contribution point 不存在——故**注入**：menu 開時 primitives `MenuItemButton` 一行 items container portal
- 落点 `role="presentation"` viewport、最初子要素 **不**（其 `aria-hidden` 材質層）。menu 認識 anchor `aria-busy`（該 plugin 常時設定）或 `aria-label` /更多|more/ 一致 以 行、両者 不合時 注入不（open-in-app dropdown 行 紛込 不）
- keyboard 一行 書 不：官方 Menu `querySelectorAll("button:not(:disabled)")` DOM 都度走査、注入行 自動 ArrowUp/Down・Home/End・Tab 選択・Escape 閉鎖 参加。閉仍 owner 責務——anchor 一度 click（onClick toggle 其）、focus anchor 帰（menu unmount 時 focus body 落 不）
- 表示 `fullscreenchange` 以「全屏切替 / 全屏終了」切替；`documentElement.requestFullscreen` 不存在時（iOS Safari 等）click 無反応行 出 不、行自身 出現 不
- 判据：`node test/fullscreen-menu.test.mjs` 6/6——上流 DOM 構造 以 判据 駆動、反例 2 件 含（`aria-busy` 無 且 label 不合 menu 拒否 事；viewport 無 場合 材質層 入 不 諦 事）
- **検証限界**：browser 制御 無、見栄 與 実機 gesture **未実測**。上流 構造契約 実行時観測 非 而 源码読解 基、dsh 更新後 此項目 静 消 場合、先 上記 4 判据 確認

| 提交 | 説明 |
|------|------|
| `8169254` | feat(client): 右上「…」menu「全屏切替」一行 追加 |

## 2026-10-08T16:38:01+09:00

**摘要**：fix(mobile): keyboard guard 「**既定 編集不可** + 程序性 focus 飲込」方式 変更

- 彼女 報告「又 失效」：前版 `focusout` 武装、聚焦漏後 押戻 —— **該競合 追 不及**。React 一 commit 即 `contenteditable` true 書戻 + `focus()` 呼出 可能、keyboard 於 focus 瞬間 要求（同一敵対入力 旧版 対：聚焦 **編集可能入力欄 着地**）
- 程序性 `focus()` 直接 飲込：狭 patch、入力欄 及 其子要素 限定・guard 有効 且 戸用意図 無時 限定；想定外 経路 元 logic 素通（余分 keyboard 一 回 > 入力欄 固 死）
- 700ms 戸用意図 window：tap / 按鍵 / 入力 開放、輸入中 更新継続；**編集中要素 絶対 押戻 不**（輸入 途中 断）
- 判据：新反例 **C12 · 同一 frame 競合** —— ON 臂 聚焦 不入 且 属性 `false` 押戻、OFF 臂（開関 OFF）聚焦成功 且 可編集聚焦 event 2 件；全量 15/15 通過

| 提交 | 説明 |
|------|------|
| `a463488` | fix(mobile): keyboard guard 「既定 編集不可 + 程序性 focus 飲込」方式 変更 |
| `43f4d18` | docs: guard 機構 四語同期（pcn 游离仮名 2 処 除去） |

## 2026-10-05T14:20:10+09:00

**摘要**：fix(client): 疑問 window 漸隠 **scroll 連動** 変更（題干上下両端）

- 題干上下両端 漸隠、且 該側 実際 内容 残時 限定 淡化（`none` / `start` / `end` / `middle` 四状態）
- 札 上端 限定 漸隠 —— 札全体 mask 追従按鈕 共 淡 成；按鈕下方 同色 埋 塞
- 判据：build 産物 対 14 項目 UI 判据（scroll 三状態 assertion 含）全通過

| 提交 | 説明 |
|------|------|
| `f39c816` | fix(client): 漸隠 **scroll 連動**（上下両端）変更、按鈕下方 隙間 塞 |

## 2026-10-05T13:58:13+09:00

**摘要**：fix(client): 疑問 window 下端 漸隠 mask 追加 —— 題干下端 與 追従按鈕上方 一刀切 不

- 題干下端 `mask` 漸隠；追従按鈕上方 `::before` 漸変帯
- 漸変色 札**実際底色** 取得（light `rgb(255,255,255)` / dark `rgb(44,44,46)`）—— 固定色 dark 露見
- 判据：題干下端 30px 平均輝度 59.93 → 45.92（約 23% 暗）、其上 帯 不変；部署版 同 assertion 実測 FAIL

| 提交 | 説明 |
|------|------|
| `4cf04a0` | fix(client): 疑問 window 下端 漸隠 mask 追加 —— 題干下端 與 追従按鈕上方 一刀切 不 |

## 2026-10-05T13:22:34+09:00

**摘要**：fix(client): 底部統計条 横 scroll **停用**；長題干 選択肢 遮蔽不

- 統計条：dsh 0.2.0 各指標 **click 可能 pill** 化（開即「session 統計」dialog）、行内 scroll 不要 且 pill gesture 競合
- style 注入不、設定行 置灰 官方方案 明記；旧注入 `retireStatsScrollCss()` 清掃
- 疑問 window：長題干 header 実測 948px 対 札可視域 僅 398px、吸頂 不透明 header 遮蔽板 成
- header 高 制限（≤40vh）自身 scroll 化 吸頂 廃止、選択肢 視口内 復帰

| 提交 | 説明 |
|------|------|
| `e6d638c` | fix(client): 統計条 横 scroll 停用 + 長題干 選択肢 遮蔽不 |

## 2026-10-05T07:13:39+09:00

**摘要**：fix(mobile): keyboard 守護 「focus 編集可能要素 落下不」方式 変更

- 実測 実際 `focusin` **cancel 不可**（旧 `preventDefault` 死 code）
- 軟 keyboard `focus` 瞬間 要求 —— session 切替 二度連続 focus、後 blur 事後処理 過
- 入力欄 戸用 tap 以前 編集不可；tap / 按鍵 即時復帰、焦点離脱 再武装
- 判据：session 切替中「編集可能入力欄 focus 落下」回数 0（旧版 2）、tap 後 入力可

| 提交 | 説明 |
|------|------|
| `7adb94a` | fix(mobile): keyboard 守護 「focus 編集可能要素 落下不」方式 変更 |

## 2026-10-03T07:18:53+09:00

**摘要**：fix(client): UI 改善 二件 **静 死**

- 統計条 横 scroll **dsh 0.1.5 以降 一度 不効**：上流 style module `StatsLine.module.css` → `StatsPills.module.css` 改名、插件 旧名 限定 認識 → style tag 発見不能 → 5 回 retry 後 自己削除、設定行 依然 On 表示
- 三 token 0.2.0 存在不：`--dsw-alias-separator-primary` fallback 無 → `currentColor`＝文字色 退化；danger / warning 固定値 凌
- 両 module 名 試行、0.2.0 対応 token 連結（固定値 0.1.x 用 末尾 残置）

| 提交 | 説明 |
|------|------|
| `8dab668` | fix(client): UI 改善 二件 静 失敗 修正 —— style module 改名 與 存在不 三 token |

## 2026-10-03T06:24:10+09:00

**摘要**：fix(client): panel / dialog 質感 0.2.0 native 配方 書直；Enter 交換 設置 component lifecycle 外 移動

- 0.2.0 `--dsw-specific-menu` 実色 → **半透明 fill** 変更、native 浮層 更 `backdrop-filter: var(--dsw-menu-backdrop-filter)` 重 初 形成 —— 旧配方 維持 panel 真 透明 成
- modal 不透明 `--dsw-alias-bg-layer-2` + elevation 変更；二質感 混用 不可
- composer 鏈式 slot 化後、質問 / 承認 / subagent composer 引継時 ring component 共 unmount、Enter 交換 共 外、画面 完全 正常 見
- 今 `apply()` 内 設置

| 提交 | 説明 |
|------|------|
| `cc89c43` | fix(client): Enter 交換 設置 component lifecycle 外 移動 |
| `700fbbc` | fix(client): panel / dialog 質感 0.2.0 native 配方 書直 —— menu 透明 不 成 |

## 2026-09-28T13:06:27+09:00

**摘要**：fix(voice): 音色 「話 変体」選択

- 普通話 要求 広東語 音色 拾 不
- 回帰 test `test/voice-selection.test.mjs` 付

| 提交 | 説明 |
|------|------|
| `76ea584` | fix(voice): 音色 「話 変体」選択 —— 普通話 要求 広東語 音色 拾 不 |

## 2026-09-16T14:49:41+09:00

**摘要**：dsh-api-balance 0.1.1 — 新規 package：API 使用量・残高 插件

- webui 使用量 ring popover 内「使用量 / 残高」tab 切替
- account 残高、使用量 内訳、platform token 自動取得、音声 播報

| 提交 | 説明 |
|------|------|
| `c47f857` | feat: dsh-api-balance — API 使用量・残高 插件 |

| 軟件名 | 版本 |
|--------|------|
| dsh-api-balance | 新規 v0.1.1 |

## 2026-10-23T23:14:29+09:00

**摘要**：fix(client): 会話 入 時点 button 点灯（scroll 待 止）

- 症状：再読込 毎 回 button 見 不、session 切替 出
- 原因：点灯 契機 scroll event 限定、会話 入 瞬間 scroll 起 不（内容 描画済、位置 確定済）。visible false 状態 継続、button 存在 opacity 0。session 切替 scroll 一度 起 故「切替 直」見
- 対策：mount 後 4 秒 点灯（booting、此間 scroll 見 不）。scroll container 出現 時 ready 化 reveal 一度 呼（shownRef）
- 実測（headless 770x834、workspace source 差替）：入室 250ms data-visible=true（fade in 中）→ 1.35s opacity=1 → 4.5s fade out
- **検証 script 落穴**：以前「修正 効 不」実測 deploy 版 読（Fetch 差替 無）。機能 効 不 非。本項 該結論 上書
- 判据：turn-jumper 9/9、他 6/6、5/5、10/10、17/17、4/4、6/6、1/1

| 提交 | 説明 |
|------|------|
| 86d7045 | fix(client): 入室時 点灯 |
| e828738 | test: mount 期間 断言 4 秒 変更 |


## 2026-10-23T23:22:59+09:00

**摘要**：feat(client): 把手 側欄 右縁 貼、列幅 追従

- 把手 画面 端 固定 → 要素 端 配置 指摘
- inlineFirstPx() 内联 第一列 読、sync 時 edge 更新（同値 再描画 無）。把手 left edge 使用
- 実測（headless 770x834、workspace source 差替）：側欄 展開 cols=280px・把手 left=280、一度押 収納 cols=0px・left=0
- **未実装**：押 続 引出 操作。該版（pointerdown/move/up）実測 component 破壊（把手 描画 無）、取消。低 危険 貼 付 限定 残
- 判据：rail-drawer 18/18、他 6/6、5/5、10/10、4/4、9/9、6/6、1/1

| 提交 | 説明 |
|------|------|
| 58ca6ad | feat(client): 把手 側欄 端 貼 |


## 2026-10-23T23:43:49+09:00

**摘要**：fix(client): scroll 監視 document capture 段階 移行、一度 scroll 点灯

- 症状：再読込 後 button 一瞬 表示、一度 隠 後 session 切替 迄 二度 出 不
- 原因：scroll scrollBody 張、実際 scroll element 必 其 非（其 scrollTop 書込 戻 既観測＝別 layer scroll 握）。指 scroll 届 不 reveal 走 不。session 切替 再 mount 故 booting 4 秒 再 見
- 対策：document capture 段階 scroll 監視（scroll bubble 不、capture 任意 子孫 拾 可）。container 差替 再 bind 不要。polling ready 與 初回点灯 限 担
- 実測（headless 770x834、source 差替＋実 wheel）：入室 handle 有 left=280、4.5s 後 visible=false、wheel 一度 visible=true、一度押 収納 cols=0px・left=0
- 判据：turn-jumper 9/9、他 6/6、5/5、10/10、18/18、4/4、6/6、1/1

| 提交 | 説明 |
|------|------|
| 27480b6 | fix(client): scroll 監視 document capture 移行 |


## 2026-10-26T04:19:09+09:00

**摘要**：docs: 演示動画 撤去、repo 元 形態 戻

- 動画 方向 放棄。本人 選択 従、`docs/media/` 三 file（合計 5.4MB）與 四言語 README 「演示」節 同時 削除
- clip git 歴史（`bf3f301` / `07b8102` 以前）復元 可能
- 判据：四言語 README `###` 見出 数 一致（各 10）、`media/demo*` 参照 無

| 提交 | 説明 |
|------|------|
| （今回） | docs: 演示動画 撤去 |

