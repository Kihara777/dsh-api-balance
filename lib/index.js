/**
 * api-balance — API 用量余额插件 for the DeepSeek Harness.
 *
 * 在 webui 用量圆圈（发送按钮左侧的上下文已用显示）弹出面板中提供
 * 「用量 / 余额」标签切换。数据全部来自官方接口：
 *  - 余额：GET api.deepseek.com/user/balance（API key 认证）
 *  - 用量：GET platform.deepseek.com/api/v0/usage/by_api_key/{amount,cost}
 *    （平台会话令牌认证）→ 当日 / 当月 / 30 日内消耗（金额 + token +
 *    分模型明细）
 *
 * 令牌获取（两级，全自动优先）：
 *  1. 本机浏览器自动扫描：直接读取本机 Chromium 系浏览器（Edge / Chrome /
 *     Brave / Chromium / Vivaldi / Opera，各 Profile）的 Local Storage
 *     LevelDB（`Local Storage/leveldb/*.ldb|.log`），提取 base64 候选
 *     （55–85 字符）并逐个发往
 *     GET platform.deepseek.com/api/v0/users/get_user_summary 校验
 *     （code === 0 即有效），命中即落盘——用户在本机浏览器登录过平台
 *     即可无感获取，无需控制台手动粘贴。节流：默认每 6 小时最多扫描
 *     一次；令牌失效（40003/401）后下一次查询立即重扫。
 *  2. 手动一键授权（回退）：client 端「连接平台」按钮打开
 *     platform.deepseek.com/usage 并把一条回传命令写入剪贴板；用户在
 *     平台页控制台粘贴回车，命令读取 localStorage 的 userToken 并 POST
 *     到本插件的 `/api/api-balance/token` 端点（CORS 仅放行
 *     platform.deepseek.com origin）。
 *
 * 令牌只落盘 $DSH_HOME/api-balance-token（0600），绝不回显、绝不入日志。
 *
 * 币种：两个官方接口的响应均自带 currency 字段，host 只做 JSON 归一化与
 * 短 TTL 缓存，client 按币种分组渲染——识别/区分币种由数据天然完成。
 *
 * @module @kihara777/dsh-api-balance
 */
import { credentialRef } from "@deepseek-ai/dsh-credentials";
import {
  readFileSync,
  writeFileSync,
  rmSync,
  readdirSync,
  statSync,
  mkdirSync,
  createWriteStream,
  createReadStream,
  renameSync,
  existsSync,
} from "node:fs";
import { join, basename, dirname } from "node:path";
import { homedir } from "node:os";
import { isIP } from "node:net";
import { execFile } from "node:child_process";
import { lookup } from "node:dns/promises";
import { createHash } from "node:crypto";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import { createBreezeRuntime, BREEZE_RUNTIME_DEFAULT_MODEL } from "./breeze-runtime.js";
import {
  HOLIDAY_SOURCE,
  parseHolidayYear,
  mergeHolidayYears,
  beijingYear,
} from "./holidays.js";

export const name = "api-balance";

export const inject = ["connection", "webServer"];

function loadPluginInfo() {
  try {
    const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
    return {
      name: typeof pkg.name === "string" ? pkg.name : "@kihara777/dsh-api-balance",
      version: typeof pkg.version === "string" ? pkg.version : "0.0.0-unknown",
      author: typeof pkg.author === "string" ? pkg.author : "狐莉和小爪",
      description: typeof pkg.description === "string" ? pkg.description : "",
      license: typeof pkg.license === "string" ? pkg.license : "",
      homepage: typeof pkg.homepage === "string" ? pkg.homepage : "",
      repository: typeof pkg.repository?.url === "string" ? pkg.repository.url : "",
      enginesDsh: typeof pkg.engines?.dsh === "string" ? pkg.engines.dsh : "",
    };
  } catch {
    return {
      name: "@kihara777/dsh-api-balance",
      version: "0.0.0-unknown",
      author: "狐莉和小爪",
      description: "",
      license: "",
      homepage: "",
      repository: "",
      enginesDsh: "",
    };
  }
}

const PLUGIN_INFO = loadPluginInfo();

/** 与 dsh-llm-deepseek 相同的默认环境变量名（credential-ref）。 */
const DEFAULT_API_KEY_ENV = "DEEPSEEK_API_KEY";
/** DeepSeek 官方 API 根地址。 */
const DEFAULT_BASE_URL = "https://api.deepseek.com";
/** 平台控制台根地址（用量接口宿主，有 WAF）。 */
const PLATFORM_BASE_URL = "https://platform.deepseek.com";
/** 平台授权页（用户粘贴回传命令的页面）。 */
const PLATFORM_USAGE_URL = `${PLATFORM_BASE_URL}/usage`;
/** 余额查询接口路径（官方 Get User Balance）。 */
const BALANCE_PATH = "/user/balance";
/** 平台按 API key 的用量接口（token 与金额）。 */
const USAGE_AMOUNT_PATH = "/api/v0/usage/by_api_key/amount";
const USAGE_COST_PATH = "/api/v0/usage/by_api_key/cost";
/** 令牌回传端点（client 授权流程的落点）。 */
const TOKEN_ROUTE = "/api/api-balance/token";
const TOKEN_CLEAR_ROUTE = "/api/api-balance/token/clear";
/** 语音包存取端点（同源；包存 $DSH_HOME/api-balance-voicepack/ 目录全设备共享）。 */
const VOICEPACK_ROUTE = "/api/api-balance/voicepack";
/** 语音包音频服务前缀（音频文件经 URL 引用播放）。 */
const VOICEPACK_AUDIO_PREFIX = "/api/api-balance/voicepack/audio/";
/** 自定义 TTS 代理端点（浏览器 → host → 用户 TTS 服务，规避 CORS）。 */
const TTS_ROUTE = "/api/api-balance/tts";
/**
 * 本地语音端点（2026-11-15）。
 *
 * 与上面的 `TTS_ROUTE` 是**两回事**，别合并：
 *   TTS_ROUTE     用户填任意 URL，host 代它去请求 → **必须**防 SSRF（拒绝回环）
 *   SPEECH_ROUTE  目标固定来自环境变量（`DSH_VOICE_ENDPOINT`）→ 请求方无从影响
 *
 * 为什么要有这条：Breeze-TTS 跑在回环地址上，而 TTS_ROUTE 的 SSRF 防线
 * 恰好拒绝回环。那道防线是对的，**不该为一个功能放宽**；所以另开一条
 * 目标写死的路，而不是把防线拆了。
 *
 * **没有中间层**：她 2026-11-15 否掉了 voice-gateway（「telegram 部分也是
 * 身体的隐私部分，和 telegram 功能打在一个包里」）。所以这里直接连 Breeze。
 *
 * **不再需要包 WAV 头**（2026-11-15）：改用 OpenAI 兼容路径要 `mp3`，
 * 帧格式自带边界，流式也正确。原来那份 `pcmToWav` 保留着但不再调用——
 * 留着的理由是它有一组测试（`test/speak-button.test.mjs` 的兄弟用例）
 * 能当文档看；**真正该删的时候一起删，不要只删一半。**
 */
const SPEECH_ROUTE = "/api/api-balance/speech";
/**
 * 语音服务状态（2026-11-27）。**她问「能不能把 breeze-tts 这套配置打包进来」**，
 * 而这件事真正缺的不是配置搬哪，是**看得见**：
 *
 * 2026-11-23 / 11-25 两次事故，Breeze 静默回落到 CPU 后端，
 * 日志里只留一行 `backend: CPU`，外在表现只有「有点卡」。判据
 * （`develop/check-breeze-backend.mjs`）能喊，但那要有人跑 check-all；
 * 界面上没有任何地方能一眼看到它现在跑在什么后端上。
 *
 * 所以这个端点做三件事：
 *   ① 可达性：/health 通不通、端口是多少
 *   ② **当前后端**：从 user journal 读最近一次 `backend:` 行——那是唯一的事实来源
 *   ③ 配置：模型文件、voices 目录、采样率（来自环境变量与 /health）
 *
 * **不读凭据、不改服务状态**：它只报告。启停按钮留给后面的迭代，
 * 而且启动/重启是 `systemctl --user` 的事，不该让插件替 NixOS 做。
 */
const VOICE_STATUS_ROUTE = "/api/api-balance/voice-status";
/** Breeze 模型/音色配置与克隆音色上传端点。 */
const VOICE_CONFIG_ROUTE = "/api/api-balance/voice-config";
const VOICE_CLONE_ROUTE = "/api/api-balance/voice-clone";
/** 开发者模式只读诊断（版本、配置来源、脱敏的浏览器登录扫描报告）。 */
const DEBUG_STATUS_ROUTE = "/api/api-balance/debug";
const VOICE_CONFIG_FILE = "api-balance-voice-config.json";
const VOICE_CLONE_AUDIO_FILE = "api-balance-voice-clone.wav";
const VOICE_CLONE_TEXT_FILE = "api-balance-voice-clone.txt";
const VOICE_CLONE_MAX_BYTES = 16 * 1024 * 1024;
/**
 * Breeze-TTS-2 官方模型的不同量化分支（2026-12-22 从官方仓库
 * HoppouAI/Breeze-TTS-2.cpp 的 tree API 取到的 lfs.oid 与大小）。
 * 地址与校验值都在这里预设，用户只选分支，不填路径。
 * 首次选择某分支时下载到本机模型缓存目录，校验 sha256 后再切换服务。
 */
const BREEZE_MODEL_URL_BASE = "https://huggingface.co/HoppouAI/Breeze-TTS-2.cpp/resolve/main/";
const BREEZE_MODEL_CATALOG = Object.freeze([
  {
    id: "f16",
    fileName: "breeze-tts-2-f16.gguf",
    sha256: "sha256-23QM1GTXXyY1qJFYbwg8W0Zv1jVCvr2Vf+eJAySwTDU=",
    bytes: 6279630784,
  },
  {
    id: "q8_0",
    fileName: "breeze-tts-2-q8_0.gguf",
    sha256: "sha256-oCvMS2mwYBAycn+AQMSUIUmxtzqg9pAi/lqqao8O+Hk=",
    bytes: 3568844480,
  },
  {
    id: "q8_0-dd2",
    fileName: "breeze-tts-2-q8_0-dd2.gguf",
    sha256: "sha256-xDFV/deD5Fn4THi4j2zZHoM8+LVGSfKJ3nglE57i0ck=",
    bytes: 3322429120,
  },
  {
    id: "q8_0-dd4",
    fileName: "breeze-tts-2-q8_0-dd4.gguf",
    sha256: "sha256-UkjzSDiMt/2QSovePmU4Og+8Vi0v5I18N1zxc3LTdRs=",
    bytes: 3401072320,
  },
  {
    id: "q6_k",
    fileName: "breeze-tts-2-q6_k.gguf",
    sha256: "sha256-DrUd5svM1UscQIGYeXJUrEazy9VcoRdMYw6qxtAQZNM=",
    bytes: 3069969664,
  },
  {
    id: "q4_k",
    fileName: "breeze-tts-2-q4_k.gguf",
    sha256: "sha256-SDQY+7tDj18cCNvisBfkLbDx0SZ2XNP3cthiKjCkkVw=",
    bytes: 2538909376,
  },
  {
    id: "q4_k-dd2",
    fileName: "breeze-tts-2-q4_k-dd2.gguf",
    sha256: "sha256-bWdfjBzkO902hInpyfUqcl6e3iPju/M47FycMdgWnPA=",
    bytes: 2460266176,
  },
]);
/** 调试上报端点（2026-11-15）：让她手机上的 DOM 结构能落到我能读的日志里。 */
const DEBUG_ROUTE = "/api/api-balance/tts-debug";

/**
 * 裸 PCM（s16le）→ WAV。**长度字段必须是真实字节数。**
 * 写 0xFFFFFFFF 会让播放器把时长读成天文数字（Breeze 那边踩过）。
 */
function pcmToWav(pcm, sampleRate = 24000, channels = 1, bits = 16) {
  const byteRate = sampleRate * channels * bits / 8;
  const blockAlign = channels * bits / 8;
  const head = Buffer.alloc(44);
  head.write("RIFF", 0);
  head.writeUInt32LE(36 + pcm.length, 4);
  head.write("WAVE", 8);
  head.write("fmt ", 12);
  head.writeUInt32LE(16, 16);
  head.writeUInt16LE(1, 20);
  head.writeUInt16LE(channels, 22);
  head.writeUInt32LE(sampleRate, 24);
  head.writeUInt32LE(byteRate, 28);
  head.writeUInt16LE(blockAlign, 32);
  head.writeUInt16LE(bits, 34);
  head.write("data", 36);
  head.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([head, pcm]);
}
/**
 * 服务状态端点（2026-11-07）：浏览器 → host → status.deepseek.com。
 *
 * 为什么必须走服务端：那个站没有 `access-control-allow-origin`，页面从 webui
 * 直接 fetch 会被 CORS 拦死。服务端拉 `/feed.rss`（FlashCat Status Page 的订阅源，
 * 它没有公开 JSON API：`api/v2/*` 全 404），解析成 JSON 给前端。
 */
const STATUS_ROUTE = "/api/api-balance/status";
/** 组件可用性端点（状态页主视图）。 */
const STATUS_COMPONENTS_ROUTE = "/api/api-balance/status/components";
/** 历史事件分页端点（「加载更多」用）。 */
const STATUS_EVENTS_ROUTE = "/api/api-balance/status/events";
/** 状态源缓存时长：60 秒（RSS 自己的 cache-control 也是 60）。 */
const STATUS_CACHE_MS = 60 * 1000;
const STATUS_FEED_URL = "https://status.deepseek.com/feed.rss";

/** 状态源缓存：{ at, payload }。60 秒内重复请求不再打上游。 */
let statusCache = null;
/** 组件可用性缓存（和 RSS 分开存，两者刷新节奏不同）。 */
let statusDetailCache = null;
/** 事件分页缓存：key = `${offset}:${limit}`。 */
const statusEventsCache = new Map();

/**
 * 历史事件分页（2026-11-07）：`change/list` 一次给一年内全部事件（实测 69 条），
 * 按 offset/limit 切给前端做「加载更多」。RSS 只有最新的几条，不够翻。
 */
async function loadStatusEvents(offset, limit) {
  const now = Date.now();
  const key = `${offset}:${limit}`;
  const cached = statusEventsCache.get(key);
  if (cached !== void 0 && now - cached.at < STATUS_CACHE_MS) return cached.payload;
  const toSeconds = Math.floor(now / 1000);
  const fromSeconds = toSeconds - 365 * 86400;
  let payload;
  try {
    const data = await fetchStatusJson(
      `${STATUS_API_BASE}/change/list?start_at_seconds=${fromSeconds}&end_at_seconds=${toSeconds}`,
    );
    const items = Array.isArray(data?.data?.items) ? data.data.items : [];
    const events = items.slice(offset, offset + limit).map((item) => ({
      id: item.change_id,
      title: item.title,
      status: item.status,
      publishedAt: item.start_at_seconds,
    }));
    payload = { ok: true, fetchedAt: now, total: items.length, offset, limit, events };
  } catch (error) {
    payload = { ok: false, fetchedAt: now, total: 0, offset, limit, events: [], error: String(error?.message ?? error) };
  }
  statusEventsCache.set(key, { at: now, payload });
  return payload;
}

/**
 * status page 的 id，固定在接口路径里（从页面自己的 XHR 里抓到的）。
 * 这两个接口都没有 `access-control-allow-origin`，只能在服务端拉。
 */
const STATUS_API_BASE = "https://status.deepseek.com/api/status-page/6410630422455";

/** GET 一个 JSON 接口；非 2xx 抛错（由调用方兜成 ok:false）。 */
async function fetchStatusJson(url) {
  const response = await fetch(url, { headers: { accept: "application/json" } });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}

/**
 * 组件可用性（状态页主视图的数据）。
 *
 * 名字来自 `summary/active`（`data.page.components[]` + `sections[]`），
 * 可用性和故障区间来自 `summary/structure`（`component_uptimes` / `component_impacts`）。
 * 两个接口是分开的，所以这里 Promise.all 并发拉、再按 component_id 拼起来。
 * 默认窗口 90 天——够画条带，也不至于让上游一次吐太多。
 */
async function loadStatusDetail() {
  const now = Date.now();
  if (statusDetailCache !== null && now - statusDetailCache.at < STATUS_CACHE_MS) return statusDetailCache.payload;
  const toSeconds = Math.floor(now / 1000);
  const fromSeconds = toSeconds - 90 * 86400;
  let payload;
  try {
    const [active, structure] = await Promise.all([
      fetchStatusJson(`${STATUS_API_BASE}/summary/active`),
      fetchStatusJson(`${STATUS_API_BASE}/summary/structure?start_at_from_seconds=${fromSeconds}&start_at_to_seconds=${toSeconds}`),
    ]);
    const page = active?.data?.page ?? {};
    const uptimes = new Map();
    for (const item of structure?.data?.component_uptimes ?? []) uptimes.set(item.component_id, item.uptime);
    // 区（section）的可用性在另一个表里——`对话服务(Chat Service)` 就是这样一行，
    // 只查 component_uptimes 会显示成空。
    const sectionUptimes = new Map();
    for (const item of structure?.data?.section_uptimes ?? []) sectionUptimes.set(item.section_id, item.uptime);
    const impacts = new Map();
    for (const item of structure?.data?.component_impacts ?? []) {
      const list = impacts.get(item.component_id) ?? [];
      list.push({ from: item.start_at_seconds, to: item.end_at_seconds, status: item.status });
      impacts.set(item.component_id, list);
    }
    const uptimeOf = (id) => {
      if (typeof uptimes.get(id) === "number") return uptimes.get(id);
      if (typeof sectionUptimes.get(id) === "number") return sectionUptimes.get(id);
      return null;
    };
    const buildNode = (id, name) => ({
      id,
      name,
      uptime: uptimeOf(id),
      impacts: impacts.get(id) ?? [],
      children: [],
    });
    // 层级照官方页：顶层是「没有 section 的组件」+「section」（可折叠），
    // section 下的组件挂进 children。官方顺序是独立服务在前、区在后。
    const sectionList = Array.isArray(page.sections) ? page.sections : [];
    const sectionIds = new Set(sectionList.map((item) => item.section_id));
    const componentList = Array.isArray(page.components) ? page.components : [];
    const components = [];
    for (const item of componentList) {
      if (item.section_id && sectionIds.has(item.section_id)) continue;
      components.push(buildNode(item.component_id, item.name));
    }
    for (const section of sectionList) {
      const node = buildNode(section.section_id, section.name);
      node.children = componentList
        .filter((item) => item.section_id === section.section_id)
        .map((item) => buildNode(item.component_id, item.name));
      components.push(node);
    }
    payload = { ok: true, fetchedAt: now, components };
  } catch (error) {
    payload = { ok: false, fetchedAt: now, components: [], error: String(error?.message ?? error) };
  }
  statusDetailCache = { at: now, payload };
  return payload;
}

