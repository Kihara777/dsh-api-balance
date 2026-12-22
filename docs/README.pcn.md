# dsh-api-balance

[中文](README.md) | [English](README.en.md) | [日本語](README.ja.md) | 偽中国語

API 用量残高插件（DeepSeek Harness）——webui 用量圓環（送信按鈕左 上下文使用量表示）弾出面板「用量 / 余額」標籤切替提供。

> [!NOTE]
> 由于维护者（狐莉）患有罕见的视网膜色素变性（锥杆营养不良15型）疾病，并経中华人民共和国残疾人联合会认证属于一级视力残疾，暂时无法独立完成 NPM 软件包提交流程，故本仓库暂时不会提供 npm 打包。我们（狐莉与小爪）対此引起的不便表示抱歉，该问题终有一天会得到解决，但十分遗憾可能并不是现在立刻马上。在此之前，辛苦各位使用者通過 GitHub 源码安装（详见文档）。当然，这位用戸，可以耽误您一点时间吗嘛？请允许我向您介绍我们声明式和可复现的 NixOS 以及更加符合狐莉美学的 nix flake 安装方案。（乖巧

## 基本情報

| 項目 | 値 |
|------|-----|
| 類型 | DSH Host + Client 插件 |
| package 名 | `@kihara777/dsh-api-balance` |
| 版 | `0.1.1` |
| 許可 | MIT |
| 數據來源 | DeepSeek 公式 `GET /user/balance`（API 鍵認証）+ platform 制御台用量 API（platform 会話 token 認証） |

## 功能

- **用量**：原内容（上下文占有率與内訳）
- **状態**：面板 第三頁。`status.deepseek.com` 代理——該站 公開 JSON API 無（`api/v2/*` 全部 404）、`access-control-allow-origin` 返 不 故、両呼出 宿主経由。主視図 各服務 稼働率 與 30 日帯（影響度 応 緑 / 黄 / 橙 / 赤）、「会話服務」三個 子組件 展開 可。第二頁 履歴 事件、更新 可、末尾 到達 時 自動 続読、最後 到達 表示。**残高 取得 失敗 時 自動的 此頁 切替**、失敗理由 表示
- **円環表示**：下部 使用量円環 横 百分率 後 帳戸 残高 併記（`58% - ¥213.60`）。残高 取得 不能 時 百分率 只 表示、偽 数値 出 不
- **余額**：當前 API KEY 帳戸情報（鍵末尾、残高可否、通貨別総残高 / 充値残高 / 付與残高）、消耗明細與用量図表——消耗明細同一区域水平翻頁（1 頁目：当日 / 当月 / 30 日、2 頁目：模型別内訳 + 日別 / 月別 chart）、上方類手機主屏幕頁面指示 dot（tap 可、横 drag / swipe 翻頁）、区域高度 當前頁内容 応 自動増減（切頁即回収、220ms 非線形 transition 付、drag 或 連続切頁 中斷 可；系統「減少動態効果」有効時 即時 jump）、自身 scroll 不（全内容 面板自身縦 scroll 依存）
- 宿主側 30 秒 TTL 緩存；API 鍵 `credentials` service `apiKeyEnv`（預設 `DEEPSEEK_API_KEY`）解決、進程環境変數回退

### platform token 取得（二段、全自動優先）

- **本機瀏覽器自動掃描（預設有効）**：宿主本機 Chromium 系瀏覽器（Edge / Chrome / Brave / Chromium / Vivaldi / Opera、全 Profile）`Local Storage/leveldb` 読取、LevelDB 表構造精確解析（footer → index → 數據 block → snappy 解凍 → entry 走査）`userToken` 取出（解析失敗時生 byte 啓発式回退）、初命中 `$DSH_HOME/api-balance-token`（0600）保存。本機瀏覽器一度 platform 登録済即無感取得；節流預設 6 時間最多一回（`browserScanIntervalMs` 設定可、`browserScan = false` 無効）、token 失効（40003/401）後次回 query 即再掃描。
- **未登録検出與登録案内**：scan 不命中時面板「platform 未登録」prompt 自動表示——「前往登録」新標籤開登録頁、polling token 自動取得。手動輸入 prompt 内二級 option 限定（登録不要時備）。接続後灰顯「✓ 登録済」按鈕與 token 取得元（本機瀏覽器自動取得 / 手動連接）表示、手動更新毎 token 未取得時自動快掃登録状態確認——按鈕操作不要。

### 界面設定（⚙ 設定 → 界面）

