# 通用智能体提示词（Breeze）

> 用途：把下面的提示词复制给你的编码智能体，让它按你的平台安装 / 连接 Breeze-TTS-2（或兼容 `/v1/audio/speech` 的远程服务）并写好用量环的语音配置文件。
>
> 插件设置页「⚙ 设置 → 语音 → 模型 → 外部 Breeze 配置提示词」提供同样的三语可复制版本；本文件是给未装插件或从 issue / 仓库直接复制用的独立副本。两份内容由 `test/agent-prompt.test.mjs` 校验同步。

## 中文

```text
你正在协助配置「用量环」插件的外部 Breeze-TTS-2 语音服务（当前平台：{platform}）。如果用户已有可用的 Breeze 服务，可跳过下载与启动步骤，直接写配置并验证。请实际执行下面步骤并报告真实输出；失败时说清原因，不要假装通过。

1. 确认平台：上游 HoppouAI/Breeze-TTS-2.cpp v0.1.7 提供 linux-x64 与 windows-x64 预编译包（Linux 需要 glibc ≥ 2.35、AVX2、Vulkan loader 或 CPU 回落；无 macOS/ARM 预编译）。若当前平台没有预编译包，请先询问用户改用远程的、兼容 `/v1/audio/speech` 的 Breeze 服务，不要硬编不可用的版本。若在容器/WSL 中 Vulkan 不可用而回落到 CPU，请如实报告实际后端。
2. 获取二进制与权重：二进制从官方 GitHub release 下载并校验；模型权重从 https://huggingface.co/HoppouAI/Breeze-TTS-2.cpp 下载（推荐 q8_0，约 3.6 GB）。权重适用 BreezeBlue Research and Non-Commercial License（非商用）；不要把权重提交到任何仓库，也不要用未获同意的参考音频。已有模型/服务可复用。
3. 启动服务：只绑定回环地址（127.0.0.1，默认端口 8605），例如：
   `breeze-server <model.gguf> --host 127.0.0.1 --port 8605 --parallel 2 --split-chars 1000 --voices-dir <voices目录>`
   按用户环境配置自启动（Linux 可选 systemd --user，Windows 可用计划任务/启动脚本，macOS 可用 launchd 或改用远程服务）；不要暴露到外网。可选：用 `breeze-cli <model.gguf> --ref-audio <wav> --ref-text "<逐字文本>" --save-voice <name>` 保存音色（需用户同意）。
4. 验证 `curl http://127.0.0.1:8605/health` 返回 200；记录实际 endpoint 与已保存音色 id（没有就留空，走 voice design）。
5. 写入配置文件 `{configPath}`（JSON，权限 600；NixKits 的 NixOS 声明式配置会生成同一份文件，非 NixOS 按同样字段手写即可，`source` 可省略）：
   {"voice":{"endpoint":"http://127.0.0.1:8605","service":"breeze-tts","id":"<音色 id 或留空>","instruction":"","defaultModel":"<模型文件绝对路径>","modelDirs":"<模型目录>","modelState":""}}
6. 请用户重启或刷新 DSH，打开「用量环 → ⚙ 设置 → 语音 → 模型」确认语音服务可达，再测试朗读。若失败，给出执行的命令、日志与下一步修复建议；不要修改无关配置，不要打印凭据。
```

## English

```text
You are helping set up an external Breeze-TTS-2 voice service for the "Usage ring" plugin (current platform: {platform}). If the user already has a reachable Breeze service, skip the download and start steps and just write the config and verify it. Actually perform each step and report real output; if something fails, say why; do not pretend it passed.

1. Check the platform: upstream HoppouAI/Breeze-TTS-2.cpp v0.1.7 ships linux-x64 and windows-x64 prebuilt archives (Linux needs glibc ≥ 2.35, AVX2, a Vulkan loader or CPU fallback; no macOS/ARM prebuilt). If this platform has no prebuilt archive, ask the user for a remote Breeze-compatible `/v1/audio/speech` service instead; do not force an unusable build. If Vulkan is unavailable in a container/WSL and Breeze falls back to CPU, report the actual backend honestly.
2. Get the binary and weights: download the official binary from GitHub releases and verify its checksum; download weights from https://huggingface.co/HoppouAI/Breeze-TTS-2.cpp (q8_0 recommended, about 3.6 GB). Weights are under the BreezeBlue Research and Non-Commercial License; never commit weights to any repository and use only reference audio the user is allowed to use. Reuse an existing model/service when present.
3. Start the service on loopback only (127.0.0.1, default port 8605), for example:
   `breeze-server <model.gguf> --host 127.0.0.1 --port 8605 --parallel 2 --split-chars 1000 --voices-dir <voices-dir>`
   Configure autostart for the user's environment (Linux: optional systemd --user; Windows: Task Scheduler or a startup script; macOS: launchd or a remote service); never expose it to the network. Optional: save a voice with `breeze-cli <model.gguf> --ref-audio <wav> --ref-text "<exact transcript>" --save-voice <name>` (with user consent).