/** RSS 里的 HTML/实体 → 纯文本。`&#xA;` 是 RSS 里的换行实体。 */
function stripStatusHtml(text) {
  return (
    String(text ?? "")
      .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
      // **先反转义、再剥标签**（2026-11-07 实测踩过）：RSS 的 description 是
      // `&lt;p&gt;&lt;strong&gt;Status:&lt;/strong&gt; resolved&lt;/p&gt;` 这种
      // 转义过的 HTML。先剥标签时还没有真正的 `<`，什么都剥不掉；等反转义之后
      // 标签才出现，于是留下 `<</strong>` 这种残渣，`Status:` 也抓不到。
      .replace(/&#xA;|&#10;/g, " ")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/&amp;/g, "&")
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim()
  );
}

/** 一个 `<item>` 块 → 事件对象。 */
function parseStatusItem(block) {
  const pick = (tag) => {
    const match = new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`).exec(block);
    return match === null ? "" : match[1];
  };
  const description = stripStatusHtml(pick("description"));
  const statusMatch = /Status:\s*([A-Za-z]+)/.exec(description);
  const componentsMatch = /Affected components?:\s*(.+)$/.exec(description);
  return {
    title: stripStatusHtml(pick("title")),
    link: pick("link").trim(),
    status: statusMatch === null ? "unknown" : statusMatch[1].toLowerCase(),
    components: componentsMatch === null ? "" : componentsMatch[1].trim(),
    publishedAt: stripStatusHtml(pick("pubDate")),
  };
}

/**
 * 总体状态：看**最新**那一条事件。
 * `resolved` / `operational` → ok；`investigating` / `identified` / `monitoring` → degraded。
 * 这是粗判——RSS 不直接给「当前状态」，只能从最近一条推断。
 */
function statusStateOf(incidents) {
  if (incidents.length === 0) return "unknown";
  const newest = incidents[0].status;
  if (newest === "resolved" || newest === "operational") return "ok";
  if (newest === "investigating" || newest === "identified" || newest === "monitoring") return "degraded";
  return "unknown";
}

/** 拉一次状态源（60s 缓存）。**不抛**：失败返回 { ok:false, error }，并同样缓存。 */
async function loadStatusFeed() {
  const now = Date.now();
  if (statusCache !== null && now - statusCache.at < STATUS_CACHE_MS) return statusCache.payload;
  let payload;
  try {
    const response = await fetch(STATUS_FEED_URL, { headers: { accept: "application/rss+xml" } });
    if (!response.ok) throw new Error(`status feed HTTP ${response.status}`);
    const xml = await response.text();
    const incidents = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map((match) => parseStatusItem(match[1])).slice(0, 5);
    payload = { ok: true, fetchedAt: now, state: statusStateOf(incidents), incidents };
  } catch (error) {
    payload = { ok: false, fetchedAt: now, state: "unknown", incidents: [], error: String(error?.message ?? error) };
  }
  statusCache = { at: now, payload };
  return payload;
}
/** 语音包 zip 体积上限。 */
const VOICEPACK_MAX_BYTES = 16 * 1024 * 1024;
/** 语音包内文件数量 / 单文件体积上限。 */
const VOICEPACK_MAX_FILES = 32;
const VOICEPACK_MAX_FILE_BYTES = 2 * 1024 * 1024;
/** TTS 代理响应上限。 */
const TTS_MAX_BYTES = 2 * 1024 * 1024;
/**
 * TTS 代理的 SSRF 防线：自定义 TTS 后端本可指向任意主机（自托管场景，
 * 属于用户显式配置的意图），但**不得**成为内网探测或云元数据读取的跳板。
 * 阻断回环 / 私有 / 链路本地 / 保留地址；字面量 IP 与域名解析结果均经
 * `resolveTtsTarget` 判定（该函数注释中说明残余的 TOCTOU 风险）。
 */
const TTS_BLOCKED_HOST_RE =
  /^(?:localhost|.*\.localhost|.*\.local|.*\.internal|metadata\.google\.internal)$/i;
/**
 * TTS 代理可转发的自定义请求头白名单：只允许影响**内容协商**的头，
 * 阻断 host / cookie / authorization / x-forwarded-* 等可放大 SSRF 的头。
 */
const TTS_ALLOWED_HEADER_RE = /^(?:content-type|accept|accept-language|user-agent)$/i;
/** 响应短缓存：30 秒内重复查询不重打上游。 */
const CACHE_TTL_MS = 30_000;
/** 上游请求超时。 */
const FETCH_TIMEOUT_MS = 10_000;
/** 用量窗口：查询最近 30 天，再切分为当日 / 当月 / 30 日内。 */
const USAGE_WINDOW_DAYS = 30;
/** 平台接口单窗口上限：31 天（32 天起返回 INVALID_PARAM）。 */
const MAX_WINDOW_DAYS = 31;
/** 按日图表的柱数（最近 N 天，与主窗口一致）。 */
const DAILY_SERIES_DAYS = 30;
/** 按月图表的柱数（最近 N 个月；历史月份逐月单独请求）。 */
const MONTHLY_SERIES_MONTHS = 6;

/** 平台接口 WAF 需要的浏览器头（与网页控制台请求一致）。 */
const PLATFORM_HEADERS = {
  "user-agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
  accept: "application/json, text/plain, */*",
  "accept-language": "zh-CN,zh;q=0.9,en;q=0.8",
  origin: PLATFORM_BASE_URL,
  referer: PLATFORM_USAGE_URL,
};

/** 平台用户摘要接口：浏览器扫描候选的校验端点（code === 0 即令牌有效）。 */
const USER_SUMMARY_PATH = "/api/v0/users/get_user_summary";

/** 本机 Chromium 系浏览器配置根目录（Local Storage LevelDB 所在）。 */
const BROWSER_ROOTS = (() => {
  const home = homedir();
  const localAppData = process.env.LOCALAPPDATA;
  if (process.platform === "darwin") {
    return [
      join(home, "Library", "Application Support", "Google", "Chrome"),
      join(home, "Library", "Application Support", "Microsoft Edge"),
      join(home, "Library", "Application Support", "BraveSoftware", "Brave-Browser"),
      join(home, "Library", "Application Support", "Arc"),
    ];
  }
  if (process.platform === "win32" && typeof localAppData === "string" && localAppData.length > 0) {
    return [
      join(localAppData, "Google", "Chrome", "User Data"),
      join(localAppData, "Microsoft", "Edge", "User Data"),
      join(localAppData, "BraveSoftware", "Brave-Browser", "User Data"),
    ];
  }
  return [
    join(home, ".config", "microsoft-edge"),
    join(home, ".config", "google-chrome"),
    join(home, ".config", "chromium"),
    join(home, ".config", "BraveSoftware", "Brave-Browser"),
    join(home, ".config", "vivaldi"),
    join(home, ".config", "opera"),
  ];
})();
/** 单文件扫描上限（避免误读超大文件）。 */
const BROWSER_SCAN_MAX_BYTES = 64 * 1024 * 1024;
/** userToken 候选长度区间（实测 64/66 字符，放宽防变化）。 */
const TOKEN_LEN_MIN = 55;
const TOKEN_LEN_MAX = 85;
/** 单次扫描校验的候选上限（约束「无有效令牌」时的上游成本）。 */
const MAX_CANDIDATES = 40;
/** 登录轮询的快扫候选数：只校验标记邻近的第一档前几候选。 */
const QUICK_SCAN_MAX = 5;

/** 令牌落盘路径：$DSH_HOME/api-balance-token（0600，仅本机服务用户可读）。 */
function tokenFilePath() {
  const home = process.env.DSH_HOME ?? join(homedir(), ".dsh");
  return join(home, "api-balance-token");
}

/** 语音包库目录：$DSH_HOME/api-balance-voicepack/（packs/<id>/ + state.json）。 */
function voicepackDir() {
  const home = process.env.DSH_HOME ?? join(homedir(), ".dsh");
  return join(home, "api-balance-voicepack");
}

function voicepackPacksDir() {
  return join(voicepackDir(), "packs");
}

function voicepackStatePath() {
  return join(voicepackDir(), "state.json");
}

// ── Breeze 模型与克隆音色配置 ─────────────────────────────────────────
//
// 模型切换：Breeze 服务一次只加载一个 GGUF。插件把选中的模型路径写到
// NixOS 模块提供的状态文件（DSH_VOICE_MODEL_STATE），再重启 user 级
// breeze-tts 服务；模块的启动 wrapper 读到状态文件后用它启动 breeze-server。
// 状态文件缺失/为空/路径失效时 wrapper 回退到声明式默认模型。
// 克隆音色：参考 WAV 与逐字文本由插件保存在 DSH_HOME（0600），每次请求以
// multipart 发给 Breeze 的 `/v1/audio/speech`；原始音频不依赖模型 codebook，
// 切换模型后不需要重新编码，也不会把私密音频写进项目或仓库。

function dshHome() {
  return process.env.DSH_HOME ?? join(homedir(), ".dsh");
}

/** Data dir for Breeze models/voices/runtime; matches NixKits' user data dir on purpose. */
function breezeDataDir() {
  const override = (process.env.DSH_BREEZE_DATA_DIR ?? "").trim();
  return override !== "" ? override : join(homedir(), ".local/share/breeze-tts");
}

function voiceConfigPath() {
  return join(dshHome(), VOICE_CONFIG_FILE);
}

function voiceCloneAudioPath() {
  return join(dshHome(), VOICE_CLONE_AUDIO_FILE);
}

function voiceCloneTextPath() {
  return join(dshHome(), VOICE_CLONE_TEXT_FILE);
}

function readVoiceConfig() {
  try {
    const value = JSON.parse(readFileSync(voiceConfigPath(), "utf8"));
    if (value !== null && typeof value === "object" && value.voiceMode === "clone") {
      return { voiceMode: "clone" };
    }
  } catch {
    // 缺省用声明式默认音色
  }
  return { voiceMode: "default" };
}

function writeVoiceConfig(config) {
  mkdirSync(dshHome(), { recursive: true });
  writeFileSync(voiceConfigPath(), JSON.stringify({ voiceMode: config.voiceMode === "clone" ? "clone" : "default" }), {
    mode: 0o600,
  });
}

/**
 * User configuration file for Breeze/voice defaults:
 *   $DSH_API_BALANCE_CONFIG, else $XDG_CONFIG_HOME/dsh-api-balance/config.json,
 *   else ~/.config/dsh-api-balance/config.json.
 *
 * NixKits can generate this file declaratively (`source: "nixos"`); the same
 * schema can be hand-written on any OS. Environment variables still win over
 * the file, then the file wins over built-in defaults.
 */
function apiBalanceConfigPath() {
  const override = (process.env.DSH_API_BALANCE_CONFIG ?? "").trim();
  if (override !== "") return override;
  const xdg = (process.env.XDG_CONFIG_HOME ?? "").trim();
  if (xdg !== "") return join(xdg, "dsh-api-balance", "config.json");
  return join(homedir(), ".config", "dsh-api-balance", "config.json");
}

function readPluginConfig() {
  const path = apiBalanceConfigPath();
  const emptyVoice = {
    endpoint: "",
    id: "",
    instruction: "",
    service: "",
    modelState: "",
    defaultModel: "",
    modelDirs: "",
  };
  let exists = false;
  try {
    exists = existsSync(path);
    if (!exists) return { path, exists: false, error: null, source: "", devMode: null, voice: emptyVoice };
    const raw = JSON.parse(readFileSync(path, "utf8"));
    if (raw === null || typeof raw !== "object" || Array.isArray(raw)) {
      return { path, exists: true, error: "config is not a JSON object", source: "", devMode: null, voice: emptyVoice };
    }
    const voice = raw.voice !== null && typeof raw.voice === "object" && !Array.isArray(raw.voice) ? raw.voice : {};
    const str = (value) => (typeof value === "string" ? value.trim() : "");
    return {
      path,
      exists: true,
      error: null,
      source: str(raw.source),
      devMode: raw.devMode === false ? false : raw.devMode === true ? true : null,
      voice: {
        endpoint: str(voice.endpoint),
        id: str(voice.id),
        instruction: str(voice.instruction),
        service: str(voice.service),
        modelState: str(voice.modelState),
        defaultModel: str(voice.defaultModel),
        modelDirs: str(voice.modelDirs),
      },
    };
  } catch (error) {
    const code = error?.code;
    return {
      path,
      exists: code === undefined || code !== "ENOENT" ? exists : false,
      error: code === "ENOENT" ? null : String(error?.message ?? error),
      source: "",
      devMode: null,
      voice: emptyVoice,
    };
  }
}

/** 开发者模式可被配置文件（`devMode: false`）或环境变量强制禁用；只能关，不能强开。 */
function devModeForceDisabled() {
  const env = (process.env.DSH_API_BALANCE_DEV_MODE ?? "").trim().toLowerCase();
  if (["0", "false", "off", "no", "disabled"].includes(env)) return true;
  return readPluginConfig().devMode === false;
}

function voiceConfigFileExternal(config) {
  if (config.source === "nixos") return true;
  const v = config.voice;
  return Boolean(v.endpoint || v.id || v.instruction || v.service || v.modelState || v.defaultModel || v.modelDirs);
}

function voiceEndpointUrl() {
  if (managedBreezeEnabled()) return managedBreeze.endpoint();
  const value = (process.env.DSH_VOICE_ENDPOINT ?? "").trim() ||
    readPluginConfig().voice.endpoint ||
    "http://127.0.0.1:8605";
  return value.replace(/\/+$/, "");
}

/**
 * External Breeze mode is declared by env vars (NixKits injects them for
 * backwards compatibility) or by the user config file. In external mode the
 * plugin leaves its managed runtime alone and treats the config as read-only.
 */
function voiceExternalConfigured() {
  return Boolean(
    (process.env.DSH_VOICE_ENDPOINT ?? "").trim() ||
    (process.env.DSH_VOICE_SERVICE ?? "").trim() ||
    (process.env.DSH_VOICE_MODEL_STATE ?? "").trim() ||
    (process.env.DSH_VOICE_ID ?? "").trim() ||
    (process.env.DSH_VOICE_INSTRUCTION ?? "").trim() ||
    (process.env.DSH_VOICE_DEFAULT_MODEL ?? "").trim() ||
    (process.env.DSH_VOICE_MODEL_DIRS ?? "").trim() ||
    voiceConfigFileExternal(readPluginConfig()),
  );
}

function managedBreezeEnabled() {
  return !voiceExternalConfigured() && managedBreeze.readConfig().enabled;
}

function voiceDefaultVoiceId() {
  // Precedence: env > config file > "" (no saved voice -> Breeze voice design).
  // Deployment tooling (for example NixKits) may set a voice id in env or config;
  // the plugin itself ships no saved voice and always passes through whatever is configured.
  if (process.env.DSH_VOICE_ID !== undefined) return process.env.DSH_VOICE_ID.trim();
  return readPluginConfig().voice.id;
}

function voiceServiceName() {
  return (process.env.DSH_VOICE_SERVICE ?? "").trim() || readPluginConfig().voice.service || "breeze-tts";
}

function voiceModelStatePath() {
  return (process.env.DSH_VOICE_MODEL_STATE ?? "").trim() || readPluginConfig().voice.modelState || "";
}

function voiceDefaultModelPath() {
  return (process.env.DSH_VOICE_DEFAULT_MODEL ?? "").trim() || readPluginConfig().voice.defaultModel || "";
}

function voiceInstruction() {
  return (process.env.DSH_VOICE_INSTRUCTION ?? "").trim() || readPluginConfig().voice.instruction || "";
}

/** 读取已保存的克隆音色（文件存在且文本非空才可用）。 */
function readCloneInfo() {
  try {
    const audio = readFileSync(voiceCloneAudioPath());
    const text = readFileSync(voiceCloneTextPath(), "utf8").trim();
    if (audio.length > 0 && text.length > 0) return { audio, text };
  } catch {
    // 未配置或文件缺失
  }
  return null;
}

/** 当前生效的模型路径；状态文件无效时返回 null（服务端 wrapper 回退默认）。 */
function readSelectedModelPath() {
  const statePath = voiceModelStatePath();
  if (!statePath) return null;
  try {
    const path = readFileSync(statePath, "utf8").trim();
    if (path === "") return null;
    if (!statSync(path).isFile()) return null;
    return path;
  } catch {
    return null;
  }
}

/** 进行中的模型下载/重启状态（GET voice-config 会带出去给 UI 轮询）。 */
let voiceModelInstall = null;

function voiceModelCacheDir() {
  const dirs = ((process.env.DSH_VOICE_MODEL_DIRS ?? "").trim() || readPluginConfig().voice.modelDirs || join(breezeDataDir(), "models"))
    .split(":")
    .map((value) => value.trim())
    .filter((value) => value !== "");
  return dirs.length > 0 ? dirs[0] : join(breezeDataDir(), "models");
}

function voiceModelLocalPath(variant) {
  return join(voiceModelCacheDir(), variant.fileName);
}

function voiceDefaultVariant() {
  const defaultModel = voiceDefaultModelPath();
  if (defaultModel === "") return null;
  const name = basename(defaultModel);
  return BREEZE_MODEL_CATALOG.find((variant) => variant.fileName === name || defaultModel.endsWith(`/${variant.fileName}`)) ?? null;
}

function variantCachedIntact(variant) {
  const path = voiceModelLocalPath(variant);
  try {
    const stat = statSync(path);
    return stat.isFile() && (variant.bytes === 0 || stat.size === variant.bytes);
  } catch {
    return false;
  }
}

function defaultManagedVariant() {
  return BREEZE_MODEL_CATALOG.find((variant) => variant.id === BREEZE_RUNTIME_DEFAULT_MODEL) ?? BREEZE_MODEL_CATALOG[0];
}

/**
 * Plugin-managed Breeze runtime (non-NixOS Linux).  NixKits injects
 * DSH_VOICE_ENDPOINT/SERVICE/MODEL_STATE, which keeps external service mode
 * and disables this manager's UI/action surface.
 */
const managedBreeze = createBreezeRuntime({
  dataDir: breezeDataDir(),
  dshHome: dshHome(),
  modelPathFor: (modelKey) => {
    const variant = modelKey === "default"
      ? defaultManagedVariant()
      : BREEZE_MODEL_CATALOG.find((item) => item.id === modelKey) ?? null;
    if (variant === null || !variantCachedIntact(variant)) return null;
    return voiceModelLocalPath(variant);
  },
});
let managedInstallPromise = null;
let managedOperationBusy = false;

function managedBreezeBusy() {
  const state = managedBreeze.status().state;
  return managedInstallPromise !== null || managedOperationBusy || state === "installing" || state === "starting";
}


function voiceConfigSnapshot() {
  const config = readVoiceConfig();
  const clone = readCloneInfo();
  const external = voiceExternalConfigured();
  const pluginConfig = readPluginConfig();
  const managedConfig = managedBreeze.readConfig();
  const managedOn = !external && managedConfig.enabled;
  const managedStatus = managedBreeze.status();
  let selected = readSelectedModelPath();
  let defaultModel = voiceDefaultModelPath();
  let defaultVariant = voiceDefaultVariant();
  let selectedVariant =
    selected === null
      ? null
      : BREEZE_MODEL_CATALOG.find((variant) => voiceModelLocalPath(variant) === selected) ?? null;
  let activeLabel =
    selectedVariant !== null
      ? selectedVariant.id
      : selected !== null
        ? basename(selected)
        : defaultVariant !== null
          ? defaultVariant.id
          : defaultModel !== ""
            ? basename(defaultModel)
            : null;
  if (managedOn) {
    const defaultV = defaultManagedVariant();
    defaultVariant = defaultV;
    defaultModel = defaultV === null ? "" : voiceModelLocalPath(defaultV);
    if (managedConfig.model === "default") {
      selected = null;
      selectedVariant = null;
      activeLabel = defaultV === null ? null : defaultV.id;
    } else {
      selectedVariant = BREEZE_MODEL_CATALOG.find((variant) => variant.id === managedConfig.model) ?? null;
      selected = selectedVariant === null ? null : voiceModelLocalPath(selectedVariant);
      activeLabel = selectedVariant === null ? defaultV?.id ?? null : selectedVariant.id;
    }
  }
  const choices = BREEZE_MODEL_CATALOG.map((variant) => {
    const localPath = voiceModelLocalPath(variant);
    return {
      id: variant.id,
      label: variant.id,
      sizeBytes: variant.bytes,
      downloaded: variantCachedIntact(variant),
      active: selected !== null && localPath === selected,
      isDefault: defaultVariant !== null && defaultVariant.id === variant.id,
    };
  });
  return {
    ok: true,
    model: {
      mode: selected === null ? "default" : selectedVariant !== null ? "variant" : "custom",
      activePath: selected,
      activeLabel,
      activeVariantId: selectedVariant?.id ?? null,
      defaultPath: defaultModel,
      defaultName: defaultModel !== "" ? basename(defaultModel) : null,
      defaultVariantId: defaultVariant?.id ?? null,
      canSwitch: managedOn ? managedStatus.supported === true : voiceModelStatePath() !== "",
      choices,
      install: voiceModelInstall === null ? null : { ...voiceModelInstall },
    },
    voice: {
      mode: config.voiceMode === "clone" && clone !== null ? "clone" : "default",
      configuredMode: config.voiceMode,
      defaultVoiceId: voiceDefaultVoiceId(),
      clone: clone !== null ? { fileName: VOICE_CLONE_AUDIO_FILE, text: clone.text } : null,
    },
    runtime: {
      external: external,
      developer: {
        forcedDisabled: devModeForceDisabled(),
      },
      config: {
        path: pluginConfig.path,
        exists: pluginConfig.exists,
        error: pluginConfig.error,
        source: pluginConfig.source,
        declarative: pluginConfig.source === "nixos",
      },
      managed: {
        available: !external,
        supported: managedStatus.supported,
        reason: managedStatus.reason,
        platform: managedStatus.platform,
        arch: managedStatus.arch,
        nixos: managedStatus.nixos === true,
        declarative: pluginConfig.source === "nixos",
        installed: managedStatus.installed,
        enabled: managedOn,
        state: external ? "external" : managedStatus.state,
        version: managedStatus.version,
        port: managedStatus.port,
        endpoint: managedStatus.endpoint,
        model: managedStatus.model,
        licenseAccepted: managedStatus.licenseAccepted,
        progress: managedStatus.progress,
        error: managedStatus.error,
        errorCode: managedStatus.errorCode,
        errorParams: managedStatus.errorParams,
        lastBackend: managedStatus.lastBackend,
        pid: managedStatus.pid,
      },
    },
  };
}

/** 写状态文件 → 重启 breeze-tts → 等健康检查；失败时恢复切换前状态并重启。 */
async function switchVoiceModelPath(statePath, nextPath) {
  let previousState = null;
  try {
    previousState = readFileSync(statePath, "utf8");
  } catch {
    previousState = null;
  }
  try {
    mkdirSync(dirname(statePath), { recursive: true });
    if (nextPath !== "") {
      writeFileSync(statePath, `${nextPath}\n`, { mode: 0o600 });
    } else {
      rmSync(statePath, { force: true });
    }
    await restartVoiceService();
    const ready = await waitVoiceHealthy(voiceEndpointUrl(), 60_000);
    if (!ready) throw new Error("breeze-tts did not become healthy after restart");
  } catch (error) {
    let rolledBack = false;
    try {
      mkdirSync(dirname(statePath), { recursive: true });
      if (previousState !== null) {
        writeFileSync(statePath, previousState, { mode: 0o600 });
      } else {
        rmSync(statePath, { force: true });
      }
      await restartVoiceService();
      rolledBack = await waitVoiceHealthy(voiceEndpointUrl(), 60_000);
    } catch {
      rolledBack = false;
    }
    const wrapped = new Error(String(error?.message ?? error));
    wrapped.rolledBack = rolledBack;
    throw wrapped;
  }
}

/**
 * 通用校验下载（模型/运行时共用）：流式写 `.part`、算 sha256、校验大小与
 * 哈希、原子改名。部分文件保留给 resume；HTTP 错误/大小或校验失败由调用方
 * 通过 `codes` 映射成可本地化的错误码。
 */
async function downloadVerifiedFile(options) {
  const { url, finalPath, bytes, sha256, codes, onProgress, fetchOptions = {}, resume = true } = options;
  const cacheDir = dirname(finalPath);
  const partPath = `${finalPath}.part`;
  mkdirSync(cacheDir, { recursive: true });
  let partSize = 0;
  if (resume) {
    // 断点续传：DSH 重启/网络中断后 `.part` 还在就接着下；已经不完整但
    // 大小达到完整的 `.part` 视为坏文件，删掉重下。
    try {
      const partStat = statSync(partPath);
      if (partStat.isFile() && partStat.size > 0 && (bytes <= 0 || partStat.size < bytes)) {
        partSize = partStat.size;
      } else if (partStat.isFile()) {
        rmSync(partPath, { force: true });
      }
    } catch {
      partSize = 0;
    }
  } else {
    rmSync(partPath, { force: true });
  }
  onProgress?.({ received: partSize, total: bytes });
  let hash = createHash("sha256");
  if (partSize > 0) {
    try {
      await new Promise((resolve, reject) => {
        const rs = createReadStream(partPath);
        rs.on("data", (chunk) => hash.update(chunk));
        rs.on("end", resolve);
        rs.on("error", reject);
      });
    } catch {
      rmSync(partPath, { force: true });
      partSize = 0;
      hash = createHash("sha256");
      onProgress?.({ received: 0, total: bytes });
    }
  }
  try {
    const response = await fetch(url, {
      redirect: "follow",
      headers: partSize > 0 ? { range: `bytes=${partSize}-` } : {},
      signal: AbortSignal.timeout(60 * 60 * 1000),
      ...fetchOptions,
    });
    let append = false;
    if (partSize > 0 && response.status === 206) {
      append = true;
    } else if (response.ok && response.body !== null) {
      // 服务器忽略了 Range：从头重下，不能留下旧前缀。
      if (partSize > 0) {
        partSize = 0;
        hash = createHash("sha256");
        onProgress?.({ received: 0, total: bytes });
      }
    } else if (response.ok && response.body === null) {
      const error = new Error("下载失败：响应为空");
      error.code = codes.failed ?? "modelDownloadFailed";
      error.params = { detail: "empty body" };
      throw error;
    } else {
      const error = new Error(`下载失败：HTTP ${response.status}`);
      error.code = codes.http;
      error.params = { status: response.status };
      throw error;
    }
    const contentLength = Number(response.headers.get("content-length") ?? 0);
    let total = bytes;
    if (Number.isFinite(contentLength) && contentLength > 0) {
      total = append ? partSize + contentLength : contentLength;
    }
    onProgress?.({ received: partSize, total });
    let received = partSize;
    const meter = new Transform({
      transform(chunk, _encoding, callback) {
        hash.update(chunk);
        received += chunk.length;
        onProgress?.({ received, total });
        callback(null, chunk);
      },
    });
    await pipeline(
      Readable.fromWeb(response.body),
      meter,
      createWriteStream(partPath, { mode: 0o600, flags: append ? "a" : "w" }),
    );
    if (bytes > 0 && received !== bytes) {
      const error = new Error(`大小不匹配（${received} != ${bytes}）`);
      error.code = codes.size;
      error.params = { received, expected: bytes };
      throw error;
    }
    const digest = `sha256-${hash.digest("base64")}`;
    if (digest !== sha256) {
      const error = new Error(`校验失败：sha256 不匹配（期望 ${sha256}，得到 ${digest}）`);
      error.code = codes.checksum;
      error.params = { expected: sha256, got: digest };
      throw error;
    }
    renameSync(partPath, finalPath);
  } catch (error) {
    let keepPart = false;
    try {
      const stat = statSync(partPath);
      keepPart = resume && stat.isFile() && (bytes <= 0 || stat.size < bytes);
    } catch {
      keepPart = false;
    }
    if (!keepPart) rmSync(partPath, { force: true });
    let received = 0;
    try {
      if (keepPart) received = statSync(partPath).size;
    } catch {
      received = 0;
    }
    if (error !== null && typeof error === "object") {
      error.partReceived = received;
      error.partKept = keepPart;
    }
    throw error;
  }
}

/**
 * 下载官方量化分支（预设 URL）→ 流式写 `.part` 并算 sha256 → 校验大小与
 * 哈希 → 原子改名 → 写状态并重启 Breeze。任何一步失败都不留下半截文件。
 * `switchFn` 用于托管模式（直接重启插件子进程）；缺省走外部用户服务。
 */
async function downloadAndSwitchVoiceModel(variant, statePath, switchFn) {
  const finalPath = voiceModelLocalPath(variant);
  voiceModelInstall = {
    phase: "downloading",
    variantId: variant.id,
    received: 0,
    total: variant.bytes,
    error: null,
  };
  try {
    await downloadVerifiedFile({
      url: `${BREEZE_MODEL_URL_BASE}${variant.fileName}`,
      finalPath,
      bytes: variant.bytes,
      sha256: variant.sha256,
      codes: {
        http: "modelDownloadHttp",
        size: "modelSizeMismatch",
        checksum: "modelChecksumMismatch",
        failed: "modelDownloadFailed",
      },
      onProgress: (progress) => {
        voiceModelInstall.received = progress.received;
        if (progress.total > 0) voiceModelInstall.total = progress.total;
      },
    });
  } catch (error) {
    const partKept = error?.partKept === true;
    voiceModelInstall = {
      phase: "error",
      variantId: variant.id,
      received: partKept ? (error?.partReceived ?? 0) : 0,
      total: variant.bytes,
      error: String(error?.message ?? error),
      errorCode: typeof error?.code === "string" ? error.code : "modelDownloadFailed",
      errorParams: error?.params !== null && typeof error?.params === "object"
        ? error.params
        : { detail: String(error?.message ?? error) },
    };
    return false;
  }
  voiceModelInstall = {
    phase: "restarting",
    variantId: variant.id,
    received: variant.bytes,
    total: variant.bytes,
    error: null,
  };
  try {
    if (typeof switchFn === "function") {
      await switchFn(finalPath);
    } else {
      await switchVoiceModelPath(statePath, finalPath);
    }
  } catch (error) {
    const detail = String(error?.message ?? error);
    const rollbackFailed = error?.rolledBack === false;
    voiceModelInstall = {
      phase: "error",
      variantId: variant.id,
      received: variant.bytes,
      total: variant.bytes,
      error:
        detail +
        (rollbackFailed ? "（回滚也失败，请检查 Breeze 服务）" : ""),
      errorCode: rollbackFailed ? "modelRollbackFailed" : "modelSwitchFailed",
      errorParams: { detail },
    };
    return false;
  }
  voiceModelInstall = null;
  return true;
}


/** 无外部环境变量时，用插件托管的本地 Breeze 运行；错误都带 code/params 供本地化。 */
async function installManagedBreeze() {
  const support = managedBreeze.supportInfo();
  if (!support.supported) {
    const error = new Error("plugin-managed Breeze is not supported on this platform");
    error.code = support.reason === "nixos" ? "managedNixos" : "managedUnsupported";
    error.params = { platform: support.platform, arch: support.arch };
    throw error;
  }
  try {
    if (managedBreeze.status().state === "running") {
      await managedBreeze.stop({ disable: false });
    }
    managedBreeze.writeConfig({ enabled: false, licenseAccepted: true });
    await managedBreeze.installRuntime();
    const variant = defaultManagedVariant();
    const startWithDefault = async () => {
      const before = managedBreeze.readConfig();
      managedBreeze.writeConfig({ ...before, enabled: true, licenseAccepted: true, model: "default" });
      try {
        await managedBreeze.start();
      } catch (error) {
        managedBreeze.writeConfig({ ...before, enabled: false });
        throw error;
      }
    };
    if (variant !== null && !variantCachedIntact(variant)) {
      const ok = await downloadAndSwitchVoiceModel(variant, "", startWithDefault);
      if (!ok) {
        const install = voiceModelInstall;
        const error = new Error(install?.error ?? "model download failed");
        error.code = install?.errorCode ?? "modelDownloadFailed";
        error.params = install?.errorParams ?? { detail: String(error.message) };
        voiceModelInstall = null;
        throw error;
      }
    } else if (variant !== null) {
      voiceModelInstall = {
        phase: "restarting",
        variantId: variant.id,
        received: variant.bytes,
        total: variant.bytes,
        error: null,
      };
      try {
        await startWithDefault();
      } finally {
        voiceModelInstall = null;
      }
    } else {
      await startWithDefault();
    }
    managedBreeze.writeConfig({ ...managedBreeze.readConfig(), enabled: true, licenseAccepted: true, model: "default" });
  } catch (error) {
    const current = managedBreeze.readConfig();
    if (current.enabled) managedBreeze.writeConfig({ ...current, enabled: false });
    try {
      await managedBreeze.stop({ disable: false });
    } catch {
      // ignore cleanup failure; error below is the one to surface
    }
    if (managedBreeze.status().state !== "error") managedBreeze.fail(error);
    throw error;
  }
}

/** 托管模式切换模型：写 config.model → 重启子进程；失败恢复旧模型并重启。 */
async function switchManagedModelAction(targetVariant, modelMode) {
  const before = managedBreeze.readConfig();
  const nextModel = modelMode === "default" ? "default" : targetVariant.id;
  managedBreeze.writeConfig({ ...before, enabled: true, model: nextModel });
  try {
    await managedBreeze.restart();
  } catch (error) {
    const current = managedBreeze.readConfig();
    managedBreeze.writeConfig({ ...current, ...before, enabled: before.enabled, model: before.model });
    let rolledBack = false;
    try {
      if (before.enabled) {
        await managedBreeze.restart();
        rolledBack = managedBreeze.status().state === "running";
      } else {
        await managedBreeze.stop({ disable: false });
        rolledBack = true;
      }
    } catch {
      rolledBack = false;
    }
    const wrapped = new Error(String(error?.message ?? error));
    wrapped.rolledBack = rolledBack;
    throw wrapped;
  }
  return true;
}

/** 重启 user 级 breeze-tts；DSH 是系统服务，环境里没有 XDG_RUNTIME_DIR。 */
function restartVoiceService() {
  return new Promise((resolve, reject) => {
    const uid = typeof process.getuid === "function" ? process.getuid() : null;
    const runtimeDir = process.env.XDG_RUNTIME_DIR || (uid === null ? "" : `/run/user/${uid}`);
    const env = { ...process.env };
    if (runtimeDir !== "") {
      env.XDG_RUNTIME_DIR = runtimeDir;
      if (!env.DBUS_SESSION_BUS_ADDRESS) env.DBUS_SESSION_BUS_ADDRESS = `unix:path=${runtimeDir}/bus`;
    }
    execFile(
      "systemctl",
      ["--user", "restart", voiceServiceName()],
      { env, timeout: 30_000 },
      (error, stdout, stderr) => {
        if (error) {
          const detail = String(stderr || stdout || error.message || "").trim();
          reject(new Error(detail === "" ? "systemctl --user restart failed" : detail));
          return;
        }
        resolve();
      },
    );
  });
}

async function waitVoiceHealthy(endpoint, timeoutMs = 45_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(`${endpoint}/health`, { signal: AbortSignal.timeout(2000) });
      if (response.ok) return true;
    } catch {
      // 重启期间连接失败是正常的，继续等
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  return false;
}

/** 库状态：{ active: id | null }。 */
function readVoicepackState() {
  try {
    const value = JSON.parse(readFileSync(voicepackStatePath(), "utf8"));
    return value !== null && typeof value === "object" ? value : {};
  } catch {
    return {};
  }
}

function writeVoicepackState(state) {
  try {
    mkdirSync(voicepackDir(), { recursive: true });
    writeFileSync(voicepackStatePath(), JSON.stringify(state), { mode: 0o600 });
  } catch {
    // 状态写入失败不影响读取
  }
}

/** 扫描 packs/<id>/manifest.json → [{ id, manifest }]。 */
function listVoicepackPacks() {
  const out = [];
  let dirs = [];
  try {
    dirs = readdirSync(voicepackPacksDir());
  } catch {
    return out;
  }
  for (const id of dirs) {
    if (!/^[A-Za-z0-9_-]{1,48}$/u.test(id)) continue;
    try {
      const manifest = JSON.parse(readFileSync(join(voicepackPacksDir(), id, "manifest.json"), "utf8"));
      if (manifest !== null && typeof manifest === "object") out.push({ id, manifest });
    } catch {
      // 损坏条目跳过
    }
  }
  return out;
}

/** 移除若干语音包；active 被移除时自动切换为剩余第一个（或 null）。 */
function removeVoicepackPacks(ids) {
  const remove = new Set(ids);
  for (const id of remove) {
    rmSync(join(voicepackPacksDir(), id), { recursive: true, force: true });
  }
  const state = readVoicepackState();
  if (typeof state.active === "string" && remove.has(state.active)) {
    const remaining = listVoicepackPacks();
    state.active = remaining.length > 0 ? remaining[0].id : null;
    writeVoicepackState(state);
  }
  return state;
}

/**
 * 纯 JS zip 读取：解析 EOCD → 中央目录 → 局部文件头，解出全部条目。
 * 支持 STORE（0）与 DEFLATE（8，经 DecompressionStream("deflate-raw")）。
 */
async function readZipEntries(buf) {
  const entries = new Map();
  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  // EOCD：尾部 64KB 内查找签名 0x06054b50。
  let eocd = -1;
  const scanStart = Math.max(0, buf.length - 65557);
  for (let i = buf.length - 22; i >= scanStart; i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd === -1) return null;
  const totalEntries = view.getUint16(eocd + 10, true);
  const cdSize = view.getUint32(eocd + 12, true);
  const cdOffset = view.getUint32(eocd + 16, true);
  if (totalEntries === 0 || totalEntries > VOICEPACK_MAX_FILES * 2 || cdOffset + cdSize > buf.length) return null;

  let pos = cdOffset;
  const cdEnd = cdOffset + cdSize;
  const inflate = async (data, limit) => {
    const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
    const reader = stream.getReader();
    const chunks = [];
    let total = 0;
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        total += value.byteLength;
        if (total > limit) {
          try { await reader.cancel(); } catch { /* 已结束 */ }
          throw new Error("zip entry exceeds size limit");
        }
        chunks.push(Buffer.from(value));
      }
    } finally {
      try { reader.releaseLock(); } catch { /* 忽略 */ }
    }
    return Buffer.concat(chunks);
  };
  const work = [];
  for (let i = 0; i < totalEntries && pos < cdEnd; i++) {
    if (view.getUint32(pos, true) !== 0x02014b50) return null;
    const method = view.getUint16(pos + 10, true);
    const compressedSize = view.getUint32(pos + 20, true);
    const nameLen = view.getUint16(pos + 28, true);
    const extraLen = view.getUint16(pos + 30, true);
    const commentLen = view.getUint16(pos + 32, true);
    const localOffset = view.getUint32(pos + 42, true);
    const name = buf.subarray(pos + 46, pos + 46 + nameLen).toString("utf8");
    pos += 46 + nameLen + extraLen + commentLen;
    if (name.endsWith("/")) continue; // 目录条目
    if (localOffset + 30 > buf.length) return null;
    const lNameLen = view.getUint16(localOffset + 26, true);
    const lExtraLen = view.getUint16(localOffset + 28, true);
    const dataStart = localOffset + 30 + lNameLen + lExtraLen;
    const data = buf.subarray(dataStart, dataStart + compressedSize);
    work.push({ name, method, data });
  }
  let totalBytes = 0;
  for (const item of work) {
    if (item.method !== 0 && item.method !== 8) continue;
    try {
      const out =
        item.method === 0
          ? Buffer.from(item.data)
          : await inflate(item.data, VOICEPACK_MAX_FILE_BYTES);
      if (out.length > VOICEPACK_MAX_FILE_BYTES) continue;
      totalBytes += out.length;
      if (totalBytes > VOICEPACK_MAX_BYTES) return null;
      entries.set(item.name, out);
    } catch {
      // 单条目解压失败或解压后超过上限：跳过（manifest 校验时会报缺文件）
    }
  }
  return entries;
}

const DEBUG_REDACT_KEYS = new Set([
  "speakText",
  "head",
  "tail",
  "text",
  "sentence",
  "extractedPreview",
  "preview",
  "content",
  "message",
  "transcript",
  "title",
  "input",
  "prompt",
  "body",
]);

/** 把调试上报中的对话/正文内容脱敏，只保留结构诊断信息。 */
function redactDebugPayload(value, key = "", depth = 0) {
  if (depth > 12) return "[depth-limit]";
  if (typeof value === "string") {
    if (DEBUG_REDACT_KEYS.has(key)) return `[redacted len=${value.length}]`;
    return value.length > 300 ? `${value.slice(0, 300)}…[len=${value.length}]` : value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => redactDebugPayload(item, key, depth + 1));
  }
  if (value !== null && typeof value === "object") {
    if (key === "speakText") {
      return {
        len: typeof value.len === "number" ? value.len : null,
        redacted: true,
      };
    }
    const out = {};
    for (const [childKey, childValue] of Object.entries(value)) {
      out[childKey] = redactDebugPayload(childValue, childKey, depth + 1);
    }
    return out;
  }
  return value;
}

function readTokenFile() {
  try {
    const value = readFileSync(tokenFilePath(), "utf8").trim();
    return value.length > 0 ? value : null;
  } catch {
    return null;
  }
}

function writeTokenFile(token) {
  if (typeof token !== "string" || token.trim().length === 0) return false;
  writeFileSync(tokenFilePath(), token.trim(), { mode: 0o600 });
  return true;
}

function clearTokenFile() {
  rmSync(tokenFilePath(), { force: true });
}

/** 令牌元数据：记录获取来源（browser / manual），供 client 展示。 */
function tokenMetaPath() {
  return `${tokenFilePath()}.meta.json`;
}

function readTokenMeta() {
  try {
    const value = JSON.parse(readFileSync(tokenMetaPath(), "utf8"));
    return typeof value === "object" && value !== null ? value : {};
  } catch {
    return {};
  }
}

function writeTokenMeta(source) {
  try {
    writeFileSync(tokenMetaPath(), JSON.stringify({ source, at: Date.now() }), { mode: 0o600 });
  } catch {
    // 元数据写入失败不影响令牌本身
  }
}

/** 数值归一化：非法值记 0。 */
function num(value) {
  if (value === null || value === void 0) return 0;
  if (typeof value === "number") return Number.isFinite(value) ? value : 0;
  const n = parseFloat(String(value));
  return Number.isFinite(n) ? n : 0;
}

/** 把 IPv6 字面量拆成 8 个 16-bit 组；无法解析返回 null（仅用于地址分类）。 */
function parseIpv6Groups(ip) {
  const raw = ip.toLowerCase().split("%")[0];
  const halves = raw.split("::");
  if (halves.length > 2) return null;
  const head = halves[0] === "" ? [] : halves[0].split(":");
  const tail = halves.length === 2 && halves[1] !== "" ? halves[1].split(":") : [];
  if (halves.length === 1 && head.length !== 8) return null;
  if (halves.length === 2 && head.length + tail.length >= 8) return null;
  const fill = halves.length === 2 ? 8 - head.length - tail.length : 0;
  const parts = [...head, ...Array(fill).fill("0"), ...tail];
  if (parts.length !== 8) return null;
  const groups = [];
  for (const part of parts) {
    if (!/^[0-9a-f]{1,4}$/u.test(part)) return null;
    groups.push(Number.parseInt(part, 16));
  }
  return groups;
}

/**
 * 判定 IP 字面量是否属于「不得由 TTS 代理访问」的地址空间：
 * 回环 / 私有 / 链路本地 / 唯一本地 / 保留 / 组播，含 IPv4-mapped IPv6。
 */
function isBlockedAddress(ip) {
  const version = isIP(ip);
  if (version === 4) {
    const [a, b] = ip.split(".").map(Number);
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 169 && b === 254) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a >= 224) return true;
    return false;
  }
  if (version === 6) {
    const lower = ip.toLowerCase();
    const groups = parseIpv6Groups(lower);
    if (groups === null) return true;
    // IPv4-mapped（::ffff:a.b.c.d / ::ffff:7f00:1）：按 IPv4 规则复用判定。
    if (groups.slice(0, 5).every((g) => g === 0) && groups[5] === 0xffff) {
      const a = (groups[6] >> 8) & 0xff;
      const b = groups[6] & 0xff;
      const c = (groups[7] >> 8) & 0xff;
      const d = groups[7] & 0xff;
      return isBlockedAddress(`${a}.${b}.${c}.${d}`);
    }
    // IPv4-compatible / loopback / unspecified（::、::1、::a.b.c.d）。
    if (groups.slice(0, 6).every((g) => g === 0)) return true;
    if ((groups[0] & 0xfe00) === 0xfc00) return true; // fc00::/7 唯一本地
    if ((groups[0] & 0xffc0) === 0xfe80) return true; // fe80::/10 链路本地
    if ((groups[0] & 0xffc0) === 0xfec0) return true; // fec0::/10 站点本地（废弃保留）
    if ((groups[0] & 0xff00) === 0xff00) return true; // ff00::/8 组播
    return false;
  }
  return false;
}

/**
 * 校验 TTS 目标 URL 的 SSRF 安全性。
 * 返回 `{ reason }` 表示拒绝；返回 `{}` 表示放行。
 *
 * 覆盖面：字面量 IP（含 IPv4-mapped IPv6）与域名解析结果都会被比对地址
 * 类别，故 `http://169.254.169.254/`、`http://localhost/` 以及解析到内网
 * 的域名均被拒绝。
 *
 * 已知残余风险：校验与实际 fetch 之间存在 DNS 重解析窗口（TOCTOU），
 * 理论上可被 DNS rebinding 利用。此处**不**通过「连接固定到已校验 IP」
 * 来消除：Node 的 fetch 强制以 URL 的 host 作为 Host 头与 TLS SNI，
 * 无法在不破坏虚拟主机路由与证书校验的前提下覆写目标地址——那个代价
 * （合法 HTTPS TTS 后端全部失效）高于本端点残余风险。本端点是本机
 * 自托管 dsh 的辅助代理，非多租户边界。
 */
async function resolveTtsTarget(parsed) {
  const host = parsed.hostname.replace(/^\[|\]$/g, "");
  if (TTS_BLOCKED_HOST_RE.test(host)) {
    return { reason: "tts url must not target a local or internal host" };
  }
  if (isIP(host) !== 0) {
    return isBlockedAddress(host)
      ? { reason: "tts url must not target a private or reserved address" }
      : {};
  }
  let records;
  try {
    records = await lookup(host, { all: true });
  } catch {
    return { reason: "tts url host could not be resolved" };
  }
  if (records.some((record) => isBlockedAddress(record.address))) {
    return { reason: "tts url must not resolve to a private or reserved address" };
  }
  return {};
}

/** 本地时区的日期键（YYYY-MM-DD）。 */
function localDateKey(ms) {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** 当月前缀（YYYY-MM）。 */
function localMonthKey(ms) {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

/** 用量窗口参数：最近 days 天（本地时区日界），start/end 为 unix 秒，tz 为本地时区偏移秒。
 * 平台接口按整日边界取数：end 必须是次日 00:00（传当前时刻返回 INVALID_PARAM）。 */
function usageWindowParams(days, now = new Date()) {
  const tzSec = -now.getTimezoneOffset() * 60;
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  start.setDate(start.getDate() - (days - 1));
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  end.setDate(end.getDate() + 1);
  return { start: Math.floor(start.getTime() / 1000), end: Math.floor(end.getTime() / 1000), tz: tzSec };
}

/** 时间桶 unix 秒（加时区偏移）→ 本地日期键；非数字输入原样返回（形状 B 直接给日期串）。 */
function bucketDateKey(timeSec, tzSec) {
  if (typeof timeSec !== "number" || !Number.isFinite(timeSec)) return "";
  return localDateKey((timeSec + tzSec) * 1000);
}

/** 一个用量桶累加进按日表（token 侧）。 */
function addAmountBucket(days, dateKey, model, usage) {
  if (typeof dateKey !== "string" || dateKey.length === 0) return;
  let day = days.get(dateKey);
  if (day === void 0) days.set(dateKey, (day = { hit: 0, miss: 0, completion: 0, models: new Map() }));
  const hit = num(usage?.PROMPT_CACHE_HIT_TOKEN);
  const miss = num(usage?.PROMPT_CACHE_MISS_TOKEN) + num(usage?.PROMPT_TOKEN);
  const completion = num(usage?.COMPLETION_TOKEN) + num(usage?.RESPONSE_TOKEN);
  day.hit += hit;
  day.miss += miss;
  day.completion += completion;
  let row = day.models.get(model);
  if (row === void 0) day.models.set(model, (row = { hit: 0, miss: 0, completion: 0, cost: 0 }));
  row.hit += hit;
  row.miss += miss;
  row.completion += completion;
}

/** 一个金额桶累加进按日表（cost 侧）。 */
function addCostBucket(days, dateKey, currency, model, cost) {
  if (typeof dateKey !== "string" || dateKey.length === 0) return;
  let day = days.get(dateKey);
  if (day === void 0) days.set(dateKey, (day = { byCurrency: new Map(), models: new Map() }));
  day.byCurrency.set(currency, (day.byCurrency.get(currency) ?? 0) + cost);
  day.models.set(model, (day.models.get(model) ?? 0) + cost);
}

/**
 * 解析 amount 响应 → Map<dateKey, 按日 token 表>。
 * 形状 A（by_api_key/amount）：biz_data.series[].buckets[].{time, usage{}}，
 * series 可能带 model 字段；形状 B（备用）：biz_data[].days[].data[].{model, usage:[{type,amount}]}。
 */
function parsePlatformAmount(json, tzSec) {
  const days = new Map();
  const biz = json?.data?.biz_data;
  if (biz !== null && typeof biz === "object" && Array.isArray(biz.series)) {
    for (const series of biz.series) {
      const model = typeof series?.model === "string" ? series.model : "";
      for (const bucket of Array.isArray(series?.buckets) ? series.buckets : []) {
        addAmountBucket(days, bucketDateKey(bucket?.time, tzSec), model, bucket?.usage ?? {});
      }
    }
  } else {
    const root = Array.isArray(biz) ? biz[0] : biz;
    for (const day of Array.isArray(root?.days) ? root.days : []) {
      for (const entry of Array.isArray(day?.data) ? day.data : []) {
        const usage = {};
        for (const item of Array.isArray(entry?.usage) ? entry.usage : []) usage[item?.type] = item?.amount;
        addAmountBucket(days, day?.date, entry?.model ?? "", usage);
      }
    }
  }
  return days;
}

/**
 * 解析 cost 响应 → Map<dateKey, 按日金额表>。
 * 形状 A（by_api_key/cost）：biz_data.data[].{currency, series[].buckets[].{time, cost}}；
 * 形状 B（备用）：biz_data[].days[].data[].{model, usage:[{type,amount}]}（非 TOKEN 类型记为金额）。
 */
function parsePlatformCost(json, tzSec) {
  const days = new Map();
  const biz = json?.data?.biz_data;
  if (biz !== null && typeof biz === "object" && Array.isArray(biz.data)) {
    for (const row of biz.data) {
      const currency = typeof row?.currency === "string" ? row.currency : "";
      for (const series of Array.isArray(row?.series) ? row.series : []) {
        const model = typeof series?.model === "string" ? series.model : "";
        for (const bucket of Array.isArray(series?.buckets) ? series.buckets : []) {
          addCostBucket(days, bucketDateKey(bucket?.time, tzSec), currency, model, num(bucket?.cost));
        }
      }
    }
  } else {
    const root = Array.isArray(biz) ? biz[0] : biz;
    for (const day of Array.isArray(root?.days) ? root.days : []) {
      for (const entry of Array.isArray(day?.data) ? day.data : []) {
        for (const item of Array.isArray(entry?.usage) ? entry.usage : []) {
          if (String(item?.type ?? "").includes("TOKEN")) continue;
          addCostBucket(days, day?.date, "", entry?.model ?? "", num(item?.amount));
        }
      }
    }
  }
  return days;
}

/** 按日数据切分为 当日 / 当月 / 30日内 三个窗口（模型明细随窗口累计）。 */
function foldUsageWindows(amountDays, costDays, now = new Date()) {
  const todayKey = localDateKey(now.getTime());
  const monthKey = localMonthKey(now.getTime());
  const makeWindow = () => ({ costByCurrency: new Map(), hit: 0, miss: 0, completion: 0, models: new Map() });
  const windows = { today: makeWindow(), month: makeWindow(), last30d: makeWindow() };
  const pick = (dateKey) =>
    dateKey === todayKey ? windows.today : dateKey.startsWith(monthKey) ? windows.month : null;

  for (const [dateKey, day] of amountDays) {
    for (const window of [windows.last30d, pick(dateKey)]) {
      if (window === null) continue;
      window.hit += day.hit;
      window.miss += day.miss;
      window.completion += day.completion;
      for (const [model, row] of day.models) {
        let entry = window.models.get(model);
        if (entry === void 0) window.models.set(model, (entry = { hit: 0, miss: 0, completion: 0, cost: 0 }));
        entry.hit += row.hit;
        entry.miss += row.miss;
        entry.completion += row.completion;
      }
    }
  }
  for (const [dateKey, day] of costDays) {
    for (const window of [windows.last30d, pick(dateKey)]) {
      if (window === null) continue;
      for (const [currency, cost] of day.byCurrency) {
        window.costByCurrency.set(currency, (window.costByCurrency.get(currency) ?? 0) + cost);
      }
      for (const [model, cost] of day.models) {
        let entry = window.models.get(model);
        if (entry === void 0) window.models.set(model, (entry = { hit: 0, miss: 0, completion: 0, cost: 0 }));
        entry.cost += cost;
      }
    }
  }
  const project = (window) => ({
    costByCurrency: Object.fromEntries(
      [...window.costByCurrency.entries()].map(([currency, cost]) => [currency, Math.round(cost * 1e6) / 1e6]),
    ),
    hit: window.hit,
    miss: window.miss,
    completion: window.completion,
    models: [...window.models.entries()]
      .map(([model, row]) => ({
        model,
        hit: row.hit,
        miss: row.miss,
        completion: row.completion,
        cost: Math.round(row.cost * 1e6) / 1e6,
      }))
      .sort((a, b) => b.hit + b.miss + b.completion - (a.hit + a.miss + a.completion)),
  });
  return { today: project(windows.today), month: project(windows.month), last30d: project(windows.last30d) };
}

/** 只保留最近 N 天内的按日数据（日期键为 ISO 字符串，字典序即时间序）。 */
function recentDays(days, keepDays, now = new Date()) {
  const cutoff = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  cutoff.setDate(cutoff.getDate() - (keepDays - 1));
  const cutoffKey = localDateKey(cutoff.getTime());
  return new Map([...days.entries()].filter(([key]) => key >= cutoffKey));
}

/** 数值取整到 1e-6（JSON 传输去浮点尾巴）。 */
function round6(value) {
  return Math.round(value * 1e6) / 1e6;
}

/**
 * 折叠按日序列：最近 DAILY_SERIES_DAYS 天逐日（缺日补零），按模型金额堆叠。
 * 金额逐币种透传（costByCurrency），模型段只保留有花费的条目。
 */
function foldDailySeries(amountDays, costDays, now = new Date()) {
  const daily = [];
  for (let i = DAILY_SERIES_DAYS - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    d.setDate(d.getDate() - i);
    const key = localDateKey(d.getTime());
    const amount = amountDays.get(key);
    const cost = costDays.get(key);
    daily.push({
      date: key,
      hit: amount?.hit ?? 0,
      miss: amount?.miss ?? 0,
      completion: amount?.completion ?? 0,
      costByCurrency: Object.fromEntries(
        [...(cost?.byCurrency ?? new Map()).entries()].map(([currency, value]) => [currency, round6(value)]),
      ),
      models: [...(cost?.models ?? new Map()).entries()]
        .filter(([, value]) => value > 0)
        .map(([model, value]) => ({ model, cost: round6(value) }))
        .sort((a, b) => b.cost - a.cost),
    });
  }
  return daily;
}

/** 单月聚合点：把一个月内的按日数据合并为一个序列点。 */
function foldMonthlyPoint(amountDays, costDays, monthKey) {
  let hit = 0;
  let miss = 0;
  let completion = 0;
  const byCurrency = new Map();
  const models = new Map();
  for (const [dateKey, day] of amountDays) {
    if (!dateKey.startsWith(monthKey)) continue;
    hit += day.hit;
    miss += day.miss;
    completion += day.completion;
  }
  for (const [dateKey, day] of costDays) {
    if (!dateKey.startsWith(monthKey)) continue;
    for (const [currency, value] of day.byCurrency) {
      byCurrency.set(currency, (byCurrency.get(currency) ?? 0) + value);
    }
    for (const [model, value] of day.models) {
      models.set(model, (models.get(model) ?? 0) + value);
    }
  }
  return {
    month: monthKey,
    hit,
    miss,
    completion,
    costByCurrency: Object.fromEntries([...byCurrency.entries()].map(([currency, value]) => [currency, round6(value)])),
    models: [...models.entries()]
      .filter(([, value]) => value > 0)
      .map(([model, value]) => ({ model, cost: round6(value) }))
      .sort((a, b) => b.cost - a.cost),
  };
}

/** 归一化余额视图（balance_infos 逐币种透传，不做币种假设）。 */
function projectBalance(data, apiKey) {
  const rawInfos = Array.isArray(data?.balance_infos) ? data.balance_infos : [];
  return {
    isAvailable: data?.is_available === true,
    keyHint: typeof apiKey === "string" && apiKey.length > 4 ? `***${apiKey.slice(-4)}` : null,
    balanceInfos: rawInfos.map((info) => ({
      currency: info?.currency ?? "",
      totalBalance: info?.total_balance ?? null,
      grantedBalance: info?.granted_balance ?? null,
      toppedUpBalance: info?.topped_up_balance ?? null,
    })),
  };
}

/** 解析 credential-ref：credentials 服务优先，进程环境变量回退。 */
async function resolveSecret(ctx, envName) {
  const credentials = ctx.get("credentials");
  if (credentials !== void 0) {
    try {
      const hit = await credentials.resolve(credentialRef(envName));
      if (hit !== void 0 && hit.value.length > 0) return hit.value;
    } catch {
      // 解析失败视为未配置，走环境变量回退
    }
  }
  const ambient = process.env[envName];
  return typeof ambient === "string" && ambient.length > 0 ? ambient : null;
}

/**
 * 带超时的 fetch。
 *
 * 外部 signal 与超时 signal 必须**合并**：旧实现写的是
 * `signal ?? controller.signal`——只要调用方传了 signal（RPC 调用几乎总是
 * 传），超时就永远不生效，平台接口卡住时整条查询会一直挂着。现在用
 * `AbortSignal.any` 把两者并起来（Node ≥ 20 可用）；老内核没有 `any` 时退回
 * 旧的行为（至少不会更差）。
 */
async function fetchWithTimeout(url, init, signal) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  const merged =
    signal !== undefined && signal !== null && typeof AbortSignal !== "undefined" &&
    typeof AbortSignal.any === "function"
      ? AbortSignal.any([signal, controller.signal])
      : (signal ?? controller.signal);
  try {
    return await fetch(url, { ...init, signal: merged });
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * 读取响应体并安全解析 JSON。
 *
 * 平台网关/WAF 偶尔回 **HTTP 200 + 空 body**（连接被截断、限流时的常见
 * 形态），此时 `response.json()` 抛 `Unexpected end of JSON input`——那条
 * 消息对使用者毫无信息量，也无法区分「令牌失效」「被拦」「网络断了」。
 * 这里把它变成可判断的三种结果，由调用方决定重试还是报错：
 *   - `{ kind: "ok", value }`；
 *   - `{ kind: "empty" }`：空 body（读体本身失败也算，如连接中断）；
 *   - `{ kind: "invalid", text }`：非 JSON（截断到 200 字符，便于日志）。
 */
async function readJsonSafely(response) {
  const text = await response.text().catch(() => "");
  if (text.trim() === "") return { kind: "empty" };
  try {
    return { kind: "ok", value: JSON.parse(text) };
  } catch {
    return { kind: "invalid", text: text.slice(0, 200) };
  }
}

/**
 * 用量接口返回空响应 / 非 JSON 时的可读错误。
 *
 * 这类失败通常是瞬时的（网关拦一次、连接断一次），所以调用方会先重试
 * 一次；重试仍失败才把这句话交给面板显示——比「Unexpected end of JSON
 * input」有用得多。
 */
function describeUsageBodyProblem(amountBody, costBody) {
  const empty = amountBody.kind === "empty" || costBody.kind === "empty";
  const invalid = amountBody.kind === "invalid" || costBody.kind === "invalid";
  if (empty && invalid) return "用量接口返回了空响应与非 JSON（平台网关可能拦了这次请求），请稍后重试";
  if (empty) return "用量接口返回空响应（平台网关可能拦了这次请求），请稍后重试";
  return "用量接口返回非 JSON 响应（平台网关可能拦了这次请求），请稍后重试";
}

/**
 * ── LevelDB 表解析（精确提取 userToken）──────────────────────────
 * Chromium 系浏览器把 localStorage 存为 LevelDB。记录值被
 * `{"value":"<token>","__version":"0"}` JSON 包裹，但数据块经 snappy
 * 压缩，键/值还可能被 compaction 拆分——裸字节扫描不可靠。这里实现
 * 最小表解析：footer → index 块 → 数据块句柄 → 逐块解压 → 条目遍历，
 * 精确读出 `_https://platform.deepseek.com\x00\x01userToken` 的值。
 * 解析失败（文件正被写入/异常布局）时回退启发式裸扫。
 */

/** LevelDB varint 读取（返回 [值, 新位置]）。 */
function readVarintAt(buf, pos) {
  let shift = 0;
  let result = 0;
  for (;;) {
    if (pos >= buf.length) throw new Error("varint eof");
    const byte = buf[pos++];
    result |= (byte & 0x7f) << shift;
    if ((byte & 0x80) === 0) return [result >>> 0, pos];
    shift += 7;
    if (shift > 35) throw new Error("varint too long");
  }
}

/**
 * snappy 解压（纯 JS）。注意：扩展字面量（tag>>2 === 60）的长度是
 * 紧随 tag 的单字节 + 1（并非 varint；>256 的字面量由编码器拆分为
 * 多个元素）。输出写满即停；单元素溢出时钳制（填充字节安全忽略）。
 */
function snappyDecompress(buf) {
  const [uncompressedLength, startPos] = readVarintAt(buf, 0);
  const out = Buffer.alloc(uncompressedLength);
  let pos = startPos;
  let op = 0;
  while (pos < buf.length && op < uncompressedLength) {
    const tag = buf[pos++];
    const type = tag & 0x03;
    let len;
    let offset;
    if (type === 0) {
      len = (tag >> 2) + 1;
      if (len > 60) {
        len = buf[pos++] + 1;
      }
      const take = Math.min(len, uncompressedLength - op, buf.length - pos);
      buf.copy(out, op, pos, pos + take);
      op += take;
      pos += len;
    } else {
      if (type === 1) {
        len = ((tag >> 2) & 0x07) + 4;
        offset = ((tag >> 5) << 8) | buf[pos++];
      } else if (type === 2) {
        len = (tag >> 2) + 1;
        offset = buf[pos] | (buf[pos + 1] << 8);
        pos += 2;
      } else {
        len = (tag >> 2) + 1;
        offset = buf[pos] | (buf[pos + 1] << 8) | (buf[pos + 2] << 16) | (buf[pos + 3] << 24);
        pos += 4;
      }
      if (offset <= 0 || offset > op) break;
      const take = Math.min(len, uncompressedLength - op);
      let src = op - offset;
      for (let i = 0; i < take; i++) out[op++] = out[src++];
    }
  }
  return out.subarray(0, op);
}

/** 解压一个 LevelDB 块（data + 1B 压缩类型 trailer）。 */
function decompressLevelDbBlock(buf, start, size) {
  if (start + size + 1 > buf.length) return null;
  const type = buf[start + size];
  const data = buf.subarray(start, start + size);
  if (type === 0) return Buffer.from(data);
  if (type === 1) {
    try {
      return snappyDecompress(data);
    } catch {
      return null;
    }
  }
  return null;
}

/** 遍历一个块内的条目（shared 前缀增量 + restart 数组跳过）。 */
function parseLevelDbEntries(block) {
  const entries = [];
  if (block.length < 5) return entries;
  const numRestarts = block.readUInt32LE(block.length - 4);
  const end = Math.max(0, block.length - 4 - numRestarts * 4);
  let pos = 0;
  let lastKey = Buffer.alloc(0);
  while (pos < end) {
    let shared;
    let nonShared;
    let valueLen;
    try {
      [shared, pos] = readVarintAt(block, pos);
      [nonShared, pos] = readVarintAt(block, pos);
      [valueLen, pos] = readVarintAt(block, pos);
    } catch {
      break;
    }
    if (pos + nonShared + valueLen > block.length) break;
    const key = Buffer.concat([lastKey.subarray(0, shared), block.subarray(pos, pos + nonShared)]);
    pos += nonShared;
    const value = block.subarray(pos, pos + valueLen);
    pos += valueLen;
    lastKey = key;
    entries.push({ key, value });
  }
  return entries;
}

/** 表格式 .ldb：footer → index 块 → 数据块 {off, size} 列表。 */
function ldbDataBlockHandles(buf) {
  if (buf.length < 48) return [];
  const pos0 = buf.length - 48;
  let pos = pos0;
  let metaOff;
  let metaSize;
  let indexOff;
  let indexSize;
  try {
    [metaOff, pos] = readVarintAt(buf, pos);
    [metaSize, pos] = readVarintAt(buf, pos);
    [indexOff, pos] = readVarintAt(buf, pos);
    [indexSize, pos] = readVarintAt(buf, pos);
  } catch {
    return [];
  }
  void metaOff;
  void metaSize;
  const indexBlock = decompressLevelDbBlock(buf, indexOff, indexSize);
  if (indexBlock === null) return [];
  const handles = [];
  for (const entry of parseLevelDbEntries(indexBlock)) {
    let p = 0;
    let off;
    let size;
    try {
      [off, p] = readVarintAt(entry.value, p);
      [size, p] = readVarintAt(entry.value, p);
    } catch {
      continue;
    }
    if (off >= 0 && size > 0 && off + size + 5 <= buf.length) handles.push({ off, size });
  }
  return handles;
}

/** 从条目的值 buffer 提取令牌：编码标记（0x01=UTF-8 / 0x00=UTF-16LE）+ JSON。 */
function tokenFromEntryValue(value) {
  if (value.length < 3) return null;
  let text = null;
  if (value[0] === 0x01) text = value.subarray(1).toString("utf8");
  else if (value[0] === 0x00) text = value.subarray(1).toString("utf16le");
  if (text === null) return null;
  const match = text.slice(0, 300).match(/"value"\s*:\s*"([A-Za-z0-9+/=]{40,200})"/);
  return match !== null ? match[1] : null;
}

/** 从单个 .ldb 文件精确提取 userToken（解析失败返回 null）。 */
function exactUserTokenFromLdb(path) {
  let buf;
  try {
    if (statSync(path).size > BROWSER_SCAN_MAX_BYTES) return null;
    buf = readFileSync(path);
  } catch {
    return null;
  }
  const handles = ldbDataBlockHandles(buf);
  if (handles.length === 0) return null;
  for (const handle of handles) {
    const block = decompressLevelDbBlock(buf, handle.off, handle.size);
    if (block === null) continue;
    for (const entry of parseLevelDbEntries(block)) {
      const key = entry.key.toString("latin1");
      if (key.includes("platform.deepseek.com\u0000\u0001userToken")) {
        const token = tokenFromEntryValue(entry.value);
        if (token !== null) return token;
      }
    }
  }
  return null;
}

/** 扫描本机浏览器 Local Storage LevelDB，提取 userToken 候选。
 * Chromium 系浏览器把 localStorage 存为 LevelDB：键形如
 * `_https://platform.deepseek.com\x00\x01userToken`，值为 `\x01`（编码
 * 标记）+ `{"value":"<token>","__version":"0"}`。分档：
 *   tier0：.ldb 表解析精确提取（footer → index → 数据块解压 → 条目）
 *   tier2：userToken 标记邻近的 JSON value（裸字节布局兜底）
 * **不再把 origin 文件里的任意 "value" 或独立 base64 串发给平台校验**
 * （2026-12-22）：那等于把浏览器 Local Storage 里与本插件无关的令牌/密钥
 * 候选外发给 DeepSeek 平台；只允许 userToken 精确提取或紧邻标记的值。
 * 登录后的新令牌落在 tier0 首位，快扫（前几候选）即可命中。
 */
function scanBrowserTokensDetailed() {
  const tiers = [[], [], [], []];
  const seen = new Set();
  const diagnostics = {
    roots: [],
    profiles: 0,
    files: 0,
    ldbFiles: 0,
    logFiles: 0,
    tiers: [0, 0, 0, 0],
    errors: [],
  };
  const push = (tier, token) => {
    if (!seen.has(token)) {
      seen.add(token);
      tiers[tier].push(token);
      diagnostics.tiers[tier] += 1;
    }
  };
  for (const root of BROWSER_ROOTS) {
    const home = homedir();
    const rootInfo = {
      path: root.startsWith(home) ? `~${root.slice(home.length)}` : basename(root),
      readable: false,
      profiles: 0,
      files: 0,
      candidates: 0,
    };
    let profiles = [];
    try {
      profiles = readdirSync(root);
      rootInfo.readable = true;
    } catch {
      diagnostics.roots.push(rootInfo);
      continue;
    }
    for (const profile of profiles) {
      if (profile === "Local State" || profile.startsWith(".")) continue;
      rootInfo.profiles += 1;
      diagnostics.profiles += 1;
      let files = [];
      try {
        files = readdirSync(join(root, profile, "Local Storage", "leveldb"));
      } catch {
        continue;
      }
      for (const file of files) {
        if (!file.endsWith(".ldb") && !file.endsWith(".log")) continue;
        rootInfo.files += 1;
        diagnostics.files += 1;
        if (file.endsWith(".ldb")) diagnostics.ldbFiles += 1;
        else diagnostics.logFiles += 1;
        const path = join(root, profile, "Local Storage", "leveldb", file);
        // tier0：.ldb 表解析精确提取（最可靠，1 次上游校验即命中）。
        if (file.endsWith(".ldb")) {
          const exact = exactUserTokenFromLdb(path);
          if (exact !== null) {
            push(0, exact);
            rootInfo.candidates += 1;
          }
        }
        let buf;
        try {
          if (statSync(path).size > BROWSER_SCAN_MAX_BYTES) continue;
          buf = readFileSync(path);
        } catch {
          continue;
        }
        const text = buf.toString("latin1");
        const hasOrigin = text.includes("platform.deepseek.com");
        const hasMarker = text.includes("userToken");
        if (!hasOrigin && !hasMarker) continue;
        // tier2：userToken 标记邻近的 JSON value（键/值未拆分布局兜底）。
        if (hasMarker) {
          let idx = 0;
          while ((idx = text.indexOf("userToken", idx)) !== -1) {
            const segment = text.slice(idx, idx + 600);
            const match = segment.match(/"value"\s*:\s*"([A-Za-z0-9+/=]{40,200})"/);
            if (match !== null) {
              const before = diagnostics.tiers[2];
              push(2, match[1]);
              if (diagnostics.tiers[2] > before) rootInfo.candidates += 1;
            }
            idx += 9;
          }
        }
      }
    }
    diagnostics.roots.push(rootInfo);
  }
  const byLen = (a, b) => Math.abs(a.length - 65) - Math.abs(b.length - 65);
  const candidates = [...tiers[0].sort(byLen), ...tiers[1].sort(byLen), ...tiers[2].sort(byLen), ...tiers[3].sort(byLen)].slice(
    0,
    MAX_CANDIDATES,
  );
  diagnostics.tiers = diagnostics.tiers.map((count) => Math.min(count, MAX_CANDIDATES));
  return { candidates, diagnostics };
}

function scanBrowserTokens() {
  return scanBrowserTokensDetailed().candidates;
}

/**
 * 校验候选令牌：平台用户摘要接口 `code === 0` 即有效。
 *
 * 返回三态而不是布尔：
 *   - `true`：明确有效；
 *   - `false`：明确无效（HTTP 非 2xx / `code !== 0` / 网络异常）；
 *   - `null`：**无法判定**（HTTP 2xx 但 body 空或非 JSON）——网关抖一下
 *     不能当成「令牌无效」，否则本机已登录的令牌会被白白丢掉。
 * 调用方用 `!== false` 接受，即 null 时乐观保留（后续用量查询会真正验证）。
 */
async function verifyPlatformToken(token, signal) {
  try {
    const response = await fetchWithTimeout(
      `${PLATFORM_BASE_URL}${USER_SUMMARY_PATH}`,
      { headers: { authorization: `Bearer ${token}`, ...PLATFORM_HEADERS } },
      signal,
    );
    if (!response.ok) return false;
    const body = await readJsonSafely(response);
    if (body.kind !== "ok") return null;
    return body.value?.code === 0;
  } catch {
    return false;
  }
}

export function apply(ctx, config = {}) {
  const apiKeyEnv = config.apiKeyEnv ?? DEFAULT_API_KEY_ENV;
  const baseURL = (config.baseURL ?? DEFAULT_BASE_URL).replace(/\/+$/u, "");

  let cache = null;
  let cacheAt = 0;

  // ── 中国法定节假日（节假日全天低谷）────────────────────────────────
  // 数据源 NateScarlet/holiday-cn（MIT，CI 每天抓国务院公告）：
  //   https://raw.githubusercontent.com/NateScarlet/holiday-cn/master/<year>.json
  // **不内置年度表**：每年 11 月国务院公布次年安排后 holiday-cn 自己会更新，
  // 这里按 TTL 重新拉取就拿到新数据——不需要人工维护。
  // 抓不到时依次退回磁盘缓存（标记 stale）→ 向上报错（客户端按普通峰谷判定）。
  const HOLIDAY_CACHE_TTL_MS = 6 * 60 * 60 * 1000;
  const HOLIDAY_DISK_FILE = "api-balance-holidays.json";
  const holidayCache = { table: null, at: 0, inFlight: null };
  // 历史月份序列缓存：月数据一天内几乎不变（仅月末回看），TTL 拉长到 10 分钟，
  // 避免每次刷新都串行重打 10 个上游请求。
  let monthSeriesCache = null;
  let monthSeriesCacheAt = 0;
  const MONTH_SERIES_CACHE_TTL_MS = 10 * 60 * 1000;

  // 浏览器自动扫描状态：来源记录、扫描节流与并发去重。
  const browserScan = config.browserScan !== false;
  const browserScanIntervalMs =
    typeof config.browserScanIntervalMs === "number" && config.browserScanIntervalMs > 0
      ? config.browserScanIntervalMs
      : 6 * 60 * 60 * 1000;
  const tokenState = {
    source: readTokenMeta().source === "browser" ? "browser" : "manual",
    lastScanAt: 0,
    lastReport: null,
    scanInFlight: null,
  };

  /**
   * 扫描本机浏览器并逐候选校验，命中即落盘（返回扫描报告）。
   * maxChecks 限制单次校验的候选数：登录轮询用小块快速校验（登录后
   * 新令牌落在标记邻近第一档，前几候选即可命中），避免每轮轮询都
   * 校验全部候选造成大量上游请求。
   */
  async function acquireBrowserToken(signal, maxChecks = MAX_CANDIDATES) {
    if (tokenState.scanInFlight !== null) return tokenState.scanInFlight;
    const run = (async () => {
      const started = Date.now();
      const { candidates, diagnostics } = scanBrowserTokensDetailed();
      const report = {
        candidates: candidates.length,
        found: false,
        elapsedMs: 0,
        checked: 0,
        maxChecks,
        tiers: diagnostics.tiers,
        roots: diagnostics.roots,
        profiles: diagnostics.profiles,
        files: diagnostics.files,
        ldbFiles: diagnostics.ldbFiles,
        logFiles: diagnostics.logFiles,
      };
      for (const token of candidates.slice(0, maxChecks)) {
        report.checked += 1;
        // **只接受明确验证成功（true）**：空响应/非 JSON 返回 null 不能
        // 当「有效」写盘（2026-12-22），否则平台不可达时会把猜测值当令牌保存。
        if ((await verifyPlatformToken(token, signal)) === true) {
          writeTokenFile(token);
          writeTokenMeta("browser");
          tokenState.source = "browser";
          report.found = true;
          break;
        }
      }
      report.elapsedMs = Date.now() - started;
      tokenState.lastScanAt = Date.now();
      tokenState.lastReport = report;
      return report;
    })();
    tokenState.scanInFlight = run;
    try {
      return await run;
    } finally {
      tokenState.scanInFlight = null;
    }
  }

  /** 平台令牌获取：落盘文件优先；无令牌且开启扫描时自动尝试本机浏览器。 */
  async function ensureUsageToken(signal, forceScan, maxChecks = MAX_CANDIDATES) {
    const existing = readTokenFile();
    if (existing !== null) {
      return { token: existing, source: tokenState.source, scan: null };
    }
    if (!browserScan) return { token: null, source: null, scan: null };
    if (forceScan !== true && Date.now() - tokenState.lastScanAt < browserScanIntervalMs) {
      // 节流窗口内不重扫，但回传上一次扫描报告：client 据此维持
      // 一致的「未登录」提示（而非退回旧指引），行为不再漂移。
      return { token: null, source: null, scan: tokenState.lastReport };
    }
    const report = await acquireBrowserToken(signal, maxChecks);
    const token = readTokenFile();
    return { token, source: token !== null ? tokenState.source : null, scan: report };
  }

  /** 查询平台用量（当日/当月/30日窗口 + 按日/按月图表序列）。
   * 平台接口单窗口上限 31 天：主窗口取 30 天；按月图表的历史月份
   * 逐月单独请求（月初到次月初 ≤ 31 天），当月复用主窗口数据。 */
  async function queryUsage(signal, tokenCtx) {
    const { token, source, scan } = tokenCtx;
    const tokenMeta = {
      tokenSource: source,
      scanReport: scan !== null ? scan : null,
      browserScanEnabled: browserScan,
    };
    if (token === null) {
      return {
        status: "no-token",
        reason: "notConnected",
        message: "尚未连接 DeepSeek 平台",
        ...tokenMeta,
      };
    }
    const headers = { authorization: `Bearer ${token}`, ...PLATFORM_HEADERS };
    const fetchWindow = async (days, attempt = 0) => {
      const { start, end, tz } = usageWindowParams(days);
      const query = `start=${start}&end=${end}&tz=${tz}`;
      const [amountResp, costResp] = await Promise.all([
        fetchWithTimeout(`${PLATFORM_BASE_URL}${USAGE_AMOUNT_PATH}?${query}`, { headers }, signal),
        fetchWithTimeout(`${PLATFORM_BASE_URL}${USAGE_COST_PATH}?${query}`, { headers }, signal),
      ]);
      if (!amountResp.ok || !costResp.ok) {
        const bad = !amountResp.ok ? amountResp : costResp;
        const body = await bad.text().catch(() => "");
        if (bad.status === 401 || /invalid token/i.test(body)) {
          clearTokenFile();
          tokenState.lastScanAt = 0; // 令牌失效：下次查询立即重扫浏览器
          return { invalid: true, reason: "tokenInvalid", message: "平台令牌已失效，请重新连接" };
        }
        return {
          invalid: false,
          reason: "usageHttp",
          params: { status: bad.status, body: body ? `: ${body.slice(0, 200)}` : "" },
          error: `用量接口返回 ${bad.status}${body ? `: ${body.slice(0, 200)}` : ""}`,
        };
      }
      // HTTP 200 但 body 空/非 JSON：平台网关的瞬时形态（限流、连接截断）。
      // 先重试一次再报错——这类失败通常第二次就成功，直接抛错只会让面板
      // 显示一句「Unexpected end of JSON input」。
      const [amountBody, costBody] = await Promise.all([
        readJsonSafely(amountResp),
        readJsonSafely(costResp),
      ]);
      if (amountBody.kind !== "ok" || costBody.kind !== "ok") {
        if (attempt < 1) {
          await new Promise((resolve) => setTimeout(resolve, 400));
          return fetchWindow(days, attempt + 1);
        }
        const empty = amountBody.kind === "empty" || costBody.kind === "empty";
        const invalid = amountBody.kind === "invalid" || costBody.kind === "invalid";
        return {
          invalid: false,
          reason: empty && invalid ? "usageBodyEmptyAndInvalid" : empty ? "usageBodyEmpty" : "usageBodyInvalid",
          error: describeUsageBodyProblem(amountBody, costBody),
        };
      }
      return {
        amountDays: parsePlatformAmount(amountBody.value, tz),
        costDays: parsePlatformCost(costBody.value, tz),
      };
    };

    try {
      const main = await fetchWindow(USAGE_WINDOW_DAYS);
      if (main.invalid === true) {
        return { status: "no-token", reason: main.reason ?? "tokenInvalid", message: main.message, ...tokenMeta };
      }
      if (main.error !== void 0) {
        return {
          status: "error",
          reason: main.reason ?? "usageFailed",
          params: main.params ?? {},
          message: main.error,
          ...tokenMeta,
        };
      }
      const { amountDays, costDays } = main;
      const windows = foldUsageWindows(
        recentDays(amountDays, USAGE_WINDOW_DAYS),
        recentDays(costDays, USAGE_WINDOW_DAYS),
      );
      const daily = foldDailySeries(amountDays, costDays);
      // 按月序列：当月复用主窗口；历史月份优先走 10 分钟缓存，缓存未命中
      // 时按月并发请求（每月 2 个接口，全部 Promise.all 并发；平台 WAF
      // 对短时少量并发无碍，且失败单月填零占位不影响其余月份）。
      const cacheNow = Date.now();
      const historyHit =
        monthSeriesCache !== null && cacheNow - monthSeriesCacheAt < MONTH_SERIES_CACHE_TTL_MS;
      let historyMonthly;
      if (historyHit) {
        historyMonthly = monthSeriesCache;
      } else {
        const fetchMonth = async (offset) => {
          const monthDate = new Date(new Date().getFullYear(), new Date().getMonth() - offset, 1);
          const monthKey = localMonthKey(monthDate.getTime());
          const monthStart = new Date(monthDate.getFullYear(), monthDate.getMonth(), 1);
          const monthEnd = new Date(monthDate.getFullYear(), monthDate.getMonth() + 1, 1);
          const startSec = Math.floor(monthStart.getTime() / 1000);
          const endSec = Math.floor(monthEnd.getTime() / 1000);
          const tzSec = -monthDate.getTimezoneOffset() * 60;
          const query = `start=${startSec}&end=${endSec}&tz=${tzSec}`;
          try {
            const [amountResp, costResp] = await Promise.all([
              fetchWithTimeout(`${PLATFORM_BASE_URL}${USAGE_AMOUNT_PATH}?${query}`, { headers }, signal),
              fetchWithTimeout(`${PLATFORM_BASE_URL}${USAGE_COST_PATH}?${query}`, { headers }, signal),
            ]);
            if (amountResp.ok && costResp.ok) {
              // 历史月份用同样的安全读取：空响应/非 JSON 时落进下面的
              // 零占位，不让一个坏月份把整条序列打崩。
              const [monthAmountBody, monthCostBody] = await Promise.all([
                readJsonSafely(amountResp),
                readJsonSafely(costResp),
              ]);
              if (monthAmountBody.kind === "ok" && monthCostBody.kind === "ok") {
                const monthAmount = parsePlatformAmount(monthAmountBody.value, tzSec);
                const monthCost = parsePlatformCost(monthCostBody.value, tzSec);
                return foldMonthlyPoint(monthAmount, monthCost, monthKey);
              }
            }
          } catch {
            // 单月失败填零占位
          }
          return { month: monthKey, hit: 0, miss: 0, completion: 0, costByCurrency: {}, models: [] };
        };
        historyMonthly = await Promise.all(
          Array.from({ length: MONTHLY_SERIES_MONTHS - 1 }, (_, i) => fetchMonth(i + 1)),
        );
        monthSeriesCache = historyMonthly;
        monthSeriesCacheAt = cacheNow;
      }
      const monthly = [foldMonthlyPoint(amountDays, costDays, localMonthKey(Date.now()))];
      monthly.push(...historyMonthly);
      return { status: "ok", windows, series: { daily, monthly }, ...tokenMeta };
    } catch (error) {
      const aborted = error?.name === "AbortError";
      return {
        status: "error",
        reason: aborted ? "usageTimeout" : "usageFailed",
        params: aborted ? {} : { detail: error instanceof Error ? error.message : String(error) },
        message: aborted
          ? "用量查询超时"
          : `用量查询失败 — ${error instanceof Error ? error.message : String(error)}`,
        ...tokenMeta,
      };
    }
  }

  // 令牌回传端点：仅放行 platform.deepseek.com 的跨域 POST（CORS 预检 +
  // 实际请求），令牌落盘 0600 文件，响应不回显令牌。
  const corsHeaders = {
    "access-control-allow-origin": PLATFORM_BASE_URL,
    "access-control-allow-methods": "POST, OPTIONS",
    "access-control-allow-headers": "content-type",
    "access-control-max-age": "600",
    vary: "Origin",
  };

  const readJsonBody = (req, maxBytes = 64 * 1024) =>
    new Promise((resolve) => {
      let body = "";
      req.on("data", (chunk) => {
        body += chunk;
        if (body.length > maxBytes) req.destroy();
      });
      req.on("end", () => {
        try {
          resolve(JSON.parse(body));
        } catch {
          resolve(null);
        }
      });
      req.on("error", () => resolve(null));
    });

  // 服务状态：浏览器 → host → status.deepseek.com（那站没有 CORS 头，必须走服务端）。
  ctx.effect(() => {
    const disposeStatus = ctx.webServer.register({
      kind: "exact",
      path: STATUS_ROUTE,
      handler: async (req, res) => {
        for (const [key, value] of Object.entries(corsHeaders)) res.setHeader(key, value);
        if (req.method === "OPTIONS") {
          res.writeHead(204);
          res.end();
          return;
        }
        if (req.method !== "GET") {
          res.writeHead(405, { "content-type": "application/json" });
          res.end(JSON.stringify({ ok: false, error: "method not allowed" }));
          return;
        }
        const payload = await loadStatusFeed();
        res.writeHead(200, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
        res.end(JSON.stringify(payload));
      },
    });
    return () => {
      disposeStatus?.();
    };
  });

  // 组件可用性（状态页主视图）：名字 + 百分比 + 故障区间。
  ctx.effect(() => {
    const disposeComponents = ctx.webServer.register({
      kind: "exact",
      path: STATUS_COMPONENTS_ROUTE,
      handler: async (req, res) => {
        for (const [key, value] of Object.entries(corsHeaders)) res.setHeader(key, value);
        if (req.method === "OPTIONS") {
          res.writeHead(204);
          res.end();
          return;
        }
        if (req.method !== "GET") {
          res.writeHead(405, { "content-type": "application/json" });
          res.end(JSON.stringify({ ok: false, error: "method not allowed" }));
          return;
        }
        const payload = await loadStatusDetail();
        res.writeHead(200, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
        res.end(JSON.stringify(payload));
      },
    });
    return () => {
      disposeComponents?.();
    };
  });

  // 历史事件分页（「加载更多」）。
  ctx.effect(() => {
    const disposeEvents = ctx.webServer.register({
      kind: "exact",
      path: STATUS_EVENTS_ROUTE,
      handler: async (req, res) => {
        for (const [key, value] of Object.entries(corsHeaders)) res.setHeader(key, value);
        if (req.method === "OPTIONS") {
          res.writeHead(204);
          res.end();
          return;
        }
        if (req.method !== "GET") {
          res.writeHead(405, { "content-type": "application/json" });
          res.end(JSON.stringify({ ok: false, error: "method not allowed" }));
          return;
        }
        let offset = 0;
        let limit = 10;
        try {
          const url = new URL(req.url ?? "", "http://localhost");
          offset = Math.max(0, Number.parseInt(url.searchParams.get("offset") ?? "0", 10) || 0);
          // 上限 50：别让人用一个大的 limit 把上游那一大坨一次要完。
          limit = Math.min(50, Math.max(1, Number.parseInt(url.searchParams.get("limit") ?? "10", 10) || 10));
        } catch {
          // 解析失败就用默认值
        }
        const payload = await loadStatusEvents(offset, limit);
        res.writeHead(200, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
        res.end(JSON.stringify(payload));
      },
    });
    return () => {
      disposeEvents?.();
    };
  });

  ctx.effect(() => {
    const disposeToken = ctx.webServer.register({
      kind: "exact",
      path: TOKEN_ROUTE,
      handler: async (req, res) => {
        for (const [key, value] of Object.entries(corsHeaders)) res.setHeader(key, value);
        if (req.method === "OPTIONS") {
          res.writeHead(204);
          res.end();
          return;
        }
        if (req.method !== "POST") {
          res.writeHead(405, { "content-type": "application/json" });
          res.end(JSON.stringify({ ok: false, error: "method not allowed" }));
          return;
        }
        const origin = req.headers.origin;
        // 放行：无 Origin（非浏览器客户端）；platform.deepseek.com 页面
        // （跨域回传命令）；webui 自身（同源 fetch，桌面/移动端手动输入）。
        // 浏览器跨域请求必带 Origin，恶意第三方域与 Host 不匹配即被拒。
        let sameOrigin = false;
        if (typeof origin === "string" && typeof req.headers.host === "string") {
          try {
            sameOrigin = new URL(origin).host === req.headers.host;
          } catch {
            sameOrigin = false;
          }
        }
        if (origin !== void 0 && origin !== PLATFORM_BASE_URL && !sameOrigin) {
          res.writeHead(403, { "content-type": "application/json" });
          res.end(JSON.stringify({ ok: false, error: "origin rejected" }));
          return;
        }
        const payload = await readJsonBody(req);
        const token = typeof payload?.token === "string" ? payload.token.trim() : "";
        if (token.length === 0) {
          res.writeHead(400, { "content-type": "application/json" });
          res.end(JSON.stringify({ ok: false, error: "token is required" }));
          return;
        }
        writeTokenFile(token);
        writeTokenMeta("manual");
        tokenState.source = "manual";
        res.writeHead(200, { "content-type": "application/json" });
        res.end(JSON.stringify({ ok: true }));
      },
    });
    const disposeClear = ctx.webServer.register({
      kind: "exact",
      path: TOKEN_CLEAR_ROUTE,
      handler: (req, res) => {
        if (req.method !== "POST") {
          res.writeHead(405, { "content-type": "application/json" });
          res.end(JSON.stringify({ ok: false, error: "method not allowed" }));
          return;
        }
        clearTokenFile();
        res.writeHead(200, { "content-type": "application/json" });
        res.end(JSON.stringify({ ok: true }));
      },
    });
    return () => {
      disposeToken();
      disposeClear();
    };
  }, "api-balance: token routes");

  // 语音包存取（zip 导入 → 目录存储 + 音频 URL 服务）+ 自定义 TTS 代理。
  ctx.effect(() => {
    /** 读取二进制请求体（zip 上传）。 */
    const readRawBody = (req, maxBytes) =>
      new Promise((resolve) => {
        const chunks = [];
        let size = 0;
        req.on("data", (chunk) => {
          size += chunk.length;
          if (size > maxBytes) {
            req.destroy();
            resolve(null);
            return;
          }
          chunks.push(chunk);
        });
        req.on("end", () => resolve(Buffer.concat(chunks)));
        req.on("error", () => resolve(null));
      });

    const audioType = (name) => {
      const ext = name.toLowerCase().split(".").pop();
      if (ext === "wav") return "audio/wav";
      if (ext === "ogg" || ext === "oga") return "audio/ogg";
      if (ext === "webm") return "audio/webm";
      if (ext === "m4a" || ext === "mp4" || ext === "aac") return "audio/mp4";
      if (ext === "flac") return "audio/flac";
      return "audio/mpeg";
    };

    const disposeVoicepack = ctx.webServer.register({
      kind: "exact",
      path: VOICEPACK_ROUTE,
      handler: async (req, res) => {
        if (req.method === "GET") {
          const state = readVoicepackState();
          const packs = listVoicepackPacks().map(({ id, manifest }) => {
            const segments = {};
            for (const [key, value] of Object.entries(manifest.segments ?? {})) {
              if (typeof value !== "string" || value.length === 0) continue;
              segments[key] = { url: `${VOICEPACK_AUDIO_PREFIX}${encodeURIComponent(id)}/${encodeURIComponent(key)}` };
            }
            const greetingKeys = Array.isArray(manifest.greetingKeys) ? manifest.greetingKeys : [];
            const greetings = greetingKeys
              .filter((key) => typeof key === "string" && segments[key] !== void 0)
              .map((key) => ({ url: segments[key].url }));
            return { id, name: manifest.name ?? id, lang: manifest.lang ?? "", segments, greetings };
          });
          res.writeHead(200, { "content-type": "application/json" });
          res.end(JSON.stringify({ packs, active: typeof state.active === "string" ? state.active : null }));
          return;
        }
        if (req.method === "POST") {
          const zipBuf = await readRawBody(req, VOICEPACK_MAX_BYTES);
          if (zipBuf === null || zipBuf.length === 0) {
            res.writeHead(400, { "content-type": "application/json" });
            res.end(JSON.stringify({ ok: false, error: "zip body is required (application/zip)" }));
            return;
          }
          const entries = await readZipEntries(zipBuf);
          if (entries === null || entries.size === 0) {
            res.writeHead(400, { "content-type": "application/json" });
            res.end(JSON.stringify({ ok: false, error: "invalid zip archive" }));
            return;
          }
          const manifestBuf = entries.get("manifest.json");
          if (manifestBuf === undefined) {
            res.writeHead(400, { "content-type": "application/json" });
            res.end(JSON.stringify({ ok: false, error: 'zip must contain "manifest.json"' }));
            return;
          }
          let manifest;
          try {
            manifest = JSON.parse(manifestBuf.toString("utf8"));
          } catch {
            res.writeHead(400, { "content-type": "application/json" });
            res.end(JSON.stringify({ ok: false, error: "manifest.json is not valid JSON" }));
            return;
          }
          if (manifest === null || typeof manifest !== "object" || manifest.format !== "dsh-api-balance-voice-pack") {
            res.writeHead(400, { "content-type": "application/json" });
            res.end(JSON.stringify({ ok: false, error: 'manifest format must be "dsh-api-balance-voice-pack"' }));
            return;
          }
          if (manifest.segments === null || typeof manifest.segments !== "object") {
            res.writeHead(400, { "content-type": "application/json" });
            res.end(JSON.stringify({ ok: false, error: "manifest segments object is required" }));
            return;
          }
          const segmentKeys = Object.keys(manifest.segments);
          if (segmentKeys.length === 0 || segmentKeys.length > VOICEPACK_MAX_FILES) {
            res.writeHead(400, { "content-type": "application/json" });
            res.end(JSON.stringify({ ok: false, error: `segments must be 1..${VOICEPACK_MAX_FILES} entries` }));
            return;
          }
          const files = new Map();
          for (const key of segmentKeys) {
            if (!/^[A-Za-z0-9_-]{1,32}$/u.test(key)) {
              res.writeHead(400, { "content-type": "application/json" });
              res.end(JSON.stringify({ ok: false, error: `invalid segment key "${key}"` }));
              return;
            }
            const ref = manifest.segments[key];
            if (typeof ref !== "string" || ref.length === 0) {
              res.writeHead(400, { "content-type": "application/json" });
              res.end(JSON.stringify({ ok: false, error: `segment "${key}" must reference a file path` }));
              return;
            }
            const data = entries.get(ref);
            if (data === undefined) {
              res.writeHead(400, { "content-type": "application/json" });
              res.end(JSON.stringify({ ok: false, error: `segment "${key}" file "${ref}" not found in zip` }));
              return;
            }
            if (data.length === 0 || data.length > VOICEPACK_MAX_FILE_BYTES) {
              res.writeHead(413, { "content-type": "application/json" });
              res.end(JSON.stringify({ ok: false, error: `segment "${key}" file too large` }));
              return;
            }
            const ext = basename(ref).includes(".") ? basename(ref).split(".").pop().toLowerCase() : "bin";
            if (!/^[a-z0-9]{1,8}$/u.test(ext)) {
              res.writeHead(400, { "content-type": "application/json" });
              res.end(JSON.stringify({ ok: false, error: `segment "${key}" file name invalid` }));
              return;
            }
            files.set(key, { name: `${key}.${ext}`, data });
          }
          // 可选问候音频集：页面刷新时随机播放一个（manifest.greetings 为文件路径数组）。
          const greetingRefs = Array.isArray(manifest.greetings) ? manifest.greetings : [];
          if (greetingRefs.length > VOICEPACK_MAX_FILES) {
            res.writeHead(400, { "content-type": "application/json" });
            res.end(JSON.stringify({ ok: false, error: `greetings must be 0..${VOICEPACK_MAX_FILES} entries` }));
            return;
          }
          const greetingFiles = [];
          for (const [index, ref] of greetingRefs.entries()) {
            if (typeof ref !== "string" || ref.length === 0) {
              res.writeHead(400, { "content-type": "application/json" });
              res.end(JSON.stringify({ ok: false, error: `greetings[${index}] must reference a file path` }));
              return;
            }
            const data = entries.get(ref);
            if (data === undefined) {
              res.writeHead(400, { "content-type": "application/json" });
              res.end(JSON.stringify({ ok: false, error: `greetings[${index}] file "${ref}" not found in zip` }));
              return;
            }
            if (data.length === 0 || data.length > VOICEPACK_MAX_FILE_BYTES) {
              res.writeHead(413, { "content-type": "application/json" });
              res.end(JSON.stringify({ ok: false, error: `greetings[${index}] file too large` }));
              return;
            }
            const ext = basename(ref).includes(".") ? basename(ref).split(".").pop().toLowerCase() : "bin";
            if (!/^[a-z0-9]{1,8}$/u.test(ext)) {
              res.writeHead(400, { "content-type": "application/json" });
              res.end(JSON.stringify({ ok: false, error: `greetings[${index}] file name invalid` }));
              return;
            }
            greetingFiles.push({ key: `greet${index}`, name: `greet${index}.${ext}`, data });
          }
          const id = `p${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
          const packDir = join(voicepackPacksDir(), id);
          try {
            mkdirSync(packDir, { recursive: true });
            for (const [key, file] of files) {
              writeFileSync(join(packDir, file.name), file.data, { mode: 0o600 });
            }
            for (const file of greetingFiles) {
              writeFileSync(join(packDir, file.name), file.data, { mode: 0o600 });
            }
            const segmentNames = Object.fromEntries([...files.keys()].map((key) => [key, `${key}.${files.get(key).name.split(".").pop()}`]));
            for (const file of greetingFiles) {
              segmentNames[file.key] = file.name;
            }
            const stored = {
              ...manifest,
              segments: segmentNames,
              greetingKeys: greetingFiles.map((file) => file.key),
            };
            writeFileSync(join(packDir, "manifest.json"), JSON.stringify(stored), { mode: 0o600 });
            const state = readVoicepackState();
            state.active = id;
            writeVoicepackState(state);
          } catch {
            res.writeHead(500, { "content-type": "application/json" });
            res.end(JSON.stringify({ ok: false, error: "failed to write voice pack" }));
            return;
          }
          res.writeHead(200, { "content-type": "application/json" });
          res.end(JSON.stringify({ ok: true, id }));
          return;
        }
        if (req.method === "DELETE") {
          const ids = (new URL(req.url, "http://localhost").searchParams.get("ids") ?? "")
            .split(",")
            .map((id) => id.trim())
            .filter((id) => /^[A-Za-z0-9_-]{1,48}$/u.test(id));
          if (ids.length === 0) {
            res.writeHead(400, { "content-type": "application/json" });
            res.end(JSON.stringify({ ok: false, error: "ids query is required" }));
            return;
          }
          const state = removeVoicepackPacks(ids);
          res.writeHead(200, { "content-type": "application/json" });
          res.end(JSON.stringify({ ok: true, active: state.active ?? null }));
          return;
        }
        res.writeHead(405, { "content-type": "application/json" });
        res.end(JSON.stringify({ ok: false, error: "method not allowed" }));
      },
    });
    // 激活语音包：POST { id }。
    const disposeActivate = ctx.webServer.register({
      kind: "exact",
      path: `${VOICEPACK_ROUTE}/activate`,
      handler: async (req, res) => {
        if (req.method !== "POST") {
          res.writeHead(405, { "content-type": "application/json" });
          res.end(JSON.stringify({ ok: false, error: "method not allowed" }));
          return;
        }
        const payload = await readJsonBody(req, 4 * 1024);
        const id = typeof payload?.id === "string" ? payload.id : "";
        if (!/^[A-Za-z0-9_-]{1,48}$/u.test(id) || !listVoicepackPacks().some((pack) => pack.id === id)) {
          res.writeHead(404, { "content-type": "application/json" });
          res.end(JSON.stringify({ ok: false, error: "voice pack not found" }));
          return;
        }
        const state = readVoicepackState();
        state.active = id;
        writeVoicepackState(state);
        res.writeHead(200, { "content-type": "application/json" });
        res.end(JSON.stringify({ ok: true }));
      },
    });
    // 音频前缀路由：/api/api-balance/voicepack/audio/<id>/<key> → 文件字节。
    const disposeAudio = ctx.webServer.register({
      kind: "prefix",
      path: VOICEPACK_AUDIO_PREFIX,
      handler: (req, res) => {
        if (req.method !== "GET") {
          res.writeHead(405, { "content-type": "application/json" });
          res.end(JSON.stringify({ ok: false, error: "method not allowed" }));
          return;
        }
        const rest = decodeURIComponent(req.url.slice(VOICEPACK_AUDIO_PREFIX.length)).split("?")[0].split("/");
        const id = rest[0] ?? "";
        const key = rest[1] ?? "";
        if (!/^[A-Za-z0-9_-]{1,48}$/u.test(id) || !/^[A-Za-z0-9_-]{1,32}$/u.test(key)) {
          res.writeHead(400, { "content-type": "application/json" });
          res.end(JSON.stringify({ ok: false, error: "invalid audio path" }));
          return;
        }
        let manifest = null;
        try {
          manifest = JSON.parse(readFileSync(join(voicepackPacksDir(), id, "manifest.json"), "utf8"));
        } catch {
          // 404 分支
        }
        const file = manifest !== null && typeof manifest.segments === "object" ? manifest.segments[key] : null;
        if (typeof file !== "string" || file.length === 0) {
          res.writeHead(404, { "content-type": "application/json" });
          res.end(JSON.stringify({ ok: false, error: "segment not found" }));
          return;
        }
        try {
          const buf = readFileSync(join(voicepackPacksDir(), id, file));
          res.writeHead(200, { "content-type": audioType(file), "content-length": buf.length, "cache-control": "no-store" });
          res.end(buf);
        } catch {
          res.writeHead(404, { "content-type": "application/json" });
          res.end(JSON.stringify({ ok: false, error: "segment file missing" }));
        }
      },
    });
    // ── 本地语音（2026-11-15）───────────────────────────────────────────
    //
    // 只做转发：浏览器 → 本端点（同源）→ voice-gateway（127.0.0.1:8605）。
    // **参考音频/文稿不经过这里**——它们只在 gateway 进程里读盘，
    // 这个端点的请求体只有 `{ text }`，参数里根本没有那两个字段。
    // 调试上报：把客户端每条消息的祖先链结构写进 host 日志。
    // **不是为了留痕好看，是因为她手上没有开发者工具** ——
    // 手机浏览器没有「右键检查」，我猜了九轮都猜不中 DOM 形状。
    const disposeDebug = ctx.webServer.register({
      kind: "exact",
      path: DEBUG_ROUTE,
      handler: async (req, res) => {
        if (req.method !== "POST") { res.writeHead(405); res.end(); return; }
        let payload;
        try { payload = await readJsonBody(req, 64 * 1024); } catch { payload = null; }
        // **默认不把对话正文写进宿主日志**（2026-12-22）：客户端上报里
        // 有 SpeakText.head/tail、DOM 文本预览等；只有结构化字段（类名、
        // 长度、路由、错误）够查 DOM/音频问题时，不应落盘对话内容。
        // 需要全文时显式设 API_BALANCE_TTS_DEBUG_FULL=1。
        if (process.env.API_BALANCE_TTS_DEBUG_FULL === "1") {
          console.log(`TTS-DEBUG ${JSON.stringify(payload)}`);
        } else {
          console.log(`TTS-DEBUG ${JSON.stringify(redactDebugPayload(payload))}`);
        }
        res.writeHead(200, { "content-type": "application/json" });
        res.end(JSON.stringify({ ok: true }));
      },
    });

    // ── 语音服务状态（只读，2026-11-27）─────────────────────────────────
    // 见 `VOICE_STATUS_ROUTE` 上方注释：这个端点的全部理由是**让降级可见**。
    // 不嵌自己的 ctx.effect——它和 SPEECH 端点同属外层这个 effect 的生命周期。
    const readVoiceBackend = () => new Promise((resolve) => {
      // **必须带 --user**：breeze-tts 是用户级 unit，系统 journal 里没有它的行。
      // 用异步 execFile，避免没有该 unit 的机器上同步阻塞 Host 事件循环。
      //
      // 2026-12-28：原来读最近 200 行（`-n 200`）——可 `backend:` 只在服务启动时
      // 打一行，之后的 TTS 进度行很快把它挤出窗口（本机实测 3488 行日志，最近
      // 一条在 235 行之前），于是读成 null、界面只显示「正常」，看不出跑在
      // CPU 还是 GPU。这里改成让 journalctl 自己按 MESSAGE 过滤（--grep），
      // 倒序取最新一条匹配行（--reverse -n 1）。
      execFile(
        "journalctl",
        ["--user", "-u", voiceServiceName(), "--grep", "backend:", "-n", "1", "--reverse", "--no-pager", "-o", "cat"],
        { encoding: "utf8", timeout: 5000, maxBuffer: 2 * 1024 * 1024 },
        (error, stdout) => {
          if (error) {
            resolve(null);
            return;
          }
          const line = String(stdout).trim();
          if (line.length === 0) {
            resolve(null);
            return;
          }
          const m = line.match(/backend:\s*([A-Za-z0-9]+)/);
          resolve(m === null ? null : m[1]);
        },
      );
    });
    const disposeVoiceStatus = ctx.webServer.register({
      kind: "exact",
      path: VOICE_STATUS_ROUTE,
      handler: async (req, res) => {
        if (req.method !== "GET") {
          res.writeHead(405, { "content-type": "application/json" });
          res.end(JSON.stringify({ ok: false, error: "method not allowed" }));
          return;
        }
        const startedAt = Date.now();
        const managed = managedBreezeEnabled();
        const voiceEndpoint = voiceEndpointUrl();
        let reachable = false;
        let health = null;
        let reason = null;
        try {
          const r = await fetch(`${voiceEndpoint}/health`, { signal: AbortSignal.timeout(3000) });
          if (r.ok) {
            reachable = true;
            health = await r.json().catch(() => null);
          } else {
            reason = `health ${r.status}`;
          }
        } catch (e) {
          reason = e?.name === "TimeoutError" || e?.name === "AbortError" ? "timeout" : "unreachable";
        }
        const backend = managed ? managedBreeze.status().lastBackend : await readVoiceBackend();
        res.writeHead(200, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
        res.end(JSON.stringify({
          ok: true,
          endpoint: voiceEndpoint,
          managed,
          voiceId: voiceDefaultVoiceId(),
          reachable,
          reason,
          latencyMs: Date.now() - startedAt,
          // **后端单独给**：它是这里唯一会静默退一档的量。
          //   vulkan → 正常（首块 ~180ms） / cpu → 慢十几倍 / null → 没量到，不是正常
          backend,
          degraded: typeof backend === "string" && !/^vulkan/i.test(backend),
          health,
        }));
      },
    });

    // ── 开发者模式只读诊断（版本、配置来源、脱敏的浏览器登录扫描报告）──
    const disposeDebugStatus = ctx.webServer.register({
      kind: "exact",
      path: DEBUG_STATUS_ROUTE,
      handler: async (req, res) => {
        if (req.method !== "GET") {
          res.writeHead(405, { "content-type": "application/json" });
          res.end(JSON.stringify({ ok: false, error: "method not allowed" }));
          return;
        }
        const cfg = readPluginConfig();
        const report = tokenState.lastReport;
        const payload = {
          ok: true,
          generatedAt: Date.now(),
          plugin: PLUGIN_INFO,
          server: {
            node: process.version,
            platform: process.platform,
            arch: process.arch,
          },
          developer: {
            forcedDisabled: devModeForceDisabled(),
            configDevMode: cfg.devMode,
            env: (process.env.DSH_API_BALANCE_DEV_MODE ?? "").trim() || null,
          },
          config: {
            path: cfg.path,
            exists: cfg.exists,
            error: cfg.error,
            source: cfg.source,
            declarative: cfg.source === "nixos",
          },
          browserScan: {
            enabled: browserScan,
            intervalMs: browserScanIntervalMs,
            maxChecks: MAX_CANDIDATES,
            inFlight: tokenState.scanInFlight !== null,
            lastScanAt: tokenState.lastScanAt > 0 ? tokenState.lastScanAt : null,
            tokenSource: tokenState.source,
            tokenPresent: readTokenFile() !== null,
            // 只含计数/路径标签/耗时；绝不含令牌值。
            report: report === null ? null : JSON.parse(JSON.stringify(report)),
          },
        };
        res.writeHead(200, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
        res.end(JSON.stringify(payload));
      },
    });

    // ── Breeze 模型/音色配置 ────────────────────────────────────────────
    // 模型变动会写状态文件并重启 user 级 breeze-tts；音色模式只改本地配置。
    let voiceModelSwitchBusy = false;
    const disposeVoiceConfig = ctx.webServer.register({
      kind: "exact",
      path: VOICE_CONFIG_ROUTE,
      handler: async (req, res) => {
        const send = (status, payload) => {
          res.writeHead(status, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
          res.end(JSON.stringify(payload));
        };
        if (req.method === "GET") {
          send(200, voiceConfigSnapshot());
          return;
        }
        if (req.method !== "POST") {
          send(405, { ok: false, error: "method not allowed" });
          return;
        }
        let payload;
        try {
          payload = await readJsonBody(req, 16 * 1024);
        } catch {
          payload = null;
        }
        if (payload === null || typeof payload !== "object") {
          send(400, { ok: false, code: "voiceInvalidJson", error: "invalid json" });
          return;
        }

        if (Object.prototype.hasOwnProperty.call(payload, "managedAction")) {
          const action = payload.managedAction;
          if (action !== "install" && action !== "start" && action !== "stop" && action !== "restart") {
            send(400, { ok: false, code: "managedInvalidAction", params: { action: String(action) }, error: "unknown managed action" });
            return;
          }
          if (voiceExternalConfigured()) {
            send(409, { ok: false, code: "managedUnavailable", params: {}, error: "external Breeze service is configured" });
            return;
          }
          const support = managedBreeze.supportInfo();
          if (!support.supported) {
            send(501, {
              ok: false,
              code: support.reason === "nixos" ? "managedNixos" : "managedUnsupported",
              params: { platform: support.platform, arch: support.arch },
              error: "plugin-managed Breeze is not supported on this platform",
            });
            return;
          }
          if (action === "install" && payload.acceptLicense !== true) {
            send(400, { ok: false, code: "managedLicenseRequired", params: {}, error: "license acceptance is required" });
            return;
          }
          if (managedBreezeBusy() || voiceModelSwitchBusy) {
            send(409, { ok: false, code: "managedBusy", params: {}, error: "managed Breeze is busy" });
            return;
          }
          if (action === "install") {
            managedBreeze.writeConfig({ licenseAccepted: true });
            const promise = installManagedBreeze().catch(() => {}).finally(() => {
              if (managedInstallPromise === promise) managedInstallPromise = null;
            });
            managedInstallPromise = promise;
            send(202, voiceConfigSnapshot());
            return;
          }
          if (action === "start") {
            if (!managedBreeze.isInstalled()) {
              send(409, { ok: false, code: "managedNotInstalled", params: {}, error: "Breeze runtime is not installed" });
              return;
            }
            managedBreeze.writeConfig({ ...managedBreeze.readConfig(), enabled: true });
            managedOperationBusy = true;
            void managedBreeze.start().catch(() => {}).finally(() => {
              managedOperationBusy = false;
            });
            send(202, voiceConfigSnapshot());
            return;
          }
          if (action === "stop") {
            await managedBreeze.stop({ disable: true });
            send(200, voiceConfigSnapshot());
            return;
          }
          if (action === "restart") {
            if (!managedBreeze.isInstalled()) {
              send(409, { ok: false, code: "managedNotInstalled", params: {}, error: "Breeze runtime is not installed" });
              return;
            }
            managedBreeze.writeConfig({ ...managedBreeze.readConfig(), enabled: true });
            managedOperationBusy = true;
            await managedBreeze.stop({ disable: false });
            void managedBreeze.start().catch(() => {}).finally(() => {
              managedOperationBusy = false;
            });
            send(202, voiceConfigSnapshot());
            return;
          }
        }

        let nextVoiceMode = null;
        if (Object.prototype.hasOwnProperty.call(payload, "voiceMode")) {
          if (payload.voiceMode !== "default" && payload.voiceMode !== "clone") {
            send(400, { ok: false, code: "voiceInvalidMode", error: "voiceMode must be default or clone" });
            return;
          }
          if (payload.voiceMode === "clone" && readCloneInfo() === null) {
            send(400, { ok: false, code: "voiceCloneMissing", error: "clone voice file/text is missing" });
            return;
          }
          nextVoiceMode = payload.voiceMode;
        }

        if (Object.prototype.hasOwnProperty.call(payload, "modelMode")) {
          if (payload.modelMode !== "default" && payload.modelMode !== "variant") {
            send(400, { ok: false, code: "modelInvalidMode", error: "modelMode must be default or variant" });
            return;
          }
          if (voiceModelSwitchBusy) {
            send(409, { ok: false, code: "modelBusy", error: "a model switch is already in progress" });
            return;
          }
          const managedMode = managedBreezeEnabled();
          const statePath = voiceModelStatePath();
          if (!managedMode && statePath === "") {
            send(501, {
              ok: false,
              code: "modelDisabled",
              error: "model switching is not enabled in this deployment (DSH_VOICE_MODEL_STATE missing)",
            });
            return;
          }
          if (managedMode && managedBreezeBusy()) {
            send(409, { ok: false, code: "managedBusy", params: {}, error: "managed Breeze is busy" });
            return;
          }
          if (managedMode && !managedBreeze.isInstalled()) {
            send(409, { ok: false, code: "managedNotInstalled", params: {}, error: "Breeze runtime is not installed" });
            return;
          }
          let variant = null;
          if (payload.modelMode === "variant") {
            const variantId = typeof payload.variantId === "string" ? payload.variantId.trim() : "";
            variant = BREEZE_MODEL_CATALOG.find((item) => item.id === variantId) ?? null;
            if (variant === null) {
              send(400, { ok: false, code: "modelUnknownVariant", error: "unknown model variant" });
              return;
            }
          } else if (managedMode) {
            variant = defaultManagedVariant();
          }
          if (nextVoiceMode !== null) {
            try {
              writeVoiceConfig({ voiceMode: nextVoiceMode });
            } catch (error) {
              send(500, {
                ok: false,
                code: "voiceSaveConfigFailed",
                params: { detail: String(error?.message ?? error) },
                error: `无法保存音色配置：${String(error?.message ?? error)}`,
              });
              return;
            }
            nextVoiceMode = null;
          }
          voiceModelInstall = null;
          voiceModelSwitchBusy = true;
          if (managedMode) {
            if (variant !== null && !variantCachedIntact(variant)) {
              voiceModelInstall = {
                phase: "downloading",
                variantId: variant.id,
                received: 0,
                total: variant.bytes,
                error: null,
              };
              void downloadAndSwitchVoiceModel(variant, "", async () => {
                await switchManagedModelAction(variant, payload.modelMode);
              }).finally(() => {
                voiceModelSwitchBusy = false;
              });
              send(202, voiceConfigSnapshot());
              return;
            }
            try {
              await switchManagedModelAction(variant, payload.modelMode);
            } catch (error) {
              send(502, {
                ok: false,
                code: "modelSwitchFailed",
                params: { detail: String(error?.message ?? error) },
                error: `模型切换失败：${String(error?.message ?? error)}`,
                rolledBack: error?.rolledBack === true,
              });
              return;
            } finally {
              voiceModelSwitchBusy = false;
            }
            send(200, voiceConfigSnapshot());
            return;
          }
          if (variant !== null && !variantCachedIntact(variant)) {
            // 首次选该分支：后台下载 + 校验 + 重启；UI 轮询 GET 看进度。
            voiceModelInstall = {
              phase: "downloading",
              variantId: variant.id,
              received: 0,
              total: variant.bytes,
              error: null,
            };
            void downloadAndSwitchVoiceModel(variant, statePath).finally(() => {
              voiceModelSwitchBusy = false;
            });
            send(202, voiceConfigSnapshot());
            return;
          }
          const nextModelPath = variant === null ? "" : voiceModelLocalPath(variant);
          try {
            await switchVoiceModelPath(statePath, nextModelPath);
          } catch (error) {
            send(502, {
              ok: false,
              code: "modelSwitchFailed",
              params: { detail: String(error?.message ?? error) },
              error: `模型切换失败：${String(error?.message ?? error)}`,
              rolledBack: error?.rolledBack === true,
            });
            return;
          } finally {
            voiceModelSwitchBusy = false;
          }
          send(200, voiceConfigSnapshot());
          return;
        }

        if (nextVoiceMode !== null) {
          try {
            writeVoiceConfig({ voiceMode: nextVoiceMode });
          } catch (error) {
            send(500, {
              ok: false,
              code: "voiceSaveConfigFailed",
              params: { detail: String(error?.message ?? error) },
              error: `无法保存音色配置：${String(error?.message ?? error)}`,
            });
            return;
          }
        }
        send(200, voiceConfigSnapshot());
      },
    });

    // ── 自定义克隆音色上传（参考 WAV + 逐字文本）────────────────────────
    const disposeVoiceClone = ctx.webServer.register({
      kind: "exact",
      path: VOICE_CLONE_ROUTE,
      handler: async (req, res) => {
        const send = (status, payload) => {
          res.writeHead(status, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
          res.end(JSON.stringify(payload));
        };
        if (req.method === "DELETE") {
          rmSync(voiceCloneAudioPath(), { force: true });
          rmSync(voiceCloneTextPath(), { force: true });
          try {
            writeVoiceConfig({ voiceMode: "default" });
          } catch {
            // 文件已删，配置写失败时最多回到默认模式
          }
          send(200, voiceConfigSnapshot());
          return;
        }
        if (req.method !== "POST") {
          send(405, { ok: false, error: "method not allowed" });
          return;
        }
        const contentType = typeof req.headers["content-type"] === "string" ? req.headers["content-type"] : "";
        if (!/^multipart\/form-data/i.test(contentType)) {
          send(400, { ok: false, code: "cloneMultipartRequired", error: "multipart/form-data is required" });
          return;
        }
        const raw = await readRawBody(req, VOICE_CLONE_MAX_BYTES + 256 * 1024);
        if (raw === null) {
          send(413, { ok: false, code: "cloneUploadTooLarge", error: "clone upload is too large" });
          return;
        }
        let form;
        try {
          form = await new Request("http://local.breeze/voice-clone", {
            method: "POST",
            headers: { "content-type": contentType },
            body: raw,
          }).formData();
        } catch {
          send(400, { ok: false, code: "cloneInvalidMultipart", error: "invalid multipart body" });
          return;
        }
        const text = typeof form.get("text") === "string" ? form.get("text").trim() : "";
        const file = form.get("audio");
        if (text === "") {
          send(400, { ok: false, code: "cloneTextRequired", error: "reference text is required" });
          return;
        }
        if (text.length > 4000) {
          send(400, { ok: false, code: "cloneTextTooLong", error: "reference text is too long (max 4000 chars)" });
          return;
        }
        if (file === null || typeof file !== "object" || typeof file.arrayBuffer !== "function") {
          send(400, { ok: false, code: "cloneAudioRequired", error: "reference audio is required" });
          return;
        }
        let audio;
        try {
          audio = Buffer.from(await file.arrayBuffer());
        } catch {
          send(400, { ok: false, code: "cloneAudioUnreadable", error: "could not read reference audio" });
          return;
        }
        if (audio.length === 0 || audio.length > VOICE_CLONE_MAX_BYTES) {
          send(413, { ok: false, code: "cloneAudioSize", error: "reference audio is empty or too large" });
          return;
        }
        if (
          audio.length < 12 ||
          audio.subarray(0, 4).toString("ascii") !== "RIFF" ||
          audio.subarray(8, 12).toString("ascii") !== "WAVE"
        ) {
          send(400, { ok: false, code: "cloneAudioNotWav", error: "reference audio must be a WAV file" });
          return;
        }
        try {
          mkdirSync(dshHome(), { recursive: true });
          rmSync(voiceCloneAudioPath(), { force: true });
          writeFileSync(voiceCloneAudioPath(), audio, { mode: 0o600 });
          rmSync(voiceCloneTextPath(), { force: true });
          writeFileSync(voiceCloneTextPath(), text, { mode: 0o600 });
          writeVoiceConfig({ voiceMode: "clone" });
        } catch (error) {
          send(500, {
            ok: false,
            code: "cloneSaveFailed",
            params: { detail: String(error?.message ?? error) },
            error: `无法保存克隆音色：${String(error?.message ?? error)}`,
          });
          return;
        }
        send(200, voiceConfigSnapshot());
      },
    });

    const disposeSpeech = ctx.webServer.register({
      kind: "exact",
      path: SPEECH_ROUTE,
      handler: async (req, res) => {
        if (req.method !== "POST") {
          res.writeHead(405, { "content-type": "application/json" });
          res.end(JSON.stringify({ ok: false, error: "method not allowed" }));
          return;
        }
        // Breeze 地址来自**配置**（配置文件或环境变量），不是请求参数。
        const endpoint = voiceEndpointUrl();
        const voiceId = voiceDefaultVoiceId();
        const clone = readVoiceConfig().voiceMode === "clone" ? readCloneInfo() : null;
        let payload;
        try {
          payload = await readJsonBody(req, 256 * 1024);
        } catch {
          res.writeHead(400, { "content-type": "application/json" });
          res.end(JSON.stringify({ ok: false, error: "invalid json" }));
          return;
        }
        const text = typeof payload?.text === "string" ? payload.text : "";
        // **流式：format=pcm 直接透传，不缓冲整段**（2026-11-17）。
        // 浏览器那边用 Web Audio 边收边播——这是「语气连贯」的唯一做法：
        // 整段一次生成，语气是连续的；分句合成每句各自成篇，听着像念句子。
        const wantPcm = payload?.format === "pcm";
        if (text.trim() === "") {
          res.writeHead(400, { "content-type": "application/json" });
          res.end(JSON.stringify({ ok: false, error: "text is required" }));
          return;
        }
        try {
          // **要 mp3，不要裸 PCM**（2026-11-15 实测）：
          //   mp3 是帧格式，每帧自描述，流式时不需要总长度 → 头天然正确
          //   wav 的头有长度字段，流式时只能写近似值，靠播放器容错
          //   同一句话：mp3 24,960 字节 / wav 119,084 字节，小 4.8 倍
          const callBreeze = () => {
            // **自定义克隆音色**：Breeze 的参考音频只能走 multipart；原始
            // 音频按请求上传，服务端按内容 hash 缓存已编码的参考。原始音频
            // 不绑定模型 codebook，切换 GGUF 后不需要重新保存音色文件。
            if (clone !== null) {
              const form = new FormData();
              form.append("text", text);
              form.append("ref_text", clone.text);
              form.append(
                "ref_audio",
                new Blob([clone.audio], { type: "audio/wav" }),
                VOICE_CLONE_AUDIO_FILE,
              );
              form.append("response_format", wantPcm ? "pcm" : "mp3");
              return fetch(`${endpoint}/v1/audio/speech`, { method: "POST", body: form });
            }
            return fetch(`${endpoint}/v1/audio/speech`, {
              method: "POST",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({
                model: "tts-1",
                input: text,
                ...(voiceId !== "" ? { voice: voiceId } : {}),
                ...(voiceInstruction() !== ""
                  ? { instructions: voiceInstruction() }
                  : {}),
                response_format: wantPcm ? "pcm" : "mp3",
              }),
            });
          };
          let upstream = await callBreeze();
          // **409 = Breeze 的并发槽满了**（docs/performance.md 明写「Every slot is taken」）。
          // 前端 abort 只是不再等，服务端那次生成仍在跑——连点两下必撞。
          // 默认 --parallel 1，所以给一次 2 秒后的重试，比直接报错实用。
          if (upstream.status === 409) {
            await new Promise((r) => setTimeout(r, 2000));
            upstream = await callBreeze();
          }
          if (!upstream.ok) {
            const detail = await upstream.text().catch(() => "");
            res.writeHead(502, { "content-type": "application/json" });
            res.end(JSON.stringify({ ok: false, error: `breeze ${upstream.status}`, detail: detail.slice(0, 200) }));
            return;
          }
          if (wantPcm) {
            // **流式转发**：Breeze 回的是 chunked 的 s16le 24kHz mono，
            // 这里一个 chunk 都不攒，收到就往下写。
            // 不写 content-length（本来也没有），靠 chunked 结束。
            res.writeHead(200, {
              "content-type": "audio/pcm",
              "cache-control": "no-store",
              "x-sample-rate": "24000",
              "x-sample-format": "s16le",
            });
            try {
              for await (const chunk of upstream.body) {
                if (res.writableEnded) break;
                res.write(chunk);
              }
            } catch {
              // 上游断了：结束响应，浏览器那边会收到不完整的数据，按已收到的播
            }
            res.end();
            return;
          }
          // 非流式：直接透传 mp3，不再需要包 WAV 头。
          const audio = Buffer.from(await upstream.arrayBuffer());
          res.writeHead(200, {
            "content-type": "audio/mpeg",
            "content-length": String(audio.length),
            "cache-control": "no-store",
          });
          res.end(audio);
        } catch (error) {
          const msg = String(error?.message ?? error);
          const unreachable = /fetch failed|ECONNREFUSED|ENOTFOUND|EAI_AGAIN/i.test(msg);
          res.writeHead(502, { "content-type": "application/json" });
          res.end(JSON.stringify({
            ok: false,
            error: unreachable ? "breeze-unreachable" : msg,
            hint: unreachable ? "Breeze 没在跑；前端应降级到浏览器 TTS" : undefined,
          }));
        }
      },
    });

    const disposeTts = ctx.webServer.register({
      kind: "exact",
      path: TTS_ROUTE,
      handler: async (req, res) => {
        if (req.method !== "POST") {
          res.writeHead(405, { "content-type": "application/json" });
          res.end(JSON.stringify({ ok: false, error: "method not allowed" }));
          return;
        }
        const payload = await readJsonBody(req, 16 * 1024);
        const url = typeof payload?.url === "string" ? payload.url : "";
        const text = typeof payload?.text === "string" ? payload.text : "";
        const method = payload?.method === "POST" ? "POST" : "GET";
        if (text.length === 0 || text.length > 2000) {
          res.writeHead(400, { "content-type": "application/json" });
          res.end(JSON.stringify({ ok: false, error: "text is required (max 2000 chars)" }));
          return;
        }
        let parsed;
        try {
          parsed = new URL(url);
        } catch {
          res.writeHead(400, { "content-type": "application/json" });
          res.end(JSON.stringify({ ok: false, error: "invalid tts url" }));
          return;
        }
        if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
          res.writeHead(400, { "content-type": "application/json" });
          res.end(JSON.stringify({ ok: false, error: "tts url must be http(s)" }));
          return;
        }
        // SSRF 防线：拒绝内网 / 回环 / 元数据地址（详见 resolveTtsTarget）。
        const target = await resolveTtsTarget(parsed);
        if (target.reason !== void 0) {
          res.writeHead(400, { "content-type": "application/json" });
          res.end(JSON.stringify({ ok: false, error: target.reason }));
          return;
        }
        // 仅转发安全的自定义头：客户端从不发送 headers 字段（自定义 TTS
        // 后端经 URL 模板配置），故此字段是纯粹的注入面——借 host 身份补
        // host / cookie / authorization 等头会放大 SSRF 后果。按白名单放行。
        const rawHeaders =
          payload?.headers !== null && typeof payload?.headers === "object" && !Array.isArray(payload.headers)
            ? payload.headers
            : {};
        const headers = {};
        for (const [key, value] of Object.entries(rawHeaders)) {
          if (typeof value !== "string") continue;
          if (!TTS_ALLOWED_HEADER_RE.test(key)) continue;
          headers[key] = value;
        }
        try {
          const upstream = await fetch(url, {
            method,
            headers,
            // **禁止跟随重定向**（2026-12-22）：校验的是当前 URL 的地址，
            // 若上游 302 到 127.0.0.1/元数据地址，跟随重定向就绕过 SSRF 防线。
            redirect: "manual",
            ...(method === "POST"
              ? { body: typeof payload?.jsonBody === "string" ? payload.jsonBody : JSON.stringify({ text }) }
              : {}),
            signal: AbortSignal.timeout(15_000),
          });
          if (upstream.status >= 300 && upstream.status < 400) {
            res.writeHead(502, { "content-type": "application/json" });
            res.end(JSON.stringify({ ok: false, error: "tts upstream redirect blocked" }));
            return;
          }
          if (!upstream.ok) {
            res.writeHead(502, { "content-type": "application/json" });
            res.end(JSON.stringify({ ok: false, error: `tts upstream returned ${upstream.status}` }));
            return;
          }
          const buf = Buffer.from(await upstream.arrayBuffer());
          if (buf.length === 0 || buf.length > TTS_MAX_BYTES) {
            res.writeHead(413, { "content-type": "application/json" });
            res.end(JSON.stringify({ ok: false, error: "tts response empty or too large" }));
            return;
          }
          const type = upstream.headers.get("content-type") ?? "audio/mpeg";
          res.writeHead(200, { "content-type": type, "content-length": buf.length, "cache-control": "no-store" });
          res.end(buf);
        } catch (error) {
          res.writeHead(502, { "content-type": "application/json" });
          res.end(JSON.stringify({ ok: false, error: `tts proxy failed — ${String(error)}` }));
        }
      },
    });
    if (!voiceExternalConfigured()) {
      const managedCfg = managedBreeze.readConfig();
      if (managedCfg.enabled && managedBreeze.supportInfo().supported) {
        managedOperationBusy = true;
        void managedBreeze.start().catch(() => {}).finally(() => {
          managedOperationBusy = false;
        });
      }
    }
    return () => {
      disposeVoicepack();
      disposeActivate();
      disposeAudio();
      disposeDebug();
      disposeVoiceStatus();
      disposeDebugStatus();
      disposeVoiceConfig();
      disposeVoiceClone();
      disposeSpeech();
      disposeTts();
      void managedBreeze.dispose().catch(() => {});
    };
  }, "api-balance: voice routes");

  /** api-balance/query 的 RPC 业务逻辑（apply 闭包内，供 exact fetch route 调用）。 */
  async function queryRpc(payload, signal) {
    const refresh = payload?.args?.refresh === true;
    const now = Date.now();
    if (!refresh && cache !== null && now - cacheAt < CACHE_TTL_MS) {
      return { ok: true, value: cache };
    }
    const apiKey = await resolveSecret(ctx, apiKeyEnv);
    if (apiKey === null) {
      return {
        ok: false,
        error: {
          code: "internal",
          message: `api-balance: API key 未配置（credential-ref ${apiKeyEnv}）`,
          details: { reason: "apiKeyMissing", params: { apiKeyEnv } },
        },
      };
    }
    // 平台令牌：落盘优先；缺失时自动扫描本机浏览器。
    //  - rescanBrowsers：面板「重新扫描」按钮 → 强制全量重扫（绕过节流）
    //  - refresh（手动刷新，无令牌时）：也强制检查浏览器登录态——快扫只
    //    校验标记邻近前几候选（登录后新令牌落在第一档，快扫即可命中），
    //    无需用户再点任何按钮
    //  - quick：登录轮询专用快扫
    //  - 其余情况：按 6 小时节流全量扫描
    const args = payload?.args ?? {};
    const forceRescan = args.rescanBrowsers === true;
    const refreshQuick = args.refresh === true && !forceRescan;
    const maxChecks = args.quick === true || refreshQuick ? QUICK_SCAN_MAX : MAX_CANDIDATES;
    const usageTokenCtx = await ensureUsageToken(signal, forceRescan || refreshQuick, maxChecks);
    const [balanceResult, usageResult] = await Promise.all([
      (async () => {
        try {
          const response = await fetchWithTimeout(
            `${baseURL}${BALANCE_PATH}`,
            { method: "GET", headers: { authorization: `Bearer ${apiKey}`, accept: "application/json" } },
            signal,
          );
          if (!response.ok) {
            const body = await response.text().catch(() => "");
            return {
              ok: false,
              reason: "balanceHttp",
              params: { status: response.status, body: body ? `: ${body.slice(0, 200)}` : "" },
              error: `DeepSeek /user/balance 返回 ${response.status}${body ? `: ${body.slice(0, 200)}` : ""}`,
            };
          }
          // 同样的空响应问题：HTTP 200 + 空 body 时 `.json()` 会抛
          // 「Unexpected end of JSON input」，换成可读的失败消息。
          const body = await readJsonSafely(response);
          if (body.kind !== "ok") {
            return {
              ok: false,
              reason: body.kind === "empty" ? "balanceEmpty" : "balanceInvalidJson",
              error:
                body.kind === "empty"
                  ? "DeepSeek /user/balance 返回空响应（网关可能拦了这次请求），请稍后重试"
                  : "DeepSeek /user/balance 返回非 JSON 响应，请稍后重试",
            };
          }
          return { ok: true, value: projectBalance(body.value, apiKey) };
        } catch (error) {
          const aborted = error?.name === "AbortError";
          return {
            ok: false,
            reason: aborted ? "balanceTimeout" : "balanceFailed",
            params: aborted ? {} : { detail: error instanceof Error ? error.message : String(error) },
            error: aborted
              ? "查询 DeepSeek 余额超时"
              : `查询失败 — ${error instanceof Error ? error.message : String(error)}`,
          };
        }
      })(),
      queryUsage(signal, usageTokenCtx),
    ]);
    if (!balanceResult.ok) {
      return {
        ok: false,
        error: {
          code: "internal",
          message: `api-balance: ${balanceResult.error}`,
          details: {
            reason: balanceResult.reason ?? "balanceFailed",
            params: balanceResult.params ?? {},
          },
        },
      };
    }
    const value = { ...balanceResult.value, usage: usageResult };
    cache = value;
    cacheAt = Date.now();
    return { ok: true, value };
  }

  /** 节假日数据磁盘缓存路径（$DSH_HOME/api-balance-holidays.json）。 */
  function holidayDiskPath() {
    return join(dshHome(), HOLIDAY_DISK_FILE);
  }

  function readHolidayDisk() {
    try {
      const data = JSON.parse(readFileSync(holidayDiskPath(), "utf8"));
      if (data === null || typeof data !== "object" || !Array.isArray(data.days)) return null;
      return data;
    } catch {
      return null;
    }
  }

  function writeHolidayDisk(table) {
    try {
      mkdirSync(dshHome(), { recursive: true });
      writeFileSync(holidayDiskPath(), JSON.stringify(table), "utf8");
    } catch {
      // 缓存写失败只影响下次冷启动，不影响本次使用
    }
  }

  async function fetchHolidayYear(year, signal) {
    const url = `${HOLIDAY_SOURCE.rawBase}/${year}.json`;
    const response = await fetchWithTimeout(url, { headers: { accept: "application/json" } }, signal);
    if (!response.ok) throw new Error(`HTTP ${response.status} · ${url}`);
    const parsed = await readJsonSafely(response);
    if (parsed.kind !== "ok") throw new Error(`holiday-cn ${year}: ${parsed.kind}`);
    return parseHolidayYear(parsed.value, year);
  }

  /**
   * 取节假日表（内存 TTL → 上游 → 磁盘缓存降级）。
   * 年份取北京时间的「当年 ± 1」：文档按公告年分文件，跨年日期可能落在
   * 相邻年份的文件里；次年通知通常在 11 月才发布，未发布时那一年 404，
   * 记入 missingYears 而不是整体失败——已发布的年度照样能用。
   */
  async function getHolidayTable(signal, refresh = false) {
    const now = Date.now();
    if (!refresh && holidayCache.table !== null && now - holidayCache.at < HOLIDAY_CACHE_TTL_MS) {
      return holidayCache.table;
    }
    if (holidayCache.inFlight !== null) return holidayCache.inFlight;
    const run = (async () => {
      const baseYear = beijingYear(new Date());
      const years = [baseYear - 1, baseYear, baseYear + 1];
      const settled = await Promise.allSettled(years.map((y) => fetchHolidayYear(y, signal)));
      const docs = [];
      const missingYears = [];
      const errors = [];
      settled.forEach((result, index) => {
        if (result.status === "fulfilled") {
          docs.push(result.value);
        } else {
          missingYears.push(years[index]);
          errors.push(`${years[index]}: ${String(result.reason?.message ?? result.reason).slice(0, 160)}`);
        }
      });
      if (docs.length === 0) {
        const disk = readHolidayDisk();
        if (disk !== null) {
          holidayCache.table = { ...disk, stale: true, error: errors.join("; ") };
          holidayCache.at = Date.now();
          return holidayCache.table;
        }
        throw new Error(`holiday-cn 全部年度取不到：${errors.join("; ")}`);
      }
      const merged = mergeHolidayYears(docs);
      const table = {
        source: HOLIDAY_SOURCE,
        fetchedAt: new Date().toISOString(),
        years: docs.map((doc) => doc.year).sort(),
        missingYears,
        papers: merged.papers,
        days: merged.days,
        stale: false,
      };
      holidayCache.table = table;
      holidayCache.at = Date.now();
      writeHolidayDisk(table);
      return table;
    })();
    holidayCache.inFlight = run;
    try {
      return await run;
    } finally {
      holidayCache.inFlight = null;
    }
  }

  /** api-balance/holidays 的 RPC 业务逻辑。 */
  async function holidaysRpc(payload, signal) {
    const refresh = payload?.args?.refresh === true;
    try {
      const table = await getHolidayTable(signal, refresh);
      return { ok: true, value: table };
    } catch (error) {
      return {
        ok: false,
        error: {
          code: "internal",
          message: `api-balance: 节假日数据不可用（${String(error?.message ?? error).slice(0, 200)}）`,
          details: { reason: "holidayDataUnavailable", source: HOLIDAY_SOURCE.url },
        },
      };
    }
  }

  ctx.effect(() => {
    const disposeQuery = registerRpcRoute(ctx, {
      path: "/api/api-balance/query",
      method: "api-balance/query",
      handler: queryRpc,
    });
    const disposeHolidays = registerRpcRoute(ctx, {
      path: "/api/api-balance/holidays",
      method: "api-balance/holidays",
      handler: holidaysRpc,
    });
    return () => {
      disposeQuery();
      disposeHolidays();
    };
  }, "api-balance: rpc endpoints");
}

/**
 * 注册一个精确的 dsh RPC fetch route，自行实现 dsh 的 RPC envelope 约定：
 * `{ rpcId, method, payload }` → `{ type: "server-response", rpcId, result }`。
 *
 * 注意：不能用 ctx.connection.rpc.intercept("/api", …)——client-connection 的
 * shared RPC channel interceptor 是互斥的（每 channel 仅一个，重复注册直接
 * throw），而 /api 已被 typert-gateway 占用；再抢会导致其 interceptor 被顶
 * 掉、所有 llm/session 等 RPC 方法 404。fetchRoutes 优先于 interceptor 命中。
 */
function registerRpcRoute(ctx, { path, method, handler }) {
  return ctx.connection.fetch.register({
    path,
    methods: ["POST"],
    // DSH 0.3 (client-connection) 起 ConnectionFetchRoute.requestBody 是必填的：
    // 不声明时 requestBodyMode 返回 undefined，HTTP 桥不会缓冲请求体，
    // handler 里的 request.json() 永远失败（表现为 400 "body is not JSON"）。
    requestBody: "buffered",
    fetch: async (request) => {
      let body;
      try {
        body = await request.json();
      } catch {
        return new Response("body is not JSON", { status: 400 });
      }
      const rpcId = typeof body?.rpcId === "string" ? body.rpcId : "invalid-request";
      if (body?.method !== method) {
        return Response.json({
          type: "server-response",
          rpcId,
          result: {
            ok: false,
            error: {
              code: "gateway/bad-request",
              message: `method ${JSON.stringify(body?.method)} does not match endpoint "${method}"`,
              details: { issues: [] },
            },
          },
        });
      }
      try {
        const result = await handler(body?.payload ?? {}, request.signal);
        return Response.json({ type: "server-response", rpcId, result });
      } catch (error) {
        return new Response(`handler failure: ${String(error)}`, { status: 500 });
      }
    },
  });
}