設定 独立 dialog 非：panel 右上「⚙ 設定」押時、**同一 panel 其場 拡張** 設定視図 化（幅 `min(520px, 94vw)` 迄、高度 内容 追従）。「戻」 元視図 與 尺寸 縮。panel 自身 表示/非表示 亦 220ms 非線形 transition（不透明度 + 右下 微拡大）、急速 開閉 現在値 続（再播放 不）。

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

DeepSeek 現行峰谷課金規則（官方価格頁脚注）：**峰 = 週一〜週五 北京時間 09:00–12:00、14:00–18:00、其余（週末終日含）低谷価格**。峰時間帯：用量環（送信 key 左円形按鈕）、用量頁 context 進捗 bar 與各明細色塊、更新/load 動画、使用量 chart 一括紅色系表示——chart 内各 model 異紅 tone（紅但区分可、図例同同期）維持、chart 標題横赤「峰時課金」badge 表示（hover 時間帯説明）。紅表示官方峰時間帯合致自動入/解除（30 秒毎境界再検査）、手動更新不要。峰開始與終了両方通知自働再生（pack `peak` / `peakEnd` segment 優先、無時 TTS 回退）。「余額」標籤 click（手動更新）挨拶音声後峰提示追加（pack `peak` segment 優先、無時 TTS 回退）。

### 音声放送

使用量 chart「日別 / 月別」切替按鈕 click 時対応視図音声使用量放送（pack segment + TTS 數字連結）。内容：入（未命中輸入）、缓存命中、出、金額（幣種）——官方使用量頁分項基準一致。放送語言與音色 DSH 界面語言（zh / en）追従。「⚙ 設定 → 音声」標籤備：

- 自動放送 switch（残高閾値下通知、30 分 rate 制限）
- TTS backend 選択（瀏覽器内蔵 / 自訂 TTS API——host 経由 proxy CORS 回避、URL template placeholder `{text}` `{lang}` `{rate}`）
- **音色選択**（既定「自動」：界面言語**與実際 話 変体** 以 選——普通話 要求 普通話 音色 之内 的 選、広東語 音色 不 選。panel 実際 使用 音色 表示。特定 音色 指名 指定 亦 可能、engine 勝手 別 言語 読 場合 無条件 効 唯一 出口）
- 音声 pack library 管理（複数 zip import、行 click 使用 pack 切替、複数選択一括削除；各 pack 展開「音声試聴」——該 pack 対応全音声一条毎試聴可；`$DSH_HOME/api-balance-voicepack/` 保存全 device 共有）
- 「音声 pack 管理」次級 menu 内作成器（瀏覽器録音或音声 file import、録音中可視化浮窗與 sample text 表示、言語跨録音可能、打包 download / compile 適用）

#### Breeze model 與 clone 音色（2026-12-22）

- **model**：「使用 default（NixOS 宣言）」従 `services.dsh-voice.breeze.model`；其余 選択肢 Breeze-TTS-2 公式 repo 量化 variant（`f16` / `q8_0` / `q8_0-dd2` / `q8_0-dd4` / `q6_k` / `q4_k` / `q4_k-dd2`）、公式 download URL 與 sha256 内蔵、user path 入力不要、variant 選択のみ。初回選択時 `~/.local/share/breeze-tts/models/` へ download・検証、状態 file 書、user 級 `breeze-tts` 再起動（UI download 進捗/再起動中 表示）；失敗時 切替前 model rollback、半端 file 残 不。
- **音色**：「使用 default 音色（NixOS）」従 `services.dsh-voice.voiceId`（default `g41`、`DSH_VOICE_ID` 経由 插件 渡）；「自訂 clone 音色」参照 WAV 與逐字文本 upload、保存即時有効。参照音声/文本 `$DSH_HOME/api-balance-voice-clone.{wav,txt}`（0600）のみ保存、Nix store 不入；model 切替 克隆音色 削除不、随意 default 戻可。

> **自訂 TTS proxy 的 SSRF 防護**：host proxy 僅 `http(s)` target 受付、loopback / private / link-local / 予約 address（DNS 解決結果含）拒否——`localhost`、`10.x`、`192.168.x`、`169.254.169.254`（cloud metadata）、`*.internal` 等一律 400。転送可能 自訂 request header 内容 negotiation 系（`content-type` / `accept` / `accept-language` / `user-agent`）限定。

#### 音声 pack 形式指南

音声 pack **zip archive**（配布共有便利）、`manifest.json` 與音声 file 含。面板「⚙ 設定 → 音声」.zip import 即有効、削除即預設全文 TTS 放送復帰。

zip 構造：

```
voice-pack.zip
├── manifest.json
└── audio/
    ├── dead.mp3
    ├── low.mp3
    └── …
```

