![用量環 icon](../assets/icon-180.png)

# 用量環（dsh-api-balance）


[中文](README.md) | [English](README.en.md) | [日本語](README.ja.md) | 偽中国語

[![WCAG 2.2 AA](https://img.shields.io/badge/WCAG_2.2-AA-2ea44f)](accessibility-audit.md) [![Awesome DSH Plugin](https://awesome-dsh-plugin.com/badge.svg)](https://awesome-dsh-plugin.com) [![npm version](https://img.shields.io/npm/v/@kihara777/dsh-api-balance)](https://www.npmjs.com/package/@kihara777/dsh-api-balance)

API 用量残高插件（DeepSeek Harness）——webui 用量圓環（送信按鈕左 上下文使用量表示）弾出面板「用量 / 余額」標籤切替提供。

## 基本情報

| 項目 | 値 |
|------|-----|
| 類型 | DSH Host + Client 插件 |
| package 名 | `@kihara777/dsh-api-balance` |
| 版 | `0.4.0-rc.1.2` |
| 許可 | MITNC-1.1 |
| 作者 | 狐莉和小爪 |
| 數據來源 | DeepSeek 公式 `GET /user/balance`（API 鍵認証）+ platform 制御台用量 API（platform 会話 token 認証） |

## 功能

- **用量**：原内容（上下文占有率與内訳）
- **状態**：面板 第三頁。`status.deepseek.com` 代理——該站 公開 JSON API 無（`api/v2/*` 全部 404）、`access-control-allow-origin` 返 不 故、両呼出 宿主経由。主視図 各服務 稼働率 與 30 日帯（影響度 応 緑 / 黄 / 橙 / 赤）、「会話服務」三個 子組件 展開 可。第二頁 履歴 事件、更新 可、末尾 到達 時 自動 続読、最後 到達 表示。**残高 取得 失敗 時 自動的 此頁 切替**、失敗理由 表示
- **円環表示**：下部 使用量円環 横 百分率 後 帳戸 残高 併記（`58% - ¥213.60`）。残高 取得 不能 時 百分率 只 表示、偽 数値 出 不
- **余額**：當前 API KEY 帳戸情報（鍵末尾、残高可否、通貨別総残高 / 充値残高 / 付與残高）、消耗明細與用量図表——消耗明細同一区域水平翻頁（1 頁目：当日 / 当月 / 30 日、2 頁目：模型別内訳 + 日別 / 月別 chart）、上方類手機主屏幕頁面指示 dot（tap 可、横 drag / swipe 翻頁）、区域高度 當前頁内容 応 自動増減（切頁即回収、220ms 非線形 transition 付、drag 或 連続切頁 中斷 可；系統「減少動態効果」有効時 即時 jump）、自身 scroll 不（全内容 面板自身縦 scroll 依存）
- 宿主側 30 秒 TTL 緩存；API 鍵 `credentials` service `apiKeyEnv`（預設 `DEEPSEEK_API_KEY`）解決、進程環境変數回退

### platform token 取得（二段、全自動優先）

- **本機瀏覽器自動掃描（預設有効）**：宿主本機 Chromium 系瀏覽器（Edge / Chrome / Brave / Chromium / Vivaldi / Opera、全 Profile）`Local Storage/leveldb` 読取、LevelDB 表構造精確解析（footer → index → 數據 block → snappy 解凍 → entry 走査）`userToken` 取出（解析失敗時 userToken marker 近傍 JSON value のみ 回退（任意 "value"/base64 候補 platform 送 不））、初命中 `$DSH_HOME/api-balance-token`（0600）保存。本機瀏覽器一度 platform 登録済即無感取得；節流預設 6 時間最多一回（`browserScanIntervalMs` 設定可、`browserScan = false` 無効）、token 失効（40003/401）後次回 query 即再掃描。
- **未登録検出與登録案内**：scan 不命中時面板「platform 未登録」prompt 自動表示——「前往登録」新標籤開登録頁、polling token 自動取得。手動輸入 prompt 内二級 option 限定（登録不要時備）。接続後灰顯「✓ 登録済」按鈕與 token 取得元（本機瀏覽器自動取得 / 手動連接）表示、手動更新毎 token 未取得時自動快掃登録状態確認——按鈕操作不要。

### 界面設定（⚙ 設定 → 界面）

設定 独立 dialog 非：panel 右上「⚙ 設定」押時、**同一 panel 其場 拡張** 設定視図 化（幅 `min(520px, 94vw)` 迄、高度 内容 追従）。「戻」 元視図 與 尺寸 縮。panel 自身 表示/非表示 亦 220ms 非線形 transition（不透明度 + 右下 微拡大）、急速 開閉 現在値 続（再播放 不）。

「界面」内「利用可能 / 非推奨」2 内標籤 分割：利用可能 現在有効 switch（Enter key、mobile keyboard 保護、右上 menu 全画面、sidebar つまみ、会話 jump）；非推奨 公式 UI 引継 旧設定（下部統計 bar、疑問 window 整頁 scroll）、置灰「停止中」説明 残。

- **底部統計条**：**已停用** —— 官方界面 更良方案 採用：統計条 各指標 **click 可能 情報塊**、開即 完全指標 表示（模型用時、平均 TTFT、輸出速度、token、cache hit）。設定 該行 置灰 残置、何処行 了 知便；旧版 注入 style 自動 清掃。
- **疑問 window 整頁 scroll**：**已停用** —— 官方界面 更良方案 採用：長題干 折畳、選択肢 圧迫 不、比 我等 整頁 scroll 更優雅；設定 内 置灰 一行 残置、何処行 了 知便。
- **Enter key 動作**：Enter = 改行、Shift+Enter = 送信（預設有効；DSH 原生動作 Enter = 送信）。無効時原生動作復帰。会話入力欄限定作用、他入力欄不影響。
- **移動端 session 切替 keyboard 不弾出**：觸屏 device 上、入力欄**既定 編集不可**、故 session 切替 / 新規 session 時 DSH 程序性聚焦 軟 keyboard 喚出不能（実際 `focusin` cancel 不可、`focus` 後 blur 既遅）。guard 有効中、入力欄 対 程序性 `focus()` **直接 飲込**（keyboard 於 focus 瞬間 要求、其手前 停止 初 意味 有；「同一 frame 内 属性 書戻 後 聚焦」競合 閉）。tap / 按鍵 700ms 意図 window 開放、輸入中 更新継続、window 過 再 閉。tap 後 入力 従来通。預設有効、此処無効化可。
- **右上 menu 全屏切替**：会話 header 右上「…」menu 内「全屏切替」（次節）預設表示；off 時 行 全 消失、無反応項目 残 不。
- **側欄 収納（全屏 與 通常 両方）**：画面左縁 把手 常駐、tap・keyboard（Enter/Space）左列 0 化 本文 全幅、再押 戻 可能。**全屏入時 自動 収納**、収納自体 全屏専用 非——通常時 也 任意 収納 可。開閉 280ms 非線形 easing（速 出 徐 止。system「減少動效」有効時 animation 不）、左側余白 自動 揃、内容 偏 不。手機 keyboard 表示 伴 本文 高 縮。把手 該列 表示・非表示 只管、session list 全 展開 不。預設有効、此処 無効化 可能；全屏終了時 元 戻。
上記設定（已停用 底部統計条 除）預設有効、瀏覽器 localStorage 永続化。

switch 区域 **列数 自動**：広画面 3 列、中間 2 列、手機 1 列——各 cell 最低 150px、容器 入 分 丈 並。画面回転・分割 追従、手動 layout 切替 不要。

### 右上 menu：全屏切替

会話 header 右上「…」（更多操作）dropdown 内「**全屏切替**」一行 追加——移動端瀏覽器 住所欄 與 tab 欄 一括 隠、頁面 画面 満杯 占領。全屏中 該行「**全屏終了**」表示 変。読書 browser 自身 全屏状態、plugin 側 状態 保存 不。

- keyboard 到達可能：↑/↓ 該行 移動、Tab 選択、Esc 従来通 menu 閉。選択後 focus「…」按鈕 帰（menu unmount 時 focus body 落 不）。
- 能力検出：`documentElement.requestFullscreen` 不存在 時 該行 出現 不（iOS Safari `<video>` 全屏 限定）。
- 該行 官方「…」menu **注入**：該 menu 行 與 開閉状態 `@deepseek-ai/dsh-session-log-export` 所有、menu-item contribution point 不存在。注入行 亦 官方 Menu DOM 走査 keyboard 移動 参加（`lib/client.js` `findMoreActionsMenu` 参照）。
- switch 界面設定 内（預設有効）：off 時 行 全 出現 不。

### session 跳転：前質問 / 次質問

公式 右下 丸 button 一動作 限定、末尾 追従 不 間 常時 表示。之 上下 二 丸 button 置換：

- **↑**：viewport 上 最近 用戸 message（自分 送 文）scroll；
- **↓**：下 最近 者。次 無 時 滑 最下部 scroll。

- 会話 長、古 質問 未 load 時、↑ **二重山形**（「以前 message load」）変化：一度押 公式 batch load 後 移動。
  - 既知 制限：load 後 DSH scroll 位置 元 anchor 戻（scrollTop = 2500 書込 2569 読返）。新内容 viewport 上 残、program 移動 届 不。**手動 上 scroll** 古 質問 見 可。load 中 連続 tap 無視、移動 不能 時 上 button 灰色 化「此画面 scroll 不能 — 先 手動 scroll」表示。一度 scroll 元 戻。

二 者 **scroll 中 限定** 出現、停止 約 2.5 秒 後 fade out（fade 280ms、図標列 同 非線形 curve）、画面 内容 返。fade 非線形 easing、system「減少動效」有効 時 行 不。

- 目標行 browser 標準 `scrollIntoView` 整。`scrollTop` 直接代入 使用 不——DSH message list 仮想 list、書込 `scrollTop` 次 frame 元 offset 戻。
- 公式 丸 button style 隠（`[class*="toBottomSlot"]`）。該処理 関与 不、場所 取 不。
- button 群 常駐 overlay 搭載、session 切替 新 scroll container 追従。会話 page 以外 表示 不。

### 峰谷課金標記

DeepSeek 現行峰谷課金規則（官方価格頁脚注）：**峰 = 週一〜週五（中国法定祝日 除）北京時間 09:00–12:00、14:00–18:00、其余（週末終日 及 中国法定祝日終日 含）低谷価格**。料金状態 三種視覚：**峰** 時 用量環（送信 key 左円形按鈕）、用量頁 context 進捗 bar 與 明細色塊、更新/load 動画、使用量 chart 一括紅色系——chart 内 model 異紅 tone（紅但区分可、図例同同期）、chart 標題横「峰時課金」赤 badge（hover 時間帯説明）。**法定祝日（終日低谷）** 当日 **祝日 theme 色** 切替—— 7 祝日 各 色（元日 晴空藍、春節 琥珀金、清明節 柳緑、労働節 菖蒲紫、端午節 青碧、中秋節 月華藍、国慶節 錦紫、未知祝日 遠山藍。light/dark 各一。春節 與 国慶節 故意 峰赤 回避）。用量環、進捗 bar、明細点、chart、load 動画 同時 変色、panel 地色、選択 tab、主 button、link、枠線、focus ring も theme 色（本文 及 error/success 意味色 不変）。panel header 横 日历図標付「<祝日名>」badge（「· 終日低谷」接尾辞 廃止、此 一箇所 のみ、chart 標題横 再出 不。祝日名 zh/en/ja 表示）、tooltip 與 aria label 当日 終日低谷、峰時間帯 入不 説明。同日 複数 祝日名 時 固定優先順位 で 一 theme 選択（春節 > 国慶節 > 中秋節 > 端午節 > 清明節 > 労働節 > 元日 > 既定）。**通常低谷** 従来配色。色切替 公式時間帯 合致 自動入/解除（30 秒毎再検査）、手動更新 不要。峰開始 與 終了 音声通知（本地 Breeze、不到時 設定従 browser 音声）。「残高」tab 手動更新 挨拶 後 峰/祝日 hint 追加。法定祝日 入時（状態変化 時 與 挨拶 後）「今日 中国法定祝日、終日オフピーク料金」朗読（中国語「现在是法定假日时段，请注意休息哦～」）。音声 pack `holiday` segment 録音 有 優先、無 TTS fallback。祝日 data 出典：[NateScarlet/holiday-cn](https://github.com/NateScarlet/holiday-cn)（MIT、CI 毎日 gov.cn 国務院公告 取得）。host 当年 與 隣接年 JSON 六 時間 TTL 取得、`$DSH_HOME/api-balance-holidays.json` cache（認証情報 無、account 情報 無）、client localStorage 也 cache。取得不可 時 最後 cache 使用、無 時 通常峰谷判定 fallback。「概要」頁 data 出典 行 有。

### 音声放送

使用量 chart「日別 / 月別」切替按鈕 click 時対応視図使用量朗読。内容：入（未命中輸入）、缓存命中、出、金額（幣種）——官方使用量頁分項基準一致。朗読語言 DSH 界面語言（zh / en / ja）追従、本地 Breeze 使用（不到時 設定従 browser 音声 fallback 可）。「⚙ 設定 → 音声」標籤 内部 3 子標籤 再分（旧「診断」開発者 menu 移転）：

- **model**：音声 service 状態 + Breeze model 選択 與 量化 variant 切替（下記；切替 只 plugin 托管 mode）
- **音声**：default 音声 / 保存済 clone 音声 / WAV 與 逐字 text upload 克隆保存（下記）
- **朗読**：自動放送、turn 終了時 自動朗読、朗読速度、Breeze 不到時 browser 音声 fallback

> 旧 TTS backend 選択、browser 音色選択、音声 pack library 與 作成器 入口 現在 `LEGACY_VOICE_UI = false` 帰档、設定頁 非表示；音声 Breeze 単一経路 統一、関連 API 與 保存 data 残存。

#### Breeze model 與 clone 音色（2026-12-22）

- **model**：default 現在 deploy 既定 model（外部 service 設定 file / 環境変数、例：NixKits 生成 `DSH_VOICE_DEFAULT_MODEL`；plugin 托管 `q8_0`）；其余 選択肢 Breeze-TTS-2 公式 repo 量化 variant（`f16` / `q8_0` / `q8_0-dd2` / `q8_0-dd4` / `q6_k` / `q4_k` / `q4_k-dd2`）、公式 download URL 與 sha256 内蔵、user path 入力不要、variant 選択のみ。model 切替 UI 只 plugin 内置托管 mode 提供：初回選択時 `~/.local/share/breeze-tts/models/` へ download・検証（resume 対応）、托管子 process 再起動（UI download 進捗/再起動中 表示）；失敗時 切替前 model rollback、半端 file 残 不。外部 service mode model 設定 file / 環境変数 決定（下記）。
- **音色**：音色 `DSH_VOICE_ID` 指定；未設定時 request `voice` 省略、Breeze voice design 使用（上流説明 毎回 少々 変化；`DSH_VOICE_INSTRUCTION` 声線描述 指定 可）。plugin 保存音色 同梱 不、自己 保存音色名 設定 可。**自訂 clone 音色** 参照 WAV 與逐字文本 upload、保存即時有効（跨 request 安定）。参照音声/文本 `$DSH_HOME/api-balance-voice-clone.{wav,txt}`（0600）のみ保存、model 切替 克隆音色 削除不。

#### Breeze service 與 plugin 托管（2026-12-22）

音声能力 Breeze-TTS-2 service（互換 `/v1/audio/speech`）必要。plugin 自身 NixOS 依存 不、service endpoint 與 音色 設定 file / 環境変数 指定：

- **外部 Breeze service（任意 OS）**：設定 file `voice.endpoint` 等 書 或 環境変数 `DSH_VOICE_ENDPOINT` / `DSH_VOICE_ID` / `DSH_VOICE_SERVICE` / `DSH_VOICE_MODEL_STATE` / `DSH_VOICE_DEFAULT_MODEL` / `DSH_VOICE_MODEL_DIRS` 指定。NixOS NixKits `services.dsh-voice` 同 設定 file 生成（Breeze service 管理）、任意 OS 同 schema 手写 可。
- **設定 file（共通）**：`~/.config/dsh-api-balance/config.json`（`XDG_CONFIG_HOME`、`DSH_API_BALANCE_CONFIG` 上書き可、権限 600 推奨）Breeze 接続既定値：`source`（任意；NixKits 宣言設定 `"nixos"`）、`devMode`（`false` 開発者 mode 強制無効）與 `voice.{endpoint,id,instruction,service,modelState,defaultModel,modelDirs}`。優先順位：環境変数 > 設定 file > 内置既定。NixKits 宣言設定 同 file 生成、非 NixOS 手写 可。
- **mode 與 設定**：Breeze install / 起動停止 / model 切替 表示 只 plugin 内置托管 mode。設定 file / 環境変数 外部 service 只 音声 service 状態・朗読・clone 音色 表示、model 切替 非表示（model 既定 設定 決定）。NixKits NixOS 宣言設定 與 非 NixOS 手写設定 同経路。内置 無効化 + 外部 service 設定 実 風味 切替 可。
- **agent 向 prompt**：内置 Breeze 無効 且 NixKits 宣言設定 生成 非時（全 OS 共通）、設定「model」頁 copy 可能 agent 向 prompt 表示。外部 Breeze install / 接続 與 設定 file 作成（schema・検証・license 注意 含）案内。三語言 全文 [AGENT_PROMPT.md](AGENT_PROMPT.md) 参照。
- **その他 Linux x64（plugin 管理）**：外部設定 無時、設定 → 音声 → model 頁「本地 Breeze（plugin 托管）」表示。「本地 Breeze download・有効化（license 同意）」click 後、plugin 公式 v0.1.7 `linux-x64-vulkan` runtime（約 72 MB）與 `q8_0` model（約 3.6 GB）`~/.local/share/breeze-tts/` へ download・検証、`breeze-server` 子 process 起動、`127.0.0.1` のみ bind（既定 8605、使用中 空 port 自動選択）；起動 / 無効化 / 再起動 / model 切替 提供；DSH 終了時 effect 清理 子 process 停止。前提：glibc ≥ 2.35、AVX2 対応 x86_64 CPU、Vulkan loader（`libvulkan1`、GPU 無時 CPU fallback、非常 遅）。
- **plugin 管理 利用不可**：NixOS（設定 file / 外部 service 使用；NixKits `services.dsh-voice` 同 設定 生成、非 NixOS 同 schema 手写 可）；macOS / ARM 上流 prebuilt 無；Windows 上流 x64 zip 有、自動托管 未対応、`breeze-server` 手動起動 + `DSH_VOICE_ENDPOINT` 設定 可（model 切替 無効）。
- **license**：runtime source Apache 2.0（MP3 encoder LGPL 2.0）；model 重み **BreezeBlue Research and Non-Commercial License**（非商用）。plugin/repo 重み 同梱・再配布 不、公式 GitHub / HuggingFace 自 download・sha256 検証のみ。参照音声 同意 利用者責任。
- **security**：Breeze service 認証 無、loopback のみ bind、network 公開 不。log `$DSH_HOME/api-balance-breeze.log`（0600）、config `$DSH_HOME/api-balance-breeze.json`（0600）。
- **Breeze 無時**：用量・余額・状態 通常動作；音声 service 状態 接続不可 表示、設定 管理 Breeze install 可、或「朗読」子標籤「Breeze 不到時 browser 音声 fallback」有効化（fallback 語言 UI 語言 追従）。既定 fallback 無効、朗読 click 時 失敗通知 表示。
- **上級**：`DSH_BREEZE_DATA_DIR` data dir 上書き；`DSH_BREEZE_BINARY` local `breeze-server` 指定 時 runtime download 省略 可（test/上級 deploy 向）。

### 界面截图（偽中国語・暗色）

**残高 panel**

![残高 panel](screenshots/panel-zh.png)

**音声設定**

![音声設定](screenshots/voice-zh.png)

**概要**

![概要](screenshots/about-zh.png)

- **托管経路 検証（2026-12-23）**：Debian 12 container（非 NixOS Linux x64）実 download→起動→MP3 合成 検証（CPU fallback backend）；Debian sid container（Mesa 26.3.2、`/dev/dri` + `/dev/kfd` 透過）Vulkan0 backend 補驗（初回音声 143 ms、MP3 200/18480 bytes）。[breeze-managed-validation.md](breeze-managed-validation.md) 参照。

### 概要 與 開発者 mode

- **概要**：設定 第 3 標籤 版・作者・repo・license・DSH 互換範囲・設定 file・開発者 mode 状態 表示。版本号 7 回連続 click（2 秒内、Android 式）隠 開発者 標籤 解放。
- **開発者 menu**：内側標籤「音声」（旧音声診断：朗読 button 注入 一時停止、DOM / console / plugin 状態 debug 情報 export、開発者 option reset；開発者 page 上部「開発者 mode」master switch オフ 時 lock、再 版本号 7 連打 必要）與「界面」（ピーク / オフピーク 強制、法定祝日 theme 強制（7 祝日 + 汎用 fallback / オフ、各祝日配色 與 panel 全体 theme 化 確認）、残高 / 使用量 有効・無効 強制 與 debug 数値、界面 debug 情報 與 HUD、button 切替；脱敏 browser login scan 状態：件数・path label・所要時間・階層 のみ、token 値 含 不）。
- **button 表示**：何れ 開発者 option 有効時、設定 button 文字「⚙ 設定」→「開発者モード」変更。option 此 browser localStorage 只 保存。
- **強制無効**：設定 file `"devMode": false`（NixKits `services.dsh-voice.devMode = false` 宣言的 書込）或 `DSH_API_BALANCE_DEV_MODE=0` 設定時、開発者 標籤 非表示・option 無効、版本号 連打 時 強制無効 旨 只 表示。

## 無障礙声明

本 plugin 狐莉 小爪 無障礙輔助 下 開発：小爪 UI・screenshot 朗読、操作・検証 補助、設計・受入 狐莉 担当。

製品界面 **WCAG 2.2 AA** 自審 完了（axe-core 自動 scan + 鍵盤/焦點/目標尺寸/重排/動画/contrast 検査、中文 / English / 日本語・淺色/深色 対応）：A/AA 56 項目 中 47 項目 通過、9 項目 該当 無。報告 [accessibility-audit.md](accessibility-audit.md)・機械可読結果 [wcag-audit.json](wcag-audit.json) 参照；`npm test` 報告 與 現行 source 一致 検査（界面変更後 `npm run audit:wcag` 再実行）。範囲・限界 報告 参照：DSH host page・外部 charge page 対象外、保守者 自監査 第三方認証 非。障壁 [GitHub Issues](https://github.com/Kihara777/dsh-api-balance/issues) 反饋。

## 導入

4 方式 中 **一 選択**——何れ 同一 `api-balance` entry id 登録、併用 不。

### 方式 A：npm（推奨）

```bash
dsh plugin --profile web add @kihara777/dsh-api-balance
# 版本固定 場合
dsh plugin --profile web add @kihara777/dsh-api-balance@0.4.0-rc.1.2
```

package 的 `dsh.bundle` `cordis.patch.yml` 指、導入後 profile layer 有効化。
削除 `dsh plugin --profile web remove @kihara777/dsh-api-balance`。

### 方式 B：GitHub 源码（main 不安定版）

```bash
dsh plugin --profile web add github:Kihara777/dsh-api-balance
```

再現可能 版本 必要 場合 npm 或 NixKits 固定 package 使用。`main` 開発中、再現性 保証 不。

### 方式 C：宣言的（NixKits module）

```nix
{
  nixkits.dsh.plugins.packages = [{
    # 安定版：NixKits npm package 固定（0.4.0-rc.1.2）
    package = pkgs.dsh-api-balance;
    # 最新版/本地開発：GitHub main 自 build
    # package = pkgs.dsh-api-balance-unstable;
    id = "api-balance";
    name = "@kihara777/dsh-api-balance";
    # config 任意：
    #   apiKeyEnv = "DEEPSEEK_API_KEY";   # credential-ref
    #   baseURL = "https://api.deepseek.com";
    #   browserScan = true;               # 本機瀏覽器自動掃描
    #   browserScanIntervalMs = 21600000; # 掃描節流（預設 6 時間）
  }];
}
```

**方式 A/B/D 併用 不**——同一 entry id 重複登録。

> 任意 OS 方式 A/B install 可；NixKits NixOS module 只 plugin 與 設定 系統設定 書込（音声部分 同 `config.json`）；非 NixOS 同 設定 schema 音声 service 利用 可。

> 再現性：方式 A npm 精確版本、方式 C Nix 固定；方式 B git 経由 `flake.lock` 固定 無。

### 方式 D：plugin index（DSH 発見頁）

DSH「plugin → 実験的 plugin → 自訂 plugin index」開、**発見 → index source 追加**：
`https://kihara777.github.io/NixKits/index.json`、`@kihara777/dsh-api-balance` 検索 安裝（確認框 version 来源 npm registry 確認）。

**方式 A/B/C 併用 不**——同一 entry id 重複登録。

## 注意

- 残高數據 DeepSeek 官方 API、用量數據 platform 制御台内部 API 由来——認証方式異（API 鍵 / platform 会話 token）、一方欠時該当視図 error 非表示未登録状態表示。
- 自動掃描本機瀏覽器登録済 token 限定読取、瀏覽器外數據不採集。token file `0600` 権限落盤。
- 面板頁面級 overlay（document 級 fixed portal、会話区域 clip 不、横屏/窄幅均画面外出不）；高度「錨点上方可用空間」自動 clamp（手機横屏 top bar 遮蔽回避）；幅與高 皆由現表示内容実測駆動——tab・page・設定視図切替時、該内容自然幅 再適応（上限 錨点左側空間與 viewport 決定、固定 px 上限無）；可用幅不足時内容自動折行、横 scroll 不、溢出 面板自身縦 scrollbar 承载。
- 面板高度 内容変化時 220ms 非線形 transition（「用量 ↔ 余額」切替、余額數據到着 追従；進行中 transition 次変化時 現在値 引継）：高度 実測 後 CSS 補間、瞬間 jump 不；系統「減少動態効果」有効時 即時 jump。最大高度 超 内容 従来通 面板内部 scroll、transition 高度 限定 作用。面板 **表示 / 非表示** 同一時間軸（不透明度 + 右下 微拡大）使用：開時 非表示状態 mount 後 表示 切替（否則 補間起点 無）、閉時 遷移終了迄 DOM 残置。急速 開閉 現在値 続。
- 全 transition（翻頁区域高度、面板高度、頁移動）系統「減少動態効果」**意図的尊重**：有効時 animation 不 即時 jump——前庭敏感 利用者 為 取捨、**故障 非**。Android「設定 → 無障礙 → 動画削除」（或 開発者 option 動画倍率 0）確認可。「animation 見 不」報告時、先 此処 見、後 code 疑。

### 設定存儲層

界面與朗読偏好（語音提醒、turn 終了時 自動朗読、朗読速度、browser 音声 fallback、Enter 改行 + Shift+Enter 送信交換、mobile 会話切替時 keyboard 抑止等）為**瀏覽器 localStorage 状態**：毎瀏覽器独立、既定有効、插件 `⚙ 設定` panel 内切替即時永続化。Breeze model 與 clone 音色 host 側（model 状態 / `DSH_HOME` file）保存。此等 DSH host 設定系統（`settings.register` / `settings.yaml`）**不経由**、故 `nixkits.dsh.settings` 此等文書化 override **提供無**——此類「毎瀏覽器偏好」device 別 panel 内設定。host 側插件参數（`apiKeyEnv` / `baseURL` / `browserScan` / `browserScanIntervalMs`）依然 `nixkits.dsh.plugins.packages[].config` 声明設定。

### 上流提案與生態

- 本插件 曾 対 host `StatsLine` 会話統計条 **横 scroll** 最適化 施（mobile / 縦向 touch 及 大字体環境向、省略記号切詰代 行内 scroll 全可視）、上流 提案 也 為：GitHub Discussion [deepseek-ai/deepseek-harness #5458](https://github.com/deepseek-ai/deepseek-harness/discussions/5458)。**該最適化 已停用**——官方 UI 統計条 click 可能 pill 化（上文「底部統計条」参照）、行内 scroll 不要 成；提案 歴史記録 残置。
- PR 準備済変更本 repo fork `Kihara777/deepseek-harness` branch `draft/statline-overflow-scroll` 所在（local commit `e5ece63`、`packages/client/ui-chat` 下 3 書類 — CSS・TSX・component test 2 件変更）。上流外部 PR 受入開始次第正式 PR 昇格可。插件側上流挙動追従後、host `.root` runtime style 注入撤去可。
- 本 repo 公式 `dsh-plugin` 生態 topic 付與済、plugin 生態内発見容易。

## 安全

安全政策（**評価済 外部 報告一覧** 含——誤検知 再受理 不）[`SECURITY.pcn.md`](SECURITY.pcn.md) 参照。
