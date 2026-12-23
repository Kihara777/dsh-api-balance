# 插件托管 Breeze 运行时 — 非 NixOS Linux x64 验证记录

- **日期**：2026-12-23（JST）
- **目的**：验证 `lib/breeze-runtime.js` 的托管路径（下载运行时 → 校验 → 启动 → 健康检查 → MP3 合成 → 停止）在非 NixOS Linux x64 环境可用，作为 0.3.0-rc.4.1 及后续 0.3.0-rc.4.2 修订的发布前验证。
- **结论**：**通过（CPU 后端）**

## 环境

| 项 | 值 |
|---|---|
| 容器镜像 | `debian:bookworm-slim`（Debian GNU/Linux 12, glibc 2.36） |
| 运行方式 | Docker（host network，挂载 `/dev/dri`） |
| Node | v24.22.1（官方 linux-x64 二进制，容器内运行） |
| 插件代码 | `lib/breeze-runtime.js`（来自当前 `main`，只读挂载） |
| 平台检测 | `detectNixOs() === false`，`supportInfo()` → `{supported:true, reason:null, platform:"linux", arch:"x64", nixos:false}` |
| 预检 | `preflight()` 通过（glibc ≥ 2.35、AVX2） |
| 安装包 | 容器内 `apt-get install ca-certificates curl tar xz-utils libvulkan1 mesa-vulkan-drivers libgomp1 libstdc++6 libgcc-s1 libc6` |

## 步骤与证据

| 步骤 | 结果 |
|---|---|
| 运行时下载/校验/解压 | `runtime.installRuntime()` 成功；`0.1.7` 运行时（sha256 与 `BREEZE_RUNTIME_SHA256` 一致）7.967 s；二进制 `/work/data/runtime/0.1.7/breeze-server` |
| 模型下载与校验 | 容器内从 HuggingFace 下载 `breeze-tts-2-q8_0.gguf`：3,568,844,480 bytes（5 分 07 秒），sha256 与 `BREEZE_MODEL_CATALOG` 一致 |
| 配置 | `{enabled:true, port:18605, model:"q8_0", licenseAccepted:true}` |
| 启动 | `runtime.start()` 成功；约 26.9 s 后 `/health` 返回 `{status:"ok", sample_rate:24000, ws_port:18606}`；`lastBackend: "CPU"` |
| 合成 | `POST /v1/audio/speech`（`{model:"tts-1", input:中文测试句, response_format:"mp3"}`）→ HTTP 200 `audio/mpeg`，75,360 bytes，MP3 帧头 `fffb64c4`，约 18.6 s |
| 停止/释放 | `runtime.stop({disable:false})` → `state:"stopped"`；`runtime.dispose()` 完成，无残留子进程 |

证据日志（容器 `docker logs` 过滤后）：

```
[verify] model ready 2026-12-22T22:59:53+00:00 3568844480
os-release: PRETTY_NAME="Debian GNU/Linux 12 (bookworm)" | VERSION_ID="12" | ID=debian
node: v24.22.1 platform: linux arch: x64 detectNixOs: false
model: /work/data/models/breeze-tts-2-q8_0.gguf bytes: 3568844480 sha256_ok: true
support: {"supported":true,"reason":null,"platform":"linux","arch":"x64","nixos":false}
preflight: ok
runtime installed: true binary: /work/data/runtime/0.1.7/breeze-server version: 0.1.7 expected_sha: sha256-+v3nEO7pGQmgmrkKNsDTHIandCoIgljlxJ1Q4dhJ83Y= elapsed_ms: 7967
start status: {"state":"running","port":18605,"lastBackend":"CPU",...}
health: {"status":"ok","sample_rate":24000,"ws_port":18606}
lastBackend: CPU
synth http: 200 audio/mpeg
synth bytes: 75360 magic: fffb64c4
output saved: /work/output.mp3 75360
stop status: {"state":"stopped",...}
disposed
VALIDATION PASS
```

## 未覆盖 / 限制

- 容器内 `lastBackend` 为 **CPU**；宿主机 GPU 未在该容器中启用 Vulkan 设备，因此 **GPU/Vulkan 加速路径**未验证（CPU 回退路径已验证）。
- 验证在 `createBreezeRuntime()` 控制器层直接进行（真实下载、真实二进制、真实 HTTP 健康检查与合成），没有在容器内启动完整 DSH Web GUI/插件设置页。
- 模型文件由容器内 `curl` 从插件目录中的同一 URL 下载并校验 sha256；插件 UI 的模型切换/下载状态机由 `test/managed-breeze.test.mjs` 的假 server 测试覆盖，未在本容器中走 UI 点击。
- 运行时下载地址与 sha256 固定为 `BREEZE_RUNTIME_VERSION = 0.1.7`；上游发布新版本后需重做此验证。