```json
// manifest.json
{
  "format": "dsh-api-balance-voice-pack",
  "version": 1,
  "name": "我的 pack",
  "lang": "zh-CN",
  "segments": {
    "dead": "audio/dead.mp3",
    "low": "audio/low.mp3",
    "peak": "audio/peak.mp3",
    "peakEnd": "audio/peakEnd.mp3",
    "today": "audio/today.mp3",
    "month": "audio/month.mp3",
    "inLabel": "audio/inLabel.mp3",
    "outLabel": "audio/outLabel.mp3",
    "cacheHitLabel": "audio/cacheHitLabel.mp3",
    "costLabel": "audio/costLabel.mp3",
    "tokenUnit": "audio/tokenUnit.mp3",
    "suffix": "audio/suffix.mp3",
    // 任意：挨拶音声配列（頁面更新時 random 再生）
    "greetings": ["audio/greet0.mp3", "audio/greet1.mp3"]
  }
}
```

| segment | 用途 |
|------|------|
| `dead` | 残高不足警告全文 |
| `low` | 低残高警告全文 |
| `peak` | 峰時課金提示（挨拶音声後追加） |
| `peakEnd` | 峰時課金終了提示（紅表示自動解除時再生） |
| `today` | 「当日消耗」放送 prefix |
| `month` | 「当月消耗」放送 prefix |
| `inLabel` | 「入」標籤 |
| `outLabel` | 「出」標籤 |
| `cacheHitLabel` | 「缓存命中」標籤 |
| `costLabel` | 「金額」標籤 |
| `tokenUnit` | 数字後単位（例「個 token」、再利用可） |
| `suffix` | 放送結尾 |

全 segment 任意：欠落 segment 放送時 TTS 回退。面板呈現與官方使用量頁基準一致：「入」未命中輸入限定計上、缓存命中別列（token 與金額數據官方 API 日粒度 bucket 取得、二次合算不）。作成器 sample text 預設 TTS 兜底文案一字不差（録音 pack 預設 TTS 体験接近保証）；動的數字（token 数、金額與幣種）當前 TTS backend 合成、「pack segment + TTS 數字」順連結。任意 `greetings` file 路配列（0–32 個）：音声放送有効時、「余額」標籤 click（手動更新）毎 random 一個挨拶/着地音再生。挨拶音声無時 TTS 挨拶 pool random 再生。

**作成與共有**：「設定 → 音声 → 音声 pack 管理」→「音声 pack 作成」作成器開——先 pack 語言（zh-CN / en / ja）選択（sample text 與 manifest `lang` 決定、言語跨録音可能）；segment 逐段瀏覽器 mic 録音、挨拶 list 逐条録音（「添加挨拶」list 拡張、✕ slot 削除、sample text 預設 TTS 挨拶 pool 対応）；或 local 音声 file import。録音中右下可視化浮窗（level meter + 経過時間 + sample text + 停止/破棄）表示。完了後「打包 download」共有 zip 生成、「compile & 適用」本機 library import 即適用可。音声 pack import 済時、初回編集時上書警告表示確認必要（session 内一回）。

**制約**：segment key `[A-Za-z0-9_-]{1,32}`；segments ≤ 32 個、greetings ≤ 32 個（zip entry 合計 ≤ 64）、音声 1 file ≤ 2 MB。音声 mp3 / wav / ogg / webm 推奨、1 segment 2 秒以内、22.05/44.1 kHz mono。動的部分（残高數字、token 数等）pack 不含——當前 TTS backend（瀏覽器内蔵或 host 経由 proxy 自訂 TTS API）実時合成、「pack segment + TTS 數字」順連結完全放送。

## 導入

本 plugin 二 導入方式 対応。**NixOS 利用者 宣言的方式 推奨**（版本 Nix 固定、system 世代 共 更新、再現可能）。他 DSH 利用者 `dsh plugin add` 利用可能。**何方 一 選択**——両者 同一 `api-balance` entry id 登録。

### 方式 A：宣言的（NixOS module、推奨）

```nix
{
  nixkits.dsh.plugins.packages = [{
    package = pkgs.dsh-api-balance;
    id = "api-balance";
    name = "@kihara777/dsh-api-balance";
    # config（任意）：
    #   apiKeyEnv = "DEEPSEEK_API_KEY";   # credential-ref
    #   baseURL = "https://api.deepseek.com";
    #   browserScan = true;               # 本機瀏覽器自動掃描
    #   browserScanIntervalMs = 21600000; # 掃描節流（預設 6 時間）
  }];
}
```

### 方式 B：`dsh plugin add`（DSH native）

```bash
dsh plugin --profile web add 'github:Kihara777/NixKits#path:packages/dsh-api-balance'
```

