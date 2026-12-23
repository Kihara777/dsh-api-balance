# 插件托管 Breeze 运行时 — 非 NixOS Linux x64 验证记录

- **日期**：2026-12-23（JST）
- **目的**：验证 `lib/breeze-runtime.js` 的托管路径（下载运行时 → 校验 → 启动 → 健康检查 → MP3 合成 → 停止）在非 NixOS Linux x64 环境可用，作为 0.3.0-rc.4.1 及后续 0.3.0-rc.4.2 修订的发布前验证；并补验 GPU/Vulkan 后端。
- **结论**：**通过（Debian 12 CPU 回退后端；Debian sid Vulkan 后端另见下节）**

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



## GPU/Vulkan 后端补验（2026-12-23，Debian sid 容器）

| 项 | 值 |
|---|---|
| 容器镜像 | `debian:sid-slim`（Debian GNU/Linux forky/sid，glibc 2.44-6） |
| Mesa / Vulkan | `mesa-vulkan-drivers` 26.3.2-2（`radeon_icd.json`）；`libvulkan1` 1.4.363.0-1 |
| 设备透传 | Docker `--network host --device /dev/dri/renderD128 --device /dev/dri/card1 --device /dev/kfd`（宿主 AMD Radeon 8060S / Strix Halo） |
| 运行时 | 容器内从官方 GitHub release 下载 v0.1.7 `linux-x64-vulkan` tarball：72,505,162 bytes，解压出官方 `breeze-server` |
| 模型 | 只读挂载宿主 q8_0：3,568,844,480 bytes；`nix hash file` = `sha256-oCvMS2mwYBAycn+AQMSUIUmxtzqg9pAi/lqqao8O+Hk=`，与 `BREEZE_MODEL_CATALOG` 的 q8_0 一致（本次未在容器内重新下载） |

结果：

```
vulkaninfo: deviceName = AMD Radeon 8060S Graphics (RADV STRIX_HALO), apiVersion = 1.4.363, driverName = radv
health: {"status":"ok","sample_rate":24000,"ws_port":18612}
backend: Vulkan0, sample rate: 24000
POST /v1/audio/speech -> 200 audio/mpeg, 18480 bytes, magic fffb64c4
first audio 143 ms
```

- **结论**：GPU/Vulkan 后端在非 NixOS 容器中**通过**（官方 v0.1.7 二进制 + q8_0 模型，启动、健康检查、MP3 合成、停止/释放均成功；`VK_ICD_FILENAMES`/`VK_DRIVER_FILES` 指向 `/usr/share/vulkan/icd.d/radeon_icd.json`）。
- **踩过的坑**：
  - Debian 12 bookworm 的旧 Mesa（radv）不认 Strix Halo：`amdgpu: unknown (family_id, chip_external_rev): (150, 193)` → `failed to initialize winsys (VK_ERROR_INITIALIZATION_FAILED)`，Breeze 回落到 CPU（CPU 路径仍可合成）。需要较新的 Mesa（本次为 26.3.2）。
  - 把宿主 Nix 版 Mesa 26.3.2 挂进 bookworm 容器也失败：其 `libvulkan_radeon.so` 需要更新的 glibc（`GLIBC_ABI_GNU2_TLS` 缺失）。
  - 除了 `/dev/dri/renderD128`/`card1`，AMD 还需要透传 `/dev/kfd`。
- **范围限制**：本次 GPU 补验直接运行官方 v0.1.7 `breeze-server` 二进制并完成真实 HTTP 合成，未在 sid 容器里重跑 `lib/breeze-runtime.js` 控制器或完整 DSH 设置页；控制器层的下载/校验/启停已在 Debian 12 CPU 验证中覆盖。模型未在容器内重新下载（宿主缓存文件已按上述 SRI 哈希核对）。

## 未覆盖 / 限制

- Debian 12 容器内 `lastBackend` 为 **CPU**（bookworm 的旧 Mesa 不支持该 GPU）；GPU/Vulkan 已在 Debian sid 容器另行补验通过（见上节），但完整插件 UI 与 `breeze-runtime.js` 控制器在 sid 中的组合尚未重跑。
- 验证在 `createBreezeRuntime()` 控制器层直接进行（真实下载、真实二进制、真实 HTTP 健康检查与合成），没有在容器内启动完整 DSH Web GUI/插件设置页。
- 模型文件由容器内 `curl` 从插件目录中的同一 URL 下载并校验 sha256；插件 UI 的模型切换/下载状态机由 `test/managed-breeze.test.mjs` 的假 server 测试覆盖，未在本容器中走 UI 点击。
- 运行时下载地址与 sha256 固定为 `BREEZE_RUNTIME_VERSION = 0.1.7`；上游发布新版本后需重做此验证。
