window.__ModuleLoader__.load({
	id: "@kihara777/dsh-api-balance",
	factory: (require) => {
		var module = { exports: {} };
		var exports = module.exports;
		Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
		//#region lib/types/client/index.js
		/**
		 * api-balance — API 用量余额插件（浏览器端）。
		 *
		 * 目标控件：发送按钮左侧的「圆圈」上下文已用显示按钮（conversation
		 * 的 ContextMeter，硬编码在 InputBar 内、不在任何 slot 上）。本插件
		 * 在 `conversation.input.right` 注册视觉与行为完全兼容的替代圆圈，
		 * 挂载后把 DOM 节点移动到原 ContextMeter 的位置（原 root 之后），
		 * 并用 MutationObserver 保位（InputBar 重渲染重建 trailing 时自动
		 * 重新就位）——替代圆圈始终停在原位置。
		 *
		 * 弹出面板顶部带「用量 | 余额」标签切换：
		 *  - 「用量」（默认）= 原 ContextMeter 面板内容（上下文已用百分比、
		 *    占用条、系统提示词 / 工具 / 对话消息细分），数据源同为
		 *    `contextPressure` / `contextBreakdown` 投影；
		 *  - 「余额」= 当前 API KEY 的账户信息：
		 *      · 各币种总余额（接口返回什么币种就显示什么币种，不硬编码）
		 *      · 当日 / 当月 / 30 日内消耗：金额 + token（缓存命中/未命中/输出）
		 *      · 分模型 token 明细（30 日内，接口按模型返回时可得）
		 *    数据经 host 端 `api-balance/query` RPC 获取（同一 /api 通道）。
		 *
		 * 平台令牌两级获取（host 端实现，本端只渲染状态）：
		 *  - 自动：扫描本机浏览器 Local Storage LevelDB 提取并校验 userToken，
		 *    面板内「重新扫描本机浏览器」按钮强制重扫（rescanBrowsers）；
		 *  - 手动回退：一键授权（剪贴板回传命令）与手动输入令牌。
		 * 连接成功后显示令牌来源徽章（tokenSource: browser | manual）。
		 *
		 * 原 ContextMeter 按钮经 CSS 隐藏（结构选择器 + dsh 0.1.1-rc.2 的
		 * 构建类名双保险，`:not()` 排除替代按钮自身）。
		 *
		 * 界面增强：会话头部右上「…」（更多操作）下拉里的「切换全屏」项。
		 * 官方那个菜单的 items 与开合状态归 `dsh-session-log-export` 所有，
		 * 没有 menu-item 贡献点，故本插件在菜单打开时把一行
		 * primitives 的 `MenuItemButton` portal 进它的列表（容器与判据见
		 * `findMoreActionsMenu` 的注释）；键盘遍历仍由官方 Menu 的 DOM
		 * 查询接管，不补第二份键盘逻辑。
		 *
		 * @module @kihara777/dsh-api-balance/client
		 */
		let react = require("react");
		let reactDOM = require("react-dom");
		let primitives = require("@deepseek-ai/dsh-client-ui-primitives");

		/** 本插件的 locale 命名空间（与包名一致，惯例同官方插件）。 */
		const NS = "@kihara777/dsh-api-balance";

		/**
		 * 模块级翻译入口：`apply(ctx)` 里绑定 `ctx.locale.bind(NS)`，让组件外部
		 * 的 helper（朗读按钮、toast、取文拼句等）也能跟随当前界面语言。
		 */
		let translate = null;
		function tr(key, params) {
			try {
				if (typeof translate === "function") {
					const value = translate(key, params);
					if (typeof value === "string" && value !== key) return value;
					if (typeof value === "string") return value;
				}
			} catch { /* 未绑定或 locale 异常时走下面的兜底 */ }
			let table = null;
			try { table = zh ?? null; } catch { /* 字典尚未初始化 */ }
			const template = table !== null && typeof table[key] === "string" ? table[key] : key;
			if (!params || typeof template !== "string") return template;
			return template.replace(/\{(\w+)\}/g, (match, name) =>
				Object.prototype.hasOwnProperty.call(params, name) ? String(params[name]) : match);
		}

		/**
		 * 把服务端错误对象转成当前界面语言的文字。
		 * 服务端带 `reason`（或 RPC `details.reason`）时查 `apiErr.<reason>`；
		 * 查不到或没有 reason 时退回服务端原始 `message`/`error`。
		 */
		function serverErrorText(value, fallback = "") {
			if (typeof value === "string") return value !== "" ? value : fallback;
			if (value === null || typeof value !== "object") return fallback;
			const details = value.details !== null && typeof value.details === "object" ? value.details : null;
			const reason = typeof details?.reason === "string"
				? details.reason
				: typeof value.reason === "string"
					? value.reason
					: typeof value.code === "string"
						? value.code
						: "";
			const params = details?.params !== null && typeof details?.params === "object"
				? details.params
				: value.params !== null && typeof value.params === "object"
					? value.params
					: {};
			if (reason !== "") {
				const key = `apiErr.${reason}`;
				const localized = tr(key, params);
				if (localized !== key) return localized;
			}
			const raw = typeof value.message === "string" && value.message !== ""
				? value.message
				: typeof value.error === "string" && value.error !== ""
					? value.error
					: "";
			return raw !== "" ? raw : fallback;
		}

		/** 面板标签页。 */
		const TAB_USAGE = "usage";
		const TAB_BALANCE = "balance";
		/** 第三个页：服务状态（2026-11-07）。 */
		const TAB_STATUS = "status";

		/** 环形几何（与原 ContextMeter 相同：14px viewBox、2px stroke）。 */
		const RADIUS = 5.5;
		const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

		/** 数字 → 紧凑 token 文案（与原统计行同一量级习惯）。 */
		function formatTokens(n) {
			if (typeof n !== "number" || !Number.isFinite(n) || n < 0) return "0";
			if (n < 1_000) return String(n);
			if (n < 1_000_000) return `${(n / 1_000).toFixed(n < 10_000 ? 1 : 0)}k`;
			if (n < 1_000_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
			return `${(n / 1_000_000_000).toFixed(2)}B`;
		}

		/**
		 * 触屏设备检测（移动端浏览器无 DevTools 控制台，一键授权流程
		 * 不可用，改为手动令牌输入）。基于 pointer: coarse 媒体查询。
		 */
		function isTouchDevice() {
			if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
			try {
				return window.matchMedia("(pointer: coarse)").matches;
			} catch {
				return "ontouchstart" in window && window.navigator.maxTouchPoints > 0;
			}
		}

		/** 语音提醒：余额低于该值（任意币种）视为「快没了」。 */
		const HUNGRY_LOW_THRESHOLD = 10;
		/** 语音提醒最小间隔（30 分钟），避免反复喊饿。 */
		const HUNGRY_SPEECH_INTERVAL_MS = 30 * 60 * 1000;
		/** 余额轮询间隔（15 分钟）：页面常驻期间自动检测余额。 */
		const HUNGRY_POLL_INTERVAL_MS = 15 * 60 * 1000;
		/** 首次轮询失败后的短重试间隔（毫秒），避免余额文字要等满 15 分钟才回来（2026-12-23）。 */
		const BALANCE_POLL_RETRY_MS = [3000, 10000, 30000];
		/** 最近一次成功余额缓存的可用时长（1 小时）：切换会话/组件重挂载时先用它显示余额文字再刷新。 */
		const BALANCE_CACHE_TTL_MS = 60 * 60 * 1000;
		let lastBalanceCache = null;
		let lastBalanceCacheAt = 0;
		let lastHungrySpeechAt = 0;

		/** TTS 问候语池（语音包无问候音频时随机取一条；语言跟随界面语言）。 */
		const GREETING_TTS_POOL = {
			"zh-CN": ["欢迎回来～", "主人，我在这儿哦！", "想我了吗？", "今天也要元气满满呀！", "我一直在等你回来。"],
			en: ["Welcome back!", "I'm here, master!", "Did you miss me?", "Let's have a great day!", "I've been waiting for you."],
			ja: ["おかえりなさい！", "マスター、ここにいますよ！", "会いたかったです！", "今日も元気いっぱい！", "ずっと待っていました。"],
		};

		/** 随机播放一个问候/放置音效：语音包 greetings 优先，无则 TTS 池。
		 * 法定节假日 / 高峰计费时段播完问候后追加对应提示（语音包片段
		 * 优先，无则 TTS）。节假日优先于高峰：那天全天低谷。 */
		function playRandomGreeting(t, lang, ttsConfig, pack) {
			const playPeakHint = async () => {
				if (isHolidayPricing()) {
					try {
						speakPartsViaBreeze([{ kind: "pack", key: "holiday", fallbackText: t("speech.holidayHint") }]);
					} catch {
						// 语音不可用时静默
					}
					return;
				}
				if (!isPeakPricing()) return;
				try {
					speakPartsViaBreeze([{ kind: "pack", key: "peak", fallbackText: t("speech.peakHint") }]);
				} catch {
					// 语音不可用时静默
				}
			};
			const greetings = pack !== null && typeof pack === "object" && Array.isArray(pack.greetings) ? pack.greetings : [];
			if (greetings.length > 0) {
				const pick = greetings[Math.floor(Math.random() * greetings.length)];
				if (pick !== null && typeof pick === "object" && typeof pick.url === "string") {
					stopActiveSpeech();
					playAudioSrc(pick.url).then(playPeakHint).catch(() => {});
					return;
				}
			}
			// 按完整标签先查，再按主语言前缀回落（`en-US` → `en`），最后才回 zh-CN。
			// 2026-11-07：speechLang 现在返回完整标签，直接 `POOL[lang]` 会查不到、
			// 说英文界面却念中文问候。
			const primary = typeof lang === "string" ? lang.split("-")[0].toLowerCase() : "";
			const table = GREETING_TTS_POOL[lang] ?? GREETING_TTS_POOL[primary] ?? GREETING_TTS_POOL["zh-CN"];
			stopActiveSpeech();
			// **问候也走 Breeze**（2026-11-16）。原来走 ttsSpeak（查语音包 → 自定义 API →
		// 浏览器 TTS），声音和「朗读回复」不是同一个；现在统一。
			speakText(table[Math.floor(Math.random() * table.length)]);
			void playPeakHint();
		}

		/**
		 * 计费状态切换时播报提示（语音播报开启时）：
		 *   → peak          高峰进入，`peak` 片段
		 *   peak → offpeak  高峰结束，`peakEnd` 片段
		 *   → holiday       法定节假日全天低谷，`holiday` 片段
		 * 其余转换（如 holiday → offpeak）不播报；片段缺失时用 TTS 兜底。
		 * 30 秒限流，避免跨边界多次触发时反复播报。
		 */
		let lastPeakBoundarySpeakAt = 0;
		function speakBillingBoundary(t, from, to, lang, ttsConfig, pack) {
			try {
				if (typeof window === "undefined" || !speechEnabled()) return;
				if (from === to) return;
				const now = Date.now();
				if (now - lastPeakBoundarySpeakAt < 30_000) return;
				let key = null;
				let fallback = null;
				if (to === "holiday") {
					key = "holiday";
					fallback = t("speech.holidayHint");
				} else if (to === "peak") {
					key = "peak";
					fallback = t("speech.peakHint");
				} else if (from === "peak" && to === "offpeak") {
					key = "peakEnd";
					fallback = t("speech.peakEndHint");
				}
				if (key === null) return;
				lastPeakBoundarySpeakAt = now;
				stopActiveSpeech();
				speakPartsViaBreeze([{ kind: "pack", key, fallbackText: fallback }]);
			} catch {
				// 语音不可用时静默
			}
		}

		/** 语音提醒开关（localStorage 持久化，默认开启）。 */
		function speechEnabled() {
			if (typeof window === "undefined") return false;
			try {
				return window.localStorage.getItem("dsh-api-balance-speech") !== "off";
			} catch {
				return true;
			}
		}

		function setSpeechEnabled(enabled) {
			try {
				window.localStorage.setItem("dsh-api-balance-speech", enabled ? "on" : "off");
			} catch {
				// 存储不可用则本次会话生效
			}
		}

		// ── 界面设置：回车键行为 + 移动端键盘守护 ──────────────────────
		// （底部统计条横向滚动已于 2026-10-05 停用：官方改成可点击的信息块，
		//   见 retireStatsScrollCss 的注释。localStorage 里那个旧键不再读写。）
		/**
		 * 统计条横向滚动 —— **已停用**（2026-10-05）。
		 *
		 * 为什么停用：dsh 0.2.0 的统计条把每个指标做成了**可点击的 pill**
		 * （`<button aria-haspopup="dialog">`），点开是「会话统计」对话框——
		 * 模型用时、首 token 平均（TTFT）、输出速度（TPS）、token、缓存命中都有
		 * 完整显示（实测：点第一个 pill 弹出「会话统计 / 模型用时 / TTFT / TPS」）。
		 * 横向滚动那条补丁只是在一条**本就该被点开**的条上加滚动：多余，而且会和
		 * pill 的手势抢（它给整条加了 `overflow-x:auto`）。
		 *
		 * 保留这个函数只为**清理**：早先版本会往 head 里注入一个
		 * `<style data-plugin-css="…/stats-scroll.css">`，用户浏览器里那份旧标签
		 * 不会因为我们不再注入而消失，升级后必须主动移除。
		 */
		function retireStatsScrollCss() {
			if (typeof document === "undefined") return;
			const existing = document.querySelector(`style[data-plugin-css="${NS}/stats-scroll.css"]`);
			if (existing !== null) existing.remove();
		}


		// ── 每条回复的朗读按钮（2026-11-15）──────────────────────────────
		//
		// 位置是她指定的：消息底部 `[复制][赞][踩][分享]` 那排的**最左侧**。
		// 那排的容器类是 `._actions_xxxxx`（hash 随 dsh 版本变），所以用
		// `[class*="_actions_"]` 匹配前缀，不写死 hash。
		//
		// 三条约束：
		//   · 同一排只插一次（`data-tts-bound` 标记），React 重建后重插
		//   · 取正文是**启发式**的：从操作栏往上找第一个文本够长的容器，
		//     再剥掉操作栏与用量行。做不到百分百准——**宁可少念，不要念错**
		//   · 后端不可用时降级到浏览器 TTS，并在按钮上留痕（title 说明）
		const TTS_MARK = "data-tts-bound";
		// **代码块按钮用独立标记**（2026-11-20，回归修复）。
		//
		// 0.1.49 恢复代码块按钮时，我给它用了同一个 `TTS_MARK`。但那个标记还承担
		// 另一个职责：`messageTextOf` 用它数「这一项有没有操作栏」来判定上一条消息的分界。
		// 于是**每个代码块都变成了一道分界线**——她这一轮有很多代码块，
		// 累积循环撞到第一个就 break，只播了最后一段。
		//
		// 一个标记不能同时表示两件事。分开之后：TTS_MARK = 消息操作栏，CODE_MARK = 代码块按钮。
		const CODE_MARK = "data-tts-code-bound";
		const SPEECH_URL = "/api/api-balance/speech";
		let ttsAudio = null;
		let ttsPlayingBtn = null;   // 正在播的那个按钮（全局只有一个）
		// **正在合成中的请求**（2026-11-15）：她实测「连点出现叹号」——
		// 第一次 fetch 还在路上（Breeze 要 2 秒），按钮仍是三点、ttsPlayingBtn 还是 null，
		// 于是第二次点击又发了一个请求，两个请求抢同一个 audio 元素，后一个 play 失败。
		// 有它就够了：连点 = 取消上一次。
		let ttsAbort = null;
		/** 上一次 messageTextOf 的分层诊断（取不到时用来告诉她/我问题在哪）。 */
		let lastTextDiag = "";
		/** 从什么时候起处于「暂停插按钮」状态（0 = 没暂停）。 */
		let pauseSinceAt = 0;
		/** 上次提醒过暂停的时间，避免刷屏。 */
		let pauseNotifiedAt = 0;

		// 44 字节的空 WAV（0 个采样）。用来在**用户手势的同步阶段**解锁音频元素：
		// 一旦这个元素在点击里 play 过，后续换 src 就都算「同一次手势的延续」，
		// autoplay 策略不再拦。不清这个，`await fetch` 之后的 play() 必被拒。
		const SILENT_WAV = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=";

		/** 不再按字数截断朗读：长回复必须完整念完（Breeze 会按 split_chars 自行分片）。 */
		const MAX_SPEAK_CHARS = 200_000;

		/** 在点击的同步阶段调一次：创建一个已解锁的 Audio 元素并留着复用。 */
		function ensureAudio() {
			if (ttsAudio === null) {
				ttsAudio = new Audio();
				try { ttsAudio.preload = "auto"; } catch { /* 老浏览器 */ }
			}
			try {
				ttsAudio.src = SILENT_WAV;
				const p = ttsAudio.play();
				if (p && typeof p.catch === "function") p.catch(() => {});
			} catch { /* 解不了就等着被拦，后面会报出来 */ }
			return ttsAudio;
		}
		let ttsObserver = null;
		let ttsSweepAt = 0;

		/**
		 * 把这条消息附近的 DOM 结构上报到 host 日志（2026-11-15）。
		 *
		 * **为什么需要它**：她用的是手机，没有「右键检查」。我靠猜改了几轮 DOM 定位
		 * 都没中——缺的不是脑子，是**一次真实的形状**。
		 */
		function reportLayers(actionsEl) {
			try {
				const shape = (el) => {
					// **带上内容片段（2026-11-16）**：光看长度永远分不清哪一段是正文，
					// 而长度相同的一大堆候选里，只有内容是能一眼认出来的东西。
					// **只取前 200 字**（2026-11-17）：原来读全量 textContent，
					// 长消息几 MB，24 个兄弟一轮就是几十 MB 的临时字符串。
					const tc = (el.textContent ?? "").slice(0, 400).replace(/\s+/g, " ").trim();
					return {
						t: el.tagName,
						c: (el.className ?? "").toString().slice(0, 60),
						n: (el.innerText ?? "").trim().length,
						x: tc.length,                       // textContent 长度（不受 CSS 隐藏影响）
						k: el.children.length,
						m: el.querySelectorAll(`[${TTS_MARK}]`).length,
						s: tc.slice(0, 60),                 // 开头 60 字：正文一眼就认出来
					};
				};
				const chain = [];
				let n = actionsEl;
				for (let d = 0; d < 10 && n !== null; d += 1, n = n.parentElement) chain.push(shape(n));
				// 顺便看看操作栏的兄弟节点里有没有正文
				const sibs = [];
				let cur = actionsEl;
				for (let d = 0; d < 6 && cur !== null && cur.parentElement !== null; d += 1, cur = cur.parentElement) {
					const list = [...cur.parentElement.children];
					const self = list.indexOf(cur);
					list.forEach((sib, i) => {
						if (sib === cur) return;
						// off：相对于自己的位置（负=前面，正=后面）——正文应该就在前面一两个
						sibs.push({ ...shape(sib), d, off: i - self });
					});
				}
				void fetch("/api/api-balance/tts-debug", {
					method: "POST",
					headers: { "content-type": "application/json" },
					body: JSON.stringify({ chain, // **优先报最近的那些**（2026-11-17）：原来 slice(0,40) 按遍历顺序截，
                // 而遍历是 d=0,1,2... 由内向外，最近的外层兄弟反而被截掉——
                // 我要看的恰恰是离操作栏最近的那几项。
                sibs: sibs
                    .filter((x) => x.off >= -14 && x.off <= 4)
                    .sort((a, b) => Math.abs(a.off) - Math.abs(b.off))
                    .slice(0, 24) }),
				}).catch(() => {});
			} catch { /* 上报失败不影响主流程 */ }
		}

		/** 从操作栏反推这条消息的正文（启发式，允许失败）。 */
		/**
		 * 从按钮组往上现场找它对应的 `<pre>`（2026-11-18）。
		 *
		 * 注入时算好的那个 `pre` 引用不可靠——她点下去报「这段代码是空的」，
		 * 说明当时算出的是 null。**改成点击那一刻现找**：最多往上 6 层，
		 * 每层先看自己是不是 `pre`，再看这一层有没有 descendant `pre`。
		 *
		 * 深一层的原因：`_block_7gxqk` 里 header（按钮所在）和 content（pre 所在）
		 * 是兄弟，所以必须往上走到公共祖先才能 querySelector 到它。
		 */
		function findPreNear(el) {
			let n = el;
			for (let i = 0; i < 6 && n !== null && n !== void 0; i += 1, n = n.parentElement) {
				if (n.tagName === "PRE") return n;
				try {
					const found = n.querySelector("pre");
					if (found !== null) return found;
				} catch { /* 某些节点不支持查询 */ }
			}
			return null;
		}

		/**
		 * 只取一段代码的文本（2026-11-17）。
		 *
		 * 代码块上那个按钮该播这段代码，不是整条消息——她说的「截取部分不对」
		 * 就是这个作用域问题。**保留入口、修作用域**，而不是删掉入口。
		 */
		function codeTextOf(preEl) {
			if (preEl === null || preEl === void 0) return "";
			const raw = (preEl.textContent ?? "");
			const lines = raw.split("\n")
				.map((l) => l.trim())
				.filter((l) => l !== "" && !/^[\s{}()\[\];,.:=<>|&/*+-]+$/.test(l));
			let body = lines.join("，")
				.replace(/\/\/[^，]*/g, "")
				.replace(/\/\*|\*\//g, "")
				.replace(/["'`]/g, "")
				.replace(/\s+/g, " ")
				.trim();
			return body;
		}

		function messageTextOf(actionsEl) {
			// **2026-11-16：一条回复被拆成多个 flowItem，所以要累积。**
			//
			// 从 web.log 拿到的完整形状（off 相对操作栏，负数在前）：
			//   off=-11  m=1  "…用量 3.7M tok03:07"   ← **上一条消息的分界**
			//   off=-10  x=12  "已完成，用时 5 秒"
			//   off=-9   x=20  "执行了命令运行命令验版本"
			//   …
			//   off=-2   x=51  "归档生效了——设置页只剩三项…"
			//   off=-1   x=269 "执行了命令并已调用工具…"
			//   off=0                  ← 当前项，只有 footer 的 35 字
			//
			// 也就是说：思考块、工具卡片、正文块是**各自独立的列表项**，
			// 没有任何一个容器装得下「整条回复」——所以往上找永远不对。
			// 唯一正确的取法：从当前项往前累积，撞到上一条消息的 footer 就停。
			// **代码块不念符号**（2026-11-17 她要的「处理得更加符合语音播报」）：
			// 从克隆节点里把 pre/code 换成一句话，否则会把括号、缩进、路径全念出来。
			const textOf = (el) => {
				try {
					// **没有 `pre` 就别克隆**（2026-11-17，白屏事故）：
					// `cloneNode(true)` 会深拷贝整棵子树，而 messageTextOf 对每一层、
					// 每一层的每个孩子都调一次——一条长回复能克隆上百次，
					// 代码块高亮的 DOM 又特别大，内存直接被撑爆。
					// **有 pre 或 table 才克隆**（2026-11-20 修）。
					//
					// 原来只判 `pre`：纯表格的项在这里直接返回原始 textContent，
					// 于是下面那段表格处理根本没机会跑——她听到的就是
					// 「来源 取了什么」这种没有分隔的单元格堆砌。
					// **判据要覆盖所有需要特殊处理的元素**，不只是最先想到的那个。
					if (el.querySelector("pre") === null && el.querySelector("table") === null) {
						return (el.textContent ?? "").replace(/\u00a0/g, " ").trim();
					}
					const clone = el.cloneNode(true);
					// **代码块念内容，不念符号**（2026-11-17 她选的 B）。
					//
					// 之前是整块换成「代码块」三个字，她不满意——想听内容。
					// 但直接把 `<pre>` 的原文交给 TTS 会很吵：缩进、括号、路径全念。
					// 所以：
					//   · 压缩所有空白成单个空格
					//   · 丢掉纯符号行（`{`、`}`、`};` 这种）
					//   · 前后加一句边界，让人听得出「这里是代码」
					//
					// **行内 `code` 不动** —— dsh 里 `<code>` 用得到处都是（路径、命令名、
					// 甚至普通强调文字），清空它会把正文吃掉大半（那是 2026-11-17 的旧 bug）。
					for (const node of clone.querySelectorAll("pre")) {
						const raw = (node.textContent ?? "");
						const lines = raw.split("\n")
							.map((l) => l.trim())
							.filter((l) => l !== "" && !/^[\s{}()\[\];,.:=<>|&/*+-]+$/.test(l));
						// 注释符号、引号、反引号：念出来是「斜杠斜杠」「双引号」，纯噪音。
						// 按行先去注释再拼，避免用中文逗号做行界时在 en/ja 下把注释吞到行尾之外。
						const body = lines
							.map((line) => line
								.replace(/\/\/.*$/, "")
								.replace(/\/\*|\*\//g, "")
								.replace(/["'`]/g, "")
								.replace(/\s+/g, " ")
								.trim())
							.filter((line) => line !== "")
							.join(tr("speech.codeLineJoin"))
							.trim();
						node.textContent = body === "" ? "" : tr("speech.codeWrapper", { body });
					}
					// **表格念成清单**（2026-11-20）。她这份简历的回复里表格很多，
					// 而 `<table>` 的 textContent 是把所有单元格拼成一行，
					// 念出来是「来源 取了什么某站点配色与克制程度…」——
					// 没有分隔，听不出哪里是表头哪里是数据。
					//
					// 改成：每行一句话，单元格之间用「，」连；表头单独提一句。
					for (const table of clone.querySelectorAll("table")) {
						const rows = [...table.querySelectorAll("tr")].map((row) =>
							[...row.querySelectorAll("th, td")]
								.map((c) => (c.textContent ?? "").replace(/\s+/g, " ").trim())
								.filter((t) => t !== "")
								.join(tr("speech.tableCellJoin")),
						).filter((r) => r !== "");
						const spoken = rows.length === 0
							? ""
							: tr("speech.tableWrapper", { rows: rows.join(tr("speech.tableRowJoin")) });
						const p2 = clone.ownerDocument.createElement("p");
						p2.textContent = spoken;
						table.replaceWith(p2);
					}
					for (const node of clone.querySelectorAll("img, svg")) node.remove();
					return (clone.textContent ?? "").replace(/\u00a0/g, " ").trim();
				} catch {
					return (el.textContent ?? "").replace(/\u00a0/g, " ").trim();
				}
			};
			// UI 的状态文字：这些是 flowItem 里的「已完成」「已停止」「工具调用」之类，
			// 它们和正文在同一个列表里，但**念出来是噪音**。
			const NOISE = /^(已完成|已停止|思考|执行了命令|运行命令|已调用工具|工具调用|已读取文件|exportSession|现在的?插件菜单|现在的时间|Completed|Stopped|Thinking|Executed command|Ran command|Called tool|Tool call|Read file|Finished|完了|停止|実行|ツール呼び出し|コマンドを実行|ファイルを読み取り)/i;
			const clean = (raw) => dedupeCodeBlock(raw
				.split("\n")
				.map((line) => line.trim())
				.filter((t) => {
					if (t === "") return false;
					if (t.length < 24 && /tok|用量|缓存命中|余额|usage|cache hit|balance|cost|使用量|キャッシュヒット|残高|料金/i.test(t)) return false;
					// 状态行：整行以状态词开头且不长——这是 UI 卡片，不是正文
					if (NOISE.test(t) && t.length < 120) return false;
					// 纯时间 / 日期
					if (/^(\d{2}:\d{2}|\d{1,2}月\d{1,2}日|\d{1,2}\/\d{1,2}|[A-Z][a-z]{2} \d{1,2})/.test(t)) return false;
					return true;
				})
				.join("\n")
				.trim());
			/** 连续的「代码块」只留一个（2026-11-17）——用当前语言的 token，不写死中文。 */
			const dedupeCodeBlock = (raw) => {
				const token = tr("speech.codeBlockToken");
				if (token === "") return raw;
				let out = raw;
				while (out.includes(token + token)) out = out.split(token + token).join(token);
				return out;
			};

			// **DSH 0.3 的稳定结构（2026-12-22）**：操作栏在 turn-tail 的
			// `[data-turn-tail]` 里，真正要念的回复是同一个 turn 的
			// `[data-chat-flow-kind="assistant-step"][data-chat-group-part="response"]`。
			// 旧算法靠往前数兄弟项，遇到折叠分组/工具过程时容易漏读或混入上一轮；
			// 这里直接用 DSH 自己标在 DOM 上的语义属性取当前 turn 的全部 response 行。
			// 没有这些属性时（旧版 DSH）再退回原来的启发式。
			const dshTurnResponseText = () => {
				const tailRoot = actionsEl.closest?.("[data-turn-tail]");
				if (tailRoot === null || tailRoot === void 0) return "";
				const flowItem = tailRoot.closest?.('[data-chat-flow-kind="turn-tail"]');
				const flowRoot = flowItem?.parentElement ?? null;
				if (flowRoot === null) return "";
				const turn =
					flowItem?.getAttribute("data-chat-turn") ??
					tailRoot.getAttribute("data-turn-tail") ??
					null;
				const rows = [...flowRoot.querySelectorAll(
					'[data-chat-flow-kind="assistant-step"][data-chat-group-part="response"]',
				)].filter((row) => {
					const rowTurn = row.getAttribute("data-chat-turn");
					return turn === null || rowTurn === null || rowTurn === turn;
				});
				if (rows.length === 0) return "";
				const parts = rows.map((row) => textOf(row)).filter((part) => part !== "");
				if (parts.length === 0) return "";
				// 不能套用旧 clean()：它会把正文里短于 24 字的「余额 / 用量 / tok」
				// 行当 UI 噪音删掉；response 行本身只含助手 Markdown，不混 UI 控件。
				return parts.join("\n").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
			};

			const turnResponseText = dshTurnResponseText();
			if (turnResponseText !== "") {
			lastTextDiag = `dsh03 response ${turnResponseText.length} chars`;
				return turnResponseText;
			}

			let cur = actionsEl;
			for (let d = 0; d < 6 && cur !== null && cur.parentElement !== null; d += 1, cur = cur.parentElement) {
				const list = [...cur.parentElement.children];
				const idx = list.indexOf(cur);
				// 列表层：孩子多、且不止一两个
				if (idx < 0 || list.length < 3) continue;
				// **结构诊断**（2026-11-20）：她报「只播最后一条，前面的被忽略」。
				// 根因是「一个操作栏 = 一条完整回复」这个假设在她连发多条时不成立。
				// 但「一轮」的边界到底在 DOM 哪里，我不猜——把这一层的兄弟项形状报一次。
				if (window.__ttsTurnProbe !== true) {
					window.__ttsTurnProbe = true;
					try {
						const shape = list.slice(0, Math.min(list.length, 60)).map((it, i) => ({
							i,
							cls: (it.className ?? "").toString().slice(0, 30),
							len: (it.textContent ?? "").trim().length,
							hasPre: it.querySelector("pre") !== null,
							hasTable: it.querySelector("table") !== null,
							msgMark: it.querySelectorAll(`[${TTS_MARK}]`).length,
							codeMark: it.querySelectorAll(`[${CODE_MARK}]`).length,
							head: (it.textContent ?? "").trim().slice(0, 24),
						}));
						fetch(DEBUG_ROUTE, {
							method: "POST",
							headers: { "content-type": "application/json" },
							body: JSON.stringify({ route: "turn-probe-2", idx, total: list.length, items: shape }),
						}).catch(() => {});
					} catch { /* 诊断失败不影响朗读 */ }
				}
				const collected = [];
				for (let i = idx - 1; i >= 0; i -= 1) {
					const item = list[i];
					const t = textOf(item);
					// **分界 = 上一条消息**（2026-11-17 改）。
					//
					// 原来只认「含 用量 N tok 的项」，但实测有的消息块只有正文
					// （m=1 却不含「用量」），会漏判、于是把上一条回复也念进来。
					// 操作栏只属于完整消息——**m >= 1 就是分界**，这条更稳。
					const marks2 = item.querySelectorAll(`[${TTS_MARK}]`).length;
					if (marks2 >= 1) {
						// **带正文的完整块要收下，只有操作栏的才是分界**（2026-11-17 修）。
						//
						// 实测结构：
						//   off=-1  m=1 x=371  "0.1.35 已加载…"     ← 这条消息的正文，要收
						//   off=-4  m=1 x=33   "用量 4.4M tok07:37" ← 上一条的分界，要停
						// 两者都是 m=1，区别在**有没有正文**（x 的长度）。
						// 把 m>=1 一律当分界，就把第一项（就是她要听的那条）跳过了。
						if (t.length >= 40) {
							collected.unshift({ text: t, noise: NOISE.test(t) && t.length < 120 });
						}
						break;
					}
					// 老判据留着做兜底（某些布局 m 可能算不到 1）
					if (/用量\s*[\d.]+\s*[kKmM]?\s*tok/i.test(t) || /^用量\s*\d/.test(t)
						|| /usage\s*[\d.]+\s*[kKmM]?\s*tok/i.test(t) || /^usage\s*\d/i.test(t)
						|| /使用量\s*[\d.]+\s*[kKmM]?\s*tok/i.test(t)) break;
					// **折叠项不念**（2026-11-17 她要的）：
					// `O_Ebla_root` 是思考块 / 工具调用的容器（从 web.log 上报里认出来的），
					// 它们和正文在同一个列表里，但念出来只是噪音。
					if ((item.className ?? "").toString().includes("O_Ebla_root")) continue;
					// **先全部收下，最后再判断哪块是她的话**（2026-11-17）。
					//
					// 她的消息在累积结果的**最前面**（离分界最近），而「我的正文块」
					// 紧挨着当前操作栏。所以不能边收边判——得收完回头看顺序。
					// 特征：她的话后面**紧跟一个 UI 状态块**（已停止 / 已完成）。
					if (t !== "") collected.unshift({ text: t, noise: NOISE.test(t) && t.length < 120 });
					if (collected.join("").length > 12000) break;   // 兜底
				}
				// 她的话：最前面那块不是噪音，而它后面紧跟噪音（已停止/已完成）
				if (collected.length >= 2 && !collected[0].noise && collected[1].noise) {
					collected.shift();
				}
				const text = clean(collected.map((x) => x.text).filter((x) => !NOISE.test(x) || x.length >= 120).join("\n"));
				const han = (text.match(/[\u4e00-\u9fa5]/g) ?? []).length;
					lastTextDiag = `acc d${d} items=${collected.length} len=${text.length} han=${han}`;
				if (han >= 8) return text;
			}

			lastTextDiag = lastTextDiag === "" ? "no list layer" : lastTextDiag;
			reportLayers(actionsEl);
			return "";
		}

		// ── 调试信息导出（2026-11-17，她的建议）──────────────────────────
		//
		// **为什么需要它**：她的手机没有开发者工具，而我要的东西（DOM 形状、
		// 控制台报错、插件状态）只在**运行时**存在。以前只能靠「改代码 + 上报 +
		// 等一轮部署」来取样，一个问题要来回几十分钟。
		//
		// 这个按钮把那些数据打成一个 JSON 文件导出，她下载后发给我——
		// **一次就能拿到原本要来回好几轮的东西。**

		/** 装上全局错误捕获。越早越好，所以放在 watch 里第一时间调。 */
		function installErrorCapture() {
			if (window.__ttsErrorHook === true) return;
			window.__ttsErrorHook = true;
			window.__ttsErrors = [];
			const push = (entry) => {
				try {
					window.__ttsErrors.push(entry);
					if (window.__ttsErrors.length > 80) window.__ttsErrors.shift();
				} catch { /* 记录本身不该出错 */ }
			};
			window.addEventListener("error", (e) => {
				push({
					kind: "error",
					at: new Date().toISOString(),
					message: String(e.message ?? ""),
					source: String(e.filename ?? ""),
					line: e.lineno ?? 0,
					col: e.colno ?? 0,
					stack: String(e.error?.stack ?? "").slice(0, 1500),
				});
			});
			window.addEventListener("unhandledrejection", (e) => {
				push({
					kind: "unhandledrejection",
					at: new Date().toISOString(),
					message: String(e.reason?.message ?? e.reason ?? ""),
					stack: String(e.reason?.stack ?? "").slice(0, 1500),
				});
			});
		}

		/** 一个元素的形状摘要（类名、尺寸、子节点）。 */
		function shapeOf(el, depth) {
			const out = {
				tag: el.tagName,
				cls: (el.className ?? "").toString().slice(0, 80),
				children: el.children.length,
				textLen: (el.textContent ?? "").length,
				marks: el.querySelectorAll(`[${TTS_MARK}]`).length,
			};
			if (depth > 0) {
				out.kids = [...el.children].slice(0, 12).map((c) => shapeOf(c, depth - 1));
			}
			return out;
		}

		/**
		 * 导出调试信息（她的建议，2026-11-17）。
		 *
		 * 内容取舍的标准只有一个：**我原本拿不到、但排查时一定需要的东西。**
		 */
		function exportDebugInfo() {
			const chainOf = (el, n) => {
				const chain = [];
				let node = el;
				for (let i = 0; i < n && node !== null; i += 1, node = node.parentElement) {
					chain.push({
						tag: node.tagName,
						cls: (node.className ?? "").toString().slice(0, 80),
						children: node.children.length,
						textLen: (node.textContent ?? "").length,
						marks: node.querySelectorAll(`[${TTS_MARK}]`).length,
					});
				}
				return chain;
			};

			// 调试导出两类的都要（2026-11-20 分开标记之后）
			const bars = [...document.querySelectorAll(`[${TTS_MARK}], [${CODE_MARK}]`)];
			const data = {
				exportedAt: new Date().toISOString(),
				page: {
					url: location.href,
					title: document.title,
					ua: navigator.userAgent,
					viewport: { w: innerWidth, h: innerHeight, dpr: devicePixelRatio },
					scroll: { y: Math.round(scrollY), h: document.documentElement.scrollHeight },
				},
				plugin: {
					// 这些是我这边的运行时状态，日志里看不到
					watchInstalled: window.__ttsWatchInstalled === true,
					sweepTimer: window.__ttsSweepTimer !== void 0,
					errorHook: window.__ttsErrorHook === true,
					insertedAt: window.__ttsInsertLogged === true,
					audioCtxState: streamCtx === null ? "none" : streamCtx.state,
					audioCtxRate: streamCtx === null ? 0 : streamCtx.sampleRate,
					playingBtn: ttsPlayingBtn !== null,
					abortInFlight: ttsAbort !== null,
					ttsConfig: readTtsConfig(),
					lastSpokenHead: String(lastSpokenText ?? "").slice(0, 120),
					lastSpokenAgoMs: lastSpokenAt === 0 ? null : Date.now() - lastSpokenAt,
				},
				// **每一条消息操作栏的完整祖先链** —— DOM 定位出问题时就靠它
				actionBars: bars.slice(0, 24).map((el, i) => ({
					index: i,
					chain: chainOf(el, 8),
					kids: [...el.children].slice(0, 10).map((c) => shapeOf(c, 1)),
					// 提取出来会念什么（前 120 字），对照「实际念的」就知道错在哪
					extractedPreview: (() => {
						try { return messageTextOf(el).slice(0, 120); } catch { return "<threw>"; }
					})(),
				})),
				// **代码块的操作栏** —— 用来确认那些 ▶ 到底是谁的
				preBlocks: [...document.querySelectorAll("pre")].slice(0, 8).map((el) => ({
					chain: chainOf(el.parentElement, 4),
					textLen: (el.textContent ?? "").length,
				})),
				errors: (window.__ttsErrors ?? []).slice(-40),
			};

			try {
				const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
				const url = URL.createObjectURL(blob);
				const a = document.createElement("a");
				a.href = url;
				a.download = `dsh-voice-debug-${new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19)}.json`;
				document.body.appendChild(a);
				a.click();
				a.remove();
				window.setTimeout(() => URL.revokeObjectURL(url), 10000);
				showToast(tr("speech.debugExported"));
			} catch (e) {
				showToast(tr("speech.debugExportFailed", { error: e?.message ?? e }));
			}
		}

		// ── 句队列播放（2026-11-17）──────────────────────────────────────
		//
		// **为什么要它**：Breeze 的合成速度接近实时 1:1——2 秒音频要 1.9 秒生成。
		// 截断到 500 字约 40 秒音频，就要**先等 40 秒**才听见第一个字。
		//
		// 所以按句切开：第一句（十几个字）约 1 秒就好，立刻开口；
		// 后面每句在**前一句还在播的时候就合成**，靠 Breeze 的 `--parallel 2`。
		// 听感上就是「一按就出声」，而不是「按了等半分钟」。

		// ── 真流式播放（2026-11-17）──────────────────────────────────────
		//
		// **句队列的问题**：每句独立合成，语气各自成篇——她听出来「一致性不好」。
		// 真流式整段一次生成，语气连续；首个 chunk 到手就能出声。
		//
		// 走 PCM 而不是 mp3：mp3 流式要 MediaSource（还得管容器），
		// PCM 是裸采样，直接喂 Web Audio 的 AudioBufferSourceNode 就行。
		//
		// Breeze 回的是 s16le / 24kHz / mono，chunk 边界可能切开一个采样，
		// 所以要留一个 byte 级别的余量，攒够两个字节才算一个采样。

		let streamCtx = null;        // 复用的 AudioContext（播放授权来自用户手势）
		let streamSources = [];      // 正在排队的 source，停止时要逐个 stop

		/**
		 * 预热：页面加载时就把 AudioContext 建出来，但**不 resume**。
		 *
		 * 2026-11-20，为了「不降级」：她第一次点击时会降级走 mp3，音色就变了。
		 * 根因是那一刻才 `new AudioContext(...)`，移动端音频设备初始化要几百毫秒，
		 * 加上 resume 就超了原来的 800ms 窗口。
		 *
		 * 提前建好之后，第一次点击只需要 resume 一个已经存在的上下文——
		 * 初始化开销在页面加载时就付掉了。
		 *
		 * **不 resume** 是因为浏览器禁止没有用户手势的自动播放；建一个 suspended
		 * 的上下文是允许的，也不会有声音。
		 */
		function primeAudioContext() {
			if (streamCtx !== null) return;
			const Ctor = window.AudioContext ?? window.webkitAudioContext;
			if (Ctor === void 0) return;
			try { streamCtx = new Ctor({ sampleRate: 24000 }); } catch { streamCtx = null; }
		}

		async function ensureAudioContext() {
			if (streamCtx === null) {
				const Ctor = window.AudioContext ?? window.webkitAudioContext;
				if (Ctor === void 0) return null;
				try { streamCtx = new Ctor({ sampleRate: 24000 }); }
				catch { return null; }
			}
			if (streamCtx.state !== "running") {
				// **等到真的 running，而不是等一个固定时长**（2026-11-20）。
				//
				// 原来的写法是 `Promise.race([resume(), timeout(800)])`——800ms 到点就放弃。
				// 她手机上第一次正好卡在这：移动端音频设备初始化慢，800ms 不够，
				// 于是降级走 mp3，音色就变了。她的原话：「我不希望降级。」
				//
				// 现在三条路一起等：
				//   ① resume() 的 Promise
				//   ② statechange 事件（有的浏览器 resume() 不 resolve 但状态会变）
				//   ③ 2.5s 兜底（比原来宽三倍；宁可多等一点声音，不要换个声音）
				await new Promise((resolve) => {
					let settled = false;
					const done = () => { if (settled) return; settled = true; resolve(); };
					try { streamCtx.addEventListener("statechange", () => { if (streamCtx.state === "running") done(); }); } catch { /* 老浏览器没有 */ }
					try { Promise.resolve(streamCtx.resume()).then(done, done); } catch { done(); }
					window.setTimeout(done, 2500);
				});
			}
			if (streamCtx.state === "running") return streamCtx;
			// **真失败了要能查到为什么**（她说「不希望降级」，那就得知道降级发生在哪一步）
			try {
				void fetch("/api/api-balance/tts-debug", {
					method: "POST", headers: { "content-type": "application/json" },
					body: JSON.stringify({ route: "audiocontext-unavailable", state: streamCtx.state, rate: streamCtx.sampleRate }),
				}).catch(() => {});
			} catch { /* 上报失败不影响播放 */ }
			return null;
		}

		/** 停掉流式播放：所有排队的 source 立即停，时间轴重置。 */
		function stopStreaming() {
			for (const src of streamSources) {
				try { src.stop(); } catch { /* 已经结束 */ }
			}
			streamSources = [];
		}

		/**
		 * 真流式播放：一次请求、边收边播。
		 *
		 * 返回 `{ ok, backend, firstAudioMs }`——`firstAudioMs` 是「到第一声的时间」，
		 * 这个数字是这一版唯一值得量的东西（她关心的是等多久）。
		 */
		// **防重入**（2026-11-17）：她听到同一段念了两遍，Breeze 日志是
		// 08:00:36 和 08:01:20 各一次 gen、同样 612 chars——间隔 44 秒 ≈ 播完的时间。
		// 也就是播完之后又被触发了一次。不管触发源是自动朗读还是别的，
		// 同一段文本在几秒内只允许播一次。
		let lastSpokenText = "";
		let lastSpokenAt = 0;

		async function speakStreaming(text, btn, fromUser) {
			// **入口兜底**（2026-11-23）：按钮路径不经过 speakText，
			// 而调用方传进来的文本不保证有句尾标点。
			text = closeSentence(text);
			const ctx = await ensureAudioContext();
			if (ctx === null) {
				// 拿不到 running 的 AudioContext（被 autoplay 拦、或没有 Web Audio）
				// → **退回句队列**。但必须留下证据：她听到的「语气不一致」
				//   正是队列的特征，而我在日志里看不见就等于没发生。
				try {
					void fetch("/api/api-balance/tts-debug", {
						method: "POST",
						headers: { "content-type": "application/json" },
						body: JSON.stringify({ route: "queued", reason: "no-running-audiocontext" }),
					}).catch(() => {});
				} catch { /* 上报失败不影响播放 */ }
				return speakQueued(text, btn);
			}
			// 同一段文本、60 秒内已经播过 → 不重复。
			//
			// **用前缀比较而不是全等**（2026-11-17）：`messageTextOf` 每次返回的
			// 文本可能有细微差异（累积范围、时间戳），全等判断不出来。
			// Breeze 日志是三次同样的 579 chars，间隔 44s/71s——44 秒正是播完的时间。
			// **手动点击永远允许**（2026-11-17）：她点完一次后刷新前再也点不动，
			// 因为 120 秒窗口把手动也拦了。防重入只该拦「播完之后自动又触发一次」。
			const nowMs = Date.now();
			const head = (t) => String(t ?? "").slice(0, 80);
			if (fromUser !== true && head(text) === head(lastSpokenText) && nowMs - lastSpokenAt < 120000) {
				return { ok: true, skipped: "duplicate" };
			}
			lastSpokenText = text;
			lastSpokenAt = nowMs;
			// 自动朗读也记一份，避免它播完再来一次
			autoReadPlayedFor = text;

			stopStreaming();
			if (ttsAbort !== null) { try { ttsAbort.abort(); } catch { /* 已结束 */ } }
			ttsAbort = new AbortController();
			const signal = ttsAbort.signal;

			if (btn !== void 0) {
				btn.setAttribute("data-tts-playing", "1");
				btn.innerHTML = SVG_STOP;
				ttsPlayingBtn = btn;
			}
			const startedAt = performance.now();
			let firstAudioMs = null;
			let nextTime = ctx.currentTime + 0.06;   // 留一点调度余量
			let carry = new Uint8Array(0);            // 半字节余量
			let chunkCount = 0;
			let totalBytes = 0;

			const schedule = (samples) => {
				if (samples.length === 0) return;
				// **被取消就不再排新的**：stopStreaming() 只停已排的，
				// 而这个循环还在跑的话会继续往里塞。
				if (signal.aborted) return;
				const buf = ctx.createBuffer(1, samples.length, 24000);
				const ch = buf.getChannelData(0);
				for (let i = 0; i < samples.length; i += 1) ch[i] = samples[i] / 32768;
				const rate = speakRate();
				const len = buf.duration / rate;
				// **不要重置时间轴**（2026-11-17 修掉的 bug）。
				//
				// 上一版写的是 `if (nextTime < currentTime) nextTime = currentTime + 0.02`。
				// 一旦落后，**每个 chunk 都把 nextTime 挪到「现在」**——于是所有排队的
				// 声音挤在同一时刻开始，听起来就是「一次性播放所有片段」。
				// 正确做法是取较大值：落后就从现在接上，但**不丢弃已经排好的进度**。
				const startAt = Math.max(nextTime, ctx.currentTime + 0.02);
				const src = ctx.createBufferSource();
				src.buffer = buf;
				src.playbackRate.value = rate;
				src.connect(ctx.destination);
				src.start(startAt);
				nextTime = startAt + len;
				streamSources.push(src);
				src.onended = () => {
					streamSources = streamSources.filter((x) => x !== src);
				};
				if (firstAudioMs === null) firstAudioMs = Math.round(performance.now() - startedAt);
			};

			try {
				const res = await fetch(SPEECH_URL, {
					method: "POST",
					headers: { "content-type": "application/json" },
					body: JSON.stringify({ text, format: "pcm" }),
					signal,
				});
				if (!res.ok) {
					const err = await res.json().catch(() => ({}));
					const code = err?.error ?? String(res.status);
					if (readTtsConfig().fallbackBrowser === true && speakByBrowser(text)) {
						showToast(tr("speech.fallbackBrowserToast"));
						return { ok: true, backend: "browser" };
					}
					const failText = code === "breeze-unreachable"
						? tr("speech.breezeUnreachableHint")
						: tr("speech.speakFailed", { code });
					showToast(failText);
					if (btn !== void 0) flashFail(btn, failText);
					return { ok: false, error: code };
				}
				const reader = res.body?.getReader();
				if (reader === void 0) return speakQueued(text, btn);
				for (;;) {
					const { done, value } = await reader.read();
					if (done) break;
					if (signal.aborted) { try { await reader.cancel(); } catch { /* 已结束 */ } return { ok: false, aborted: true }; }
					// 拼接余量，按偶数长度切（s16le 一个采样 2 字节）
					const merged = new Uint8Array(carry.length + value.length);
					merged.set(carry, 0);
					merged.set(value, carry.length);
					const usable = merged.length - (merged.length % 2);
					carry = merged.slice(usable);
					if (usable === 0) continue;
					chunkCount += 1;
					totalBytes += usable;
					schedule(new Int16Array(merged.buffer, merged.byteOffset, usable / 2));
				}
				// **把真实数字记下来**（2026-11-17）：她在手机上没法看控制台，
				// 而这条路上连着两次「看起来对、实际叠音」——需要数字而不是推理。
				try {
					void fetch("/api/api-balance/tts-debug", {
						method: "POST",
						headers: { "content-type": "application/json" },
						body: JSON.stringify({
							// **最终送给 TTS 的文本**（2026-11-17）：一直缺这个，
							// 所以「代码块之后没念」查不出来——只有 DOM 结构，没有提取结果。
							speakText: {
								len: text.length,
								head: text.slice(0, 200),
								tail: text.slice(-120),
							},
							stream: {
								firstAudioMs,
								totalMs: Math.round(performance.now() - startedAt),
								chunks: chunkCount,
								bytes: totalBytes,
								ctxRate: ctx.sampleRate,
								ctxState: ctx.state,
							},
						}),
					}).catch(() => {});
				} catch { /* 上报失败不影响播放 */ }
				// 等排队的播完（或用户停止）
				const remainMs = Math.max(0, (nextTime - ctx.currentTime) * 1000) + 300;
				await new Promise((resolve) => {
					const t = window.setTimeout(resolve, remainMs);
					if (signal.aborted) { window.clearTimeout(t); resolve(); }
					signal.addEventListener("abort", () => { window.clearTimeout(t); resolve(); }, { once: true });
				});
				return { ok: true, backend: "breeze-stream", firstAudioMs };
			} catch (error) {
				if (error?.name === "AbortError") return { ok: false, aborted: true };
				return { ok: false, error: String(error?.message ?? error) };
			} finally {
				if (ttsPlayingBtn !== null) {
					ttsPlayingBtn.innerHTML = SVG_PLAY;
					ttsPlayingBtn.removeAttribute("data-tts-playing");
					ttsPlayingBtn = null;
				}
				if (ttsAbort !== null && ttsAbort.signal === signal) ttsAbort = null;
			}
		}

		/** 按句末标点切，太短的并到下一句（避免一两个字一次请求）。 */
		function splitSentences(text) {
			const raw = String(text ?? "").split(/(?<=[。！？!?；;\n])\s*/u).map((x) => x.trim()).filter(Boolean);
			const out = [];
			for (const piece of raw) {
				if (out.length > 0 && out[out.length - 1].length < 12) {
					out[out.length - 1] += piece;
				} else {
					out.push(piece);
				}
			}
			// 单句过长（没标点的一大段）再按逗号切一次
			const final = [];
			for (const piece of out) {
				if (piece.length <= 120) { final.push(piece); continue; }
				let buf = "";
				for (const seg of piece.split(/(?<=[，,、])\s*/u)) {
					if (buf.length + seg.length > 100 && buf !== "") { final.push(buf); buf = seg; }
					else buf += seg;
				}
				if (buf !== "") final.push(buf);
			}
			// **首句再切短**：第一声的延迟就是首句的合成时间，
			// 17 字约 4 秒，按逗号切开能压到 2 秒左右——听感差别很大。
			if (final.length > 0 && final[0].length > 24) {
				const head = final[0].split(/(?<=[，,、：:])\s*/u).filter(Boolean);
				if (head.length > 1) final.splice(0, 1, ...head);
			}
			return final.length > 0 ? final : [text];
		}

		/** 取一段文本的音频 blob（不负责播放）。 */
		async function fetchSpeechBlob(text, signal, format) {
			const res = await fetch(SPEECH_URL, {
				method: "POST",
				headers: { "content-type": "application/json" },
				body: JSON.stringify(format === void 0 ? { text } : { text, format }),
				signal,
			});
			if (!res.ok) {
				const err = await res.json().catch(() => ({}));
				const e = new Error(err?.error ?? String(res.status));
				e.code = err?.error ?? String(res.status);
				throw e;
			}
			return res.blob();
		}

		/**
		 * 句队列播放：合成与播放流水线。
		 *
		 * 播放**必须串行**（不能两句同时响），合成**可以并行**（Breeze --parallel 2）。
		 * 所以同时最多两个请求在飞：一个在播的那句、一个下一句。
		 */
		/**
		 * 用 AudioContext 播一整段 s16le PCM（2026-11-20）。
		 *
		 * 为什么不用 `new Audio`：那条路让**浏览器自己解码 mp3 并按系统采样率重采样**，
		 * 于是同一个模型、同一个种子的声音听起来不一样——她报的「第一次音色变了」就是这个。
		 * PCM 直通 AudioContext(24000Hz) 不经过任何重采样，音色与流式路径完全一致。
		 *
		 * 返回 false 表示拿不到可用的 AudioContext（此时调用方才退回 mp3）。
		 */
		async function playPcmBlob(blob, signal) {
			const ctx = await ensureAudioContext();
			if (ctx === null) return false;
			let bytes;
			try { bytes = await blob.arrayBuffer(); } catch { return false; }
			const n = Math.floor(bytes.byteLength / 2);
			if (n === 0) return false;
			const view = new DataView(bytes);
			const buf = ctx.createBuffer(1, n, ctx.sampleRate);
			const out = buf.getChannelData(0);
			for (let i = 0; i < n; i += 1) {
				const v = view.getInt16(i * 2, true);
				out[i] = v < 0 ? v / 32768 : v / 32767;
			}
			const src = ctx.createBufferSource();
			src.buffer = buf;
			src.playbackRate.value = speakRate();
			src.connect(ctx.destination);
			await new Promise((resolve) => {
				let settled = false;
				const done = () => { if (settled) return; settled = true; resolve(); };
				src.onended = done;
				if (signal !== void 0) signal.addEventListener("abort", () => { try { src.stop(); } catch { /* 已停 */ } done(); }, { once: true });
				try { src.start(); } catch { done(); }
				// 兜底：AudioContext 被挂起时 onended 不会来，按音频长度加余量收尾
				window.setTimeout(done, (n / ctx.sampleRate / Math.max(0.1, speakRate())) * 1000 + 250);
			});
			return true;
		}

		async function speakQueued(text, btn) {
			const sentences = splitSentences(text);
			stopSpeaking();
			if (ttsAbort !== null) { try { ttsAbort.abort(); } catch { /* 已结束 */ } }
			ttsAbort = new AbortController();
			const signal = ttsAbort.signal;
			// 这个调用有副作用（解锁共享音频元素），但返回值现在不用了——
			// 2026-11-20 起队列走 AudioContext + PCM，不再用 new Audio 播。
			ensureAudio();
			if (btn !== void 0) {
				btn.setAttribute("data-tts-playing", "1");
				btn.innerHTML = SVG_STOP;
				ttsPlayingBtn = btn;
			}

			const blobs = new Array(sentences.length).fill(null);
			const errors = [];
			let next = 0;
			const inflight = new Set();

			const pump = () => {
				while (next < sentences.length && inflight.size < 2) {
					const i = next;
					next += 1;
					// **要 PCM 不要 mp3**（2026-11-20，音色问题的根因）。
					//
					// 她报「第一次点击音色变了，第二次正常」。查下来 Breeze 收到的请求
					// 完全一致（clone / cfg 1.0 / seed 42），差别在客户端：
					//   流式路径 PCM 直通 AudioContext(24000Hz) → 音色正确
					//   队列路径 mp3 → `new Audio` → **浏览器按系统采样率重解码**
					// 音色就是在这一步变的。所以队列也改成 PCM，两条路音色天然一致。
					const job = fetchSpeechBlob(sentences[i], signal, "pcm")
						.then((b) => { blobs[i] = b; })
						.catch((e) => { errors.push(e); blobs[i] = null; })
						.finally(() => { inflight.delete(job); });
					inflight.add(job);
				}
			};

			try {
				pump();
				let first = true;
				for (let i = 0; i < sentences.length; i += 1) {
					// 等这一句就绪（同时让后面的继续合成）
					while (blobs[i] === null) {
						if (signal.aborted) return { ok: false, aborted: true };
						if (errors.length > 0 && !inflight.size && blobs[i] === null && i >= next) break;
						pump();
						await new Promise((r) => setTimeout(r, 40));
						if (blobs[i] === null && errors.length > 0) break;
					}
					if (blobs[i] === null) continue;   // 这句失败了，跳过，别卡住整段
					const played = await playPcmBlob(blobs[i], signal);
					if (played === false) {
						// 拿不到 AudioContext 时才退回 mp3 那条**会变音色**的老路，
						// 而且明确上报——**音色变了要能查到是被降级过**。
						try {
							void fetch("/api/api-balance/tts-debug", {
								method: "POST", headers: { "content-type": "application/json" },
								body: JSON.stringify({ route: "queued-mp3-fallback", sentence: i }),
							}).catch(() => {});
						} catch { /* 上报失败不影响播放 */ }
					}
					if (signal.aborted) return { ok: false, aborted: true };
					blobs[i] = null;
					pump();
				}
				return errors.length > 0 ? { ok: false, error: errors[0]?.message } : { ok: true, backend: "breeze" };
			} catch (error) {
				if (error?.name === "AbortError") return { ok: false, aborted: true };
				return { ok: false, error: String(error?.message ?? error) };
			} finally {
				if (ttsPlayingBtn !== null) {
					ttsPlayingBtn.innerHTML = SVG_PLAY;
					ttsPlayingBtn.removeAttribute("data-tts-playing");
					ttsPlayingBtn = null;
				}
				if (ttsAbort !== null && ttsAbort.signal === signal) ttsAbort = null;
			}
		}

		/**
		 * 把 parts 片段拼成纯文本，走 Breeze（2026-11-16）。
		 *
		 * `parts` 是旧接口的形态（`{kind:"pack", key, fallbackText}`）——查语音包、
		 * 按片段拼接、最后落到浏览器 TTS 或用户自填 API。现在语音只有一条链路，
		 * 所以**只取 fallbackText、直接交给 speakText**。
		 *
		 * 旧的 `playParts` / `playWebSpeech` 一个没删，只是不再有调用点。
		 */
		function speakPartsViaBreeze(parts) {
			const text = (Array.isArray(parts) ? parts : [])
				.map((x) => {
					// 同上：`{kind:"tts", text}` 是动态数字，必须先取它
					if (typeof x?.text === "string" && x.text !== "") return x.text;
					if (typeof x?.fallbackText === "string") return x.fallbackText;
					return "";
				})
				.filter((t) => t !== "")
				.join("");
			if (text === "") return;
			void speakText(text);
		}

		/** 用浏览器自带的 speechSynthesis 念（降级路径）。 */
		function speakByBrowser(text) {
			try {
				const synth = window.speechSynthesis;
				if (synth === void 0) return false;
				synth.cancel();
				const utter = new SpeechSynthesisUtterance(text);
				const pageLang = String(
					document?.documentElement?.lang ||
					document?.body?.lang ||
					navigator?.language ||
					"zh-CN",
				).toLowerCase();
				utter.lang = pageLang.startsWith("ja") ? "ja-JP" : pageLang.startsWith("en") ? "en-US" : "zh-CN";
				synth.speak(utter);
				return true;
			} catch {
				return false;
			}
		}

		/** 走本地 Breeze（gateway），失败再降到浏览器。 */
		/**
		 * 合成并播放一段文本。
		 *
		 * **2026-11-18：整个实现转调 `speakStreaming`**（她定的——
		 * 「现有的播报按钮后台请求逻辑，也同步应用到 dsh-api-balance 的播报上」）。
		 *
		 * 原来这里走整段 mp3：请求 → 等服务端合成完 → `new Audio` 播。
		 * 而按钮那条路早就是流式 PCM（首块 ~300ms）。
		 * 同一份语音能力不该有两套延迟，所以余额提醒、问候、高峰提示
		 * 现在全部走流式。
		 *
		 * `fromUser = false`：这些是**内部触发**，要参与防重入。
		 */
		/**
		 * 让一段文本对 TTS 是「完整的一句话」（2026-11-23）。
		 *
		 * 她报：用量播报时句尾被截断。
		 *
		 * 根因在拼装处——`parts.map(...).join("")` 把片段直接粘成一串，
		 * 整段没有任何标点。TTS 拿到的是一串没有句界的字，
		 * **它只能自己猜在哪断开，猜不准就截在句尾**。
		 *
		 * 这里做两件事：
		 *   ① 结尾没有终止标点就补一个句号——**这是截断的直接原因**
		 *   ② 结尾若是逗号 / 顿号 / 分号，换成句号——那些标点会让 TTS
		 *      以为「后面还有」，于是语尾往上扬着等，听起来就是被切了
		 */
		function closeSentence(raw) {
			const t = String(raw ?? "").trim();
			if (t === "") return t;
			// 已经以终止标点收尾：不动
			if (/[。！？!?…]$/.test(t)) return t;
			// 逗号/顿号/分号/冒号收尾：换成句号
			if (/[，、；：,;:]$/.test(t)) return t.slice(0, -1) + "。";
			return t + "。";
		}

		async function speakText(text, btn) {
			return speakStreaming(closeSentence(text), btn, false);
		}

		// 图标：16×16 细线，和 dsh 自己的按钮同一档（邻居都是这种）。
		// 用 emoji 会明显不一样——**那是我第一次做的时候犯的错**。
		// 播放 / 停止（2026-11-15 她定的：播放图标，播放中临时变停止）。
		// 用实心三角与方块，16×16，和 dsh 自己的按钮同一档粗细。
		const SVG_PLAY = '<svg viewBox="0 0 16 16" width="16" height="16" fill="currentColor">'
			+ '<path d="M5.2 3.4a.6.6 0 0 1 .92-.5l6.1 4.1a.6.6 0 0 1 0 1L6.12 12.1a.6.6 0 0 1-.92-.5z"/></svg>';
		const SVG_STOP = '<svg viewBox="0 0 16 16" width="16" height="16" fill="currentColor">'
			+ '<rect x="4.2" y="4.2" width="7.6" height="7.6" rx="1.2"/></svg>';
		const SVG_SPEAKER = SVG_PLAY;
		const SVG_BUSY = '<svg viewBox="0 0 16 16" width="16" height="16" fill="currentColor">'
			+ '<circle cx="3" cy="8" r="1.3"><animate attributeName="opacity" values="1;.2;1" dur="1s" repeatCount="indefinite"/></circle>'
			+ '<circle cx="8" cy="8" r="1.3"><animate attributeName="opacity" values=".2;1;.2" dur="1s" repeatCount="indefinite"/></circle>'
			+ '<circle cx="13" cy="8" r="1.3"><animate attributeName="opacity" values="1;.2;1" dur="1s" repeatCount="indefinite" begin=".4s"/></circle></svg>';
		const SVG_FAIL = '<svg viewBox="0 0 16 16" width="16" height="16" fill="none" '
			+ 'stroke="currentColor" stroke-width="1.4" stroke-linecap="round">'
			+ '<path d="M8 3.2v5.4"/><circle cx="8" cy="12" r=".9" fill="currentColor" stroke="none"/></svg>';

		/** 在一条消息的操作栏最左侧插按钮。 */
		function bindSpeakButton(actionsEl, kind, preEl) {
			const mark = kind === "code" ? CODE_MARK : TTS_MARK;
			if (actionsEl.getAttribute(mark) === "1") return;
			actionsEl.setAttribute(mark, "1");
			// **先插，点击时再取正文**（2026-11-15 改）。
			//
			// 原先是「取不到正文就不插」，理由是「不插点了没反应的按钮」。
			// 但那样**没法诊断**：按钮不出现，分不清是选择器没匹配还是正文没取到。
			// 而且点击那一刻 DOM 已经稳定，取得比注入时更准。
			const btn = document.createElement("button");
			btn.type = "button";
			// 用**第一个 button** 的类名，不是第一个子元素——那个可能是「用量」文本。
			const firstBtn = [...actionsEl.children].find((k) => k.tagName === "BUTTON");
			if (firstBtn !== null && firstBtn !== void 0) btn.className = firstBtn.className;
			btn.setAttribute("aria-label", tr("speech.btnLabel"));
			// 供暂停清理与扫描识别使用（不靠 aria-label 文字，换语言也不会失配）。
			btn.setAttribute("data-tts-btn", "1");
			btn.setAttribute("data-tts-speak", "1");
			// **不要设内联的 display/align**（第一次犯的错）：那会压过类名里的排版，
			// 于是这个按钮和邻居长得不一样。只补一个垂直居中的保底。
			btn.style.lineHeight = "0";
			btn.innerHTML = SVG_SPEAKER;
			btn.addEventListener("click", (event) => {
				event.preventDefault();
				event.stopPropagation();
				// **任意按钮都能停**：正在播、或者正在合成，点哪个都是停/取消。
				if (ttsPlayingBtn !== null || ttsAbort !== null) {
					stopSpeaking();
					if (btn !== void 0) btn.innerHTML = SVG_PLAY;
					return;
				}
				// **不在这里上报**（2026-11-17，白屏事故）：它要遍历 10 层祖先 +
				// 24 个兄弟的全量 textContent，每次都跑等于每次点击都做一次大扫描。
				// messageTextOf 内部取不到时自己会报。
				// **作用域**：消息按钮播整条回复，代码块按钮只播那段代码。
				const text = kind === "code"
					? codeTextOf(findPreNear(actionsEl) ?? preEl)
					: messageTextOf(actionsEl);
				if (text === "") {
					flashFail(btn, kind === "code"
						? tr("speech.codeNotFound", { pre: findPreNear(actionsEl) === null ? "null" : "yes" })
						: tr("speech.noReadableText", { diag: lastTextDiag }));
					return;
				}
				if (text.length > MAX_SPEAK_CHARS) {
					flashFail(btn, tr("speech.tooLong"));
					return;
				}
				const toSpeak = text;
				// **必须在这里同步解锁**（还在点击的同一个 task 里）。
				// 放到 await 之后就没用了——浏览器已经不认这是用户手势。
				ensureAudio();
				void speakStreaming(toSpeak, btn, true);
			});
			// **插到末尾 + CSS order 排序**（2026-11-18，白屏定性之后改的）。
			//
			// 原来是 `insertBefore(btn, actionsEl.firstChild)` —— 把按钮插到 React
			// 容器的**最前面**。那是 React 以为属于自己的位置：reconcile 时它会按
			// 自己的 children 顺序去比对，发现第一个不是它认识的节点，就可能
			// 整块重建或抛错。她的对照实验（0.1.50 暂停注入 → 不再白屏）已经证明
			// 白屏是这个来源。
			//
			// 改成 `appendChild`（末尾，不动 React 的既有顺序）+ `order: -1`
			// （flex 容器里照样排到最左）。**显示效果一样，对 React 的侵入最小。**
			btn.style.order = "-1";
			actionsEl.appendChild(btn);
			// **上报插到了哪里**（2026-11-17）：她报「代码块按钮」行为异常，
			// 需要确认那到底是我插的、还是 dsh 自带的。
			// 每条消息只记第一次，避免刷屏。
			try {
				if (!window.__ttsInsertLogged) {
					window.__ttsInsertLogged = true;
					const chain = [];
					let n = actionsEl;
					for (let i = 0; i < 4 && n !== null; i += 1, n = n.parentElement) {
						chain.push((n.className ?? "").toString().slice(0, 50));
					}
					void fetch("/api/api-balance/tts-debug", {
						method: "POST",
						headers: { "content-type": "application/json" },
						body: JSON.stringify({ insertedAt: chain, btnCount: actionsEl.children.length }),
					}).catch(() => {});
				}
			} catch { /* 上报失败不影响插入 */ }
		}

		/**
		 * 停掉当前播放，并把按钮恢复成播放图标。
		 *
		 * 她 2026-11-15 的要求：「当有音频在播放的时候，任意音频按钮都可以触发停止」。
		 * 所以停止是**全局**的，不是每个按钮管自己——否则会同时响好几条。
		 */
		function stopSpeaking() {
			// 流式播放的 source 不在 ttsAudio 里，要单独停
			stopStreaming();
			if (ttsAbort !== null) {
				try { ttsAbort.abort(); } catch { /* 已经结束 */ }
				ttsAbort = null;
			}
			if (ttsAudio !== null) {
				try { ttsAudio.pause(); } catch { /* 已经停了 */ }
				// **不设 null**（2026-11-15 修的 bug）：
				// 这个元素的播放授权来自用户手势，扔掉它下次就要重新解锁，
				// 而重新解锁只能在点击的同步阶段做——那时已经在播放流程里了。
				// 留着它、换 src 复用，才是一直能播的原因。
			}
			if (ttsPlayingBtn !== null) {
				ttsPlayingBtn.innerHTML = SVG_PLAY;
				ttsPlayingBtn.removeAttribute("data-tts-playing");
				ttsPlayingBtn = null;
			}
		}

		/** 从配置读朗读倍速。**与设置页读同一份配置**，不会出现「设了 2× 却按 1× 播」。 */
		function speakRate() {
			return readTtsConfig().speakRate ?? 1;
		}

		/**
		 * 页面上能看见的提示（2026-11-15）。
		 *
		 * **`title` 在手机上是死信息** —— 这一点我今天犯了三次：
		 * 先只在 title 写错误、再只在 title 写「已降级」、现在又只把失败原因写进 title。
		 * 修法不是再改一次 title，是**让错误出现在屏幕上**。
		 */
		function showToast(msg) {
			try {
				let el = document.getElementById("dsh-tts-toast");
				if (el === null) {
					el = document.createElement("div");
					el.id = "dsh-tts-toast";
					el.setAttribute("role", "status");
					el.setAttribute("aria-live", "polite");
					el.setAttribute("aria-atomic", "true");
					el.style.cssText = "position:fixed;left:50%;bottom:132px;transform:translateX(-50%);"
						+ "background:rgba(20,20,26,.94);color:#f0f0f4;padding:10px 16px;border-radius:10px;"
						+ "font-size:14px;line-height:1.4;z-index:2147483000;max-width:82vw;text-align:center;"
						+ "box-shadow:0 4px 18px rgba(0,0,0,.45);pointer-events:none;";
					document.body.appendChild(el);
				}
				el.textContent = msg;
				el.style.display = "block";
				if (el._hide !== void 0) window.clearTimeout(el._hide);
				el._hide = window.setTimeout(() => { el.style.display = "none"; }, 5000);
			} catch { /* 没 DOM 就算了，别让提示本身把流程打断 */ }
		}

		/** 失败时按钮自己变红闪一下——**手机上 title 是死信息，只有按钮本身会说话**。 */
		function flashFail(btn, reason) {
			btn.innerHTML = SVG_FAIL;
			btn.style.color = "var(--dshAb-danger-text, #c81e1e)";
			btn.setAttribute("title", reason);
			showToast(reason);
			window.setTimeout(() => {
				btn.innerHTML = SVG_SPEAKER;
				btn.style.color = "";
			}, 2200);
		}

		/**
		 * 找到页面上所有「消息操作栏」。
		 *
		 * **不靠类名**（2026-11-15 实测：`[class*="_actions_"]` 匹配不到消息底部那排）。
		 * dsh 前端里带 `copyButton` 的类是代码块/命令行/文件块的复制按钮，
		 * 消息操作栏用的是纯图标按钮，没有可抓的文字标识，而 hash 会随版本变。
		 *
		 * 所以按**形状**找：一个容器，子元素 3–6 个、全是 `<button>`，
		 * 且它的祖先里有足够多的正文（排除输入框旁那组按钮）。
		 * 按钮的排布结构不会随版本变 —— 这比猜类名稳。
		 */
		function findActionBars() {
			const bars = [];
			const seen = new Set();
			// DSH 0.3：助理操作栏的按钮被拆进 slot 包装（复制 + 反馈 slot + 分支 + 用量 pill），
			// 直接子按钮不再是 3–6 个；但栏本身仍有稳定语义标记 data-clock="end"，
			// 且位于 [data-turn-tail] 内（槽位 data-slot="conversation.chat.assistant-actions"）。
			// 只认助理栏；用户的 data-clock="start" 不要。
			const assistantBars = new Set();
			for (const slot of document.querySelectorAll('[data-slot="conversation.chat.assistant-actions"]')) {
				const bar = slot.parentElement;
				if (bar !== null && bar.closest("[data-turn-tail]") !== null && bar.closest("pre, .md-code-block") === null && bar.querySelector("button") !== null) assistantBars.add(bar);
			}
			for (const bar of document.querySelectorAll('[data-clock="end"]')) {
				if (bar.closest("[data-turn-tail]") !== null && bar.closest("pre, .md-code-block") === null && bar.querySelector("button") !== null) assistantBars.add(bar);
			}
			for (const bar of assistantBars) {
				seen.add(bar);
				bars.push({ el: bar, kind: "message", pre: null });
			}
			for (const btn of document.querySelectorAll("button")) {
				const host = btn.parentElement;
				if (host === null || seen.has(host)) continue;
				const kids = [...host.children];
				// **按 button 数量算，不要求全是 button**（2026-11-15 第二次修）。
				//
				// 第一版要求「全部子元素都是 button」，结果：
				//   · 插件自己的标签栏（用量/余额/状态/设置）→ 4 个纯按钮 → 被匹配 ✗
				//   · 消息操作栏 → 4 个按钮 + 2 段文字（用量/tok/时间）→ 不全都是 button → 漏掉 ✗
				// 恰好反了。
				// **先判 kind，再按 kind 定阈值**（2026-11-18，她截图里代码块没有播放键）。
				//
				// 代码块右上角只有 **2 个**按钮（⏮ 和复制），而消息操作栏有 4 个。
				// 原来统一要求 ≥ 3，等于把代码块永远排除在外——她一直没看到那个键。
				const inPre = host.closest("pre") !== null
					|| (host.parentElement !== null && host.parentElement.closest("pre") !== null);
				// **判据换成稳定类名**（2026-11-25）。原来这里靠三个 hash 类名
				// （`_7gxqk_` / `_15hvo_` / `_74wpx_`），那是 dsh 0.2.2 的产物——
				// 0.2.3 里这三个**一个都不剩**，于是 `inBlock` 永远 false：
				// 代码块被当成 message，要求「≥3 个按钮 + 在 flowItem 里」，被排除，
				// 播放按钮一个都不插。而她看到的现象是「代码块的语音播报缺失」，
				// 代码本身没有任何报错。
				//
				// `md-code-block` 是 markdown 渲染器的语义类名，**不随构建 hash 变**——
				// 这才是该依赖的东西。hash 类名一律不用。
				const inBlock = host.closest(".md-code-block, pre") !== null;
				const earlyKind = inPre || inBlock ? "code" : "message";
				const minBtns = earlyKind === "code" ? 2 : 3;

				const btns = kids.filter((k) => k.tagName === "BUTTON"
					|| (k.firstElementChild !== null && k.firstElementChild.tagName === "BUTTON"));
				if (btns.length < minBtns || btns.length > 6) continue;
				// **只认纯图标按钮**：这是把「标签栏」和「操作栏」分开的那条线。
				// 标签栏的按钮里写着「用量」「余额」；操作栏的是图标，没有文字。
				const iconOnly = btns.every((k) => (k.innerText ?? "").trim() === "");
				if (!iconOnly) continue;
				// **必须在消息列表项里**（2026-11-16 修）。
				//
				// 她截图里看到侧边栏「新会话」上方也冒出一个播放按钮 ——
				// 侧边栏的按钮组同样符合「3–6 个 button」的形状，所以被误抓了。
				//
				// `EvIC1a_flowItem` 是从 web.log 上报里**实测拿到的**类名，
				// 消息操作栏的祖先链里一定有它。hash 变了这条会失效——
				// 但失效的表现是「按钮不出现」，比「按钮出现在侧边栏」好排查得多。
				if (host.closest('[class*="EvIC1a_flowItem"]') === null) continue;
				// **代码块的操作栏也要，但当成另一种作用域**（2026-11-17 她说「遗憾」之后改的）。
				//
				// 我一度把这些全排除掉了——因为点它会播整条消息。
				// 但「在代码块上有一个只播这段代码的按钮」本身是有用的功能，
				// 该修的是**作用域**，不是删掉入口。
				//
				// 判据用 `pre` 而不是类名：类名 hash 会随 dsh 版本变，`pre` 不会。
				const kind = earlyKind;
				// 代码块的祖先里不一定有 flowItem（它可能在别的容器里），所以
				// 「必须在消息列表项里」这条只对 message 生效。
				if (kind === "code") {
					// 代码块只需要一个落点：能拿到 pre 就行
					const pre = host.closest("pre") ?? host.parentElement.closest("pre")
						?? host.closest(".md-code-block")?.querySelector("pre") ?? null;
					seen.add(host);
					bars.push({ el: host, kind, pre });
					continue;
				}
				if (host.closest('[class*="EvIC1a_flowItem"]') === null) continue;
				// **文件附件的操作栏不插**（2026-11-17）：她导出里 bar 0 / bar 2 的预览是
				// 「dsh-voice-debug-...json JSON 61KB」——那是文件附件，同样有 5 个按钮。
				//
				// **但这条判据第一版写wide了**（2026-11-18 她报「没有看到按钮了」）：
				// 它检查 `parentElement.innerText`，而那是**整条消息**的文本。
				// 我的回复里常出现 `.json`、`.md`、`KB`（刚才就提到了 state/balance.json），
				// 于是消息操作栏也被一起排掉了 —— **一个过滤条件吃掉了全部**。
				//
				// 附件行的特征不只是「有扩展名」，还有**很短**。加长度上限就分开了。
				const hostText = (host.parentElement?.innerText ?? "").trim();
				// **附件行以文件名开头**；我的回复以中文开头。
				// 用「开头」判而不是「包含」——上一版用 `长度<120 && 包含扩展名`，
				// 而一条 70 字的回复里提到 `state/balance.json` 就被判成附件了（本地用例抓到）。
				// **已知边界**：如果我自己写一条**以文件名开头**的回复
				// （「refresh-balance.mjs 已改好…」），也会被当成附件排掉。
				// 本地用例测出来过（5/6，那一条没过）。罕见，接受。
				const looksLikeFile = /^[\w\-. ()]+\.(json|zip|png|jpe?g|gif|pdf|md|txt|csv|py|sh|nix|mjs)\b/i.test(hostText);
				const shortWithSize = hostText.length < 90 && /\b\d+(\.\d+)?\s*(KB|MB|GB)\b/i.test(hostText);
				if (looksLikeFile || shortWithSize) continue;
				// 祖先里要有正文：否则会把工具栏、输入框旁的按钮组一起抓进来
				let up = host.parentElement;
				let hasText = false;
				for (let d = 0; d < 5 && up !== null; d += 1, up = up.parentElement) {
					if ((up.innerText ?? "").trim().length >= 40) { hasText = true; break; }
				}
				if (!hasText) continue;
				seen.add(host);
				bars.push({ el: host, kind: "message", pre: null });
			}
			return bars;
		}

		function sweepSpeakButtons() {
			// 暂停时连旧按钮的清理也不做——保持现场，方便对照白屏
			try {
				if (readTtsConfig().pauseInject === true) {
					// **暂停久了要自己说话**（2026-11-18）：
					// 她为了测白屏切到暂停，之后忘了切回来，于是「按钮全没了」，
					// 而页面上没有任何提示，只能靠回想。设置项藏得越深，这个坑越大。
					if (pauseSinceAt === 0) pauseSinceAt = Date.now();
					const pausedMin = (Date.now() - pauseSinceAt) / 60000;
					if (pausedMin >= 10 && Date.now() - pauseNotifiedAt > 30 * 60000) {
						pauseNotifiedAt = Date.now();
						showToast(tr("speech.pausedToast"));
					}
					for (const el of document.querySelectorAll(`[${TTS_MARK}], [${CODE_MARK}]`)) { el.removeAttribute(TTS_MARK); el.removeAttribute(CODE_MARK); }
					for (const b of document.querySelectorAll("[data-tts-btn]")) b.remove();
					return;
				}
				pauseSinceAt = 0;
				pauseNotifiedAt = 0;
			} catch { /* 读不到配置就别拦 */ }
			// **逐项 try/catch**（2026-11-17，白屏事故）：一个怪异的节点不该让整轮中断，
			// 更不该把异常冒到 setInterval 外面。
			const safe = (el) => { try { bindSpeakButton(el, "message"); } catch { /* 跳过这一个 */ } };
			// sweep 跑到这里说明「插入流程活着」——也报一次（内部有 2 分钟节流）。
			// 启动探针和这里**都要有**：只放这里会有「sweep 没跑就没数据」的盲区，
			// 只放启动处则会漏掉「一开始好、后来变坏」。
			try { reportStartupProbe("sweep"); } catch { /* 诊断不影响插入 */ }

			// **旧路已经删掉**（2026-11-17，白屏事故的真凶）。
			//
			// 原来这里还有一句：
			//     for (const el of document.querySelectorAll('[class*="_actions_"]')) safe(el);
			// 它**绕过了 findActionBars 的全部过滤**——`closest("pre")`、
			// 块组件类名、消息列表项检查，一个都没走。
			//
			// 她的调试导出里看得清清楚楚：
			//     bar 1  L0 _actions_1mqf1_43  ← 代码块的按钮组
			//            L3 md-code-block ...  ← 被插进去的就是这里
			// 19 个「操作栏」里有一批就是这么来的——代码块、命令行块的按钮组
			// 全都长这样。插一堆按钮进去，React 的渲染树迟早撑不住。
			let bars = [];
			try { bars = findActionBars(); } catch { bars = []; }
			for (const bar of bars) {
				try { bindSpeakButton(bar.el, bar.kind, bar.pre); } catch { /* 跳过这一个 */ }
			}
		}


		// ── 每轮结束后的自动朗读（2026-11-15 她要的）─────────────────────
		//
		// 「自动播放只发生在每轮结束后，且播放时只播放你的这一轮回复消息。」
		//
		// 难点是「这一轮结束了」怎么判断。dsh 的流式输出没有稳定的完成事件可挂，
		// 所以用**文本静止**来判断：跟踪最后一条带操作栏的消息，正文一变就重置计时，
		// **静止 1.2 秒**才算生成完。宁可晚 1.2 秒开口，也不要在句子中间插话。
		//
		// 只播**最后一条**：前面几条是过程，念一遍没有意义，而且会拖很久。
		let autoReadTimer = null;
		let autoReadLastText = "";
		let autoReadEnabled = false;
		let autoReadPlayedFor = "";   // 已经播过哪一段，避免重复

		function scheduleAutoRead() {
			if (!autoReadOn()) return;
			if (autoReadTimer !== null) window.clearTimeout(autoReadTimer);
			autoReadTimer = window.setTimeout(() => {
				autoReadTimer = null;
				tryAutoRead();
			}, 1200);
		}

		function tryAutoRead() {
			if (!autoReadOn()) return;
			// **自动朗读最短间隔 60 秒**（2026-11-17）：它原来会在播放结束后
			// 因为 DOM 变化再次触发，听起来就是「同一段念两遍」。
			if (Date.now() - lastSpokenAt < 60000) return;
			const bars = findActionBars();
			if (bars.length === 0) return;
			// 最后一条（页面上最新的回复）
			const lastBar = bars[bars.length - 1];
			const lastEl = lastBar.el;
			const text = messageTextOf(lastEl);
			if (text === "" || text === autoReadPlayedFor) return;
			// 正在播别的就**不打断**——她可能正在听上一轮
			if (ttsPlayingBtn !== null) return;
			const btn = [...lastEl.children].find((k) => k.tagName === "BUTTON"
				&& k.getAttribute("data-tts-speak") === "1");
			if (btn === void 0) return;
			autoReadPlayedFor = text;
			if (text.length > MAX_SPEAK_CHARS) return;
			void speakStreaming(closeSentence(text), btn, false);
		}

		/** 自动朗读开关存在同一份配置里（`autoRead` 字段）。 */
		function autoReadOn() {
			try {
				return readTtsConfig().autoRead === true;
			} catch {
				return false;
			}
		}

		function startAutoRead() {
			autoReadEnabled = autoReadOn();
			if (typeof MutationObserver === "undefined") return;
			let lastMutAt = 0;
			const obs = new MutationObserver(() => {
				// **节流 800ms**（2026-11-17，白屏事故）：流式输出时
				// characterData + subtree 会把每个字符的变化都推过来——
				// 那是几千次回调，每次都跑 findActionBars() 扫一遍所有 button。
				const now = Date.now();
				if (now - lastMutAt < 800) return;
				lastMutAt = now;
				if (!autoReadOn()) return;
				// 只看**最后一条**消息的文本有没有变，变了就重新计时
				const bars = findActionBars();
				if (bars.length === 0) return;
				const cur = messageTextOf(bars[bars.length - 1].el);
				if (cur === "" || cur === autoReadLastText) return;
				autoReadLastText = cur;
				scheduleAutoRead();
			});
			obs.observe(document.documentElement, { childList: true, subtree: true, characterData: true });
		}

		/**
		 * **启动探针**（2026-11-25 从 sweepSpeakButtons 里挪出来）。
		 *
		 * 原来它装在 sweep 里面——而如果 sweep 本身没跑（比如 watch 没装上），
		 * 探针就永远不会报，于是「按钮没插」和「探针没跑」是同一个现象。
		 * **探针不能装在被测对象内部。** 现在它由 startSpeakWatch 直接调用，
		 * 装上就报一次，之后每 2 分钟一次。
		 */
		function reportStartupProbe(tag) {
		// **sweep 诊断**（2026-11-25）：她报「新版里播放按钮消失了」，
		// 而 11-20 的导出里 pauseInject=false、actionBars=24——那时是好的。
			// 这里把「为什么没插」的三件事一次报上来，每 2 分钟最多一次：
			//   ① pauseInject 的真实值（读配置会不会失败）
			//   ② findActionBars 返回几条（定位失败？还是根本没人调用）
			//   ③ 页面上有几条已绑定的按钮（插了又被清掉？）
			// **不能只报「没插」**——那和「没跑到」分不开，而我已经在这上面栽过。
			try {
				if (Date.now() - (window.__ttsSweepProbeAt ?? 0) > 120000) {
					window.__ttsSweepProbeAt = Date.now();
					let barsSeen = -1, cfgProbe = "?";
					try { cfgProbe = readTtsConfig().pauseInject === true ? "paused" : "normal"; } catch (e) { cfgProbe = "throw:" + String(e?.message ?? e).slice(0, 40); }
					try { barsSeen = findActionBars().length; } catch (e) { barsSeen = -2; }
					const bound = document.querySelectorAll(`[${TTS_MARK}], [${CODE_MARK}]`).length;
					const btns = document.querySelectorAll("[data-tts-btn]").length;
					void fetch(DEBUG_ROUTE, {
						method: "POST",
						headers: { "content-type": "application/json" },
						body: JSON.stringify({
							route: "sweep-probe",
							pauseInject: cfgProbe,
							barsSeen,
							boundNodes: bound,
							buttons: btns,
							watchInstalled: window.__ttsWatchInstalled === true,
						}),
					}).catch(() => {});
				}
			} catch { /* 诊断失败不影响插入 */ }
		}

		function startSpeakWatch() {
			if (typeof document === "undefined") return;
			// **只挂一次**（2026-11-17，白屏事故的根因）。
			//
			// 这个插件的 client 是热重载的（`patchReload: live`）。原来每重载一次
			// 就新挂一个 setInterval + 一个 MutationObserver，**旧的不撤**——
			// 它们在后台累积：N 个定时器每 800ms 各扫一遍所有 button，
			// N 个观察器监听整棵 document。越跑越卡，最后整页白屏。
			//
			// 所以她「没有任何操作」时页面也会白 —— 是后台的累积在压垮渲染。
			if (window.__ttsWatchInstalled === true) { installErrorCapture(); return; }
			window.__ttsWatchInstalled = true;
			installErrorCapture();
			// **探针在装上之后立刻报一次**——无论 sweep 之后跑不跑。
			try { reportStartupProbe("watch-installed"); } catch { /* 诊断不影响主路径 */ }

			if (typeof MutationObserver !== "undefined") {
				ttsObserver = new MutationObserver(() => {
					if (Date.now() - ttsSweepAt < 500) return;
					ttsSweepAt = Date.now();
					try { sweepSpeakButtons(); } catch { /* 别让观察器里的异常冒出去 */ }
				});
				ttsObserver.observe(document.documentElement, { childList: true, subtree: true });
			}
			// 800ms → 3000ms：这是个兜底扫描，不是实时功能
			window.__ttsSweepTimer = window.setInterval(() => {
				try { sweepSpeakButtons(); } catch { /* 同上 */ }
			}, 3000);
			try { sweepSpeakButtons(); } catch { /* 同上 */ }
			primeAudioContext();   // 提前建好 AudioContext，别等第一次点击时手忙脚乱
			startAutoRead();   // 每轮结束后的自动朗读（默认关，设置里开）
		}

		/** 回车键行为交换开关（localStorage 持久化，默认开启）。 */
		const ENTER_SWAP_STORE_KEY = "dsh-api-balance-enter-swap";
		function enterSwapEnabled() {
			if (typeof window === "undefined") return true;
			try {
				return window.localStorage.getItem(ENTER_SWAP_STORE_KEY) !== "off";
			} catch {
				return true;
			}
		}
		function setEnterSwapEnabled(enabled) {
			try {
				window.localStorage.setItem(ENTER_SWAP_STORE_KEY, enabled ? "on" : "off");
			} catch {
				// 存储不可用则本次会话生效
			}
		}
		/**
		 * 「关于」标签：版本信息、作者/许可/链接，以及隐藏的 Android 式
		 * 开发者入口（连续点击版本号 7 次）。配置/声明式可强制禁用。
		 */
		function AboutSettingsContent({
			t,
			debugInfo,
			devForcedDisabled,
			devUnlocked,
			onUnlockDev,
			onRefreshDebugInfo,
		}) {
			const [tapMessage, setTapMessage] = react.useState("");
			const tapsRef = react.useRef(0);
			const lastTapRef = react.useRef(0);
			const labelStyle = { fontSize: "11px", lineHeight: "16px", color: "var(--dsw-alias-label-secondary)", margin: 0 };
			const valueStyle = { fontSize: "12px", lineHeight: "18px", color: "var(--dsw-alias-label-primary)", overflowWrap: "anywhere" };
			const pillStyle = (active) => ({
				padding: "3px 12px",
				borderRadius: "999px",
				cursor: "pointer",
				border: "1px solid var(--dsw-alias-separator-primary, var(--dsw-alias-border-l2))",
				background: active ? "var(--dsw-alias-interactive-bg-hover)" : "transparent",
				color: active ? "var(--dsw-alias-label-primary)" : "var(--dsw-alias-label-secondary)",
				fontSize: "12px",
				lineHeight: "20px",
			});
			const info = debugInfo?.plugin ?? {};
			const cfg = debugInfo?.config ?? null;
			const version = typeof info.version === "string" && info.version !== "" ? info.version : "—";
			const tapVersion = () => {
				const now = Date.now();
				if (now - lastTapRef.current > 2000) tapsRef.current = 0;
				lastTapRef.current = now;
				tapsRef.current += 1;
				const count = tapsRef.current;
				if (count < 7) {
					if (count >= 3) {
						setTapMessage(devForcedDisabled ? t("about.devDisabled") : t("about.devTapProgress", { n: String(7 - count) }));
					} else {
						setTapMessage("");
					}
					return;
				}
				tapsRef.current = 0;
				if (devForcedDisabled) {
					setTapMessage(t("about.devDisabled"));
					showToast(t("about.devDisabled"));
					return;
				}
				if (devUnlocked) {
					setTapMessage(t("about.devAlready"));
					return;
				}
				setTapMessage(t("about.devUnlocked"));
				showToast(t("about.devUnlocked"));
				onUnlockDev();
			};
			const row = (key, labelKey, value) => react.createElement(
				"div",
				{ key, style: { display: "flex", gap: "8px", alignItems: "baseline" } },
				react.createElement("span", { style: { ...labelStyle, flex: "0 0 84px" } }, t(labelKey)),
				react.createElement("span", { style: { ...valueStyle, flex: "1 1 auto" } }, value),
			);
			const link = (value, text) => (typeof value === "string" && value !== ""
				? react.createElement(
						"a",
						{ href: value, target: "_blank", rel: "noreferrer noopener", style: { color: "var(--dsw-alias-brand-primary, #4c8dff)", overflowWrap: "anywhere" } },
						text ?? value,
					)
				: "—");
			const repoUrl = (info.repository ?? "").replace(/^git\+/u, "").replace(/\.git$/u, "");
			const repoText = repoUrl.replace(/^https?:\/\/github\.com\//u, "");
			const licenseLabel = typeof info.license === "string" && info.license !== "" && !/^SEE LICENSE/i.test(info.license)
				? info.license
				: "MITNC-1.1";
			const devStatus = devForcedDisabled
				? t("about.devForcedDisabled")
				: devUnlocked
					? t("about.devEnabled")
					: t("about.devAvailable");
			return react.createElement(
				"div",
				{ style: { padding: "10px 16px 0", display: "flex", flexDirection: "column", gap: "7px" } },
				react.createElement(
					"div",
					{ style: { display: "flex", alignItems: "center", justifyContent: "flex-end", gap: "8px" } },
					react.createElement(
						"button",
						{ type: "button", onClick: onRefreshDebugInfo, style: { ...pillStyle(false), padding: "1px 8px", fontSize: "11px" } },
						t("dev.refresh"),
					),
				),
				react.createElement(
					"div",
					{ style: { display: "flex", gap: "8px", alignItems: "center", flexWrap: "wrap" } },
					react.createElement("span", { style: { ...labelStyle, flex: "0 0 84px" } }, t("about.version")),
					react.createElement(
						"button",
						{
							type: "button",
							onClick: tapVersion,
							"aria-label": t("about.version"),
							style: { ...pillStyle(false), fontVariantNumeric: "tabular-nums", cursor: "pointer" },
						},
						version,
					),
				),
				row("author", "about.author", info.author ?? "狐莉和小爪"),
				row("repository", "about.repository", link(repoUrl, repoText)),
				row("license", "about.license", licenseLabel),
				row("engines", "about.engines", typeof info.enginesDsh === "string" && info.enginesDsh !== "" ? info.enginesDsh : "—"),
				row(
					"holidays",
					"about.holidaySource",
					link("https://github.com/NateScarlet/holiday-cn", "NateScarlet/holiday-cn"),
				),
				cfg !== null
					? row("config", "about.config", `${cfg.path ?? "—"}${cfg.error ? ` · ${t("about.configError")}` : ""}`)
					: null,
				row("dev", "about.developer", devStatus),
				tapMessage !== ""
					? react.createElement(
							"p",
							{
								style: {
									...labelStyle,
									marginTop: "2px",
									color: devForcedDisabled
										? "var(--dshAb-danger-text)"
										: "var(--dsw-alias-label-secondary)",
								},
							},
							tapMessage,
						)
					: null,
				react.createElement(
					"div",
					{ style: { marginTop: "6px", paddingTop: "8px", borderTop: "1px solid var(--dsw-alias-separator-primary, var(--dsw-alias-border-l2))" } },
					react.createElement("p", { style: { ...labelStyle, fontWeight: 600, marginBottom: "3px" } }, t("about.accessibilityTitle")),
					react.createElement(
						"p",
						{
							style: {
								fontSize: "11px",
								lineHeight: "16px",
								color: "var(--dsw-alias-label-secondary)",
								margin: 0,
								overflowWrap: "anywhere",
							},
						},
						t("about.accessibility"),
					),
				),
			);
		}

		/**
		 * 开发者菜单：内层两个子标签
		 *  - 排查：原来的「语音 → 排查」搬到这里（暂停注入探针 + 导出调试信息）；
		 *  - 界面：强制峰谷/有效失效/调试数字、界面调试信息与脱敏的浏览器登录扫描状态。
		 */
		function DeveloperSettingsContent({
			t,
			dev,
			onDevChange,
			onLockDev,
			onResetDevOptions,
			ttsCfg,
			onTtsChange,
			exportDebugInfo,
			debugInfo,
			onRefreshDebugInfo,
			uiDebug,
		}) {
			const [devTab, setDevTab] = react.useState("debug");
			const labelStyle = { fontSize: "11px", lineHeight: "16px", color: "var(--dsw-alias-label-secondary)", margin: 0 };
			const inputStyle = {
				width: "100%",
				boxSizing: "border-box",
				padding: "4px 7px",
				borderRadius: "6px",
				border: "1px solid var(--dsw-alias-separator-primary, var(--dsw-alias-border-l2))",
				background: "var(--dsw-alias-bg-layer-2, transparent)",
				color: "var(--dsw-alias-label-primary)",
				fontSize: "12px",
				lineHeight: "18px",
			};
			const pillStyle = (active) => ({
				padding: "3px 12px",
				borderRadius: "999px",
				cursor: "pointer",
				border: "1px solid var(--dsw-alias-separator-primary, var(--dsw-alias-border-l2))",
				background: active ? "var(--dsw-alias-interactive-bg-hover)" : "transparent",
				color: active ? "var(--dsw-alias-label-primary)" : "var(--dsw-alias-label-secondary)",
				fontSize: "12px",
				lineHeight: "20px",
			});
			const tabStyle = (active) => ({
				padding: "3px 14px",
				borderRadius: "999px",
				cursor: "pointer",
				border: "1px solid var(--dsw-alias-separator-primary, var(--dsw-alias-border-l2))",
				background: active ? "var(--dsw-alias-interactive-bg-hover)" : "transparent",
				color: active ? "var(--dsw-alias-label-primary)" : "var(--dsw-alias-label-secondary)",
				fontSize: "12px",
				lineHeight: "20px",
			});
			const choiceRow = (labelKey, current, options, onPick) => react.createElement(
				"div",
				{ style: { display: "flex", flexDirection: "column", gap: "4px" } },
				react.createElement("p", { style: labelStyle }, t(labelKey)),
				react.createElement(
					"div",
					{ style: { display: "flex", gap: "6px", flexWrap: "wrap" } },
					...options.map((option) => react.createElement(
						"button",
						{
							key: option.value,
							type: "button",
							"aria-pressed": current === option.value,
							onClick: () => onPick(option.value),
							style: pillStyle(current === option.value),
						},
						t(option.labelKey),
					)),
				),
			);
			const numberField = (labelKey, field, placeholder) => react.createElement(
				"label",
				{ style: { display: "flex", flexDirection: "column", gap: "3px", flex: "1 1 100px", minWidth: 0 } },
				react.createElement("span", { style: labelStyle }, t(labelKey)),
				react.createElement("input", {
					type: "text",
					inputMode: "decimal",
					value: dev[field],
					placeholder,
					onChange: (event) => onDevChange({ [field]: event.target.value }),
					style: inputStyle,
				}),
			);
			const report = debugInfo?.browserScan?.report ?? null;
			const scanLines = [];
			if (debugInfo?.browserScan !== null && typeof debugInfo?.browserScan === "object") {
				const scan = debugInfo.browserScan;
				scanLines.push(`${t("dev.scanEnabled")}: ${scan.enabled === true ? t("settings.on") : t("settings.off")}`);
				scanLines.push(`${t("dev.scanInterval")}: ${Math.round((scan.intervalMs ?? 0) / 60000)} min · maxChecks ${scan.maxChecks ?? "?"}`);
				scanLines.push(`${t("dev.scanToken")}: ${scan.tokenPresent === true ? t("dev.tokenPresent") : t("dev.tokenAbsent")} · ${t("dev.scanSource")}: ${scan.tokenSource ?? "—"}`);
				scanLines.push(`${t("dev.scanLast")}: ${scan.lastScanAt ? new Date(scan.lastScanAt).toLocaleString() : "—"}${scan.inFlight ? ` · ${t("dev.scanInFlight")}` : ""}`);
				if (report === null) {
					scanLines.push(`${t("dev.scanReport")}: —`);
				} else {
					scanLines.push(`${t("dev.scanReport")}: candidates ${report.candidates ?? 0} · checked ${report.checked ?? 0}/${report.maxChecks ?? "?"} · found ${report.found === true ? "yes" : "no"} · ${report.elapsedMs ?? 0} ms`);
					scanLines.push(`${t("dev.scanTiers")}: ${Array.isArray(report.tiers) ? report.tiers.join(" / ") : "—"} · profiles ${report.profiles ?? 0} · files ${report.files ?? 0} (ldb ${report.ldbFiles ?? 0}, log ${report.logFiles ?? 0})`);
					for (const root of Array.isArray(report.roots) ? report.roots : []) {
						scanLines.push(`  ${root.path} · ${root.readable ? "ok" : "unreadable"} · profiles ${root.profiles ?? 0} · files ${root.files ?? 0} · candidates ${root.candidates ?? 0}`);
					}
				}
			} else {
				scanLines.push(t("dev.scanNoData"));
			}
			return react.createElement(
				react.Fragment,
				null,
				react.createElement(
					"div",
					{ style: { display: "flex", alignItems: "center", gap: "8px", margin: "8px 16px 0", flexWrap: "wrap" } },
					react.createElement("span", { style: { ...labelStyle, fontWeight: 600 } }, t("dev.masterLabel")),
					react.createElement(
						"button",
						{
							type: "button",
							"aria-pressed": true,
							title: t("dev.masterHint"),
							onClick: () => {
								if (typeof onLockDev === "function") onLockDev();
							},
							style: pillStyle(true),
						},
						t("dev.masterOn"),
					),
				),
				react.createElement("p", { style: { ...labelStyle, margin: "4px 16px 0" } }, t("dev.masterHint")),
				react.createElement(
					"div",
					{
						role: "tablist",
						"aria-label": t("dev.tabsAria"),
						style: { display: "flex", gap: "6px", margin: "8px 16px 0" },
					},
					react.createElement(
						"button",
						{ type: "button", role: "tab", "aria-selected": devTab === "debug", onClick: () => setDevTab("debug"), style: tabStyle(devTab === "debug") },
						t("dev.tabDebug"),
					),
					react.createElement(
						"button",
						{ type: "button", role: "tab", "aria-selected": devTab === "ui", onClick: () => setDevTab("ui"), style: tabStyle(devTab === "ui") },
						t("dev.tabUi"),
					),
				),
				devTab === "debug"
					? react.createElement(
							"div",
							{ style: { margin: "10px 16px 0" } },
							react.createElement("p", { style: labelStyle }, t("voice.diagnosticsLabel")),
							react.createElement(
								"button",
								{
									type: "button",
									"aria-pressed": ttsCfg.pauseInject === true,
									onClick: () => onTtsChange({ ...ttsCfg, pauseInject: !(ttsCfg.pauseInject === true) }),
									style: {
										...pillStyle(ttsCfg.pauseInject === true),
										marginTop: "4px",
										...(ttsCfg.pauseInject === true
											? {
													borderColor: "var(--dshAb-danger-text)",
													color: "var(--dshAb-danger-text)",
												}
											: {}),
									},
								},
								ttsCfg.pauseInject === true ? t("voice.pausePaused") : t("voice.pauseNormal"),
							),
							react.createElement("p", { style: { ...labelStyle, marginTop: "4px" } }, t("voice.pauseHint")),
							react.createElement(
								"div",
								{ style: { marginTop: "14px", paddingTop: "10px", borderTop: "1px solid var(--dsw-alias-separator-primary, var(--dsw-alias-border-l2))" } },
								react.createElement("p", { style: labelStyle }, t("voice.diagnosticsToolsLabel")),
								react.createElement(
									"button",
									{ type: "button", onClick: () => exportDebugInfo(), style: { ...pillStyle(false), marginTop: "4px" } },
									t("voice.exportDebug"),
								),
								react.createElement("p", { style: { ...labelStyle, marginTop: "4px" } }, t("voice.exportDebugHint")),
							),
							react.createElement(
								"button",
								{ type: "button", onClick: onResetDevOptions, style: { ...pillStyle(false), marginTop: "12px" } },
								t("dev.reset"),
							),
						)
					: react.createElement(
							"div",
							{ style: { padding: "10px 16px 0", display: "flex", flexDirection: "column", gap: "10px" } },
							choiceRow("dev.forcePeakLabel", dev.forcePeak, [
								{ value: "auto", labelKey: "dev.stateAuto" },
								{ value: "on", labelKey: "dev.peakOn" },
								{ value: "off", labelKey: "dev.peakOff" },
							], (value) => onDevChange({ forcePeak: value })),
							react.createElement("p", { style: labelStyle }, t("dev.forcePeakHint")),
							choiceRow("dev.forceHolidayLabel", dev.forceHoliday ?? "auto", [
								{ value: "auto", labelKey: "dev.stateAuto" },
								{ value: "off", labelKey: "dev.holidayOff" },
								{ value: "new-year", labelKey: "dev.holidayNewYear" },
								{ value: "spring-festival", labelKey: "dev.holidaySpringFestival" },
								{ value: "qingming", labelKey: "dev.holidayQingming" },
								{ value: "labour-day", labelKey: "dev.holidayLabourDay" },
								{ value: "dragon-boat", labelKey: "dev.holidayDragonBoat" },
								{ value: "mid-autumn", labelKey: "dev.holidayMidAutumn" },
								{ value: "national-day", labelKey: "dev.holidayNationalDay" },
								{ value: "holiday-default", labelKey: "dev.holidayGeneric" },
							], (value) => onDevChange({ forceHoliday: value })),
							react.createElement("p", { style: labelStyle }, t("dev.forceHolidayHint")),
							choiceRow("dev.balanceLabel", dev.balanceState, [
								{ value: "auto", labelKey: "dev.stateAuto" },
								{ value: "valid", labelKey: "dev.stateValid" },
								{ value: "invalid", labelKey: "dev.stateInvalid" },
							], (value) => onDevChange({ balanceState: value })),
							react.createElement(
								"div",
								{ style: { display: "flex", gap: "6px", flexWrap: "wrap" } },
								numberField("dev.balanceTotal", "balanceTotal", "123.45"),
								numberField("dev.balanceGranted", "balanceGranted", "0.00"),
								numberField("dev.balanceToppedUp", "balanceToppedUp", "123.45"),
							),
							choiceRow("dev.usageLabel", dev.usageState, [
								{ value: "auto", labelKey: "dev.stateAuto" },
								{ value: "valid", labelKey: "dev.stateValid" },
								{ value: "invalid", labelKey: "dev.stateInvalid" },
							], (value) => onDevChange({ usageState: value })),
							react.createElement(
								"div",
								{ style: { display: "flex", gap: "6px", flexWrap: "wrap" } },
								numberField("dev.usageToday", "usageToday", "1.23"),
								numberField("dev.usageMonth", "usageMonth", "12.34"),
								numberField("dev.usageLast30", "usageLast30", "45.67"),
							),
							react.createElement("p", { style: labelStyle }, t("dev.numbersHint")),
							react.createElement(
								"button",
								{
									type: "button",
									"aria-pressed": dev.showUiDebug === true,
									onClick: () => onDevChange({ showUiDebug: !(dev.showUiDebug === true) }),
									style: { ...pillStyle(dev.showUiDebug === true), alignSelf: "flex-start" },
								},
								t("dev.showUiDebug"),
							),
							react.createElement("p", { style: labelStyle }, t("dev.showUiDebugHint")),
							react.createElement(
								"div",
								{ style: { display: "flex", alignItems: "center", gap: "8px" } },
								react.createElement("p", { style: { ...labelStyle, flex: "1 1 auto", fontWeight: 600 } }, t("dev.uiInfo")),
								react.createElement(
									"button",
									{ type: "button", onClick: onRefreshDebugInfo, style: { ...pillStyle(false), padding: "1px 8px", fontSize: "11px" } },
									t("dev.refresh"),
								),
							),
							react.createElement(
								"pre",
								{
									tabIndex: 0,
									role: "region",
									"aria-label": t("dev.uiInfo"),
									style: {
										margin: 0,
										padding: "6px 8px",
										borderRadius: "6px",
										border: "1px solid var(--dsw-alias-separator-primary, var(--dsw-alias-border-l2))",
										background: "var(--dsw-alias-bg-layer-2, rgba(127,127,127,0.06))",
										fontSize: "10px",
										lineHeight: "14px",
										whiteSpace: "pre-wrap",
										wordBreak: "break-word",
										maxHeight: "220px",
										overflow: "auto",
										color: "var(--dsw-alias-label-secondary)",
									},
								},
								JSON.stringify(uiDebug, null, 2),
							),
							react.createElement("p", { style: { ...labelStyle, fontWeight: 600, marginTop: "2px" } }, t("dev.loginScan")),
							react.createElement(
								"pre",
								{
									tabIndex: 0,
									role: "region",
									"aria-label": t("dev.loginScan"),
									style: {
										margin: 0,
										padding: "6px 8px",
										borderRadius: "6px",
										border: "1px solid var(--dsw-alias-separator-primary, var(--dsw-alias-border-l2))",
										background: "var(--dsw-alias-bg-layer-2, rgba(127,127,127,0.06))",
										fontSize: "10px",
										lineHeight: "14px",
										whiteSpace: "pre-wrap",
										wordBreak: "break-word",
										maxHeight: "220px",
										overflow: "auto",
										color: "var(--dsw-alias-label-secondary)",
									},
								},
								scanLines.join("\n"),
							),
							react.createElement("p", { style: labelStyle }, t("dev.loginScanHint")),
						),
			);
		}
		/**
		 * 回车换行 + Shift+回车发送（DSH 默认为回车发送）。document 捕获
		 * 阶段拦截 composer（[data-composer-input="true"]）内的 Enter，
		 * 重派发一个 shiftKey 取反的 Enter——Lexical 据 event.shiftKey 决定
		 * 「换行 / 发送」，交换即交换 shiftKey。仅作用于会话输入框。
		 *
		 * 只认**可编辑**的 composer：同一个 data-composer-input 的 div 在
		 * 「还没选工作区」时是工作区菜单的键盘触发器（onWorkspaceKeyDown，回车
		 * 用于打开菜单，contenteditable="false"），换它的 shiftKey 没有意义。
		 * 判据取自 DOM 属性而非组件状态——它描述的正是「这个输入框此刻能不能打字」。
		 */
		let enterSwapInstalled = false;
		function enterSwapHandler(event) {
			if (enterSwapInstalled !== true || event.__dshAbSwap === true) return;
			if (event.key !== "Enter" || event.isComposing === true || event.keyCode === 229) return;
			const target = event.target;
			if (!(target instanceof Element)) return;
			const composer = target.closest('[data-composer-input="true"]');
			if (composer === null) return;
			// `contenteditable=""` 与 `"true"` 在规范里同义（都是可编辑），
			// 故两种写法都放行——将来上游换一种渲染方式也不会静默失效。
			if (composer.isContentEditable !== true && composer.getAttribute("contenteditable") !== "true") return;
			event.preventDefault();
			event.stopImmediatePropagation();
			const next = new KeyboardEvent("keydown", {
				key: "Enter",
				code: "Enter",
				bubbles: true,
				cancelable: true,
				shiftKey: !event.shiftKey,
			});
			next.__dshAbSwap = true;
			target.dispatchEvent(next);
		}
		function applyEnterSwap(enabled) {
			if (typeof document === "undefined") return;
			if (enabled) {
				if (!enterSwapInstalled) {
					enterSwapInstalled = true;
					document.addEventListener("keydown", enterSwapHandler, true);
				}
			} else if (enterSwapInstalled) {
				enterSwapInstalled = false;
				document.removeEventListener("keydown", enterSwapHandler, true);
			}
		}

		/**
		 * 菜单/面板材质。dsh 0.2.0 把 `--dsw-specific-menu` 的**语义**换了：
		 * 0.1.x 它是实色（`--dsw-alias-bg-layer-3`），0.2.0 起它是半透明的
		 * menu surface fill（浅色 `#f8f9fa94`、深色 `#43454a73`），原生面板
		 * 一律再配 `backdrop-filter: var(--dsw-menu-backdrop-filter)`
		 * （= blur(40px) saturate(150%)）才成形——实测原生 ContextMeter 面板
		 * （`JObwrW_panel`）正是这个组合。只沿用旧配方 = 面板真的透明，背后
		 * 的内容直接透出来。
		 *
		 * 两个新 token 都带 fallback：0.1.x 上没有它们（那边的 fill 本来就是
		 * 实色），所以两代都不会退化成透明。
		 */
		const menuSurfaceStyle = {
			background: "var(--dsw-specific-menu)",
			backdropFilter: "var(--dsw-menu-backdrop-filter, none)",
			WebkitBackdropFilter: "var(--dsw-menu-backdrop-filter, none)",
		};

		/** 面板/弹窗外框：原生 0.2.0 用 elevation 阴影（自带描边）代替实线边框。 */
		const elevatedShadow = "var(--dsw-elevation-prominent, var(--dsw-shadow-lv3))";

		/**
		 * 弹窗（模态对话框）材质。0.2.0 的原生对话框**不是** menu surface
		 * fill：实测设置面板（`VOzbGW_panel`）用不透明的
		 * `--dsw-alias-bg-layer-2` + elevation 阴影。两种材质别混用——
		 * 半透明 fill 只属于浮层（菜单/popover），用在对话框上就会透出背后的
		 * 会话内容。
		 */
		const dialogSurfaceStyle = {
			background: "var(--dsw-alias-bg-layer-2, var(--dsw-alias-bg-base))",
			boxShadow: elevatedShadow,
		};

		// ── 界面增强：右上「更多操作」菜单里的全屏开关 ──────────────
		//
		// 「切换全屏」为什么是**注入**而不是一个 slot 条目：
		//
		// `conversation.session.header.utilities` 是 list 槽位——每个注册项
		// 渲染自己的按钮，它给不了「往官方那个「…」下拉里追加一行」的能力。
		// 菜单的 rows 与开合状态都归 `@deepseek-ai/dsh-session-log-export`
		// 所有，0.2.1-alpha.2 的 slots 契约里没有 menu-item 贡献点，所以
		// 替换官方按钮（会丢掉下载/反馈）或另挂一个图标按钮（不是菜单项，
		// 手机上那排图标还会更挤）都是错的。
		//
		// 注入成立的三条契约（逐条读过 primitives 与该插件的实现，版本
		// dsh 0.2.1-alpha.2）：
		//  1. Menu 的键盘遍历是 `list.querySelectorAll("button:not(:disabled)")`
		//     ——实时查 DOM，因此注入行会被 ArrowUp/Down、Home/End 走到，
		//     Tab 选中与 Escape 关闭也都由官方实现接管。补一份键盘逻辑反而
		//     会双重处理，所以这里一行键盘代码都没有。
		//  2. 会话头部菜单是**就地**渲染（该 Menu 没开 portal），list 是
		//     anchor 的兄弟，从 utilities 容器里就能找到它；菜单关闭时整个
		//     list 随 React 卸载，注入行一起消失，不残留。
		//  3. 选中后**关菜单是 owner 的事**（Menu 的文档写明关闭由 owner
		//     决定），官方两行靠 onSelect 里的 setOpen(false)。我们点一次
		//     anchor——它的 onClick 就是 toggle——把开合交回 owner，并把
		//     焦点接住还给 trigger：菜单卸载后焦点不接会掉到 body，键盘
		//     用户会丢失位置（对屏幕阅读器尤其明显）。
		/**
		 * 右上「…」菜单里「切换全屏」那一行的开关（localStorage 持久化，
		 * 默认开启）。关掉后注入组件连 portal 都不渲染——菜单里那一行
		 * 直接不出现，而不是留一个点了没反应的项。
		 *
		 * 为什么自带事件而不是只靠 `storage`：`storage` 只在**其它**标签页
		 * 写 localStorage 时触发；本页设置里的开关要立刻作用于同一页的菜单
		 * 注入组件（同一个 React 树的两个槽位，互不感知），所以写完之后
		 * 自己派发一次。
		 */
		const FULLSCREEN_MENU_STORE_KEY = "dsh-api-balance-header-fullscreen";
		const FULLSCREEN_MENU_EVENT = "dsh-api-balance:header-fullscreen";
		function headerFullscreenEnabled() {
			if (typeof window === "undefined") return true;
			try {
				return window.localStorage.getItem(FULLSCREEN_MENU_STORE_KEY) !== "off";
			} catch {
				return true;
			}
		}
		function setHeaderFullscreenEnabled(enabled) {
			const next = enabled === true;
			try {
				window.localStorage.setItem(FULLSCREEN_MENU_STORE_KEY, next ? "on" : "off");
			} catch {
				// 存储不可用则本次会话生效
			}
			try {
				window.dispatchEvent(new CustomEvent(FULLSCREEN_MENU_EVENT, { detail: next }));
			} catch {
				// 极旧内核没有 CustomEvent：退化为「下次挂载时读到新值」
			}
		}

		/**
		 * 全屏侧栏抽屉的开关（localStorage + 事件，与上面的全屏菜单项同一
		 * 模式：设置里一改，同一页的抽屉立即跟随，不必等下次挂载）。
		 */
		const FS_RAIL_STORE_KEY = "dsh-api-balance-fullscreen-rail";
		const FS_RAIL_EVENT = "dsh-api-balance:fullscreen-rail";
		function fullscreenRailEnabled() {
			if (typeof window === "undefined") return true;
			try {
				return window.localStorage.getItem(FS_RAIL_STORE_KEY) !== "off";
			} catch {
				return true;
			}
		}
		function setFullscreenRailEnabled(enabled) {
			const next = enabled === true;
			try {
				window.localStorage.setItem(FS_RAIL_STORE_KEY, next ? "on" : "off");
			} catch {
				// 存储不可用则本次会话生效
			}
			try {
				window.dispatchEvent(new CustomEvent(FS_RAIL_EVENT, { detail: next }));
			} catch {
				// 极旧内核：下次挂载时读到新值
			}
		}

		/**
		 * 会话跳跃按钮的开关（localStorage + 事件，与全屏开关同一模式）。
		 */
		const JUMP_STORE_KEY = "dsh-api-balance-jump";
		const JUMP_EVENT = "dsh-api-balance:jump";
		function jumpEnabled() {
			if (typeof window === "undefined") return true;
			try {
				return window.localStorage.getItem(JUMP_STORE_KEY) !== "off";
			} catch {
				return true;
			}
		}
		function setJumpEnabled(enabled) {
			const next = enabled === true;
			try {
				window.localStorage.setItem(JUMP_STORE_KEY, next ? "on" : "off");
			} catch {
				// 存储不可用则本次会话生效
			}
			try {
				window.dispatchEvent(new CustomEvent(JUMP_EVENT, { detail: next }));
			} catch {
				// 极旧内核：下次挂载时读到新值
			}
		}

		/**
		 * 页面全屏能力检测。iOS Safari 的 documentElement 上没有
		 * requestFullscreen（它的全屏只给 <video>），此时不注入该项——
		 * 与其给一个点了没反应的行，不如不出现。
		 */
		function fullscreenSupported() {
			const root = typeof document === "undefined" ? null : document.documentElement;
			return root !== null && typeof root.requestFullscreen === "function";
		}

		/** 当前是否处于全屏（决定菜单项文案是「切换全屏」还是「退出全屏」）。 */
		function fullscreenActive() {
			return typeof document !== "undefined" && document.fullscreenElement !== null;
		}

		/**
		 * 切换页面全屏。
		 *
		 * requestFullscreen 只在**用户手势**里被接受，所以调用必须留在点击
		 * 处理器的同步路径上（不能 await 之后再调）。返回的 Promise 被拒绝
		 * （策略禁止、手势已过）时静默保持现状——下次点击再试，不弹错。
		 */
		function toggleFullscreen() {
			if (!fullscreenSupported()) return;
			try {
				if (fullscreenActive()) {
					const leaving = document.exitFullscreen();
					if (leaving !== undefined && typeof leaving.catch === "function") leaving.catch(() => {});
					return;
				}
				preFullscreenCollapsed = sidebarCollapsedNow(layoutFrame());
				const entering = document.documentElement.requestFullscreen();
				if (entering !== undefined && typeof entering.catch === "function") entering.catch(() => {});
			} catch {
				// 浏览器拒绝（策略 / 无手势）：保持原状
			}
		}

		/**
		 * 在会话头部 utilities 容器里认出官方「更多操作」菜单此刻的列表。
		 *
		 * 认 anchor 的判据（二选一，都不依赖界面语言之外的巧合）：
		 *  - `aria-busy`：session-log-export 的触发按钮恒设该属性（下载中
		 *    变 true）。这是它相对 open-in-app 等同样是 Menu 的 utilities
		 *    条目最稳定的区别——后者的按钮没有这个属性。
		 *  - `aria-label` 匹配 /更多|more/：官方字典只有 zh/en 两种
		 *    （「更多操作」/「More actions」），作为 aria-busy 未来被删掉
		 *    时的备选。
		 * 两条都不中就不注入：宁可不出现，也不往别的菜单里塞一项。
		 *
		 * 返回 `{ anchor, viewport }`：
		 *  - anchor —— 触发按钮，用来关菜单与还焦点；
		 *  - viewport —— 菜单里 items 的容器。MenuSurface 的第一个子元素是
		 *    `aria-hidden` 的材质层（`data-menu-material`），items 容器是
		 *    紧随其后、`role="presentation"` 的 `.viewport`——不能拿
		 *    `firstElementChild` 当落点。
		 */
		function findMoreActionsMenu(container) {
			for (const list of container.querySelectorAll('[role="menu"]')) {
				const root = list.parentElement;
				const anchor = root === null ? null : root.querySelector(':scope > button[aria-haspopup="menu"]');
				if (anchor === null) continue;
				const labelled = /更多|more|その他|もっと/i.test(anchor.getAttribute("aria-label") ?? "");
				if (!anchor.hasAttribute("aria-busy") && !labelled) continue;
				const viewport = list.querySelector(':scope > div[role="presentation"]');
				if (viewport === null) continue;
				return { anchor, viewport };
			}
			return null;
		}

		/**
		 * 选中后收起菜单并把焦点还给 trigger。
		 *
		 * 菜单是受控组件：开合在 owner 的 useState 里，只有 owner 的
		 * onSelect 会关它。注入行不在 owner 的 items 数组里，所以点一次
		 * anchor（它的 onClick 即 `setOpen(v => !v)`）——这一下顺带更新
		 * aria-expanded，菜单随 React 卸载。
		 *
		 * `click()` 不移动焦点；菜单卸载后 activeElement 会落到 body，
		 * 所以紧接着把焦点放回 anchor（preventScroll：不要把页面滚走）。
		 */
		function dismissMoreActionsMenu(anchor) {
			if (anchor === null) return;
			if (anchor.getAttribute("aria-expanded") === "true") anchor.click();
			anchor.focus({ preventScroll: true });
		}

		/**
		 * 探测点 + 菜单行注入。
		 *
		 * 为什么借一个隐藏 span 定位容器：utilities 槽的包裹层
		 * （`div[data-slot="conversation.session.header.utilities"]`）是
		 * `display: contents` 的匿名节点，槽位里没有稳定可查的元素标记；
		 * 我们自己的探测点就在容器内，`closest` 一步到位，且会话切换、
		 * 头部重挂时随组件一起搬走（不需要全局轮询）。
		 *
		 * 开合同步：菜单打开 → MutationObserver 看到 `[role="menu"]` 出现
		 * → state 记下 `{ anchor, viewport }` → portal 一行
		 * `MenuItemButton` 进官方菜单；菜单关闭 → list 卸载 → observer 把
		 * state 清回 null → portal 一并卸载。state 比较用 anchor/viewport
		 * 引用判等，避免我们自己的 DOM 变更反过来触发无限重渲染。
		 *
		 * 全屏状态经 `fullscreenchange` 订阅：从别的入口退出全屏（Esc）
		 * 后，菜单里的文案也要跟着从「退出全屏」变回「切换全屏」。
		 *
		 * 开关经本插件自己的事件订阅（`FULLSCREEN_MENU_EVENT`）：设置里
		 * 关掉后同一页的这个组件立即停止注入，不必等下次挂载。
		 */
		function FullscreenMenuProbe({ t, layout }) {
			// **0.2.3 起这条 DOM 注入不再启用**（2026-11-25）：菜单项改由
			// `ctx.contextMenus.register` 提供（见 apply 里 "fullscreen menu item"）。
			// 两条路同时活着会在同一个菜单里塞进两行「切换全屏」——
			// 而它们看起来一模一样，只有点了才知道哪个是哪个。
			// 旧路径保留在这里是为了 0.2.2（没有 contextMenus 服务时）还能回去，
			// 判据就是那个服务在不在。
			if (typeof ctx !== "undefined" && ctx?.contextMenus !== void 0) return null;
			const probeRef = react.useRef(null);
			const [menu, setMenu] = react.useState(null);
			const [active, setActive] = react.useState(fullscreenActive());
			const [enabled, setEnabled] = react.useState(headerFullscreenEnabled());
			// 侧栏抽屉开关（与菜单项开关彼此独立：可以只要全屏、不要抽屉）。
			const [railEnabled, setRailEnabled] = react.useState(fullscreenRailEnabled());

			react.useEffect(() => {
				if (typeof window === "undefined") return;
				const onToggle = (event) => setEnabled(event.detail === true);
				window.addEventListener(FULLSCREEN_MENU_EVENT, onToggle);
				const onRailToggle = (event) => setRailEnabled(event.detail === true);
				window.addEventListener(FS_RAIL_EVENT, onRailToggle);
				return () => {
					window.removeEventListener(FULLSCREEN_MENU_EVENT, onToggle);
					window.removeEventListener(FS_RAIL_EVENT, onRailToggle);
				};
			}, []);

			react.useEffect(() => {
				const probe = probeRef.current;
				if (probe === null || typeof MutationObserver === "undefined") return;
				const container = probe.closest('[data-slot="conversation.session.header.utilities"]');
				if (container === null) return;
				const sync = () => {
					const next = findMoreActionsMenu(container);
					setMenu((current) =>
						current !== null &&
						next !== null &&
						current.anchor === next.anchor &&
						current.viewport === next.viewport
							? current
							: next,
					);
				};
				const observer = new MutationObserver(sync);
				observer.observe(container, { childList: true, subtree: true });
				sync();
				return () => observer.disconnect();
			}, []);

			react.useEffect(() => {
				if (typeof document === "undefined") return;
				const sync = () => setActive(fullscreenActive());
				document.addEventListener("fullscreenchange", sync);
				sync();
				return () => document.removeEventListener("fullscreenchange", sync);
			}, []);

			const probe = react.createElement("span", {
				ref: probeRef,
				hidden: true,
				// hidden 之外再写一次 display：某些重置样式会覆盖 UA 的
				// [hidden] 规则，而这里一旦变成可见的空 span，它会占掉
				// utilities 行的一个 flex gap。
				style: { display: "none" },
				"data-api-balance-probe": "fullscreen",
			});
			// 抽屉不挂在这里：手机窄屏下会话头部的 utilities 槽位不渲染，把手会
			// 整个消失（headless 手机视口实测：全屏后 handle 为 null）。它挂在
			// 常驻的 shell.overlay 上，见 RailOverlay。
			if (menu === null) {
				return probe;
			}

			// **「导出调试信息」**（2026-11-17，她的建议）：和全屏那一项同一个菜单。
			//
			// 她手机上没有开发者工具，而 DOM 形状 / 控制台报错 / 插件状态只在
			// 运行时存在。这个菜单项的机制照搬全屏那行——官方菜单的 items 归
			// `dsh-session-log-export` 所有，没有贡献点，只能 portal 进去。
			const debugRow = reactDOM.createPortal(
				react.createElement(
					primitives.MenuItemButton,
					{
						icon: react.createElement(primitives.IconInfoCircleOutlineRegular ?? primitives.IconDownloadOutlineRegular, {}),
						onSelect: () => {
							exportDebugInfo();
							dismissMoreActionsMenu(menu.anchor);
						},
					},
					t("voice.exportDebug"),
				),
				menu.viewport,
			);

			if (!fullscreenSupported()) {
				return react.createElement(react.Fragment, null, probe, debugRow);
			}

			const row = enabled ? reactDOM.createPortal(
				react.createElement(
					primitives.MenuItemButton,
					{
						icon: react.createElement(primitives.IconFullscreenOutlineRegular, {}),
						onSelect: () => {
							toggleFullscreen();
							dismissMoreActionsMenu(menu.anchor);
						},
					},
					t(active ? "menu.exitFullscreen" : "menu.fullscreen"),
				),
				menu.viewport,
			) : null;
			return react.createElement(react.Fragment, null, probe, debugRow, row);
		}

		/**
		 * 进入全屏之前侧栏是不是展开的（还原的唯一判据）。
		 *
		 * 只能在切换动作发生前记：全屏之后视口宽度就变了，官方的折叠判定会走
		 * 窄屏分支，届时的状态已经代表不了「进来之前」。记录写在我们自己的
		 * 菜单项里；F11 之类的浏览器全屏留 null，不插手。
		 */
		let preFullscreenCollapsed = null;

		/** 会话滚动容器（官方 ChatView 的滚动区）。 */
		function chatScroller() {
			if (typeof document === "undefined") return null;
			return document.querySelector('[class*="scrollBody"]');
		}

		/** 用户发出的消息行，按文档顺序。 */
		function userRows() {
			if (typeof document === "undefined") return [];
			// 2026-12-28：除了用户消息，交互式提问结果（[data-question-reply]）与
			// 收到执行请求/继续执行目标等触发节点（[data-turn-trigger]）也当作跳转目标。
			return [...document.querySelectorAll('[class*="userRow"], [data-question-reply], [data-turn-trigger]')];
		}

		/** 官方的「加载更早」按钮：它可用就说明上面还有没挂上来的历史。 */
		function olderButton() {
			if (typeof document === "undefined") return null;
			const button = document.querySelector('[class*="older"] button');
			if (button === null || button.disabled === true) return null;
			return button;
		}

		/** 平滑滚动落定后才判「滚不动」：浏览器按距离定动画时长，中途 drift 大是正常的。 */
		const JUMP_SETTLE_MS = 700;
		/** DSH 跟随尾部的阈值是 25px；从离底 32px 内向上跳时先瞬移出这个区（64px）。 */
		const FOLLOW_NEAR_FLOOR_PX = 32;
		const FOLLOW_ESCAPE_PX = 64;

		/**
		 * 把某一行的顶边对齐到滚动区顶边（留 8px 呼吸），平滑滚过去。
		 *
		 * 2026-12-28：以前只有「没有下一条 → 回到底部」用 smooth，其余定位（上一条 /
		 * 下一条 / 自动加载后的重试）是瞬时写入——狐莉要求所有定位都有移动动画。
		 * 现在与「到底部」走同一条路：`scrollTo({ behavior: "smooth" })`。瞬时写
		 * scrollTop 会被虚拟列表按上一帧的 scrollOffset 改回去，连续多帧的平滑滚动
		 * 才会被它跟着走。系统要求减少动态效果时回退到原瞬时写入。
		 *
		 * 返回是否已发起滚动（瞬时写入时读回是否为真的动了）。
		 */
		function jumpToRow(scroller, row, isCurrent) {
			if (typeof isCurrent === "function" && !isCurrent()) return true;
			const drift = row.getBoundingClientRect().top - scroller.getBoundingClientRect().top - 8;
			if (Math.abs(drift) <= 2) return true;
			const before = scroller.scrollTop;
			const reduced = typeof prefersReducedMotion === "function" && prefersReducedMotion();
			if (!reduced && typeof scroller.scrollTo === "function") {
				const goal = Math.max(0, Math.round(before + drift));
				// 2026-12-28 第二处：DSH 的「跟随尾部」（ScrollFollow）在距底 ≤25px 时仍算
				// following；从近底部向上平滑滚的头几帧还在阈值内，500ms 的采样会把状态
				// 判回 following，之后任何 resize / followTail 就把画面拉回底部
				// （狐莉实测：近底部点左键反而回到底；更高的位置正常）。
				// 先把位置瞬时挪出底部区（64px）再平滑到目标；目标就在 64px 内时直接到位。
				if (goal < before) {
					const floor = Math.max(0, scroller.scrollHeight - scroller.clientHeight);
					const gap = floor - before;
					if (gap >= 0 && gap <= FOLLOW_NEAR_FLOOR_PX) {
						if (before - goal <= FOLLOW_ESCAPE_PX) {
							scroller.scrollTop = goal;
							return true;
						}
						scroller.scrollTop = before - FOLLOW_ESCAPE_PX;
					}
				}
				scroller.scrollTo({ top: goal, behavior: "smooth" });
				return true;
			}
			const apply = () => {
				if (typeof isCurrent === "function" && !isCurrent()) return true;
				const drift = row.getBoundingClientRect().top - scroller.getBoundingClientRect().top - 8;
				if (Math.abs(drift) <= 2) return true;
				const before = scroller.scrollTop;
				scroller.scrollTop = Math.max(0, Math.round(before + drift));
				// 写完读回：被改回说明这一层滚不动，别再来一轮。
				return Math.abs(scroller.scrollTop - before) > 1;
			};
			if (typeof row.scrollIntoView === "function") row.scrollIntoView({ block: "start", inline: "nearest" });
			const moved = apply();
			if (moved === false) return false;
			if (typeof window.requestAnimationFrame === "function") window.requestAnimationFrame(apply);
			return true;
		}

		/**
		 * 会话里的「上一条 / 下一条提问」跳跃按钮。
		 *
		 * 官方那颗圆钮只做「回到底部」，而且「不跟随尾部」时一直挂着。这里换成两颗：
		 * 向上滚到当前视口上方最近的一条用户消息，向下滚到下方最近的一条；没有下一条
		 * 时退回「滚到底部」。滚动时淡入，静置 900ms 淡出。
		 */
		function TurnJumper({ t }) {
			const [visible, setVisible] = react.useState(false);
			/** 刚挂载的一小段里先亮着，免得进会话时「没有滚动事件 → 一直不出现」。 */
			const [booting, setBooting] = react.useState(true);
			const [ready, setReady] = react.useState(() => chatScroller() !== null);
			const [enabled, setEnabled] = react.useState(() => jumpEnabled());
			react.useEffect(() => {
				const timer = window.setTimeout(() => setBooting(false), 4000);
				return () => window.clearTimeout(timer);
			}, []);
			react.useEffect(() => {
				const sync = () => setEnabled(jumpEnabled());
				window.addEventListener(JUMP_EVENT, sync);
				return () => window.removeEventListener(JUMP_EVENT, sync);
			}, []);
			/** 视口上方还有没有可跳的提问。 */
			const [ascend, setAscend] = react.useState(true);
			/** 上方还有没有没加载的历史（官方「加载更早」可点）。 */
			const [loadable, setLoadable] = react.useState(false);
			const hideRef = react.useRef(0);
			/** 已经主动亮过一次（每次进入会话只亮一次，不打扰）。 */
			const shownRef = react.useRef(false);
			/** 跳转令牌：连点时只认最后一次。 */
			const jumpRef = react.useRef(0);
			/** 最近一次 scroll 事件的时刻：判「滚不动」要等滚动静下来（2026-12-28）。 */
			const lastScrollAtRef = react.useRef(0);
			/** 加载中：连点不该把好几批历史一起拉下来。 */
			const busyRef = react.useRef(false);
			/** 这一层滚不动（写入被锚定改回）时置位，按钮暂时禁用。 */
			const [stuck, setStuck] = react.useState(false);
			/** 底部偏移（px）：按钮组悬在目标条/待发送队列等底部 dock 的上沿之上，不置顶也不挡它们。 */
			const [anchorBottom, setAnchorBottom] = react.useState(null);

			/** 每次滚动顺便刷新两件事：上面还有没有可跳的行、有没有没加载的历史。 */
			const refresh = () => {
				const scroller = chatScroller();
				if (scroller === null) return;
				const top = scroller.getBoundingClientRect().top;
				setAscend(userRows().some((row) => row.getBoundingClientRect().top - top < -8));
				setLoadable(olderButton() !== null);
				// 用户自己滚动过，说明还有救：解除禁用。
				setStuck(false);
			};

			const reveal = () => {
				refresh();
				setVisible(true);
				window.clearTimeout(hideRef.current);
				// 停手后停留 2.5s 再淡出：0.9s 太急，滚动时手指一停就消失，反而看不见了。
				hideRef.current = window.setTimeout(() => setVisible(false), 2500);
			};

			react.useEffect(() => {
				const onScroll = () => {
					lastScrollAtRef.current = Date.now();
					reveal();
				};
				// 在 document 上以捕获阶段监听：scroll 不冒泡，而真正滚动的元素未必是
				// 我们认准的那个 scrollBody（实测：手指滚动它收不到，于是按钮永不点亮）。
			// 捕获阶段能拿到任意后代的 scroll，换容器也不必重新绑定。
				document.addEventListener("scroll", onScroll, { passive: true, capture: true });
				if (chatScroller() !== null && !shownRef.current) {
					shownRef.current = true;
					reveal();
				}
				// 会话切换时滚动容器会被换掉：轮询盯住它（代价只有一次 querySelector）。
				// 必须无条件刷新 ready：bind 在「仍然是 null」时直接 return，
				// 首屏没挂上滚动容器就永远等不到 ready（实测：要切一次会话才出现）。
				const timer = window.setInterval(() => {
					const next = chatScroller();
					setReady(next !== null);
					// 底部 dock 栈：`[data-composer-seat]`（DSH 0.4）包住输入区 + 它上方的
					// 所有 dock 卡（goal bar、待发送队列、时间线任务树 `.timeline-dock`、
					// todo 面板…）。取它的上沿，按钮就悬在整叠卡片之上，不会只避开其中两
					// 种、却叠在时间线任务树（「Linghu 全套组件产品… 100.00%」那条）上
					// （2026-12-29 她报的）。
					// 旧的两个选择器保留：seat 不在时（更老的 DSH）仍按它们算。
					let dockTop = null;
					const seat = document.querySelector("[data-composer-seat]");
					if (seat !== null) {
						const r = seat.getBoundingClientRect();
						if (r.height > 0 && r.width > 0) dockTop = r.top;
					}
					for (const sel of ["[data-goal-bar]", "[data-queue-dock]", ".timeline-dock"]) {
						if (dockTop !== null) break;
						for (const el of document.querySelectorAll(sel)) {
							const r = el.getBoundingClientRect();
							if (r.height === 0 || r.width === 0) continue;
							if (dockTop === null || r.top < dockTop) dockTop = r.top;
						}
					}
					const bottom = dockTop === null ? null : Math.max(16, Math.round(window.innerHeight - dockTop + 8));
					setAnchorBottom((prev) => (prev === bottom ? prev : bottom));
					// 刚进会话时页面通常没有滚动事件，按钮就一直不亮——狐莉看到的
					// 「刷新后要切一次会话才出现」就是这个。这里主动亮一次，2.5s 后自己淡出。
					if (next !== null && !shownRef.current) {
						shownRef.current = true;
						reveal();
					}
				}, 500);
				return () => {
					window.clearInterval(timer);
					window.clearTimeout(hideRef.current);
					document.removeEventListener("scroll", onScroll, { capture: true });
				};
			}, []);

			const step = (direction, attempt = 0) => {
				const scroller = chatScroller();
				if (scroller === null) return;
				// 上一批历史还在路上：这次点击不叠加。
				if (busyRef.current) return;
				// 用「相对视口顶边」判断，而不是 scrollTop 差值：虚拟列表会把没渲染的
				// 行从 DOM 里摘掉，scrollTop 与行位置的对应关系在动画中也会漂。
				const scrollerTop = scroller.getBoundingClientRect().top;
				const rows = userRows();
				let target = null;
				if (direction > 0) {
					for (const row of rows) {
						if (row.getBoundingClientRect().top - scrollerTop > 8) {
							target = row;
							break;
						}
					}
				} else {
					for (const row of rows) {
						if (row.getBoundingClientRect().top - scrollerTop < -8) target = row;
					}
				}
				if (target === null && direction < 0 && attempt < 1) {
					// 上面没有可跳的提问、却还有没加载的历史：替她点一下官方的「加载更早」，
					// 等那一批挂上来再跳一次（只自动加载一层，避免连点把整段历史都拉下来）。
					const loader = olderButton();
					if (loader !== null) {
						busyRef.current = true;
						loader.click();
						window.setTimeout(() => {
							busyRef.current = false;
							step(-1, attempt + 1);
						}, 900);
						reveal();
						return;
					}
				}
				if (target === null) {
					// 没有下一条：退化成「回到底部」。直接写 scrollTop 会被虚拟列表改回，
					// 所以滚到官方的尾部占位元素上。
					if (direction > 0) {
						// 没有下一条：平滑滚到底部。瞬时写 scrollTop 会被虚拟列表按上一帧的
						// scrollOffset 改回去，连续多帧的平滑滚动才会被它跟着走。
						scroller.scrollTo({ top: scroller.scrollHeight, behavior: "smooth" });
					}
				} else {
					const token = jumpRef.current + 1;
					jumpRef.current = token;
					const moved = jumpToRow(scroller, target, () => jumpRef.current === token);
					// 滚不动就明确停住：按钮变灰，等用户自己滚一下再恢复。
					if (moved === false) setStuck(true);
					// 滚动是异步的（smooth 的时长由距离决定）：不在固定时刻判卡住——那会把
					// 一次还没滚完的长距离跳转误判成「滚不动」，按钮灰掉之后再按就没反应
					// （2026-12-28：狐莉在最底部按「左键 / 上一条」踩到）。改为等 scroll
					// 静下来再量：滚动期间不断续期，最多等 5 秒；真没动过则马上判。
					const startedAt = Date.now();
					const checkSettled = () => {
						if (jumpRef.current !== token) return;
						const now = Date.now();
						if (now - lastScrollAtRef.current < 160 && now - startedAt < 5000) {
							window.setTimeout(checkSettled, 160);
							return;
						}
						const drift = target.getBoundingClientRect().top - scroller.getBoundingClientRect().top - 8;
						if (Math.abs(drift) > 40) setStuck(true);
					};
					window.setTimeout(checkSettled, JUMP_SETTLE_MS);
				}
				reveal();
			};

			if (!ready || !enabled) return null;
			// 上方还有没加载的历史时，上箭头换成双箭头（两个 V），点击会先把那一批拉下来。
			const loadMode = loadable && !ascend;
			const arrow = (up, double) => react.createElement("svg", {
				width: 16, height: 16, viewBox: "0 0 16 16", "aria-hidden": "true", fill: "none",
				stroke: "currentColor", strokeWidth: 1.6, strokeLinecap: "round", strokeLinejoin: "round",
			}, react.createElement("path", {
				d: double ? "M4 9l4-4 4 4M4 14l4-4 4 4" : up ? "M8 13V3M8 3 4 7M8 3l4 4" : "M8 3v10M8 13l-4-4M8 13l4-4",
			}));

			return reactDOM.createPortal(
				react.createElement("div", {
					className: "dshAbJumper",
					"data-api-balance": "jumper",
					"data-visible": visible || booting ? "" : undefined,
					...(anchorBottom === null ? {} : { style: { bottom: `${anchorBottom}px` } }),
				},
					react.createElement("button", {
						type: "button",
						"aria-label": t(stuck ? "jump.stuck" : loadMode ? "jump.loadEarlier" : "jump.prev"),
						title: t(stuck ? "jump.stuck" : loadMode ? "jump.loadEarlier" : "jump.prev"),
						"data-api-balance-mode": stuck ? "stuck" : loadMode ? "load" : "jump",
						disabled: stuck,
						onClick: () => step(-1),
					}, arrow(true, loadMode)),
					react.createElement("button", {
						type: "button",
						"aria-label": t("jump.next"),
						title: t("jump.next"),
						onClick: () => step(1),
					}, arrow(false)),
				),
				document.body,
			);
		}
		/**
		 * 全屏抽屉的挂载点：常驻在 `shell.overlay` 上。
		 *
		 * 之前挂在 `conversation.session.header.utilities`——手机窄屏下这个槽位
		 * 根本不渲染，把手就整个消失（headless 手机视口实测：全屏后没有任何
		 * handle）。shell.overlay 是 AppFrame 的常驻槽位，和当前在哪个页面无关。
		 */
		function RailOverlay({ t, layout }) {
			const [active, setActive] = react.useState(() => fullscreenActive());
			const [enabled, setEnabled] = react.useState(() => fullscreenRailEnabled());
			react.useEffect(() => {
				const sync = () => {
					setActive(fullscreenActive());
					setEnabled(fullscreenRailEnabled());
				};
				document.addEventListener("fullscreenchange", sync);
				window.addEventListener(FS_RAIL_EVENT, sync);
				sync();
				return () => {
					document.removeEventListener("fullscreenchange", sync);
					window.removeEventListener(FS_RAIL_EVENT, sync);
				};
			}, []);
			// 收起图标条不再是全屏专属：任何状态下都能收起 / 拉出，
			// 全屏只是「进入时自动收起」的那一半。
			if (!enabled || !fullscreenSupported() || !layout) return null;
			return react.createElement(RailDrawer, { t, layout, fullscreen: active });
		}
		/**
		 * 官方布局 frame。
		 *
		 * 不能用 `[data-sidebar-collapsed]` 定位：那个属性只在**折叠时**存在，
		 * 展开时连句柄都没有，状态一错就再也找不回来。官方 AppFrame 的稳定
		 * 特征是「唯一一个带内联三列 `grid-template-columns` 的元素」——它每
		 * 一帧都按算出来的列写下这条内联样式。
		 */
		function layoutFrame() {
			if (typeof document === "undefined") return null;
			// **三种形态都要认**：
			//   - 侧栏展开：三列 `280px minmax(0px, 1fr) minmax(0px, 0px)`
			//   - 折成图标条：三列 `56px minmax(0px, 1fr) minmax(0px, 0px)`
			//   - **窄屏（手机）**：AppFrame 只剩单列 `56px`，内容列在别的容器里
			//
			// 2026-11-07 实测（390 CSS 宽 + isMobile + hasTouch）：移动端那格是
			// `56px`，**连 `minmax` 都没有**，所以下面那条 `indexOf("minmax(")`
			// 会把它整个跳过，退到内容容器 `_tabLayout`（`minmax(0px, 1fr)`）——
			// 把手 left 从 56 掉到 0、折叠状态永远读不到、压列也写在错元素上，
			// 左侧那 56px 就一直没人收。所以先按 class 认 AppFrame。
			let byClass = null;
			let byPx = null;
			let fallback = null;
			for (const node of document.querySelectorAll("div")) {
				const value = node.style && node.style.gridTemplateColumns;
				if (!value) continue;
				// AppFrame 的 class 以 `_frame` 结尾（`pI_x6G_frame`）；哈希随 dsh 版本变，
				// 只认后缀，不认前缀。
				const cls = typeof node.className === "string" ? node.className : "";
				if (byClass === null && /(^|\s)\S*_frame(\s|$)/.test(cls)) byClass = node;
				// 不能用 split(/\s+/) 数列数：minmax(400px, 1fr) 内部自带空格，
				// 三列会被拆成五段（第四版在第一轮实测里就栽在这里）。
				if (value.indexOf("minmax(") < 0) continue;
				// 带侧栏的三列布局（以 px 开头）
				if (byPx === null && /^\s*[0-9.]+px\s/.test(value)) byPx = node;
				// 备选：折叠后的单列（`inlineFirstPx` 对它返回 0，正好表示「已最小化」）
				if (fallback === null) fallback = node;
			}
			return byClass !== null ? byClass : byPx !== null ? byPx : fallback;
		}

		/** frame 内联列宽的第一列（像素）。 */
		function inlineFirstPx(frame) {
			if (frame === null) return 0;
			const match = /^\s*([0-9.]+)px/.exec(frame.style.getPropertyValue("grid-template-columns"));
			return match === null ? 0 : Math.round(parseFloat(match[1]));
		}

		/** frame 上的官方折叠标记。 */
		function sidebarCollapsedNow(frame) {
			return frame !== null && frame.hasAttribute("data-sidebar-collapsed");
		}

		/**
		 * 全屏侧栏抽屉（2026-10-21 第四版）。
		 *
		 * 第三版有两个机制性错误，症状是「点把手展开了侧栏，然后再也收不起来」：
		 *
		 * 1. 它读 `getComputedStyle().gridTemplateColumns` 当基数——折叠动画进行
		 *    中的 computed 是中间值，把中间值写回内联 `!important` 等于把动画钉死；
		 * 2. 它用 `removeProperty("grid-template-columns")` 收回覆盖——这条声明
		 *    是 React 管的，删掉之后 React 认为「值没变」不再写，列宽退回 auto。
		 *
		 * 这一版的铁律：**只读 React 写的内联样式，只写、不删**。
		 * 折叠时把第一列压成 `0px`（其余列原样），展开时把记下的官方值写回去。
		 * 状态一律以 frame 的 `data-sidebar-collapsed` 为准，由 MutationObserver
		 * 驱动——不再有 setTimeout 之后才读一次的过期判断。
		 */
		function RailDrawer({ t, layout, fullscreen }) {
			const [collapsed, setCollapsed] = react.useState(() => sidebarCollapsedNow(layoutFrame()));
			/**
			 * 全屏时是否把左侧那一条图标栏也藏起来（默认藏，图沉浸）。
			 *
			 * 这条把手管的是**图标条**，不是会话列表面板：藏的宽度是官方折叠态
			 * 的 56px，不是展开后的 280px。
			 */
			// 全屏时默认收起（沉浸）；非全屏时默认留着（不打扰）。
			const hideRef = react.useRef(fullscreen !== false);
			const [hidden, setHidden] = react.useState(fullscreen !== false);
			/** 把手贴在侧栏右边缘：收起时 0，露出图标条时 56。 */
			const [edge, setEdge] = react.useState(0);
			/** 官方把侧栏做成抽屉（第一列恒 0）时不渲染把手——那里没有「收起一条列」可做。 */
			const [standDown, setStandDown] = react.useState(false);

			// **直接盯列宽，不等 observer**（2026-11-06 修）。
			//
			// 原来的 `edge` 只在 `sync()` 里更新，而 `sync()` 由 MutationObserver 触发。
			// 实测（她的截图）：侧栏已经展开成 280px，把手却还贴在 x=0——
			// **observer 那一下没到达**，`edge` 就停在上一个值。
			//
			// 这不是理论风险：观察浏览器批量更新、触摸事件时序、以及 dsh 自己
			// 用 React 重渲染替换 style 的路径，都可能让 mutation 被合并或错过。
			//
			// 所以再加一条**不依赖因果链**的路：低频轮询第一列的实际像素宽，
			// 值变了才 setState（相同值不触发渲染，代价极小）。
			// 200ms 是「人眼察觉不到延迟」与「不做无谓工作」之间的折中。
			react.useEffect(() => {
				const id = window.setInterval(() => {
					const frame = layoutFrame();
					if (frame === null) return;
					const px = inlineFirstPx(frame);
					setEdge((prev) => (prev === px ? prev : px));
				}, 200);
				return () => window.clearInterval(id);
			}, []);
			/** 动画开关：只在插件自己改写列宽时短暂挂上，结束即摘。 */
			const animRef = react.useRef(0);
			const mineRef = react.useRef(false);
			const syncRef = react.useRef(() => {});

			react.useEffect(() => {
				let frame = null;
				let observer = null;
				/** 我们写进内联样式的列值（写后回读，避免序列化差异）。 */
				let applied = null;
				/** React 最后写下的列值：展开时用它把覆盖换回来。 */
				let reactValue = "";

				/**
				 * 在改写列宽前后挂一小段非线性缓动。
				 *
				 * 属性只活 360ms：官方本身在 `[data-animating]` / 拖拽时另有 transition
				 * 规则，挂着不走会让拖拽调宽变得黏手。动效偏好为「减少」时完全不挂。
				 */
				const animateColumns = (target) => {
					if (typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
					target.setAttribute("data-dsh-ab-rail-animating", "");
					window.clearTimeout(animRef.current);
					animRef.current = window.setTimeout(() => {
						target.removeAttribute("data-dsh-ab-rail-animating");
					}, 360);
				};

				const sync = (incoming) => {
					const next = incoming === undefined || incoming === null ? layoutFrame() : incoming;
					if (next === null) return;
					if (next !== frame) {
						if (observer !== null) observer.disconnect();
						frame = next;
						observer = new MutationObserver(() => {
							sync(frame);
						});
						observer.observe(frame, {
							attributes: true,
							attributeFilter: ["style", "data-sidebar-collapsed"],
						});
						applied = null;
						reactValue = "";
					}
					// 2026-11-07 实测（无插件基线对照）：移动端 AppFrame 的第一列**官方就是
					// `0px`**（`0px minmax(0px,1fr) minmax(0px,0px)`），侧栏是抽屉、由原生按钮
					// 开合。这条侧栏根本不是 grid 列，压列/写回无事可做——写回那一步会把它
					// 变成单列 `56px`，内容被挤到 334，左边留一条收不掉的洞。
					// 判据：`applied` 为空（不是我们压的）且第一列已经是 0 → 官方形态，闭嘴。
					// 桌面全屏自动收起时第一列是 56px（图标条），不会命中这条。
					if (applied === null && inlineFirstPx(frame) === 0) {
						setStandDown(true);
						return;
					}
					setStandDown(false);
					const folded = frame.hasAttribute("data-sidebar-collapsed");
					// 把手跟着第一列走，而不是钉在屏幕边缘。
					{
						const firstPx = inlineFirstPx(frame);
						setEdge((prev) => (prev === firstPx ? prev : firstPx));
					}
					setCollapsed(folded);
					// 只在「官方折叠态」才谈得上藏图标条；列表展开成 280px 时不压列。
					const wantHide = folded && hideRef.current === true;
					setHidden(wantHide);
					const inline = frame.style.getPropertyValue("grid-template-columns");
					const isOurs = applied !== null && inline === applied;
					if (!isOurs) reactValue = inline;
					if (!wantHide) {
						// 不该压列：React 通常已用自己的值替换了我们的 `!important`；万一它
						// 因为「值没变」没有重写，就由我们把列宽写回去。
						//
						// **不能写 `reactValue`**（2026-11-07 实测）：那个变量在
						// `if (!isOurs) reactValue = inline` 时被更新，而用户把侧栏展开成
						// 280px 的那一次，它就把 280 记成了「官方值」。之后从最小化恢复时
						// 写回去的自然是 280——**永远回不到窄条**。
						//
						// 折叠态（`folded`）的官方宽度是图标条的 56px，这是 dsh 的
						// CSS 常量（`sidebar=0` 且 `collapsed=true` 时渲染的值），
						// 与「上次看到过什么」无关。
						// 写回必须**保留列结构**：只把第一列换成折叠态的 56，后两列原样带走。
						// 只写 `"56px"` 会把三列写成单列——内容列直接掉出网格（770 宽实测
						// centerCol 714 → 585，而且之后点第三下只剩 `0px`）。
						// `reactValue` 若不可信（空或单列），退回 dsh 折叠态的三列常量。
						const restoreTo = folded
							? /^\s*[0-9.]+px\s/.test(reactValue)
								? reactValue.replace(/^\s*[0-9.]+px/, "56px")
								: "56px minmax(0px, 1fr) minmax(0px, 0px)"
							: reactValue;
						if (isOurs || (inlineFirstPx(frame) === 0 && restoreTo !== "")) {
							animateColumns(frame);
							frame.style.setProperty("grid-template-columns", restoreTo);
						}
						frame.style.removeProperty("--dsh-ab-gutter");
						applied = null;
						return;
					}
					if (isOurs) return;
					// 只把第一列换成 0px：正则替换首个像素值，其余列一个字都不碰。
					// 2026-11-07：`px` 后面**可以是结尾**——窄屏 AppFrame 就是单列 `56px`，
					// 原来要求「px 后有空白」会把这一整类挡在门外，那 56px 永远收不掉。
					if (!/^\s*[0-9.]+px(\s|$)/.test(inline)) return;
					animateColumns(frame);
					frame.style.setProperty("grid-template-columns", inline.replace(/^\s*[0-9.]+px/, "0px"), "important");
					// 让内容左右留白一样宽：量出内容列自己的左右留白，把差额补到左边。
					// 纵向滚动条占位、容器自带的内边距都会落进这笔差额里（headless 实测：
					// 压掉图标栏后内容左 10px、右 17px，差 7px）。
					const content = frame.querySelector('[class*="composerStack"]') ?? frame.querySelector('[class*="_centerCol"]');
					let gutter = Math.max(0, Math.round(window.innerWidth - document.documentElement.clientWidth));
					if (content !== null) {
						const rect = content.getBoundingClientRect();
						gutter = Math.max(0, Math.round(window.innerWidth - rect.right - rect.left));
					}
					frame.style.setProperty("--dsh-ab-gutter", `${Math.min(gutter, 32)}px`);
					applied = frame.style.getPropertyValue("grid-template-columns");
				};
				syncRef.current = () => {
					sync();
				};

				// 进入全屏：只折「还没折的」，并记下「这次是我折的」。
				const initial = layoutFrame();
				if (initial !== null && !initial.hasAttribute("data-sidebar-collapsed")) {
					try {
						layout.toggleSidebar();
						mineRef.current = true;
					} catch {
						mineRef.current = false;
					}
				}
				sync(initial);
				// 官方 store 到 React 提交还有一段路；这一次兜底只补状态，不读几何。
				const timer = window.setTimeout(() => {
					sync();
				}, 160);

				return () => {
					window.clearTimeout(timer);
					window.clearTimeout(animRef.current);
					if (frame !== null) frame.removeAttribute("data-dsh-ab-rail-animating");
					syncRef.current = () => {};
					if (observer !== null) observer.disconnect();
					observer = null;
					if (frame !== null && applied !== null) {
						// 只有「我们还压着列」（内联仍是自己写的值）才需要写回官方值：
						// 这时不能 removeProperty（那会把 React 的声明一起删掉，列宽退回
						// auto）。如果 React 已经用自己的新列替换了我们的声明（退出全屏
						// 时它会把侧栏展开回 280px），这里必须什么都不做——否则会把它
						// 刚写好的展开态又盖回折叠值（headless 实测踩过）。
						if (frame.style.getPropertyValue("grid-template-columns") === applied) {
							frame.style.setProperty("grid-template-columns", reactValue);
						}
					}
					applied = null;
					// 还原不放在这里：卸载时插件上下文已在拆，toggleSidebar 会失效。
					// 交给常驻的 fullscreenchange 监听（见 apply）。
					mineRef.current = false;
				};
			}, [layout]);

			/**
			 * 把手点击：只切换「那一条图标栏」的显隐。
			 *
			 * 官方折叠态（列宽 56px 的图标条）下，隐藏 ⟷ 露出；如果列表是完整
			 * 展开的（280px），先把它折回图标条再藏——把手从不把列表铺开。
			 */
			// 进出全屏时同步默认态：进去自动收起，出来把图标条还给用户。
			react.useEffect(() => {
				hideRef.current = fullscreen === true;
				syncRef.current();
			}, [fullscreen]);

			const onActivate = () => {
				const frame = layoutFrame();
				if (frame === null) return;
				// **回到 toggle**（2026-11-06 回滚 a4a76c1）。上一版把「把手=最小化」
				// 按字面实现成「已最小化时什么都不做」，结果她点了完全没反应——
				// 那是最糟的一种坏：**看起来能点，实际是空转**。
				//
				// 现在的语义（2d7eed0 验证可用）：
				//   - 展开态（280px）→ 先官方折叠，再压成 0
				//   - 折叠态（56px 图标条）→ 翻 hideRef，在 0 与 56 之间切换
				//   - 已经是 0px → 调 toggleSidebar() 把它推回来（手机上是唯一出口）
				const folded = frame.hasAttribute("data-sidebar-collapsed");
				// **判据顺序是关键**（2026-11-07 实测）：
				//   单列布局时 `data-sidebar-collapsed` 是 **false**，所以先看 `folded`
				//   会走进「展开」分支 → `toggleSidebar()` → `0 → 280`，
				//   直接跳过窄条。这正是她说的「只能展开对话列表」。
				//
				// 「是否已最小化」必须**先看列宽**：第一列 0（或根本没有 px 列）就是最小化。
				const firstPx = inlineFirstPx(frame);
				if (firstPx === 0) {
					// 已最小化 → 恢复窄条。**不调 toggleSidebar**：它只有 0/280 两态，
					// 调了就直接跳到对话列表。把 hideRef 置 false，让 sync 写回 56。
					hideRef.current = false;
				} else if (!folded) {
					hideRef.current = true;
					try {
						layout.toggleSidebar();
					} catch {
						return;
					}
				} else {
					hideRef.current = hideRef.current !== true;
				}
				// 官方重渲染后 observer 会自己同步；这里再补一次，防「值没变所以
				// 没触发重写」的边角。
				window.setTimeout(() => {
					syncRef.current();
				}, 160);
			};

			if (standDown) return null;

			return reactDOM.createPortal(
				react.createElement(
					"button",
					{
						type: "button",
						"aria-label": t(hidden ? "rail.open" : "rail.close"),
						"aria-expanded": !hidden,
						title: t(hidden ? "rail.open" : "rail.close"),
						"data-api-balance-handle": "rail",
						onClick: onActivate,
						style: {
							position: "fixed",
							// **贴元素边缘，不是屏幕边缘**（2026-11-06 按她的规格改）。
							// `edge` 读的是布局第一列的实际像素宽：侧栏 280px 时它在 280，
							// 窄条 56px 时在 56，最小化成 0 时它在 0——跟着侧栏走。
							//
							// 曾经加过 `Math.max(edge, 6)`（为了避开手机左边缘手势区），
							// 那是个妥协：它让把手在侧栏收起时浮在 6px 处，**违背了
							// 「贴元素边缘」这条**。现在把手只在**侧栏还有宽度**时才有
							// 意义（零宽时点击是空转，见 onActivate），所以贴边即可。
							left: `${edge}px`,
							top: "50%",
							transform: "translateY(-50%)",
							zIndex: 781,
							width: "16px",
							height: "96px",
							padding: 0,
							border: 0,
							borderRadius: "0 10px 10px 0",
							// 0.10 在深色底上几乎看不见（实测：手机 620 宽视口下她完全没注意到
							// 这个把手存在）。提到 0.18：仍属「不抢注意力」的层级，但不再隐形。
							background: "rgba(255, 255, 255, 0.18)",
							backdropFilter: "blur(6px)",
							WebkitBackdropFilter: "blur(6px)",
							color: "var(--dsw-alias-label-secondary)",
							cursor: "pointer",
							touchAction: "none",
							display: "flex",
							alignItems: "center",
							justifyContent: "center",
							fontSize: "12px",
							lineHeight: 1,
							userSelect: "none",
						},
					},
					react.createElement("span", { "aria-hidden": "true" }, hidden ? "›" : "‹"),
				),
				document.body,
			);
		}

		// ── 峰谷计费高峰时段 + 法定节假日全天低谷 + 移动端键盘守护 ──────
		/**
		 * DeepSeek 峰谷计费规则（北京时间 UTC+8）。现行官方定价页脚注：
		 * 「北京时间周一至周五（**不含中国法定节假日**）9:00–12:00、
		 * 14:00–18:00 为高峰时段；其余时段，包括周末及中国法定节假日
		 * 全天均为空闲时段。」
		 * → 先看今天是不是中国法定节假日（host 端从 NateScarlet/holiday-cn
		 * 拉来的表）：是 → 全天低谷；否则按工作日的两个时段。
		 *
		 * 三种状态：
		 *   peak    高峰（红）
		 *   holiday 法定节假日（晴空蓝；仍是低谷价，**不是第三档价格**）
		 *   offpeak 普通低谷（常规色）
		 */
		const HOLIDAY_STORE_KEY = "dsh-api-balance-holidays";
		/** "YYYY-MM-DD" → 节日名数组（只收 isOffDay 的日期，名字已去重）。 */
		let holidayMap = new Map();

		/** 把 host 端 api-balance/holidays 的 days 收进 Map（并去重名字）。 */
		function applyHolidayDays(days) {
			const next = new Map();
			for (const day of Array.isArray(days) ? days : []) {
				if (day === null || typeof day !== "object") continue;
				if (typeof day.date !== "string" || day.date.length !== 10 || day.isOffDay !== true) continue;
				const raw = Array.isArray(day.names) ? day.names : typeof day.name === "string" ? [day.name] : [];
				const names = raw.filter((name) => typeof name === "string" && name !== "");
				const prev = next.get(day.date) ?? [];
				next.set(day.date, [...new Set([...prev, ...names])]);
			}
			holidayMap = next;
		}

		/** 恢复上次拉到的节假日表（localStorage，离线时也能保持节假日状态）。 */
		function restoreHolidayDays() {
			if (typeof window === "undefined") return;
			try {
				const saved = JSON.parse(window.localStorage.getItem(HOLIDAY_STORE_KEY) ?? "null");
				if (saved !== null && Array.isArray(saved.days)) applyHolidayDays(saved.days);
			} catch {
				// 缓存不可用就当没拿到——判断退回普通峰谷
			}
		}

		function saveHolidayDays(days) {
			applyHolidayDays(days);
			if (typeof window === "undefined") return;
			try {
				window.localStorage.setItem(HOLIDAY_STORE_KEY, JSON.stringify({ days, savedAt: Date.now() }));
			} catch {
				// 存储不可用只影响下次冷启动
			}
		}

		restoreHolidayDays();

		/** 北京时间的日期键 YYYY-MM-DD（now 为绝对时刻，直接 +8h 读 UTC 字段）。 */
		function beijingDateKey(now = new Date()) {
			return new Date(now.getTime() + 480 * 60_000).toISOString().slice(0, 10);
		}

		/**
		 * 当前计费状态：`{ state: "peak" | "holiday" | "offpeak", names }`。
		 * names 是当天全部节日名（已去重）；非节假日为空数组。
		 */
		function billingState(now = new Date()) {
			const key = beijingDateKey(now);
			const names = holidayMap.get(key);
			if (names !== undefined) return { state: "holiday", names };
			const beijing = new Date(now.getTime() + 480 * 60_000);
			const day = beijing.getUTCDay();
			if (day === 0 || day === 6) return { state: "offpeak", names: [] };
			const minutes = beijing.getUTCHours() * 60 + beijing.getUTCMinutes();
			const peak = (minutes >= 540 && minutes < 720) || (minutes >= 840 && minutes < 1080);
			return { state: peak ? "peak" : "offpeak", names: [] };
		}

		/** 兼容旧调用：只在高峰返回 true（法定节假日不算高峰）。 */
		function isPeakPricing(now = new Date()) {
			return billingState(now).state === "peak";
		}

		/** 当天是不是中国法定节假日（全天低谷）。 */
		function isHolidayPricing(now = new Date()) {
			return billingState(now).state === "holiday";
		}

		/**
		 * 节日名的本地化显示。holiday-cn 给的是中文名（元旦/春节/…）；
		 * 常见节日的英文/日文名在这里映射，陌生的名字原样显示（不瞎翻）。
		 */
		const HOLIDAY_NAME_L10N = {
			元旦: { en: "New Year's Day", ja: "元日" },
			春节: { en: "Spring Festival", ja: "春節" },
			清明节: { en: "Qingming Festival", ja: "清明節" },
			劳动节: { en: "Labour Day", ja: "労働節" },
			端午节: { en: "Dragon Boat Festival", ja: "端午節" },
			中秋节: { en: "Mid-Autumn Festival", ja: "中秋節" },
			国庆节: { en: "National Day", ja: "国慶節" },
		};
		function holidayNameOf(name, lang) {
			const entry = HOLIDAY_NAME_L10N[name];
			if (entry === undefined) return name;
			if (lang.startsWith("en")) return entry.en;
			if (lang.startsWith("ja")) return entry.ja;
			return name;
		}
		/** 当天节日名拼成一句（去重、本地化）。 */
		function holidayDisplayNames(names, lang) {
			const unique = [...new Set((names ?? []).map((name) => holidayNameOf(name, lang)))];
			return unique.join(lang.startsWith("zh") ? "、" : ", ");
		}

		/**
		 * 节日主题色（GPT 设计师 2027-01-02）。7 套节日 + 通用 fallback，浅色/深色各一份。
		 * 每个主题：accent（环/进度条/主按钮）、text（徽章/链接/文字）、bg（徽章底）、
		 * border、track（环底轨/加载）、surface（面板底色）、hover、onAccent（主按钮文字）、
		 * chart1/chart8（图表 8 档端点，OKLab 插值）。
		 * 注意：春节用金、国庆用锦绣紫——**不用红**，免得和高峰计费的红色混淆。
		 */
		const HOLIDAY_THEMES = {
			"new-year": {
				light: { accent: "#003D68", text: "#0059AD", bg: "#E3F1FF", border: "#4C8EBF", track: "#4C8EBF", surface: "#F7FBFF", hover: "#EDF6FF", onAccent: "#FFFFFF", chart1: "#4C8EBF", chart8: "#002B4C" },
				dark: { accent: "#C2E5FF", text: "#8CC8FF", bg: "#193955", border: "#407DA9", track: "#407DA9", surface: "#1D232B", hover: "#253446", onAccent: "#101820", chart1: "#407DA9", chart8: "#E5F4FF" },
			},
			"spring-festival": {
				light: { accent: "#553600", text: "#805000", bg: "#FFF0CF", border: "#AA832B", track: "#AA832B", surface: "#FFFBF3", hover: "#FFF5E1", onAccent: "#FFFFFF", chart1: "#AA832B", chart8: "#3D2500" },
				dark: { accent: "#FFE39A", text: "#FFD176", bg: "#493717", border: "#957325", track: "#957325", surface: "#25221C", hover: "#393024", onAccent: "#211700", chart1: "#957325", chart8: "#FFF1C8" },
			},
			qingming: {
				light: { accent: "#20420F", text: "#356A24", bg: "#E7F5DF", border: "#649350", track: "#649350", surface: "#F8FCF5", hover: "#EFF8E9", onAccent: "#FFFFFF", chart1: "#649350", chart8: "#153009" },
				dark: { accent: "#D0F6B9", text: "#ABE392", bg: "#263E23", border: "#57854D", track: "#57854D", surface: "#1E251E", hover: "#2B3929", onAccent: "#12200D", chart1: "#57854D", chart8: "#E5FFD8" },
			},
			"labour-day": {
				light: { accent: "#4D227F", text: "#6D39AE", bg: "#F0E7FF", border: "#997AD1", track: "#997AD1", surface: "#FBF8FF", hover: "#F5EFFF", onAccent: "#FFFFFF", chart1: "#997AD1", chart8: "#34135D" },
				dark: { accent: "#EBD8FF", text: "#CDA9FF", bg: "#3D2A55", border: "#8867C0", track: "#8867C0", surface: "#24202C", hover: "#332A43", onAccent: "#1D102C", chart1: "#8867C0", chart8: "#F5EBFF" },
			},
			"dragon-boat": {
				light: { accent: "#00433D", text: "#00685E", bg: "#DCF5EF", border: "#16998F", track: "#16998F", surface: "#F4FCFA", hover: "#E7F8F4", onAccent: "#FFFFFF", chart1: "#16998F", chart8: "#002F2B" },
				dark: { accent: "#A9F8E9", text: "#74DFCD", bg: "#173E39", border: "#16877F", track: "#16877F", surface: "#1B2525", hover: "#243936", onAccent: "#08201C", chart1: "#16877F", chart8: "#D6FFF7" },
			},
			"mid-autumn": {
				light: { accent: "#2E3381", text: "#454DB1", bg: "#E8EBFF", border: "#7881D4", track: "#7881D4", surface: "#F8F9FF", hover: "#EFF1FF", onAccent: "#FFFFFF", chart1: "#7881D4", chart8: "#20235E" },
				dark: { accent: "#DDE2FF", text: "#AFB9FF", bg: "#2B3157", border: "#686FC0", track: "#686FC0", surface: "#20222D", hover: "#2D3148", onAccent: "#12162C", chart1: "#686FC0", chart8: "#EEF0FF" },
			},
			"national-day": {
				light: { accent: "#661951", text: "#922D77", bg: "#FBE5F4", border: "#BB739F", track: "#BB739F", surface: "#FFF8FC", hover: "#FDEEF8", onAccent: "#FFFFFF", chart1: "#BB739F", chart8: "#490D39" },
				dark: { accent: "#FFD9F3", text: "#F4A9DD", bg: "#48263F", border: "#A45F90", track: "#A45F90", surface: "#282029", hover: "#3B2938", onAccent: "#291020", chart1: "#A45F90", chart8: "#FFEBF9" },
			},
			"holiday-default": {
				light: { accent: "#243D53", text: "#3C607D", bg: "#E5F0F6", border: "#638DA2", track: "#638DA2", surface: "#F7FAFC", hover: "#EDF4F8", onAccent: "#FFFFFF", chart1: "#638DA2", chart8: "#172C3D" },
				dark: { accent: "#CFE7F7", text: "#A1C6DE", bg: "#263B49", border: "#527F96", track: "#527F96", surface: "#1E2429", hover: "#293740", onAccent: "#101B23", chart1: "#527F96", chart8: "#E8F6FF" },
			},
		};
		/** holiday-cn 的节日名 → 主题 id（未知节日名不会进来，主题走 fallback）。 */
		const HOLIDAY_THEME_OF_NAME = {
			元旦: "new-year",
			春节: "spring-festival",
			清明节: "qingming",
			劳动节: "labour-day",
			端午节: "dragon-boat",
			中秋节: "mid-autumn",
			国庆节: "national-day",
		};
		/** 同一天多个节日名时的主题优先级（固定顺序，不依赖数据返回顺序）。 */
		const HOLIDAY_THEME_PRIORITY = ["春节", "国庆节", "中秋节", "端午节", "清明节", "劳动节", "元旦"];
		/** 主题 id → 中文节日名（开发者「强制节假日」时拿来走同一套本地化显示；空串 = 通用）。 */
		const HOLIDAY_THEME_NAMES = {
			"new-year": "元旦",
			"spring-festival": "春节",
			qingming: "清明节",
			"labour-day": "劳动节",
			"dragon-boat": "端午节",
			"mid-autumn": "中秋节",
			"national-day": "国庆节",
			"holiday-default": "",
		};
		function holidayThemeOf(names) {
			for (const name of HOLIDAY_THEME_PRIORITY) {
				if (names.includes(name)) return HOLIDAY_THEME_OF_NAME[name];
			}
			return "holiday-default";
		}

		function hexRgb(hex) {
			const n = Number.parseInt(hex.slice(1), 16);
			return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
		}
		function rgbHex(rgb) {
			return "#" + rgb.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("").toUpperCase();
		}
		function mixHex(a, b, t) {
			const x = hexRgb(a);
			const y = hexRgb(b);
			return rgbHex([x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t]);
		}
		const srgbToLinear = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
		const linearToSrgb = (v) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);
		function rgbToOklab([r, g, b]) {
			const R = srgbToLinear(r / 255);
			const G = srgbToLinear(g / 255);
			const B = srgbToLinear(b / 255);
			const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B);
			const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B);
			const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
			return {
				L: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
				a: 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
				b: 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
			};
		}
		function oklabToRgb({ L, a, b }) {
			const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
			const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
			const s_ = L - 0.0894841775 * a - 1.291485548 * b;
			const l = l_ ** 3;
			const m = m_ ** 3;
			const s = s_ ** 3;
			const R = 4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s;
			const G = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s;
			const B = -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s;
			return [R, G, B].map((v) => 255 * linearToSrgb(Math.max(0, Math.min(1, v))));
		}
		/** chart1 → chart8 的 8 档（OKLab 插值，浅色由浅入深、深色由深入浅）。 */
		function holidayChartScale(from, to) {
			const a = rgbToOklab(hexRgb(from));
			const b = rgbToOklab(hexRgb(to));
			const out = [];
			for (let i = 0; i < 8; i += 1) {
				const t = i / 7;
				out.push(rgbHex(oklabToRgb({ L: a.L + (b.L - a.L) * t, a: a.a + (b.a - a.a) * t, b: a.b + (b.b - a.b) * t })));
			}
			return out;
		}
		/** 一套主题（浅色或深色）的 CSS 变量串。 */
		function holidayThemeVars(theme, mode) {
			const t = theme[mode];
			const light = mode === "light";
			const soft = mixHex(t.border, t.surface, light ? 0.7 : 0.62);
			const divider = mixHex(t.border, t.surface, light ? 0.82 : 0.76);
			const trackSoft = mixHex(t.track, t.surface, light ? 0.82 : 0.78);
			const charts = holidayChartScale(t.chart1, t.chart8)
				.map((c, i) => `--dshAb-holiday-chart-${i + 1}:${c};`)
				.join("");
			return (
				`--dshAb-holiday-accent:${t.accent};--dshAb-holiday-text:${t.text};--dshAb-holiday-bg:${t.bg};` +
				`--dshAb-holiday-border:${t.border};--dshAb-holiday-track:${t.track};--dshAb-holiday-surface:${t.surface};` +
				`--dshAb-holiday-hover:${t.hover};--dshAb-holiday-on-accent:${t.onAccent};` +
				`--dshAb-holiday-border-soft:${soft};--dshAb-holiday-divider:${divider};` +
				`--dshAb-holiday-track-soft:${trackSoft};${charts}`
			);
		}
		/**
		 * 节日主题 CSS：每套主题 [data-holiday-theme="<id>"]（挂在面板根与发送键旁的
		 * 用量环上，主题只在插件自己的 DOM 子树里生效），并把组件语义变量指向节日色。
		 * 注意：必须排在 .dshAbPanel 规则之后才会赢（同 specificity 后写胜）。
		 */
		function holidayThemeCss() {
			let out = "";
			for (const [id, theme] of Object.entries(HOLIDAY_THEMES)) {
				out += `[data-holiday-theme="${id}"]{${holidayThemeVars(theme, "light")}}`;
				out += `body[data-ds-dark-theme] [data-holiday-theme="${id}"]{${holidayThemeVars(theme, "dark")}}`;
			}
			const semantic =
				"--dshAb-primary-bg:var(--dshAb-holiday-accent);--dshAb-primary-text:var(--dshAb-holiday-on-accent);" +
				"--dsw-specific-menu:var(--dshAb-holiday-surface);--dsw-menu-backdrop-filter:none;" +
				"--dsw-alias-separator-primary:var(--dshAb-holiday-border-soft);--dsw-alias-border-l1:var(--dshAb-holiday-border-soft);" +
				"--dsw-alias-border-l2:var(--dshAb-holiday-border-soft);--dsw-alias-border-l3:var(--dshAb-holiday-border-soft);" +
				"--dsw-alias-interactive-bg-hover:var(--dshAb-holiday-hover);--dsw-alias-brand-primary:var(--dshAb-holiday-accent)";
			out += `[data-holiday-theme]{${semantic}}`;
			out += `body[data-ds-dark-theme] [data-holiday-theme]{${semantic}}`;
			return out;
		}
		/** 高峰时段图表的红色系配色——不同模型用不同红阶/色调，既整体
		 * 变红又保持模型可分。 */
		const PEAK_PALETTE = [
			"#d14343",
			"#c9372c",
			"#d6336c",
			"#be3e6b",
			"#d63b5e",
			"#cf5a1c",
			"#d2551a",
			"#c4670e",
		];
		/**
		 * 高峰时段的「圆环/进度条」取色：把常规色的色相转到红色域、保留
		 * 明度/饱和度差异，使多条进度段在峰时统一变红又仍能彼此区分。
		 * 传入的 color 为 CSS 变量时按占位红色处理。
		 */
		function peakShade(color, index) {
			if (typeof color !== "string" || color.indexOf("var(") === 0) {
				return PEAK_PALETTE[index % PEAK_PALETTE.length];
			}
			return PEAK_PALETTE[(index % PEAK_PALETTE.length)];
		}
		/**
		 * 法定节假日（全天低谷）图表的晴空蓝系配色：5 档蓝阶，浅色/深色主题
		 * 取不同色值（CSS 变量，见 --dshAb-holiday-chart-N）。
		 * 为什么不把「今天节假日」染成历史图表里的红：颜色述说**此刻**的
		 * 计费状态，历史柱子记的是当时的事实。
		 */
		const HOLIDAY_PALETTE = [
			"var(--dshAb-holiday-chart-1)",
			"var(--dshAb-holiday-chart-2)",
			"var(--dshAb-holiday-chart-3)",
			"var(--dshAb-holiday-chart-4)",
			"var(--dshAb-holiday-chart-5)",
			"var(--dshAb-holiday-chart-6)",
			"var(--dshAb-holiday-chart-7)",
			"var(--dshAb-holiday-chart-8)",
		];
		function holidayShade(_color, index) {
			return HOLIDAY_PALETTE[index % HOLIDAY_PALETTE.length];
		}

		/**
		 * 计费状态徽章（面板头部 / 图表头部共用）：
		 *  - peak    高峰：红底红字（现有样式）
		 *  - holiday 法定节假日：晴空蓝 + 日历图标 + 「节日名」
		 * label 为空时退回通用的「中国法定节假日」。
		 */
		function billingBadge(t, kind, label) {
			if (kind === "holiday") {
				const name = typeof label === "string" && label !== "" ? label : t("chart.holidayGeneric");
				return react.createElement(
					"span",
					{
						title: t("chart.holidayHint", { name }),
						style: {
							display: "inline-flex",
							alignItems: "center",
							gap: "4px",
							padding: "0 6px",
							borderRadius: "999px",
							background: "var(--dshAb-holiday-bg)",
							border: "1px solid var(--dshAb-holiday-border)",
							color: "var(--dshAb-holiday-text)",
							fontSize: "10px",
							lineHeight: "16px",
							whiteSpace: "nowrap",
							flex: "0 0 auto",
						},
					},
					react.createElement(
						"svg",
						{
							width: 12,
							height: 12,
							viewBox: "0 0 16 16",
							fill: "none",
							stroke: "currentColor",
							strokeWidth: 1.5,
							strokeLinecap: "round",
							"aria-hidden": true,
							style: { flex: "0 0 auto" },
						},
						react.createElement("rect", { x: 2, y: 3, width: 12, height: 11, rx: 2 }),
						react.createElement("path", { d: "M2 6.5h12" }),
						react.createElement("path", { d: "M5 1.5v3M11 1.5v3" }),
					),
					t("chart.holidayBadge", { name }),
				);
			}
			if (kind === "peak") {
				return react.createElement(
					"span",
					{
						title: t("chart.peakHint"),
						style: {
							padding: "0 6px",
							borderRadius: "999px",
							background: "rgba(229, 72, 77, 0.16)",
							color: "var(--dshAb-danger-text)",
							fontSize: "10px",
							lineHeight: "16px",
							whiteSpace: "nowrap",
							flex: "0 0 auto",
						},
					},
					t("chart.peakBadge"),
				);
			}
			return null;
		}

		/** 移动端会话切换不弹键盘开关（localStorage 持久化，默认开启）。 */
		const MOBILE_KB_STORE_KEY = "dsh-api-balance-mobile-kb";
		function mobileKbGuardEnabled() {
			if (typeof window === "undefined") return false;
			try {
				return window.localStorage.getItem(MOBILE_KB_STORE_KEY) !== "off";
			} catch {
				return true;
			}
		}
		function setMobileKbGuardEnabled(enabled) {
			try {
				window.localStorage.setItem(MOBILE_KB_STORE_KEY, enabled ? "on" : "off");
			} catch {
				// 存储不可用则本次会话生效
			}
		}
		/** 触屏判定放宽：coarse 主指针，或存在触点数 > 0（平板/混合设备）。 */
		function isTouchLike() {
			if (isTouchDevice()) return true;
			try {
				return typeof navigator !== "undefined" && typeof navigator.maxTouchPoints === "number" && navigator.maxTouchPoints > 0;
			} catch {
				return false;
			}
		}
		/**
		 * 移动端键盘守护 —— 为什么不是「focusin + preventDefault」：
		 *
		 * 2026-10-04 在移动仿真（iPhone 13 设备描述符 + 触屏）下实测：
		 *   · **真实 focusin 的 `cancelable` 是 `false`** —— preventDefault() 是死代码；
		 *   · 软键盘在 **focus 那一刻**就被请求了，事后再 blur 只是补救；而应用在
		 *     一次会话切换里会**连续聚焦两次**（`focusDraftEditor` → `jr`），
		 *     于是真机上表现为「弹一下」或「弹着不走」。
		 *
		 * 2026-10-09 她报「又失效了」，而仿真里三条路（新建会话 / 侧边栏切换 / 刷新）
		 * 全绿——那是**我的仪器照不到她的设备**。所以改成不依赖时序观察的硬拦法：
		 *
		 *   1. **默认不可编辑**：没有用户意图时，输入框恒为 `contenteditable="false"`
		 *      （旧实现是「focusout 才武装」——「同一帧里把属性写回 true 再聚焦」
		 *      这种竞态，事后拦截永远追不上）；
		 *   2. **程序性 `focus()` 直接拦掉**：守卫生效期间，对输入框（及其子节点）的
		 *      `focus()` 调用在不该聚焦时被吞掉——键盘是在 focus 那一刻被请求的，
		 *      拦在它前面才叫拦；
		 *   3. 用户亲手点按 / 按键 / 输入 → 打开意图窗口（700ms，输入期间持续续期），
		 *      窗口内一律放行，正常输入完全不受影响；
		 *   4. 三条兜底：DOM 变更（React 重建节点）、`focus` 捕获、500ms 兜底轮询。
		 *      三条都只做同一件事：把「没有意图时」的输入框压回不可编辑。
		 */
		let mobileKbGuardInstalled = false;
		const KB_EDITABLE_ATTR = "contenteditable";
		/** element → 我们接管前的 contenteditable 原值（null = 原本没有该属性）。 */
		const kbSavedEditable = new WeakMap();
		/** 用户意图窗口：她亲手点按/按键之后的这段时间视为「要用键盘」，一律不拦。 */
		const KB_INTENT_MS = 700;
		let kbIntentAt = 0;
		let kbObserver = null;
		let kbInterval = null;
		let kbLastSweepAt = 0;
		let kbFocusPatched = false;
		let kbFocusOriginal = null;
		/** 现场记录（内存环形缓冲）：装没装上、哪次聚焦被吞，探针与她复现时都能读走。 */
		const kbTraceRing = [];
		function kbTrace(kind, detail) {
			if (kbTraceRing.length > 200) kbTraceRing.shift();
			kbTraceRing.push({ kind, detail, ms: Date.now() });
			try {
				if (typeof window !== "undefined") window.__abKbTrace = kbTraceRing;
			} catch {
				// 记不了就算了，不许因为它影响功能
			}
		}
		function kbHasIntent() {
			return Date.now() - kbIntentAt < KB_INTENT_MS;
		}
		function kbShouldBlock() {
			return mobileKbGuardInstalled && isTouchLike() && !kbHasIntent();
		}

		function composerOf(node) {
			return node instanceof Element ? node.closest('[data-composer-input="true"]') : null;
		}
		function eachComposer(fn) {
			if (typeof document === "undefined") return;
			for (const el of document.querySelectorAll('[data-composer-input="true"]')) fn(el);
		}
		function blockComposer(el) {
			if (!(el instanceof Element)) return;
			if (!kbSavedEditable.has(el)) kbSavedEditable.set(el, el.getAttribute(KB_EDITABLE_ATTR));
			if (el.getAttribute(KB_EDITABLE_ATTR) !== "false") el.setAttribute(KB_EDITABLE_ATTR, "false");
		}
		function unblockComposer(el) {
			if (!(el instanceof Element)) return;
			if (!kbSavedEditable.has(el)) return;
			const saved = kbSavedEditable.get(el);
			kbSavedEditable.delete(el);
			if (saved === null) el.removeAttribute(KB_EDITABLE_ATTR);
			else el.setAttribute(KB_EDITABLE_ATTR, saved);
		}
		function blockAllComposers() {
			eachComposer(blockComposer);
		}
		function unblockAllComposers() {
			eachComposer(unblockComposer);
		}
		/** 用户明确意图（点按/点击/按键/输入）→ 打开意图窗口，正常输入不受影响。 */
		function markComposerIntent(event) {
			if (composerOf(event.target) === null) return;
			kbIntentAt = Date.now();
			unblockAllComposers();
			kbTrace("intent", String(event.type));
		}
		/**
		 * 把「没有用户意图」的输入框压回不可编辑。
		 * **正在编辑的那一个不动**——她正在打字时绝不能把属性抽走（那会当场断掉输入）。
		 */
		function kbEnforceBlock() {
			if (!kbShouldBlock()) return;
			const active = typeof document === "undefined" ? null : document.activeElement;
			eachComposer((el) => {
				if (active !== null && el.contains(active)) return;
				blockComposer(el);
			});
		}
		function mobileKbGuardHandler(event) {
			// 真实引擎里 focusin 不可取消，这里拦不住任何东西；留着是为了在
			// 支持取消的引擎上少一次 focus/blur 抖动。
			if (composerOf(event.target) === null) return;
			if (!kbShouldBlock()) return;
			event.preventDefault();
			kbEnforceBlock();
		}
		function mobileKbFocusFallback(event) {
			// 漏网之鱼：真有 focus 落到了可编辑的输入框上（键盘可能已被请求），
			// 立刻 blur 关掉，并把它压回不可编辑，阻止应用下一次聚焦继续唤键盘。
			const composer = composerOf(event.target);
			if (composer === null) return;
			if (!kbShouldBlock()) return;
			blockComposer(composer);
			kbEnforceBlock();
			kbTrace("focus-leak", String(event.target.className || event.target.tagName).slice(0, 40));
			try {
				event.target.blur();
			} catch {
				// 忽略
			}
		}
		function composerBlurTracker(event) {
			// 焦点离开输入框 = 下一次程序性聚焦的前奏，先压回不可编辑
			if (composerOf(event.target) === null) return;
			kbEnforceBlock();
		}
		/**
		 * 把应用对输入框的程序性 `focus()` 直接吞掉。
		 *
		 * 键盘是在 focus 那一刻被请求的——事后 blur 只是补救。而应用可以做到
		 * 「同一帧里把 contenteditable 写回 true，紧接着 focus()」：那时任何
		 * 「等 DOM 变了再压回去」的观察者都晚了。拦在 `focus()` 这一层，
		 * 竞态就不存在了。
		 *
		 * 射程有界：只吞**输入框（及其子节点）**的调用，且只在守卫生效、
		 * 用户没有意图时；其它元素的 focus 一律原样放行。
		 */
		function installFocusGuard() {
			if (kbFocusPatched || typeof HTMLElement === "undefined") return;
			const original = HTMLElement.prototype.focus;
			kbFocusPatched = true;
			kbFocusOriginal = original;
			HTMLElement.prototype.focus = function (...args) {
				try {
					const composer = composerOf(this);
					if (composer !== null && kbShouldBlock()) {
						blockComposer(composer);
						kbTrace("focus-swallowed", String(this.className || this.tagName).slice(0, 40));
						return undefined;
					}
				} catch {
					// 判定出错就走原路径——宁可多弹一次键盘，也不许把输入框锁死
				}
				return original.apply(this, args);
			};
		}
		function uninstallFocusGuard() {
			if (!kbFocusPatched || kbFocusOriginal === null) return;
			HTMLElement.prototype.focus = kbFocusOriginal;
			kbFocusPatched = false;
			kbFocusOriginal = null;
		}
		/**
		 * 兜底守望：DOM 变更（React 重建节点 → 新节点默认是可编辑的）时压回不可编辑。
		 * 节流 50ms：流式输出期间 DOM 变更很密，没必要每个批次都全量扫。
		 */
		function startComposerBlockWatch() {
			if (typeof MutationObserver === "undefined" || typeof document === "undefined") return;
			if (kbObserver === null) {
				kbObserver = new MutationObserver(() => {
					if (Date.now() - kbLastSweepAt < 50) return;
					kbLastSweepAt = Date.now();
					kbEnforceBlock();
				});
				kbObserver.observe(document.documentElement, {
					childList: true,
					subtree: true,
					attributes: true,
					attributeFilter: [KB_EDITABLE_ATTR],
				});
			}
			// 再兜一层定时器：观察者漏掉的情形（节点换了但没触发我们关心的变更、
			// 应用用了 setAttribute 之外的路径）也压得回去。一次只是两次查询。
			if (kbInterval === null && typeof window !== "undefined" && typeof window.setInterval === "function") {
				kbInterval = window.setInterval(kbEnforceBlock, 500);
			}
		}
		function stopComposerBlockWatch() {
			if (kbObserver !== null) {
				kbObserver.disconnect();
				kbObserver = null;
			}
			if (kbInterval !== null && typeof window !== "undefined") {
				window.clearInterval(kbInterval);
				kbInterval = null;
			}
		}
		function applyMobileKbGuard(enabled) {
			if (typeof document === "undefined") return;
			if (enabled) {
				if (!mobileKbGuardInstalled) {
					mobileKbGuardInstalled = true;
					document.addEventListener("pointerdown", markComposerIntent, true);
					document.addEventListener("touchstart", markComposerIntent, true);
					document.addEventListener("click", markComposerIntent, true);
					document.addEventListener("keydown", markComposerIntent, true);
					document.addEventListener("beforeinput", markComposerIntent, true);
					document.addEventListener("input", markComposerIntent, true);
					document.addEventListener("focusin", mobileKbGuardHandler, true);
					document.addEventListener("focus", mobileKbFocusFallback, true);
					document.addEventListener("focusout", composerBlurTracker, true);
					installFocusGuard();
					startComposerBlockWatch();
					// 开局即压住：页面刚打开时的自动聚焦同样不该顶出键盘
					kbEnforceBlock();
					kbTrace("installed", `intentWindow=${KB_INTENT_MS}ms`);
				}
			} else if (mobileKbGuardInstalled) {
				mobileKbGuardInstalled = false;
				document.removeEventListener("pointerdown", markComposerIntent, true);
				document.removeEventListener("touchstart", markComposerIntent, true);
				document.removeEventListener("click", markComposerIntent, true);
				document.removeEventListener("keydown", markComposerIntent, true);
				document.removeEventListener("beforeinput", markComposerIntent, true);
				document.removeEventListener("input", markComposerIntent, true);
				document.removeEventListener("focusin", mobileKbGuardHandler, true);
				document.removeEventListener("focus", mobileKbFocusFallback, true);
				document.removeEventListener("focusout", composerBlurTracker, true);
				stopComposerBlockWatch();
				uninstallFocusGuard();
				// 关掉开关必须把输入框还原，别把人锁在外面
				unblockAllComposers();
				kbTrace("uninstalled", "");
			}
		}

		// 预热语音引擎：触发浏览器加载语音列表（首次 getVoices 常为空，
		// 不预热会导致首次播报用默认音色甚至无声）。
		if (typeof window !== "undefined" && typeof window.speechSynthesis !== "undefined") {
			try {
				window.speechSynthesis.getVoices();
			} catch {
				// 无语音引擎时忽略
			}
		}

		/**
		 * 界面语言 id → speechSynthesis lang 标签。DSH 界面语言跟随
		 * LocaleFace 快照的 active（zh / en）；语音 lang 与音色选择同样
		 * 跟随——zh 映射为 zh-CN（与 locale 插件的 document lang 逻辑
		 * 一致），其余语言原样透传。
		 */
		function speechLang(localeId) {
			if (typeof localeId !== "string" || localeId.length === 0) return "zh-CN";
			const id = localeId.toLowerCase();
			// 2026-11-07（她报「切到英文/日语时 TTS 还是中文」）：原来只把 `zh` 补成
			// `zh-CN`，`en` / `ja` 原样透传。TTS 引擎按完整 BCP-47 标签匹配声音，
			// 裸的语言码匹配不到音色，`utter.lang` 就落回默认（中文声），
			// 非中文部分自然念不出来。这里补齐常见主语言。
			if (id === "zh") return "zh-CN";
			if (id === "en") return "en-US";
			if (id === "ja") return "ja-JP";
			if (id === "ko") return "ko-KR";
			return localeId;
		}

		/**
		 * 「普通话」与「粤语」在 TTS 里是**两种话**，却同属 `zh` 主语言：
		 * `zh-HK`（Tracy/HiuGaai 等）读的是粤语，`zh-CN`/`zh-TW`/`zh-Hans`
		 * 读的是普通话。因此**只按主语言前缀匹配音色，会把粤语音色当成
		 * 普通话用**——2026-09-28 实测：请求 `zh-CN` 的系统上念出粤语，
		 * 而界面文案与播报文本都是普通话（文本对、声音不对最容易被忽略）。
		 *
		 * 选择规则：先按**变体**归类（请求哪种话就只在该话的音色里排），
		 * 再按该变体的标签优先序打分。`yue*` 与 `zh-yue` 是粤语的其它写法。
		 */
		const ZH_VARIETY_TAGS = {
			mandarin: ["zh-cn", "zh-hans", "zh-sg", "zh-my", "zh", "zh-tw", "zh-hant"],
			cantonese: ["zh-hk", "yue-hk", "yue", "zh-yue"],
		};

		/** 规范化 BCP 47 标签：小写、下划线转连字符。 */
		function normalizeLangTag(tag) {
			return typeof tag === "string" ? tag.trim().toLowerCase().replace(/_/g, "-") : "";
		}

		/** 把 `zh-*`（含裸 `yue`）标签归到「普通话 / 粤语 / 其它中文变体」；其它语言返回空串。 */
		function zhVarietyOf(tag) {
			const value = normalizeLangTag(tag);
			if (value === "") return "";
			const cantonese = ZH_VARIETY_TAGS.cantonese;
			for (const candidate of cantonese) {
				if (value === candidate || value.startsWith(candidate + "-")) return "cantonese";
			}
			if (value === "zh" || value.startsWith("zh-")) return "mandarin";
			return "";
		}

		/**
		 * 为请求标签给音色打分排序（高者优先，不适用的直接落选）。
		 * 中文走变体表；其它语言沿用「完全一致 → 同主语言」。
		 */
		function rankVoices(voices, requestedLang) {
			const requested = normalizeLangTag(requestedLang) || "zh-cn";
			const requestedPrimary = requested.split("-")[0];
			const requestedVariety = requestedPrimary === "zh" ? zhVarietyOf(requested) : "";
			const table = requestedVariety === "" ? [] : ZH_VARIETY_TAGS[requestedVariety];
			const scored = [];
			for (const voice of voices) {
				const lang = normalizeLangTag(voice !== null && typeof voice === "object" ? voice.lang : "");
				if (lang === "" || lang.split("-")[0] !== requestedPrimary) continue;
				let score;
				if (lang === requested) {
					score = 100;
				} else if (requestedPrimary === "zh") {
					const variety = zhVarietyOf(lang);
					if (variety !== requestedVariety) {
						// 「要普通话却只有粤语音色」这类跨变体回落：能用，但必须让上层知道并说出来
						score = 10;
					} else {
						const index = table.indexOf(lang);
						// 变体相同但标签未列举（如 zh-hant-tw）：排在列举项之后、主语言兜底之前
						score = index >= 0 ? 90 - index : 60;
					}
				} else if (lang === requestedPrimary) {
					score = 80;
				} else {
					score = 60;
				}
				scored.push({ voice, lang, score });
			}
			scored.sort((a, b) => b.score - a.score);
			return scored;
		}

		/**
		 * 选音色：显式指定（`voiceName`，可写 name 或 voiceURI）优先且不参与
		 * 变体排序——用户说了算；未指定或指定失效时回落自动排序。
		 * 返回 `{ voice, mismatch }`：`voice` 为 null 表示没有可用音色（调用方
		 * 应把 lang 交给引擎并出声告警，而不是静默念错话）。
		 */
		function chooseVoice(voices, requestedLang, overrideName, quiet = false) {
			const list = Array.isArray(voices) ? voices : [];
			const name = typeof overrideName === "string" ? overrideName.trim() : "";
			if (name !== "") {
				const picked = list.find((voice) => voice !== null && typeof voice === "object" && (voice.name === name || voice.voiceURI === name));
				if (picked !== void 0) return { voice: picked, mismatch: false };
				if (!quiet) console.warn(`[api-balance] 指定的音色「${name}」不在本机音色表里，回落为自动选择`);
			}
			const ranked = rankVoices(list, requestedLang);
			if (ranked.length === 0) return { voice: null, mismatch: false };
			return { voice: ranked[0].voice, mismatch: ranked[0].score <= 10 };
		}

		/** 兜底 LocaleFace（稳定引用）：locale 服务不可用时按 zh 处理。 */
		const FALLBACK_LOCALE_SNAPSHOT = Object.freeze({ active: "zh" });
		const FALLBACK_LOCALE_FACE = {
			subscribe: () => () => {},
			getSnapshot: () => FALLBACK_LOCALE_SNAPSHOT,
		};

		// ── 语音引擎：Web Speech / 自定义 TTS（host 代理）+ 语音包拼接 ──
		const TTS_STORE_KEY = "dsh-api-balance-tts";
		const VOICEPACK_ENDPOINT = "/api/api-balance/voicepack";
		const TTS_PROXY_ENDPOINT = "/api/api-balance/tts";
		/** 语音包清单格式标识（host 端同样校验）。 */
		const VOICEPACK_FORMAT = "dsh-api-balance-voice-pack";

		/** TTS 配置读写（localStorage；每浏览器独立）。 */
		function readTtsConfig() {
			try {
				if (typeof window === "undefined") return {
					backend: "web", urlTemplate: "", method: "GET", voiceName: "",
					speakRate: 1, autoRead: false,
					// 「Breeze 不可达时回落浏览器语音」——默认**关**（2026-11-16 她定的）。
					// 关着的时候失败会弹通知气泡说明原因，而不是悄悄换个声音念。
					fallbackBrowser: false,
				};
				const raw = window.localStorage.getItem(TTS_STORE_KEY);
				if (raw !== null) {
					const value = JSON.parse(raw);
					if (value !== null && typeof value === "object") {
						return {
							backend: value.backend === "custom" ? "custom" : "web",
							urlTemplate: typeof value.urlTemplate === "string" ? value.urlTemplate : "",
							method: value.method === "POST" ? "POST" : "GET",
							// 音色指定：空串 = 自动（按界面语言与变体排序选）；否则写 name 或 voiceURI
							voiceName: typeof value.voiceName === "string" ? value.voiceName : "",
							// 朗读倍速（2026-11-15）：只影响前端播放，Breeze 自己忽略 speed。
							// 档位固定 1.0–3.0，非档位值一律回落到 1.0。
							speakRate: [1, 1.5, 2, 2.5, 3].includes(Number(value.speakRate))
								? Number(value.speakRate)
								: 1,
							// 每轮结束自动朗读这一轮的回复（默认关）
							autoRead: value.autoRead === true,
							// Breeze 不可达时是否回落浏览器语音（默认关）
							fallbackBrowser: value.fallbackBrowser === true,
							// 暂停往页面里插播放按钮（2026-11-17）：白屏还没定性，
							// 需要她自己能关掉这个来源来对照。
							pauseInject: value.pauseInject === true,
						};
					}
				}
			} catch {
				// 损坏配置回退默认
			}
			// **兜底也要完整结构**（2026-11-17）：原来这里少了 speakRate/autoRead/
			// fallbackBrowser，一旦 localStorage 里的配置坏了，这三个就变 undefined
			// ——她的调试导出里正是这样（ttsConfig 只有 4 个字段）。
			return {
				backend: "web", urlTemplate: "", method: "GET", voiceName: "",
				speakRate: 1, autoRead: false, fallbackBrowser: false, pauseInject: false,
			};
		}

		function writeTtsConfig(config) {
			try {
				window.localStorage.setItem(TTS_STORE_KEY, JSON.stringify(config));
			} catch {
				// 存储不可用则本次会话生效
			}
		}

		// ── 开发者选项（隐藏入口：About 里连点版本号 7 次）────────────────
		const DEV_STORE_KEY = "dsh-api-balance-developer";
		const DEV_DEFAULT = Object.freeze({
			unlocked: false,
			forcePeak: "auto",
			forceHoliday: "auto",
			balanceState: "auto",
			usageState: "auto",
			balanceTotal: "",
			balanceGranted: "",
			balanceToppedUp: "",
			usageToday: "",
			usageMonth: "",
			usageLast30: "",
			showUiDebug: false,
		});
		function readDevConfig() {
			try {
				if (typeof window !== "undefined") {
					const raw = window.localStorage.getItem(DEV_STORE_KEY);
					if (raw !== null) {
						const value = JSON.parse(raw);
						if (value !== null && typeof value === "object") {
							const tri = (v, def) => (["auto", "on", "off"].includes(v) ? v : def);
							const state = (v, def) => (["auto", "valid", "invalid"].includes(v) ? v : def);
							const str = (v) => (typeof v === "string" ? v : "");
							return {
								unlocked: value.unlocked === true,
								forcePeak: tri(value.forcePeak, "auto"),
								forceHoliday:
									value.forceHoliday === "auto" ||
									value.forceHoliday === "off" ||
									Object.prototype.hasOwnProperty.call(HOLIDAY_THEMES, value.forceHoliday)
										? value.forceHoliday
										: "auto",
								balanceState: state(value.balanceState, "auto"),
								usageState: state(value.usageState, "auto"),
								balanceTotal: str(value.balanceTotal),
								balanceGranted: str(value.balanceGranted),
								balanceToppedUp: str(value.balanceToppedUp),
								usageToday: str(value.usageToday),
								usageMonth: str(value.usageMonth),
								usageLast30: str(value.usageLast30),
								showUiDebug: value.showUiDebug === true,
							};
						}
					}
				}
			} catch {
				// 损坏配置回退默认
			}
			return { ...DEV_DEFAULT };
		}
		function writeDevConfig(config) {
			try {
				window.localStorage.setItem(DEV_STORE_KEY, JSON.stringify(config));
			} catch {
				// 存储不可用则本次会话生效
			}
		}
		function devOptionsActive(dev, ttsCfg) {
			if (dev === null || typeof dev !== "object") return false;
			return dev.forcePeak !== "auto"
				|| (dev.forceHoliday ?? "auto") !== "auto"
				|| dev.balanceState !== "auto"
				|| dev.usageState !== "auto"
				|| dev.balanceTotal.trim() !== ""
				|| dev.balanceGranted.trim() !== ""
				|| dev.balanceToppedUp.trim() !== ""
				|| dev.usageToday.trim() !== ""
				|| dev.usageMonth.trim() !== ""
				|| dev.usageLast30.trim() !== ""
				|| dev.showUiDebug === true
				|| (ttsCfg !== null && typeof ttsCfg === "object" && ttsCfg.pauseInject === true);
		}

		/** 自定义 TTS URL 模板占位符替换（{text} / {lang} / {rate}）。 */
		function buildTtsUrl(template, text, lang) {
			return template
				.split("{text}")
				.join(encodeURIComponent(text))
				.split("{lang}")
				.join(encodeURIComponent(lang))
				.split("{rate}")
				.join("1.0");
		}

		/** 当前播放控制器：新播报开始前停止上一次（音频 / 合成）。 */
		let activeAudio = null;
		function stopActiveSpeech() {
			if (activeAudio !== null) {
				try {
					activeAudio.pause();
					activeAudio.src = "";
				} catch {
					// 忽略
				}
				activeAudio = null;
			}
			try {
				if (typeof window !== "undefined" && window.speechSynthesis !== void 0) window.speechSynthesis.cancel();
			} catch {
				// 忽略
			}
		}

		/** 播放一段音频（Promise 化；end/error 均视为完成）。 */
		/** 播放一个已经 load() 过（或正在加载）的 Audio 元素，等它 natural end。 */
		function playAudioElement(audio, timeoutMs = 15_000) {
			return new Promise((resolve) => {
				let settled = false;
				const done = () => {
					if (settled) return;
					settled = true;
					audio.onended = null;
					audio.onerror = null;
					if (activeAudio === audio) activeAudio = null;
					resolve();
				};
				audio.onended = done;
				audio.onerror = done;
				activeAudio = audio;
				audio.play().catch(done);
				window.setTimeout(done, timeoutMs);
			});
		}

		function playAudioSrc(src) {
			return new Promise((resolve) => {
				try {
					const audio = new Audio(src);
					activeAudio = audio;
					const done = () => {
						if (activeAudio === audio) activeAudio = null;
						resolve();
					};
					audio.onended = done;
					audio.onerror = done;
					audio.play().catch(done);
				} catch {
					resolve();
				}
			});
		}

		/** 经 host 代理调用自定义 TTS 服务并播放返回音频。 */
		async function playCustomTts(text, lang, config) {
			const url = buildTtsUrl(config.urlTemplate, text, lang);
			if (url.length === 0) throw new Error("empty tts url");
			const response = await fetch(TTS_PROXY_ENDPOINT, {
				method: "POST",
				headers: { "content-type": "application/json" },
				body: JSON.stringify({ text, url, method: config.method }),
			});
			if (!response.ok) throw new Error(`tts proxy ${response.status}`);
			const blob = await response.blob();
			if (blob.size === 0) throw new Error("empty tts audio");
			const objectUrl = URL.createObjectURL(blob);
			try {
				await playAudioSrc(objectUrl);
			} finally {
				URL.revokeObjectURL(objectUrl);
			}
		}

		/**
		 * 等音色表就绪。首次 `getVoices()` 常为空（远程音色要异步注册），
		 * 而**不等待就会选不到音色、把 lang 交给引擎自选**——那正是「文本是
		 * 普通话、声音却是粤语」的成因。有音色立即返回；否则等 `voiceschanged`
		 * 或超时（超时也照常发声，只是会告警）。
		 */
		function whenVoicesReady(synth, timeoutMs = 2500) {
			return new Promise((resolve) => {
				const read = () => {
					try {
						return synth.getVoices() ?? [];
					} catch {
						return [];
					}
				};
				if (read().length > 0) {
					resolve(read());
					return;
				}
				let settled = false;
				const finish = () => {
					if (settled) return;
					settled = true;
					try {
						synth.removeEventListener("voiceschanged", finish);
					} catch {
						// 老实现没有 removeEventListener
					}
					resolve(read());
				};
				try {
					synth.addEventListener("voiceschanged", finish);
				} catch {
					// 不支持事件则只能靠超时
				}
				window.setTimeout(finish, timeoutMs);
			});
		}

		/** 用 Web Speech 朗读（Promise 化；兜底超时防 onend 不触发）。 */
		async function playWebSpeech(text, lang, config) {
			try {
				if (typeof window === "undefined") return;
				const synth = window.speechSynthesis;
				if (synth === void 0) return;
				const requested = normalizeLangTag(lang) || "zh-cn";
				const voices = await whenVoicesReady(synth);
				const overrideName = config !== null && typeof config === "object" && typeof config.voiceName === "string" ? config.voiceName : "";
				const picked = chooseVoice(voices, requested, overrideName);
				const utter = new SpeechSynthesisUtterance(text);
				// 有音色时以**音色的 lang**发声：lang 与 voice 不一致时引擎可能按 lang
				// 另挑一个音色，等于把选好的普通话换成别的（含粤语）。
				utter.lang = picked.voice !== null ? picked.voice.lang : requested;
				utter.rate = 1.05;
				utter.volume = 1;
				if (picked.voice !== null) utter.voice = picked.voice;
				if (picked.voice === null) {
					console.warn(`[api-balance] 本机没有可用于「${requested}」的音色（浏览器返回 ${voices.length} 个），本次由引擎自选音色`);
				} else if (picked.mismatch) {
					console.warn(`[api-balance] 请求「${requested}」，但本机只有别的中文变体音色，现用「${picked.voice.name}（${picked.voice.lang}）」——可在语音设置里手动指定音色`);
				}
				await new Promise((resolve) => {
					let settled = false;
					const done = () => {
						if (!settled) {
							settled = true;
							resolve();
						}
					};
					utter.onend = done;
					utter.onerror = done;
					synth.cancel();
					synth.speak(utter);
					window.setTimeout(done, 60_000);
				});
			} catch {
				// 语音不可用时静默（调用方也各自兜底）
			}
		}

		/** 合成并播放一段 TTS 文本（custom 失败时回落 Web Speech）。 */
		async function ttsSpeak(text, lang, config) {
			if (typeof text !== "string" || text.length === 0) return;
			if (config !== null && typeof config === "object" && config.backend === "custom" && config.urlTemplate.trim().length > 0) {
				try {
					await playCustomTts(text, lang, config);
					return;
				} catch {
					// custom 失败 → Web Speech 兜底
				}
			}
			await playWebSpeech(text, lang, config);
		}

		/**
		 * 按序播放片段列表。片段：
		 *  - { kind: "pack", key, fallbackText? }：语音包片段；缺省时
		 *    若有 fallbackText 则用 TTS 朗读兜底，否则跳过
		 *  - { kind: "tts", text }：动态数字/文本，走当前 TTS 后端合成
		 * 语音包片段支持两种载体：host 音频 URL（url）或 data URI（audio）。
		 */
		async function playParts(parts, lang, config, pack, isCurrent) {
			const segments = pack !== null && typeof pack === "object" && pack.segments !== null && typeof pack.segments === "object"
				? pack.segments
				: {};
			/**
			 * 预取：播放第 i 段的同时把第 i+1 段备好。
			 *
			 * 原来每段都要现场加载（语音包音频要 new Audio 后 play 才加载，自定义 TTS 还要
			 * 一次 HTTP 往返），所以「数字 → 个 token」之间会空出一大截。这里提前把音频
			 * load() 起来、把自定义 TTS 的音频并发取回来，段与段之间就只剩播放本身。
			 */
			const warm = new Map();
			const customTts = config !== null && typeof config === "object" && config.backend === "custom" && typeof config.urlTemplate === "string" && config.urlTemplate.trim().length > 0;
			const prepare = (index) => {
				const part = parts[index];
				if (part === undefined) return null;
				if (warm.has(index)) return warm.get(index);
				let job = null;
				if (part.kind === "pack") {
					const segment = segments[part.key];
					const src = segment !== null && typeof segment === "object"
						? typeof segment.url === "string" && segment.url.length > 0
							? segment.url
							: typeof segment.audio === "string" && segment.audio.length > 0
								? segment.audio
								: null
						: null;
					if (src !== null) {
						try {
							const audio = new Audio();
							audio.preload = "auto";
							audio.src = src;
							audio.load();
							job = Promise.resolve({ audio });
						} catch {
							job = null;
						}
					}
				} else if (customTts) {
					job = fetch(TTS_PROXY_ENDPOINT, {
						method: "POST",
						headers: { "content-type": "application/json" },
						body: JSON.stringify({ text: part.text, url: buildTtsUrl(config.urlTemplate, part.text, lang), method: config.method }),
					})
						.then((response) => (response.ok ? response.blob() : null))
						.then((blob) => (blob !== null && blob.size > 0 ? { objectUrl: URL.createObjectURL(blob) } : null))
						.catch(() => null);
				}
				warm.set(index, job);
				return job;
			};
			prepare(0);
			for (let i = 0; i < parts.length; i += 1) {
				const part = parts[i];
				const job = prepare(i);
				prepare(i + 1);
				// 被新一轮播报取代：立刻收手，否则两句会叠在一起、听起来每个词都念了两遍。
				if (typeof isCurrent === "function" && !isCurrent()) return;
				const ready = job === null ? null : await job;
				if (ready !== null && typeof ready === "object" && ready.objectUrl !== void 0) {
					// 自定义 TTS 的音频已经取回来了，直接播。
					try {
						await playAudioSrc(ready.objectUrl);
					} finally {
						URL.revokeObjectURL(ready.objectUrl);
					}
					continue;
				}
				if (part.kind === "pack") {
					if (ready !== null && typeof ready === "object" && ready.audio !== void 0) {
						await playAudioElement(ready.audio);
					} else if (typeof part.fallbackText === "string" && part.fallbackText.length > 0) {
						await ttsSpeak(part.fallbackText, lang, config);
					}
				} else {
					await ttsSpeak(part.text, lang, config);
				}
			}
		}

		/**
		 * 语音喊饿（自动播报；30 分钟限流 + 开关约束）。片段经拼接引擎
		 * 播放：语音包有对应片段则播包，否则 TTS 兜底整句。
		 */
		function speakHungry(parts, lang, config, pack) {
			try {
				if (typeof window === "undefined" || !speechEnabled()) return;
				const now = Date.now();
				if (now - lastHungrySpeechAt < HUNGRY_SPEECH_INTERVAL_MS) return;
				lastHungrySpeechAt = now;
				// **改走新语音链路**（2026-11-15 她定的：「语音播报也全面接入这套语音内」）。
				//
				// 原来走 `playParts` —— 那条路会查语音包、按片段拼接、最后落到浏览器 TTS
				// 或用户自填的 TTS API。现在统一到 `/api/api-balance/speech` → Breeze：
				// 声音是同一个，不需要语音包，也不需要用户配 API。
				//
				// 旧路保留着（`playParts` 等函数没删），只是**不再从这里调用**——
				// 她说的「归档」是这个意思：代码在，入口断。
				// **两种片段都要取**（2026-11-16 她报的：「报告当月/当日时，没有报数字」）。
				//   { kind: "pack", key, fallbackText }  固定文案
				//   { kind: "tts",  text }               **动态数字/文本** ← 之前漏了它
				// 用量播报的数字全在后者里，只取 fallbackText 就只剩「本月用了」这种半句话。
				// **拼装时给呼吸**（2026-11-23）。原来 `join("")` 把所有片段粘成一串，
				// 整段一个标点都没有——TTS 只能自己猜句界，猜不准就截在句尾。
				//
				// 现在两条规则：
				//   · 上一段已经以标点收尾 → 直接接（别加多余的逗号）
				//   · 否则补一个逗号——但**数字和它的单位/量词之间不补**，
				//     否则会念成「本月用了，123，元」那种一顿一顿的
				const isDigitTail = (t) => /[0-9０-９.]$/.test(t);
				const isDigitHead = (t) => /^[0-9０-９]/.test(t);
				// **哪几种情况不插逗号**（本地用例试出来的三条）：
				//   ① 上一段已经以标点收尾        "12元。" + "比昨天多" → 直接接
				//   ② 上一段以数字结尾            "123" + "元"          → 粘着
				//   ③ **下一段以数字开头**        "还剩" + "25天"       → 粘着（数字是短语的一部分）
				// 其余才给逗号。第 ③ 条是重点：漏了它会念成「还剩，25天」。
				const text = parts
					.map((x) => {
						if (typeof x?.text === "string" && x.text !== "") return x.text;
						if (typeof x?.fallbackText === "string") return x.fallbackText;
						return "";
					})
					.filter((t) => t !== "")
					.reduce((acc, piece) => {
						if (acc === "") return piece;
						if (/[，。！？、；：,.;:!?…]$/.test(acc)) return acc + piece;
						if (isDigitTail(acc)) return acc + piece;
						if (isDigitHead(piece)) return acc + piece;
						return acc + "，" + piece;
					}, "")
					// 清理重复标点：",。" → "。"，"。，" → "。"
					.replace(/[，、；：,;:]+([。！？!?])/g, "$1")
					.replace(/([。！？!?])+/g, "$1");
				if (text === "") return;
				stopSpeaking();          // 全局停：不要在朗读回复时叠一条余额提醒
				void speakText(text);
			} catch {
				// 语音不可用时静默
			}
		}

		/** 播报令牌：新的一轮播报会让旧的队列立刻收手。 */
		let speechToken = 0;
		/** 图表页签播报的防抖时间戳。 */
		let lastChartSpeakAt = 0;

		/** 手动播报（无开关/限流约束）。 */
		function speakNowParts(parts, lang, config, pack) {
			try {
				if (typeof window === "undefined") return;
				stopActiveSpeech();
				speakPartsViaBreeze(parts);
			} catch {
				// 语音不可用时静默
			}
		}

		/** 语音包片段键（制作器按此清单逐段录制）。 */
		const VOICEPACK_SEGMENT_KEYS = [
			"dead",
			"low",
			"peak",
			"peakEnd",
			"holiday",
			"today",
			"month",
			"inLabel",
			"outLabel",
			"cacheHitLabel",
			"costLabel",
			"tokenUnit",
			"suffix",
		];

		/**
		 * 制作器示例文本（随语音包语言选择变化）。为「贴近默认 TTS 体验」，
		 * 示例文本与无语音包时 TTS 兜底文案保持一字不差：
		 *  - dead/low 对应 t("speech.dead") / t("speech.low") 文案
		 *  - peak / peakEnd 对应 t("speech.peakHint") / t("speech.peakEndHint")
		 *    （高峰计费时段进入/结束提示）
		 *  - holiday 对应 t("speech.holidayHint")（中国法定节假日全天低谷提示）
		 *  - today/month 对应 t("balance.today") / t("balance.month")
		 *  - inLabel/outLabel 对应 t("balance.in") / t("balance.out")
		 *  - costLabel 对应 t("speech.costLabel")，tokenUnit 对应 t("speech.tokenUnit")
		 *  - suffix 无 TTS 兜底（空）
		 */
		const VOICEPACK_SAMPLE_TEXTS = {
			"zh-CN": {
				dead: "主人，余额不足啦，我快饿晕了，快喂我吃 token！",
				low: "主人，token 快吃完了，记得喂我哦！",
				peak: "现在是高峰计费时段，请留意用量哦～",
				peakEnd: "高峰计费时段已结束，现在按低谷价计费啦。",
				holiday: "现在是法定假日时段，请注意休息哦～",
				today: "当日消耗",
				month: "当月消耗",
				inLabel: "入",
				outLabel: "出",
				cacheHitLabel: "缓存命中",
				costLabel: "金额",
				tokenUnit: "个 token",
				suffix: "",
			},
			en: {
				dead: "Master, I'm out of tokens — please feed me!",
				low: "Master, tokens are running low, remember to feed me!",
				peak: "We're in the peak pricing period now — mind your usage!",
				peakEnd: "The peak pricing period is over — you're on off-peak rates now!",
				holiday: "Today is a public holiday in China — off-peak rates apply all day.",
				today: "Today",
				month: "This month",
				inLabel: "in",
				outLabel: "out",
				cacheHitLabel: "cache hit",
				costLabel: "cost",
				tokenUnit: "tokens",
				suffix: "",
			},
			ja: {
				dead: "残高がありません、お腹ペコペコです。トークンをちょうだい！",
				low: "トークンが残りわずかです。補充を忘れずに！",
				peak: "今はピーク課金時間帯です。使用量にご注意ください！",
				peakEnd: "ピーク課金時間帯は終わりました。今はオフピーク料金です！",
				holiday: "今日は中国の法定祝日です。終日オフピーク料金が適用されます。",
				today: "今日",
				month: "今月",
				inLabel: "入力",
				outLabel: "出力",
				cacheHitLabel: "キャッシュヒット",
				costLabel: "金額",
				tokenUnit: "トークン",
				suffix: "",
			},
		};

		/** 指定语言/片段键的示例文本（未知语言回退 zh-CN）。 */
		function sampleTextFor(lang, key) {
			const table = VOICEPACK_SAMPLE_TEXTS[lang] ?? VOICEPACK_SAMPLE_TEXTS["zh-CN"];
			return typeof table[key] === "string" ? table[key] : key;
		}

		/** 问候语示例（按槽位取 TTS 问候池对应条目，贴近默认 TTS 体验）。 */
		function greetingSampleTextFor(lang, index) {
			const pool = GREETING_TTS_POOL[lang] ?? GREETING_TTS_POOL["zh-CN"];
			return pool[index % pool.length];
		}

		// ── zip 打包（STORE 方式，浏览器侧导出语音包用）────────────
		const CRC32_TABLE = (() => {
			const table = new Uint32Array(256);
			for (let i = 0; i < 256; i++) {
				let c = i;
				for (let k = 0; k < 8; k++) c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
				table[i] = c >>> 0;
			}
			return table;
		})();

		function crc32(bytes) {
			let crc = 0xffffffff;
			for (let i = 0; i < bytes.length; i++) crc = CRC32_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
			return (crc ^ 0xffffffff) >>> 0;
		}

		/** entries: [{ name, data: Uint8Array }] → STORE 方式 zip 字节。 */
		function buildZip(entries) {
			const encoder = new TextEncoder();
			const chunks = [];
			const central = [];
			let offset = 0;
			for (const entry of entries) {
				const nameBytes = encoder.encode(entry.name);
				const data = entry.data;
				const crc = crc32(data);
				const local = new Uint8Array(30 + nameBytes.length);
				const lv = new DataView(local.buffer);
				lv.setUint32(0, 0x04034b50, true);
				lv.setUint16(4, 20, true);
				lv.setUint16(6, 0, true);
				lv.setUint16(8, 0, true);
				lv.setUint16(10, 0, true);
				lv.setUint16(12, 0, true);
				lv.setUint32(14, crc, true);
				lv.setUint32(18, data.length, true);
				lv.setUint32(22, data.length, true);
				lv.setUint16(26, nameBytes.length, true);
				lv.setUint16(28, 0, true);
				local.set(nameBytes, 30);
				chunks.push(local, data);
				const cd = new Uint8Array(46 + nameBytes.length);
				const cv = new DataView(cd.buffer);
				cv.setUint32(0, 0x02014b50, true);
				cv.setUint16(4, 20, true);
				cv.setUint16(6, 20, true);
				cv.setUint16(8, 0, true);
				cv.setUint16(10, 0, true);
				cv.setUint16(12, 0, true);
				cv.setUint16(14, 0, true);
				cv.setUint32(16, crc, true);
				cv.setUint32(20, data.length, true);
				cv.setUint32(24, data.length, true);
				cv.setUint16(28, nameBytes.length, true);
				cv.setUint16(30, 0, true);
				cv.setUint16(32, 0, true);
				cv.setUint16(34, 0, true);
				cv.setUint16(36, 0, true);
				cv.setUint32(38, 0, true);
				cv.setUint32(42, offset, true);
				cd.set(nameBytes, 46);
				central.push(cd);
				offset += local.length + data.length;
			}
			const cdStart = offset;
			let cdTotal = 0;
			for (const c of central) cdTotal += c.length;
			const cdBytes = new Uint8Array(cdTotal);
			let p = 0;
			for (const c of central) {
				cdBytes.set(c, p);
				p += c.length;
			}
			chunks.push(cdBytes);
			const eocd = new Uint8Array(22);
			const ev = new DataView(eocd.buffer);
			ev.setUint32(0, 0x06054b50, true);
			ev.setUint16(8, entries.length, true);
			ev.setUint16(10, entries.length, true);
			ev.setUint32(12, cdBytes.length, true);
			ev.setUint32(16, cdStart, true);
			chunks.push(eocd);
			let total = 0;
			for (const c of chunks) total += c.length;
			const out = new Uint8Array(total);
			p = 0;
			for (const c of chunks) {
				out.set(c, p);
				p += c.length;
			}
			return out;
		}

		/** 余额 → 饥饿状态：dead（不可用）/ low（低于阈值）/ ok。 */
		function hungryState(balance) {
			if (balance === null || typeof balance !== "object") return "ok";
			if (balance.isAvailable === false) return "dead";
			const infos = Array.isArray(balance.balanceInfos) ? balance.balanceInfos : [];
			for (const info of infos) {
				const total = Number.parseFloat(info.totalBalance);
				if (Number.isFinite(total) && total < HUNGRY_LOW_THRESHOLD) return "low";
			}
			return "ok";
		}

		/** 根据饥饿状态播报对应文案（限流；语言/音色/TTS 后端随配置）。 */
		function announceHunger(t, balance, lang, config, pack) {
			const state = hungryState(balance);
			if (state === "dead") {
				speakHungry([{ kind: "pack", key: "dead", fallbackText: t("speech.dead") }], lang, config, pack);
			} else if (state === "low") {
				speakHungry([{ kind: "pack", key: "low", fallbackText: t("speech.low") }], lang, config, pack);
			}
		}

		/** 金额文案：两位小数（万分之一精度的小额不显示成 0.00）。 */
		function formatCost(n) {
			if (typeof n !== "number" || !Number.isFinite(n) || n < 0) return "0.00";
			if (n !== 0 && n < 0.01) return n.toFixed(4);
			return n.toFixed(2);
		}

		/**
		 * 复刻 conversation 的 contextOccupancy：projectedTokens（回退
		 * pressureTokens）/ contextWindow → 占用百分比与分子分母；两个值
		 * 都未知时返回 null（与原圆圈相同的「无数据不渲染」语义）。
		 */
		function contextOccupancy(pressure) {
			const usedTokens = pressure?.projectedTokens ?? pressure?.pressureTokens;
			if (usedTokens === void 0 || pressure?.contextWindow === void 0) return null;
			return {
				percent: Math.min(100, Math.round((usedTokens / pressure.contextWindow) * 100)),
				usedTokens,
				contextWindow: pressure.contextWindow,
			};
		}

		/** 面板用量图例行（键序、文案、色调与原 ContextMeter ROWS 一致）。 */
		const USAGE_ROWS = [
			{ key: "systemTokens", label: "usage.system", tint: "var(--dsw-static-neutral-bluish-400)" },
			{ key: "toolsTokens", label: "usage.tools", tint: "#a78bfa" },
			{ key: "messageTokens", label: "usage.messages", tint: "var(--dsw-static-blue-450)" },
		];

		/**
		 * 左侧工具栏（sidebar/rail）元素：命中测试视口最左侧中高处的元素，
		 * 沿祖先链找「贴左缘 + 近全高 + 可见」的容器。
		 * 构建类名是哈希（跨版本变化），故用几何测量而非选择器。
		 *
		 * 全屏抽屉也用它——同一个判据不能有两份实现，否则面板宽度与抽屉
		 * 会认到不同的元素。
		 */
		/**
		 * 一个矩形是不是左侧工具栏（rail）：竖向占大部分高度、贴左、窄而长。
		 *
		 * 抽成纯函数是为了能单测——几何判据最容易在「留边 / 缩放 / 全屏」
		 * 这类变化下静默失效。2026-10-21 就是它：全屏后页面左右各有一条
		 * ~44px 的黑边（letterbox），rail 的 `left` 不再是 0，旧判据
		 * `left <= 1` 直接找不到它——把手渲染出来了，点了却没反应。
		 */
		function isRailBox(box, viewport) {
			if (box === null || viewport === null) return false;
			const tall = box.height >= viewport.height * 0.6;
			// 允许最多 72px（或视口 12%）的偏移：全屏留边、页面 padding 都在此列。
			const nearLeft = box.left <= Math.min(72, viewport.width * 0.12);
			// 窄：不超过 220px（或视口 35%）——内容区动辄上千像素，一挡就排除了。
			const narrow = box.width > 0 && box.width <= Math.max(120, Math.min(220, viewport.width * 0.35));
			return tall && nearLeft && narrow;
		}

		/**
		 * 找左侧工具栏元素。
		 *
		 * 多点采样（横向 5 处 × 纵向 3 处）：只试 `x = 4` 等于把「命中黑边」当
		 * 成「rail 不存在」。找到的第一个候选沿祖先链上溯最多 16 层，取第一个
		 * 满足 `isRailBox` 的容器。
		 */
		function findLeftRail() {
			if (typeof document === "undefined") return null;
			const viewport = { width: window.innerWidth, height: window.innerHeight };
			const xs = [2, 12, 24, 40, 56];
			const ys = [0.3, 0.5, 0.7];
			for (const fy of ys) {
				for (const x of xs) {
					let node = null;
					try {
						node = document.elementFromPoint(x, Math.floor(viewport.height * fy));
					} catch {
						node = null;
					}
					let depth = 0;
					while (node !== null && node !== document.body && depth < 16) {
						let box = null;
						try {
							const rect = node.getBoundingClientRect();
							box = { left: rect.left, width: rect.width, height: rect.height };
						} catch {
							box = null;
						}
						if (isRailBox(box, viewport)) {
							let visible = true;
							try {
								const style = window.getComputedStyle(node);
								visible = style.display !== "none" && style.visibility !== "hidden";
							} catch {
								visible = true;
							}
							if (visible) return node;
						}
						node = node.parentElement;
						depth += 1;
					}
				}
			}
			return null;
		}

		function leftRailWidth() {
			const rail = findLeftRail();
			if (rail === null) return 0;
			try {
				return Math.round(rail.getBoundingClientRect().right);
			} catch {
				return 0;
			}
		}

		/**
		 * 查找原 ContextMeter 的 root 节点（用于 DOM 就位）。首选 dsh
		 * 0.1.1-rc.2 的构建类名，回退结构查找（内嵌 14px ring 且不带本插件
		 * 标记的 dialog 按钮向上找 inline-flex relative 祖先）。
		 */
		function findOriginalMeterRoot(scope) {
			if (typeof document === "undefined") return null;
			// 只在**当前 composer** 里找。全局 querySelector 会在多会话视图/过渡期间
			// 抓到另一个 composer 的原生环，把按钮搬进隐藏容器；刷新后只剩一个 composer
			// 才恢复——那正是「切 session 后插件消失、刷新即恢复」的一种来源。
			const root = scope !== void 0 && scope !== null && typeof scope.querySelector === "function" ? scope : document;
			const byClass = root.querySelector(".JObwrW_root");
			if (byClass !== null) return byClass;
			const trigger = root.querySelector('button[aria-haspopup="dialog"]:not([data-dsh-api-balance]) > svg[viewBox="0 0 14 14"]');
			if (trigger !== null) {
				let node = trigger.parentElement;
				const boundary = root === document ? document.body : root.parentElement;
				while (node !== null && node !== boundary) {
					const style = window.getComputedStyle(node);
					if (style.position === "relative" && style.display === "inline-flex") return node;
					node = node.parentElement;
				}
			}
			return null;
		}

		/**
		 * 是否要求「减少动态效果」。
		 *
		 * 高度与位移过渡对前庭敏感的用户是干扰甚至不适来源，所以一律以
		 * 系统设置为准，而不是以我们觉得「好看」为准。读不到（老内核没有
		 * matchMedia）或抛异常时按「不减少」处理——宁可动起来，也不要因为
		 * 拿不到偏好而让翻页失去过渡。
		 */
		function prefersReducedMotion() {
			if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
			try {
				return window.matchMedia("(prefers-reduced-motion: reduce)").matches === true;
			} catch {
				return false;
			}
		}

		/**
		 * 统一的**非线性**缓动：起手快、收尾柔（easeOutQuint 近似）。
		 *
		 * 不用默认 `ease`——它起手慢，手指刚离开时几乎不动，看起来像延迟；
		 * 这条曲线在头 1/3 走完大部分位移，剩下的缓慢收口，更跟手。
		 * 所有过渡（高度 / 位移 / 指示点）共用同一条曲线，避免两处动起来
		 * 节奏不一致。
		 */
		const EASE_OUT = "cubic-bezier(0.22, 1, 0.36, 1)";

		/** **高度**过渡（翻页区与弹出面板共用）：减少动态效果时直接跳变。 */
		function heightTransition(reduced) {
			return reduced === true ? "none" : `height 220ms ${EASE_OUT}`;
		}

		/** 翻页**位移**过渡（松手回弹 / 切页）；拖动进行中由调用方显式关掉。 */
		function pagerSlideTransition(reduced) {
			return reduced === true ? "none" : `transform 220ms ${EASE_OUT}`;
		}

		/** 面板显隐 / 尺寸过渡的时长（与位移、高度同一节奏）。 */
		const PANEL_MOTION_MS = 220;

		/**
		 * 弹出面板的过渡：高度、宽度（设置视图扩张）、显隐（透明度 + 轻微
		 * 缩放）共用一条时间轴与曲线——四者各走各的时长，视觉上会散。
		 *
		 * `transform-origin` 设在右下角（气泡从圆圈锚点长出来），所以收起时
		 * 的缩放看起来像「缩回圆圈」，而不是从中心塌陷。减少动态效果时
		 * 全部直接跳变。
		 */
		function panelMotionTransition(reduced) {
			if (reduced === true) return "none";
			return [
				`height ${PANEL_MOTION_MS}ms ${EASE_OUT}`,
				`width ${PANEL_MOTION_MS}ms ${EASE_OUT}`,
				`opacity ${PANEL_MOTION_MS}ms ${EASE_OUT}`,
				`transform ${PANEL_MOTION_MS}ms ${EASE_OUT}`,
			].join(", ");
		}

		/**
		 * 订阅系统的「减少动态效果」偏好。
		 *
		 * 两个动画点（翻页区高度、弹出面板高度）共用这一份：各自订阅会让
		 * 媒体查询的生命周期在两组组件里各写一遍，容易出现「一处订阅了、
		 * 另一处忘了」。旧 Safari 只有 `addListener`，回退保留。
		 */
		function usePrefersReducedMotion() {
			const [reduced, setReduced] = react.useState(prefersReducedMotion());
			react.useEffect(() => {
				if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
				const query = window.matchMedia("(prefers-reduced-motion: reduce)");
				const sync = () => setReduced(prefersReducedMotion());
				if (typeof query.addEventListener === "function") {
					query.addEventListener("change", sync);
					return () => query.removeEventListener("change", sync);
				}
				query.addListener?.(sync);
				return () => query.removeListener?.(sync);
			}, []);
			return reduced;
		}

		/**
		 * 水平翻页区：**当前页在文档流里**，其余页绝对定位且 visibility:hidden，
		 * 不参与父级宽度计算。父级用 width:max-content 量内容时，量到的就只是
		 * 「当前这一页」的自然宽度 —— 切页/切标签时面板宽度自动跟随内容收放，
		 * 不需要为每个页面单独登记宽度或失效状态。
		 *
		 * 每页 width:100%：面板因为其它内容（或最小宽度）变宽时，当前页也铺满
		 * 面板，行内两端对齐保持同一右缘；面板宽度过渡和切页滑动共用同一时长。
		 *
		 * 高度跟随当前页实测（ResizeObserver）并做 220ms 过渡；横向拖拽保留
		 * touch-action: pan-y，纵向滑动优先，超过阈值才捕获指针。切页用 Web
		 * Animations 做进出场滑动，减少动态效果时直接跳变。
		 */
		function Pager({ pages, pageIndex, onPageChange, t }) {
			const count = Array.isArray(pages) ? pages.length : 0;
			const clampIndex = (i) => Math.max(0, Math.min(count - 1, i));
			const reduced = usePrefersReducedMotion();
			const pageRefs = react.useRef([]);
			const viewportRef = react.useRef(null);
			const dragRef = react.useRef(null);
			const [drag, setDrag] = react.useState(null); // { dx, dir }：只收横向位移
			const [pageH, setPageH] = react.useState(null);
			const prevIndexRef = react.useRef(pageIndex);
			const pendingSlideRef = react.useRef(null);
			const animRef = react.useRef([]);
			const [leaving, setLeaving] = react.useState(null); // { index, dir, pending }

			// 当前页高度（offsetHeight）→ 容器显式高度，带 220ms 过渡。
			react.useLayoutEffect(() => {
				const active = pageRefs.current[pageIndex] ?? null;
				if (active === null) return;
				const sync = () => {
					const next = Math.ceil(active.offsetHeight);
					if (Number.isFinite(next)) setPageH((current) => (current === next ? current : next));
				};
				sync();
				if (typeof ResizeObserver === "undefined") return;
				const observer = new ResizeObserver(sync);
				observer.observe(active);
				return () => observer.disconnect();
			}, [pageIndex, count]);

			// 切页：先记下上一页，下一次提交让旧页可见并启动进出场动画。
			react.useLayoutEffect(() => {
				const previous = prevIndexRef.current;
				if (previous === pageIndex) return;
				prevIndexRef.current = pageIndex;
				const pending = pendingSlideRef.current;
				pendingSlideRef.current = null;
				for (const animation of animRef.current) {
					try { animation.cancel(); } catch { /* 已结束 */ }
				}
				animRef.current = [];
				if (count < 2 || reduced) {
					setLeaving(null);
					return;
				}
				const dir = pageIndex > previous ? 1 : -1;
				setLeaving({ index: previous, dir, pending });
			}, [pageIndex, count, reduced]);

			// 旧页滑出、新页从另一侧滑入。拖动后松手触发的切页用松手时的
			// 像素位置接续，不跳回整页起点。
			react.useLayoutEffect(() => {
				if (leaving === null) return;
				const oldEl = pageRefs.current[leaving.index] ?? null;
				const newEl = pageRefs.current[pageIndex] ?? null;
				if (oldEl === null || newEl === null) {
					setLeaving(null);
					return;
				}
				let cancelled = false;
				const { dir, pending } = leaving;
				const width =
					pending !== null && Number.isFinite(pending.width) && pending.width > 0
						? pending.width
						: (viewportRef.current?.getBoundingClientRect().width ?? 0);
				const dx = pending !== null && Number.isFinite(pending.dx) ? pending.dx : 0;
				const usePx = pending !== null && width > 0;
				const options = { duration: PANEL_MOTION_MS, easing: EASE_OUT };
				const animations = [
					newEl.animate(
						[
							{ transform: usePx ? `translateX(${dir * width + dx}px)` : `translateX(${dir * 100}%)` },
							{ transform: "translateX(0px)" },
						],
						options,
					),
					oldEl.animate(
						[
							{ transform: usePx ? `translateX(${dx}px)` : "translateX(0px)" },
							{
								transform: usePx
									? `translateX(${dx - dir * width}px)`
									: `translateX(${-dir * 100}%)`,
							},
						],
						options,
					),
				];
				animRef.current = animations;
				Promise.allSettled(animations.map((animation) => animation.finished)).then(() => {
					if (cancelled) return;
					animRef.current = [];
					setLeaving(null);
				});
				return () => {
					cancelled = true;
				};
			}, [leaving, pageIndex]);

			// 卸载时取消动画，避免 finished 回调打到已卸载组件。
			react.useEffect(
				() => () => {
					for (const animation of animRef.current) {
						try { animation.cancel(); } catch { /* 已结束 */ }
					}
					animRef.current = [];
				},
				[],
			);

			const onPointerDown = (event) => {
				if (count < 2) return;
				dragRef.current = {
					startX: event.clientX,
					startY: event.clientY,
					dx: 0,
					dy: 0,
					captured: false,
				};
			};
			const onPointerMove = (event) => {
				const current = dragRef.current;
				if (current === null) return;
				const dx = event.clientX - current.startX;
				const dy = event.clientY - current.startY;
				if (current.captured !== true) {
					if (Math.abs(dx) <= 6 || Math.abs(dx) <= Math.abs(dy)) return;
					current.captured = true;
					try {
						event.currentTarget.setPointerCapture?.(event.pointerId);
					} catch {
						// 忽略：指针已释放
					}
				}
				current.dx = dx;
				current.dy = dy;
				setDrag({ dx, dir: dx < 0 ? 1 : -1 });
			};
			const finishDrag = (event) => {
				const current = dragRef.current;
				dragRef.current = null;
				if (current === null) return;
				const dx =
					event !== null && Number.isFinite(event.clientX) ? event.clientX - current.startX : current.dx;
				const dy =
					event !== null && Number.isFinite(event.clientY) ? event.clientY - current.startY : current.dy;
				setDrag(null);
				if (current.captured === true && Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.4) {
					const next = clampIndex(pageIndex + (dx < 0 ? 1 : -1));
					if (next !== pageIndex) {
						pendingSlideRef.current = {
							dx,
							width: viewportRef.current?.getBoundingClientRect().width ?? 0,
						};
						onPageChange(next);
					}
				}
			};
			const cancelDrag = () => {
				dragRef.current = null;
				setDrag(null);
			};
			return react.createElement(
				"div",
				null,
				count > 1
					? react.createElement(
							"div",
							{
								style: { display: "flex", justifyContent: "center", gap: "6px", padding: "2px 0 6px" },
							},
							pages.map((_, index) =>
								react.createElement(
									"button",
									{
										key: index,
										type: "button",
										"aria-label": t("pager.pageLabel", { n: index + 1, total: count }),
										"aria-current": pageIndex === index ? "page" : void 0,
										onClick: () => onPageChange(clampIndex(index)),
										style: {
											width: "24px",
											height: "24px",
											padding: 0,
											border: "none",
											background: "transparent",
											cursor: "pointer",
											display: "inline-flex",
											alignItems: "center",
											justifyContent: "center",
										},
									},
									react.createElement("span", {
										"aria-hidden": true,
										style: {
											width: pageIndex === index ? "14px" : "6px",
											height: "6px",
											borderRadius: "999px",
											background: "var(--dsw-alias-label-secondary)",
											// 指示点的伸缩也走同一条非线性曲线：
											// 点按切换时宽度变化与页面滑动同节奏。
											transition: `width 180ms ${EASE_OUT}`,
										},
									}),
								),
							),
						)
					: null,
				react.createElement(
					"div",
					{
						ref: viewportRef,
						style: {
							position: "relative",
							overflow: "hidden",
							height: pageH !== null ? `${pageH}px` : void 0,
							// 高度过渡：切页/数据变化时区域随内容伸缩，而不是
							// 边框瞬间跳到新高度。减少动态效果时不插值。
							transition: heightTransition(reduced),
							touchAction: "pan-y",
							cursor: count > 1 ? "grab" : "default",
						},
						onPointerDown: onPointerDown,
						onPointerMove: onPointerMove,
						onPointerUp: finishDrag,
						onPointerCancel: cancelDrag,
					},
					pages.map((page, index) => {
						const active = index === pageIndex;
						const neighbor = drag !== null && index === clampIndex(pageIndex + drag.dir);
						const isLeaving = leaving !== null && index === leaving.index;
						const visible = active || neighbor || isLeaving;
						let transform;
						if (active && drag !== null) transform = `translateX(${drag.dx}px)`;
						else if (neighbor && drag !== null) {
							transform = `translateX(${drag.dir * 100}%) translateX(${drag.dx}px)`;
						}
						return react.createElement(
							"div",
							{
								key: index,
								ref: (node) => {
									pageRefs.current[index] = node;
								},
								style: {
									position: active ? "relative" : "absolute",
									top: 0,
									left: 0,
									width: "100%",
									alignSelf: "flex-start",
									visibility: visible ? "visible" : "hidden",
									pointerEvents: active ? "auto" : "none",
									zIndex: isLeaving ? 1 : void 0,
									transform,
									transition:
									drag === null && leaving === null ? pagerSlideTransition(reduced) : "none",
								},
							},
							page,
						);
					}),
				),
			);
		}

		/**
		 * 分模型堆叠柱状图（SVG）。series 为 host 端 fold 的
		 * { daily: [{date, models:[{model, cost}]}], monthly: [...] }；
		 * mode 切换按日 / 按月视图。柱高按金额比例，段色按模型名稳定分配。
		 */
		function UsageChart({ t, series, mode, onModeChange, width, peak, holiday, holidayLabel }) {
			const points = Array.isArray(mode === "daily" ? series.daily : series.monthly)
				? mode === "daily"
					? series.daily
					: series.monthly
				: [];
			const labelOf = (point) => (mode === "daily" ? point.date.slice(5) : point.month.slice(5));
			const fullLabelOf = (point) => (mode === "daily" ? point.date : point.month);

			const modelSet = new Set();
			for (const point of points) for (const entry of point.models) modelSet.add(entry.model);
			const models = [...modelSet].sort();
			// 高峰计费时段：整图红色系；法定节假日（全天低谷）：整图晴空蓝系。
			const palette =
				holiday === true
					? HOLIDAY_PALETTE
					: peak === true
						? PEAK_PALETTE
						// 8 色均在浅色 (#fdfefe) 与深色面板 (#232428) 上达到 3:1 非文本对比度 (WCAG 1.4.11)。
						: ["#2f6fed", "#7c5ce6", "#0d9488", "#c4670e", "#d14343", "#0891b2", "#d2551a", "#5a8f14"];
			const colorOf = (model) => palette[models.indexOf(model) % palette.length];
			const totalOf = (point) => point.models.reduce((sum, entry) => sum + entry.cost, 0);
			const maxTotal = Math.max(1, ...points.map(totalOf));

			const W = width;
			const H = 92;
			const labelH = 14;
			const chartH = H - labelH;
			const step = points.length > 0 ? W / points.length : W;
			const barW = Math.max(2, step * 0.72);

			const rects = [];
			points.forEach((point, i) => {
				const x = i * step + (step - barW) / 2;
				let y = H - labelH;
				for (const entry of point.models) {
					const height = Math.max(1, (entry.cost / maxTotal) * (chartH - 2));
					y -= height;
					rects.push(
						react.createElement(
							"rect",
							{
								key: `${i}-${entry.model}`,
								x: x.toFixed(2),
								y: y.toFixed(2),
								width: barW.toFixed(2),
								height: height.toFixed(2),
								fill: colorOf(entry.model),
								stroke: "var(--dsw-alias-bg-layer-1, var(--dsw-alias-bg-layer-2, #ffffff))",
								strokeWidth: 1,
								rx: 1,
							},
							react.createElement("title", null, `${entry.model}\n${fullLabelOf(point)}\n${formatCost(entry.cost)}`),
						),
					);
				}
			});
			const xLabels = [];
			points.forEach((point, i) => {
				const show = mode === "daily" ? i % 5 === 0 || i === points.length - 1 : true;
				if (!show) return;
				xLabels.push(
					react.createElement(
						"text",
						{
							key: `x-${i}`,
							x: (i * step + step / 2).toFixed(2),
							y: H - 2,
							fontSize: 8,
							fill: "var(--dsw-alias-label-secondary)",
							textAnchor: "middle",
						},
						labelOf(point),
					),
				);
			});

			const modeButton = (id, active) =>
				react.createElement(
					"button",
					{
						type: "button",
						"aria-pressed": active,
						onClick: () => onModeChange(id),
						style: {
							padding: "0 8px",
							borderRadius: "999px",
							cursor: "pointer",
							border: "1px solid var(--dsw-alias-separator-primary, var(--dsw-alias-border-l2))",
							background: active ? "var(--dsw-alias-interactive-bg-hover)" : "transparent",
							color: active ? "var(--dsw-alias-label-secondary)" : "var(--dsw-alias-label-secondary)",
							fontSize: "11px",
							lineHeight: "18px",
						},
					},
					id === "daily" ? t("chart.daily") : t("chart.monthly"),
				);

			return react.createElement(
				"div",
				{ style: { marginTop: "8px" } },
				react.createElement(
					"div",
					{ style: { display: "flex", alignItems: "center", gap: "8px" } },
					react.createElement(
						"span",
						{ style: { fontSize: "11px", color: "var(--dsw-alias-label-secondary)" } },
						t("chart.title"),
					),
					billingBadge(t, holiday === true ? "holiday" : peak === true ? "peak" : null, holidayLabel),
					react.createElement(
						"span",
						{ style: { marginLeft: "auto", display: "flex", gap: "4px" } },
						modeButton("daily", mode === "daily"),
						modeButton("monthly", mode === "monthly"),
					),
				),
				// 图表放在固定高度的相对定位容器里，SVG 绝对定位后铺满容器：
				// 它不再参与 width:max-content 的内在对宽计算（否则 SVG 宽 →
				// 面板宽 → SVG 宽会形成正反馈，把面板一直顶到可用上限）。
				// 坐标宽度 W 与容器实测宽度一致，显示时不拉伸变形。
				react.createElement(
					"div",
					{ style: { position: "relative", height: H, marginTop: "4px" } },
					react.createElement(
						"svg",
						{
							role: "img",
							"aria-label": t("chart.aria", {
								mode: mode === "daily" ? t("chart.daily") : t("chart.monthly"),
								count: String(points.length),
								detail: points.map((point) => {
									const total = totalOf(point);
									const parts = point.models.map((entry) => `${entry.model} ${formatCost(entry.cost)}`).join(", ");
									return `${fullLabelOf(point)} ${formatCost(total)}${parts === "" ? "" : ` (${parts})`}`;
								}).join("; "),
							}),
							viewBox: `0 0 ${W} ${H}`,
							width: "100%",
							height: H,
							preserveAspectRatio: "none",
							style: {
								position: "absolute",
								inset: 0,
								width: "100%",
								height: "100%",
								display: "block",
							},
						},
						rects,
						xLabels,
					),
				),
				react.createElement(
					"div",
					{
						style: {
							display: "flex",
							flexWrap: "wrap",
							gap: "4px 10px",
							marginTop: "6px",
							// 自动换行的图例不能反过来决定面板宽度（它的 max-content 是
							// 把所有模型排成一行的总宽）。宽度交给父级，自己只负责换行。
							width: 0,
							minWidth: "100%",
						},
					},
					models.map((model) => {
						const total = points.reduce(
							(sum, point) => sum + (point.models.find((entry) => entry.model === model)?.cost ?? 0),
							0,
						);
						return react.createElement(
							"span",
							{
								key: model,
								style: {
									display: "inline-flex",
									alignItems: "center",
									gap: "4px",
									fontSize: "10px",
									lineHeight: "14px",
									color: "var(--dsw-alias-label-secondary)",
								},
							},
							react.createElement("i", {
								"aria-hidden": true,
								style: {
									width: "8px",
									height: "8px",
									borderRadius: "2px",
									background: colorOf(model),
									display: "inline-block",
								},
							}),
							`${model.length > 0 ? model : t("balance.allModels")} ${formatCost(total)}`,
						);
					}),
				),
			);
		}

		/**
		 * 充值 IFRAME 居中弹窗：全屏遮罩 + 居中容器，右上角关闭按钮，
		 * 内嵌 platform.deepseek.com/top_up（不跳转页面）。经 portal 挂到
		 * document.body，避免被 InputBar 的层叠上下文裁剪。底部附「在新
		 * 窗口打开」备用链接（平台若阻止内嵌时仍可完成充值）。
		 */
		/**
		 * 模态弹窗的焦点管理：打开时把焦点移进弹窗，Tab/Shift+Tab 在弹窗内循环，
		 * Esc 关闭，卸载时把焦点还给触发元素（WCAG 2.4.3 / 2.1.2）。
		 */
		function useDialogFocus(onClose) {
			const boxRef = react.useRef(null);
			const closeRef = react.useRef(onClose);
			closeRef.current = onClose;
			react.useEffect(() => {
				const box = boxRef.current;
				if (box === null) return;
				const previous = document.activeElement;
				const focusable = () => [...box.querySelectorAll("button,[href],input,select,textarea,[tabindex]:not([tabindex='-1'])")]
					.filter((el) => el.disabled !== true && el.getAttribute("aria-hidden") !== "true" && el.getClientRects().length > 0);
				const first = focusable()[0] ?? box;
				if (typeof first.focus === "function") first.focus();
				const onKeyDown = (event) => {
					if (event.key === "Escape") {
						event.preventDefault();
						closeRef.current?.();
						return;
					}
					if (event.key !== "Tab" && event.key !== "Enter") return;
					if (event.key === "Tab") {
						const list = focusable();
						if (list.length === 0) {
							event.preventDefault();
							return;
						}
						const index = list.indexOf(document.activeElement);
						if (event.shiftKey && index <= 0) {
							event.preventDefault();
							list[list.length - 1].focus();
						} else if (!event.shiftKey && (index === -1 || index === list.length - 1)) {
							event.preventDefault();
							list[0].focus();
						}
					}
				};
				document.addEventListener("keydown", onKeyDown);
				return () => {
					document.removeEventListener("keydown", onKeyDown);
					if (previous instanceof HTMLElement && previous.isConnected) previous.focus();
				};
			}, []);
			return boxRef;
		}

		function TopupModal({ t, onClose }) {
			const boxRef = useDialogFocus(onClose);
			// 遮罩点击关闭；容器内点击不冒泡。
			const overlayStyle = {
				position: "fixed",
				inset: 0,
				zIndex: 1000,
				background: "rgba(0, 0, 0, 0.5)",
				display: "flex",
				alignItems: "center",
				justifyContent: "center",
				padding: "16px",
			};
			const boxStyle = {
				position: "relative",
				width: "min(420px, 94vw)",
				...dialogSurfaceStyle,
				border: "1px solid var(--dsw-alias-border-inverted)",
				borderRadius: "12px",
				display: "flex",
				flexDirection: "column",
				overflow: "hidden",
			};
			const closeStyle = {
				position: "absolute",
				top: "8px",
				right: "8px",
				zIndex: 2,
				width: "28px",
				height: "28px",
				display: "grid",
				placeItems: "center",
				border: "none",
				borderRadius: "999px",
				cursor: "pointer",
				background: "var(--dsw-alias-interactive-bg-hover)",
				color: "var(--dsw-alias-label-secondary)",
				fontSize: "14px",
				lineHeight: 1,
			};
			const openTopup = () => {
				window.open("https://platform.deepseek.com/top_up", "_blank", "noopener");
			};
			return reactDOM.createPortal(
				react.createElement(
					"div",
					{
						role: "dialog",
						className: "dshAbModal",
						"aria-modal": true,
						"aria-label": t("balance.topupTitle"),
						style: overlayStyle,
						onClick: onClose,
					},
					react.createElement(
						"div",
						{ ref: boxRef, tabIndex: -1, style: boxStyle, onClick: (event) => event.stopPropagation() },
						react.createElement(
							"div",
							{
								style: {
									display: "flex",
									alignItems: "center",
									gap: "8px",
									padding: "12px 40px 12px 16px",
									fontSize: "14px",
									fontWeight: 600,
									color: "var(--dsw-alias-label-primary)",
								},
							},
							t("balance.topupTitle"),
						),
						react.createElement(
							"button",
							{ type: "button", "aria-label": t("balance.topupClose"), style: closeStyle, onClick: onClose },
							"✕",
						),
						react.createElement(
							"p",
							{
								"aria-live": "polite",
								style: {
									margin: 0,
									padding: "0 16px 4px",
									fontSize: "12px",
									lineHeight: "18px",
									color: "var(--dsw-alias-label-secondary)",
								},
							},
							t("balance.topupNote"),
						),
						react.createElement(
							"div",
							{ style: { display: "flex", gap: "8px", padding: "8px 16px 16px" } },
							react.createElement(
								"button",
								{
									type: "button",
									onClick: openTopup,
									style: {
										flex: 1,
										padding: "7px 16px",
										borderRadius: "999px",
										cursor: "pointer",
										border: "1px solid var(--dsw-alias-brand-primary, #4d6bfe)",
										background: "var(--dshAb-primary-bg, var(--dsw-alias-brand-primary, #4d6bfe))",
										color: "var(--dshAb-primary-text, #fff)",
										fontSize: "13px",
										lineHeight: "20px",
									},
								},
								t("balance.topupOpenButton"),
							),
							react.createElement(
								"button",
								{
									type: "button",
									onClick: onClose,
									style: {
										padding: "7px 16px",
										borderRadius: "999px",
										cursor: "pointer",
										border: "1px solid var(--dsw-alias-separator-primary, var(--dsw-alias-border-l2))",
										background: "transparent",
										color: "var(--dsw-alias-label-secondary)",
										fontSize: "13px",
										lineHeight: "20px",
									},
								},
								t("balance.topupClose"),
							),
						),
					),
				),
				document.body,
			);
		}

		/**
		 * 平台未登录提示弹窗：本机浏览器扫描未命中有效令牌时自动弹出。
		 * 「前往登录」在新标签页打开平台登录页并开始轮询快扫；「手动输入
		 * 令牌」关闭弹窗并展开面板内的手动输入表单（不想登录时的备选）。
		 */
		function LoginPromptModal({ t, waiting, onClose, onGoLogin, onManual }) {
			const boxRef = useDialogFocus(onClose);
			const overlayStyle = {
				position: "fixed",
				inset: 0,
				zIndex: 1001,
				background: "rgba(0, 0, 0, 0.5)",
				display: "flex",
				alignItems: "center",
				justifyContent: "center",
				padding: "16px",
			};
			const boxStyle = {
				position: "relative",
				width: "min(420px, 94vw)",
				...dialogSurfaceStyle,
				border: "1px solid var(--dsw-alias-border-inverted)",
				borderRadius: "12px",
				display: "flex",
				flexDirection: "column",
				overflow: "hidden",
			};
			const closeStyle = {
				position: "absolute",
				top: "8px",
				right: "8px",
				zIndex: 2,
				width: "28px",
				height: "28px",
				display: "grid",
				placeItems: "center",
				border: "none",
				borderRadius: "999px",
				cursor: "pointer",
				background: "var(--dsw-alias-interactive-bg-hover)",
				color: "var(--dsw-alias-label-secondary)",
				fontSize: "14px",
				lineHeight: 1,
			};
			return reactDOM.createPortal(
				react.createElement(
					"div",
					{
						role: "dialog",
						className: "dshAbModal",
						"aria-modal": true,
						"aria-label": t("balance.loginPromptTitle"),
						style: overlayStyle,
						onClick: onClose,
					},
					react.createElement(
						"div",
						{ ref: boxRef, tabIndex: -1, style: boxStyle, onClick: (event) => event.stopPropagation() },
						react.createElement(
							"div",
							{
								style: {
									display: "flex",
									alignItems: "center",
									gap: "8px",
									padding: "12px 40px 12px 16px",
									fontSize: "14px",
									fontWeight: 600,
									color: "var(--dsw-alias-label-primary)",
								},
							},
							t("balance.loginPromptTitle"),
						),
						react.createElement(
							"button",
							{ type: "button", "aria-label": t("balance.topupClose"), style: closeStyle, onClick: onClose },
							"✕",
						),
						react.createElement(
							"p",
							{
								"aria-live": "polite",
								style: {
									margin: 0,
									padding: "0 16px 4px",
									fontSize: "12px",
									lineHeight: "18px",
									color: "var(--dsw-alias-label-secondary)",
								},
							},
							waiting ? t("balance.loginWaiting") : t("balance.loginPromptBody"),
						),
						react.createElement(
							"div",
							{ style: { display: "flex", gap: "8px", padding: "8px 16px 16px", flexWrap: "wrap" } },
							react.createElement(
								"button",
								{
									type: "button",
									disabled: waiting,
									onClick: () => (waiting ? void 0 : onGoLogin()),
									style: {
										flex: 1,
										minWidth: "120px",
										padding: "7px 16px",
										borderRadius: "999px",
										cursor: waiting ? "default" : "pointer",
										border: "1px solid var(--dsw-alias-brand-primary, #4d6bfe)",
										background: "var(--dshAb-primary-bg, var(--dsw-alias-brand-primary, #4d6bfe))",
										color: "var(--dshAb-primary-text, #fff)",
										fontSize: "13px",
										lineHeight: "20px",
										opacity: waiting ? 0.6 : 1,
									},
								},
								t("balance.loginGo"),
							),
							react.createElement(
								"button",
								{
									type: "button",
									onClick: onManual,
									style: {
										padding: "7px 16px",
										borderRadius: "999px",
										cursor: "pointer",
										border: "1px solid var(--dsw-alias-separator-primary, var(--dsw-alias-border-l2))",
										background: "transparent",
										color: "var(--dsw-alias-label-secondary)",
										fontSize: "13px",
										lineHeight: "20px",
									},
								},
								t("balance.manualFallback"),
							),
							react.createElement(
								"button",
								{
									type: "button",
									onClick: onClose,
									style: {
										padding: "7px 16px",
										borderRadius: "999px",
										cursor: "pointer",
										border: "1px solid var(--dsw-alias-separator-primary, var(--dsw-alias-border-l2))",
										background: "transparent",
										color: "var(--dsw-alias-label-secondary)",
										fontSize: "13px",
										lineHeight: "20px",
									},
								},
								t("balance.loginClose"),
							),
						),
					),
				),
				document.body,
			);
		}

		/**
		 * 语音设置内容（设置弹窗「语音」标签页主体，自身不再弹层）：
		 * 自动播报开关、TTS 后端（浏览器内置 / 自定义 API 经 host 代理）、
		 * 语音包 zip 导入 / 试听 / 清除，以及浏览器录音制作语音包并打包
		 * 下载分享。三视图：
		 *  - main：自动播报开关、TTS 后端、语音包行（当前激活 + 导入 + 一个「语音包管理」按钮）
		 *  - packs：语音包库（可滚动列表：点击切换激活、勾选多选移除、进入制作器）
		 *  - creator：制作语音包（语言选择 → 示例文本变化；逐段录音/导入；编译下载/应用）
		 */
		/**
		 * **旧 TTS 实现的 UI 开关（2026-11-16 归档，狐莉定的）。**
		 *
		 * 从今天起语音只有一条链路：`/api/api-balance/speech` → 本地 Breeze。
		 * 下面三块（TTS 后端选择、浏览器音色、语音包）都**不再渲染**，
		 * 但它们依赖的代码（playWebSpeech / playParts / 语音包存取 / 录制器）
		 * 全部原样保留——**归档不是删除**，要恢复把这个常量改成 true 就行。
		 *
		 * 为什么留着而不删：
		 *   · 语音包是狐莉自己录的东西，删掉等于扔掉她的产出
		 *   · 「浏览器自带 TTS」是没有 Breeze 时的唯一退路（`speakByBrowser` 还在用）
		 *   · 一整块 React 树改坏的风险，比留一个 false 高得多
		 */
		const LEGACY_VOICE_UI = false;

		/**
		 * 语音服务状态（2026-11-27）。
		 *
		 * 为什么要有这一块：她问过「能不能把 breeze-tts 这套配置打包进来」，
		 * 而这件事真正的缺口不是配置搬哪——**是看不见**。
		 *
		 * 2026-11-23 和 11-25 两次，Breeze 静默回落到 CPU 后端：
		 * 日志里只留一行 `backend: CPU`，外在表现只有「有点卡」。
		 * 判据（`develop/check-breeze-backend.mjs`）能喊，但那要有人跑 check-all；
		 * 界面上没有任何地方能一眼看到它现在跑在什么后端上。
		 *
		 * 这块只**报告**，不启停：启动/重启是 `systemctl --user` 的事，
		 * 让插件替外部服务管理器做那个，等于把「谁管这个服务」的答案搞糊。
		 */
		function VoiceServiceStatus({ t }) {
			const [state, setState] = react.useState(null);
			const [busy, setBusy] = react.useState(false);
			const load = react.useCallback((showBusy = true) => {
				if (showBusy) setBusy(true);
				fetch("/api/api-balance/voice-status", { cache: "no-store" })
					.then((r) => (r.ok ? r.json() : null))
					.then((d) => setState(d ?? { ok: false, reason: "http" }))
					.catch(() => setState({ ok: false, reason: "fetch" }))
					.finally(() => { if (showBusy) setBusy(false); });
			}, []);
			react.useEffect(() => {
				void load();
				const timer = window.setInterval(() => void load(false), 3000);
				return () => window.clearInterval(timer);
			}, [load]);

			const tone = (color) => ({ color, fontWeight: 600 });
			let summary = "…";
			let summaryColor = "var(--dsw-alias-label-secondary)";
			if (state !== null) {
				if (!state.reachable) {
					summary = t("voice.serviceUnreachable", { reason: state.reason ?? "?" });
					summaryColor = "var(--dshAb-danger-text)";
				} else if (state.degraded === true) {
					// **这一条是全部理由**：降级不报错，只变慢
					summary = t("voice.serviceDegraded", { backend: state.backend ?? "?" });
					summaryColor = "var(--dshAb-warn-text)";
				} else if (state.backend === null) {
					// 2026-12-23 她的要求：健康检查通过就是「正常」；别再括号补「后端没量到」，
					// 那既意义不明，又让「正常」看起来像有问题。
					summary = t("voice.serviceOkNoBackend");
					summaryColor = "var(--dshAb-ok-text)";
				} else {
					summary = t("voice.serviceOk", { backend: state.backend });
					summaryColor = "var(--dshAb-ok-text)";
				}
			}

			const row = (k, v) => react.createElement(
				"div",
				{ style: { display: "flex", justifyContent: "space-between", gap: "12px", fontSize: "11px", lineHeight: "18px" } },
				react.createElement("span", { style: { color: "var(--dsw-alias-label-secondary)" } }, k),
				react.createElement("span", { style: { color: "var(--dsw-alias-label-secondary, var(--dsw-alias-label-primary))" } }, v),
			);

			return react.createElement(
				"div",
				{ style: { display: "flex", flexDirection: "column", gap: "6px", padding: "10px 12px", border: "1px solid var(--dsw-alias-separator-primary, var(--dsw-alias-border-l2))", borderRadius: "6px" } },
				react.createElement(
					"div",
					{ style: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px" } },
					react.createElement("span", { style: { fontSize: "11px", fontWeight: 600 } }, t("voice.serviceTitle")),
					react.createElement(
						"button",
						{ type: "button", onClick: () => load(true), disabled: busy, style: { fontSize: "11px", padding: "2px 10px", borderRadius: "999px", border: "1px solid var(--dsw-alias-separator-primary, var(--dsw-alias-border-l2))", background: "transparent", color: "var(--dsw-alias-label-secondary, var(--dsw-alias-label-primary))", cursor: busy ? "default" : "pointer" } },
						t("voice.serviceRefresh"),
					),
				),
				react.createElement("span", { style: tone(summaryColor) }, summary),
				state !== null && state.reachable === true
					? react.createElement(
							react.Fragment,
							null,
							row(t("voice.serviceEndpoint"), state.endpoint ?? "?"),
							row(t("voice.serviceLatency"), `${state.latencyMs ?? "?"} ms`),
							state.health?.sample_rate ? row(t("voice.serviceSampleRate"), `${state.health.sample_rate} Hz`) : null,
						)
					: null,
			);
		}

		/**
		 * Breeze 模型 / 音色设置（2026-12-22）。
		 *
		 * 模型：默认（NixOS 的 DSH_VOICE_DEFAULT_MODEL / model wrapper）或自定义
		 * GGUF 路径；切换由 host 写 `DSH_VOICE_MODEL_STATE` 并重启 user 级
		 * breeze-tts，所以这里必须显示重启中的忙碌态。
		 * 音色：默认（NixOS 的 DSH_VOICE_ID）或自定义克隆（参考 WAV + 逐字文本）。
		 * 克隆音频只存在 DSH_HOME（0600），每次发给 Breeze；不写入项目或仓库。
		 */
		function BreezeVoiceSection({ t, section = "all" }) {
			const showModel = section === "model" || section === "all";
			const showVoice = section === "voice" || section === "all";
			const sectionStyle = { margin: "10px 16px 0" };
			const labelStyle = { fontSize: "11px", lineHeight: "16px", color: "var(--dsw-alias-label-secondary)", margin: 0 };
			const pillStyle = (active, disabled) => ({
				padding: "3px 12px",
				borderRadius: "999px",
				cursor: disabled ? "default" : "pointer",
				opacity: disabled ? 0.55 : 1,
				border: "1px solid var(--dsw-alias-separator-primary, var(--dsw-alias-border-l2))",
				background: active ? "var(--dsw-alias-interactive-bg-hover)" : "transparent",
				color: active ? "var(--dsw-alias-label-secondary)" : "var(--dsw-alias-label-secondary)",
				fontSize: "12px",
				lineHeight: "20px",
			});
			const inputStyle = {
				width: "100%",
				boxSizing: "border-box",
				minWidth: 0,
				padding: "4px 8px",
				borderRadius: "8px",
				border: "1px solid var(--dsw-alias-border-l3)",
				background: "var(--dsw-alias-bg-layer-2, transparent)",
				color: "var(--dsw-alias-label-primary)",
				fontSize: "12px",
				lineHeight: "18px",
			};
			const [config, setConfig] = react.useState(null);
			const [loading, setLoading] = react.useState(true);
			const [busy, setBusy] = react.useState("");
			const [error, setError] = react.useState("");
			const [notice, setNotice] = react.useState("");
			const [modelChoice, setModelChoice] = react.useState("__default__");
			const [cloneText, setCloneText] = react.useState("");
			const [cloneFile, setCloneFile] = react.useState(null);
			const [cloneInputKey, setCloneInputKey] = react.useState(0);
			const installPercent = (install) =>
				install !== null && typeof install === "object" && install.total > 0
					? Math.min(100, Math.floor((install.received / install.total) * 100))
					: 0;
			const applyManagedSnapshot = (data, fromPoll) => {
				const runtime = data?.runtime;
				if (runtime === null || typeof runtime !== "object" || runtime.external === true) return;
				const m = runtime.managed;
				if (m === null || typeof m !== "object") return;
				if (m.state === "error") {
					setBusy("");
					setError(serverErrorText(
						{ reason: m.errorCode, params: m.errorParams, error: m.error },
						t("voice.managedError", { detail: m.error ?? "?" }),
					));
					return;
				}
				if (m.state === "installing") {
					if (m.progress?.phase === "runtime-download") {
						setBusy(t("voice.managedRuntimeDownloading", { percent: installPercent(m.progress) }));
					} else if (m.progress?.phase === "runtime-extract") {
						setBusy(t("voice.managedExtracting"));
					} else if (data.model?.install?.phase !== "downloading" && data.model?.install?.phase !== "restarting") {
						setBusy(t("voice.managedInstalling"));
					}
					setError("");
					return;
				}
				if (m.state === "starting") {
					setBusy(t("voice.managedStarting"));
					setError("");
					return;
				}
				if (fromPoll && m.state === "running" && (data.model?.install ?? null) === null) {
					setBusy("");
					setError("");
					setNotice(t("voice.settingsSaved"));
				}
			};
			const applySnapshot = (data, fromPoll = false) => {
				if (data === null || typeof data !== "object") return;
				setConfig(data);
				if (data.model !== null && typeof data.model === "object") {
					if (data.model.mode === "variant" && typeof data.model.activeVariantId === "string") {
						setModelChoice(data.model.activeVariantId);
					} else {
						setModelChoice("__default__");
					}
					const install = data.model.install;
					if (install !== null && typeof install === "object") {
						if (install.phase === "error") {
							setBusy("");
							setError(serverErrorText(
								{ reason: install.errorCode, params: install.errorParams, error: install.error },
								t("voice.modelInstallFailed"),
							));
						} else if (install.phase === "restarting") {
							setBusy(t("voice.modelRestarting"));
						} else if (install.phase === "downloading") {
							setBusy(
								t("voice.modelDownloading", {
									variant: install.variantId ?? "",
									percent: installPercent(install),
								}),
							);
						}
					}
				}
				if (data.voice !== null && typeof data.voice === "object") {
					const clone = data.voice.clone;
					if (clone !== null && typeof clone === "object" && typeof clone.text === "string") {
						setCloneText(clone.text);
					}
				}
				applyManagedSnapshot(data, fromPoll);
			};
			const load = async () => {
				setLoading(true);
				try {
					const resp = await fetch("/api/api-balance/voice-config", { cache: "no-store" });
					const data = await resp.json().catch(() => null);
					if (!resp.ok || data === null || data.ok !== true) {
						throw new Error(serverErrorText(data, `HTTP ${resp.status}`));
					}
					applySnapshot(data);
				} catch (e) {
					setError(String(e?.message ?? e));
				} finally {
					setLoading(false);
				}
			};
			react.useEffect(() => {
				void load();
			}, []);
			// 后台下载/启动期间轮询配置；完成后自动清掉忙碌态。
			const installPhase = config?.model?.install?.phase;
			const installVariant = config?.model?.install?.variantId;
			const managedState = config?.runtime?.external === true ? null : config?.runtime?.managed?.state;
			const managedProgressPhase = config?.runtime?.managed?.progress?.phase;
			react.useEffect(() => {
				const modelActive = installPhase === "downloading" || installPhase === "restarting";
				const managedActive = managedState === "installing" || managedState === "starting" || managedProgressPhase !== void 0;
				if (!modelActive && !managedActive) return void 0;
				let cancelled = false;
				const poll = async () => {
					try {
						const resp = await fetch("/api/api-balance/voice-config", { cache: "no-store" });
						const data = await resp.json().catch(() => null);
						if (cancelled || !resp.ok || data === null || data.ok !== true) return;
						applySnapshot(data, true);
						const install = data.model?.install;
						const m = data.runtime?.external === true ? null : data.runtime?.managed;
						const still = install?.phase === "downloading"
							|| install?.phase === "restarting"
							|| m?.state === "installing"
							|| m?.state === "starting";
						const failed = install?.phase === "error" || m?.state === "error";
						if (!still) {
							setBusy("");
							if (!failed) {
								setError("");
								setNotice(t("voice.settingsSaved"));
							}
						}
					} catch {
						// 服务端重启/短暂不可达时继续轮询
					}
				};
				void poll();
				const timer = window.setInterval(poll, 1000);
				return () => {
					cancelled = true;
					window.clearInterval(timer);
				};
			}, [installPhase, installVariant, managedState, managedProgressPhase]);
			const postConfig = async (payload, busyLabel) => {
				setBusy(busyLabel);
				setError("");
				setNotice("");
				let pendingDownload = false;
				try {
					const resp = await fetch("/api/api-balance/voice-config", {
						method: "POST",
						headers: { "content-type": "application/json" },
						body: JSON.stringify(payload),
					});
					const data = await resp.json().catch(() => null);
					if (!resp.ok || data === null || data.ok !== true) {
						throw new Error(serverErrorText(data, `HTTP ${resp.status}`));
					}
					applySnapshot(data);
					if (resp.status === 202 || data.pending === true) {
						pendingDownload = true;
					} else {
						setNotice(t("voice.settingsSaved"));
					}
				} catch (e) {
					setError(String(e?.message ?? e));
				} finally {
					if (!pendingDownload) setBusy("");
				}
			};
			const postManaged = (action) => {
				if (busy !== "") return;
				const labels = {
					install: t("voice.managedInstalling"),
					start: t("voice.managedStarting"),
					restart: t("voice.managedStarting"),
					stop: t("voice.managedStopBtn"),
				};
				const payload = { managedAction: action };
				if (action === "install") payload.acceptLicense = true;
				void postConfig(payload, labels[action] ?? "");
			};

			const applyModel = () => {
				if (busy !== "") return;
				if (modelChoice === "__default__") {
					void postConfig({ modelMode: "default" }, t("voice.modelRestarting"));
					return;
				}
				void postConfig({ modelMode: "variant", variantId: modelChoice }, t("voice.modelRestarting"));
			};
			const uploadClone = async () => {
				if (busy !== "") return;
				if (cloneFile === null) {
					setError(t("voice.cloneAudioRequired"));
					return;
				}
				if (cloneText.trim() === "") {
					setError(t("voice.cloneTextRequired"));
					return;
				}
				setBusy(t("voice.cloneSaving"));
				setError("");
				setNotice("");
				try {
					const form = new FormData();
					form.append("text", cloneText.trim());
					form.append("audio", cloneFile, cloneFile.name || "reference.wav");
					const resp = await fetch("/api/api-balance/voice-clone", { method: "POST", body: form });
					const data = await resp.json().catch(() => null);
					if (!resp.ok || data === null || data.ok !== true) {
						throw new Error(serverErrorText(data, `HTTP ${resp.status}`));
					}
					applySnapshot(data);
					setCloneFile(null);
					setCloneInputKey((value) => value + 1);
					setNotice(t("voice.cloneSaved"));
				} catch (e) {
					setError(String(e?.message ?? e));
				} finally {
					setBusy("");
				}
			};
			const removeClone = async () => {
				if (busy !== "") return;
				setBusy(t("voice.voiceSaving"));
				setError("");
				setNotice("");
				try {
					const resp = await fetch("/api/api-balance/voice-clone", { method: "DELETE" });
					const data = await resp.json().catch(() => null);
					if (!resp.ok || data === null || data.ok !== true) {
						throw new Error(serverErrorText(data, `HTTP ${resp.status}`));
					}
					applySnapshot(data);
					setCloneFile(null);
					setCloneInputKey((value) => value + 1);
					setCloneText("");
					setNotice(t("voice.cloneRemoved"));
				} catch (e) {
					setError(String(e?.message ?? e));
				} finally {
					setBusy("");
				}
			};
			if (loading && config === null) {
				return react.createElement(
					"div",
					{ style: sectionStyle },
					react.createElement("p", { style: labelStyle }, t("voice.configLoading")),
				);
			}
			const model = config?.model ?? {};
			const voice = config?.voice ?? {};
			const choices = Array.isArray(model.choices) ? model.choices : [];
			const defaultName = typeof model.defaultName === "string" ? model.defaultName : "";
			const defaultVoiceId = typeof voice.defaultVoiceId === "string" ? voice.defaultVoiceId : "";
			const clone = voice.clone !== null && typeof voice.clone === "object" ? voice.clone : null;
			const runtimeInfo =
				config?.runtime !== null && typeof config?.runtime === "object" ? config.runtime : null;
			const managedInfo =
				runtimeInfo?.managed !== null && typeof runtimeInfo?.managed === "object" ? runtimeInfo.managed : null;
			// Plugin-managed Breeze is the only mode that exposes Breeze configuration.
			// External/NixOS services are configured through env/config file instead.
			const managed = runtimeInfo?.external === true ? null : managedInfo;
			const showModelControls =
				managedInfo === null ? model.canSwitch === true : managedInfo.enabled === true && model.canSwitch === true;
			const declarative = runtimeInfo?.config?.declarative === true || managedInfo?.declarative === true;
			const showAgentPrompt =
				managedInfo !== null &&
				managedInfo.enabled !== true &&
				declarative !== true;
			const managedButton = (label, action) => react.createElement(
				"button",
				{
					type: "button",
					disabled: busy !== "",
					onClick: () => postManaged(action),
					style: pillStyle(false, busy !== ""),
				},
				label,
			);
			let managedPanel = null;
			if (managed !== null) {
				let body = null;
				if (!managed.supported) {
					body = react.createElement(
						"p",
						{ style: { ...labelStyle, marginTop: "4px" } },
						managed.reason === "nixos"
							? t("voice.managedNixosHint")
							: t("voice.managedUnsupported", {
									platform: managed.platform ?? "?",
									arch: managed.arch ?? "?",
								}),
					);
				} else {
					const active = managed.state === "installing" || managed.state === "starting";
					const stateLabel =
						managed.state === "running"
							? t("voice.managedRunning")
							: managed.state === "error"
								? ""
								: managed.installed
									? t("voice.managedStopped")
									: t("voice.managedNotInstalled");
					const description = managed.enabled
						? react.createElement(
								"p",
								{ style: { ...labelStyle, marginTop: "4px" } },
								`${t("voice.managedVersion")}：${managed.version ?? "?"} · ${t("voice.managedEndpoint")}：${managed.endpoint ?? "?"}${stateLabel !== "" ? ` · ${stateLabel}` : ""}`,
							)
						: react.createElement(
								"p",
								{ style: { ...labelStyle, marginTop: "4px" } },
								t("voice.managedInstallDesc"),
							);
					let buttons = null;
					if (!active) {
						if (managed.enabled) {
							buttons = react.createElement(
								"div",
								{ style: { display: "flex", gap: "8px", marginTop: "6px", flexWrap: "wrap" } },
								managedButton(t("voice.managedRestartBtn"), "restart"),
								managedButton(t("voice.managedStopBtn"), "stop"),
							);
						} else if (managed.installed) {
							buttons = react.createElement(
								"div",
								{ style: { display: "flex", gap: "8px", marginTop: "6px", flexWrap: "wrap" } },
								managedButton(t("voice.managedStartBtn"), "start"),
							);
						} else {
							buttons = react.createElement(
								"div",
								{ style: { display: "flex", gap: "8px", marginTop: "6px", flexWrap: "wrap" } },
								managedButton(t("voice.managedInstallBtn"), "install"),
							);
						}
					}
					body = react.createElement(react.Fragment, null, description, buttons);
				}
				managedPanel = react.createElement(
					"div",
					{
						style: {
							marginTop: "8px",
							padding: "8px 10px",
							border: "1px solid var(--dsw-alias-separator-primary, var(--dsw-alias-border-l2))",
							borderRadius: "6px",
						},
					},
					react.createElement(
						"p",
						{ style: { ...labelStyle, fontWeight: 600, color: "var(--dsw-alias-label-secondary)" } },
						t("voice.managedTitle"),
					),
					body,
				);
			}
			const agentPromptText = t("voice.agentPromptText", {
				platform: managedInfo?.platform ?? "?",
				configPath: runtimeInfo?.config?.path ?? "~/.config/dsh-api-balance/config.json",
			});
			const agentPromptPanel = showAgentPrompt && managedInfo !== null
				? react.createElement(
						"div",
						{
							style: {
								marginTop: "8px",
								padding: "8px 10px",
								border: "1px solid var(--dsw-alias-separator-primary, var(--dsw-alias-border-l2))",
								borderRadius: "6px",
							},
						},
						react.createElement(
							"p",
							{ style: { ...labelStyle, fontWeight: 600, color: "var(--dsw-alias-label-secondary)" } },
							t("voice.agentPromptTitle"),
						),
						react.createElement("p", { style: { ...labelStyle, marginTop: "4px" } }, t("voice.agentPromptDesc")),
						react.createElement("textarea", {
							readOnly: true,
							"aria-label": t("voice.agentPromptTitle"),
							value: agentPromptText,
							rows: 10,
							onFocus: (event) => event.target.select(),
							style: {
								...inputStyle,
								marginTop: "4px",
								fontFamily: "inherit",
								fontSize: "11px",
								lineHeight: "16px",
								resize: "vertical",
							},
						}),
						react.createElement(
							"div",
							{ style: { display: "flex", gap: "8px", marginTop: "4px", flexWrap: "wrap" } },
							react.createElement(
								"button",
								{
									type: "button",
									onClick: () => {
										const done = (ok) => {
											if (ok) setNotice(t("voice.agentPromptCopied"));
											else setError(t("voice.agentPromptCopyFailed"));
										};
										if (navigator.clipboard?.writeText !== void 0) {
											navigator.clipboard.writeText(agentPromptText).then(() => done(true)).catch(() => done(false));
										} else {
											done(false);
										}
									},
									style: pillStyle(false, false),
								},
								t("voice.agentPromptCopy"),
							),
						),
					)
				: null;
			const activeModelLabel =
				model.mode === "variant"
					? typeof model.activeLabel === "string" && model.activeLabel !== ""
						? model.activeLabel
						: typeof model.activeVariantId === "string"
							? model.activeVariantId
							: "?"
					: model.mode === "custom"
						? typeof model.activePath === "string"
							? model.activePath
							: "?"
						: `${t("voice.modelDefaultShort")}${defaultName ? `（${defaultName}）` : ""}`;
			const activeVoiceLabel =
				voice.mode === "clone"
					? t("voice.cloneActiveShort")
					: defaultVoiceId !== ""
						? t("voice.voiceDefaultShort")
						: t("voice.autoVoice");
			const modelHint =
				showModelControls
					? t("voice.modelRestartHintManaged")
					: managedInfo === null && model.canSwitch === true
						? t("voice.modelRestartHint")
						: "";
			return react.createElement(
				"div",
				{ style: sectionStyle },
				react.createElement(
					"p",
					{ style: { ...labelStyle, fontWeight: 600, color: "var(--dsw-alias-label-secondary)" } },
					section === "model"
						? t("voice.panelModelTitle")
						: section === "voice"
							? t("voice.panelVoiceTitle")
							: t("voice.breezeSectionTitle"),
				),
				showModel ? react.createElement(
					react.Fragment,
					null,
				managedPanel,
				agentPromptPanel,
				react.createElement(
					"p",
					{ style: { ...labelStyle, marginTop: "4px" } },
					`${t("voice.modelCurrent")}：${activeModelLabel}`,
				),
				showModelControls ? react.createElement(
					react.Fragment,
					null,
				react.createElement(
					"p",
					{ style: { ...labelStyle, marginTop: "6px" } },
					t("voice.modelLabel"),
				),
				react.createElement(
					"select",
					{
						"aria-label": t("voice.modelLabel"),
						value: modelChoice,
						onChange: (event) => setModelChoice(event.target.value),
						disabled: busy !== "" || model.canSwitch !== true,
						style: { ...inputStyle, marginTop: "4px" },
					},
					react.createElement(
						"option",
						{ value: "__default__" },
						`${t("voice.modelDefaultOption")}${defaultName ? `（${defaultName}）` : ""}`,
					),
					...choices
						.filter((choice) => choice.isDefault !== true && choice.id !== "default")
						.map((choice) =>
							react.createElement(
								"option",
								{ key: choice.id, value: choice.id },
								`${choice.label}${typeof choice.sizeBytes === "number" && choice.sizeBytes > 0
									? `（${(choice.sizeBytes / 1e9).toFixed(2)} GB）`
									: ""}`,
							),
						),
				),
				react.createElement(
					"div",
					{ style: { display: "flex", gap: "8px", alignItems: "center", marginTop: "4px", flexWrap: "wrap" } },
					react.createElement(
						"button",
						{
							type: "button",
							disabled: busy !== "" || model.canSwitch !== true,
							onClick: applyModel,
							style: pillStyle(false, busy !== "" || model.canSwitch !== true),
						},
						busy !== "" ? t("voice.modelWorking") : t("voice.modelApply"),
					),
				),
				react.createElement(
					"p",
					{ style: { ...labelStyle, marginTop: "4px" } },
					modelHint !== "" ? modelHint : " ",
				),
				) : null,
				) : null,
				showVoice ? react.createElement(
					react.Fragment,
					null,
				react.createElement(
					"p",
					{ style: { ...labelStyle, marginTop: "10px" } },
					t("voice.voiceLabelMode"),
				),
				react.createElement(
					"p",
					{ style: { ...labelStyle, marginTop: "4px" } },
					`${t("voice.voiceCurrent")}：${activeVoiceLabel}`,
				),
				react.createElement(
					"div",
					{ style: { display: "flex", gap: "8px", alignItems: "center", marginTop: "4px", flexWrap: "wrap" } },
					react.createElement(
						"button",
						{
							type: "button",
							disabled: busy !== "" || voice.mode === "default",
							onClick: () => void postConfig({ voiceMode: "default" }, t("voice.voiceSaving")),
							style: pillStyle(voice.mode === "default", busy !== "" || voice.mode === "default"),
						},
						t("voice.useDefaultVoice"),
					),
					clone !== null
						? react.createElement(
								"button",
								{
									type: "button",
									disabled: busy !== "" || voice.mode === "clone",
									onClick: () => void postConfig({ voiceMode: "clone" }, t("voice.voiceSaving")),
									style: pillStyle(voice.mode === "clone", busy !== "" || voice.mode === "clone"),
								},
								t("voice.useSavedClone"),
							)
						: null,
				),
				clone !== null
					? react.createElement(
							"p",
							{ style: { ...labelStyle, marginTop: "4px" } },
							`${t("voice.cloneSavedInfo")}：${clone.fileName}（${t("voice.cloneTextChars", { n: clone.text.length })}）`,
						)
					: null,
				react.createElement(
					"p",
					{ style: { ...labelStyle, marginTop: "8px" } },
					t("voice.cloneSectionTitle"),
				),
				react.createElement(
					"p",
					{ style: { ...labelStyle, marginTop: "2px" } },
					t("voice.cloneAudioHint"),
				),
				react.createElement("input", {
					key: cloneInputKey,
					"aria-label": t("voice.cloneAudioHint"),
					type: "file",
					accept: ".wav,audio/wav,audio/x-wav",
					disabled: busy !== "",
					onChange: (event) => {
						const file = event.target.files && event.target.files[0] ? event.target.files[0] : null;
						if (file !== null && !/\.wav$/i.test(file.name ?? "")) {
							setCloneFile(null);
							setError(t("voice.cloneWavOnly"));
							return;
						}
						setError("");
						setCloneFile(file);
					},
					style: { ...inputStyle, marginTop: "4px" },
				}),
				react.createElement("textarea", {
					"aria-label": t("voice.cloneTextPlaceholder"),
					value: cloneText,
					onChange: (event) => setCloneText(event.target.value),
					placeholder: t("voice.cloneTextPlaceholder"),
					disabled: busy !== "",
					rows: 2,
					style: { ...inputStyle, marginTop: "4px", resize: "vertical", fontFamily: "inherit" },
				}),
				react.createElement(
					"div",
					{ style: { display: "flex", gap: "8px", alignItems: "center", marginTop: "4px", flexWrap: "wrap" } },
					react.createElement(
						"button",
						{
							type: "button",
							disabled: busy !== "",
							onClick: uploadClone,
							style: pillStyle(false, busy !== ""),
						},
						busy === t("voice.cloneSaving") ? t("voice.cloneSaving") : t("voice.cloneSave"),
					),
					clone !== null
						? react.createElement(
								"button",
								{
									type: "button",
									disabled: busy !== "",
									onClick: removeClone,
									style: pillStyle(false, busy !== ""),
								},
								t("voice.cloneRemove"),
							)
						: null,
				),
				react.createElement(
					"p",
					{ style: { ...labelStyle, marginTop: "4px" } },
					t("voice.cloneKeepHint"),
				),
				) : null,
				busy !== ""
					? react.createElement("p", { style: { ...labelStyle, marginTop: "4px", color: "var(--dsw-alias-label-secondary)" } }, busy)
					: null,
				error !== ""
					? react.createElement("p", { style: { ...labelStyle, marginTop: "4px", color: "var(--dshAb-danger-text)" } }, error)
					: null,
				notice !== ""
					? react.createElement("p", { style: { ...labelStyle, marginTop: "4px", color: "var(--dsw-alias-label-secondary)" } }, notice)
					: null,
			);
		}

		function VoiceSettingsModal({
			t,
			autoOn,
			onToggleAuto,
			ttsCfg,
			onTtsChange,
			packs,
			activeId,
			packBusy,
			packMessage,
			onImportFile,
			onActivate,
			onRemovePacks,
			onAudition,
			onTestTts,
			recordings,
			greetingSlots,
			greetingRecordings,
			onAddGreeting,
			onRemoveGreeting,
			onStartGreetingRecording,
			onImportGreeting,
			onPlayGreeting,
			onDeleteGreetingRec,
			recordedCount,
			recordingKey,
			onStartRecording,
			onStopRecording,
			onPlayRecording,
			onDeleteRecording,
			onImportSegmentFile,
			onCompileInstall,
			editConfirmOpen,
			onConfirmEdit,
			onCancelEdit,
			packNameInput,
			onPackNameInput,
			packLangInput,
			onPackLangInput,
			onDownloadPack,
			uiLocale,
			onClose,
		}) {
			const [viewMode, setViewMode] = react.useState("main");
			const [voiceTab, setVoiceTab] = react.useState("model");
			const [selectedIds, setSelectedIds] = react.useState([]);
			const [expandedId, setExpandedId] = react.useState(null);
			// 本机音色表（远程音色异步注册，监听 voiceschanged 保持最新）。音色列表与
			// 「当前会用哪个」都要看得见——「文本是普通话、声音是粤语」这种错话，
			// 只有把它显示出来才可能被人发现。
			const [voices, setVoices] = react.useState([]);
			react.useEffect(() => {
				if (typeof window === "undefined" || window.speechSynthesis === void 0) return void 0;
				const synth = window.speechSynthesis;
				const sync = () => {
					try {
						setVoices(synth.getVoices() ?? []);
					} catch {
						setVoices([]);
					}
				};
				sync();
				try {
					synth.addEventListener("voiceschanged", sync);
				} catch {
					// 不支持事件则只在挂载时读一次
				}
				return () => {
					try {
						synth.removeEventListener("voiceschanged", sync);
					} catch {
						// 忽略
					}
				};
			}, []);
			const activeVoice = voices.length > 0 ? chooseVoice(voices, uiLocale, ttsCfg !== null && typeof ttsCfg === "object" ? ttsCfg.voiceName : "", true).voice : null;
			// 弹层外壳（overlay / box / close）由 SettingsModal 统一提供。
			const sectionStyle = { margin: "10px 16px 0" };
			const labelStyle = { fontSize: "11px", lineHeight: "16px", color: "var(--dsw-alias-label-secondary)", margin: 0 };
			const pillStyle = (active) => ({
				padding: "3px 12px",
				borderRadius: "999px",
				cursor: "pointer",
				border: "1px solid var(--dsw-alias-separator-primary, var(--dsw-alias-border-l2))",
				background: active ? "var(--dsw-alias-interactive-bg-hover)" : "transparent",
				color: active ? "var(--dsw-alias-label-secondary)" : "var(--dsw-alias-label-secondary)",
				fontSize: "12px",
				lineHeight: "20px",
			});
			const inputStyle = {
				flex: 1,
				minWidth: 0,
				padding: "4px 8px",
				borderRadius: "8px",
				border: "1px solid var(--dsw-alias-border-l3)",
				background: "var(--dsw-alias-bg-layer-2, transparent)",
				color: "var(--dsw-alias-label-primary)",
				fontSize: "12px",
				lineHeight: "18px",
			};
			const activePack = Array.isArray(packs) ? packs.find((pack) => pack.id === activeId) ?? null : null;
			
			const sampleOf = (key) => {
				const table = VOICEPACK_SAMPLE_TEXTS[packLangInput] ?? VOICEPACK_SAMPLE_TEXTS["zh-CN"];
				return typeof table[key] === "string" ? table[key] : key;
			};
			// 语音试听：展开的语音包展示其全部支持音频，逐条播放。
			const auditionKeys = (pack) => {
				const keys = [];
				const segments = pack.segments !== null && typeof pack.segments === "object" ? pack.segments : {};
				for (const key of Object.keys(segments)) {
					if (key.startsWith("greet")) continue;
					keys.push({ kind: "segment", key });
				}
				const greetings = Array.isArray(pack.greetings) ? pack.greetings : [];
				greetings.forEach((greeting, index) => {
					if (greeting !== null && typeof greeting === "object" && typeof greeting.url === "string") {
						keys.push({ kind: "greeting", index, url: greeting.url });
					}
				});
				return keys;
			};
			const packRow = (pack) => {
				const expanded = expandedId === pack.id;
				const entries = expanded ? auditionKeys(pack) : [];
				return react.createElement(
					react.Fragment,
					{ key: pack.id },
					react.createElement(
						"div",
						{
							style: {
								display: "flex",
								gap: "8px",
								alignItems: "center",
								padding: "5px 8px",
								borderRadius: "8px",
								cursor: "pointer",
								background: pack.id === activeId ? "var(--dsw-alias-interactive-bg-hover)" : "transparent",
							},
							onClick: () => onActivate(pack.id),
						},
						react.createElement(
							"button",
							{
								type: "button",
								"aria-label": t("voice.auditionToggle"),
								"aria-expanded": expanded,
								onClick: (event) => {
									event.stopPropagation();
									setExpandedId(expanded ? null : pack.id);
								},
								style: {
									width: "18px",
									height: "18px",
									padding: 0,
									border: "none",
									background: "transparent",
									cursor: "pointer",
									color: "var(--dsw-alias-label-secondary)",
									fontSize: "10px",
									lineHeight: "18px",
									textAlign: "center",
								},
							},
							expanded ? "▾" : "▸",
						),
						react.createElement("input", {
							type: "checkbox",
							checked: selectedIds.includes(pack.id),
							onClick: (event) => event.stopPropagation(),
							onChange: (event) => {
								setSelectedIds((current) =>
									event.target.checked ? [...current, pack.id] : current.filter((id) => id !== pack.id),
								);
							},
						}),
						react.createElement(
							"span",
							{
								style: {
									flex: 1,
									minWidth: 0,
									overflow: "hidden",
									textOverflow: "ellipsis",
									whiteSpace: "nowrap",
									fontSize: "12px",
									lineHeight: "18px",
									color: "var(--dsw-alias-label-secondary)",
								},
							},
							pack.name,
						),
						react.createElement(
							"span",
							{ style: { fontSize: "11px", lineHeight: "16px", color: "var(--dsw-alias-label-secondary)" } },
							pack.lang,
						),
						pack.id === activeId
							? react.createElement(
									"span",
									{ style: { fontSize: "11px", lineHeight: "16px", color: "var(--dsw-alias-brand-primary, #4d6bfe)" } },
									t("voice.activeMark"),
								)
							: null,
					),
					expanded
						? react.createElement(
								"div",
								{
									style: {
										margin: "0 8px 4px 34px",
										display: "flex",
										flexDirection: "column",
										gap: "2px",
										maxHeight: "160px",
										overflowY: "auto",
									},
								},
								entries.length === 0
									? react.createElement(
											"p",
											{ style: { ...labelStyle, padding: "2px 0" } },
											t("voice.auditionEmpty"),
										)
									: entries.map((entry, index) =>
											react.createElement(
												"div",
												{
													key: `${entry.kind}-${entry.key ?? index}`,
													style: { display: "flex", gap: "8px", alignItems: "center" },
												},
												react.createElement(
													"button",
													{
														type: "button",
														"aria-label": t("voice.test"),
														onClick: () => {
															const url =
																entry.kind === "greeting"
																	? entry.url
																	: pack.segments?.[entry.key]?.url;
															if (typeof url === "string" && url.length > 0) onAudition(url);
														},
														style: {
															width: "20px",
															height: "18px",
															padding: 0,
															border: "none",
															background: "transparent",
															cursor: "pointer",
															color: "var(--dsw-alias-label-secondary)",
															fontSize: "10px",
															lineHeight: "18px",
															textAlign: "center",
														},
													},
													"▶",
												),
												react.createElement(
													"span",
													{ style: { fontSize: "11px", lineHeight: "16px", color: "var(--dsw-alias-label-secondary)" } },
													entry.kind === "greeting"
														? t("voice.greetingLabel", { n: entry.index + 1 })
														: t(`voice.seg.${entry.key}`),
												),
											),
										),
							)
						: null,
				);
			};
			const backButton = (mode) =>
				react.createElement(
					"button",
					{ type: "button", onClick: () => setViewMode(mode), style: { ...pillStyle(false), marginTop: "6px" } },
					t("voice.back"),
				);
			return react.createElement(
				react.Fragment,
				null,
				react.createElement(
					"div",
					{
						style: {
							display: "flex",
							alignItems: "center",
							gap: "8px",
							padding: "4px 16px 0",
							fontSize: "13px",
							fontWeight: 600,
							color: "var(--dsw-alias-label-primary)",
						},
					},
					viewMode === "main" ? t("voice.title") : viewMode === "packs" ? t("voice.packListTitle") : t("voice.recorderLabel"),
				),
				viewMode === "main"
					? react.createElement(
							"div",
							{
								role: "tablist",
								"aria-label": t("voice.tabsAria"),
								style: {
									display: "flex",
									gap: "4px",
									margin: "8px 16px 0",
									padding: "3px",
									borderRadius: "10px",
									border: "1px solid var(--dsw-alias-separator-primary, var(--dsw-alias-border-l2))",
								},
							},
							...["model", "voice", "speech"].map((tab) =>
								react.createElement(
									"button",
									{
										key: tab,
										type: "button",
										role: "tab",
										"aria-selected": voiceTab === tab,
										onClick: () => setVoiceTab(tab),
										style: {
											flex: 1,
											padding: "4px 0",
											borderRadius: "7px",
											border: "none",
											cursor: "pointer",
											font: "inherit",
											fontSize: "12px",
											lineHeight: "20px",
											fontWeight: voiceTab === tab ? 600 : 500,
											background: voiceTab === tab ? "var(--dsw-alias-interactive-bg-hover)" : "transparent",
											color: voiceTab === tab
												? "var(--dsw-alias-label-primary)"
												: "var(--dsw-alias-label-secondary)",
										},
									},
									t(`voice.tab${tab[0].toUpperCase()}${tab.slice(1)}`),
								),
							),
						)
					: null,
						viewMode !== "main"
							? null
							: react.createElement(
									react.Fragment,
									null,
									// **服务状态放最前**（2026-11-27）：它是这一页里唯一
									// 会「悄悄退一档却不报错」的东西，值得第一眼看到。
									voiceTab === "model" && react.createElement(
										"div",
										{ style: sectionStyle },
										react.createElement(VoiceServiceStatus, { t }),
									),
									// Breeze 模型与克隆音色（默认 / 自定义）
									(voiceTab === "model" || voiceTab === "voice")
										? react.createElement(BreezeVoiceSection, {
												t,
												section: voiceTab === "voice" ? "voice" : "model",
											})
										: null,
									// 自动播报开关
									voiceTab === "speech" && react.createElement(
										"div",
										{ style: sectionStyle },
										react.createElement("p", { style: labelStyle }, t("voice.autoLabel")),
										react.createElement(
											"button",
											{
												type: "button",
												"aria-pressed": autoOn,
												onClick: onToggleAuto,
												style: { ...pillStyle(autoOn), marginTop: "4px" },
											},
											autoOn ? t("balance.speechOn") : t("balance.speechOff"),
										),
										react.createElement(
											"p",
											{ style: { ...labelStyle, marginTop: "4px" } },
											t("voice.greetingHint"),
										),
									),
									// 每轮结束自动朗读（2026-11-15 她要的）
									voiceTab === "speech" && react.createElement(
										"div",
										{ style: sectionStyle },
										react.createElement("p", { style: labelStyle }, t("voice.autoReadLabel")),
										react.createElement(
											"button",
											{
												type: "button",
												"aria-pressed": ttsCfg.autoRead === true,
												onClick: () => onTtsChange({ ...ttsCfg, autoRead: !(ttsCfg.autoRead === true) }),
												style: { ...pillStyle(ttsCfg.autoRead === true), marginTop: "4px" },
											},
											ttsCfg.autoRead === true ? t("voice.autoReadOn") : t("voice.autoReadOff"),
										),
										react.createElement(
											"p",
											{ style: { ...labelStyle, marginTop: "4px" } },
											t("voice.autoReadHint"),
										),
									),
									// 朗读速度（2026-11-15 她要的）
									//
									// 用**固定档位按钮**而不是滑块：手机上滑块拖不准，
									// 而她说「固定档位」，按钮组正好。
									// 只影响前端 audio.playbackRate —— Breeze 文档明说 speed 是 ignored。
									voiceTab === "speech" && react.createElement(
										"div",
										{ style: sectionStyle },
										react.createElement("p", { style: labelStyle }, t("voice.speedLabel")),
										react.createElement(
											"div",
											{ style: { display: "flex", gap: "6px", marginTop: "6px", flexWrap: "wrap" } },
											...[1, 1.5, 2, 2.5, 3].map((r) =>
												react.createElement(
													"button",
													{
														key: String(r),
														type: "button",
														"aria-pressed": (ttsCfg.speakRate ?? 1) === r,
														onClick: () => onTtsChange({ ...ttsCfg, speakRate: r }),
														style: pillStyle((ttsCfg.speakRate ?? 1) === r),
													},
													r === 1 ? t("voice.speedNormal") : `${r}×`,
												),
											),
										),
										react.createElement(
											"p",
											{ style: { ...labelStyle, marginTop: "4px" } },
											t("voice.speedHint"),
										),
									),
									// 回落浏览器语音（2026-11-16 她要的）
									//
									// 默认关：Breeze 连不上时**不换声音**，弹通知气泡说明原因。
									// 打开后 Breeze 挂了会用浏览器自带 TTS 念——音色不一样，
									// 所以那也是一次显式告知（toast），不是静默替换。
									voiceTab === "speech" && react.createElement(
										"div",
										{ style: sectionStyle },
										react.createElement("p", { style: labelStyle }, t("voice.fallbackLabel")),
										react.createElement(
											"button",
											{
												type: "button",
												"aria-pressed": ttsCfg.fallbackBrowser === true,
												onClick: () => onTtsChange({
													...ttsCfg,
													fallbackBrowser: !(ttsCfg.fallbackBrowser === true),
												}),
												style: { ...pillStyle(ttsCfg.fallbackBrowser === true), marginTop: "4px" },
											},
											ttsCfg.fallbackBrowser === true ? t("voice.fallbackOn") : t("voice.fallbackOff"),
										),
										react.createElement(
											"p",
											{ style: { ...labelStyle, marginTop: "4px" } },
											ttsCfg.fallbackBrowser === true
												? t("voice.fallbackOnHint")
												: t("voice.fallbackOffHint"),
										),
									),
									// 暂停按钮注入（2026-11-17）
									//
									// 白屏还没定性：DOM 里有内容，但文档高度只有视口高。
									// 她需要能**自己关掉这个来源**来对照——没有这个开关，
									// 我们就只能在「是我还是 dsh」之间来回猜。
									voiceTab === "debug" && react.createElement(
										"div",
										{ style: sectionStyle },
										react.createElement("p", { style: labelStyle }, t("voice.diagnosticsLabel")),
										react.createElement(
											"button",
											{
												type: "button",
												"aria-pressed": ttsCfg.pauseInject === true,
												onClick: () => onTtsChange({
													...ttsCfg,
													pauseInject: !(ttsCfg.pauseInject === true),
												}),
												style: {
													...pillStyle(ttsCfg.pauseInject === true),
													marginTop: "4px",
													// **暂停时要一眼看出来**（2026-11-18）：两态原来长得太像，
													// 她切到暂停之后忘了切回来，页面又没有任何提示。
													...(ttsCfg.pauseInject === true
														? {
																borderColor: "var(--dshAb-danger-text)",
																color: "var(--dshAb-danger-text)",
															}
														: {}),
												},
											},
											ttsCfg.pauseInject === true ? t("voice.pausePaused") : t("voice.pauseNormal"),
										),
										react.createElement(
											"p",
											{ style: { ...labelStyle, marginTop: "4px" } },
											t("voice.pauseHint"),
										),
									),
									// 导出调试信息（2026-11-17，她的建议）
									//
									// 她手机上没有开发者工具，而 DOM 形状 / 控制台报错 / 插件状态
									// 只在运行时存在。以前要靠「改代码 + 上报 + 等部署」取样，
									// 一个问题来回几十分钟；这个按钮一次导出全部。
									voiceTab === "debug" && react.createElement(
										"div",
										{ style: { ...sectionStyle, marginTop: "20px", paddingTop: "16px", borderTop: "1px solid var(--dsw-alias-separator-primary, var(--dsw-alias-border-l2))" } },
										react.createElement("p", { style: labelStyle }, t("voice.diagnosticsToolsLabel")),
										react.createElement(
											"button",
											{ type: "button", onClick: () => exportDebugInfo(), style: { ...pillStyle(false), marginTop: "4px" } },
											t("voice.exportDebug"),
										),
										react.createElement(
											"p",
											{ style: { ...labelStyle, marginTop: "4px" } },
											t("voice.exportDebugHint"),
										),
									),
									// TTS 后端 —— 已归档（2026-11-16）：只在 LEGACY_VOICE_UI 为真时渲染。
									LEGACY_VOICE_UI && react.createElement(
										"div",
										{ style: sectionStyle },
										react.createElement("p", { style: labelStyle }, t("voice.ttsBackend")),
										react.createElement(
											"div",
											{ style: { display: "flex", gap: "8px", marginTop: "4px" } },
											react.createElement(
												"button",
												{
													type: "button",
													onClick: () => onTtsChange({ ...ttsCfg, backend: "web" }),
													style: pillStyle(ttsCfg.backend === "web"),
												},
												t("voice.ttsWeb"),
											),
											react.createElement(
												"button",
												{
													type: "button",
													onClick: () => onTtsChange({ ...ttsCfg, backend: "custom" }),
													style: pillStyle(ttsCfg.backend === "custom"),
												},
												t("voice.ttsCustom"),
											),
											react.createElement(
												"button",
												{ type: "button", onClick: onTestTts, style: { ...pillStyle(false), marginLeft: "auto" } },
												t("voice.test"),
											),
										),
										ttsCfg.backend === "custom"
											? react.createElement(
													"div",
													{ style: { display: "flex", gap: "6px", marginTop: "6px", alignItems: "center" } },
													react.createElement("input", {
														type: "text",
														value: ttsCfg.urlTemplate,
														placeholder: t("voice.ttsUrlPlaceholder"),
														onChange: (event) => onTtsChange({ ...ttsCfg, urlTemplate: event.target.value }),
														style: inputStyle,
													}),
													react.createElement(
														"select",
														{
															value: ttsCfg.method,
															onChange: (event) => onTtsChange({ ...ttsCfg, method: event.target.value }),
															style: { ...inputStyle, flex: "0 0 auto" },
														},
														react.createElement("option", { value: "GET" }, "GET"),
														react.createElement("option", { value: "POST" }, "POST"),
													),
												)
											: react.createElement(
													"p",
													{ style: { ...labelStyle, marginTop: "4px" } },
													t("voice.ttsUrlHint"),
												),
									),
									// 音色：仅「浏览器内置语音」后端有意义。默认自动（按界面语言与该话的
									// 变体排序，普通话请求不会挑到粤语音色）；也可以直接点名音色 —— 这是
									// 「引擎自选念错话」时唯一无条件生效的出口。
									// 浏览器音色 —— 已归档（2026-11-16）。同上。
									LEGACY_VOICE_UI && ttsCfg.backend === "web"
										? react.createElement(
												"div",
												{ style: sectionStyle },
												react.createElement("p", { style: labelStyle }, t("voice.voiceLabel")),
												react.createElement(
													"div",
													{ style: { display: "flex", gap: "6px", alignItems: "center", marginTop: "4px" } },
													react.createElement(
														"select",
														{
															value: ttsCfg.voiceName,
															onChange: (event) => onTtsChange({ ...ttsCfg, voiceName: event.target.value }),
															style: inputStyle,
														},
														react.createElement("option", { value: "" }, t("voice.voiceAuto")),
														voices.map((voice) =>
															react.createElement(
																"option",
																{
																	key: voice.voiceURI !== void 0 && voice.voiceURI !== "" ? voice.voiceURI : voice.name,
																	value: voice.voiceURI !== void 0 && voice.voiceURI !== "" ? voice.voiceURI : voice.name,
																},
																`${voice.lang}｜${voice.name}`,
															),
														),
													),
												),
												react.createElement(
													"p",
													{ style: { ...labelStyle, marginTop: "4px" } },
													voices.length === 0
														? t("voice.voiceNone")
														: t("voice.voiceInUse", {
																name: activeVoice !== null ? `${activeVoice.name}（${activeVoice.lang}）` : "—",
															}),
												),
											)
										: null,
									// 语音包行 —— 已归档（2026-11-16）。数据没动，只是不再显示入口。
									LEGACY_VOICE_UI && react.createElement(
										"div",
										{ style: { ...sectionStyle, marginBottom: "16px" } },
										react.createElement("p", { style: labelStyle }, t("voice.packLabel")),
										react.createElement(
											"div",
											{ style: { display: "flex", gap: "8px", alignItems: "center", marginTop: "4px", flexWrap: "wrap" } },
											react.createElement(
												"span",
												{
													style: {
														flex: 1,
														minWidth: 0,
														fontSize: "12px",
														lineHeight: "18px",
														color: activePack !== null ? "var(--dsw-alias-label-secondary)" : "var(--dsw-alias-label-secondary)",
													},
												},
												activePack !== null
													? t("voice.packLoaded", { name: activePack.name, lang: activePack.lang })
													: t("voice.packNone"),
											),
											react.createElement("label", { style: pillStyle(false) },
												t("voice.packImport"),
												react.createElement("input", {
													type: "file",
													accept: ".zip,application/zip",
													disabled: packBusy,
													style: { display: "none" },
													onChange: (event) => {
														const file = event.target.files !== null ? event.target.files[0] : null;
														if (file !== null) onImportFile(file);
														event.target.value = "";
													},
												}),
											),
											react.createElement(
												"button",
												{ type: "button", onClick: () => setViewMode("packs"), style: pillStyle(true) },
												t("voice.manage"),
											),
										),
										packMessage !== ""
											? react.createElement(
													"p",
													{ style: { ...labelStyle, marginTop: "4px" } },
													packMessage,
												)
											: null,
									),
								),
						viewMode !== "packs"
							? null
							: react.createElement(
									react.Fragment,
									null,
									react.createElement(
										"div",
										{
											style: {
												...sectionStyle,
												maxHeight: "220px",
												overflowY: "auto",
												border: "1px solid var(--dsw-alias-separator-primary, var(--dsw-alias-border-l2))",
												borderRadius: "8px",
												padding: "4px",
											},
										},
										Array.isArray(packs) && packs.length > 0
											? packs.map(packRow)
											: react.createElement(
													"p",
													{ style: { ...labelStyle, padding: "8px" } },
													t("voice.packNone"),
												),
									),
									react.createElement(
										"p",
										{ style: { ...labelStyle, marginTop: "4px" } },
										t("voice.packListHint"),
									),
									react.createElement(
										"div",
										{ style: { ...sectionStyle, marginBottom: "16px", display: "flex", gap: "8px", flexWrap: "wrap" } },

										react.createElement(
											"button",
											{
												type: "button",
												disabled: packBusy || selectedIds.length === 0,
												onClick: () => {
													onRemovePacks(selectedIds);
													setSelectedIds([]);
												},
												style: pillStyle(false),
											},
											t("voice.removeSelected"),
										),
										react.createElement(
											"button",
											{ type: "button", onClick: () => setViewMode("creator"), style: pillStyle(true) },
											t("voice.create"),
										),
										backButton("main"),
									),
								),
						viewMode !== "creator"
							? null
							: react.createElement(
									react.Fragment,
									null,
									editConfirmOpen
										? react.createElement(
												"div",
												{
													style: {
														display: "flex",
														gap: "8px",
														alignItems: "center",
														flexWrap: "wrap",
														margin: "10px 16px 0",
														padding: "6px 10px",
														borderRadius: "8px",
														border: "1px solid var(--dsw-alias-warning-primary, var(--dsw-alias-state-warn-primary, #e5a50a))",
														background: "var(--dsw-alias-bg-layer-2, transparent)",
													},
												},
												react.createElement(
													"span",
													{
														style: {
															flex: "1 1 100%",
															fontSize: "11px",
															lineHeight: "16px",
															color: "var(--dsw-alias-label-secondary)",
														},
													},
													t("voice.editWarn", { name: activePack?.name ?? "?" }),
												),
												react.createElement(
													"button",
													{ type: "button", onClick: onConfirmEdit, style: pillStyle(true) },
													t("voice.continue"),
												),
												react.createElement(
													"button",
													{ type: "button", onClick: onCancelEdit, style: pillStyle(false) },
													t("voice.cancel"),
												),
											)
										: null,
									react.createElement(
										"div",
										{ style: sectionStyle },
										react.createElement("p", { style: labelStyle }, t("voice.langLabel")),
										react.createElement(
											"select",
											{
												value: packLangInput,
												onChange: (event) => onPackLangInput(event.target.value),
												style: { ...inputStyle, marginTop: "4px", flex: "0 0 auto" },
											},
											Object.keys(VOICEPACK_SAMPLE_TEXTS).map((lang) =>
												react.createElement("option", { key: lang, value: lang }, lang),
											),
										),
										react.createElement(
											"div",
											{ style: { display: "flex", gap: "6px", marginTop: "6px", alignItems: "center" } },
											react.createElement("input", {
												type: "text",
												value: packNameInput,
												placeholder: t("voice.packNamePlaceholder"),
												onChange: (event) => onPackNameInput(event.target.value),
												style: { ...inputStyle, flex: "0 1 220px" },
											}),
											react.createElement(
												"button",
												{
													type: "button",
													disabled: recordedCount === 0,
													onClick: onDownloadPack,
													style: { ...pillStyle(false), marginLeft: "auto" },
												},
												t("voice.download"),
											),
											react.createElement(
												"button",
												{
													type: "button",
													disabled: recordedCount === 0 || packBusy,
													onClick: onCompileInstall,
													style: pillStyle(true),
												},
												t("voice.compileInstall"),
											),
										),
										react.createElement(
											"p",
											{ style: { ...labelStyle, marginTop: "4px" } },
											t("voice.recordHint"),
										),
										VOICEPACK_SEGMENT_KEYS.map((key) => {
											const rec = recordings[key];
											const isRecording = recordingKey === key;
											const canRecordOthers = recordingKey === null;
											return react.createElement(
												"div",
												{
													key,
													style: {
														display: "flex",
														gap: "8px",
														alignItems: "center",
														marginTop: "4px",
														flexWrap: "wrap",
													},
												},
												react.createElement(
													"span",
													{ style: { width: "96px", fontSize: "12px", lineHeight: "18px", color: "var(--dsw-alias-label-secondary)" } },
													t(`voice.seg.${key}`),
												),
												react.createElement(
													"span",
													{
														style: {
															flex: 1,
															minWidth: "120px",
															overflow: "hidden",
															textOverflow: "ellipsis",
															whiteSpace: "nowrap",
															fontSize: "11px",
															lineHeight: "16px",
															color: "var(--dsw-alias-label-secondary)",
														},
													},
													`${t("voice.sampleText")}：${sampleOf(key)}`,
												),
												react.createElement(
													"button",
													{
														type: "button",
														disabled: !canRecordOthers,
														onClick: () => (isRecording ? onStopRecording(false) : onStartRecording(key)),
														style: pillStyle(isRecording),
													},
													isRecording ? t("voice.stop") : t("voice.record"),
												),
												react.createElement(
													"label",
													{ style: pillStyle(false) },
													t("voice.importFile"),
													react.createElement("input", {
														type: "file",
														accept: "audio/*,.mp3,.wav,.ogg,.webm,.m4a,.aac,.flac",
														style: { display: "none" },
														onChange: (event) => {
															const file = event.target.files !== null ? event.target.files[0] : null;
															if (file !== null) onImportSegmentFile(key, file);
															event.target.value = "";
														},
													}),
												),
												rec !== void 0
													? react.createElement(
															"button",
															{ type: "button", onClick: () => onPlayRecording(key), style: pillStyle(false) },
															t("voice.play"),
														)
													: null,
												rec !== void 0
													? react.createElement(
															"button",
															{ type: "button", onClick: () => onDeleteRecording(key), style: pillStyle(false) },
															t("voice.delete"),
														)
													: null,
												rec !== void 0
													? react.createElement(
															"span",
															{ style: { fontSize: "11px", lineHeight: "16px", color: "var(--dsw-alias-label-secondary)" } },
															t("voice.recorded"),
														)
													: null,
											);
										}),
										// 问候语列表编辑（页面刷新随机播放一个）。
										react.createElement(
											"div",
											{ style: { ...sectionStyle, marginBottom: "4px" } },
											react.createElement("p", { style: labelStyle }, t("voice.greetingSection")),
											Array.isArray(greetingSlots)
												? greetingSlots.map((id, index) => {
														const rec = greetingRecordings[id];
														const isRec = recordingKey === id;
														return react.createElement(
															"div",
															{
																key: id,
																style: { display: "flex", gap: "8px", alignItems: "center", marginTop: "4px", flexWrap: "wrap" },
															},
															react.createElement(
																"span",
																{ style: { width: "72px", fontSize: "12px", lineHeight: "18px", color: "var(--dsw-alias-label-secondary)" } },
																t("voice.greetingLabel", { n: index + 1 }),
															),
															react.createElement(
																"span",
																{
																	style: {
																		flex: 1,
																		minWidth: "120px",
																		overflow: "hidden",
																		textOverflow: "ellipsis",
																		whiteSpace: "nowrap",
																		fontSize: "11px",
																		lineHeight: "16px",
																		color: "var(--dsw-alias-label-secondary)",
																	},
																},
																`${t("voice.sampleText")}：${greetingSampleTextFor(packLangInput, index)}`,
															),
															react.createElement(
																"button",
																{
																	type: "button",
																	disabled: recordingKey !== null && !isRec,
																	onClick: () => (isRec ? onStopRecording(false) : onStartGreetingRecording(id)),
																	style: pillStyle(isRec),
																},
																isRec ? t("voice.stop") : t("voice.record"),
															),
															react.createElement(
																"label",
																{ style: pillStyle(false) },
																t("voice.importFile"),
																react.createElement("input", {
																	type: "file",
																	accept: "audio/*,.mp3,.wav,.ogg,.webm,.m4a,.aac,.flac",
																	style: { display: "none" },
																	onChange: (event) => {
																		const file = event.target.files !== null ? event.target.files[0] : null;
																		if (file !== null) onImportGreeting(id, file);
																		event.target.value = "";
																	},
																}),
															),
															rec !== void 0
																? react.createElement(
																		"button",
																		{ type: "button", onClick: () => onPlayGreeting(id), style: pillStyle(false) },
																		t("voice.play"),
																	)
																: null,
															rec !== void 0
																? react.createElement(
																		"button",
																		{ type: "button", onClick: () => onDeleteGreetingRec(id), style: pillStyle(false) },
																		t("voice.delete"),
																	)
																: null,
															react.createElement(
																"button",
																{
																	type: "button",
																	onClick: () => onRemoveGreeting(id),
																	style: { ...pillStyle(false), marginLeft: "auto" },
																},
																"✕",
															),
														);
													})
												: null,
											react.createElement(
												"button",
												{ type: "button", onClick: onAddGreeting, style: { ...pillStyle(false), marginTop: "4px" } },
												t("voice.addGreeting"),
											),
										),
										backButton("packs"),
									),
				),
				);
			}
		/**
		 * 设置内容（**内联在插件面板里**，不再是独立弹窗）。
		 *
		 * 点 ⚙ 时面板切换成这个视图：宽度由内容自适应机制撑到可读宽度
		 * （上限 520px，可用空间更小时跟随可用空间），返回按钮切回原视图。
		 * 两个标签页：
		 *  - 界面：统计条（已停用）、回车键行为、移动端键盘守护、
		 *    右上菜单全屏开关；
		 *  - 语音：VoiceSettingsModal 三视图（自动播报、TTS、语音包）。
		 * 语音内容以 React 元素传入（voiceContent）。
		 */
		function SettingsContent({
			t,
			tab,
			onTabChange,
			onClose,
			voiceContent,
			aboutContent,
			developerContent,
			devUnlocked,
			enterSwapOn,
			onToggleEnterSwap,
			mobileKbGuardOn,
			onToggleMobileKbGuard,
			headerFullscreenOn,
			onToggleHeaderFullscreen,
			fullscreenRailOn,
			onToggleFullscreenRail,
			jumpOn,
			onToggleJump,
		}) {
			const [interfaceTab, setInterfaceTab] = react.useState("available");
			const tabStyle = (active) => ({
				padding: "3px 14px",
				borderRadius: "999px",
				cursor: "pointer",
				border: "1px solid var(--dsw-alias-separator-primary, var(--dsw-alias-border-l2))",
				background: active ? "var(--dsw-alias-interactive-bg-hover)" : "transparent",
				color: active ? "var(--dsw-alias-label-primary)" : "var(--dsw-alias-label-secondary)",
				fontSize: "12px",
				lineHeight: "20px",
			});
			const labelStyle = { fontSize: "11px", lineHeight: "16px", color: "var(--dsw-alias-label-secondary)", margin: 0 };
			const pillStyle = (active) => ({
				padding: "3px 12px",
				borderRadius: "999px",
				cursor: "pointer",
				border: "1px solid var(--dsw-alias-separator-primary, var(--dsw-alias-border-l2))",
				background: active ? "var(--dsw-alias-interactive-bg-hover)" : "transparent",
				color: active ? "var(--dsw-alias-label-secondary)" : "var(--dsw-alias-label-secondary)",
				fontSize: "12px",
				lineHeight: "20px",
			});
			// 界面设置网格：**智能列数**——每格至少 150px，容器装得下几列就
			// 排几列。弹窗上限 520px（可用宽约 488px），于是宽屏 3 列、中等
			// 2 列、手机窄屏 1 列；`min(100%, 150px)` 保证容器本身窄于 150px
			// 时也不溢出（退化为 1 列）。用 CSS grid 而不是 JS 量宽度：
			// 缩放、旋转、分屏都不需要重算。
			const settingsGridStyle = {
				display: "grid",
				gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 150px), 1fr))",
				gap: "10px",
				alignItems: "stretch",
				padding: "10px 16px 0",
			};
			/**
			 * 一个设置卡片：标题与开关同一行，说明在下方。
			 *
			 * 一列可能只有 150px，所以标题必须能折行、开关不被挤走
			 * （标题 flex:1 + minWidth:0，开关 flex:none）；按钮用
			 * `aria-labelledby` 指向自己的标题——屏幕阅读器读到的就不是
			 * 孤零零的「开 / 关」，而是「回车键行为 开」。
			 *
			 * disabled=true 时按钮置灰、不可点，文案显示「已停用」——用于
			 * 那些**官方已经接管**的能力：留着这一格是让人知道它去哪了。
			 */
			const settingRow = (labelKey, active, onToggle, hintKey, disabled = false) => {
				const labelId = `api-balance-setting-${labelKey}`;
				return react.createElement(
					"div",
					{
						style: {
							display: "flex",
							flexDirection: "column",
							gap: "4px",
							minWidth: 0,
							padding: "8px 10px",
							borderRadius: "10px",
							border: "1px solid var(--dsw-alias-separator-primary, var(--dsw-alias-border-l2))",
							// 2026-11-07 她的要求：「界面上不分层级，逻辑上分好即可」。
							// 所以不再缩进、不独占一行；从属关系只体现在「父项关掉时这一项不可用」。
						},
					},
					react.createElement(
						"div",
						{ style: { display: "flex", alignItems: "center", gap: "8px" } },
						react.createElement(
							"p",
							{
								id: labelId,
								style: {
									...labelStyle,
									flex: 1,
									minWidth: 0,
									...(disabled ? { opacity: 0.6 } : null),
								},
							},
							t(labelKey),
						),
						react.createElement(
							"button",
							{
								type: "button",
								disabled: disabled,
								"aria-pressed": disabled ? undefined : active,
								"aria-disabled": disabled ? true : undefined,
								"aria-labelledby": labelId,
								onClick: disabled ? undefined : onToggle,
								style: {
									...pillStyle(disabled ? false : active),
									flex: "none",
									opacity: disabled ? 0.5 : 1,
									cursor: disabled ? "default" : "pointer",
								},
							},
							disabled ? t("settings.disabled") : active ? t("settings.on") : t("settings.off"),
						),
					),
					hintKey !== void 0
						? react.createElement(
								"p",
								// 三列时一列只有约 150px：长英文/路径必须能断，
								// 否则会把卡片撑宽、连带整行高度失控。
								{ style: { ...labelStyle, margin: 0, overflowWrap: "anywhere" } },
								t(hintKey),
							)
						: null,
				);
			};
			const interfaceTabs = react.createElement(
				"div",
				{
					role: "tablist",
					"aria-label": t("settings.interfaceTabsAria"),
					style: { display: "flex", gap: "6px", margin: "0 16px 6px" },
				},
				...[
					{ id: "available", labelKey: "settings.interfaceAvailable" },
					{ id: "deprecated", labelKey: "settings.interfaceDeprecated" },
				].map((entry) => react.createElement(
					"button",
					{
						key: entry.id,
						type: "button",
						role: "tab",
						"aria-selected": interfaceTab === entry.id,
						onClick: () => setInterfaceTab(entry.id),
						style: tabStyle(interfaceTab === entry.id),
					},
					t(entry.labelKey),
				)),
			);
			const availableRows = [
				settingRow("settings.enterLabel", enterSwapOn, onToggleEnterSwap, "settings.enterHint"),
				settingRow("settings.mobileKbLabel", mobileKbGuardOn, onToggleMobileKbGuard, "settings.mobileKbHint"),
				settingRow("settings.fullscreenLabel", headerFullscreenOn, onToggleHeaderFullscreen, "settings.fullscreenHint"),
				settingRow("settings.railLabel", fullscreenRailOn, onToggleFullscreenRail, "settings.railHint", !headerFullscreenOn),
				settingRow("settings.jumpLabel", jumpOn, onToggleJump, "settings.jumpHint"),
			];
			// 官方已经接手的能力放到「弃用」标签：保留这些行，让人知道它去哪了。
			const deprecatedRows = [
				settingRow("settings.statsLabel", false, null, "settings.statsHint", true),
				settingRow("settings.questionScrollLabel", false, null, "settings.questionScrollHint", true),
			];
			const interfaceBody = react.createElement(
				react.Fragment,
				null,
				interfaceTabs,
				react.createElement(
					"div",
					{ style: settingsGridStyle },
					...(interfaceTab === "deprecated" ? deprecatedRows : availableRows),
				),
			);
			// 内联在面板里：标题行（返回 + 标题）+ 标签页 + 内容。
			return react.createElement(
				react.Fragment,
				null,
				react.createElement(
					"div",
					{ style: { display: "flex", alignItems: "center", gap: "8px", marginBottom: "10px" } },
					react.createElement(
						"button",
						{
							type: "button",
							"aria-label": t("settings.back"),
							// 设置视图挂载时把焦点接过来：原来 ⚙ 按钮被替换掉，
							// 不接焦点就会掉到 body，键盘用户会丢失位置。
							autoFocus: true,
							style: { ...pillStyle(false), flex: "none", cursor: "pointer" },
							onClick: onClose,
						},
						`← ${t("settings.back")}`,
					),
					react.createElement(
						"span",
						{
							style: {
								flex: "1 1 auto",
								textAlign: "right",
								fontWeight: 500,
								color: "var(--dsw-alias-label-primary)",
							},
						},
						t("settings.title"),
					),
				),
				react.createElement(
					"div",
					{
						role: "tablist",
						"aria-label": t("settings.title"),
						style: { display: "flex", gap: "8px", marginBottom: "10px", flexWrap: "wrap" },
					},
					...[
						{ id: "interface", labelKey: "settings.interface" },
						{ id: "voice", labelKey: "settings.voice" },
						{ id: "about", labelKey: "settings.about" },
						...(devUnlocked === true ? [{ id: "developer", labelKey: "settings.developer" }] : []),
					].map((entry) => react.createElement(
						"button",
						{
							key: entry.id,
							type: "button",
							role: "tab",
							"aria-selected": tab === entry.id,
							onClick: () => onTabChange(entry.id),
							style: tabStyle(tab === entry.id),
						},
						t(entry.labelKey),
					)),
				),
				tab === "voice"
					? voiceContent
					: tab === "about"
						? aboutContent
						: tab === "developer" && devUnlocked === true
							? developerContent
							: interfaceBody,
			);
		}
		/**
		 * 替代圆圈组件。props 为框架标准 props（useProjection、t）+ 注册时
		 * inject 的 owner face（queryBalance、clearToken）。
		 */
		function ApiBalanceMeter({ useProjection, t, queryBalance, queryHolidays, clearToken, localeFace }) {
			const pressure = useProjection("contextPressure");
			const breakdown = useProjection("contextBreakdown");
			// 当前界面语言（LocaleFace 快照的 active；播报语音 lang 与音色跟随）。
			// FALLBACK_LOCALE_FACE 提供稳定引用（getSnapshot 必须返回稳定对象，
			// 否则 useSyncExternalStore 会无限重渲染）。
			const face = localeFace !== null && typeof localeFace === "object" && localeFace !== void 0
				? localeFace
				: FALLBACK_LOCALE_FACE;
			const localeSnap = react.useSyncExternalStore(face.subscribe, face.getSnapshot);
			const uiLocale = speechLang(localeSnap?.active);
			const [open, setOpen] = react.useState(false);
			// 设置视图是否展开（面板内联，不再独立弹窗）。声明放在 open 旁：
			// 面板宽度要用它决定是否扩张，早于后面的设置项状态。
			const [settingsOpen, setSettingsOpen] = react.useState(false);
			const [tab, setTab] = react.useState(TAB_USAGE);
			// 切换会话时组件会重新挂载；先用最近一次成功的余额初始化，
			// 右侧的「53% - ¥346.44」就不会在每次切会话时先消失一秒（2026-12-23）。
			const [balance, setBalance] = react.useState(() => (
				lastBalanceCache !== null && Date.now() - lastBalanceCacheAt <= BALANCE_CACHE_TTL_MS
					? lastBalanceCache
					: null
			));
			const [balanceState, setBalanceState] = react.useState(() => (balance !== null ? "ok" : "idle"));
			// 第三个页（服务状态，2026-11-07）：数据来自本插件的服务端桥
			// /api/api-balance/status（那边代拉 status.deepseek.com 的 RSS——
			// 那个站没有 CORS 头，浏览器直连不了）。服务端已做 60 秒缓存。
			const [statusData, setStatusData] = react.useState(null);
			const [statusState, setStatusState] = react.useState("idle");
			// 第三页内部再分两屏（照「统计文字 / 统计图表」那套侧滑）：
			// 0 = 组件可用性（主视图），1 = 历史事件。
			const [statusPager, setStatusPager] = react.useState(0);
			// 组件可用性：名字 + 百分比 + 故障区间（服务端 /status/components）。
			const [statusComponents, setStatusComponents] = react.useState(null);
			const [componentsState, setComponentsState] = react.useState("idle");
			// 事件分页（2026-11-07）：`/status/events` 一次 10 条。
			// 刷新 = 回到第一页；加载更多 = 接着往后追加。
			const [statusEvents, setStatusEvents] = react.useState(null);
			const [eventsTotal, setEventsTotal] = react.useState(0);
			const [eventsLoading, setEventsLoading] = react.useState(false);
			const loadStatusEvents = (append) => {
				setEventsLoading(true);
				const offset = append === true && Array.isArray(statusEvents) ? statusEvents.length : 0;
				return fetch(`/api/api-balance/status/events?offset=${offset}&limit=10`, { credentials: "same-origin" })
					.then((response) => (response.ok ? response.json() : null))
					.then((payload) => {
						if (payload !== null && typeof payload === "object" && payload.ok === true) {
							const next = Array.isArray(payload.events) ? payload.events : [];
							setStatusEvents((prev) => (append === true && Array.isArray(prev) ? [...prev, ...next] : next));
							setEventsTotal(typeof payload.total === "number" ? payload.total : next.length);
						}
						setEventsLoading(false);
						return payload;
					})
					.catch(() => {
						setEventsLoading(false);
						return null;
					});
			};
			// 展开的区（目前只有「对话服务」有子项）。默认收起，和官方页一致。
			const [expandedSections, setExpandedSections] = react.useState(() => new Set());
			const toggleSection = (id) =>
				setExpandedSections((prev) => {
					const next = new Set(prev);
					if (next.has(id)) next.delete(id);
					else next.add(id);
					return next;
				});
			// 上一次失败的原因（空响应 / 登录失败 / 状态源拿不到）。非 null 时
			// 第三个页顶上多一行说明——这一页同时是「失败时的落点」。
			const [failureReason, setFailureReason] = react.useState(null);
			// 授权流程状态机：idle | waiting（等待回传轮询中）| timeout
			const [connectState, setConnectState] = react.useState("idle");
			const pollRef = react.useRef(null);
			const rootRef = react.useRef(null);
			// 面板尺寸全部由内容实测驱动：
			//   · 横向：内容包裹层 width:max-content（设置视图用固定可读宽），
			//     ResizeObserver 把它的实测宽度写回 panelWidth；
			//   · 纵向：内容实测高度 + 面板上下 padding，按 panelMaxHeight 钳制。
			// 内容包裹层不依赖 panelWidth，量到的是「内容自己要多宽」，不会出现
			// 「面板宽度 ← 内容 ← 按面板宽度绘制的图表」的正反馈；内容一变化
			// 观察器就会响，也不再需要枚举数据/标签页依赖去重测。
			const settingsButtonRef = react.useRef(null);
			const panelRef = react.useRef(null);
			const panelContentRef = react.useRef(null);
			const [panelWidth, setPanelWidth] = react.useState(264);
			const [panelMaxWidth, setPanelMaxWidth] = react.useState(360);
			const [panelMaxHeight, setPanelMaxHeight] = react.useState(460);
			const [panelHeight, setPanelHeight] = react.useState(null);
			const reducedMotion = usePrefersReducedMotion();
			// 面板显隐：DOM 要活到收起过渡结束再卸载，否则动画根本看不到。
			// 快速开关时 open 先变、cleanup 清掉计时器，CSS 过渡从当前插值
			// 续（天然支持打断），不会「先跳回起点再重播」。
			//
			// `panelVisible` 单独存在的原因：打开时若挂载与可见在同一帧发生，
			// 浏览器没有「上一帧的 opacity:0」可插值，过渡根本不播。所以先
			// 以隐藏态挂载，双 rAF（等一帧布局）再切可见——这是入场动画
			// 唯一的正确起点，不靠猜。
			const [panelMounted, setPanelMounted] = react.useState(false);
			const [panelVisible, setPanelVisible] = react.useState(false);
			react.useEffect(() => {
				if (open) {
					setPanelMounted(true);
					let inner = 0;
					const outer = window.requestAnimationFrame(() => {
						inner = window.requestAnimationFrame(() => setPanelVisible(true));
					});
					return () => {
						window.cancelAnimationFrame(outer);
						if (inner !== 0) window.cancelAnimationFrame(inner);
					};
				}
				setPanelVisible(false);
				if (!panelMounted) return;
				const timer = window.setTimeout(() => setPanelMounted(false), PANEL_MOTION_MS);
				return () => window.clearTimeout(timer);
			}, [open, panelMounted]);
			// 打开面板时把焦点带进第一个标签页（键盘/读屏可直接进入面板）；
			// 关闭时若焦点掉到 body，还回圆环触发按钮（WCAG 2.4.3）。
			const wasOpenRef = react.useRef(open);
			react.useEffect(() => {
				if (open && panelMounted && !settingsOpen) {
					const timer = window.setTimeout(() => {
						const panel = panelRef.current;
						if (panel === null || panel.contains(document.activeElement)) return;
						const first = panel.querySelector('[role="tab"],button');
						if (first !== null && typeof first.focus === "function") first.focus();
					}, 0);
					return () => window.clearTimeout(timer);
				}
				return void 0;
			}, [open, panelMounted, settingsOpen]);
			// 关闭动画结束、面板真正卸载后再还焦点：此时焦点才会掉到 body。
			react.useEffect(() => {
				if (open) {
					wasOpenRef.current = true;
					return;
				}
				if (!wasOpenRef.current || panelMounted) return;
				const root = rootRef.current;
				const trigger = root === null ? null : (root.matches?.("button") === true ? root : root.querySelector("button"));
				if (trigger !== null && (document.activeElement === document.body || !document.contains(document.activeElement))) trigger.focus();
				wasOpenRef.current = false;
			}, [open, panelMounted]);

			// 收起动画结束后再复位设置视图：动画期间内容保持不变（否则淡出
			// 过程中会从设置页闪回用量页），下次打开从常规视图开始。
			react.useEffect(() => {
				if (!panelMounted) setSettingsOpen(false);
			}, [panelMounted]);
			// 面板位置与可用空间：右缘对齐圆圈、下缘在圆圈上方 8px；宽度上限
			// 只由锚点左侧的屏幕空间决定，不写死像素上限。
			const [panelRight, setPanelRight] = react.useState(null);
			const [panelBottom, setPanelBottom] = react.useState(null);
			react.useLayoutEffect(() => {
				if (!open || !panelMounted) return;
				const update = () => {
					const root = rootRef.current;
					const anchor = root !== null ? root.getBoundingClientRect() : null;
					if (anchor !== null) {
						setPanelRight(Math.round(window.innerWidth - anchor.right));
						setPanelBottom(Math.round(window.innerHeight - anchor.top + 8));
						const railRight = leftRailWidth();
						const spaceRight = Math.round(anchor.right - railRight - 12);
						const spaceViewport = Math.round(window.innerWidth - 24);
						setPanelMaxWidth(Math.max(160, Math.min(spaceRight, spaceViewport)));
						const heightCap = Math.max(120, Math.min(460, Math.round(anchor.top - 12)));
						setPanelMaxHeight(heightCap);
					} else {
						setPanelMaxWidth(Math.max(160, Math.round(window.innerWidth - 24)));
						setPanelMaxHeight(460);
					}
				};
				update();
				window.addEventListener("resize", update);
				window.addEventListener("scroll", update, true);
				return () => {
					window.removeEventListener("resize", update);
					window.removeEventListener("scroll", update, true);
				};
			}, [open, panelMounted]);

			// 内容 → 面板尺寸。观察内容包裹层本身：内容变宽/变窄、换页、数据到达
			// 都会触发。收起过渡期间保留最后尺寸，等 DOM 真正卸载再复位。
			react.useLayoutEffect(() => {
				if (!open) {
					if (!panelMounted) {
						setPanelHeight(null);
						setPanelWidth(264);
					}
					return;
				}
				const content = panelContentRef.current;
				const panel = panelRef.current;
				if (content === null || panel === null) return;
				const sync = () => {
					const styles = window.getComputedStyle(panel);
					const padX = (parseFloat(styles.paddingLeft) || 0) + (parseFloat(styles.paddingRight) || 0);
					const padY = (parseFloat(styles.paddingTop) || 0) + (parseFloat(styles.paddingBottom) || 0);
					// 不能读 getBoundingClientRect：面板入场/收起带 scale 变换，
					// 量到的是缩放后的视觉宽度（0.96 倍），会把面板永久量窄。
					const contentW = content.offsetWidth;
					const nextW = Math.min(Math.round(contentW + padX), panelMaxWidth);
					setPanelWidth((current) => (current === nextW ? current : nextW));
					const nextH = Math.min(Math.round(content.offsetHeight + padY), panelMaxHeight);
					setPanelHeight((current) => (current === nextH ? current : nextH));
				};
				sync();
				if (typeof ResizeObserver === "undefined") return;
				const observer = new ResizeObserver(sync);
				observer.observe(content);
				return () => observer.disconnect();
			}, [open, panelMounted, panelMaxWidth, panelMaxHeight]);
			// 手动令牌输入（移动端主通道 / 桌面端备用通道）。
			const [manualOpen, setManualOpen] = react.useState(false);
			const [manualToken, setManualToken] = react.useState("");
			const [manualSaving, setManualSaving] = react.useState(false);
			// 用量图表：按日 / 按月。
			const [chartMode, setChartMode] = react.useState("daily");
			// 消耗明细水平翻页区当前页（0 = 当日/当月/30日，1 = 分模型/图表）。
			const [pagerIndex, setPagerIndex] = react.useState(0);
			// 充值 IFRAME 弹窗。
			const [topupOpen, setTopupOpen] = react.useState(false);
			// 平台未登录提示弹窗：检测到 no-token 且浏览器扫描启用时自动弹出，
			// 用户关闭后不再自动弹出（面板内按钮仍可再次触发登录流程）。
			const [loginPromptDismissed, setLoginPromptDismissed] = react.useState(false);
			const touchDevice = isTouchDevice();
			const context = contextOccupancy(pressure);
			const available = context !== null;
			const panelContentMaxWidth = Math.max(0, panelMaxWidth - 24);

			// 登录提示弹窗的判定条件（渲染返回在分支作用域之外，故提升到此）。
			const promptUsage = balance !== null && typeof balance === "object" ? balance.usage : null;
			const promptNoToken = promptUsage !== null && promptUsage.status === "no-token";
			const promptBrowserScan = promptUsage !== null && promptUsage.browserScanEnabled === true;
			const promptScanReport =
				promptUsage !== null && typeof promptUsage.scanReport === "object" && promptUsage.scanReport !== null
					? promptUsage.scanReport
					: null;
			const promptScanNotFound = promptScanReport !== null && promptScanReport.found !== true;

			// 面板外点击 / Escape 关闭（与原 ContextMeter 行为一致）。
			// 设置视图的复位交给「卸载后」那次 effect（见 panelMounted）：
			// 收起动画进行中切换内容会在淡出里闪一下。
			react.useEffect(() => {
				if (!open || !available) return;
				const onPointerDown = (e) => {
					if (e.target instanceof Node && rootRef.current?.contains(e.target) === true) return;
					if (e.target instanceof Node && panelRef.current?.contains(e.target) === true) return;
					setOpen(false);
				};
				const onKeyDown = (e) => {
					if (e.key !== "Escape") return;
					if (document.querySelector(".dshAbModal") !== null) return;
					setOpen(false);
				};
				document.addEventListener("pointerdown", onPointerDown);
				document.addEventListener("keydown", onKeyDown);
				return () => {
					document.removeEventListener("pointerdown", onPointerDown);
					document.removeEventListener("keydown", onKeyDown);
				};
			}, [available, open]);

			// DOM 就位：把本圆圈移动到原 ContextMeter 的位置（原 root 之后），
			// MutationObserver 保位（InputBar 重渲染重建 trailing 时重新就位）。
			react.useLayoutEffect(() => {
				const ours = rootRef.current;
				if (ours === null) return;
				let raf = 0;
				let observer = null;
				let scopeObserver = null;
				let observedScope = null;
				let lastScope = null;
				let timer = 0;
				let disposed = false;
				const schedule = () => {
					if (disposed || raf !== 0) return;
					raf = requestAnimationFrame(() => {
						raf = 0;
						place();
					});
				};
				const scopeFor = () => {
					const region = ours.closest('[data-conversation-region="composer"]') ?? ours.closest('[data-slot="conversation.composer.bar"]');
					if (region !== null) {
						lastScope = region;
						return region;
					}
					if (lastScope !== null && lastScope.isConnected) return lastScope;
					return document;
				};
				const observeScope = (scope) => {
					const el = scope === document ? document.documentElement : scope;
					if (el === null || observedScope === el) return;
					if (scopeObserver !== null) scopeObserver.disconnect();
					observedScope = el;
					scopeObserver = new MutationObserver(schedule);
					scopeObserver.observe(el, { childList: true, subtree: true });
				};
				const place = () => {
					if (disposed) return;
					const scope = scopeFor();
					// 先挂观察器再找锚点：就算这次找不到原生环（session 切换中、语音输入
					// activity 接管 composer、原生环尚未挂载），它出现时也会触发重新就位。
					observeScope(scope);
					const original = findOriginalMeterRoot(scope);
					if (original === null || original.parentElement === null) return;
					const parent = original.parentElement;
					if (ours.parentElement !== parent || ours.previousSibling !== original) {
						parent.insertBefore(ours, original.nextSibling);
					}
					if (observer !== null && observer.rootNode !== parent) {
						observer.disconnect();
						observer = null;
					}
					if (observer === null) {
						observer = new MutationObserver(schedule);
						observer.observe(parent, { childList: true });
					}
				};
				// 1 秒兜底重试：React 可能整块换掉 composer/dock，而旧的 parent 观察器
				// 随旧节点失效；一次性的 useLayoutEffect 不重跑时，只有定时器能把按钮
				// 重新接回当前 composer（刷新页面能恢复的 DOM 问题，这里自愈）。
				timer = window.setInterval(place, 1000);
				place();
				return () => {
					disposed = true;
					if (timer !== 0) window.clearInterval(timer);
					if (raf !== 0) cancelAnimationFrame(raf);
					if (observer !== null) observer.disconnect();
					if (scopeObserver !== null) scopeObserver.disconnect();
				};
			}, [available]);

			// 服务状态：拉本插件的服务端桥（那边代拉 RSS + 60 秒缓存）。
			// 不抛：失败只把 statusState 置成 error，第三个页照旧能显示「拿不到」。
			const loadStatus = () => {
				setStatusState("loading");
				return fetch("/api/api-balance/status", { credentials: "same-origin" })
					.then((response) => (response.ok ? response.json() : null))
					.then((payload) => {
						if (payload !== null && typeof payload === "object") {
							setStatusData(payload);
							setStatusState(payload.ok === true ? "ok" : "error");
							return payload;
						}
						setStatusData(null);
						setStatusState("error");
						return null;
					})
					.catch(() => {
						setStatusData(null);
						setStatusState("error");
						return null;
					});
			};

			// 组件可用性：走本插件的另一个服务端桥（那两个上游接口都没有 CORS 头）。
			const loadStatusComponents = () => {
				setComponentsState("loading");
				return fetch("/api/api-balance/status/components", { credentials: "same-origin" })
					.then((response) => (response.ok ? response.json() : null))
					.then((payload) => {
						if (payload !== null && typeof payload === "object" && payload.ok === true) {
							setStatusComponents(Array.isArray(payload.components) ? payload.components : []);
							setComponentsState("ok");
							return payload;
						}
						setStatusComponents(null);
						setComponentsState("error");
						return null;
					})
					.catch(() => {
						setStatusComponents(null);
						setComponentsState("error");
						return null;
					});
			};

			const rememberBalance = (value) => {
				lastBalanceCache = value;
				lastBalanceCacheAt = Date.now();
				setBalance(value);
				setBalanceState("ok");
			};

			const load = (refresh, rescanBrowsers = false) => {
				setBalanceState("loading");
				return queryBalance({ refresh: refresh === true, rescanBrowsers: rescanBrowsers === true })
					.then((result) => {
						if (result !== null && typeof result === "object" && result.ok === true) {
							rememberBalance(result.value);
							// 成功后清掉旧失败提示（2026-12-22）：原实现成功后永不清理，
							// 恢复连接后状态页仍挂着上一次的失败原因。
							setFailureReason(null);
							announceHunger(t, result.value, uiLocale, ttsCfgRef.current, voicePackRef.current);
							return result.value;
						}
						setBalance(null);
						setBalanceState("error");
						// 2026-11-07 她的要求：失败（空响应 / 未登录等）时显示第三个页。
						// 记下原因 → 拉一次状态 → 切过去；那一页顶上会显示这行原因。
						const failureMessage = result?.error !== undefined && result?.error !== null
							? serverErrorText(result.error, "")
							: "";
						setFailureReason(failureMessage !== "" ? failureMessage : t("status.failureEmpty"));
						void loadStatus();
						setTab(TAB_STATUS);
						return null;
					})
					.catch((error) => {
						setBalance(null);
						setBalanceState("error");
						const failureMessage = serverErrorText(error, "");
						setFailureReason(failureMessage !== "" ? failureMessage : t("status.failureEmpty"));
						void loadStatus();
						setTab(TAB_STATUS);
						return null;
					});
			};

			// 「余额」标签完整继承原「刷新数据」按钮：点击即强制刷新
			// （绕过 host 缓存）。每次手动刷新（含初次）都随机播问候；
			// 仅页面整体加载的初始化不播问候（只按自动播报设置播报用量
			// 警告，load → announceHunger）。
			const switchTab = (next) => {
				setTab(next);
				if (next === TAB_BALANCE && balanceState !== "loading") {
					void load(true);
					if (speechEnabled()) {
						playRandomGreeting(t, uiLocale, ttsCfgRef.current, voicePackRef.current);
					}
				}
				// 第三个页：切过去才拉。服务端有 60 秒缓存，重复点不会打爆上游。
				// 两屏数据各拉各的（事件走 /status，组件走 /status/components）。
				if (next === TAB_STATUS) {
					void loadStatus();
					void loadStatusComponents();
					void loadStatusEvents(false);
				}
			};

			/** 复制文本到剪贴板（clipboard API 优先，execCommand 回退）。 */
			const copyText = (text) => {
				if (typeof navigator !== "undefined" && navigator.clipboard !== void 0) {
					navigator.clipboard.writeText(text).catch(() => copyTextFallback(text));
					return;
				}
				copyTextFallback(text);
			};
			const copyTextFallback = (text) => {
				const area = document.createElement("textarea");
				area.value = text;
				area.style.position = "fixed";
				area.style.opacity = "0";
				document.body.appendChild(area);
				area.select();
				try {
					document.execCommand("copy");
				} catch {
					// 剪贴板不可用时用户仍可手动复制
				}
				document.body.removeChild(area);
			};

			/**
			 * 登录流程（浏览器扫描启用时主通道）：在新标签页打开平台登录页，
			 * 轮询强制快扫——用户在标签页完成登录后，令牌写入本机浏览器
			 * leveldb，扫描自动拾取，用量随即显示，全程无需控制台。
			 */
			const startLogin = () => {
				window.open("https://platform.deepseek.com/usage", "_blank", "noopener");
				setConnectState("waiting");
				beginPoll();
			};

			/** 轮询检测令牌到位（queryBalance 强制快扫，只校验标记邻近候选）。 */
			const beginPoll = () => {
				if (pollRef.current !== null) {
					window.clearTimeout(pollRef.current);
					pollRef.current = null;
				}
				let attempts = 0;
				const poll = async () => {
					attempts += 1;
					try {
						const value = await queryBalance({ refresh: true, rescanBrowsers: true, quick: true });
						if (value !== null && typeof value === "object" && value.ok === true) {
							const usage = value.value?.usage;
							if (usage !== null && typeof usage === "object" && usage.status !== "no-token") {
								rememberBalance(value.value);
								setConnectState("idle");
								setLoginPromptDismissed(true);
								return;
							}
						}
					} catch {
						// 轮询失败继续尝试
					}
					if (attempts < 24) {
						pollRef.current = window.setTimeout(poll, 3000);
					} else {
						setConnectState("timeout");
					}
				};
				poll();
			};

			/**
			 * 浏览器扫描禁用时的回退：打开平台用量页，把「读取并复制 userToken」
			 * 的 Console 命令放进剪贴板，并展开手动输入框。
			 *
			 * 原来的命令是从 HTTPS 平台页 fetch 本机 HTTP 的 /token——混合内容
			 * + DSH 的 Host/Origin fence 必然 403（2026-12-22 审计确认），
			 * 只会假装在等授权。现在改成真实可走通的「复制令牌 → 粘贴保存」。
			 */
			const startConnect = () => {
				const command = `console.log(JSON.parse(localStorage.getItem('userToken')).value)`;
				copyText(command);
				window.open("https://platform.deepseek.com/usage", "_blank", "noopener");
				setManualOpen(true);
				setConnectState("idle");
			};

			const disconnectPlatform = async () => {
				if (pollRef.current !== null) {
					window.clearTimeout(pollRef.current);
					pollRef.current = null;
				}
				setConnectState("idle");
				await clearToken().catch(() => {});
				setBalance(null);
				setBalanceState("idle");
			};

			/** 手动保存平台令牌（移动端主通道；同源 POST，无 CORS 依赖）。 */
			const saveManualToken = async () => {
				const value = manualToken.trim();
				if (value.length === 0 || manualSaving) return;
				setManualSaving(true);
				try {
					const resp = await fetch(`${window.location.origin}/api/api-balance/token`, {
						method: "POST",
						headers: { "content-type": "application/json" },
						body: JSON.stringify({ token: value }),
					});
					if (resp.ok) {
						setManualToken("");
						setManualOpen(false);
						setManualSaving(false);
						await load(true);
					} else {
						setManualSaving(false);
					}
				} catch {
					setManualSaving(false);
				}
			};

			// 组件卸载时清理轮询定时器。
			react.useEffect(() => {
				return () => {
					if (pollRef.current !== null) {
						window.clearTimeout(pollRef.current);
						pollRef.current = null;
					}
				};
			}, []);

			// 余额轮询（15 分钟）：页面常驻期间自动检测，余额不足时语音喊饿。
			const [speechOn, setSpeechOn] = react.useState(speechEnabled());
			// 设置视图（界面 / 语音两标签）。语音设置：TTS 后端配置
			// （localStorage）+ 语音包（host 共享文件）。
			const [settingsTab, setSettingsTab] = react.useState("interface");
			const [debugInfo, setDebugInfo] = react.useState(null);
			const [devCfg, setDevCfg] = react.useState(readDevConfig);
			const refreshDebugInfo = async () => {
				try {
					const resp = await fetch("/api/api-balance/debug", { cache: "no-store" });
					if (resp.ok) setDebugInfo(await resp.json());
				} catch {
					// 诊断接口不可用时保留旧快照
				}
			};
			react.useEffect(() => {
				void refreshDebugInfo();
			}, []);
			react.useEffect(() => {
				writeDevConfig(devCfg);
			}, [devCfg]);
			// 界面设置：回车键行为交换（localStorage）。
			const [enterSwapOn, setEnterSwapOn] = react.useState(enterSwapEnabled());
			// 统计条横向滚动已停用（官方改成可点击的信息块）。这里只做**清理**：
			// 早先版本注入的 <style> 还留在老用户的浏览器里，得移除。
			// 回车交换的安装**不在这里**——归 `apply()`（见那里的注释）：
			// 挂在组件 mount effect 上时，0.2.0 的 composer 接管
			// （提问/审批/子代理）会连带把它摘掉。
			react.useEffect(() => {
				retireStatsScrollCss();
			}, []);
			const toggleEnterSwap = () => {
				const next = !enterSwapOn;
				setEnterSwapOn(next);
				setEnterSwapEnabled(next);
				// 开关立即生效：安装已不经过本组件的 effect（见上），故直接应用。
				applyEnterSwap(next);
			};
			// 移动端会话切换不弹键盘（守护 focusin 的开关状态）。
			const [mobileKbGuardOn, setMobileKbGuardOn] = react.useState(mobileKbGuardEnabled());
			react.useEffect(() => {
				applyMobileKbGuard(mobileKbGuardOn);
				return () => applyMobileKbGuard(false);
			}, [mobileKbGuardOn]);
			const toggleMobileKbGuard = () => {
				const next = !mobileKbGuardOn;
				setMobileKbGuardOn(next);
				setMobileKbGuardEnabled(next);
			};
			// 右上「…」菜单里的「切换全屏」项（localStorage）。设置器自带
			// 事件派发，菜单注入组件在同一个 React 树里，能即时跟随。
			const [headerFullscreenOn, setHeaderFullscreenOn] = react.useState(headerFullscreenEnabled());
			const toggleHeaderFullscreen = () => {
				const next = !headerFullscreenOn;
				setHeaderFullscreenOn(next);
				setHeaderFullscreenEnabled(next);
			};
			// 全屏侧栏抽屉开关（独立于上面的全屏菜单项）。
			const [fullscreenRailOn, setFullscreenRailOn] = react.useState(fullscreenRailEnabled());
			const toggleFullscreenRail = () => {
				const next = !fullscreenRailOn;
				setFullscreenRailOn(next);
				setFullscreenRailEnabled(next);
			};
			// 会话跳跃按钮开关（上一条 / 下一条提问）。
			const [jumpOn, setJumpOn] = react.useState(jumpEnabled());
			const toggleJump = () => {
				const next = !jumpOn;
				setJumpOn(next);
				setJumpEnabled(next);
			};
			// 计费状态：peak（高峰，红）/ holiday（法定节假日，晴空蓝，全天低谷）
			// / offpeak（普通低谷，常规色）。自动触发/解除，无需手动刷新：
			// 30 秒复核一次，状态变化时播报对应提示并驱动配色。
			const [billingNow, setBillingNow] = react.useState(() => billingState());
			const [ttsCfg, setTtsCfg] = react.useState(readTtsConfig());
			const ttsCfgRef = react.useRef(ttsCfg);
			ttsCfgRef.current = ttsCfg;
			const devForcedDisabled = debugInfo?.developer?.forcedDisabled === true;
			const devUnlocked = devCfg.unlocked === true && devForcedDisabled !== true;
			const hasActiveDevOptions = devUnlocked && devOptionsActive(devCfg, ttsCfg);
			const updateDev = (patch) => setDevCfg((prev) => {
				const next = { ...prev, ...patch };
				writeDevConfig(next);
				return next;
			});
			const handleUnlockDev = () => {
				if (devForcedDisabled) return false;
				updateDev({ unlocked: true });
				setSettingsTab("developer");
				return true;
			};
			// 开发者模式总开关：关闭 = 上锁（unlocked:false）。要再次启用必须回「关于」页
			// 连点版本号 7 次（tapVersion 的 7 连点路径），开关本身不能直接打开。
			const handleLockDev = () => {
				updateDev({ unlocked: false });
				setSettingsTab("about");
				return true;
			};
			const resetDevOptions = () => {
				updateDev({ ...DEV_DEFAULT, unlocked: true });
				if (ttsCfg.pauseInject === true) changeTts({ ...ttsCfg, pauseInject: false });
			};
			const changeTts = (next) => {
				setTtsCfg(next);
				writeTtsConfig(next);
			};
			react.useEffect(() => {
				if (devUnlocked !== true && settingsTab === "developer") setSettingsTab("about");
			}, [devUnlocked, settingsTab]);
			// 语音包库：packs 列表 + activeId；激活包（含 segments URL）供播报引擎。
			const [voicePacks, setVoicePacks] = react.useState([]);
			const [activePackId, setActivePackId] = react.useState(null);
			const voicePackRef = react.useRef(null);
			const refreshPacks = async () => {
				try {
					const resp = await fetch(VOICEPACK_ENDPOINT);
					if (resp.ok) {
						const data = await resp.json();
						const packs = Array.isArray(data.packs) ? data.packs : [];
						setVoicePacks(packs);
						setActivePackId(typeof data.active === "string" ? data.active : null);
						const active = packs.find((pack) => pack.id === data.active) ?? null;
						voicePackRef.current = active;
						return active;
					}
				} catch {
					// 库不可用视为空
				}
				voicePackRef.current = null;
				return null;
			};
			react.useEffect(() => {
				// 页面初始化不播问候：问候仅由手动刷新（「余额」标签）触发；
				// 初始化数据加载后仅按自动播报设置播报余额警告（load →
				// announceHunger，受语音提醒开关与 30 分钟限流约束）。
				refreshPacks().catch(() => {});
			}, []);
			// 节假日表：挂载时拉一次，之后每 6 小时刷新（一天最多变一次）。
			// 拉不到时保持上一份（localStorage 恢复的那份）；再没有就按普通峰谷。
			react.useEffect(() => {
				let cancelled = false;
				const load = async () => {
					if (typeof queryHolidays !== "function") return;
					try {
						const result = await queryHolidays({});
						if (cancelled) return;
						const value = result?.ok === true ? result.value : null;
						if (value !== null && Array.isArray(value.days)) {
							saveHolidayDays(value.days);
							setBillingNow(billingState());
						}
					} catch {
						// 拿不到节假日数据：继续用缓存，实在没有就按普通峰谷判定
					}
				};
				void load();
				const timer = window.setInterval(() => void load(), 6 * 60 * 60 * 1000);
				return () => {
					cancelled = true;
					window.clearInterval(timer);
				};
				// eslint-disable-next-line react-hooks/exhaustive-deps
			}, []);
			// 计费状态变化自动播报提示：30 秒复核一次，检测边界
			// （高峰进入/结束用 peak/peakEnd 片段，法定节假日用 holiday 片段，
			// TTS 兜底，30 秒限流）；无需用户手动刷新页面。
			react.useEffect(() => {
				let prev = billingState();
				const check = () => {
					const now = billingState();
					if (now.state !== prev.state) {
						setBillingNow(now);
						speakBillingBoundary(
							t,
							prev.state,
							now.state,
							uiLocale,
							ttsCfgRef.current,
							voicePackRef.current,
						);
						prev = now;
					}
				};
				const timer = window.setInterval(check, 30_000);
				return () => window.clearInterval(timer);
				// eslint-disable-next-line react-hooks/exhaustive-deps
			}, []);
			const [packBusy, setPackBusy] = react.useState(false);
			const [packMessage, setPackMessage] = react.useState("");
			// 语音包制作器：逐段录音 / 导入 + zip 编译；录音可视化浮窗状态。
			// 问候语列表编辑：greetingSlots 为槽位 id 列表，greetingRecordings 按 id 存录音。
			const [recordings, setRecordings] = react.useState({});
			const [greetingSlots, setGreetingSlots] = react.useState(["g0"]);
			const [greetingRecordings, setGreetingRecordings] = react.useState({});
			const [recordingKey, setRecordingKey] = react.useState(null);
			const [packNameInput, setPackNameInput] = react.useState("");
			const [packLangInput, setPackLangInput] = react.useState(
				// uiLocale 现在是完整标签（zh-CN / en-US / ja-JP），按前缀判断。
				uiLocale.startsWith("zh") ? "zh-CN" : uiLocale.startsWith("ja") ? "ja-JP" : uiLocale.startsWith("en") ? "en" : "zh-CN",
			);
			const mediaRecorderRef = react.useRef(null);
			const recAnalyserRef = react.useRef(null);
			const recCanvasRef = react.useRef(null);
			const recRafRef = react.useRef(0);
			const recDiscardRef = react.useRef(false);
			const [recElapsed, setRecElapsed] = react.useState(0);
			const stopRecorder = (discard) => {
				recDiscardRef.current = discard === true;
				if (mediaRecorderRef.current !== null) {
					try {
						mediaRecorderRef.current.stop();
					} catch {
						setRecordingKey(null);
					}
				} else {
					setRecordingKey(null);
				}
			};
			const startRecording = async (key) => {
				if (recordingKey !== null) return;
				try {
					const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
					const mimeType =
						MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
							? "audio/webm;codecs=opus"
							: MediaRecorder.isTypeSupported("audio/ogg;codecs=opus")
								? "audio/ogg;codecs=opus"
								: "";
					const recorder = mimeType !== "" ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
					const chunks = [];
					recorder.ondataavailable = (event) => {
						if (event.data.size > 0) chunks.push(event.data);
					};
					recorder.onstop = () => {
						stream.getTracks().forEach((track) => track.stop());
						if (!recDiscardRef.current) {
							const blob = new Blob(chunks, { type: recorder.mimeType || "audio/webm" });
							const ext = recorder.mimeType.includes("ogg") ? "ogg" : recorder.mimeType.includes("mp4") ? "m4a" : "webm";
							const rec = { blob, url: URL.createObjectURL(blob), ext };
							// 问候槽位（greet:<id>）与片段分开存放。
							if (key.startsWith("greet:")) {
								setGreetingRecordings((current) => ({ ...current, [key]: rec }));
							} else {
								setRecordings((current) => ({ ...current, [key]: rec }));
							}
						}
						recDiscardRef.current = false;
						mediaRecorderRef.current = null;
						recAnalyserRef.current = null;
						if (recRafRef.current !== 0) {
							cancelAnimationFrame(recRafRef.current);
							recRafRef.current = 0;
						}
						setRecordingKey(null);
					};
					// 可视化：AudioContext + Analyser 电平表（rAF 画布绘制）。
					const AudioCtx = window.AudioContext ?? window.webkitAudioContext;
					if (AudioCtx !== void 0 && recCanvasRef.current !== null) {
						const audioCtx = new AudioCtx();
						const source = audioCtx.createMediaStreamSource(stream);
						const analyser = audioCtx.createAnalyser();
						analyser.fftSize = 256;
						source.connect(analyser);
						recAnalyserRef.current = analyser;
						const data = new Uint8Array(analyser.frequencyBinCount);
						const draw = () => {
							const canvas = recCanvasRef.current;
							const analyserNow = recAnalyserRef.current;
							if (canvas === null || analyserNow === null) return;
							const ctx2d = canvas.getContext("2d");
							if (ctx2d === null) return;
							analyserNow.getByteFrequencyData(data);
							const width = canvas.width;
							const height = canvas.height;
							ctx2d.clearRect(0, 0, width, height);
							const bars = 24;
							const step = Math.floor(data.length / bars);
							for (let i = 0; i < bars; i++) {
								let sum = 0;
								for (let j = 0; j < step; j++) sum += data[i * step + j];
								const level = Math.min(1, (sum / step) / 128);
								const barHeight = Math.max(2, level * height);
								ctx2d.fillStyle = "var(--dsw-alias-brand-primary, #4d6bfe)";
								ctx2d.fillRect(i * (width / bars) + 1, height - barHeight, width / bars - 2, barHeight);
							}
							recRafRef.current = requestAnimationFrame(draw);
						};
						recRafRef.current = requestAnimationFrame(draw);
						stream.getTracks()[0]?.addEventListener("ended", () => {
							audioCtx.close().catch(() => {});
						});
					}
					recorder.start();
					mediaRecorderRef.current = recorder;
					setRecElapsed(0);
					setRecordingKey(key);
				} catch {
					setPackMessage(t("voice.recordDenied"));
				}
			};
			// 录音计时（浮窗展示）。
			react.useEffect(() => {
				if (recordingKey === null) return;
				const started = Date.now();
				const timer = window.setInterval(() => {
					setRecElapsed(Math.round((Date.now() - started) / 1000));
				}, 500);
				return () => window.clearInterval(timer);
			}, [recordingKey]);
			const deleteRecording = (key) => {
				setRecordings((current) => {
					const next = { ...current };
					if (next[key] !== void 0 && typeof next[key].url === "string") {
						try {
							URL.revokeObjectURL(next[key].url);
						} catch {
							// 忽略
						}
					}
					delete next[key];
					return next;
				});
			};
			/** 每段导入音频文件（与录音同构：blob + url + ext）。 */
			const importSegmentAudio = async (key, file) => {
				if (!(file instanceof File) || file.size === 0) return;
				const nameExt = file.name.includes(".") ? file.name.split(".").pop().toLowerCase() : "";
				const ext =
					["mp3", "wav", "ogg", "oga", "webm", "m4a", "mp4", "aac", "flac"].includes(nameExt) ? nameExt : "webm";
				const blob = file.type.length > 0 ? file : new Blob([await file.arrayBuffer()], { type: `audio/${ext}` });
				const rec = { blob, url: URL.createObjectURL(blob), ext };
				setRecordings((current) => {
					if (current[key] !== void 0 && typeof current[key].url === "string") {
						try {
							URL.revokeObjectURL(current[key].url);
						} catch {
							// 忽略
						}
					}
					return { ...current, [key]: rec };
				});
				setPackMessage(t("voice.segmentImported"));
			};
			// ── 问候语列表编辑 ──────────────────────────────
			const addGreeting = () => {
				setGreetingSlots((current) => {
					const maxId = current.reduce((max, id) => Math.max(max, Number.parseInt(id.slice(1), 10) || 0), 0);
					return [...current, `g${maxId + 1}`];
				});
			};
			const removeGreeting = (id) => {
				setGreetingSlots((current) => current.filter((slot) => slot !== id));
				setGreetingRecordings((current) => {
					const next = { ...current };
					if (next[id] !== void 0 && typeof next[id].url === "string") {
						try {
							URL.revokeObjectURL(next[id].url);
						} catch {
							// 忽略
						}
					}
					delete next[id];
					return next;
				});
			};
			const importGreetingAudio = async (id, file) => {
				if (!(file instanceof File) || file.size === 0) return;
				const nameExt = file.name.includes(".") ? file.name.split(".").pop().toLowerCase() : "";
				const ext =
					["mp3", "wav", "ogg", "oga", "webm", "m4a", "mp4", "aac", "flac"].includes(nameExt) ? nameExt : "webm";
				const blob = file.type.length > 0 ? file : new Blob([await file.arrayBuffer()], { type: `audio/${ext}` });
				const rec = { blob, url: URL.createObjectURL(blob), ext };
				setGreetingRecordings((current) => {
					if (current[id] !== void 0 && typeof current[id].url === "string") {
						try {
							URL.revokeObjectURL(current[id].url);
						} catch {
							// 忽略
						}
					}
					return { ...current, [id]: rec };
				});
				setPackMessage(t("voice.segmentImported"));
			};
			const deleteGreetingRec = (id) => {
				setGreetingRecordings((current) => {
					const next = { ...current };
					if (next[id] !== void 0 && typeof next[id].url === "string") {
						try {
							URL.revokeObjectURL(next[id].url);
						} catch {
							// 忽略
						}
					}
					delete next[id];
					return next;
				});
			};
			/** 编译 zip 条目（制作器的共同打包逻辑；lang 取制作器语言选择）。
			 * 问候语槽位按序编入 manifest.greetings（audio/greetN.ext）。 */
			const buildPackZip = async () => {
				const keys = VOICEPACK_SEGMENT_KEYS.filter((key) => recordings[key] !== void 0);
				const greetIds = greetingSlots.filter((id) => greetingRecordings[id] !== void 0);
				if (keys.length === 0 && greetIds.length === 0) return null;
				const segments = {};
				for (const key of keys) {
					segments[key] = `audio/${key}.${recordings[key].ext}`;
				}
				const audioEntries = await Promise.all(
					keys.map(async (key) => {
						const rec = recordings[key];
						const buf = new Uint8Array(await rec.blob.arrayBuffer());
						return { name: `audio/${key}.${rec.ext}`, data: buf };
					}),
				);
				const greetingRefs = greetIds.map((id, index) => `audio/greet${index}.${greetingRecordings[id].ext}`);
				const greetingEntries = await Promise.all(
					greetIds.map(async (id, index) => {
						const rec = greetingRecordings[id];
						const buf = new Uint8Array(await rec.blob.arrayBuffer());
						return { name: `audio/greet${index}.${rec.ext}`, data: buf };
					}),
				);
				const manifest = {
					format: "dsh-api-balance-voice-pack",
					version: 1,
					name: packNameInput.trim().length > 0 ? packNameInput.trim() : "voice-pack",
					lang: packLangInput,
					segments,
					greetings: greetingRefs,
				};
				return {
					manifest,
					zip: buildZip([
						{ name: "manifest.json", data: new TextEncoder().encode(JSON.stringify(manifest, null, 2)) },
						...audioEntries,
						...greetingEntries,
					]),
				};
			};
			/** 编译并打包下载（分享用）。 */
			const downloadVoicePack = async () => {
				const built = await buildPackZip();
				if (built === null) return;
				const blob = new Blob([built.zip], { type: "application/zip" });
				const anchor = document.createElement("a");
				anchor.href = URL.createObjectURL(blob);
				anchor.download = `${built.manifest.name}.zip`;
				document.body.appendChild(anchor);
				anchor.click();
				document.body.removeChild(anchor);
				setTimeout(() => URL.revokeObjectURL(anchor.href), 5000);
				setPackMessage(t("voice.downloaded"));
			};
			/** 编译并应用本机（导入库并激活）。 */
			const compileInstallPack = async () => {
				const built = await buildPackZip();
				if (built === null) return;
				setPackBusy(true);
				try {
					const resp = await fetch(VOICEPACK_ENDPOINT, {
						method: "POST",
						headers: { "content-type": "application/zip" },
						body: built.zip,
					});
					if (resp.ok) {
						await refreshPacks();
						setPackMessage(t("voice.compiled"));
					} else {
						const err = await resp.json().catch(() => null);
						setPackMessage(`${t("voice.importFailed")}${err?.error ? `（${err.error}）` : ""}`);
					}
				} catch {
					setPackMessage(t("voice.importFailed"));
				}
				setPackBusy(false);
			};
			// 编辑已导入语音包的保护：首次编辑前弹确认提示（会话内确认一次即可）。
			const [editConfirmOpen, setEditConfirmOpen] = react.useState(false);
			const editConfirmedRef = react.useRef(false);
			const pendingEditRef = react.useRef(null);
			const guardEdit = (action) => {
				if (voicePackRef.current !== null && !editConfirmedRef.current) {
					pendingEditRef.current = action;
					setEditConfirmOpen(true);
					return;
				}
				action();
			};
			const confirmEdit = () => {
				editConfirmedRef.current = true;
				setEditConfirmOpen(false);
				const action = pendingEditRef.current;
				pendingEditRef.current = null;
				if (action !== null) action();
			};
			const cancelEdit = () => {
				pendingEditRef.current = null;
				setEditConfirmOpen(false);
			};
			const importVoicePack = async (file) => {
				if (!(file instanceof File) || file.size === 0 || packBusy) return;
				setPackBusy(true);
				try {
					const bytes = await file.arrayBuffer();
					const resp = await fetch(VOICEPACK_ENDPOINT, {
						method: "POST",
						headers: { "content-type": "application/zip" },
						body: bytes,
					});
					if (resp.ok) {
						await refreshPacks();
						setPackMessage(t("voice.imported"));
					} else {
						const err = await resp.json().catch(() => null);
						setPackMessage(`${t("voice.importFailed")}${err?.error ? `（${err.error}）` : ""}`);
					}
				} catch {
					setPackMessage(t("voice.importFailed"));
				}
				setPackBusy(false);
			};
			const activatePack = async (id) => {
				setPackBusy(true);
				try {
					const resp = await fetch(`${VOICEPACK_ENDPOINT}/activate`, {
						method: "POST",
						headers: { "content-type": "application/json" },
						body: JSON.stringify({ id }),
					});
					if (resp.ok) {
						await refreshPacks();
					}
				} catch {
					// 忽略
				}
				setPackBusy(false);
			};
			const removePacks = async (ids) => {
				if (ids.length === 0 || packBusy) return;
				setPackBusy(true);
				try {
					const resp = await fetch(`${VOICEPACK_ENDPOINT}?ids=${encodeURIComponent(ids.join(","))}`, {
						method: "DELETE",
					});
					if (resp.ok) {
						await refreshPacks();
						setPackMessage(t("voice.removed"));
					}
				} catch {
					setPackMessage(t("voice.importFailed"));
				}
				setPackBusy(false);
			};
			const hungerPollRef = react.useRef(null);
			react.useEffect(() => {
				let cancelled = false;
				let retryTimer = null;
				let retries = 0;
				const poll = async () => {
					const value = await queryBalance(true).catch(() => null);
					if (cancelled) return;
					if (value === null || typeof value !== "object" || value.ok !== true) {
						// 首次/连续失败时短退避重试：旧实现失败后静默返回，圆环右侧的
						// 余额文字要等满 15 分钟的下一次轮询才回来（2026-12-23）。
						if (retries < BALANCE_POLL_RETRY_MS.length) {
							const delay = BALANCE_POLL_RETRY_MS[retries];
							retries += 1;
							retryTimer = window.setTimeout(() => {
								retryTimer = null;
								void poll();
							}, delay);
						}
						return;
					}
					retries = 0;
					rememberBalance(value.value);
					announceHunger(t, value.value, uiLocale, ttsCfgRef.current, voicePackRef.current);
				};
				// 2026-11-07 她报的现象：「只有进入插件界面，圆环文字才显示出金额」。
				// 原因是这里只挂了 setInterval——它**不会**立刻执行第一次，于是组件挂载后
				// 要等满 15 分钟才有 balance；而打开面板走的是 load()，一开就有数据。
				// 挂载时先拉一次，轮询照旧。
				void poll();
				hungerPollRef.current = window.setInterval(poll, HUNGRY_POLL_INTERVAL_MS);
				return () => {
					cancelled = true;
					if (retryTimer !== null) window.clearTimeout(retryTimer);
					if (hungerPollRef.current !== null) window.clearInterval(hungerPollRef.current);
					hungerPollRef.current = null;
				};
			}, []);
			const toggleSpeech = () => {
				setSpeechOn((on) => {
					const next = !on;
					setSpeechEnabled(next);
					return next;
				});
			};

			if (context === null) return null;

			// ── 开发者选项对界面的覆盖（仅当开发者模式已解锁且未被配置禁用）──
			const peakAutoNow = billingNow.state === "peak";
			const holidayAutoNow = billingNow.state === "holiday";
			// 开发者「强制节假日」：选某个节日 → 按该主题展示（不看今天是否节假日）；
			// 「关闭」→ 不显示节假日状态（哪怕今天是法定节假日）；
			// 强制高峰照样盖掉节假日（模拟高峰），强制低谷时仍可看节假日 UI。
			const forceHoliday = devUnlocked ? (devCfg.forceHoliday ?? "auto") : "auto";
			const forcedHolidayTheme = forceHoliday !== "auto" && forceHoliday !== "off" ? forceHoliday : null;
			const holidayView =
				forceHoliday === "off"
					? false
					: forcedHolidayTheme !== null
						? true
						: devUnlocked && devCfg.forcePeak === "on"
							? false
							: holidayAutoNow;
			const holidayNames = forcedHolidayTheme !== null
				? [HOLIDAY_THEME_NAMES[forcedHolidayTheme] ?? ""]
				: holidayView
					? billingNow.names
					: [];
			const holidayLabel = holidayNames.length > 0 ? holidayDisplayNames(holidayNames, uiLocale) : "";
			const holidayTheme = holidayView ? (forcedHolidayTheme ?? holidayThemeOf(holidayNames)) : null;
			const peakView = holidayView
				? false
				: devUnlocked && devCfg.forcePeak !== "auto"
					? devCfg.forcePeak === "on"
					: peakAutoNow;
			const debugNumber = (text, fallback) => {
				const n = Number.parseFloat(String(text ?? "").trim());
				return Number.isFinite(n) ? Math.max(0, n) : fallback;
			};
			const debugWindow = (costText, fallback) => {
				const cost = debugNumber(costText, fallback);
				return {
					cost,
					costByCurrency: { CNY: cost },
					hit: 120000,
					miss: 30000,
					completion: 8000,
					models: [{ model: "debug-model", hit: 100000, miss: 20000, completion: 5000, cost }],
				};
			};
			const debugUsage = () => {
				const today = debugWindow(devCfg.usageToday, 1.23);
				const month = debugWindow(devCfg.usageMonth, 12.34);
				const last30 = debugWindow(devCfg.usageLast30, 45.67);
				const now = Date.now();
				const dayMs = 86400000;
				const daily = Array.from({ length: 7 }, (_, i) => ({
					date: new Date(now - (6 - i) * dayMs).toISOString().slice(0, 10),
					models: [{ model: "debug-model", cost: Math.max(0, Number(((i + 1) * 0.17).toFixed(2))) }],
				}));
				const monthly = Array.from({ length: 6 }, (_, i) => {
					const d = new Date(now);
					d.setUTCMonth(d.getUTCMonth() - (5 - i));
					return { month: d.toISOString().slice(0, 7), models: [{ model: "debug-model", cost: Math.max(0, Number(((i + 1) * 1.11).toFixed(2))) }] };
				});
				return {
					status: "ok",
					windows: { today, month, last30d: last30 },
					series: { daily, monthly },
					tokenSource: "browser",
				};
			};
			const rawUsage = balance !== null && typeof balance === "object" ? balance.usage ?? null : null;
			let displayUsage = rawUsage;
			if (devUnlocked && devCfg.usageState === "valid") displayUsage = debugUsage();
			else if (devUnlocked && devCfg.usageState === "invalid") {
				displayUsage = {
					...(rawUsage !== null && typeof rawUsage === "object" ? rawUsage : {}),
					status: "error",
					reason: "devForcedInvalid",
					message: t("dev.forcedInvalid"),
				};
			}
			const debugAccount = () => ({
				isAvailable: true,
				keyHint: "***DEBUG",
				balanceInfos: [{
					currency: "CNY",
					totalBalance: devCfg.balanceTotal.trim() !== "" ? devCfg.balanceTotal.trim() : "123.45",
					grantedBalance: devCfg.balanceGranted.trim() !== "" ? devCfg.balanceGranted.trim() : "0.00",
					toppedUpBalance: devCfg.balanceToppedUp.trim() !== "" ? devCfg.balanceToppedUp.trim() : "123.45",
				}],
			});
			let displayBalanceState = balanceState;
			let displayBalance = balance;
			if (devUnlocked && devCfg.balanceState === "invalid") {
				displayBalanceState = "error";
				displayBalance = null;
			} else if (devUnlocked && devCfg.balanceState === "valid") {
				displayBalanceState = "ok";
				displayBalance = { ...debugAccount(), usage: displayUsage };
			} else if (displayUsage !== rawUsage) {
				displayBalanceState = balanceState === "idle" ? "ok" : balanceState;
				displayBalance = balance !== null && typeof balance === "object"
					? { ...balance, usage: displayUsage }
					: { ...debugAccount(), usage: displayUsage };
			}
			const uiDebug = {
				locale: uiLocale,
				browserLocale: typeof navigator !== "undefined" ? navigator.language : null,
				platform: typeof navigator !== "undefined" ? navigator.platform : null,
				userAgent: typeof navigator !== "undefined" ? navigator.userAgent : null,
				viewport: typeof window !== "undefined"
					? { width: window.innerWidth, height: window.innerHeight, dpr: window.devicePixelRatio }
					: null,
				panel: { width: panelWidth, height: panelHeight },
				peak: { auto: peakAutoNow, forced: devCfg.forcePeak, shown: peakView },
				holiday: { auto: holidayAutoNow, forced: forceHoliday, theme: holidayTheme, shown: holidayView },
				balance: {
					rawState: balanceState,
					shownState: displayBalanceState,
					usageStatus: displayUsage !== null && typeof displayUsage === "object" ? displayUsage.status ?? null : null,
					tokenSource: displayUsage !== null && typeof displayUsage === "object" ? displayUsage.tokenSource ?? null : null,
				},
				developer: {
					unlocked: devUnlocked,
					forcedDisabled: devForcedDisabled,
					activeOptions: hasActiveDevOptions,
					showUiDebug: devCfg.showUiDebug === true,
				},
				config: debugInfo?.config ?? null,
				plugin: debugInfo?.plugin ?? null,
			};
			const debugHud = devUnlocked && devCfg.showUiDebug === true
				? react.createElement(
						"div",
						{
							style: {
								margin: "0 0 8px",
								padding: "4px 7px",
								borderRadius: "6px",
								border: "1px dashed var(--dsw-alias-separator-primary, var(--dsw-alias-border-l2))",
								fontSize: "10px",
								lineHeight: "14px",
								fontFamily: "monospace",
								color: "var(--dsw-alias-label-secondary)",
								whiteSpace: "pre-wrap",
								wordBreak: "break-word",
							},
						},
						`UI DEBUG · ${uiLocale} · peak ${String(peakAutoNow)}→${String(peakView)} · holiday ${String(holidayAutoNow)}→${String(holidayView)}${holidayTheme !== null ? `/${holidayTheme}` : ""} · balance ${displayBalanceState} · usage ${displayUsage?.status ?? "—"}\npanel ${panelWidth}×${panelHeight ?? "?"} · dev.active=${String(hasActiveDevOptions)} · forcedDisabled=${String(devForcedDisabled)}`,
					)
				: null;

			const percent = context.percent;
			const reading = `${percent}%`;
			// 2026-11-07 她的要求：状态栏那个读数从 `43%` 扩成 `43% - ¥215.63`。
			//
			// 位置很要紧：这一段必须在**组件层**（和 `reading` 同级）。上一次放在
			// `usageWindows` 旁边那层里，圆环渲染处读不到 `readingWithCost`，
			// ReferenceError 直接把整个组件打没了——底部连圆环都不见了。
			//
			// **结尾显示的是账户余额，不是消费金额**（2026-11-07 她第二次纠正：
			// 之前接了当日消耗 `¥16.12`，她要的是账户余额 `¥215.63`）。
			// 数据源：`balance.balanceInfos[].totalBalance` + `currency`。
			const balanceText = (() => {
				const infos =
					displayBalance !== null && typeof displayBalance === "object" && Array.isArray(displayBalance.balanceInfos) ? displayBalance.balanceInfos : [];
				const pairs = infos
					.map((info) => ({ currency: info.currency, value: Number.parseFloat(info.totalBalance) }))
					.filter((pair) => Number.isFinite(pair.value));
				if (pairs.length === 0) return null;
				const symbolOf = (currency) => ({ CNY: "¥", USD: "$", EUR: "€" })[currency] ?? (currency || "");
				return pairs.map((pair) => `${symbolOf(pair.currency)}${pair.value.toFixed(2)}`).join(" · ");
			})();
			const readingWithCost = balanceText === null ? reading : `${reading} - ${balanceText}`;
			const holidayBadgeText = holidayLabel !== "" ? holidayLabel : t("chart.holidayGeneric");
			const billingAria = peakView
				? `${t("usage.aria", { percent: reading })} · ${t("chart.peakBadge")}`
				: holidayView
					? `${t("usage.aria", { percent: reading })} · ${t("chart.holidayBadge", { name: holidayBadgeText })}`
					: t("usage.aria", { percent: reading });
			const breakdownTotal =
				breakdown === void 0
					? 0
					: breakdown.systemTokens + breakdown.toolsTokens + breakdown.messageTokens;
			const segments =
				breakdown === void 0 || breakdownTotal === 0
					? [{ key: "total", tint: void 0, width: percent }]
					: USAGE_ROWS.map((row) => ({
							key: row.key,
							tint: row.tint,
							width: (percent * breakdown[row.key]) / breakdownTotal,
						})).filter((part) => part.width > 0);

				// 标签行（用量 | 余额）。「余额」标签承载原「刷新数据」按钮：
				// 点击即刷新（title 提示），加载中显示旋转图标。
			const tabButton = (id, active) => {
				const refreshing = balanceState === "loading";
				const isBalance = id === TAB_BALANCE;
				return react.createElement(
					"button",
					{
						type: "button",
						role: "tab",
						"aria-selected": active,
						title: isBalance ? t("tab.balanceHint") : id === TAB_STATUS ? t("tab.statusHint") : void 0,
						onClick: () => switchTab(id),
						style: {
							display: "inline-flex",
							alignItems: "center",
							gap: "4px",
							padding: "0 10px",
							borderRadius: "999px",
							cursor: "pointer",
							userSelect: "none",
							border:
								holidayTheme !== null
									? active
										? "1px solid var(--dshAb-holiday-border)"
										: "1px solid var(--dshAb-holiday-border-soft)"
									: "1px solid var(--dsw-alias-separator-primary, var(--dsw-alias-border-l2))",
							background: active
								? holidayTheme !== null
									? "var(--dshAb-holiday-bg)"
									: "var(--dsw-alias-interactive-bg-hover)"
								: "transparent",
							color: holidayTheme !== null && active ? "var(--dshAb-holiday-text)" : "var(--dsw-alias-label-secondary)",
							boxShadow: holidayTheme !== null && active ? "inset 0 -2px 0 var(--dshAb-holiday-accent)" : void 0,
							fontSize: "12px",
							lineHeight: "20px",
							// **别换行、别被压扁**（2026-11-18，她截图里「用/量」竖排了）。
							// 原因是「峰时计费」那个徽章比其它标签长，把整排挤没了，
							// 而按钮本身没有 nowrap，文字就折行了。
							whiteSpace: "nowrap",
							flex: "0 0 auto",
						},
					},
					isBalance && refreshing
						? react.createElement("i", { className: peakView ? "dshAbSpin dshAbSpinPeak" : holidayView ? "dshAbSpin dshAbSpinHoliday" : "dshAbSpin", "aria-hidden": true, style: { width: "10px", height: "10px", borderWidth: "1.5px", margin: 0 } })
						: null,
					id === TAB_USAGE ? t("tab.usage") : id === TAB_STATUS ? t("tab.status") : t("tab.balance"),
				);
			};

			// 插件设置按钮：进入面板内联的设置视图（不再是独立弹窗）。
			// `aria-expanded` 比 `aria-haspopup="dialog"` 更准确——它切换的是
			// 同一面板里的视图，不是弹出一个新对话框。
			const settingsLabel = hasActiveDevOptions ? t("settings.openDev") : t("settings.open");
			const settingsButton = react.createElement(
				"button",
				{
					type: "button",
					ref: settingsButtonRef,
					"aria-label": settingsLabel,
					title: settingsLabel,
					"aria-expanded": settingsOpen,
					onClick: () => setSettingsOpen(true),
					style: {
						display: "inline-flex",
						alignItems: "center",
						height: "24px",
						padding: "0 10px",
						borderRadius: "999px",
						cursor: "pointer",
						userSelect: "none",
						border: "1px solid var(--dsw-alias-separator-primary, var(--dsw-alias-border-l2))",
						background: settingsOpen ? "var(--dsw-alias-interactive-bg-hover)" : "transparent",
						color: "var(--dsw-alias-label-secondary)",
						fontSize: "11px",
						lineHeight: "18px",
					},
				},
				settingsLabel,
			);

			// 「状态」页内容（第三个页，2026-11-07）：失败原因 + 总体状态 + 最近 3 条事件。
			// 它同时是「失败时的落点」：balance 拿不到（空响应/未登录）时切到这里，
			// 顶上那行 failureReason 说明刚才为什么失败。
			// 条带：最近 30 天、每天一格。落在故障区间里的按 status 着色，其余绿。
			// 90 天 × 8 组件在手机上格子会细到看不清，所以默认 30 天（她要的粒度）。
			const statusStrip = (impacts) => {
				const DAYS = 30;
				const DAY_SECONDS = 86400;
				const today = Math.floor(Date.now() / 1000 / DAY_SECONDS);
				const list = Array.isArray(impacts) ? impacts : [];
				const cells = [];
				for (let index = DAYS - 1; index >= 0; index -= 1) {
					const start = (today - index) * DAY_SECONDS;
					const end = start + DAY_SECONDS;
					let worst = null;
					for (const impact of list) {
						if (impact.to <= start || impact.from >= end) continue;
						if (impact.status === "full_outage") worst = "full";
						else if (impact.status === "partial_outage" && worst !== "full") worst = "partial";
						else if (worst === null) worst = "degraded";
					}
					cells.push(worst);
				}
				const colorOf = (level) =>
					level === "full" ? "#d14343" : level === "partial" ? "#d2551a" : level === "degraded" ? "#c4670e" : "#15803d";
				return react.createElement(
					"div",
					{
						role: "img",
						"aria-label": t("status.stripAria", {
							days: String(cells.length),
							affected: String(cells.filter((cell) => cell !== null && cell !== "none").length),
						}),
						style: { display: "flex", gap: "1px", alignItems: "center", marginTop: "4px" },
					},
					...cells.map((level, index) =>
						react.createElement("span", {
							key: index,
							style: { flex: "1 1 auto", minWidth: "2px", height: "10px", borderRadius: "1px", background: colorOf(level) },
						}),
					),
				);
			};

			const statusBody = (() => {
				const state = typeof statusData?.state === "string" ? statusData.state : "unknown";
				const stateText = state === "ok" ? t("status.ok") : state === "degraded" ? t("status.degraded") : t("status.unknown");
				const stateColor =
					state === "ok"
						? "var(--dsw-alias-label-primary)"
						: state === "degraded"
							? "var(--dshAb-danger-text)"
							: "var(--dsw-alias-label-secondary)";
				const tertiary = { color: "var(--dsw-alias-label-secondary)", lineHeight: "18px" };
				const reason = failureReason === null ? null : react.createElement(
					"div",
					{
						style: {
							color: "var(--dshAb-danger-text)",
							lineHeight: "18px",
							marginBottom: "10px",
						},
					},
					failureReason,
				);
				const headline = react.createElement(
					"div",
					{ style: { alignItems: "center", gap: "6px", display: "flex", marginBottom: "10px" } },
					react.createElement("span", { style: { color: "var(--dsw-alias-label-secondary)" } }, t("status.headline")),
					react.createElement("span", { style: { color: stateColor, fontWeight: 500, display: "inline-flex", alignItems: "center", gap: "4px" } },
						statusState === "loading"
							? react.createElement("i", { className: peakView ? "dshAbSpin dshAbSpinPeak" : holidayView ? "dshAbSpin dshAbSpinHoliday" : "dshAbSpin", "aria-hidden": true, style: { width: "10px", height: "10px", borderWidth: "1.5px", margin: 0 } })
							: null,
						stateText,
					),
				);

				// 第一屏（主视图）：组件可用性。名字 + 百分比 + 30 天条带。
				const components = Array.isArray(statusComponents) ? statusComponents : [];
				const componentsPage = react.createElement(
					react.Fragment,
					null,
					// 本机语音服务（Breeze）状态（2026-12-28）：这一页原来只有 DeepSeek
					// 云端状态，看不出本机跑在 GPU（Vulkan）还是回落到了 CPU。把语音
					// 设置里那块只读状态卡放最前（后端降级不报错，只变慢，要一眼看到）。
					react.createElement(
						"div",
						{ style: { marginBottom: "10px" } },
						react.createElement(VoiceServiceStatus, { t }),
					),
					reason,
					headline,
					components.length === 0
						? react.createElement("div", { style: tertiary }, componentsState === "loading" ? t("status.loading") : t("status.empty"))
						: react.createElement(
								react.Fragment,
								null,
								...components.map((item) => {
									const children = Array.isArray(item.children) ? item.children : [];
									const expanded = expandedSections.has(item.id);
									const row = (node) =>
										react.createElement(
											"div",
											{ key: node.id, style: { marginBottom: "10px" } },
											react.createElement(
												"div",
												{ style: { display: "flex", justifyContent: "space-between", gap: "8px", lineHeight: "18px" } },
												react.createElement(
													"span",
													{
														style: {
															color: "var(--dsw-alias-label-secondary)",
															flex: "1 1 auto",
															minWidth: 0,
															// 放开换行：nowrap + ellipsis 会把长名字截成 `(A…`（她报的）。
															wordBreak: "break-word",
														},
													},
													node.name,
												),
												react.createElement(
													"span",
													{ style: { color: "var(--dsw-alias-label-secondary)", flex: "0 0 auto" } },
													typeof node.uptime === "number" ? `${node.uptime.toFixed(2)}%` : "—",
												),
											),
											statusStrip(node.impacts),
										);
									if (children.length === 0) return row(item);
									// 有子项的区：标题可点，展开后子项缩进一格、各自带条带。
									return react.createElement(
										"div",
										{ key: item.id, style: { marginBottom: "10px" } },
										react.createElement(
											"div",
											{
												role: "button",
												tabIndex: 0,
												"aria-expanded": expanded,
												onClick: () => toggleSection(item.id),
												onKeyDown: (event) => {
													if (event.key === "Enter" || event.key === " ") {
														event.preventDefault();
														toggleSection(item.id);
													}
												},
												style: {
													display: "flex",
													alignItems: "center",
													justifyContent: "space-between",
													gap: "8px",
													minHeight: "24px",
													lineHeight: "18px",
													cursor: "pointer",
												},
											},
											react.createElement(
												"span",
												{
													style: {
														color: "var(--dsw-alias-label-secondary)",
														flex: "1 1 auto",
														minWidth: 0,
														wordBreak: "break-word",
													},
												},
												`${expanded ? "▾" : "▸"} ${item.name} · ${t("status.componentCount", { count: children.length })}`,
											),
											react.createElement(
												"span",
												{ style: { color: "var(--dsw-alias-label-secondary)", flex: "0 0 auto" } },
												typeof item.uptime === "number" ? `${item.uptime.toFixed(2)}%` : "—",
											),
										),
										statusStrip(item.impacts),
										expanded
											? react.createElement(
													"div",
													{ style: { marginTop: "8px", paddingLeft: "12px" } },
													...children.map((child) => row(child)),
												)
											: null,
									);
								}),
							),
				);

				// 第二屏：历史事件（原来的内容原样挪过来）。
				const incidents = Array.isArray(statusData?.incidents) ? statusData.incidents.slice(0, 5) : [];
				// 第二屏：历史事件（分页）。刷新回第一页，加载更多往后追加。
				const events = Array.isArray(statusEvents) ? statusEvents : [];
				const hasMore = events.length > 0 && events.length < eventsTotal;
				const actionButton = (label, onClick, disabled) =>
					react.createElement(
						"button",
						{
							type: "button",
							onClick,
							disabled,
							style: {
								display: "inline-flex",
								alignItems: "center",
								padding: "1px 10px",
								borderRadius: "999px",
								cursor: disabled ? "default" : "pointer",
								border: "1px solid var(--dsw-alias-separator-primary, var(--dsw-alias-border-l2))",
								background: "transparent",
								color: "var(--dsw-alias-label-secondary)",
								fontSize: "11px",
								lineHeight: "18px",
								opacity: disabled ? 0.55 : 1,
							},
						},
						label,
					);
				const eventsPage = react.createElement(
					react.Fragment,
					null,
					react.createElement(
						"div",
						{ style: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px", marginBottom: "8px" } },
						actionButton(t("status.refresh"), () => void loadStatusEvents(false), eventsLoading),
						eventsTotal > 0
							? react.createElement("span", { style: { color: "var(--dsw-alias-label-secondary)", fontSize: "11px", flex: "0 0 auto" } }, `${events.length}/${eventsTotal}`)
							: null,
					),
					events.length === 0
						? react.createElement("div", { style: tertiary }, eventsLoading ? t("status.loading") : t("status.empty"))
						: react.createElement(
								"div",
								{
									tabIndex: 0,
									role: "region",
									"aria-label": t("status.eventsLabel"),
									// 2026-11-07 她的要求：加载更多用「滑到底再拉」触发，不要按钮。
									// 所以列表得有自己的滚动容器（Pager 是自适应高度的，滚的是整页）。
									onScroll: (event) => {
										if (eventsLoading || !hasMore) return;
										const el = event.currentTarget;
										// 距底 40px 内就预取，滑到底不会先空一下。
										if (el.scrollTop + el.clientHeight >= el.scrollHeight - 40) {
											void loadStatusEvents(true);
										}
									},
									style: {
										maxHeight: "260px",
										overflowY: "auto",
										WebkitOverflowScrolling: "touch",
										// 列表自身是滚动容器时，touch-action 不能只靠外层的 Pager：
										// 该容器的默认 auto 会让浏览器把横向手势也当成 pan 收走。
										// 只允许竖向滚动，横向留给 Pager 切换页面。
										touchAction: "pan-y",
									},
								},
								...events.map((item) =>
									react.createElement(
										"div",
										{ key: item.id, style: { marginBottom: "8px", lineHeight: "18px" } },
										react.createElement("div", { style: { color: "var(--dsw-alias-label-secondary)", wordBreak: "break-word" } }, item.title),
										react.createElement(
											"div",
											{ style: { color: "var(--dsw-alias-label-secondary)", fontSize: "12px" } },
											`${new Date(item.publishedAt * 1000).toLocaleString()} · ${item.status}`,
										),
									),
								),
								eventsLoading
									? react.createElement(
											"div",
											{ style: { color: "var(--dsw-alias-label-secondary)", fontSize: "11px", textAlign: "center", padding: "4px 0" } },
											t("status.loading"),
										)
									: hasMore
										? null
										: react.createElement(
												"div",
												{
													style: {
														color: "var(--dsw-alias-label-secondary)",
														fontSize: "11px",
														textAlign: "center",
														padding: "6px 0 2px",
													},
												},
												t("status.end"),
											),
							),
				);

				return react.createElement(Pager, {
					pages: [componentsPage, eventsPage],
					pageIndex: statusPager,
					onPageChange: setStatusPager,
					t,
				});
			})();

			// 「用量」标签内容：复刻原 ContextMeter 面板。
			const usageBody = react.createElement(
				react.Fragment,
				null,
				react.createElement(
					"div",
					{ style: { alignItems: "center", gap: "6px", display: "flex", marginBottom: "10px" } },
					react.createElement(
						"span",
						{ style: { color: "var(--dsw-alias-label-secondary)" } },
						t("usage.headline"),
					),
					react.createElement(
						"span",
						{
							style: {
								color: peakView ? "var(--dshAb-danger-text)" : holidayView ? "var(--dshAb-holiday-text)" : "var(--dsw-alias-label-primary)",
								fontWeight: 500,
							},
						},
						reading,
					),
					react.createElement(
						"span",
						{
							style: {
								fontVariantNumeric: "tabular-nums",
								color: "var(--dsw-alias-label-primary)",
								marginLeft: "auto",
								fontWeight: 500,
							},
						},
						`~${formatTokens(context.usedTokens)} / ${formatTokens(context.contextWindow)}`,
					),
				),
				react.createElement(
					"div",
					{
						style: {
							background: "var(--dsw-alias-interactive-bg-hover)",
							borderRadius: "999px",
							gap: "1px",
							height: "4px",
							margin: "0 0 12px",
							display: "flex",
							overflow: "hidden",
						},
					},
					segments.map((segment, segIndex) =>
						react.createElement("div", {
							key: segment.key,
							style: {
								// 峰时：各进度段统一转红系、按索引错开色调（保持区分度）。
								background: peakView ? peakShade(segment.tint, segIndex) : holidayView ? holidayShade(segment.tint, segIndex) : segment.tint ?? "var(--dsw-alias-label-secondary)",
								borderRadius: "1px",
								flex: "none",
								minWidth: "2px",
								height: "100%",
								width: `${segment.width}%`,
							},
						}),
					),
				),
				breakdown !== void 0
					? react.createElement(
							"dl",
							{ style: { margin: "6px 0 0" } },
							// ## 这条是**一行**，不是上下两行（2026-12-04 修）
							//
							// `dt` / `dd` 都是块级元素，各占一行 ——
							// 于是「系统提示词」在左、而它的数值换到下一行**也在左**。
							// 她那句话说的正是这个：「标签是左侧的，而数据也是左侧的」。
							//
							// 而同一个面板里「余额」那几条用的是 flex + 一行两端，
							// **两套形态并存，看起来就是没对齐。**
							//
							// 统一到一行：标签左、数值右。
							USAGE_ROWS.map((row) =>
								react.createElement(
									"div",
									{
										key: row.key,
										style: {
											padding: "3px 0",
											// 一行两端 —— 与 metricRow 同一形态。
											display: "flex",
											alignItems: "baseline",
											gap: "8px",
										},
									},
									react.createElement(
										"dt",
										{
											style: {
												margin: 0,
												fontSize: "10px",
												lineHeight: "14px",
												color: "var(--dsw-alias-label-secondary)",
												flex: "0 0 auto",
											},
										},
										react.createElement(
											"span",
											{
												"aria-hidden": true,
												style: {
													background: peakView ? peakShade(row.tint, USAGE_ROWS.indexOf(row)) : holidayView ? holidayShade(row.tint, USAGE_ROWS.indexOf(row)) : row.tint,
													verticalAlign: "baseline",
													borderRadius: "2px",
													width: "8px",
													height: "8px",
													marginRight: "6px",
													display: "inline-block",
												},
											},
										),
										t(row.label),
									),
									react.createElement(
										"dd",
										{
											style: {
												fontVariantNumeric: "tabular-nums",
												color: "var(--dsw-alias-label-primary)",
												fontSize: "12px",
												lineHeight: "18px",
												margin: 0,
												// 推到右缘；不够宽时折行而不是被面板裁掉。
												marginLeft: "auto",
												textAlign: "right",
												minWidth: 0,
												overflowWrap: "anywhere",
											},
										},
										`~${formatTokens(breakdown[row.key])}`,
									),
								),
							),
						)
					: null,
			);

			// 明细行（标题与正文两行显示：小号标题在上，正文在下可换行——
			// 复用令牌来源的信息层级，窄面板更美观）。
			const detailRow = (label, value, extra) => {
				const { key, labelStyle, valueStyle } = extra ?? {};
				return react.createElement(
					"div",
					{ key, style: { padding: "3px 0" } },
					react.createElement(
						"dt",
						{
							style: {
								margin: 0,
								fontSize: "10px",
								lineHeight: "14px",
								color: "var(--dsw-alias-label-secondary)",
								...labelStyle,
							},
						},
						label,
					),
					react.createElement(
						"dd",
						{
							style: {
								margin: 0,
								fontVariantNumeric: "tabular-nums",
								fontSize: "12px",
								lineHeight: "18px",
								color: "var(--dsw-alias-label-primary)",
								overflowWrap: "anywhere",
								...valueStyle,
							},
						},
						value,
					),
				);
			};

			// 指标子行（标题左、正文右，单行短文本——最大程度节约横向宽度）。
			const metricRow = (label, value, extra) =>
				react.createElement(
					"div",
					{
						key: extra?.key,
						style: {
							display: "flex",
							alignItems: "baseline",
							gap: "8px",
							padding: "1px 0",
							paddingLeft: extra?.indent === true ? "10px" : 0,
						},
					},
					react.createElement(
						"span",
						{ style: { fontSize: "10px", lineHeight: "16px", color: "var(--dsw-alias-label-secondary)", flexShrink: 0 } },
						label,
					),
					react.createElement(
						"span",
						{
							style: {
								fontSize: "12px",
								lineHeight: "16px",
								color: "var(--dsw-alias-label-primary)",
								fontVariantNumeric: "tabular-nums",
								marginLeft: "auto",
								// 够宽时一行两端；不够宽时折行，不把最后几位裁掉。
								textAlign: "right",
								minWidth: 0,
								overflowWrap: "anywhere",
							},
						},
						value,
					),
				);

			// 消耗窗口：金额 / 入 / 缓存命中 / 出 拆为子行（进一步节约横向宽度）。
			const usageWindowRows = (window) => {
				const costs = Object.entries(window?.costByCurrency ?? {});
				const costText =
					costs.length > 0
						? costs.map(([currency, cost]) => `${formatCost(cost)}${currency.length > 0 ? ` ${currency}` : ""}`).join(" · ")
						: formatCost(0);
				return [
					metricRow(t("speech.costLabel"), costText),
					metricRow(t("balance.in"), formatTokens(window?.miss ?? 0)),
					metricRow(t("balance.cacheHit"), formatTokens(window?.hit ?? 0)),
					metricRow(t("balance.out"), formatTokens(window?.completion ?? 0)),
				];
			};

			// 「余额」标签内容。
			let balanceBody = null;
			if (displayBalanceState === "loading") {
				balanceBody = react.createElement(
					"span",
					{ style: { color: "var(--dsw-alias-label-secondary)", display: "inline-flex", alignItems: "center" } },
					react.createElement("i", { className: peakView ? "dshAbSpin dshAbSpinPeak" : holidayView ? "dshAbSpin dshAbSpinHoliday" : "dshAbSpin", "aria-hidden": true }),
					t("balance.loading"),
				);
			} else if (displayBalanceState === "error" || displayBalance === null) {
				balanceBody = react.createElement(
					"span",
					{ style: { color: "var(--dshAb-danger-text)" } },
					t("balance.error"),
				);
			} else {
				const infos = Array.isArray(displayBalance.balanceInfos) ? displayBalance.balanceInfos : [];
				const usage = displayBalance.usage ?? null;
				const usageOk = usage !== null && usage.status === "ok" && typeof usage.windows === "object";
				const usageWindows = usageOk ? usage.windows : null;
				const usageMessage = usage !== null && typeof usage === "object"
					&& (typeof usage.message === "string" || typeof usage.reason === "string")
					? serverErrorText(usage, typeof usage.message === "string" ? usage.message : "")
					: null;
				// 图表宽度随面板宽度扩展（去掉 24px 内边距），窄面板下限 220。
				// 图表宽度随面板内容宽度走（下限 220；双保险不超面板上限）。
				const chartWidth = Math.max(160, Math.round(panelWidth - 24));
				/** 图表「按日/按月」切换按钮点击时的对应语音播报。
				 * 播报完整三组数据：入 token、出 token、金额（币种）。 */
				const speakChartMode = (mode) => {
					if (usageWindows === null) return;
					// 连点两个页签时，两次播报会叠在一起，听感就是每个词念两遍。
					const now = Date.now();
					if (now - lastChartSpeakAt < 350) return;
					lastChartSpeakAt = now;
					const isDaily = mode === "daily";
					const win = isDaily ? usageWindows.today ?? {} : usageWindows.month ?? {};
					const costByCurrency = win.costByCurrency !== null && typeof win.costByCurrency === "object" ? win.costByCurrency : {};
					const costPairs = Object.entries(costByCurrency);
					const parts = [
						{ kind: "pack", key: isDaily ? "today" : "month", fallbackText: isDaily ? t("balance.today") : t("balance.month") },
						{ kind: "pack", key: "inLabel", fallbackText: t("balance.in") },
						{ kind: "tts", text: formatTokens(win.miss ?? 0) },
						{ kind: "pack", key: "tokenUnit", fallbackText: t("speech.tokenUnit") },
						{ kind: "pack", key: "cacheHitLabel", fallbackText: t("balance.cacheHit") },
						{ kind: "tts", text: formatTokens(win.hit ?? 0) },
						{ kind: "pack", key: "tokenUnit", fallbackText: t("speech.tokenUnit") },
						{ kind: "pack", key: "outLabel", fallbackText: t("balance.out") },
						{ kind: "tts", text: formatTokens(win.completion ?? 0) },
						{ kind: "pack", key: "tokenUnit", fallbackText: t("speech.tokenUnit") },
					];
					if (costPairs.length > 0) {
						parts.push({ kind: "pack", key: "costLabel", fallbackText: t("speech.costLabel") });
						for (const [currency, cost] of costPairs) {
							parts.push({ kind: "tts", text: formatCost(cost) });
							parts.push({ kind: "tts", text: currency });
						}
					}
					parts.push({ kind: "pack", key: "suffix", fallbackText: "" });
					speakNowParts(parts, uiLocale, ttsCfgRef.current, voicePackRef.current);
				};
				const rows = [];
				// 账户信息合并块：key 尾号 / 状态 / 各币种余额一行；充值按钮在标题右侧。
				const accountParts = [
					displayBalance.keyHint ?? "—",
					displayBalance.isAvailable === true ? t("balance.available") : t("balance.unavailable"),
					...infos.map((info) => `${info.totalBalance}${info.currency ? ` ${info.currency}` : ""}`),
				];
				rows.push(
					react.createElement(
						"div",
						{ key: "account", style: { padding: "3px 0" } },
						react.createElement(
							"dt",
							{ style: { margin: 0, fontSize: "10px", lineHeight: "14px", color: "var(--dsw-alias-label-secondary)" } },
							t("balance.accountInfo"),
						),
						react.createElement(
							"dd",
							{
								style: {
									margin: 0,
									display: "flex",
									alignItems: "center",
									gap: "8px",
									flexWrap: "wrap",
									fontSize: "12px",
									lineHeight: "18px",
									color: "var(--dsw-alias-label-primary)",
									fontVariantNumeric: "tabular-nums",
									overflowWrap: "anywhere",
								},
							},
							react.createElement("span", { style: { flex: "1 1 auto", minWidth: 0 } }, accountParts.join(" · ")),
							react.createElement(
								"button",
								{
									type: "button",
									onClick: () => setTopupOpen(true),
									style: {
										marginLeft: "auto",
										padding: "0 8px",
										borderRadius: "999px",
										cursor: "pointer",
										border: "1px solid var(--dsw-alias-separator-primary, var(--dsw-alias-border-l2))",
										background: "var(--dsw-alias-interactive-bg-hover)",
										color: "var(--dsw-alias-label-secondary)",
										fontSize: "11px",
										lineHeight: "18px",
									},
								},
								t("balance.topup"),
							),
						),
					),
				);
				// 令牌来源（已连接时）：紧跟账户信息下方展示（标题/正文
				// 两行 + 灰显「已登录」与「断开」按钮）。
				if (usage !== null && usage.status !== "no-token") {
					const tokenSource = typeof usage.tokenSource === "string" ? usage.tokenSource : null;
					rows.push(
						react.createElement(
							"div",
							{
								key: "token-source",
								style: { padding: "3px 0" },
							},
							react.createElement(
								"dt",
								{ style: { margin: 0, fontSize: "10px", lineHeight: "14px", color: "var(--dsw-alias-label-secondary)" } },
								t("balance.sourceLabel"),
							),
							react.createElement(
								"dd",
								{ style: { margin: 0, paddingTop: "2px", display: "flex", gap: "8px", alignItems: "center", flexWrap: "wrap" } },
								tokenSource === null
									? null
									: react.createElement(
											"span",
											{ style: { marginRight: "auto", minWidth: 0, fontSize: "12px", lineHeight: "18px", color: "var(--dsw-alias-label-secondary)" } },
											tokenSource === "browser" ? t("balance.sourceBrowser") : t("balance.sourceManual"),
										),
								react.createElement(
									"button",
									{
										type: "button",
										disabled: true,
										"aria-disabled": true,
										style: {
											display: "inline-flex",
											alignItems: "center",
											gap: "4px",
											padding: "1px 10px",
											borderRadius: "999px",
											cursor: "default",
											border: "1px solid var(--dsw-alias-separator-primary, var(--dsw-alias-border-l2))",
											background: "transparent",
											color: "var(--dsw-alias-label-secondary)",
											fontSize: "11px",
											lineHeight: "18px",
											opacity: 0.6,
										},
									},
									t("balance.loggedIn"),
								),
								react.createElement(
									"button",
									{
										type: "button",
										onClick: () => disconnectPlatform(),
										style: {
											display: "inline-flex",
											alignItems: "center",
											padding: "1px 10px",
											borderRadius: "999px",
											cursor: "pointer",
											border: "1px solid var(--dsw-alias-separator-primary, var(--dsw-alias-border-l2))",
											background: "transparent",
											color: "var(--dsw-alias-label-secondary)",
											fontSize: "11px",
											lineHeight: "18px",
										},
									},
									t("balance.disconnect"),
								),
							),
						),
					);
				}
				// 消耗明细区：同一区域水平翻页（指示点在上方）。
				//  - 第 1 页：当日 / 当月 / 30日内消耗（金额 + token）
				//  - 第 2 页：分模型 token 明细 + 按日 / 按月图表
				// 区域高度随页面内容动态调整、自身不滚动；完整内容依赖
				// 面板自身的纵向滚动条。
				const windowRows = [];
				if (usageWindows !== null) {
					windowRows.push(detailRow(t("balance.today"), usageWindowRows(usageWindows.today), { key: "w-today" }));
					windowRows.push(detailRow(t("balance.month"), usageWindowRows(usageWindows.month), { key: "w-month" }));
					windowRows.push(detailRow(t("balance.last30d"), usageWindowRows(usageWindows.last30d), { key: "w-last30d" }));
				} else {
					const isNoToken = usage !== null && usage.status === "no-token";
					windowRows.push(
						detailRow(
							t("balance.usage"),
							isNoToken ? t("balance.noToken") : t("balance.error"),
							{ key: "w-unavailable" },
						),
					);
				}
				// 分模型 token 明细（30 日内；接口按模型返回时才有）。
				const activeModels =
					usageWindows !== null && Array.isArray(usageWindows.last30d?.models)
						? usageWindows.last30d.models.filter(
								(row) => row.hit + row.miss + row.completion + row.cost > 0,
							)
						: [];
				const modelRows = [];
				if (activeModels.length > 0) {
					modelRows.push(
						detailRow(t("balance.models"), null, {
							key: "m-head",
							labelStyle: { color: "var(--dsw-alias-label-secondary)", marginTop: "4px" },
						}),
					);
					activeModels.forEach((modelRow, index) => {
						modelRows.push(
							detailRow(
								modelRow.model.length > 0 ? modelRow.model : t("balance.allModels"),
								[
									metricRow(t("balance.in"), formatTokens(modelRow.miss), { indent: true }),
									metricRow(t("balance.cacheHit"), formatTokens(modelRow.hit), { indent: true }),
									metricRow(t("balance.out"), formatTokens(modelRow.completion), { indent: true }),
									metricRow(t("speech.costLabel"), modelRow.cost > 0 ? formatCost(modelRow.cost) : "—", { indent: true }),
								],
								{ key: `m-${index}`, labelStyle: { paddingLeft: "10px", fontSize: "11px" }, valueStyle: { fontSize: "11px" } },
							),
						);
					});
				}
				const chartSeries = usage !== null && typeof usage.series === "object" ? usage.series : null;
				const chartElement =
					usageWindows !== null && chartSeries !== null
						? react.createElement(UsageChart, {
								t,
								series: chartSeries,
								mode: chartMode,
								onModeChange: (mode) => {
									setChartMode(mode);
									speakChartMode(mode);
								},
								width: chartWidth,
								peak: peakView,
								holiday: holidayView,
								holidayLabel,
							})
						: null;
				balanceBody = react.createElement("dl", { style: { margin: 0 } }, rows);
				if (usageWindows !== null) {
					balanceBody = react.createElement(
						react.Fragment,
						null,
						balanceBody,
						react.createElement(Pager, {
							t,
							pages: [
								react.createElement("dl", { key: "page-windows", style: { margin: 0 } }, windowRows),
								react.createElement(
									react.Fragment,
									{ key: "page-models" },
									modelRows.length > 0 ? react.createElement("dl", { style: { margin: 0 } }, modelRows) : null,
									chartElement,
								),
							],
							pageIndex: pagerIndex,
							onPageChange: setPagerIndex,
						}),
					);
				}
				// no-token：授权 UI。浏览器扫描启用时主通道为「前往登录」
				// （新标签页登录 + 轮询快扫自动拾取）；扫描禁用时回退旧版
				// 剪贴板回传流程。手动输入令牌始终作为不想登录时的备选。
				if (promptNoToken) {
					const waiting = connectState === "waiting";
					const showManual = touchDevice || manualOpen;
					const scanReport = promptScanReport;
					const scanNotFound = promptScanNotFound;
					const browserScanEnabled = promptBrowserScan;
					const scanning = displayBalanceState === "loading";
					const rescanButton = react.createElement(
						"button",
						{
							type: "button",
							disabled: scanning || waiting,
							onClick: () => (scanning || waiting ? void 0 : load(true, true)),
							style: {
								display: "inline-flex",
								alignItems: "center",
								marginTop: "10px",
								marginRight: "8px",
								padding: "3px 12px",
								borderRadius: "999px",
								cursor: scanning || waiting ? "default" : "pointer",
								border: "1px solid var(--dsw-alias-separator-primary, var(--dsw-alias-border-l2))",
								background: "var(--dsw-alias-interactive-bg-hover)",
								color: "var(--dsw-alias-label-secondary)",
								fontSize: "12px",
								lineHeight: "20px",
								opacity: scanning || waiting ? 0.6 : 1,
							},
						},
						scanning ? t("balance.scanning") : t("balance.rescan"),
					);
					// 主行动按钮：扫描启用 → 「前往登录」（新标签页登录 + 轮询
					// 自动拾取，桌面/触屏均可用；轮询中显示「检测登录中…」）；
					// 扫描禁用 → 旧版剪贴板回传流程（仅桌面）。
					const connectButton =
						touchDevice && !browserScanEnabled
							? null
							: react.createElement(
									"button",
									{
										type: "button",
										disabled: waiting,
										onClick: () => (waiting ? void 0 : browserScanEnabled ? startLogin() : startConnect()),
										style: {
											display: "inline-flex",
											alignItems: "center",
											marginTop: "10px",
											padding: "3px 12px",
											borderRadius: "999px",
											cursor: waiting ? "default" : "pointer",
											border: "1px solid var(--dsw-alias-separator-primary, var(--dsw-alias-border-l2))",
											background: "var(--dsw-alias-interactive-bg-hover)",
											color: "var(--dsw-alias-label-secondary)",
											fontSize: "12px",
											lineHeight: "20px",
											opacity: waiting ? 0.6 : 1,
										},
									},
									waiting
										? browserScanEnabled
											? t("balance.loginChecking")
											: t("balance.connecting")
										: browserScanEnabled
											? t("balance.loginGo")
											: t("balance.connect"),
								);
					// 手动输入为二级功能：扫描启用时只在未登录提示弹窗中提供
					// （不想登录时的备选），面板内不再单独展示入口；扫描禁用
					// 时保留旧入口（触屏设备主通道）。
					const manualLink =
						browserScanEnabled || touchDevice || waiting
							? null
							: react.createElement(
									"button",
									{
										type: "button",
										onClick: () => setManualOpen(!manualOpen),
										style: {
											display: "inline-flex",
											alignItems: "center",
											marginTop: "10px",
											marginLeft: "8px",
											padding: "1px 10px",
											borderRadius: "999px",
											cursor: "pointer",
											border: "1px solid var(--dsw-alias-separator-primary, var(--dsw-alias-border-l2))",
											background: "transparent",
											color: "var(--dsw-alias-label-secondary)",
											fontSize: "11px",
											lineHeight: "18px",
										},
									},
									t("balance.manualLink"),
								);
					const manualForm = !showManual
						? null
						: react.createElement(
								"div",
								{ style: { marginTop: "8px", display: "flex", gap: "6px", alignItems: "center" } },
								react.createElement("input", {
									type: "password",
									"aria-label": t("balance.manualPlaceholder"),
									autoComplete: "off",
									placeholder: t("balance.manualPlaceholder"),
									value: manualToken,
									onChange: (event) => setManualToken(event.target.value),
									onKeyDown: (event) => {
										if (event.key === "Enter") saveManualToken();
									},
									style: {
										flex: 1,
										minWidth: 0,
										padding: "4px 8px",
										borderRadius: "8px",
										border: "1px solid var(--dsw-alias-border-l3)",
										background: "var(--dsw-alias-bg-layer-2, transparent)",
										color: "var(--dsw-alias-label-primary)",
										fontSize: "12px",
										lineHeight: "18px",
									},
								}),
								react.createElement(
									"button",
									{
										type: "button",
										disabled: manualSaving || manualToken.trim().length === 0,
										onClick: saveManualToken,
										style: {
											padding: "3px 12px",
											borderRadius: "999px",
											cursor: manualSaving || manualToken.trim().length === 0 ? "default" : "pointer",
											border: "1px solid var(--dsw-alias-separator-primary, var(--dsw-alias-border-l2))",
											background: "var(--dsw-alias-interactive-bg-hover)",
											color: "var(--dsw-alias-label-secondary)",
											fontSize: "12px",
											lineHeight: "20px",
											opacity: manualSaving || manualToken.trim().length === 0 ? 0.6 : 1,
										},
									},
									t("balance.manualSave"),
								),
							);
					balanceBody = react.createElement(
						react.Fragment,
						null,
						balanceBody,
						rescanButton,
						connectButton,
						manualLink,
						manualForm,
						react.createElement(
							"p",
							{
								style: {
									margin: "8px 0 0",
									fontSize: "11px",
									lineHeight: "16px",
									color: "var(--dsw-alias-label-secondary)",
									whiteSpace: "pre-wrap",
									wordBreak: "break-word",
								},
							},
							waiting
								? browserScanEnabled
									? t("balance.loginWaiting")
									: t("balance.connectWaiting")
								: connectState === "timeout"
									? browserScanEnabled
										? t("balance.loginTimeout")
										: t("balance.connectTimeout")
									: scanNotFound
										? `${t("balance.scanHint")}${
												scanReport.candidates > 0 ? t("balance.scanInvalidCandidates", { count: scanReport.candidates }) : ""
											}`
										: touchDevice
											? t("balance.connectGuideMobile")
											: t("balance.connectGuide"),
						),
					);
				} else if (usage !== null && usage.status === "error" && usageMessage !== null) {
					// error 状态：展示错误详情（小字块）。
					balanceBody = react.createElement(
						react.Fragment,
						null,
						balanceBody,
						react.createElement(
							"p",
							{
								style: {
									margin: "8px 0 0",
									fontSize: "11px",
									lineHeight: "16px",
									color: "var(--dsw-alias-label-secondary)",
									whiteSpace: "pre-wrap",
									wordBreak: "break-word",
								},
							},
							usageMessage,
						),
					);
				}
			}


			// 设置视图的内容（面板内联，见 SettingsContent）。构造一次，
			// 由 settingsOpen 决定面板里渲染它还是常规内容。
			const settingsContent = react.createElement(SettingsContent, {
				t,
				tab: settingsTab,
				onTabChange: setSettingsTab,
				onClose: () => {
					setSettingsOpen(false);
					// 焦点还给 ⚙：返回按钮随设置视图一起消失，不接住就掉到
					// body，键盘用户会丢失位置（与打开时 autoFocus 对称）。
					window.requestAnimationFrame(() => settingsButtonRef.current?.focus());
				},
				enterSwapOn,
				onToggleEnterSwap: toggleEnterSwap,
				mobileKbGuardOn,
				onToggleMobileKbGuard: toggleMobileKbGuard,
				headerFullscreenOn,
				onToggleHeaderFullscreen: toggleHeaderFullscreen,
				fullscreenRailOn,
				onToggleFullscreenRail: toggleFullscreenRail,
				jumpOn,
				onToggleJump: toggleJump,
				devUnlocked,
				aboutContent: react.createElement(AboutSettingsContent, {
					t,
					debugInfo,
					devForcedDisabled,
					devUnlocked,
					onUnlockDev: handleUnlockDev,
					onRefreshDebugInfo: refreshDebugInfo,
				}),
				developerContent: react.createElement(DeveloperSettingsContent, {
					t,
					dev: devCfg,
					onDevChange: updateDev,
					onLockDev: handleLockDev,
					onResetDevOptions: resetDevOptions,
					ttsCfg,
					onTtsChange: changeTts,
					exportDebugInfo,
					debugInfo,
					onRefreshDebugInfo: refreshDebugInfo,
					uiDebug,
				}),
				voiceContent: react.createElement(VoiceSettingsModal, {
					t,
					autoOn: speechOn,
					onToggleAuto: toggleSpeech,
					ttsCfg,
					uiLocale,
					onTtsChange: (next) => {
						setTtsCfg(next);
						writeTtsConfig(next);
					},
					packs: voicePacks,
					activeId: activePackId,
					packBusy,
					packMessage,
					onImportFile: importVoicePack,
					onActivate: activatePack,
					onRemovePacks: removePacks,
					onAudition: (url) => {
						stopActiveSpeech();
						playAudioSrc(url).catch(() => {});
					},
					onTestTts: () => {
						stopActiveSpeech();
						ttsSpeak(t("voice.ttsTestText"), uiLocale, ttsCfgRef.current).catch(() => {});
					},
					recordings,
					recordingKey,
					onStartRecording: (key) => guardEdit(() => startRecording(key)),
					onStopRecording: (discard) => stopRecorder(discard === true),
					onPlayRecording: (key) => {
						const rec = recordings[key];
						if (rec !== void 0 && typeof rec.url === "string") {
							stopActiveSpeech();
							playAudioSrc(rec.url).catch(() => {});
						}
					},
					onDeleteRecording: (key) => guardEdit(() => deleteRecording(key)),
					onImportSegmentFile: (key, file) => guardEdit(() => importSegmentAudio(key, file)),
					greetingSlots,
					greetingRecordings,
					onAddGreeting: () => guardEdit(addGreeting),
					onRemoveGreeting: (id) => guardEdit(() => removeGreeting(id)),
					onStartGreetingRecording: (id) => guardEdit(() => startRecording(`greet:${id}`)),
					onImportGreeting: (id, file) => guardEdit(() => importGreetingAudio(id, file)),
					onPlayGreeting: (id) => {
						const rec = greetingRecordings[id];
						if (rec !== void 0 && typeof rec.url === "string") {
							stopActiveSpeech();
							playAudioSrc(rec.url).catch(() => {});
						}
					},
					onDeleteGreetingRec: (id) => guardEdit(() => deleteGreetingRec(id)),
					recordedCount: Object.keys(recordings).length + Object.keys(greetingRecordings).length,
					onCompileInstall: () => guardEdit(compileInstallPack),
					editConfirmOpen,
					onConfirmEdit: confirmEdit,
					onCancelEdit: cancelEdit,
					packNameInput,
					onPackNameInput: setPackNameInput,
					packLangInput,
					onPackLangInput: setPackLangInput,
					onDownloadPack: downloadVoicePack,
					onClose: () => setSettingsOpen(false),
				}),
			});
			// 常规内容（用量 / 余额）与设置视图二选一。
			const normalContent = react.createElement(
				react.Fragment,
				null,
				react.createElement(
					"div",
					{ style: { display: "flex", alignItems: "center", gap: "4px", marginBottom: "12px", flexWrap: "wrap" } },
					react.createElement(
						"div",
						{ role: "tablist", "aria-label": t("tab.aria"), style: { display: "flex", gap: "4px" } },
						tabButton(TAB_USAGE, tab === TAB_USAGE),
						tabButton(TAB_BALANCE, tab === TAB_BALANCE),
						tabButton(TAB_STATUS, tab === TAB_STATUS),
					),
					billingBadge(t, holidayView ? "holiday" : peakView ? "peak" : null, holidayLabel),
					react.createElement("span", { style: { flex: "1 1 auto" } }),
					settingsButton,
				),
				tab === TAB_USAGE ? usageBody : tab === TAB_STATUS ? statusBody : balanceBody,
			);
			return react.createElement(
				"span",
				{ ref: rootRef, style: { display: "inline-flex", position: "relative" } },
				react.createElement(
					primitives.Tooltip,
					{
						label: billingAria,
						side: "top",
						delayMs: 200,
						disabled: open,
					},
					react.createElement(
						"button",
						{
							type: "button",
							"data-dsh-api-balance": "",
							"data-holiday-theme": holidayTheme ?? void 0,
							"aria-label": billingAria,
							"aria-haspopup": "dialog",
							"aria-expanded": open,
							onClick: () => setOpen(!open),
							style: {
								// 2026-11-07：照 dsh 原版的样子排——圆环在左、百分比文字在右，
								// 不是把数字叠进圆环里（那样 20px 的圈里塞三个字符，怎么调都糊）。
								height: "28px",
								minWidth: "28px",
								position: "relative",
								color: "var(--dsw-alias-label-secondary)",
								cursor: "pointer",
								background: "transparent",
								border: "none",
								borderRadius: "999px",
								flex: "none",
								display: "inline-flex",
								alignItems: "center",
								justifyContent: "center",
								gap: "4px",
								padding: "0 2px",
							},
						},
						react.createElement(
							"svg",
							{ viewBox: "0 0 14 14", width: "20", height: "20", "aria-hidden": true },
							react.createElement("circle", {
								cx: "7",
								cy: "7",
								r: RADIUS,
								fill: "none",
								stroke: peakView ? "rgba(229, 72, 77, 0.35)" : holidayView ? "var(--dshAb-holiday-track)" : "var(--dsw-alias-border-l3)",
								strokeWidth: "2px",
							}),
							react.createElement("circle", {
								cx: "7",
								cy: "7",
								r: RADIUS,
								fill: "none",
								stroke: peakView ? "var(--dshAb-danger-text)" : holidayView ? "var(--dshAb-holiday-accent)" : "var(--dsw-alias-label-secondary)",
								strokeWidth: "2px",
								strokeLinecap: "round",
								strokeDasharray: `${(CIRCUMFERENCE * percent) / 100} ${CIRCUMFERENCE}`,
								transform: "rotate(-90 7 7)",
							}),
						),
						// 原版把百分比放在圆环**右边**，字号跟状态栏其他文字一致。
						// `reading` 本身已是 `${percent}%`，别再补一个 %（曾显示成 `41%%`）。
						react.createElement(
							"span",
							{
								"aria-hidden": true,
								style: { fontSize: "11px", lineHeight: 1, whiteSpace: "nowrap", color: holidayView ? "var(--dshAb-holiday-text)" : void 0 },
							},
							`${readingWithCost}`,
						),
					),
				),
				panelMounted &&
					reactDOM.createPortal(
						react.createElement(
							"div",
							{
								role: "dialog",
								className: "dshAbPanel",
						"data-holiday-theme": holidayTheme ?? void 0,
								"aria-label": settingsOpen ? t("settings.title") : t("usage.headline"),
								ref: panelRef,
								style: {
									zIndex: 900,
									boxSizing: "border-box",
									// 材质 + 外框照抄 0.2.0 的原生面板（JObwrW_panel）：
									// 半透明 fill 必须配 backdrop 模糊，elevation 阴影自带
									// 描边故不再画实线边框（0.1.x 由 fallback 阴影兜底）。
									...menuSurfaceStyle,
									"--dsw-elevation-stroke-color": "var(--dsw-alias-border-l1)",
									border: 0,
									// 宽度 / 高度都来自内容实测（见上面的 ResizeObserver），
									// 这里用显式 px 让 width / height 过渡可插值。
									width: panelWidth,
									minWidth: Math.min(264, panelMaxWidth),
									maxWidth: panelMaxWidth,
									maxHeight: panelMaxHeight,
									overflowX: "hidden",
									WebkitOverflowScrolling: "touch",
									boxShadow: elevatedShadow,
									color: "var(--dsw-alias-label-secondary)",
									cursor: "default",
									borderRadius: "12px",
									padding: "12px",
									// 高度：内容实测值（见 panelHeight 的同步 effect）。首帧
									// 不写 height，让自然高度先落位；之后数值↔数值才播过渡。
									height: panelHeight !== null ? `${panelHeight}px` : void 0,
									// 高度/宽度/显隐共用一条时间轴（见 panelMotionTransition）。
									transition: panelMotionTransition(reducedMotion),
									// 显隐：透明度 + 从右下角轻微缩放。收起时 DOM 留到过渡
									// 结束才卸载（panelMounted），这里只写目标值。
									opacity: panelVisible ? 1 : 0,
									transform: panelVisible ? "scale(1)" : "scale(0.96)",
									transformOrigin: "bottom right",
									pointerEvents: panelVisible ? "auto" : "none",
									fontSize: "12px",
									lineHeight: "20px",
									// document 级 fixed 定位（与设置弹窗同架构）：不受
									// 会话区裁剪/坐标影响，视口内硬钳制不出界。
									position: "fixed",
									// 未定位（panelRight 还是 null）时先藏起来：此时写
									// right/bottom 会落在 0/0（右下角），刷新后首次
									// 打开就会看到一个错位的面板。
									right: `${panelRight ?? 0}px`,
									bottom: `${panelBottom ?? 0}px`,
									visibility: panelRight !== null ? "visible" : "hidden",
								},
							},
							react.createElement(
								"div",
								{
									ref: panelContentRef,
									style: {
										// 普通视图：自然宽度（上限是锚点左侧的可用空间）；设置视图：
										// 固定可读宽度，但同样不超过可用空间。
										width: settingsOpen
											? `${Math.min(520, panelContentMaxWidth)}px`
											: "max-content",
										minWidth: `${Math.min(240, panelContentMaxWidth)}px`,
										maxWidth: `${panelContentMaxWidth}px`,
									},
								},
								react.createElement(
									react.Fragment,
									null,
									debugHud,
									settingsOpen ? settingsContent : normalContent,
								),
							),
						),
						document.body,
					),
				topupOpen
					? react.createElement(TopupModal, { t, onClose: () => setTopupOpen(false) })
					: null,
				tab === TAB_BALANCE &&
				promptNoToken &&
				promptBrowserScan &&
				promptScanNotFound &&
				!loginPromptDismissed
					? react.createElement(LoginPromptModal, {
							t,
							waiting: connectState === "waiting",
							onClose: () => setLoginPromptDismissed(true),
							onGoLogin: () => (connectState === "waiting" ? void 0 : startLogin()),
							onManual: () => {
								setLoginPromptDismissed(true);
								setManualOpen(true);
							},
						})
					: null,
				recordingKey !== null
					? (() => {
							// 问候槽位与片段分开取标签/示例文本（示例贴近默认 TTS）。
							const recIsGreeting = recordingKey.startsWith("greet:");
							const recIndex = recIsGreeting ? (Number.parseInt(recordingKey.slice(6), 10) || 0) : 0;
							const recLabel = recIsGreeting
								? t("voice.greetingLabel", { n: recIndex + 1 })
								: t(`voice.seg.${recordingKey}`);
							const recSample = recIsGreeting
								? greetingSampleTextFor(packLangInput, recIndex)
								: sampleTextFor(packLangInput, recordingKey);
							return reactDOM.createPortal(
							react.createElement(
								"div",
								{
									role: "dialog",
									"aria-modal": false,
									"aria-label": t("voice.recordingTitle", { label: recLabel }),
									style: {
										position: "fixed",
										right: "20px",
										bottom: "20px",
										zIndex: 1004,
										width: "min(320px, 92vw)",
										...menuSurfaceStyle,
										border: "1px solid var(--dsw-alias-border-inverted)",
										borderRadius: "12px",
										boxShadow: "var(--dsw-shadow-lv3)",
										padding: "12px 14px",
										display: "flex",
										flexDirection: "column",
										gap: "8px",
									},
								},
								react.createElement(
									"div",
									{
										style: {
											display: "flex",
											alignItems: "center",
											gap: "8px",
											fontSize: "13px",
											fontWeight: 600,
											color: "var(--dsw-alias-label-primary)",
										},
									},
									react.createElement(
										"span",
										{
											style: {
												width: "10px",
												height: "10px",
												borderRadius: "999px",
												background: "#e5484d",
												display: "inline-block",
												// 录音脉冲：呼吸式缓入缓出（显式写成非线性曲线，
												// 与其它过渡同一族；循环动画不支持「打断」也不需要）。
												animation: "dshAbRecPulse 1s cubic-bezier(0.42, 0, 0.58, 1) infinite",
											},
										},
									),
									t("voice.recordingTitle", { label: t(`voice.seg.${recordingKey}`) }),
									react.createElement(
										"span",
										{ style: { marginLeft: "auto", fontSize: "12px", color: "var(--dsw-alias-label-secondary)" } },
										`${recElapsed}s`,
									),
								),
								react.createElement("canvas", {
									ref: recCanvasRef,
									width: 288,
									height: 44,
									style: { width: "100%", borderRadius: "8px", background: "var(--dsw-alias-bg-layer-2, transparent)" },
								}),
								react.createElement(
									"p",
									{
										style: {
											margin: 0,
											fontSize: "11px",
											lineHeight: "16px",
											color: "var(--dsw-alias-label-secondary)",
										},
									},
									t("voice.recordingTip"),
								),
								react.createElement(
									"p",
									{
										style: {
											margin: 0,
											fontSize: "14px",
											lineHeight: "22px",
											color: "var(--dsw-alias-label-primary)",
											fontWeight: 500,
										},
									},
									recSample,
								),
								react.createElement(
									"div",
									{ style: { display: "flex", gap: "8px" } },
									react.createElement(
										"button",
										{
											type: "button",
											onClick: () => stopRecorder(false),
											style: {
												flex: 1,
												padding: "6px 14px",
												borderRadius: "999px",
												cursor: "pointer",
												border: "1px solid var(--dsw-alias-brand-primary, #4d6bfe)",
												background: "var(--dshAb-primary-bg, var(--dsw-alias-brand-primary, #4d6bfe))",
												color: "var(--dshAb-primary-text, #fff)",
												fontSize: "13px",
												lineHeight: "20px",
											},
										},
										t("voice.saveStop"),
									),
									react.createElement(
										"button",
										{
											type: "button",
											onClick: () => stopRecorder(true),
											style: {
												padding: "6px 14px",
												borderRadius: "999px",
												cursor: "pointer",
												border: "1px solid var(--dsw-alias-separator-primary, var(--dsw-alias-border-l2))",
												background: "transparent",
												color: "var(--dsw-alias-label-secondary)",
												fontSize: "13px",
												lineHeight: "20px",
											},
										},
										t("voice.discard"),
									),
								),
							),
							document.body,
						);
						})()
					: null,
			);
		}

		/** 中文文案。 */
		const zh = {
			"tab.aria": "面板视图切换",
			"tab.usage": "用量",
			"tab.balance": "余额",
			"tab.status": "状态",
			"tab.statusHint": "服务状态与最近事件",
			"status.headline": "服务状态",
			"status.ok": "正常",
			"status.degraded": "异常",
			"status.unknown": "未知",
			"status.loading": "正在获取…",
			"status.empty": "没有可显示的事件",
			"status.eventsLabel": "最近事件列表",
			"status.stripAria": "30 天状态条：{affected}/{days} 天有异常",
			"status.failureEmpty": "上一次请求失败（空响应或未登录），下面是从状态页拿到的信息。",
			"status.refresh": "刷新",
			"status.loadMore": "加载更多",
			"status.end": "已经到底了",
			"tab.balanceHint": "切换至余额并刷新数据",
			"pager.pageLabel": "第 {n} 页（共 {total} 页）",
			"usage.aria": "上下文已用 {percent}",
			"usage.headline": "上下文已用",
			"usage.system": "系统提示词",
			"usage.tools": "工具",
			"usage.messages": "对话消息",
			"balance.loading": "查询余额中…",
			"balance.error": "余额查询失败",
			"balance.refresh": "刷新数据",
			"balance.key": "API Key",
			"balance.accountInfo": "账户信息",
			"balance.status": "账户状态",
			"balance.available": "余额充足",
			"balance.unavailable": "余额不足",
			"balance.topup": "充值",
			"balance.topupTitle": "账户充值",
			"balance.topupNote": "DeepSeek 平台的安全验证不允许在面板内嵌充值页面（浏览器阻止第三方 Cookie 后挑战无法通过）。点击下方按钮在新窗口打开充值页面，充值完成后回到本页即可查看最新余额。",
			"balance.topupOpenButton": "打开充值页面",
			"balance.topupClose": "关闭",
			"balance.total": "总余额",
			"balance.today": "当日消耗",
			"balance.month": "当月消耗",
			"balance.last30d": "30日内消耗",
			"balance.in": "入",
			"balance.cacheHit": "缓存命中",
			"balance.out": "出",
			"balance.models": "分模型（30日内）",
			"balance.allModels": "全部模型",
			"balance.usage": "用量",
			"balance.noToken": "未连接平台",
			"balance.rescan": "重新扫描本机浏览器",
			"balance.scanning": "正在扫描本机浏览器…",
			"balance.scanHint": "未在本机浏览器检测到平台登录态：请先在浏览器登录 platform.deepseek.com，再点「重新扫描」。",
			"balance.loginPromptTitle": "未检测到平台登录",
			"balance.loginPromptBody": "本机浏览器尚未登录 platform.deepseek.com。点击「前往登录」将在新标签页打开平台登录页；登录完成后回到本页，用量将自动显示。",
			"balance.loginGo": "前往登录",
			"balance.loginChecking": "检测登录中…",
			"balance.loggedIn": "✓ 已登录",
			"balance.loginWaiting": "已在新标签页打开登录页，等待登录完成…（登录后令牌自动获取）",
			"balance.loginTimeout": "尚未检测到登录完成。请确认已在新标签页登录，然后点「重新扫描」。",
			"balance.loginClose": "稍后再说",
			"balance.manualFallback": "手动输入令牌",
			"balance.sourceLabel": "令牌来源",
			"balance.sourceBrowser": "本机浏览器自动获取",
			"balance.sourceManual": "手动连接",
			"chart.title": "用量图表",
			"chart.aria": "用量图表（{mode}，{count} 个数据点）：{detail}",
			"chart.daily": "按日",
			"chart.monthly": "按月",
			"balance.connect": "获取平台令牌",
			"balance.connecting": "等待授权…",
			"balance.connectGuide": "已打开 platform.deepseek.com/usage 并把读取令牌的命令复制到剪贴板：在该页控制台（F12 → Console）粘贴并回车，复制输出的令牌，粘贴到下方输入框保存。",
			"balance.connectGuideMobile": "在已登录 platform.deepseek.com 的电脑浏览器控制台执行 JSON.parse(localStorage.getItem('userToken')).value，将输出的令牌粘贴到上方输入框保存；或在电脑上完成一次「连接平台」后，本机所有设备自动共享。",
			"balance.connectWaiting": "等待授权回传中… 请切换到刚打开的平台页面，在控制台粘贴已复制的命令并回车。",
			"balance.connectTimeout": "未检测到授权回传。请确认平台页已登录、命令已粘贴回车，然后重试。",
			"balance.manualLink": "手动输入",
			"balance.manualPlaceholder": "粘贴平台令牌…",
			"balance.manualSave": "保存",
			"balance.disconnect": "断开",
			"balance.speechBroadcast": "🔊 播报语音用量",
			"speech.broadcastUsage": "播报当前用量",
			"speech.broadcastBalance": "播报当前余额",
			"speech.testLow": "测试音频：低用量警告",
			"speech.tokenUnit": "个 token",
			"speech.costLabel": "金额",
			"speech.testDead": "测试音频：余额不足警告",
			"balance.speechOn": "🔔 语音提醒：开",
			"balance.speechOff": "🔕 语音提醒：关",
			"speech.dead": "主人，余额不足啦，我快饿晕了，快喂我吃 token！",
			"speech.low": "主人，token 快吃完了，记得喂我哦！",
			"balance.voiceSettings": "⚙ 语音设置",
			"voice.title": "语音设置",
			"speech.debugExported": "调试信息已导出，把这个文件发给我",
			"speech.debugExportFailed": "导出失败：{error}",
			"speech.btnLabel": "朗读这一条",
			"speech.fallbackBrowserToast": "Breeze 连不上，已改用浏览器语音",
			"speech.breezeUnreachableHint": "Breeze 连不上。可在 ⚙ 设置 → 语音 → 模型 安装本地 Breeze，或在「朗读」里开启浏览器语音回落。",
			"speech.speakFailed": "朗读失败：{code}",
			"speech.codeNotFound": "没找到这段代码（pre={pre}）",
			"speech.noReadableText": "这一条没有可朗读的正文（诊断 {diag}）",
			"speech.tooLong": "文本过长，无法朗读",
			"speech.pausedToast": "播放按钮处于「已暂停」状态（设置 → 语音 → 排查）",
			"speech.codeWrapper": "，代码。{body}，代码结束。",
			"speech.tableWrapper": "，表格。{rows}，表格结束。",
			"speech.codeLineJoin": "，",
			"speech.tableCellJoin": "，",
			"speech.tableRowJoin": "；",
			"speech.codeBlockToken": "，代码块，",
			"voice.serviceUnreachable": "连不上（{reason}）",
			"voice.serviceDegraded": "降级：后端 {backend}",
			"voice.serviceOkNoBackend": "正常",
			"voice.serviceOk": "正常 · {backend}",
			"voice.modelInstallFailed": "模型安装失败",
			"status.componentCount": "{count} 个组件",
			"balance.scanInvalidCandidates": "（{count} 个候选无效）",
			"apiErr.apiKeyMissing": "未配置 API Key（credential-ref {apiKeyEnv}）",
			"apiErr.balanceHttp": "DeepSeek /user/balance 返回 {status}{body}",
			"apiErr.balanceEmpty": "DeepSeek /user/balance 返回空响应（网关可能拦了这次请求），请稍后重试",
			"apiErr.balanceInvalidJson": "DeepSeek /user/balance 返回非 JSON 响应，请稍后重试",
			"apiErr.balanceTimeout": "查询 DeepSeek 余额超时",
			"apiErr.balanceFailed": "查询失败 — {detail}",
			"apiErr.notConnected": "尚未连接 DeepSeek 平台",
			"apiErr.tokenInvalid": "平台令牌已失效，请重新连接",
			"apiErr.usageHttp": "用量接口返回 {status}{body}",
			"apiErr.usageBodyEmpty": "用量接口返回空响应（平台网关可能拦了这次请求），请稍后重试",
			"apiErr.usageBodyInvalid": "用量接口返回非 JSON 响应（平台网关可能拦了这次请求），请稍后重试",
			"apiErr.usageBodyEmptyAndInvalid": "用量接口返回了空响应与非 JSON（平台网关可能拦了这次请求），请稍后重试",
			"apiErr.usageTimeout": "用量查询超时",
			"apiErr.usageFailed": "用量查询失败 — {detail}",
			"apiErr.voiceInvalidJson": "请求体不是有效 JSON",
			"apiErr.voiceInvalidMode": "voiceMode 只能是 default 或 clone",
			"apiErr.voiceCloneMissing": "还没有保存的克隆音色",
			"apiErr.modelInvalidMode": "modelMode 只能是 default 或 variant",
			"apiErr.modelBusy": "已有模型切换在进行，请稍后再试",
			"apiErr.modelDisabled": "当前部署未启用模型切换；默认模型与克隆音色仍可使用。",
			"apiErr.managedInvalidAction": "未知的托管操作：{action}",
			"apiErr.managedUnavailable": "当前部署已配置外部 Breeze 服务，不能使用插件托管",
			"apiErr.managedUnsupported": "插件托管 Breeze 仅支持 Linux x64（当前：{platform}/{arch}）",
			"apiErr.managedNixos": "NixOS 上不启用插件内置托管；NixKits 的 services.dsh-voice 会生成同一份语音配置并管理 Breeze，也可以设置 DSH_VOICE_ENDPOINT 指向外部 Breeze。非 NixOS 可按同一配置结构手写。",
			"apiErr.managedLicenseRequired": "需要先同意 Breeze 模型权重许可才能下载",
			"apiErr.managedBusy": "本地 Breeze 正在安装、启动或切换，请稍候",
			"apiErr.managedNotInstalled": "本地 Breeze 运行时尚未安装",
			"apiErr.managedNotEnabled": "本地 Breeze 尚未启用",
			"apiErr.managedStartFailed": "本地 Breeze 启动失败：{detail}",
			"apiErr.managedGlibcTooOld": "glibc 版本过旧（{version}），Breeze 需要 2.35 或更高",
			"apiErr.managedCpuUnsupported": "当前 CPU 不支持 AVX2，无法运行 Breeze",
			"apiErr.managedModelMissing": "Breeze 模型文件不存在：{variant}",
			"apiErr.managedNoPort": "找不到可用的本地回环端口（从 {preferred} 起）",
			"apiErr.runtimeDownloadHttp": "下载 Breeze 运行时失败：HTTP {status}",
			"apiErr.runtimeDownloadFailed": "下载 Breeze 运行时失败：{detail}",
			"apiErr.runtimeSizeMismatch": "Breeze 运行时大小不匹配（{received} != {expected}）",
			"apiErr.runtimeChecksumMismatch": "Breeze 运行时校验失败",
			"apiErr.runtimeExtractFailed": "解压 Breeze 运行时失败：{detail}",
			"apiErr.runtimeMissing": "Breeze 运行时未安装",
			"apiErr.modelUnknownVariant": "未知的模型分支",
			"apiErr.voiceSaveConfigFailed": "无法保存音色配置：{detail}",
			"apiErr.modelSwitchFailed": "模型切换失败：{detail}",
			"apiErr.modelRollbackFailed": "模型切换失败，回滚也失败：{detail}（请检查 breeze-tts 服务）",
			"apiErr.modelDownloadHttp": "模型下载失败：HTTP {status}",
			"apiErr.modelSizeMismatch": "模型大小不匹配（{received} != {expected}）",
			"apiErr.modelChecksumMismatch": "模型校验失败：sha256 不匹配（期望 {expected}，得到 {got}）",
			"apiErr.modelDownloadFailed": "模型下载失败：{detail}",
			"apiErr.cloneMultipartRequired": "上传必须是 multipart/form-data",
			"apiErr.cloneUploadTooLarge": "上传内容过大",
			"apiErr.cloneInvalidMultipart": "multipart 表单无效",
			"apiErr.cloneTextRequired": "参考文本必填",
			"apiErr.cloneTextTooLong": "参考文本过长（最多 4000 字）",
			"apiErr.cloneAudioRequired": "参考音频必填",
			"apiErr.cloneAudioUnreadable": "无法读取参考音频",
			"apiErr.cloneAudioSize": "参考音频为空或过大",
			"apiErr.cloneAudioNotWav": "参考音频必须是 WAV",
			"apiErr.cloneSaveFailed": "无法保存克隆音色：{detail}",
			"apiErr.holidayDataUnavailable": "节假日数据暂时取不到（已退回普通峰谷判定）",
			"voice.tabModel": "模型",
			"voice.tabVoice": "音色",
			"voice.tabSpeech": "朗读",
			"voice.tabDebug": "排查",
			"voice.tabsAria": "语音设置分类",
			"voice.panelModelTitle": "语音服务与模型",
			"voice.panelVoiceTitle": "音色与克隆",
			"voice.autoReadLabel": "每轮结束自动朗读",
			"voice.autoReadOn": "自动朗读：开",
			"voice.autoReadOff": "自动朗读：关",
			"voice.autoReadHint": "只在每轮回复结束时播最后一条；正文停止变化 1.2 秒后才开口",
			"voice.speedLabel": "朗读速度",
			"voice.speedNormal": "1×（原速）",
			"voice.speedHint": "只影响播放速度，不改变合成本身（Breeze 不支持调速）",
			"voice.fallbackLabel": "Breeze 连不上时",
			"voice.fallbackOn": "回落到浏览器语音：开",
			"voice.fallbackOff": "回落到浏览器语音：关",
			"voice.fallbackOnHint": "会用浏览器自带语音念（音色不同，会提示一次）",
			"voice.fallbackOffHint": "不换声音，弹出通知气泡说明原因",
			"voice.diagnosticsLabel": "排查",
			"voice.pausePaused": "播放按钮：已暂停",
			"voice.pauseNormal": "播放按钮：正常",
			"voice.pauseHint": "暂停会移除所有朗读按钮；用来看白屏是不是它们引起的",
			"voice.diagnosticsToolsLabel": "排查用",
			"voice.exportDebug": "导出调试信息",
			"voice.exportDebugHint": "下载一个 JSON 文件发给我——里面有 DOM 结构、控制台报错和插件状态",
			"voice.settingsSaved": "已保存",
			"voice.configLoading": "读取语音配置中…",
			"voice.breezeSectionTitle": "Breeze 语音模型与音色",
			"voice.modelLabel": "模型",
			"voice.modelCurrent": "当前模型",
			"voice.modelDefaultShort": "默认",
			"voice.modelDefaultOption": "使用默认",
			"voice.modelApply": "应用模型（重启 Breeze）",
			"voice.modelWorking": "处理中…",
			"voice.modelDownloading": "正在下载模型 {variant}（{percent}%）…",
			"voice.modelRestarting": "正在重启 Breeze 切换模型…",
			"voice.modelRestartHint": "模型分支来自官方预设（地址与校验值已内置）；首次选择会下载到本机模型目录并校验，随后重启 breeze-tts 服务（影响所有语音出口）。默认使用部署声明的模型。",
			"voice.modelUnsupported": "当前部署未启用模型切换接口；仍可使用默认模型与音色克隆。",
			"voice.voiceLabelMode": "音色",
			"voice.voiceCurrent": "当前音色",
			"voice.voiceDefaultShort": "默认",
			"voice.autoVoice": "自动音色（语音设计）",
			"voice.managedTitle": "本地 Breeze（插件托管）",
			"voice.managedInstallDesc": "本机没有检测到外部 Breeze 服务。可由插件下载并启动本地 Breeze-TTS-2（仅 Linux x64）：约 72 MB 运行时 + 3.6 GB q8_0 模型，权重适用 BreezeBlue Research and Non-Commercial License，服务只监听本机回环地址。",
			"voice.managedInstallBtn": "下载并启用本地 Breeze（同意权重许可）",
			"voice.managedStartBtn": "启动",
			"voice.managedStopBtn": "停用",
			"voice.managedRestartBtn": "重启",
			"voice.managedRunning": "运行中",
			"voice.managedStopped": "已安装 · 已停用",
			"voice.managedNotInstalled": "未安装",
			"voice.managedStarting": "正在启动本地 Breeze...",
			"voice.managedInstalling": "正在准备本地 Breeze...",
			"voice.managedRuntimeDownloading": "下载 Breeze 运行时（{percent}%）",
			"voice.managedExtracting": "解压 Breeze 运行时...",
			"voice.managedUnsupported": "当前平台（{platform}/{arch}）不支持插件托管 Breeze（仅 Linux x64）；可设置外部 Breeze 端点或使用浏览器语音回落。",
			"voice.managedNixosHint": "NixOS 上不启用插件内置托管；NixKits 的 services.dsh-voice 会生成同一份语音配置并管理 Breeze，也可以设置 DSH_VOICE_ENDPOINT 指向外部 Breeze。非 NixOS 可按同一配置结构手写。",
			"voice.managedEndpoint": "端点",
			"voice.managedVersion": "运行时版本",
			"voice.managedError": "本地 Breeze 错误：{detail}",
			"voice.agentPromptTitle": "外部 Breeze 配置提示词（交给智能体）",
			"voice.agentPromptDesc": "当前未启用插件内置 Breeze。可以把下面的提示词复制给你的编码智能体，让它帮你安装/连接外部 Breeze，并写好配置文件。",
			"voice.agentPromptCopy": "复制提示词",
			"voice.agentPromptCopied": "已复制",
			"voice.agentPromptCopyFailed": "复制失败，请手动选择文本复制",
			"voice.agentPromptText": "你正在协助配置「用量环」插件的外部 Breeze-TTS-2 语音服务（当前平台：{platform}）。如果用户已有可用的 Breeze 服务，可跳过下载与启动步骤，直接写配置并验证。请实际执行下面步骤并报告真实输出；失败时说清原因，不要假装通过。\n\n1. 确认平台：上游 HoppouAI/Breeze-TTS-2.cpp v0.1.7 提供 linux-x64 与 windows-x64 预编译包（Linux 需要 glibc ≥ 2.35、AVX2、Vulkan loader 或 CPU 回落；无 macOS/ARM 预编译）。若当前平台没有预编译包，请先询问用户改用远程的、兼容 `/v1/audio/speech` 的 Breeze 服务，不要硬编不可用的版本。若在容器/WSL 中 Vulkan 不可用而回落到 CPU，请如实报告实际后端。\n2. 获取二进制与权重：二进制从官方 GitHub release 下载并校验；模型权重从 https://huggingface.co/HoppouAI/Breeze-TTS-2.cpp 下载（推荐 q8_0，约 3.6 GB）。权重适用 BreezeBlue Research and Non-Commercial License（非商用）；不要把权重提交到任何仓库，也不要用未获同意的参考音频。已有模型/服务可复用。\n3. 启动服务：只绑定回环地址（127.0.0.1，默认端口 8605），例如：\n   `breeze-server <model.gguf> --host 127.0.0.1 --port 8605 --parallel 2 --split-chars 1000 --voices-dir <voices目录>`\n   按用户环境配置自启动（Linux 可选 systemd --user，Windows 可用计划任务/启动脚本，macOS 可用 launchd 或改用远程服务）；不要暴露到外网。可选：用 `breeze-cli <model.gguf> --ref-audio <wav> --ref-text \"<逐字文本>\" --save-voice <name>` 保存音色（需用户同意）。\n4. 验证 `curl http://127.0.0.1:8605/health` 返回 200；记录实际 endpoint 与已保存音色 id（没有就留空，走 voice design）。\n5. 写入配置文件 `{configPath}`（JSON，权限 600；NixKits 的 NixOS 声明式配置会生成同一份文件，非 NixOS 按同样字段手写即可，`source` 可省略）：\n   {\"voice\":{\"endpoint\":\"http://127.0.0.1:8605\",\"service\":\"breeze-tts\",\"id\":\"<音色 id 或留空>\",\"instruction\":\"\",\"defaultModel\":\"<模型文件绝对路径>\",\"modelDirs\":\"<模型目录>\",\"modelState\":\"\"}}\n6. 请用户重启或刷新 DSH，打开「用量环 → ⚙ 设置 → 语音 → 模型」确认语音服务可达，再测试朗读。若失败，给出执行的命令、日志与下一步修复建议；不要修改无关配置，不要打印凭据。",
			"voice.modelRestartHintManaged": "模型分支来自官方预设（地址与校验值已内置）；选择后先下载/校验，再重启插件托管的 Breeze 进程（影响所有语音出口）。",
			"voice.voiceSaving": "正在保存语音配置…",
			"voice.useDefaultVoice": "使用默认音色",
			"voice.useSavedClone": "启用已保存的克隆音色",
			"voice.cloneActiveShort": "自定义克隆音色",
			"voice.cloneSavedInfo": "已保存克隆音色",
			"voice.cloneTextChars": "{n} 字参考文本",
			"voice.cloneSectionTitle": "自定义克隆音色",
			"voice.cloneAudioHint": "上传参考音频（WAV）并填写逐字文本；保存后立即启用，音频只保存在本机 DSH_HOME（0600），不会写入项目或仓库。",
			"voice.cloneWavOnly": "参考音频必须是 WAV 文件",
			"voice.cloneTextPlaceholder": "参考音频的逐字文本（必填）",
			"voice.cloneSave": "保存并启用克隆音色",
			"voice.cloneSaving": "正在保存克隆音色…",
			"voice.cloneSaved": "克隆音色已保存并启用",
			"voice.cloneRemove": "删除克隆音色",
			"voice.cloneKeepHint": "「使用默认音色」会保留已保存的克隆文件，方便之后重新启用；切换模型不会删除克隆音色。",
			"voice.cloneAudioRequired": "请选择参考音频（WAV）",
			"voice.cloneTextRequired": "请填写参考音频的逐字文本",
			"voice.cloneRemoved": "克隆音色已删除，已恢复默认音色",
			"voice.serviceTitle": "语音服务",
			"voice.serviceRefresh": "刷新",
			"voice.serviceEndpoint": "地址",
			"voice.serviceLatency": "响应",
			"voice.serviceSampleRate": "采样率",
			"voice.serviceTitle": "语音服务",
			"voice.serviceRefresh": "刷新",
			"voice.serviceEndpoint": "地址",
			"voice.serviceLatency": "响应",
			"voice.serviceSampleRate": "采样率",
			"voice.close": "关闭",
			"voice.autoLabel": "自动播报（余额不足时提醒）",
			"voice.greetingHint": "开启后点击「余额」标签（手动刷新）会播一句问候；余额不足时按下面的设置播报警告。全部用本地 Breeze 语音合成。",
			"voice.ttsBackend": "TTS 后端",
			"voice.ttsWeb": "浏览器内置语音",
			"voice.ttsCustom": "自定义 TTS API",
			"voice.ttsUrlPlaceholder": "https://tts.example.com/speak?text={text}&lang={lang}",
			"voice.ttsUrlHint": "自定义后端经 host 代理调用（避免跨域）；占位符 {text} {lang} {rate}。",
			"voice.voiceLabel": "音色",
			"voice.voiceAuto": "自动（跟随界面语言）",
			"voice.voiceInUse": "当前音色：{name}",
			"voice.voiceNone": "本机没有可用音色（浏览器的语音引擎未提供任何音色）",
			"voice.test": "试听",
			"voice.ttsTestText": "这是语音设置测试。",
			"voice.packLabel": "语音包",
			"voice.packNone": "未导入",
			"voice.packLoaded": "已导入：{name}（{lang}）",
			"voice.packImport": "导入",
			"voice.packClear": "清除",
			"voice.imported": "导入成功",
			"voice.cleared": "已清除",
			"voice.importFailed": "导入失败：格式不正确",
			"voice.manage": "语音包管理",
			"voice.packListTitle": "语音包库",
			"voice.activeMark": "使用中",
			"voice.removeSelected": "移除所选",
			"voice.removed": "已移除",
			"voice.create": "制作语音包",
			"voice.back": "返回",
			"voice.langLabel": "语音包语言（决定示例文本与清单 lang）",
			"voice.sampleText": "示例文本",
			"voice.recordingTitle": "录制中：{label}",
			"voice.greetingSection": "问候语（点击「余额」标签手动刷新时随机播放一个）",
			"voice.greetingLabel": "问候 {n}",
			"voice.addGreeting": "添加问候",
			"voice.auditionToggle": "展开语音试听",
			"voice.auditionEmpty": "该语音包无可试听音频",
			"voice.recordingTip": "请朗读下方示例文本",
			"voice.saveStop": "停止并保存",
			"voice.discard": "放弃",
			"voice.packListHint": "点击行切换使用；勾选多行后「移除所选」批量删除。",
			"voice.recorderLabel": "制作语音包（录音或导入音频）",
			"voice.packNamePlaceholder": "语音包名称…",
			"voice.download": "打包下载",
			"voice.downloaded": "已打包下载，可直接分享",
			"voice.compileInstall": "编译并应用",
			"voice.compiled": "已编译并应用本机",
			"voice.importFile": "导入文件",
			"voice.segmentImported": "已导入音频",
			"voice.editWarn": "已导入语音包「{name}」；继续编辑将覆盖其片段。",
			"voice.continue": "继续编辑",
			"voice.cancel": "取消",
			"voice.recordHint": "逐段录制（浏览器麦克风，需授予权限；本地或 HTTPS 环境可用）或导入音频文件，编译为 zip 分享 / 应用本机。",
			"voice.record": "录制",
			"voice.stop": "停止",
			"voice.play": "试听",
			"voice.delete": "删除",
			"voice.recorded": "✓ 已录制",
			"voice.recordDenied": "无法访问麦克风（权限被拒或非安全上下文）",
			"voice.seg.dead": "余额不足提醒",
			"voice.seg.low": "低用量提醒",
			"voice.seg.usage": "用量前缀",
			"voice.seg.balance": "余额前缀",
			"voice.seg.tokenUnit": "单位",
			"voice.seg.month": "当月标签",
			"voice.seg.suffix": "结尾",
			"menu.fullscreen": "切换全屏",
			"menu.exitFullscreen": "退出全屏",
			"settings.open": "⚙ 设置",
			"settings.back": "返回",
			"settings.title": "设置",
			"settings.close": "关闭",
			"settings.interface": "界面",
			"settings.voice": "语音",
			"settings.on": "开",
			"settings.off": "关",
			"settings.statsLabel": "底部统计条（轮次 / 耗时 / 速率）",
			"settings.statsHint": "已停用：官方界面改成了更好的方案——统计条上每个指标都是可点击的信息块，点开即显示完整指标（模型用时、首 token 平均、输出速度、token、缓存命中）。横向滚动因此不再适用，旧的注入样式会自动清理。",
			"settings.disabled": "已停用",
			"settings.interfaceTabsAria": "界面设置分类",
			"settings.interfaceAvailable": "可用",
			"settings.interfaceDeprecated": "弃用",
			"settings.enterLabel": "回车键行为（会话输入框）",
			"settings.enterHint": "默认开启：回车换行、Shift+回车发送（DSH 原生为回车发送）；关闭后恢复原生行为。仅作用于会话输入框。",
			"settings.mobileKbLabel": "移动端会话切换不弹键盘",
			"settings.mobileKbHint": "触屏设备上切换会话时阻止输入框自动聚焦（避免软键盘自动弹出）；点按输入框仍可正常输入。",
			"settings.questionScrollLabel": "疑问窗口整页滚动",
			"settings.questionScrollHint": "已停用：官方界面改成了更好的方案——疑问窗口现在会把长内容折叠起来，比我们的整页滚动更优雅。旧的注入样式与设置已清理。",
			"settings.fullscreenLabel": "右上菜单「切换全屏」",
			"settings.fullscreenHint": "在会话头部的「…」菜单里显示「切换全屏」项（手机浏览器可收起地址栏与标签栏）；关闭后该项不再出现。",
			"settings.railLabel": "侧栏把手",
			"settings.jumpLabel": "会话「上一条 / 下一条提问」按钮",
			"settings.railHint": "屏幕左侧的把手：点按或拉住可收起、拉出侧栏；移动端紧凑页面不适用。进入全屏时会自动收起。关闭后把手不再出现。",
			"settings.jumpHint": "在会话右下角显示上 / 下两颗圆钮：滚动时出现，点按跳到上一条或下一条你发出的提问。关闭后整组按钮不再出现。",
			"rail.open": "拉出侧栏",
			"jump.prev": "上一条提问",
			"jump.loadEarlier": "加载更早的提问",
			"jump.stuck": "这一屏滚不动了，先手动滑一下",
			"jump.next": "下一条提问",
			"rail.close": "收起侧栏",
			"chart.peakBadge": "峰时计费",
			"chart.holidayBadge": "{name}",
			"chart.holidayGeneric": "中国法定节假日",
			"chart.holidayHint": "今天是中国法定节假日「{name}」——全天低谷计费，不会进入高峰时段",
			"chart.peakHint": "标准价格时段：北京时间 09:00–12:00、14:00–18:00（周一至周五，其余时间含周末为低谷价）",
			"speech.peakHint": "现在是高峰计费时段，请留意用量哦～",
			"speech.holidayHint": "现在是法定假日时段，请注意休息哦～",
			"speech.peakEndHint": "高峰计费时段已结束，现在按低谷价计费啦。",
			"voice.seg.peak": "高峰时段提示",
			"voice.seg.peakEnd": "高峰结束提示",
			"voice.seg.holiday": "法定节假日提示",			"settings.openDev": "开发者模式",
			"settings.about": "关于",
			"settings.developer": "开发者",
			"about.title": "关于用量环",
			"about.name": "包名",
			"about.version": "版本",
			"about.author": "作者",
			"about.description": "简介",
			"about.homepage": "主页",
			"about.repository": "仓库",
			"about.license": "许可",
			"about.engines": "DSH 兼容",
			"about.holidaySource": "节假日数据",
			"about.config": "配置文件",
			"about.configError": "（读取失败）",
			"about.developer": "开发者模式",
			"about.devAvailable": "可用（未启用）",
			"about.devEnabled": "已启用",
			"about.devForcedDisabled": "已被配置强制禁用",
			"about.devDisabled": "开发者模式已被配置文件/声明式配置强制禁用",
			"about.devTapProgress": "再点击版本号 {n} 次进入开发者模式",
			"about.devUnlocked": "开发者模式已启用",
			"about.devAlready": "开发者模式已启用",
			"dev.refresh": "刷新",
			"dev.tabsAria": "开发者菜单分类",
			"dev.tabDebug": "语音",
			"dev.tabUi": "界面",
			"dev.reset": "重置开发者选项",
			"dev.forcePeakLabel": "强制高峰计费模式",
			"dev.forcePeakHint": "覆盖按北京时间计算的峰谷判定，用于检查红色环、高峰徽章与图表配色。",
			"dev.forceHolidayLabel": "强制节假日主题",
			"dev.masterLabel": "开发者模式",
			"dev.masterOn": "开（点击关闭）",
			"dev.masterHint": "总开关：关闭后「开发者」标签页会消失，需要再连续点版本号 7 次才能重新启用。",

			"dev.forceHolidayHint": "覆盖节假日判定与节日主题：选某个节日就按该主题着色（不看今天是不是节假日）；选「关闭」不显示节假日状态。用来检查 7 套节日配色与整面板主题化。",
			"dev.holidayOff": "关闭（不显示）",
			"dev.holidayNewYear": "元旦",
			"dev.holidaySpringFestival": "春节",
			"dev.holidayQingming": "清明节",
			"dev.holidayLabourDay": "劳动节",
			"dev.holidayDragonBoat": "端午节",
			"dev.holidayMidAutumn": "中秋节",
			"dev.holidayNationalDay": "国庆节",
			"dev.holidayGeneric": "通用（fallback）",
			"dev.peakOn": "强制高峰",
			"dev.peakOff": "强制低谷",
			"dev.stateAuto": "自动",
			"dev.stateValid": "强制有效",
			"dev.stateInvalid": "强制失效",
			"dev.forcedInvalid": "开发者选项强制此信息失效",
			"dev.balanceLabel": "账户余额状态与调试数值",
			"dev.balanceTotal": "总余额",
			"dev.balanceGranted": "赠金",
			"dev.balanceToppedUp": "充值余额",
			"dev.usageLabel": "用量信息状态与调试数值",
			"dev.usageToday": "当日消耗",
			"dev.usageMonth": "当月消耗",
			"dev.usageLast30": "30 日消耗",
			"dev.numbersHint": "强制有效时使用这里的调试数字（留空用默认值）；仅影响本浏览器的显示。",
			"dev.showUiDebug": "在面板显示界面调试信息",
			"dev.showUiDebugHint": "开启后在插件面板顶部显示一行界面调试 HUD。",
			"dev.uiInfo": "界面调试信息",
			"dev.loginScan": "浏览器登录获取状态（脱敏）",
			"dev.loginScanHint": "只显示扫描计数、路径标签与耗时，不包含任何令牌或凭据值。",
			"dev.scanEnabled": "浏览器扫描",
			"dev.scanInterval": "扫描间隔",
			"dev.scanToken": "令牌",
			"dev.tokenPresent": "已保存",
			"dev.tokenAbsent": "未保存",
			"dev.scanSource": "来源",
			"dev.scanLast": "上次扫描",
			"dev.scanInFlight": "扫描中",
			"dev.scanReport": "报告",
			"dev.scanTiers": "分层",
			"dev.scanNoData": "暂无扫描数据（打开余额页并点「重新扫描本机浏览器」后再刷新）",
			"about.accessibilityTitle": "无障碍开发声明",
			"about.accessibility": "本插件由狐莉在小爪的无障碍辅助下开发：小爪转述界面与截图、协助操作与验证，设计与验收由狐莉完成。",

		};

		/** 英文文案。 */
		const en = {
			"tab.aria": "Switch panel view",
			"tab.usage": "Usage",
			"tab.balance": "Balance",
			"tab.status": "Status",
			"tab.statusHint": "Service status and recent incidents",
			"status.headline": "Service status",
			"status.ok": "Operational",
			"status.degraded": "Degraded",
			"status.unknown": "Unknown",
			"status.loading": "Loading…",
			"status.empty": "No incidents to show",
			"status.eventsLabel": "Recent events list",
			"status.stripAria": "30-day status strip: {affected} of {days} days affected",
			"status.failureEmpty": "The last request failed (empty response or not signed in). Here is what the status page says.",
			"status.refresh": "Refresh",
			"status.loadMore": "Load more",
			"status.end": "No more entries",
			"tab.balanceHint": "Switch to balance and refresh data",
			"pager.pageLabel": "Page {n} of {total}",
			"usage.aria": "{percent} of context used",
			"usage.headline": "Context used",
			"usage.system": "System prompt",
			"usage.tools": "Tools",
			"usage.messages": "Conversation",
			"balance.loading": "Fetching balance…",
			"balance.refresh": "Refresh data",
			"balance.error": "Balance fetch failed",
			"balance.key": "API Key",
			"balance.accountInfo": "Account info",
			"balance.status": "Status",
			"balance.available": "Available",
			"balance.unavailable": "Insufficient",
			"balance.topup": "Top up",
			"balance.topupTitle": "Top up",
			"balance.topupNote": "DeepSeek's platform security cannot be embedded in this panel (its challenge fails without third-party cookies). Open the top-up page in a new tab and come back — the balance refreshes automatically.",
			"balance.topupOpenButton": "Open top-up page",
			"balance.topupClose": "Close",
			"balance.total": "Total",
			"balance.today": "Today",
			"balance.month": "This month",
			"balance.last30d": "Last 30 days",
			"balance.in": "in",
			"balance.cacheHit": "Cache hit",
			"balance.out": "out",
			"balance.models": "By model (30d)",
			"balance.allModels": "All models",
			"balance.usage": "Usage",
			"balance.noToken": "Not connected",
			"balance.rescan": "Rescan local browsers",
			"balance.scanning": "Scanning local browsers…",
			"balance.scanHint": "No platform login found in local browsers: sign in at platform.deepseek.com first, then rescan.",
			"balance.loginPromptTitle": "Platform login not detected",
			"balance.loginPromptBody": "This machine's browser isn't signed in to platform.deepseek.com. Click 「Go to login」 to open the login page in a new tab; once signed in, usage shows automatically.",
			"balance.loginGo": "Go to login",
			"balance.loginChecking": "Checking sign-in…",
			"balance.loggedIn": "✓ Signed in",
			"balance.loginWaiting": "Login page opened in a new tab — waiting for sign-in… (the token is picked up automatically)",
			"balance.loginTimeout": "Sign-in not detected yet. Make sure you signed in on the new tab, then rescan.",
			"balance.loginClose": "Later",
			"balance.manualFallback": "Enter token manually",
			"balance.sourceLabel": "Token source",
			"balance.sourceBrowser": "Auto from local browser",
			"balance.sourceManual": "Manual",
			"chart.title": "Usage chart",
			"chart.aria": "Usage chart ({mode}, {count} data points): {detail}",
			"chart.daily": "Daily",
			"chart.monthly": "Monthly",
			"balance.connect": "Get platform token",
			"balance.connecting": "Waiting…",
			"balance.connectGuide": "The platform usage page was opened and the command to read the token was copied: paste it into the console (F12 → Console) there and press Enter, then copy the printed token and paste it below to save.",
			"balance.connectGuideMobile": "Run JSON.parse(localStorage.getItem('userToken')).value in the console of a desktop browser signed in to platform.deepseek.com, paste the output above and save. Or connect once from a desktop — every device on this machine shares the token automatically.",
			"balance.connectWaiting": "Waiting for the token… Switch to the platform page, paste the copied command into its console, and press Enter.",
			"balance.connectTimeout": "No token received. Make sure you are signed in on the platform page and the command was pasted and run, then retry.",
			"balance.manualLink": "Enter manually",
			"balance.manualPlaceholder": "Paste platform token…",
			"balance.manualSave": "Save",
			"balance.disconnect": "Disconnect",
			"balance.speechBroadcast": "🔊 Speak usage",
			"speech.broadcastUsage": "Speak current usage",
			"speech.broadcastBalance": "Speak current balance",
			"speech.testLow": "Test audio: low-usage warning",
			"speech.tokenUnit": "tokens",
			"speech.costLabel": "cost",
			"speech.testDead": "Test audio: out-of-tokens warning",
			"balance.speechOn": "🔔 Voice alerts: on",
			"balance.speechOff": "🔕 Voice alerts: off",
			"speech.dead": "Master, I'm out of tokens — please feed me!",
			"speech.low": "Master, tokens are running low, remember to feed me!",
			"balance.voiceSettings": "⚙ Voice settings",
			"voice.title": "Voice settings",
			"speech.debugExported": "Debug info exported — please send me the file",
			"speech.debugExportFailed": "Export failed: {error}",
			"speech.btnLabel": "Read this message aloud",
			"speech.fallbackBrowserToast": "Breeze unreachable — switched to the browser voice",
			"speech.breezeUnreachableHint": "Breeze is unreachable. Install local Breeze under ⚙ Settings → Voice → Model, or enable browser-voice fallback under Playback.",
			"speech.speakFailed": "Read-aloud failed: {code}",
			"speech.codeNotFound": "Code block not found (pre={pre})",
			"speech.noReadableText": "No readable text in this message (diagnostics: {diag})",
			"speech.tooLong": "Text is too long to read aloud",
			"speech.pausedToast": "Read-aloud buttons are paused (Settings → Voice → Diagnostics)",
			"speech.codeWrapper": ", code. {body}, end of code.",
			"speech.tableWrapper": ", table. {rows}, end of table.",
			"speech.codeLineJoin": ", ",
			"speech.tableCellJoin": ", ",
			"speech.tableRowJoin": "; ",
			"speech.codeBlockToken": ", code block, ",
			"voice.serviceUnreachable": "Unreachable ({reason})",
			"voice.serviceDegraded": "Degraded: backend {backend}",
			"voice.serviceOkNoBackend": "OK",
			"voice.serviceOk": "OK · {backend}",
			"voice.modelInstallFailed": "Model installation failed",
			"status.componentCount": "{count} components",
			"balance.scanInvalidCandidates": " ({count} invalid candidate(s))",
			"apiErr.apiKeyMissing": "API key not configured (credential-ref {apiKeyEnv})",
			"apiErr.balanceHttp": "DeepSeek /user/balance returned {status}{body}",
			"apiErr.balanceEmpty": "DeepSeek /user/balance returned an empty response (the gateway may have blocked the request); please retry",
			"apiErr.balanceInvalidJson": "DeepSeek /user/balance returned a non-JSON response; please retry",
			"apiErr.balanceTimeout": "Querying DeepSeek balance timed out",
			"apiErr.balanceFailed": "Query failed — {detail}",
			"apiErr.notConnected": "Not connected to the DeepSeek platform",
			"apiErr.tokenInvalid": "Platform token is invalid — please reconnect",
			"apiErr.usageHttp": "Usage API returned {status}{body}",
			"apiErr.usageBodyEmpty": "Usage API returned an empty response (the platform gateway may have blocked it); please retry",
			"apiErr.usageBodyInvalid": "Usage API returned a non-JSON response (the platform gateway may have blocked it); please retry",
			"apiErr.usageBodyEmptyAndInvalid": "Usage API returned both an empty and non-JSON response (the platform gateway may have blocked it); please retry",
			"apiErr.usageTimeout": "Usage query timed out",
			"apiErr.usageFailed": "Usage query failed — {detail}",
			"apiErr.voiceInvalidJson": "Request body is not valid JSON",
			"apiErr.voiceInvalidMode": "voiceMode must be default or clone",
			"apiErr.voiceCloneMissing": "No cloned voice saved yet",
			"apiErr.modelInvalidMode": "modelMode must be default or variant",
			"apiErr.modelBusy": "A model switch is already in progress; please wait",
			"apiErr.modelDisabled": "Model switching is not enabled in this deployment; the default model and voice cloning remain available.",
			"apiErr.managedInvalidAction": "Unknown managed action: {action}",
			"apiErr.managedUnavailable": "An external Breeze service is configured; plugin-managed Breeze is unavailable",
			"apiErr.managedUnsupported": "Plugin-managed Breeze supports Linux x64 only (current: {platform}/{arch})",
			"apiErr.managedNixos": "Plugin-managed Breeze is not enabled on NixOS; NixKits services.dsh-voice generates the same voice config and manages Breeze, or set DSH_VOICE_ENDPOINT for an external Breeze. Non-NixOS users can hand-write the same config schema.",
			"apiErr.managedLicenseRequired": "Accept the Breeze model-weight license before downloading",
			"apiErr.managedBusy": "Local Breeze is installing, starting, or switching; please wait",
			"apiErr.managedNotInstalled": "The local Breeze runtime is not installed",
			"apiErr.managedNotEnabled": "Local Breeze is not enabled",
			"apiErr.managedStartFailed": "Local Breeze failed to start: {detail}",
			"apiErr.managedGlibcTooOld": "glibc is too old ({version}); Breeze needs 2.35 or newer",
			"apiErr.managedCpuUnsupported": "This CPU lacks AVX2 and cannot run Breeze",
			"apiErr.managedModelMissing": "Breeze model file is missing: {variant}",
			"apiErr.managedNoPort": "No free loopback port available (starting at {preferred})",
			"apiErr.runtimeDownloadHttp": "Downloading the Breeze runtime failed: HTTP {status}",
			"apiErr.runtimeDownloadFailed": "Downloading the Breeze runtime failed: {detail}",
			"apiErr.runtimeSizeMismatch": "Breeze runtime size mismatch ({received} != {expected})",
			"apiErr.runtimeChecksumMismatch": "Breeze runtime checksum verification failed",
			"apiErr.runtimeExtractFailed": "Extracting the Breeze runtime failed: {detail}",
			"apiErr.runtimeMissing": "Breeze runtime is not installed",
			"apiErr.modelUnknownVariant": "Unknown model variant",
			"apiErr.voiceSaveConfigFailed": "Could not save voice configuration: {detail}",
			"apiErr.modelSwitchFailed": "Model switch failed: {detail}",
			"apiErr.modelRollbackFailed": "Model switch failed and rollback also failed: {detail} (check breeze-tts)",
			"apiErr.modelDownloadHttp": "Model download failed: HTTP {status}",
			"apiErr.modelSizeMismatch": "Model size mismatch ({received} != {expected})",
			"apiErr.modelChecksumMismatch": "Model checksum mismatch (expected {expected}, got {got})",
			"apiErr.modelDownloadFailed": "Model download failed: {detail}",
			"apiErr.cloneMultipartRequired": "Upload must be multipart/form-data",
			"apiErr.cloneUploadTooLarge": "Upload is too large",
			"apiErr.cloneInvalidMultipart": "Invalid multipart body",
			"apiErr.cloneTextRequired": "Reference text is required",
			"apiErr.cloneTextTooLong": "Reference text is too long (max 4000 characters)",
			"apiErr.cloneAudioRequired": "Reference audio is required",
			"apiErr.cloneAudioUnreadable": "Could not read reference audio",
			"apiErr.cloneAudioSize": "Reference audio is empty or too large",
			"apiErr.cloneAudioNotWav": "Reference audio must be a WAV file",
			"apiErr.cloneSaveFailed": "Could not save cloned voice: {detail}",
			"apiErr.holidayDataUnavailable": "Holiday data is unavailable right now (falling back to the regular peak/off-peak schedule)",
			"voice.tabModel": "Model",
			"voice.tabVoice": "Voice/Clone",
			"voice.tabSpeech": "Playback",
			"voice.tabDebug": "Diagnostics",
			"voice.tabsAria": "Voice settings categories",
			"voice.panelModelTitle": "Voice service & model",
			"voice.panelVoiceTitle": "Voice & clone",
			"voice.autoReadLabel": "Auto-read at turn end",
			"voice.autoReadOn": "Auto-read: on",
			"voice.autoReadOff": "Auto-read: off",
			"voice.autoReadHint": "Reads only the final message at the end of each turn; starts after the reply stops changing for 1.2 seconds",
			"voice.speedLabel": "Speaking rate",
			"voice.speedNormal": "1× (normal)",
			"voice.speedHint": "Only changes playback speed, not synthesis (Breeze cannot change rate)",
			"voice.fallbackLabel": "When Breeze is unreachable",
			"voice.fallbackOn": "Browser voice fallback: on",
			"voice.fallbackOff": "Browser voice fallback: off",
			"voice.fallbackOnHint": "Reads with the browser voice (different voice; notifies once)",
			"voice.fallbackOffHint": "Keeps the voice and shows a toast explaining why",
			"voice.diagnosticsLabel": "Diagnostics",
			"voice.pausePaused": "Play buttons: paused",
			"voice.pauseNormal": "Play buttons: normal",
			"voice.pauseHint": "Pausing removes all read-aloud buttons; use it to check whether they cause the blank page",
			"voice.diagnosticsToolsLabel": "Debug tools",
			"voice.exportDebug": "Export debug info",
			"voice.exportDebugHint": "Downloads a JSON file with DOM structure, console errors and plugin state",
			"voice.settingsSaved": "Saved",
			"voice.configLoading": "Loading voice settings…",
			"voice.breezeSectionTitle": "Breeze model and voice",
			"voice.modelLabel": "Model",
			"voice.modelCurrent": "Current model",
			"voice.modelDefaultShort": "Default",
			"voice.modelDefaultOption": "Use default",
			"voice.modelApply": "Apply model (restart Breeze)",
			"voice.modelWorking": "Working…",
			"voice.modelDownloading": "Downloading model {variant} ({percent}%)…",
			"voice.modelRestarting": "Restarting Breeze to switch models…",
			"voice.modelRestartHint": "Variants are preset from the official release (URLs and checksums built in). The first selection downloads and verifies the file under the local model directory, then restarts the breeze-tts service (affecting every speech consumer). Default follows the deployment-declared model.",
			"voice.modelUnsupported": "Model switching is not enabled in this deployment; the default model and voice cloning remain available.",
			"voice.voiceLabelMode": "Voice",
			"voice.voiceCurrent": "Current voice",
			"voice.voiceDefaultShort": "Default",
			"voice.autoVoice": "Auto voice (voice design)",
			"voice.managedTitle": "Local Breeze (plugin-managed)",
			"voice.managedInstallDesc": "No external Breeze service was detected. The plugin can download and start local Breeze-TTS-2 (Linux x64 only): about 72 MB runtime + 3.6 GB q8_0 model. Model weights are under the BreezeBlue Research and Non-Commercial License; the server binds to loopback only.",
			"voice.managedInstallBtn": "Download and enable local Breeze (accept license)",
			"voice.managedStartBtn": "Start",
			"voice.managedStopBtn": "Disable",
			"voice.managedRestartBtn": "Restart",
			"voice.managedRunning": "Running",
			"voice.managedStopped": "Installed · disabled",
			"voice.managedNotInstalled": "Not installed",
			"voice.managedStarting": "Starting local Breeze...",
			"voice.managedInstalling": "Preparing local Breeze...",
			"voice.managedRuntimeDownloading": "Downloading Breeze runtime ({percent}%)",
			"voice.managedExtracting": "Extracting Breeze runtime...",
			"voice.managedUnsupported": "Plugin-managed Breeze is unavailable on {platform}/{arch} (Linux x64 only); configure an external Breeze endpoint or use browser-voice fallback.",
			"voice.managedNixosHint": "Plugin-managed Breeze is not enabled on NixOS; NixKits services.dsh-voice generates the same voice config and manages Breeze, or set DSH_VOICE_ENDPOINT for an external Breeze. Non-NixOS users can hand-write the same config schema.",
			"voice.managedEndpoint": "Endpoint",
			"voice.managedVersion": "Runtime version",
			"voice.managedError": "Local Breeze error: {detail}",
			"voice.agentPromptTitle": "External Breeze setup prompt (for an agent)",
			"voice.agentPromptDesc": "Plugin-managed Breeze is not enabled. Copy the prompt below to your coding agent so it can install/connect external Breeze and write the config file.",
			"voice.agentPromptCopy": "Copy prompt",
			"voice.agentPromptCopied": "Copied",
			"voice.agentPromptCopyFailed": "Copy failed; select the text to copy manually",
			"voice.agentPromptText": "You are helping set up an external Breeze-TTS-2 voice service for the \"Usage ring\" plugin (current platform: {platform}). If the user already has a reachable Breeze service, skip the download and start steps and just write the config and verify it. Actually perform each step and report real output; if something fails, say why; do not pretend it passed.\n\n1. Check the platform: upstream HoppouAI/Breeze-TTS-2.cpp v0.1.7 ships linux-x64 and windows-x64 prebuilt archives (Linux needs glibc ≥ 2.35, AVX2, a Vulkan loader or CPU fallback; no macOS/ARM prebuilt). If this platform has no prebuilt archive, ask the user for a remote Breeze-compatible `/v1/audio/speech` service instead; do not force an unusable build. If Vulkan is unavailable in a container/WSL and Breeze falls back to CPU, report the actual backend honestly.\n2. Get the binary and weights: download the official binary from GitHub releases and verify its checksum; download weights from https://huggingface.co/HoppouAI/Breeze-TTS-2.cpp (q8_0 recommended, about 3.6 GB). Weights are under the BreezeBlue Research and Non-Commercial License; never commit weights to any repository and use only reference audio the user is allowed to use. Reuse an existing model/service when present.\n3. Start the service on loopback only (127.0.0.1, default port 8605), for example:\n   `breeze-server <model.gguf> --host 127.0.0.1 --port 8605 --parallel 2 --split-chars 1000 --voices-dir <voices-dir>`\n   Configure autostart for the user's environment (Linux: optional systemd --user; Windows: Task Scheduler or a startup script; macOS: launchd or a remote service); never expose it to the network. Optional: save a voice with `breeze-cli <model.gguf> --ref-audio <wav> --ref-text \"<exact transcript>\" --save-voice <name>` (with user consent).\n4. Verify `curl http://127.0.0.1:8605/health` returns 200; record the actual endpoint and saved voice id (leave empty to use voice design).\n5. Write `{configPath}` (JSON, mode 600; the NixKits NixOS declarative module generates this same file, and non-NixOS users can hand-write the same fields; `source` is optional):\n   {\"voice\":{\"endpoint\":\"http://127.0.0.1:8605\",\"service\":\"breeze-tts\",\"id\":\"<voice id or empty>\",\"instruction\":\"\",\"defaultModel\":\"<absolute model file path>\",\"modelDirs\":\"<models dir>\",\"modelState\":\"\"}}\n6. Ask the user to restart or refresh DSH, open Usage ring → ⚙ Settings → Voice → Model, check the voice service is reachable, and test read-aloud. If it fails, report commands run, logs and the next fix; do not modify unrelated configuration or print credentials.",
			"voice.modelRestartHintManaged": "Variants are preset from the official release (URLs and checksums built in). The first selection downloads and verifies the file, then restarts the plugin-managed Breeze process (affecting every speech consumer).",
			"voice.voiceSaving": "Saving voice settings…",
			"voice.useDefaultVoice": "Use default voice",
			"voice.useSavedClone": "Enable saved clone voice",
			"voice.cloneActiveShort": "Custom clone voice",
			"voice.cloneSavedInfo": "Saved clone voice",
			"voice.cloneTextChars": "{n}-character reference text",
			"voice.cloneSectionTitle": "Custom clone voice",
			"voice.cloneAudioHint": "Upload a WAV reference clip and its exact transcript. It is enabled on save and stored only under this machine’s DSH_HOME (0600), never committed to a project or repository.",
			"voice.cloneWavOnly": "The reference audio must be a WAV file",
			"voice.cloneTextPlaceholder": "Exact transcript of the reference audio (required)",
			"voice.cloneSave": "Save and enable clone voice",
			"voice.cloneSaving": "Saving clone voice…",
			"voice.cloneSaved": "Clone voice saved and enabled",
			"voice.cloneRemove": "Delete clone voice",
			"voice.cloneKeepHint": "Using the default voice keeps the saved clone files so you can re-enable them later; switching models does not delete the clone voice.",
			"voice.cloneAudioRequired": "Choose a WAV reference audio file",
			"voice.cloneTextRequired": "Enter the exact transcript of the reference audio",
			"voice.cloneRemoved": "Clone voice deleted; default voice restored",
			"voice.serviceTitle": "Voice service",
			"voice.serviceRefresh": "Refresh",
			"voice.serviceEndpoint": "Endpoint",
			"voice.serviceLatency": "Latency",
			"voice.serviceSampleRate": "Sample rate",
			"voice.close": "Close",
			"voice.autoLabel": "Auto broadcast (balance alerts)",
			"voice.greetingHint": "When enabled, clicking the 「Balance」 tab (manual refresh) plays a random greeting (pack greeting audio, or a TTS greeting otherwise); page initialization plays no greeting — only the balance warnings per the auto-broadcast setting.",
			"voice.ttsBackend": "TTS backend",
			"voice.ttsWeb": "Browser built-in",
			"voice.ttsCustom": "Custom TTS API",
			"voice.ttsUrlPlaceholder": "https://tts.example.com/speak?text={text}&lang={lang}",
			"voice.ttsUrlHint": "Custom backends are called via the host proxy (no CORS issues); placeholders: {text} {lang} {rate}.",
			"voice.voiceLabel": "Voice",
			"voice.voiceAuto": "Auto (follow UI language)",
			"voice.voiceInUse": "Current voice: {name}",
			"voice.voiceNone": "No voice available (the browser's speech engine exposes none)",
			"voice.test": "Test",
			"voice.ttsTestText": "This is a voice settings test.",
			"voice.packLabel": "Voice pack",
			"voice.packNone": "None",
			"voice.packLoaded": "Loaded: {name} ({lang})",
			"voice.packImport": "Import",
			"voice.packClear": "Clear",
			"voice.imported": "Imported",
			"voice.cleared": "Cleared",
			"voice.importFailed": "Import failed: invalid format",
			"voice.manage": "Manage packs",
			"voice.packListTitle": "Voice pack library",
			"voice.activeMark": "Active",
			"voice.removeSelected": "Remove selected",
			"voice.removed": "Removed",
			"voice.create": "Create a voice pack",
			"voice.back": "Back",
			"voice.langLabel": "Pack language (drives sample texts and manifest lang)",
			"voice.sampleText": "Sample text",
			"voice.recordingTitle": "Recording: {label}",
			"voice.greetingSection": "Greetings (a random one plays on manual refresh via the Balance tab)",
			"voice.greetingLabel": "Greeting {n}",
			"voice.addGreeting": "Add greeting",
			"voice.auditionToggle": "Toggle audition",
			"voice.auditionEmpty": "No auditionable audio in this pack",
			"voice.recordingTip": "Read the sample text below",
			"voice.saveStop": "Stop & save",
			"voice.discard": "Discard",
			"voice.packListHint": "Click a row to switch the active pack; check rows to remove in bulk.",
			"voice.recorderLabel": "Create a voice pack (record or import audio)",
			"voice.packNamePlaceholder": "Voice pack name…",
			"voice.download": "Package & download",
			"voice.downloaded": "Packaged — ready to share",
			"voice.compileInstall": "Compile & apply",
			"voice.compiled": "Compiled & applied locally",
			"voice.importFile": "Import file",
			"voice.segmentImported": "Audio imported",
			"voice.editWarn": "A voice pack 「{name}」 is imported; continuing will overwrite its segments.",
			"voice.continue": "Continue",
			"voice.cancel": "Cancel",
			"voice.recordHint": "Record each segment (browser microphone, permission required; localhost or HTTPS only) or import audio files, then compile to a shareable zip / apply locally.",
			"voice.record": "Record",
			"voice.stop": "Stop",
			"voice.play": "Play",
			"voice.delete": "Delete",
			"voice.recorded": "✓ Recorded",
			"voice.recordDenied": "Microphone unavailable (permission denied or insecure context)",
			"voice.seg.dead": "Out-of-tokens alert",
			"voice.seg.low": "Low-usage alert",
			"voice.seg.usage": "Usage prefix",
			"voice.seg.balance": "Balance prefix",
			"voice.seg.tokenUnit": "Unit",
			"voice.seg.month": "This-month label",
			"voice.seg.suffix": "Suffix",
			"menu.fullscreen": "Toggle fullscreen",
			"menu.exitFullscreen": "Exit fullscreen",
			"settings.open": "⚙ Settings",
			"settings.back": "Back",
			"settings.title": "Settings",
			"settings.close": "Close",
			"settings.interface": "Interface",
			"settings.voice": "Voice",
			"settings.on": "On",
			"settings.off": "Off",
			"settings.statsLabel": "Bottom stats bar (turns / duration / speed)",
			"settings.statsHint": "Disabled: the official UI now does this better — every metric in the stats bar is a clickable pill that opens the full breakdown (model time, average TTFT, output speed, tokens, cache hit). Horizontal scrolling no longer applies, and the old injected style is cleaned up automatically.",
			"settings.disabled": "Disabled",
			"settings.interfaceTabsAria": "Interface settings categories",
			"settings.interfaceAvailable": "Available",
			"settings.interfaceDeprecated": "Deprecated",
			"settings.enterLabel": "Enter key behavior (composer)",
			"settings.enterHint": "On by default: Enter = newline and Shift+Enter = send (DSH's native behavior is Enter = send); turning it off restores the native behavior. Composer only.",
			"settings.mobileKbLabel": "Mobile: no keyboard on session switch",
			"settings.mobileKbHint": "On touch devices, blocks the composer auto-focus when switching sessions (prevents the soft keyboard from popping up); tapping the composer still works.",
			"settings.questionScrollLabel": "Question dialog: whole-page scroll",
			"settings.questionScrollHint": "Disabled: the official UI now does this better — long question prompts collapse instead of squeezing the options, which is more elegant than our whole-page scroll. The old injected style and setting have been removed.",
			"settings.fullscreenLabel": "Header menu: fullscreen toggle",
			"settings.fullscreenHint": "Show a 「Toggle fullscreen」 row in the Session header's 「…」 menu (mobile browsers collapse the address and tab bars); when off, the row is absent.",
			"settings.railLabel": "Sidebar handle",
			"settings.jumpLabel": "Conversation 「previous / next message」 buttons",
			"settings.jumpHint": "Show two round buttons at the bottom right of a conversation: they appear while you scroll and jump to the previous or next message you sent. Turn this off to remove the whole group.",
			"settings.railHint": "The handle on the left edge folds the sidebar away or pulls it back; it does not apply to compact mobile layouts. It folds automatically when entering fullscreen. Turning this off hides the handle.",
			"rail.open": "Show sidebar",
			"jump.prev": "Previous message",
			"jump.loadEarlier": "Load earlier messages",
			"jump.stuck": "Cannot scroll here — scroll by hand first",
			"jump.next": "Next message",
			"rail.close": "Hide sidebar",
			"chart.peakBadge": "Peak pricing",
			"chart.holidayBadge": "{name}",
			"chart.holidayGeneric": "Public holiday in China",
			"chart.holidayHint": "Today is {name}, a public holiday in China — off-peak rates apply all day, with no peak period",
			"chart.peakHint": "Standard-price windows: Mon–Fri 09:00–12:00 & 14:00–18:00 Beijing time (all other hours, incl. weekends, are off-peak)",
			"speech.peakHint": "We're in the peak pricing period now — mind your usage!",
			"speech.holidayHint": "Today is a public holiday in China — off-peak rates apply all day.",
			"speech.peakEndHint": "The peak pricing period is over — you're on off-peak rates now!",
			"voice.seg.peak": "Peak-period hint",
			"voice.seg.peakEnd": "Peak-end hint",
			"voice.seg.holiday": "Public-holiday hint",			"settings.openDev": "Developer mode",
			"settings.about": "About",
			"settings.developer": "Developer",
			"about.title": "About Usage ring",
			"about.name": "Package",
			"about.version": "Version",
			"about.author": "Author",
			"about.description": "Description",
			"about.homepage": "Homepage",
			"about.repository": "Repository",
			"about.license": "License",
			"about.engines": "DSH compatibility",
			"about.holidaySource": "Holiday data",
			"about.config": "Config file",
			"about.configError": "(read failed)",
			"about.developer": "Developer mode",
			"about.devAvailable": "Available (off)",
			"about.devEnabled": "Enabled",
			"about.devForcedDisabled": "Force-disabled by configuration",
			"about.devDisabled": "Developer mode is force-disabled by the config file / declarative configuration",
			"about.devTapProgress": "Tap the version {n} more times to enable developer mode",
			"about.devUnlocked": "Developer mode enabled",
			"about.devAlready": "Developer mode already enabled",
			"dev.refresh": "Refresh",
			"dev.tabsAria": "Developer menu categories",
			"dev.tabDebug": "Voice",
			"dev.tabUi": "UI",
			"dev.reset": "Reset developer options",
			"dev.forcePeakLabel": "Force peak pricing mode",
			"dev.forcePeakHint": "Overrides the Beijing-time peak/off-peak decision so you can check the red ring, peak badge and chart colors.",
			"dev.forceHolidayLabel": "Force holiday theme",
			"dev.masterLabel": "Developer mode",
			"dev.masterOn": "On (click to turn off)",
			"dev.masterHint": "Master switch: turning it off hides the Developer tab; tap the version number 7 times again to re-enable it.",

			"dev.forceHolidayHint": "Overrides the holiday decision and festival theme: pick a festival to apply its theme regardless of today's date, or Off to hide holiday state entirely. Use it to check the 7 festival palettes and the whole-panel theming.",
			"dev.holidayOff": "Off (hide holiday)",
			"dev.holidayNewYear": "New Year",
			"dev.holidaySpringFestival": "Spring Festival",
			"dev.holidayQingming": "Qingming",
			"dev.holidayLabourDay": "Labour Day",
			"dev.holidayDragonBoat": "Dragon Boat",
			"dev.holidayMidAutumn": "Mid-Autumn",
			"dev.holidayNationalDay": "National Day",
			"dev.holidayGeneric": "Generic (fallback)",
			"dev.peakOn": "Force peak",
			"dev.peakOff": "Force off-peak",
			"dev.stateAuto": "Auto",
			"dev.stateValid": "Force valid",
			"dev.stateInvalid": "Force invalid",
			"dev.forcedInvalid": "This info is force-invalidated by a developer option",
			"dev.balanceLabel": "Account balance state and debug numbers",
			"dev.balanceTotal": "Total balance",
			"dev.balanceGranted": "Granted",
			"dev.balanceToppedUp": "Topped up",
			"dev.usageLabel": "Usage state and debug numbers",
			"dev.usageToday": "Today cost",
			"dev.usageMonth": "Month cost",
			"dev.usageLast30": "30-day cost",
			"dev.numbersHint": "When forced valid these debug numbers are used (blank uses defaults); affects only this browser display.",
			"dev.showUiDebug": "Show UI debug info in the panel",
			"dev.showUiDebugHint": "When on, a one-line UI debug HUD appears at the top of the plugin panel.",
			"dev.uiInfo": "UI debug info",
			"dev.loginScan": "Browser login acquisition status (redacted)",
			"dev.loginScanHint": "Only scan counts, path labels and timings; no token or credential values are shown.",
			"dev.scanEnabled": "Browser scan",
			"dev.scanInterval": "Scan interval",
			"dev.scanToken": "Token",
			"dev.tokenPresent": "stored",
			"dev.tokenAbsent": "absent",
			"dev.scanSource": "Source",
			"dev.scanLast": "Last scan",
			"dev.scanInFlight": "scanning",
			"dev.scanReport": "Report",
			"dev.scanTiers": "Tiers",
			"dev.scanNoData": "No scan data yet (open Balance and click “Rescan local browsers”, then refresh)",
			"about.accessibilityTitle": "Accessible development statement",
			"about.accessibility": "This plugin was developed by Kitsunori with accessibility assistance from Kitsunome: Kitsunome relays UI and screenshots and assists with operation and verification; design and acceptance are by Kitsunori.",

		};

		/**
		 * 隐藏原 ContextMeter 的样式：结构选择器（trigger 是内嵌 14px ring
		 * svg 的 dialog 按钮，且不带本插件的 data 标记）+ dsh 0.1.1-rc.2
		 * 构建类名双保险。`:not()` 排除替代按钮自身，避免结构选择器误伤。
		 */
		const css =
			// 只在当前 composer **确实有我们的替代按钮**时隐藏原生环/触发器；
			// 插槽未挂载或本组件返回 null 时让原生环继续显示，避免「整颗环消失」。
			'[data-conversation-region="composer"]:has([data-dsh-api-balance]) .JObwrW_root{display:none!important}' +
			'[data-conversation-region="composer"]:has([data-dsh-api-balance]) button[aria-haspopup="dialog"]:has(> svg[viewBox="0 0 14 14"]):not([data-dsh-api-balance]){display:none!important}' +
			// 加载动画 + 面板滚动条（余额视图内容较长）。
			".dshAbSpin{width:14px;height:14px;border:2px solid var(--dsw-alias-border-l3);" +
			"border-top-color:var(--dsw-alias-label-secondary);border-radius:50%;" +
			// 旋转**刻意保持 linear**：转圈要匀速，换成非线性曲线会变成
			// 「转一下停一下」，反而显得卡。这是「非线性」这条要求的例外，
			// 与脉冲（呼吸式缓入缓出）不同类——后者本来就是周期性的加减速。
			"animation:dshAbSpinRot 0.8s linear infinite;display:inline-block;vertical-align:-3px;margin-right:8px}" +
			// 峰值计费：刷新动画进度环转红（圆环视觉统一；border-top 即环的
			// 前进段，主题红在 var(--dsw-alias-danger-primary)）。
			".dshAbSpinPeak{border-color:rgba(229, 72, 77, 0.35);border-top-color:var(--dshAb-danger-text)}" +
			// 法定节假日（全天低谷）：刷新动画换晴空蓝（仍是低谷价，不是第三档价格）。
			".dshAbSpinHoliday{border-color:var(--dshAb-holiday-track);border-top-color:var(--dshAb-holiday-accent)}" +
			"@keyframes dshAbSpinRot{to{transform:rotate(360deg)}}" +
			// 录音指示点脉冲动画。
			"@keyframes dshAbRecPulse{0%,100%{opacity:1}50%{opacity:0.3}}" +
			// 2026-10-21：曾经用 `[data-dsh-ab-rail='drawer']` 把 rail 变成 fixed
			// 覆盖层。两次实测都不成立（先把布局弄坏，收回后又留占位空白），
			// 已改用官方 layout.toggleSidebar() + 列宽覆盖，见 RailDrawer。
			".dshAbPanel{max-height:min(62vh,460px);overflow-y:auto;overflow-x:auto;scrollbar-width:thin;overscroll-behavior-x:contain}" +
			// WCAG 2.5.8：面板内的按钮至少 24×24 CSS px；纯视觉指示点用内层
			// span 缩小，命中区保持 24px。键盘焦点使用主题色 2px 外描边（2.4.7）。
			// 明暗主题下的可访问文字色（浅色/深色均 ≥4.5:1）：状态文字与主按钮前景。
			// 法定节假日第三种颜色（晴空蓝）：浅色主题在 :root，深色主题在 body[data-ds-dark-theme]；
			// 定义在 :root 而不是 .dshAbPanel 里，因为发送键旁的用量环在面板之外。
			// 法定节假日主题（7 套节日 + fallback，浅/深各一份）由 HOLIDAY_THEMES 生成；
			// 这里放通用 fallback（远山蓝）作 :root 默认——发送键旁的用量环在面板外，
			// 其主题由自己的 data-holiday-theme 属性给出（见 holidayThemeCss）。
			`:root{${holidayThemeVars(HOLIDAY_THEMES["holiday-default"], "light")}}` +
			`body[data-ds-dark-theme]{${holidayThemeVars(HOLIDAY_THEMES["holiday-default"], "dark")}}` +
			".dshAbPanel,.dshAbModal{--dshAb-ok-text:#15803d;--dshAb-warn-text:#b45309;--dshAb-danger-text:#c81e1e;--dshAb-primary-bg:var(--dsw-alias-brand-primary,#4d6bfe);--dshAb-primary-text:var(--dsw-alias-label-on-color,#fff)}" +
			"body[data-ds-dark-theme] .dshAbPanel,body[data-ds-dark-theme] .dshAbModal{--dshAb-ok-text:#86efac;--dshAb-warn-text:#fcd34d;--dshAb-danger-text:#fca5a5;--dshAb-primary-text:#0f1115}" +
			// 按钮使用固定 24px 高度并折叠溢出文字，避免长译文/窄面板把按钮撑高。（WCAG 2.5.8 ≥24px）
			".dshAbPanel button{box-sizing:border-box;height:24px !important;min-height:24px;line-height:18px !important;padding-top:2px !important;padding-bottom:2px !important;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}" +
			".dshAbPanel button:focus-visible,.dshAbPanel a:focus-visible,.dshAbPanel input:focus-visible,.dshAbPanel select:focus-visible,.dshAbPanel textarea:focus-visible,.dshAbPanel [tabindex]:focus-visible,.dshAbModal button:focus-visible,.dshAbModal a:focus-visible,.dshAbModal input:focus-visible,.dshAbModal select:focus-visible,.dshAbModal textarea:focus-visible{outline:2px solid var(--dsw-alias-brand-primary,#4d6bfe);outline-offset:2px}" +
			// 全屏把图标栏压到 0 之后，右侧纵向滚动条仍占一条宽度：内容左满右缺，
			// 看起来就是左右不对齐。折叠态下把这段宽度补到左侧（变量由 JS 量出，
			// 非隐藏态为 0，普通布局不受影响）。
			"[data-sidebar-collapsed] .pI_x6G_centerCol{padding-left:var(--dsh-ab-gutter,0px)}" +
			// 图标栏显出/收起走非线性缓动：快出慢停，接近物理收放而不是匀速平移。
			// 只在插件自己写列宽的那一下挂上（用属性而不是全局 transition），拖拽
			// 调宽时官方那条 transition:none 不受影响；取消动效偏好时整段失效。
			"[data-dsh-ab-rail-animating].pI_x6G_frame{transition:grid-template-columns var(--dsh-ab-rail-duration,280ms) var(--dsh-ab-rail-ease,cubic-bezier(0.22,1,0.36,1)) !important}" +
			"[data-dsh-ab-rail-animating] .pI_x6G_centerCol{transition:padding-left var(--dsh-ab-rail-duration,280ms) var(--dsh-ab-rail-ease,cubic-bezier(0.22,1,0.36,1)) !important}" +
			"@media (prefers-reduced-motion:reduce){[data-dsh-ab-rail-animating] .pI_x6G_frame,[data-dsh-ab-rail-animating] .pI_x6G_centerCol{transition:none !important}}" +
			// 官方那颗「回到底部」圆钮让位给上下两条（类名后缀稳定，前缀是构建期哈希）。
			'[class*="toBottomSlot"]{display:none !important}' +
			// 2026-12-28：DSH 开发者工具（experimental-inspector）的 launcher（右下角
			// 仪表盘图标的「NodeJS 诊断 / Host CPU 采样」圆钮）注册在 shell.overlay，
			// 无会话的「开始深度求索吧」页面也会渲染——刷新时它抢先冒出来。只在**没有
			// 会话**（页面里没有 data-conversation-session）时藏起来；有会话照常显示。
			':root:not(:has([data-conversation-session])) button[aria-label*="NodeJS"]{display:none !important}' +
			// 跳跃按钮组：滚动时淡入、静置后淡出；上下两个圆钮各滚一条用户消息。
			".dshAbJumper{position:fixed;right:14px;bottom:152px;z-index:900;display:flex;flex-direction:row;gap:8px;opacity:0;transform:translateY(6px);pointer-events:none;transition:opacity var(--dsh-ab-rail-duration,280ms) var(--dsh-ab-rail-ease,cubic-bezier(0.22,1,0.36,1)),transform var(--dsh-ab-rail-duration,280ms) var(--dsh-ab-rail-ease,cubic-bezier(0.22,1,0.36,1))}" +
			".dshAbJumper[data-visible]{opacity:1;transform:none;pointer-events:auto}" +
			".dshAbJumper button{width:38px;height:38px;border-radius:999px;border:0;padding:0;display:flex;align-items:center;justify-content:center;cursor:pointer;color:var(--dsw-alias-label-secondary);background:var(--dsw-alias-button-elevated-fill,rgba(127,127,127,0.16));box-shadow:0 2px 10px rgba(0,0,0,0.18);backdrop-filter:blur(8px);overflow:hidden;appearance:none;-webkit-appearance:none;-webkit-tap-highlight-color:transparent}" +
".dshAbJumper button:active{background:var(--dsw-alias-interactive-bg-pressed,rgba(127,127,127,0.34))}" +
			".dshAbJumper button:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,0.26))}" +
			".dshAbJumper button:disabled{opacity:0.35;cursor:default}" +
			"@media (prefers-reduced-motion:reduce){.dshAbJumper{transition:none}}" +
			holidayThemeCss();

		const tagId = `${NS}/client.css`;
		if (typeof document !== "undefined" && document.querySelector(`style[data-plugin-css="${tagId}"]`) === null) {
			const tag = document.createElement("style");
			tag.dataset.plugin = NS;
			tag.dataset.pluginCss = tagId;
			tag.textContent = css;
			document.head.appendChild(tag);
		}

		/** Client 插件声明依赖的 Cordis 服务。 */
		// `layout`：全屏侧栏抽屉走官方折叠（`layout.toggleSidebar()`），不自己改布局。
		// **`contextMenus` 是 dsh 0.2.3 的服务**（2026-11-25 加）。有了它，
		// 「往会话头部「…」菜单加一行」不需要再靠 DOM 结构猜——那正是失效的原因：
		// 原来的 `findMoreActionsMenu` 依赖 `[role="menu"]` + `:scope > button[aria-haspopup]`
		// + `:scope > div[role="presentation"]` 三层选择器，上游一改结构就静默找不到，
		// 菜单里那一项直接不出现，且没有任何报错。
		const inject = ["slots", "connection", "locale", "layout", "contextMenus"];

		/**
		 * Client 插件主体：注册 locale 字典 + 替代圆圈条目 + 会话头部
		 * 「切换全屏」注入点。圆圈条目经 slots.inject 等待 conversation
		 * 声明 `conversation.input.right` 槽位后注册，挂载后由组件把 DOM
		 * 移到原 ContextMeter 位置；全屏条目挂在
		 * `conversation.session.header.utilities` 上（见 FullscreenMenuProbe）。
		 */
		function apply(ctx) {
			translate = ctx.locale.bind(NS);
			/** 日本語の文案（2026-11-07 追加。zh と同キー、敬体で統一）。 */
		const ja = {
			"tab.aria": "パネル表示の切り替え",
			"tab.usage": "使用量",
			"tab.balance": "残高",
			"tab.status": "状態",
			"tab.statusHint": "サービス状態と最近の出来事",
			"status.headline": "サービス状態",
			"status.ok": "正常",
			"status.degraded": "異常",
			"status.unknown": "不明",
			"status.loading": "取得中…",
			"status.empty": "表示できる出来事はありません",
			"status.eventsLabel": "最近のイベント一覧",
			"status.stripAria": "30 日ステータス バー：{days} 日中 {affected} 日に障害",
			"status.failureEmpty": "前回のリクエストは失敗しました（空の応答、または未ログイン）。以下はステータスページから取得した情報です。",
			"status.refresh": "更新",
			"status.loadMore": "さらに読み込む",
			"status.end": "これで最後です",
			"tab.balanceHint": "残高に切り替えてデータを更新します",
			"pager.pageLabel": "{total} ページ中 {n} ページ目",
			"usage.aria": "コンテキスト使用率 {percent}",
			"usage.headline": "コンテキスト使用率",
			"usage.system": "システムプロンプト",
			"usage.tools": "ツール",
			"usage.messages": "会話メッセージ",
			"balance.loading": "残高を照会中…",
			"balance.error": "残高の照会に失敗しました",
			"balance.refresh": "データを更新",
			"balance.key": "API Key",
			"balance.accountInfo": "アカウント情報",
			"balance.status": "アカウント状態",
			"balance.available": "残高十分",
			"balance.unavailable": "残高不足",
			"balance.topup": "チャージ",
			"balance.topupTitle": "アカウントへのチャージ",
			"balance.topupNote": "DeepSeek プラットフォームの安全確認のため、パネル内にチャージ画面を埋め込めません（サードパーティ Cookie をブロックするとチャレンジを通過できません）。下のボタンで新しいウィンドウにチャージ画面を開き、完了後にこのページへ戻れば最新の残高を確認できます。",
			"balance.topupOpenButton": "チャージ画面を開く",
			"balance.topupClose": "閉じる",
			"balance.total": "総残高",
			"balance.today": "本日の消費",
			"balance.month": "今月の消費",
			"balance.last30d": "過去 30 日の消費",
			"balance.in": "入力",
			"balance.cacheHit": "キャッシュヒット",
			"balance.out": "出力",
			"balance.models": "モデル別（過去 30 日）",
			"balance.allModels": "すべてのモデル",
			"balance.usage": "使用量",
			"balance.noToken": "プラットフォーム未接続",
			"balance.rescan": "この PC のブラウザを再スキャン",
			"balance.scanning": "この PC のブラウザをスキャン中…",
			"balance.scanHint": "この PC のブラウザでログイン状態が検出できません。まずブラウザで platform.deepseek.com にログインしてから、「再スキャン」を押してください。",
			"balance.loginPromptTitle": "プラットフォームのログインが検出できません",
			"balance.loginPromptBody": "この PC のブラウザはまだ platform.deepseek.com にログインしていません。「ログインへ」を押すと新しいタブでログインページが開きます。ログイン後にこのページへ戻ると、使用量が自動的に表示されます。",
			"balance.loginGo": "ログインへ",
			"balance.loginChecking": "ログインを検出中…",
			"balance.loggedIn": "✓ ログイン済み",
			"balance.loginWaiting": "新しいタブでログインページを開きました。ログインの完了を待っています…（ログイン後にトークンを自動取得します）",
			"balance.loginTimeout": "ログインの完了を検出できませんでした。新しいタブでログインしたことを確認し、「再スキャン」を押してください。",
			"balance.loginClose": "あとで",
			"balance.manualFallback": "トークンを手動入力",
			"balance.sourceLabel": "トークンの取得元",
			"balance.sourceBrowser": "この PC のブラウザから自動取得",
			"balance.sourceManual": "手動で接続",
			"chart.title": "使用量グラフ",
			"chart.aria": "使用量グラフ（{mode}、{count} データポイント）：{detail}",
			"chart.daily": "日別",
			"chart.monthly": "月別",
			"balance.connect": "プラットフォームのトークンを取得",
			"balance.connecting": "認証を待っています…",
			"balance.connectGuide": "platform.deepseek.com/usage を開き、トークンを読み取るコマンドをコピーしました。開いたページのコンソール（F12 → Console）に貼り付けて Enter を押し、出力されたトークンを下の入力欄に貼り付けて保存してください。",
			"balance.connectGuideMobile": "platform.deepseek.com にログイン済みの PC ブラウザのコンソールで JSON.parse(localStorage.getItem('userToken')).value を実行し、出力されたトークンを上の入力欄に貼り付けて保存してください。または PC で一度「プラットフォームに接続」を済ませれば、この PC のすべての端末で共有されます。",
			"balance.connectWaiting": "認証の返送を待っています… 開いたプラットフォームのページに切り替え、コピーしたコマンドを貼り付けて Enter を押してください。",
			"balance.connectTimeout": "認証の返送を検出できませんでした。プラットフォームのページがログイン済みであること、コマンドを貼り付けて Enter を押したことを確認してから再試行してください。",
			"balance.manualLink": "手動入力",
			"balance.manualPlaceholder": "プラットフォームのトークンを貼り付け…",
			"balance.manualSave": "保存",
			"balance.disconnect": "切断",
			"balance.speechBroadcast": "🔊 音声で使用量を読み上げ",
			"speech.broadcastUsage": "現在の使用量を読み上げ",
			"speech.broadcastBalance": "現在の残高を読み上げ",
			"speech.testLow": "テスト音声：使用量低下の警告",
			"speech.tokenUnit": "トークン",
			"speech.costLabel": "金額",
			"speech.testDead": "テスト音声：残高不足の警告",
			"balance.speechOn": "🔔 音声通知：オン",
			"balance.speechOff": "🔕 音声通知：オフ",
			"speech.dead": "ご主人さま、残高が足りません。お腹が空いて倒れそうです。トークンを食べさせてください！",
			"speech.low": "ご主人さま、トークンがもうすぐ尽きます。忘れずに食べさせてくださいね！",
			"balance.voiceSettings": "⚙ 音声設定",
			"voice.title": "音声設定",
			"speech.debugExported": "デバッグ情報をエクスポートしました。このファイルを送ってください",
			"speech.debugExportFailed": "エクスポートに失敗しました：{error}",
			"speech.btnLabel": "このメッセージを朗読",
			"speech.fallbackBrowserToast": "Breeze に接続できないためブラウザ音声に切り替えました",
			"speech.breezeUnreachableHint": "Breeze に接続できません。⚙ 設定 → 音声 → モデル でローカル Breeze をインストールするか、「朗読」でブラウザ音声フォールバックを有効にしてください。",
			"speech.speakFailed": "朗読に失敗しました：{code}",
			"speech.codeNotFound": "このコードが見つかりません（pre={pre}）",
			"speech.noReadableText": "このメッセージに朗読できる本文がありません（診断 {diag}）",
			"speech.tooLong": "テキストが長すぎて朗読できません",
			"speech.pausedToast": "朗読ボタンは一時停止中です（設定 → 音声 → 診断）",
			"speech.codeWrapper": "、コード。{body}、コード終わり。",
			"speech.tableWrapper": "、表。{rows}、表終わり。",
			"speech.codeLineJoin": "、",
			"speech.tableCellJoin": "、",
			"speech.tableRowJoin": "、",
			"speech.codeBlockToken": "、コードブロック、",
			"voice.serviceUnreachable": "接続できません（{reason}）",
			"voice.serviceDegraded": "低下中：バックエンド {backend}",
			"voice.serviceOkNoBackend": "正常",
			"voice.serviceOk": "正常 · {backend}",
			"voice.modelInstallFailed": "モデルのインストールに失敗しました",
			"status.componentCount": "コンポーネント {count} 個",
			"balance.scanInvalidCandidates": "（無効な候補 {count} 件）",
			"apiErr.apiKeyMissing": "API キーが設定されていません（credential-ref {apiKeyEnv}）",
			"apiErr.balanceHttp": "DeepSeek /user/balance が {status}{body} を返しました",
			"apiErr.balanceEmpty": "DeepSeek /user/balance が空の応答を返しました（ゲートウェイに遮断された可能性があります）。しばらくしてから再試行してください",
			"apiErr.balanceInvalidJson": "DeepSeek /user/balance が JSON 以外の応答を返しました。しばらくしてから再試行してください",
			"apiErr.balanceTimeout": "DeepSeek 残高の照会がタイムアウトしました",
			"apiErr.balanceFailed": "照会に失敗しました — {detail}",
			"apiErr.notConnected": "DeepSeek プラットフォームに未接続です",
			"apiErr.tokenInvalid": "プラットフォームのトークンが無効になりました。再接続してください",
			"apiErr.usageHttp": "使用量 API が {status}{body} を返しました",
			"apiErr.usageBodyEmpty": "使用量 API が空の応答を返しました（ゲートウェイに遮断された可能性があります）。しばらくしてから再試行してください",
			"apiErr.usageBodyInvalid": "使用量 API が JSON 以外の応答を返しました（ゲートウェイに遮断された可能性があります）。しばらくしてから再試行してください",
			"apiErr.usageBodyEmptyAndInvalid": "使用量 API が空の応答と JSON 以外の応答を返しました（ゲートウェイに遮断された可能性があります）。しばらくしてから再試行してください",
			"apiErr.usageTimeout": "使用量の照会がタイムアウトしました",
			"apiErr.usageFailed": "使用量の照会に失敗しました — {detail}",
			"apiErr.voiceInvalidJson": "リクエストボディが有効な JSON ではありません",
			"apiErr.voiceInvalidMode": "voiceMode は default または clone のみです",
			"apiErr.voiceCloneMissing": "保存済みのクローン音声がありません",
			"apiErr.modelInvalidMode": "modelMode は default または variant のみです",
			"apiErr.modelBusy": "モデルの切り替えが進行中です。しばらくお待ちください",
			"apiErr.modelDisabled": "このデプロイではモデル切り替えは有効になっていません。デフォルトモデルと声のクローンは利用できます。",
			"apiErr.managedInvalidAction": "不明な管理操作：{action}",
			"apiErr.managedUnavailable": "外部 Breeze サービスが設定されているため、プラグイン管理は利用できません",
			"apiErr.managedUnsupported": "プラグイン管理の Breeze は Linux x64 のみ対応です（現在：{platform}/{arch}）",
			"apiErr.managedNixos": "NixOS ではプラグイン管理の Breeze を有効にしません。NixKits の services.dsh-voice が同じ音声設定を生成して Breeze を管理するか、DSH_VOICE_ENDPOINT で外部 Breeze を指定してください。非 NixOS でも同じ設定スキーマを手書きできます。",
			"apiErr.managedLicenseRequired": "ダウンロードする前に Breeze モデル重みのライセンスへ同意する必要があります",
			"apiErr.managedBusy": "ローカル Breeze のインストール・起動・切替中です。しばらくお待ちください",
			"apiErr.managedNotInstalled": "ローカル Breeze ランタイムは未インストールです",
			"apiErr.managedNotEnabled": "ローカル Breeze は有効になっていません",
			"apiErr.managedStartFailed": "ローカル Breeze の起動に失敗しました：{detail}",
			"apiErr.managedGlibcTooOld": "glibc が古すぎます（{version}）。Breeze には 2.35 以上が必要です",
			"apiErr.managedCpuUnsupported": "この CPU は AVX2 非対応のため Breeze を実行できません",
			"apiErr.managedModelMissing": "Breeze モデルファイルがありません：{variant}",
			"apiErr.managedNoPort": "利用可能なローカルループバックポートがありません（{preferred} 以降）",
			"apiErr.runtimeDownloadHttp": "Breeze ランタイムのダウンロードに失敗しました：HTTP {status}",
			"apiErr.runtimeDownloadFailed": "Breeze ランタイムのダウンロードに失敗しました：{detail}",
			"apiErr.runtimeSizeMismatch": "Breeze ランタイムのサイズが一致しません（{received} != {expected}）",
			"apiErr.runtimeChecksumMismatch": "Breeze ランタイムの検証に失敗しました",
			"apiErr.runtimeExtractFailed": "Breeze ランタイムの展開に失敗しました：{detail}",
			"apiErr.runtimeMissing": "Breeze ランタイムがインストールされていません",
			"apiErr.modelUnknownVariant": "不明なモデルバリアントです",
			"apiErr.voiceSaveConfigFailed": "音声設定を保存できません：{detail}",
			"apiErr.modelSwitchFailed": "モデルの切り替えに失敗しました：{detail}",
			"apiErr.modelRollbackFailed": "モデルの切り替えに失敗し、ロールバックも失敗しました：{detail}（breeze-tts を確認してください）",
			"apiErr.modelDownloadHttp": "モデルのダウンロードに失敗しました：HTTP {status}",
			"apiErr.modelSizeMismatch": "モデルサイズが一致しません（{received} != {expected}）",
			"apiErr.modelChecksumMismatch": "モデルの検証に失敗しました：sha256 が一致しません（期待 {expected}、実際 {got}）",
			"apiErr.modelDownloadFailed": "モデルのダウンロードに失敗しました：{detail}",
			"apiErr.cloneMultipartRequired": "アップロードは multipart/form-data である必要があります",
			"apiErr.cloneUploadTooLarge": "アップロードが大きすぎます",
			"apiErr.cloneInvalidMultipart": "multipart ボディが不正です",
			"apiErr.cloneTextRequired": "参照テキストは必須です",
			"apiErr.cloneTextTooLong": "参照テキストが長すぎます（最大 4000 文字）",
			"apiErr.cloneAudioRequired": "参照音声は必須です",
			"apiErr.cloneAudioUnreadable": "参照音声を読み取れません",
			"apiErr.cloneAudioSize": "参照音声が空か大きすぎます",
			"apiErr.cloneAudioNotWav": "参照音声は WAV ファイルである必要があります",
			"apiErr.cloneSaveFailed": "クローン音声を保存できません：{detail}",
			"apiErr.holidayDataUnavailable": "祝日データを取得できません（通常のピーク判定に戻ります）",
			"voice.tabModel": "モデル",
			"voice.tabVoice": "音色",
			"voice.tabSpeech": "朗読",
			"voice.tabDebug": "診断",
			"voice.tabsAria": "音声設定の分類",
			"voice.panelModelTitle": "音声サービスとモデル",
			"voice.panelVoiceTitle": "音色とクローン",
			"voice.autoReadLabel": "ターン終了時の自動朗読",
			"voice.autoReadOn": "自動朗読：オン",
			"voice.autoReadOff": "自動朗読：オフ",
			"voice.autoReadHint": "各ターンの最後のメッセージだけを朗読；本文が 1.2 秒変化しなくなってから開始",
			"voice.speedLabel": "朗読速度",
			"voice.speedNormal": "1×（等速）",
			"voice.speedHint": "再生速度だけを変更し、合成は変えません（Breeze は速度変更非対応）",
			"voice.fallbackLabel": "Breeze に接続できない場合",
			"voice.fallbackOn": "ブラウザ音声へフォールバック：オン",
			"voice.fallbackOff": "ブラウザ音声へフォールバック：オフ",
			"voice.fallbackOnHint": "ブラウザ内蔵音声で朗読します（声が異なるため一度だけ通知）",
			"voice.fallbackOffHint": "声は変えず、理由をトーストで通知",
			"voice.diagnosticsLabel": "診断",
			"voice.pausePaused": "朗読ボタン：一時停止中",
			"voice.pauseNormal": "朗読ボタン：正常",
			"voice.pauseHint": "一時停止すると朗読ボタンがすべて外れます；白画面の原因確認用",
			"voice.diagnosticsToolsLabel": "デバッグ用",
			"voice.exportDebug": "デバッグ情報をエクスポート",
			"voice.exportDebugHint": "DOM 構造・コンソールエラー・プラグイン状態を含む JSON をダウンロード",
			"voice.settingsSaved": "保存しました",
			"voice.configLoading": "音声設定を読み込み中…",
			"voice.breezeSectionTitle": "Breeze のモデルと声",
			"voice.modelLabel": "モデル",
			"voice.modelCurrent": "現在のモデル",
			"voice.modelDefaultShort": "デフォルト",
			"voice.modelDefaultOption": "デフォルトを使用",
			"voice.modelApply": "モデルを適用（Breeze を再起動）",
			"voice.modelWorking": "処理中…",
			"voice.modelDownloading": "モデル {variant} をダウンロード中（{percent}%）…",
			"voice.modelRestarting": "Breeze を再起動してモデルを切り替えています…",
			"voice.modelRestartHint": "バリアントは公式リリースからプリセットされています（URL と検証値は内蔵）。初回選択時はローカルのモデルディレクトリへダウンロード・検証してから breeze-tts サービスを再起動します（すべての音声出力に影響）。デフォルトはデプロイで宣言したモデルです。",
			"voice.modelUnsupported": "このデプロイではモデル切り替えが無効です。デフォルトモデルと声のクローンは利用できます。",
			"voice.voiceLabelMode": "声",
			"voice.voiceCurrent": "現在の声",
			"voice.voiceDefaultShort": "デフォルト",
			"voice.autoVoice": "自動音色（音声デザイン）",
			"voice.managedTitle": "ローカル Breeze（プラグイン管理）",
			"voice.managedInstallDesc": "外部 Breeze サービスが見つかりません。プラグインがローカル Breeze-TTS-2（Linux x64 のみ）をダウンロードして起動できます：約 72 MB のランタイム + 約 3.6 GB の q8_0 モデル。モデル重みは BreezeBlue Research and Non-Commercial License に従い、サーバーはループバックのみにバインドします。",
			"voice.managedInstallBtn": "ローカル Breeze をダウンロードして有効化（ライセンス同意）",
			"voice.managedStartBtn": "起動",
			"voice.managedStopBtn": "無効化",
			"voice.managedRestartBtn": "再起動",
			"voice.managedRunning": "実行中",
			"voice.managedStopped": "インストール済み・無効",
			"voice.managedNotInstalled": "未インストール",
			"voice.managedStarting": "ローカル Breeze を起動中...",
			"voice.managedInstalling": "ローカル Breeze を準備中...",
			"voice.managedRuntimeDownloading": "Breeze ランタイムをダウンロード中（{percent}%）",
			"voice.managedExtracting": "Breeze ランタイムを展開中...",
			"voice.managedUnsupported": "このプラットフォーム（{platform}/{arch}）ではプラグイン管理の Breeze は利用できません（Linux x64 のみ）。外部 Breeze エンドポイントを設定するか、ブラウザ音声フォールバックを使ってください。",
			"voice.managedNixosHint": "NixOS ではプラグイン管理の Breeze を有効にしません。NixKits の services.dsh-voice が同じ音声設定を生成して Breeze を管理するか、DSH_VOICE_ENDPOINT で外部 Breeze を指定してください。非 NixOS でも同じ設定スキーマを手書きできます。",
			"voice.managedEndpoint": "エンドポイント",
			"voice.managedVersion": "ランタイム版",
			"voice.managedError": "ローカル Breeze のエラー：{detail}",
			"voice.agentPromptTitle": "外部 Breeze 設定プロンプト（エージェント向け）",
			"voice.agentPromptDesc": "プラグイン管理の Breeze は有効になっていません。下のプロンプトをコーディング エージェントに貼り付けて、外部 Breeze のインストール/接続と設定ファイルの作成を手伝ってもらってください。",
			"voice.agentPromptCopy": "プロンプトをコピー",
			"voice.agentPromptCopied": "コピーしました",
			"voice.agentPromptCopyFailed": "コピーに失敗しました。テキストを選択して手動でコピーしてください",
			"voice.agentPromptText": "「用量環」プラグインの外部 Breeze-TTS-2 音声サービスを設定します（現在のプラットフォーム：{platform}）。既存の利用可能な Breeze サービスがある場合は、ダウンロードと起動を省略し、設定ファイルの作成と検証だけを行ってください。各手順を実際に実行し、実際の出力を報告してください。失敗したら理由を説明し、成功したふりをしないでください。\n\n1. プラットフォーム確認：上流 HoppouAI/Breeze-TTS-2.cpp v0.1.7 は linux-x64 と windows-x64 のビルド済みアーカイブを提供しています（Linux は glibc ≥ 2.35、AVX2、Vulkan loader または CPU フォールバックが必要。macOS/ARM のビルド済みはありません）。ビルド済みがない場合は、リモートの `/v1/audio/speech` 互換 Breeze サービスを使うようユーザーに確認し、動かないビルドを無理に作らないでください。コンテナや WSL で Vulkan が使えず CPU にフォールバックした場合は、実際のバックエンドを正直に報告してください。\n2. バイナリと重みを取得：公式 GitHub release のバイナリをダウンロードして検証し、重みは https://huggingface.co/HoppouAI/Breeze-TTS-2.cpp から取得します（q8_0 推奨、約 3.6 GB）。重みは BreezeBlue Research and Non-Commercial License に従います。重みをリポジトリへコミットせず、同意を得た参照音声だけを使ってください。既存のモデル/サービスは再利用できます。\n3. サービスをループバックのみ（127.0.0.1、既定ポート 8605）で起動します。例：\n   `breeze-server <model.gguf> --host 127.0.0.1 --port 8605 --parallel 2 --split-chars 1000 --voices-dir <voices ディレクトリ>`\n   ユーザー環境に合わせて自動起動を設定します（Linux は任意で systemd --user、Windows はタスク スケジューラ/起動スクリプト、macOS は launchd またはリモートサービス）。ネットワークへ公開しないでください。任意：`breeze-cli <model.gguf> --ref-audio <wav> --ref-text \"<正確なテキスト>\" --save-voice <name>` で音色を保存できます（ユーザーの同意が必要）。\n4. `curl http://127.0.0.1:8605/health` が 200 を返すことを確認し、実際の endpoint と保存した音色 id（なければ空欄で voice design）を記録します。\n5. 設定ファイル `{configPath}` に書き込みます（JSON、権限 600。NixKits の NixOS 宣言設定も同じファイルを生成します。非 NixOS では同じフィールドを手書きしてください。`source` は省略可能です）：\n   {\"voice\":{\"endpoint\":\"http://127.0.0.1:8605\",\"service\":\"breeze-tts\",\"id\":\"<音色 id または空>\",\"instruction\":\"\",\"defaultModel\":\"<モデルファイルの絶対パス>\",\"modelDirs\":\"<モデルディレクトリ>\",\"modelState\":\"\"}}\n6. ユーザーに DSH の再起動または再読み込みを依頼し、「用量環 → ⚙ 設定 → 音声 → モデル」で音声サービスが到達可能であることを確認してから朗読をテストしてもらいます。失敗したら実行コマンド、ログ、次の修正案を報告してください。無関係な設定を変更したり、認証情報を出力したりしないでください。",
			"voice.modelRestartHintManaged": "バリアントは公式リリースからプリセットされています（URL と検証値は内蔵）。選択後はダウンロード・検証してからプラグイン管理の Breeze プロセスを再起動します（すべての音声出力に影響）。",
			"voice.voiceSaving": "音声設定を保存中…",
			"voice.useDefaultVoice": "デフォルトの声を使用",
			"voice.useSavedClone": "保存済みクローンを使用",
			"voice.cloneActiveShort": "カスタムクローン音声",
			"voice.cloneSavedInfo": "保存済みクローン音声",
			"voice.cloneTextChars": "{n} 文字の参照テキスト",
			"voice.cloneSectionTitle": "カスタムクローン音声",
			"voice.cloneAudioHint": "参照音声（WAV）と逐字テキストをアップロードします。保存すると即有効になり、音声はこのマシンの DSH_HOME（0600）だけに保存され、プロジェクトやリポジトリには書き込まれません。",
			"voice.cloneWavOnly": "参照音声は WAV ファイルである必要があります",
			"voice.cloneTextPlaceholder": "参照音声の逐字テキスト（必須）",
			"voice.cloneSave": "クローン音声を保存して有効化",
			"voice.cloneSaving": "クローン音声を保存中…",
			"voice.cloneSaved": "クローン音声を保存して有効化しました",
			"voice.cloneRemove": "クローン音声を削除",
			"voice.cloneKeepHint": "デフォルトの声に戻しても保存済みクローンは残ります。後で再有効化できます。モデル切り替えでもクローン音声は削除されません。",
			"voice.cloneAudioRequired": "参照音声（WAV）を選択してください",
			"voice.cloneTextRequired": "参照音声の逐字テキストを入力してください",
			"voice.cloneRemoved": "クローン音声を削除し、デフォルトの声に戻しました",
			"voice.serviceTitle": "音声サービス",
			"voice.serviceRefresh": "更新",
			"voice.serviceEndpoint": "接続先",
			"voice.serviceLatency": "応答",
			"voice.serviceSampleRate": "サンプルレート",
			"voice.close": "閉じる",
			"voice.autoLabel": "自動読み上げ（残高不足のときに通知）",
			"voice.greetingHint": "オンにすると「残高」タブをクリック（手動更新）したときに、ランダムで挨拶音声を再生します（ボイスパックの挨拶音声、なければ TTS の挨拶文）。ページ初期化時は挨拶を再生せず、自動読み上げの設定に従って残高警告のみ読み上げます。",
			"voice.ttsBackend": "TTS バックエンド",
			"voice.ttsWeb": "ブラウザ内蔵の音声",
			"voice.ttsCustom": "カスタム TTS API",
			"voice.ttsUrlPlaceholder": "https://tts.example.com/speak?text={text}&lang={lang}",
			"voice.ttsUrlHint": "カスタムバックエンドはホスト経由で呼び出します（クロスオリジン回避）。プレースホルダーは {text} {lang} {rate} です。",
			"voice.voiceLabel": "声",
			"voice.voiceAuto": "自動（表示言語に追従）",
			"voice.voiceInUse": "現在の声：{name}",
			"voice.voiceNone": "利用できる声がありません（ブラウザの音声エンジンが声を提供していません）",
			"voice.test": "試聴",
			"voice.ttsTestText": "これは音声設定のテストです。",
			"voice.packLabel": "ボイスパック",
			"voice.packNone": "未インポート",
			"voice.packLoaded": "インポート済み：{name}（{lang}）",
			"voice.packImport": "インポート",
			"voice.packClear": "クリア",
			"voice.imported": "インポートしました",
			"voice.cleared": "クリアしました",
			"voice.importFailed": "インポート失敗：形式が正しくありません",
			"voice.manage": "ボイスパック管理",
			"voice.packListTitle": "ボイスパック一覧",
			"voice.activeMark": "使用中",
			"voice.removeSelected": "選択項目を削除",
			"voice.removed": "削除しました",
			"voice.create": "ボイスパックを作成",
			"voice.back": "戻る",
			"voice.langLabel": "ボイスパックの言語（サンプル文とマニフェストの lang を決めます）",
			"voice.sampleText": "サンプル文",
			"voice.recordingTitle": "録音中：{label}",
			"voice.greetingSection": "挨拶（「残高」タブを手動更新したときにランダムで 1 つ再生）",
			"voice.greetingLabel": "挨拶 {n}",
			"voice.addGreeting": "挨拶を追加",
			"voice.auditionToggle": "音声の試聴を開く",
			"voice.auditionEmpty": "このボイスパックには試聴できる音声がありません",
			"voice.recordingTip": "下のサンプル文を読み上げてください",
			"voice.saveStop": "停止して保存",
			"voice.discard": "破棄",
			"voice.packListHint": "行をクリックすると切り替えます。複数行にチェックを入れて「選択項目を削除」でまとめて削除できます。",
			"voice.recorderLabel": "ボイスパックを作成（録音または音声ファイルのインポート）",
			"voice.packNamePlaceholder": "ボイスパック名…",
			"voice.download": "パッケージをダウンロード",
			"voice.downloaded": "パッケージをダウンロードしました。そのまま共有できます",
			"voice.compileInstall": "コンパイルして適用",
			"voice.compiled": "コンパイルしてこの PC に適用しました",
			"voice.importFile": "ファイルをインポート",
			"voice.segmentImported": "音声をインポートしました",
			"voice.editWarn": "ボイスパック「{name}」をインポート済みです。編集を続けるとそのセグメントを上書きします。",
			"voice.continue": "編集を続ける",
			"voice.cancel": "キャンセル",
			"voice.recordHint": "セグメントごとに録音するか（ブラウザのマイク。権限の許可が必要で、ローカルまたは HTTPS で利用可能）、音声ファイルをインポートして zip にコンパイル（共有）、またはこの PC に適用します。",
			"voice.record": "録音",
			"voice.stop": "停止",
			"voice.play": "試聴",
			"voice.delete": "削除",
			"voice.recorded": "✓ 録音済み",
			"voice.recordDenied": "マイクにアクセスできません（権限が拒否されたか、安全なコンテキストではありません）",
			"voice.seg.dead": "残高不足の通知",
			"voice.seg.low": "使用量低下の通知",
			"voice.seg.usage": "使用量の接頭辞",
			"voice.seg.balance": "残高の接頭辞",
			"voice.seg.tokenUnit": "単位",
			"voice.seg.month": "今月のラベル",
			"voice.seg.suffix": "末尾",
			"menu.fullscreen": "全画面に切り替え",
			"menu.exitFullscreen": "全画面を終了",
			"settings.open": "⚙ 設定",
			"settings.back": "戻る",
			"settings.title": "設定",
			"settings.close": "閉じる",
			"settings.interface": "インターフェース",
			"settings.voice": "音声",
			"settings.on": "オン",
			"settings.off": "オフ",
			"settings.statsLabel": "下部の統計バー（ターン数 / 所要時間 / 速度）",
			"settings.statsHint": "停止しました：公式のインターフェースがより良い方式に変わりました。統計バーの各指標はクリックできる情報ブロックになり、開くと詳細（モデル所要時間、最初のトークンまでの平均、出力速度、トークン、キャッシュヒット）が表示されます。横スクロールは不要になったため、旧い注入スタイルは自動で削除されます。",
			"settings.disabled": "停止中",
			"settings.interfaceTabsAria": "インターフェース設定分類",
			"settings.interfaceAvailable": "利用可能",
			"settings.interfaceDeprecated": "非推奨",
			"settings.enterLabel": "Enter キーの動作（会話入力欄）",
			"settings.enterHint": "既定でオン：Enter で改行、Shift+Enter で送信（DSH 本来は Enter で送信）。オフにすると本来の動作に戻ります。会話の入力欄にのみ作用します。",
			"settings.mobileKbLabel": "モバイルで会話を切り替えてもキーボードを出さない",
			"settings.mobileKbHint": "タッチ端末で会話を切り替えるとき、入力欄への自動フォーカスを抑止します（ソフトキーボードの自動表示を避ける）。入力欄をタップすれば通常どおり入力できます。",
			"settings.questionScrollLabel": "確認ダイアログをページ全体でスクロール",
			"settings.questionScrollHint": "停止しました：公式のインターフェースがより良い方式に変わりました。長い設問は折りたたまれ、選択肢を圧迫しません。ページ全体のスクロールより優れており、旧い注入スタイルと設定は削除済みです。",
			"settings.fullscreenLabel": "右上メニューの「全画面に切り替え」",
			"settings.fullscreenHint": "会話ヘッダーの「…」メニューに「全画面に切り替え」を表示します（モバイルブラウザではアドレスバーとタブバーを畳めます）。オフにするとこの項目は表示されません。",
			"settings.railLabel": "サイドバーのつまみ",
			"settings.jumpLabel": "会話の「前 / 次の質問」ボタン",
			"settings.railHint": "画面左端のつまみです。タップまたはドラッグでサイドバーを畳んだり引き出したりできます。モバイルのコンパクト表示では適用されません。全画面に入ると自動で畳まれます。オフにするとつまみは表示されません。",
			"settings.jumpHint": "会話の右下に上下 2 つの丸ボタンを表示します。スクロールすると現れ、押すと自分が送った前 / 次の質問へ移動します。オフにするとこの組は表示されません。",
			"rail.open": "サイドバーを引き出す",
			"jump.prev": "前の質問",
			"jump.loadEarlier": "さらに前の質問を読み込む",
			"jump.stuck": "この画面はスクロールできません。まず手動でスクロールしてください",
			"jump.next": "次の質問",
			"rail.close": "サイドバーを畳む",
			"chart.peakBadge": "ピーク時課金",
			"chart.holidayBadge": "{name}",
			"chart.holidayGeneric": "中国の法定祝日",
			"chart.holidayHint": "今日は中国の法定祝日「{name}」です。終日オフピーク料金が適用され、ピーク時間帯はありません",
			"chart.peakHint": "標準料金の時間帯：北京時間 09:00–12:00、14:00–18:00（月〜金。それ以外と週末はオフピーク料金）",
			"speech.peakHint": "いまはピーク時の課金時間帯です。使用量にご注意くださいね～",
			"speech.holidayHint": "今日は中国の法定祝日です。終日オフピーク料金が適用されます。",
			"speech.peakEndHint": "ピーク時の課金時間帯が終わり、いまはオフピーク料金です。",
			"voice.seg.peak": "ピーク時間帯の通知",
			"voice.seg.peakEnd": "ピーク終了の通知",
			"voice.seg.holiday": "法定祝日の通知",			"settings.openDev": "開発者モード",
			"settings.about": "概要",
			"settings.developer": "開発者",
			"about.title": "用量環について",
			"about.name": "パッケージ",
			"about.version": "バージョン",
			"about.author": "作者",
			"about.description": "説明",
			"about.homepage": "ホームページ",
			"about.repository": "リポジトリ",
			"about.license": "ライセンス",
			"about.engines": "DSH 互換",
			"about.holidaySource": "祝日データ",
			"about.config": "設定ファイル",
			"about.configError": "（読取失敗）",
			"about.developer": "開発者モード",
			"about.devAvailable": "利用可能（未有効）",
			"about.devEnabled": "有効",
			"about.devForcedDisabled": "設定により強制無効",
			"about.devDisabled": "開発者モードは設定ファイル / 宣言設定により強制無効です",
			"about.devTapProgress": "バージョンをあと {n} 回タップで開発者モード",
			"about.devUnlocked": "開発者モードを有効にしました",
			"about.devAlready": "開発者モードは有効です",
			"dev.refresh": "更新",
			"dev.tabsAria": "開発者メニュー分類",
			"dev.tabDebug": "音声",
			"dev.tabUi": "界面",
			"dev.reset": "開発者オプションをリセット",
			"dev.forcePeakLabel": "ピーク料金モードを強制",
			"dev.forcePeakHint": "北京時間のピーク判定を上書し、赤いリング・ピークバッジ・図表配色を確認します。",
			"dev.forceHolidayLabel": "法定祝日テーマを強制",
			"dev.masterLabel": "開発者モード",
			"dev.masterOn": "オン（クリックでオフ）",
			"dev.masterHint": "マスタースイッチ：オフにすると「開発者」タブが消え、もう一度バージョン番号を 7 回連打すると有効に戻ります。",

			"dev.forceHolidayHint": "祝日判定と祝日テーマを上書きします。祝日を選べば今日が祝日でなくてもそのテーマで表示し、「オフ」なら祝日状態を隠します。7 つの祝日配色とパネル全体のテーマ化の確認に使います。",
			"dev.holidayOff": "オフ（祝日を隠す）",
			"dev.holidayNewYear": "元日",
			"dev.holidaySpringFestival": "春節",
			"dev.holidayQingming": "清明節",
			"dev.holidayLabourDay": "労働節",
			"dev.holidayDragonBoat": "端午節",
			"dev.holidayMidAutumn": "中秋節",
			"dev.holidayNationalDay": "国慶節",
			"dev.holidayGeneric": "汎用（fallback）",
			"dev.peakOn": "ピークを強制",
			"dev.peakOff": "オフピークを強制",
			"dev.stateAuto": "自動",
			"dev.stateValid": "有効を強制",
			"dev.stateInvalid": "無効を強制",
			"dev.forcedInvalid": "開発者オプションによりこの情報を強制無効にしています",
			"dev.balanceLabel": "口座残高の状態とデバッグ数値",
			"dev.balanceTotal": "総残高",
			"dev.balanceGranted": "贈与",
			"dev.balanceToppedUp": "チャージ",
			"dev.usageLabel": "使用量の状態とデバッグ数値",
			"dev.usageToday": "当日消費",
			"dev.usageMonth": "当月消費",
			"dev.usageLast30": "30 日消費",
			"dev.numbersHint": "有効を強制したときここのデバッグ数値を使います（空欄は既定値）。このブラウザの表示だけに影響します。",
			"dev.showUiDebug": "パネルに界面デバッグ情報を表示",
			"dev.showUiDebugHint": "有効にするとプラグイン パネル上部に 1 行の界面デバッグ HUD を表示します。",
			"dev.uiInfo": "界面デバッグ情報",
			"dev.loginScan": "ブラウザ ログイン取得状態（マスク済み）",
			"dev.loginScanHint": "スキャン件数・パス ラベル・所要時間のみ表示し、トークンや認証情報の値は含めません。",
			"dev.scanEnabled": "ブラウザ スキャン",
			"dev.scanInterval": "スキャン間隔",
			"dev.scanToken": "トークン",
			"dev.tokenPresent": "保存済み",
			"dev.tokenAbsent": "未保存",
			"dev.scanSource": "取得元",
			"dev.scanLast": "前回スキャン",
			"dev.scanInFlight": "スキャン中",
			"dev.scanReport": "レポート",
			"dev.scanTiers": "階層",
			"dev.scanNoData": "スキャン データなし（残高ページで「ローカル ブラウザを再スキャン」後、更新してください）",
			"about.accessibilityTitle": "アクセシビリティ支援による開発声明",
			"about.accessibility": "本プラグインは狐莉が小爪のアクセシビリティ支援のもとで開発しました：小爪が UI・スクリーンショットの読み上げや操作・検証を補助し、設計と受入は狐莉が担当します。",

		};

		ctx.effect(() => ctx.locale.register(NS, { zh, en, ja }), "api-balance: dictionaries");
			// 退出全屏还原侧栏：必须在插件上下文还活着时做，所以常驻在这里，
			// 而不是塞进抽屉组件的卸载清理。
			ctx.effect(() => {
				if (typeof document === "undefined") return () => {};
				let timer = 0;
				/**
				 * 退出全屏后把侧栏还原成展开。
				 *
				 * 不能一触发就 toggle：视口宽度在退出瞬间可能还是全屏时的值，那时官方
				 * 走的是窄屏分支（只翻 narrowExpanded），对宽屏下的 sidebar 无效——
				 * headless 实测（全屏时 innerWidth 800）侧栏就停在 56px rail。所以等到
				 * 视口回到 1024 以上再 toggle，并且允许重试几次。
				 */
				const restore = (tries) => {
					if (preFullscreenCollapsed !== false) return;
					const frame = layoutFrame();
					const collapsed = frame !== null && frame.hasAttribute("data-sidebar-collapsed");
					if (!collapsed || tries >= 8) {
						preFullscreenCollapsed = null;
						return;
					}
					if (window.innerWidth >= 1024) {
						try {
							ctx.get("layout").toggleSidebar();
						} catch {
							preFullscreenCollapsed = null;
							return;
						}
					}
					timer = window.setTimeout(() => restore(tries + 1), 120);
				};
				const onFullscreenChange = () => {
					if (document.fullscreenElement !== null) return;
					if (preFullscreenCollapsed !== false) return;
					window.clearTimeout(timer);
					restore(0);
				};
				document.addEventListener("fullscreenchange", onFullscreenChange);
				return () => {
					document.removeEventListener("fullscreenchange", onFullscreenChange);
					window.clearTimeout(timer);
				};
			}, "api-balance: fullscreen sidebar restore");
			// 全屏时移动端键盘不会缩小布局视口（requestFullscreen 的元素固定为屏幕
			// 尺寸），内容会被键盘盖住。用 visualViewport 的高度顶住根元素，frame
			// 的 height:100% 就会跟着缩。退出全屏立即撤掉。
			ctx.effect(() => {
				if (typeof window === "undefined" || window.visualViewport == null) return () => {};
				const root = document.documentElement;
				const viewport = window.visualViewport;
				const sync = () => {
					if (document.fullscreenElement === null) {
						root.style.removeProperty("height");
						return;
					}
					root.style.setProperty("height", `${Math.round(viewport.height)}px`);
				};
				viewport.addEventListener("resize", sync);
				document.addEventListener("fullscreenchange", sync);
				sync();
				return () => {
					viewport.removeEventListener("resize", sync);
					document.removeEventListener("fullscreenchange", sync);
					root.style.removeProperty("height");
				};
			}, "api-balance: fullscreen visual viewport");
			// **每条回复的朗读按钮**（2026-11-15 加、2026-11-25 改位置）。
			//
			// 必须独立于组件生命周期：挂在 ApiBalanceMeter 的 mount 上，圆圈卸载时
			// 会被一起摘掉；放在 apply() 里才是与插件同生命周期该在的层级。
			ctx.effect(() => {
				startSpeakWatch();
				return () => { /* watch 是只挂一次的全局，不撤 */ };
			}, "api-balance: speak buttons");
			// **全屏菜单项走正规 API**（2026-11-25）。
			//
			// 0.2.3 的 `ctx.contextMenus.register` 是「往某个菜单贡献项」的正式接口，
			// `dsh-session-log-export` 自己就用它（`target: "sessionHeader"`）。
			// 用它之后：菜单开着时上游会来问 `resolve()`，我们按当前状态给一行；
			// 不用监听 DOM、不用猜 ancestor、也不用自己处理键盘遍历与关闭——
			// 那些契约原本是我从上游实现里读出来硬编码的，现在归上游管。
			//
			// **`fullscreenSupported()` 为假时返回空数组**：与其给一行点了没反应的项，
			// 不如不出现（iOS Safari 的 documentElement 上没有 requestFullscreen）。
			// **图标要单独注册**（2026-11-25）：`contextMenus.register` 的 item 上
			// `icon: { key }` 只是一个**键**，真正的 React 组件由 `contextMenu.icon`
			// 槽按这个键提供。只给 label 不给 icon，菜单里就是一行光秃秃的字——
			// 她截图里看到的「切换全屏出现了，但图标不见了」正是这个。
			ctx.slots.inject("contextMenu.icon", () =>
				ctx.slots.register(
					{ name: "contextMenu.icon", key: "api-balance.fullscreen" },
					(props) =>
						react.createElement("svg", {
							viewBox: "0 0 16 16",
							width: 16,
							height: 16,
							fill: "none",
							stroke: "currentColor",
							strokeWidth: 1.5,
							strokeLinecap: "round",
							strokeLinejoin: "round",
							...props,
						}, [
							// 四角向外的箭头对：进入全屏
							react.createElement("path", { key: "tl", d: "M2 6V2h4" }),
							react.createElement("path", { key: "br", d: "M14 10v4h-4" }),
							react.createElement("path", { key: "d1", d: "M2 2l4.5 4.5" }),
							react.createElement("path", { key: "d2", d: "M14 14l-4.5-4.5" }),
						]),
				),
			);

			ctx.effect(() => {
				const menus = ctx.contextMenus;
				if (menus === void 0 || typeof menus.register !== "function") return () => {};
				return menus.register({
					id: "api-balance.fullscreen",
					target: "sessionHeader",
					order: 500,
					observe: () => [ctx.locale],
					resolve: () => {
						if (!headerFullscreenEnabled() || !fullscreenSupported()) return [];
						// **文案用本插件自己的字典**：`resolve` 的入参是菜单上下文的
						// （`sessionId` 之类），不保证带 `t`。`ctx.locale.bind` 拿到的
						// 才是绑定了本插件 NS 的翻译函数——写 `t?.(...)` 那种可选调用
						// 会在没有 t 时静默退回中文，看着能用，换个界面语言就露馅。
						const tr = ctx.locale.bind(NS);
						return [
							{
								id: "toggle-fullscreen",
								label: tr(fullscreenActive() ? "menu.exitFullscreen" : "menu.fullscreen"),
								icon: { key: "api-balance.fullscreen" },
								run: () => toggleFullscreen(),
							},
						];
					},
				});
			}, "api-balance: fullscreen menu item");
			// 回车交换的安装同理独立于圆圈组件：0.2.0 起 composer 是链式槽位
			// （`conversation.composer`），提问 / 审批 / 子代理都会**接管整条
			// composer** —— 那一刻圆圈组件随槽位卸载，安装若挂在它的 mount
			// effect 上，交换器就会被摘掉（界面当时看着完全正常），要等它挂回来
			// 才恢复。放在 apply() 里，交换器与插件同生命周期：接管期间没有
			// 可编辑的 composer，处理器自己就不匹配。
			ctx.effect(() => {
				applyEnterSwap(enterSwapEnabled());
				return () => applyEnterSwap(false);
			}, "api-balance: enter-swap");
			// 右上「更多操作」菜单里的「切换全屏」项。注册的是隐藏探测组件：
			// 它借自己在 utilities 槽内的位置找到官方「…」菜单，再把一行
			// MenuItemButton portal 进去；会话切换时随槽位卸载，无全局监听
			// 残留（注入契约见 FullscreenMenuProbe 的注释）。
			ctx.slots.inject("conversation.session.header.utilities", () =>
				ctx.slots.register(
					{
						name: "conversation.session.header.utilities",
						id: "api-balance-fullscreen",
						order: 100,
						locale: NS,
					},
					// 把官方 `layout` 服务显式传进组件：抽屉的折叠/展开都用它，
					// 不通过 DOM 改布局（那两次尝试分别留下占位空白与坏页面）。
					(props) =>
						react.createElement(FullscreenMenuProbe, {
							...props,
							layout: ctx.get("layout"),
						}),
				),
			);
			// 全屏侧栏抽屉：挂在常驻 overlay 上，窄屏也能拿到把手。
			ctx.slots.inject("shell.overlay", () =>
				ctx.slots.register(
					{
						name: "shell.overlay",
						id: "api-balance-fullscreen-rail",
						order: 100,
						locale: NS,
					},
					(props) =>
						react.createElement(RailOverlay, {
							...props,
							layout: ctx.get("layout"),
						}),
				),
			);
			// 会话里的「上一条 / 下一条提问」：常驻 overlay，页面切走自然失效。
			ctx.slots.inject("shell.overlay", () =>
				ctx.slots.register(
					{
						name: "shell.overlay",
						id: "api-balance-turn-jumper",
						order: 90,
						locale: NS,
					},
					(props) => react.createElement(TurnJumper, props),
				),
			);
			ctx.slots.inject("conversation.input.right", () =>
				ctx.slots.register(
					{
						name: "conversation.input.right",
						id: "api-balance",
						order: 10,
						locale: NS,
						inject: () => ({
							queryBalance: async (args) => {
								const opts =
									typeof args === "object" && args !== null ? args : { refresh: args === true };
								const result = await ctx.connection.rpc.call("/api", "api-balance/query", {
									args: {
										refresh: opts.refresh === true,
										rescanBrowsers: opts.rescanBrowsers === true,
									},
								});
								return result;
							},
							queryHolidays: async (args) => {
								const opts = typeof args === "object" && args !== null ? args : {};
								const result = await ctx.connection.rpc.call("/api", "api-balance/holidays", {
									args: { refresh: opts.refresh === true },
								});
								return result;
							},
							clearToken: async () => {
								try {
									await fetch(`${window.location.origin}/api/api-balance/token/clear`, {
										method: "POST",
									});
								} catch {
									// 断开失败仅影响本机令牌清理，忽略
								}
							},
							// LocaleFace：播报语音语言与音色跟随 DSH 界面语言
							// （subscribe/getSnapshot 以闭包绑定实例方法）。
							localeFace: {
								subscribe: (callback) => ctx.locale.subscribe(callback),
								getSnapshot: () => ctx.locale.getSnapshot(),
							},
						}),
					},
					ApiBalanceMeter,
				),
			);
		}
		//#endregion
		exports.ApiBalanceMeter = ApiBalanceMeter;
		exports.apply = apply;
		exports.inject = inject;
		return module.exports;
	},
});