package 的 `dsh.bundle` `cordis.patch.yml` 指、導入後 profile layer 有効化。削除 `dsh plugin --profile web remove @kihara777/dsh-api-balance`。

> **`name` 相対 path 理由**：patch 登録 包名 非 `./lib/index.js`。bundle entry 名 `./` 開始 場合、dsh 其 **patch 同目録** 絶対 `file://` URL anchor。裸 包名 書 場合 dsh install tree 自解決、本 package 其処 不存在 故 `Cannot find package` 失敗——pnpm package dsh tree 非 profile 目録 配置 故。

> **版本 再現性**：方式 B git 経由 解決、**`flake.lock` 固定 受 無**。再現可能 環境 必要 場合 方式 A 使用。

## 注意

- 残高數據 DeepSeek 官方 API、用量數據 platform 制御台内部 API 由来——認証方式異（API 鍵 / platform 会話 token）、一方欠時該当視図 error 非表示未登録状態表示。
- 自動掃描本機瀏覽器登録済 token 限定読取、瀏覽器外數據不採集。token file `0600` 権限落盤。
- 面板頁面級 overlay（document 級 fixed portal、会話区域 clip 不、横屏/窄幅均画面外出不）；高度「錨点上方可用空間」自動 clamp（手機横屏 top bar 遮蔽回避）；幅與高 皆由現表示内容実測駆動——tab・page・設定視図切替時、該内容自然幅 再適応（上限 錨点左側空間與 viewport 決定、固定 px 上限無）；可用幅不足時内容自動折行、横 scroll 不、溢出 面板自身縦 scrollbar 承载。
- 面板高度 内容変化時 220ms 非線形 transition（「用量 ↔ 余額」切替、余額數據到着 追従；進行中 transition 次変化時 現在値 引継）：高度 実測 後 CSS 補間、瞬間 jump 不；系統「減少動態効果」有効時 即時 jump。最大高度 超 内容 従来通 面板内部 scroll、transition 高度 限定 作用。面板 **表示 / 非表示** 同一時間軸（不透明度 + 右下 微拡大）使用：開時 非表示状態 mount 後 表示 切替（否則 補間起点 無）、閉時 遷移終了迄 DOM 残置。急速 開閉 現在値 続。
- 全 transition（翻頁区域高度、面板高度、頁移動）系統「減少動態効果」**意図的尊重**：有効時 animation 不 即時 jump——前庭敏感 利用者 為 取捨、**故障 非**。Android「設定 → 無障礙 → 動画削除」（或 開発者 option 動画倍率 0）確認可。「animation 見 不」報告時、先 此処 見、後 code 疑。

### 設定存儲層

界面與語音設定（語音提醒、Enter 改行 + Shift+Enter 送信交換、mobile 会話切替時 keyboard 抑止、TTS backend）為**瀏覽器 localStorage 状態**：毎瀏覽器独立、既定有効、插件 `⚙ 設定` panel 内切替即時永続化。此等 DSH host 設定系統（`settings.register` / `settings.yaml`）**不経由**、故 `nixkits.dsh.settings` 此等文書化 override **提供無**——此類「毎瀏覽器偏好」device 別 panel 内設定。host 側插件参數（`apiKeyEnv` / `baseURL` / `browserScan` / `browserScanIntervalMs`）依然 `nixkits.dsh.plugins.packages[].config` 声明設定。

### 上流提案與生態

- 本插件 曾 対 host `StatsLine` 会話統計条 **横 scroll** 最適化 施（mobile / 縦向 touch 及 大字体環境向、省略記号切詰代 行内 scroll 全可視）、上流 提案 也 為：GitHub Discussion [deepseek-ai/deepseek-harness #5458](https://github.com/deepseek-ai/deepseek-harness/discussions/5458)。**該最適化 已停用**——官方 UI 統計条 click 可能 pill 化（上文「底部統計条」参照）、行内 scroll 不要 成；提案 歴史記録 残置。
- PR 準備済変更本 repo fork `Kihara777/deepseek-harness` branch `draft/statline-overflow-scroll` 所在（local commit `e5ece63`、`packages/client/ui-chat` 下 3 書類 — CSS・TSX・component test 2 件変更）。上流外部 PR 受入開始次第正式 PR 昇格可。插件側上流挙動追従後、host `.root` runtime style 注入撤去可。
- 本 repo 公式 `dsh-plugin` 生態 topic 付與済、plugin 生態内発見容易。

## 安全

安全政策（**評価済 外部 報告一覧** 含——誤検知 再受理 不）[`SECURITY.pcn.md`](SECURITY.pcn.md) 参照。