4. Verify `curl http://127.0.0.1:8605/health` returns 200; record the actual endpoint and saved voice id (leave empty to use voice design).
5. Write `{configPath}` (JSON, mode 600; the NixKits NixOS declarative module generates this same file, and non-NixOS users can hand-write the same fields; `source` is optional):
   {"voice":{"endpoint":"http://127.0.0.1:8605","service":"breeze-tts","id":"<voice id or empty>","instruction":"","defaultModel":"<absolute model file path>","modelDirs":"<models dir>","modelState":""}}
6. Ask the user to restart or refresh DSH, open Usage ring → ⚙ Settings → Voice → Model, check the voice service is reachable, and test read-aloud. If it fails, report commands run, logs and the next fix; do not modify unrelated configuration or print credentials.
```

## 日本語

```text
「用量環」プラグインの外部 Breeze-TTS-2 音声サービスを設定します（現在のプラットフォーム：{platform}）。既存の利用可能な Breeze サービスがある場合は、ダウンロードと起動を省略し、設定ファイルの作成と検証だけを行ってください。各手順を実際に実行し、実際の出力を報告してください。失敗したら理由を説明し、成功したふりをしないでください。

1. プラットフォーム確認：上流 HoppouAI/Breeze-TTS-2.cpp v0.1.7 は linux-x64 と windows-x64 のビルド済みアーカイブを提供しています（Linux は glibc ≥ 2.35、AVX2、Vulkan loader または CPU フォールバックが必要。macOS/ARM のビルド済みはありません）。ビルド済みがない場合は、リモートの `/v1/audio/speech` 互換 Breeze サービスを使うようユーザーに確認し、動かないビルドを無理に作らないでください。コンテナや WSL で Vulkan が使えず CPU にフォールバックした場合は、実際のバックエンドを正直に報告してください。
2. バイナリと重みを取得：公式 GitHub release のバイナリをダウンロードして検証し、重みは https://huggingface.co/HoppouAI/Breeze-TTS-2.cpp から取得します（q8_0 推奨、約 3.6 GB）。重みは BreezeBlue Research and Non-Commercial License に従います。重みをリポジトリへコミットせず、同意を得た参照音声だけを使ってください。既存のモデル/サービスは再利用できます。
3. サービスをループバックのみ（127.0.0.1、既定ポート 8605）で起動します。例：
   `breeze-server <model.gguf> --host 127.0.0.1 --port 8605 --parallel 2 --split-chars 1000 --voices-dir <voices ディレクトリ>`
   ユーザー環境に合わせて自動起動を設定します（Linux は任意で systemd --user、Windows はタスク スケジューラ/起動スクリプト、macOS は launchd またはリモートサービス）。ネットワークへ公開しないでください。任意：`breeze-cli <model.gguf> --ref-audio <wav> --ref-text "<正確なテキスト>" --save-voice <name>` で音色を保存できます（ユーザーの同意が必要）。
4. `curl http://127.0.0.1:8605/health` が 200 を返すことを確認し、実際の endpoint と保存した音色 id（なければ空欄で voice design）を記録します。
5. 設定ファイル `{configPath}` に書き込みます（JSON、権限 600。NixKits の NixOS 宣言設定も同じファイルを生成します。非 NixOS では同じフィールドを手書きしてください。`source` は省略可能です）：
   {"voice":{"endpoint":"http://127.0.0.1:8605","service":"breeze-tts","id":"<音色 id または空>","instruction":"","defaultModel":"<モデルファイルの絶対パス>","modelDirs":"<モデルディレクトリ>","modelState":""}}
6. ユーザーに DSH の再起動または再読み込みを依頼し、「用量環 → ⚙ 設定 → 音声 → モデル」で音声サービスが到達可能であることを確認してから朗読をテストしてもらいます。失敗したら実行コマンド、ログ、次の修正案を報告してください。無関係な設定を変更したり、認証情報を出力したりしないでください。
```
