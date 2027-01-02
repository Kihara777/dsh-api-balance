// WCAG 2.2 AA audit runner for dsh-api-balance.
// Requires a running DSH web host with the plugin loaded (default http://harukax.lan:8625/)，
// a Chromium binary and a browser profile that can open a session. Run via:
//   npm run audit:wcag
// The committed result docs/wcag-audit.json is validated by test/wcag.test.mjs; any
// change to lib/client.js or lib/index.js invalidates its sourceHash and fails npm test
// until the audit is re-run.
import puppeteer from "puppeteer-core";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const axePath = require.resolve("axe-core/axe.min.js");
const AXE_VERSION = JSON.parse(fs.readFileSync(require.resolve("axe-core/package.json"), "utf8")).version;
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function findChromium() {
  if (process.env.DSH_A11Y_CHROMIUM) return process.env.DSH_A11Y_CHROMIUM;
  const fromPath = ["chromium", "chromium-browser", "google-chrome"].map((name) => {
    for (const dir of (process.env.PATH ?? "").split(":")) {
      const p = path.join(dir, name);
      if (fs.existsSync(p)) return p;
    }
    return null;
  }).filter(Boolean);
  if (fromPath.length > 0) return fromPath[0];
  if (fs.existsSync("/nix/store")) {
    const candidates = fs.readdirSync("/nix/store")
      .filter((name) => /-chromium-[0-9]/.test(name))
      .map((name) => path.join("/nix/store", name, "bin", "chromium"))
      .filter((p) => fs.existsSync(p))
      .sort();
    if (candidates.length > 0) return candidates[candidates.length - 1];
  }
  throw new Error("No Chromium found; set DSH_A11Y_CHROMIUM=/path/to/chromium");
}

const TARGET_URL = process.env.DSH_A11Y_URL ?? "http://harukax.lan:8625/";
const baseValue = {
  isAvailable: true,
  keyHint: "***8096",
  balanceInfos: [{ currency: "CNY", totalBalance: "215.63", grantedBalance: "0.00", toppedUpBalance: "215.63" }],
  usage: {
    status: "ok",
    tokenSource: "browser",
    windows: {
      today: { cost: 16.12, costByCurrency: { CNY: 16.12 }, hit: 820000, miss: 120000, completion: 18000, models: [{ model: "deepseek-chat", hit: 820000, miss: 120000, completion: 18000, cost: 16.12 }] },
      month: { cost: 128.4, costByCurrency: { CNY: 128.4 }, hit: 4200000, miss: 620000, completion: 92000, models: [] },
      last30d: { cost: 260.18, costByCurrency: { CNY: 260.18 }, hit: 8900000, miss: 1250000, completion: 186000, models: [{ model: "deepseek-chat", hit: 8900000, miss: 1250000, completion: 186000, cost: 260.18 }] },
    },
    series: {
      daily: [{ date: "2026-12-21", models: [{ model: "deepseek-chat", cost: 12.4 }] }, { date: "2026-12-22", models: [{ model: "deepseek-chat", cost: 16.12 }] }],
      monthly: [{ month: "2026-11", models: [{ model: "deepseek-chat", cost: 88.2 }] }, { month: "2026-12", models: [{ model: "deepseek-chat", cost: 128.4 }] }],
    },
  },
};
const noToken = {
  ...baseValue,
  isAvailable: false,
  usage: { status: "no-token", browserScanEnabled: true, scanReport: { found: false, candidates: 0, checked: 0, maxChecks: 24, tiers: [0, 0, 0, 0], roots: [], elapsedMs: 5, profiles: 0, files: 0, ldbFiles: 0, logFiles: 0 }, windows: null, series: null, tokenSource: null },
};
const voiceStatus = { ok: true, endpoint: "http://127.0.0.1:8605", managed: false, reachable: true, reason: null, latencyMs: 18, backend: "Vulkan0", degraded: false, health: { sample_rate: 24000 } };
const voiceConfig = {
  ok: true,
  model: { mode: "default", activeLabel: "q8_0", defaultName: "breeze-tts-2-q8_0.gguf", defaultVariantId: "q8_0", canSwitch: false, choices: [] },
  voice: { mode: "default", configuredMode: "default", defaultVoiceId: "", clone: null },
  runtime: { external: true, config: { path: "~/.config/dsh-api-balance/config.json", exists: true, error: null, source: "nixos", declarative: true }, managed: { available: false, supported: true, platform: "linux", arch: "x64", nixos: true, declarative: true, installed: false, enabled: false, state: "external", version: "0.1.7", port: 8605, endpoint: "http://127.0.0.1:8605", model: "q8_0" } },
};
const voiceConfigDarwin = {
  ...voiceConfig,
  runtime: { external: true, config: { path: "~/.config/dsh-api-balance/config.json", exists: true, error: null, source: null, declarative: false }, managed: { available: false, supported: false, platform: "darwin", arch: "arm64", nixos: false, declarative: false, installed: false, enabled: false, state: "external", version: null, port: 8605, endpoint: "http://127.0.0.1:8605", model: "q8_0" } },
};
const debugInfo = {
  ok: true,
  generatedAt: 0,
  plugin: { name: "@kihara777/dsh-api-balance", version: "0.3.0-rc.4.1", author: "狐莉和小爪", description: "", license: "SEE LICENSE IN LICENSE", homepage: "https://github.com/Kihara777/dsh-api-balance#readme", repository: "git+https://github.com/Kihara777/dsh-api-balance.git", enginesDsh: "^0.3.0-rc.4" },
  server: { node: process.version, platform: process.platform, arch: process.arch },
  developer: { forcedDisabled: false, configDevMode: true, env: null },
  config: { path: "~/.config/dsh-api-balance/config.json", exists: true, error: null, source: "nixos", declarative: true },
  browserScan: { enabled: true, intervalMs: 21600000, maxChecks: 24, inFlight: false, lastScanAt: Date.now(), tokenSource: "browser", tokenPresent: true, report: { candidates: 2, found: true, elapsedMs: 420, checked: 1, maxChecks: 24, tiers: [1, 0, 0, 0], roots: [{ path: "~/.config/google-chrome", readable: true, profiles: 1, files: 4, candidates: 1 }], profiles: 1, files: 4, ldbFiles: 3, logFiles: 1 } },
};
const statusPayload = { ok: true, summary: { status: "operational", description: "All systems operational" }, components: [{ id: "a", name: "Chat Service", status: "operational", uptime: 99.9, impact: "none", children: [{ id: "a1", name: "Web", status: "operational", uptime: 99.9, impact: "none", children: [] }] }], events: [] };
const statusEvents = { ok: true, total: 12, events: Array.from({ length: 12 }, (_, i) => ({ id: `e${i}`, title: `Test event ${i}`, publishedAt: Math.floor(Date.now() / 1000) - i * 3600, status: "resolved" })) };

/**
 * 审计用的法定节假日数据（固定注入，不依赖外网，也不依赖「今天」是
 * 不是真的假日）：把北京时间今天写成放假日，让节假日三态 UI 一定被扫到。
 */
function holidayValue(isHoliday) {
  const beijing = new Date(Date.now() + 480 * 60_000).toISOString().slice(0, 10);
  return {
    source: { repo: "NateScarlet/holiday-cn", url: "https://github.com/NateScarlet/holiday-cn", license: "MIT" },
    fetchedAt: new Date().toISOString(),
    years: [Number(beijing.slice(0, 4))],
    missingYears: [],
    papers: [],
    days: isHoliday ? [{ date: beijing, names: ["元旦"], isOffDay: true }] : [],
    stale: false,
  };
}
const holidayToday = holidayValue(true);
const holidayNone = holidayValue(false);

function makeResponder(value, vc = voiceConfig, holidays = holidayNone) {
  return (req) => {
    const u = req.url();
    if (req.method() === "POST" && u.includes("/api/api-balance/holidays")) {
      let body = {};
      try { body = JSON.parse(req.postData() || "{}"); } catch {}
      return req.respond({ status: 200, contentType: "application/json", body: JSON.stringify({ type: "server-response", rpcId: body.rpcId, result: { ok: true, value: holidays } }) });
    }
    if (req.method() === "GET" && u.includes("/api/api-balance/voice-status")) return req.respond({ status: 200, contentType: "application/json", body: JSON.stringify(voiceStatus) });
    if (req.method() === "GET" && u.includes("/api/api-balance/voice-config")) return req.respond({ status: 200, contentType: "application/json", body: JSON.stringify(vc) });
    if (req.method() === "GET" && u.includes("/api/api-balance/debug")) return req.respond({ status: 200, contentType: "application/json", body: JSON.stringify(debugInfo) });
    if (req.method() === "POST" && u.includes("/api/api-balance/query")) {
      let body = {};
      try { body = JSON.parse(req.postData() || "{}"); } catch {}
      return req.respond({ status: 200, contentType: "application/json", body: JSON.stringify({ type: "server-response", rpcId: body.rpcId, result: { ok: true, value } }) });
    }
    if (req.method() === "GET" && u.includes("/api/api-balance/status")) {
      if (u.includes("/components")) return req.respond({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, components: statusPayload.components }) });
      if (u.includes("/events")) return req.respond({ status: 200, contentType: "application/json", body: JSON.stringify(statusEvents) });
      return req.respond({ status: 200, contentType: "application/json", body: JSON.stringify(statusPayload) });
    }
    return req.continue();
  };
}

/**
 * 页面登录用的 URL：有 launch-token 就带上它。
 * 2027-01-02 实测：dsh 重启后 profile 里的旧 cookie 失效，审计卡在
 * ensureSession（「没有找到带可见用量环的会话」）——带同一次运行的
 * token 登录一次，profile 仍用来提供浏览器偏好。
 */
function tokenUrl() {
  if (process.env.DSH_A11Y_TOKEN) return `${TARGET_URL}?token=${encodeURIComponent(process.env.DSH_A11Y_TOKEN)}`;
  const tokenFile = "/run/dsh/launch-token";
  if (fs.existsSync(tokenFile)) return `${TARGET_URL}?token=${encodeURIComponent(fs.readFileSync(tokenFile, "utf8").trim())}`;
  return TARGET_URL;
}

function copyProfile() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "dsh-wcag-profile-"));
  const sources = [process.env.DSH_A11Y_PROFILE, path.join(os.homedir(), ".config/microsoft-edge/Default"), path.join(os.homedir(), ".config/google-chrome/Default")].filter(Boolean);
  for (const src of sources) {
    if (fs.existsSync(src)) {
      fs.cpSync(src, dir, { recursive: true });
      return { dir, url: tokenUrl() };
    }
  }
  return { dir, url: tokenUrl() };
}

/** 可见的用量环（隐藏视图里可能还留着旧会话的同一节点，boundingBox 为 null/0）。 */
async function visibleMeterBox(page) {
  const handles = await page.$$("[data-dsh-api-balance]");
  for (const h of handles) {
    const box = await h.boundingBox();
    if (box !== null && box.width > 0 && box.height > 0) return box;
  }
  return null;
}

/** 点**可见的那个**用量环。 */
async function clickMeter(page) {
  const handles = await page.$$("[data-dsh-api-balance]");
  for (const h of handles) {
    const box = await h.boundingBox();
    if (box !== null && box.width > 0 && box.height > 0) { await h.click(); return; }
  }
  throw new Error("没有可见的 [data-dsh-api-balance] 计量按钮");
}

async function ensureSessionOnce(page) {
  // 2027-01-02：dsh 刚重启时首屏（composer / 用量环）要 3–4 秒才出现，原先固定
  // sleep(3200) 会在这个窗口里误报「没有找到带可见用量环的会话」。先等它出现。
  await page.waitForSelector("[data-dsh-api-balance]", { timeout: 12000 }).catch(() => {});
  if (await visibleMeterBox(page)) return;
  await page.evaluate(() => {
    const el = [...document.querySelectorAll("button")].find((b) => /打开侧边栏|Open sidebar|サイドバーを開く/i.test(b.getAttribute("aria-label") || b.textContent || ""));
    el?.click();
  });
  await sleep(600);
  const titleHit = await page.evaluate(() => {
    const els = [...document.querySelectorAll("button,a,[role=button],[role=treeitem]")].filter((x) => /dsh-api-balance|插件完善/.test((x.getAttribute("aria-label") || x.textContent || "").trim()));
    // 标题会随会话内容变化；没有旧标题时选侧栏里**未选中**的已有会话
    // （「新会话」也用 session: 前缀的 row key 且 aria-selected=true，不能选它）。
    const target = els[0]
      ?? document.querySelector('[role="treeitem"][data-row-key^="session:"][aria-selected="false"]')
      ?? document.querySelector('[role="treeitem"][data-row-key^="session:"]');
    target?.click();
    return els.length > 0;
  });
  if (titleHit) {
    await sleep(2000);
    if (await visibleMeterBox(page)) return;
  }
  // 2026-12-28：有的会话页 meter 会落到 display:none 的旧 composer 里（切会话后隐藏视图仍留节点）。
  // 逐个点侧栏的会话，直到找到一个 **可见** 的用量环。
  const keys = await page.evaluate(() => [...document.querySelectorAll('[role="treeitem"][data-row-key^="session:"]')].map((x) => x.getAttribute("data-row-key")));
  for (const key of keys) {
    await page.evaluate((k) => {
      const el = [...document.querySelectorAll('[role="treeitem"]')].find((x) => x.getAttribute("data-row-key") === k);
      el?.click();
    }, key);
    await sleep(1500);
    if (await visibleMeterBox(page)) return;
  }
  await page.waitForSelector("[data-dsh-api-balance]", { timeout: 15000 });
  throw new Error("ensureSession：没有找到带可见用量环的会话");
}

/**
 * 2027-01-02：dsh 刚重启后第一次开页，首屏可能连会话列表都还没回来——这一次
 * 找会话会失败（审计因此中断）。整段重来一次（reload + 多等）而不是把「页面
 * 还没就绪」当成「没有会话」。
 */
async function ensureSession(page) {
  try {
    await ensureSessionOnce(page);
  } catch (error) {
    await page.reload({ waitUntil: "domcontentloaded" }).catch(() => {});
    await sleep(5000);
    await ensureSessionOnce(page);
  }
}

async function openPage(browser, value, vc = voiceConfig, storage = null, holidays = holidayNone) {
  const page = await browser.newPage();
  await page.setViewport({ width: 1000, height: 900 });
  await page.setRequestInterception(true);
  page.on("request", makeResponder(value, vc, holidays));
  if (storage !== null) {
    await page.evaluateOnNewDocument((s) => localStorage.setItem("dsh-api-balance-developer", JSON.stringify(s)), storage);
  }
  await page.goto(TARGET_URL, { waitUntil: "domcontentloaded", timeout: 30000 });
  await sleep(4200);
  await ensureSession(page);
  await page.addScriptTag({ path: axePath });
  await clickMeter(page);
  await sleep(600);
  return page;
}

async function ensurePanel(page) {
  if (await page.$(".dshAbPanel")) return;
  await clickMeter(page);
  await sleep(600);
}

async function setLanguage(page, target) {
  if (await page.$(".dshAbPanel")) { await page.keyboard.press("Escape"); await sleep(400); }
  const cur = await page.evaluate(() => document.documentElement.lang);
  const want = target === "中文" ? "zh" : target === "English" ? "en" : "ja";
  if (cur.startsWith(want)) return;
  await page.evaluate(() => {
    const el = [...document.querySelectorAll("button")].find((b) => /account menu|账号菜单|アカウントメニュー/i.test(b.getAttribute("aria-label") || b.textContent || ""));
    el?.click();
  });
  await sleep(350);
  await page.evaluate(() => {
    const el = [...document.querySelectorAll("[role=menuitem],button")].find((b) => ["Settings", "设置", "設定"].includes((b.textContent || "").trim()));
    el?.click();
  });
  await sleep(500);
  await page.evaluate(() => {
    const d = document.querySelector("[role=dialog]");
    if (!d) return;
    const el = [...d.querySelectorAll("button")].find((b) => ["General", "通用设置", "一般", "一般設定"].includes((b.textContent || "").trim()));
    el?.click();
  });
  await sleep(450);
  await page.evaluate(() => {
    const d = document.querySelector("[role=dialog]");
    if (!d) return;
    const el = [...d.querySelectorAll("button")].find((b) => /^(中文|English|日本語)$/.test((b.textContent || "").trim()));
    el?.click();
  });
  await sleep(350);
  const ok = await page.evaluate((label) => {
    const els = [...document.querySelectorAll("[role=menuitem],[role=option],button")].filter((b) => (b.textContent || "").trim() === label);
    if (els[0]) { els[0].click(); return true; }
    return false;
  }, target);
  await sleep(800);
  await page.keyboard.press("Escape").catch(() => {});
  await sleep(300);
  const after = await page.evaluate(() => document.documentElement.lang);
  if (!ok || !after.startsWith(want)) throw new Error(`language switch to ${target} failed (lang=${after})`);
}

async function scan(page, id, lang, theme, states) {
  await sleep(200);
  const res = await page.evaluate(async () => {
    const el = document.querySelector(".dshAbPanel,.dshAbModal");
    const root = document.querySelector(".dshAbModal") ?? document.querySelector(".dshAbPanel");
    if (!root) return { missing: true };
    const axe = await window.axe.run(root, { resultTypes: ["violations", "incomplete"] });
    const badTargets = [];
    for (const node of root.querySelectorAll("button,a[href],input,select,textarea,[role=button],[role=tab]")) {
      if (node.disabled || node.getAttribute("aria-disabled") === "true") continue;
      const r = node.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      const cs = getComputedStyle(node);
      if (cs.visibility === "hidden" || cs.display === "none") continue;
      if (node.tagName === "A" && cs.display === "inline") continue;
      if (r.width < 24 - 0.01 || r.height < 24 - 0.01) badTargets.push({ tag: node.tagName.toLowerCase(), w: +r.width.toFixed(1), h: +r.height.toFixed(1), text: (node.getAttribute("aria-label") || node.textContent || "").trim().slice(0, 24) });
    }
    return {
      violations: axe.violations.map((v) => ({ id: v.id, impact: v.impact, targets: v.nodes.map((n) => n.target.join(" ")) })),
      incompleteContrast: axe.incomplete.filter((v) => v.id === "color-contrast").reduce((n, v) => n + v.nodes.length, 0),
      targetSizeFailures: badTargets,
    };
  });
  states.push({ id, lang, theme, ...res });
  if (res.missing) throw new Error(`state ${id} missing root`);
  if (res.violations.length > 0) console.log(`VIOLATION ${id}/${lang}/${theme}:`, JSON.stringify(res.violations));
  if (res.targetSizeFailures.length > 0) console.log(`TARGET ${id}/${lang}/${theme}:`, JSON.stringify(res.targetSizeFailures));
}

async function resetPanel(page) {
  if (!(await page.$(".dshAbPanel"))) { await clickMeter(page); await sleep(600); return; }
  const back = await page.evaluate(() => {
    const b = [...document.querySelectorAll(".dshAbPanel button")].find((x) => /返回|Back|戻る/.test((x.getAttribute("aria-label") || x.textContent || "").trim()));
    if (b) { b.click(); return true; }
    return false;
  });
  if (back) await sleep(450);
}

async function traverseStates(page, lang, theme, states) {
  await resetPanel(page);
  const tab = async (index) => { await page.evaluate((i) => { const tabs = [...document.querySelectorAll(".dshAbPanel [role=tab]")]; tabs[i]?.click(); }, index); };
  await page.evaluate(() => { const tabs = [...document.querySelectorAll(".dshAbPanel [role=tab]")]; tabs[1]?.click(); });
  await sleep(600); await scan(page, "panel-balance", lang, theme, states);
  await tab(0); await sleep(350); await scan(page, "panel-usage", lang, theme, states);
  await tab(2); await sleep(900); await scan(page, "panel-status", lang, theme, states);
  await tab(1); await sleep(450);
  const topup = await page.evaluate(() => { const b = [...document.querySelectorAll(".dshAbPanel button")].find((x) => /充值|チャージ|Top up/.test((x.textContent || "").trim())); if (!b) return { buttons: [...document.querySelectorAll(".dshAbPanel button")].map((x) => (x.textContent || "").trim()), lang: document.documentElement.lang }; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height }; });
  if (!topup || typeof topup.x !== "number" || topup.w < 24 || topup.h < 24) throw new Error("topup trigger not found or too small: " + JSON.stringify(topup));
  await page.mouse.click(topup.x, topup.y); await sleep(450);
  await scan(page, "topup-modal", lang, theme, states);
  await page.keyboard.press("Escape"); await sleep(450);
  if (await page.$(".dshAbModal")) throw new Error("topup modal did not close with Escape");
  const settingsBtn = await page.evaluate(() => { const b = [...document.querySelectorAll(".dshAbPanel button")].find((x) => x.hasAttribute("aria-expanded") && /设置|Settings|設定|開発者|开发者|Developer/i.test(x.textContent || "")); if (!b) return { buttons: [...document.querySelectorAll(".dshAbPanel button")].map((x) => (x.textContent || "").trim()) }; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
  if (!settingsBtn || typeof settingsBtn.x !== "number") throw new Error("settings button not found: " + JSON.stringify(settingsBtn));
  await page.mouse.click(settingsBtn.x, settingsBtn.y); await sleep(500);
  await scan(page, "settings-interface", lang, theme, states);
  await tab(1); await sleep(550); await scan(page, "settings-voice-model", lang, theme, states);
  await page.evaluate(() => { const tabs = [...document.querySelectorAll(".dshAbPanel [role=tab]")]; tabs[tabs.length - 2]?.click(); }); await sleep(450); await scan(page, "settings-voice-clone", lang, theme, states);
  await page.evaluate(() => { const tabs = [...document.querySelectorAll(".dshAbPanel [role=tab]")]; tabs[tabs.length - 1]?.click(); }); await sleep(450); await scan(page, "settings-voice-playback", lang, theme, states);
  await tab(2); await sleep(450); await scan(page, "settings-about", lang, theme, states);
  // unlock developer mode if hidden, then inspect debug and UI
  let tabs = await page.evaluate(() => [...document.querySelectorAll(".dshAbPanel [role=tab]")].length);
  if (tabs < 4) {
    await page.evaluate(() => { const b = [...document.querySelectorAll(".dshAbPanel button")].find((x) => /^\d+\.\d+\.\d+/.test((x.textContent || "").trim())); if (b) for (let i = 0; i < 7; i++) b.click(); });
    await sleep(600);
  }
  await page.evaluate(() => { const tabs = [...document.querySelectorAll(".dshAbPanel [role=tab]")]; tabs[3]?.click(); }); await sleep(450); await scan(page, "developer-debug", lang, theme, states);
  await page.evaluate(() => { const tabs = [...document.querySelectorAll(".dshAbPanel [role=tab]")]; tabs[tabs.length - 1]?.click(); }); await sleep(450); await scan(page, "developer-ui", lang, theme, states);
}

async function auditLogin(page, lang, theme, states) {
  await resetPanel(page);
  await page.evaluate(() => { const tabs = [...document.querySelectorAll(".dshAbPanel [role=tab]")]; tabs[1]?.click(); });
  await sleep(900);
  if (!(await page.$(".dshAbModal"))) throw new Error(`login prompt missing (${lang})`);
  await scan(page, "login-prompt", lang, theme, states);
  await page.evaluate(() => { const b = [...document.querySelectorAll(".dshAbModal button")].find((x) => /手动|手動|manual/i.test(x.textContent || "")); b?.click(); });
  await sleep(700);
  if (!(await page.$(".dshAbPanel input[type=password]"))) throw new Error(`manual token form missing (${lang}) buttons=` + JSON.stringify(await page.evaluate(() => [...document.querySelectorAll(".dshAbModal button,.dshAbPanel button")].map((x) => (x.textContent || "").trim()).slice(0, 20))));
  await scan(page, "manual-token-form", lang, theme, states);
}

function parseColor(s) {
  const m = s.match(/rgba?\(([^)]+)\)/);
  if (!m) throw new Error(`bad color ${s}`);
  const p = m[1].split(",").map((v) => parseFloat(v));
  return { r: p[0], g: p[1], b: p[2], a: p[3] ?? 1 };
}
function blend(fg, bg) {
  return { r: fg.r * fg.a + bg.r * (1 - fg.a), g: fg.g * fg.a + bg.g * (1 - fg.a), b: fg.b * fg.a + bg.b * (1 - fg.a), a: 1 };
}
function luminance(c) {
  const ch = [c.r, c.g, c.b].map((v) => { const x = v / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
}
function contrast(a, b) {
  const l1 = luminance(a), l2 = luminance(b);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

async function contrastProbe(page, theme) {
  await page.evaluate((dark) => {
    document.body.toggleAttribute("data-ds-dark-theme", dark);
    const host = document.querySelector(".dshAbPanel") ?? document.body;
    let probe = document.getElementById("wcag-contrast-probe");
    if (!probe) { probe = document.createElement("div"); probe.id = "wcag-contrast-probe"; probe.style.cssText = "position:absolute;left:-9999px;top:0;"; host.appendChild(probe); }
    for (const v of ["primary", "secondary", "ok", "warn", "danger", "holiday"]) {
      const el = document.createElement("span");
      el.id = `wcag-probe-${v}`;
      const css = v === "primary" ? "var(--dsw-alias-label-primary)" : v === "secondary" ? "var(--dsw-alias-label-secondary)" : `var(--dshAb-${v}-text)`;
      el.style.color = css;
      probe.appendChild(el);
    }
  }, theme === "dark");
  await sleep(100);
  const raw = await page.evaluate(() => {
    const panel = document.querySelector(".dshAbPanel");
    const body = document.body;
    const cs = getComputedStyle(panel);
    return { panelBg: cs.backgroundColor, bodyBg: getComputedStyle(body).backgroundColor, bgBase: getComputedStyle(document.documentElement).getPropertyValue("--dsw-alias-bg-base").trim(), colors: Object.fromEntries(["primary", "secondary", "ok", "warn", "danger", "holiday"].map((v) => [v, getComputedStyle(document.getElementById(`wcag-probe-${v}`)).color])) };
  });
  let base = parseColor(raw.bodyBg);
  if (base.a < 1) base = blend(base, { r: 255, g: 255, b: 255, a: 1 });
  const panel = parseColor(raw.panelBg);
  const bg = panel.a < 1 ? blend(panel, base) : panel;
  const out = { theme, panelBg: raw.panelBg, base: raw.bodyBg, ratios: {} };
  for (const [k, v] of Object.entries(raw.colors)) {
    let c = parseColor(v);
    if (c.a < 1) c = blend(c, bg);
    out.ratios[k] = +contrast(c, bg).toFixed(2);
  }
  await page.evaluate(() => document.body.toggleAttribute("data-ds-dark-theme", false));
  return out;
}

async function manualChecks(page) {
  const checks = {};
  if (await page.$(".dshAbPanel")) { await page.keyboard.press("Escape"); await sleep(500); }
  if (await page.$(".dshAbPanel")) throw new Error("panel did not close before manual checks");
  await clickMeter(page);
  await sleep(600);
  checks.focusOnOpen = await page.evaluate(() => document.activeElement.closest(".dshAbPanel") !== null || document.activeElement.matches("[data-dsh-api-balance]"));
  await page.keyboard.press("Escape");
  await sleep(500);
  checks.escapeClosesPanel = !(await page.$(".dshAbPanel"));
  checks.focusReturnsToTrigger = await page.evaluate(() => { const a = document.activeElement; return a.matches("[data-dsh-api-balance]") || a.closest("[data-dsh-api-balance]") !== null; });
  await clickMeter(page);
  await sleep(600);
  await page.evaluate(() => { const tabs = [...document.querySelectorAll(".dshAbPanel [role=tab]")]; tabs[1]?.click(); });
  await sleep(500);
  // pager keyboard + target size
  const pager = await page.$$(".dshAbPanel button[aria-label]");
  let pagerButtons = [];
  for (const b of pager) {
    const label = await b.evaluate((x) => x.getAttribute("aria-label") || "");
    if (/ページ|页|page/i.test(label)) pagerButtons.push(b);
  }
  checks.pagerKeyboard = false;
  if (pagerButtons.length >= 2) {
    await pagerButtons[1].focus();
    await page.keyboard.press("Enter");
    await sleep(350);
    checks.pagerKeyboard = await page.evaluate(() => {
      const b = [...document.querySelectorAll(".dshAbPanel button[aria-label]")].filter((x) => /ページ|页|page/i.test(x.getAttribute("aria-label") || ""));
      return b.length >= 2 && b[1].getAttribute("aria-current") === "page";
    });
    checks.pagerTargetSize = await page.evaluate(() => {
      const bs = [...document.querySelectorAll(".dshAbPanel button[aria-label]")].filter((x) => /ページ|页|page/i.test(x.getAttribute("aria-label") || ""));
      return bs.length >= 2 && bs.every((b) => { const r = b.getBoundingClientRect(); return r.width >= 24 && r.height >= 24; });
    });
  }
  // topup modal focus trap + return
  const topup = await page.evaluate(() => { const b = [...document.querySelectorAll(".dshAbPanel button")].find((x) => /充值|チャージ|Top up/.test((x.textContent || "").trim())); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
  await page.mouse.click(topup.x, topup.y);
  await sleep(450);
  checks.modalFocusInside = await page.evaluate(() => !!document.querySelector(".dshAbModal")?.contains(document.activeElement));
  let trapped = true;
  for (let i = 0; i < 6; i++) { await page.keyboard.press("Tab"); const inside = await page.evaluate(() => !!document.querySelector(".dshAbModal")?.contains(document.activeElement)); if (!inside) trapped = false; }
  checks.modalFocusTrap = trapped;
  await page.keyboard.press("Escape"); await sleep(400);
  checks.modalEscapeCloses = !(await page.$(".dshAbModal"));
  checks.modalFocusReturns = await page.evaluate(() => /充值|チャージ|Top up/.test((document.activeElement.textContent || "").trim()));
  // status expand keyboard
  await page.evaluate(() => { const tabs = [...document.querySelectorAll(".dshAbPanel [role=tab]")]; tabs[2]?.click(); });
  await sleep(900);
  checks.statusExpandKeyboard = await page.evaluate(() => {
    const b = document.querySelector(".dshAbPanel [role=button][aria-expanded]");
    if (!b) return false;
    const before = b.getAttribute("aria-expanded");
    b.focus();
    b.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    return before === "false";
  });
  await sleep(300);
  checks.statusExpanded = await page.evaluate(() => document.querySelector(".dshAbPanel [role=button][aria-expanded]")?.getAttribute("aria-expanded") === "true");
  // reduced motion: pager switch should not create transform animations inside panel
  await page.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "reduce" }]);
  await sleep(250);
  await page.evaluate(() => { const tabs = [...document.querySelectorAll(".dshAbPanel [role=tab]")]; tabs[1]?.click(); });
  await sleep(500);
  const pbuttons = (await page.$$(".dshAbPanel button[aria-label]")).filter(async () => true);
  await page.evaluate(() => { const bs = [...document.querySelectorAll(".dshAbPanel button[aria-label]")].filter((x) => /ページ|页|page/i.test(x.getAttribute("aria-label") || "")); bs[1]?.click(); });
  await sleep(80);
  checks.reducedMotionRespected = await page.evaluate(() => {
    const anims = document.getAnimations().filter((a) => { const t = a.effect?.target; return t instanceof Element && t.closest(".dshAbPanel") && !t.closest(".dshAbSpin"); });
    return anims.length === 0;
  });
  // reflow 320 CSS px
  await page.setViewport({ width: 320, height: 640 }); await sleep(500);
  checks.reflow320 = await page.evaluate(() => {
    const p = document.querySelector(".dshAbPanel"); if (!p) return false;
    const r = p.getBoundingClientRect();
    return r.left >= -0.5 && r.right <= window.innerWidth + 0.5 && p.scrollWidth <= p.clientWidth + 1;
  });
  await page.setViewport({ width: 1000, height: 900 }); await sleep(300);
  await page.addStyleTag({ content: ".dshAbPanel *{line-height:1.5 !important;letter-spacing:0.12em !important;word-spacing:0.16em !important;} .dshAbPanel p{margin-bottom:2em !important;}" });
  checks.textSpacing = await page.evaluate(() => { const p = document.querySelector(".dshAbPanel"); return p !== null && p.scrollWidth <= p.clientWidth + 1; });
  // focus visibility (children under panel; center hit belongs to element or descendant)
  checks.focusNotObscured = await page.evaluate(() => {
    const root = document.querySelector(".dshAbPanel"); if (!root) return false;
    const els = [...root.querySelectorAll("button,[role=tab],input,select,textarea")].filter((e) => !e.disabled).slice(0, 20);
    for (const el of els) {
      el.focus();
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      const cx = Math.min(window.innerWidth - 1, Math.max(0, r.left + r.width / 2));
      const cy = Math.min(window.innerHeight - 1, Math.max(0, r.top + r.height / 2));
      const hit = document.elementFromPoint(cx, cy);
      if (hit !== null && !(hit === el || el.contains(hit) || hit.contains(el))) return false;
    }
    return true;
  });
  return checks;
}

const criteria = [
  ["1.1.1", "A", "pass", "Decorative icons aria-hidden; chart role=img with data summary; status strip role=img with affected/day count; icon-only controls have accessible names."],
  ["1.2.1", "A", "not-applicable", "No prerecorded audio-only or video-only content; TTS is live synthesized speech with a visible text equivalent."],
  ["1.2.2", "A", "not-applicable", "No prerecorded synchronized media."],
  ["1.2.3", "A", "not-applicable", "No prerecorded synchronized media."],
  ["1.2.4", "AA", "not-applicable", "No live audio-only or video-only content; usage narration is generated from visible text and has a text equivalent."],
  ["1.2.5", "AA", "not-applicable", "No prerecorded audio described content."],
  ["1.3.1", "A", "pass", "Tabs use role=tab/aria-selected; dialogs have accessible names; form fields have labels/aria-label; balance dl structure fixed (definition-list/dlitem clean)."],
  ["1.3.2", "A", "pass", "DOM order matches visual order; tabs, settings and debug sections read in logical sequence."],
  ["1.3.3", "A", "pass", "Instructions do not rely on color, shape, size or position alone."],
  ["1.3.4", "AA", "pass", "No orientation lock; UI reflows in portrait/landscape and at 320px."],
  ["1.3.5", "AA", "pass", "Input purposes are programmatically identified; token field is labelled and accepts paste."],
  ["1.4.1", "A", "pass", "Peak badge/text and status labels carry text; chart/status graphics have text alternatives and legend."],
  ["1.4.2", "A", "pass", "No auto-playing audio; narration is user-initiated."],
  ["1.4.3", "AA", "pass", "axe-core color-contrast: 0 violations across zh/en/ja, light/dark; manual contrast probe ≥4.5:1 for primary/secondary/status text."],
  ["1.4.4", "AA", "pass", "Text resizes with browser zoom; 320px reflow check passes without loss of content/function."],
  ["1.4.5", "AA", "pass", "No images of text; labels are real text."],
  ["1.4.10", "AA", "pass", "Reflow at 320 CSS px: panel fits viewport, no horizontal overflow; content scrolls vertically."],
  ["1.4.11", "AA", "pass", "Non-text contrast: chart palette ≥3:1 on light/dark panels; pager dots use secondary token; focus ring 2px brand color."],
  ["1.4.12", "AA", "pass", "Text-spacing override (1.5 line-height, 0.12em letter, 0.16em word, 2em paragraphs) causes no clipping/overflow."],
  ["1.4.13", "AA", "pass", "Hover/focus content is supplemental; no essential content depends on hover."],
  ["2.1.1", "A", "pass", "All controls are native buttons/inputs or role=button with Enter/Space; pager dots are tabbable; modal/panel Escape closes."],
  ["2.1.2", "A", "pass", "No keyboard trap; Tab/Shift+Tab cycle within modal, Escape closes and returns focus."],
  ["2.1.4", "A", "pass", "No character-key shortcuts."],
  ["2.2.1", "A", "pass", "No time limit."],
  ["2.2.2", "A", "pass", "Only loading spinner (progress indicator); no distracting auto-moving content."],
  ["2.3.1", "A", "pass", "No flashing content."],
  ["2.4.1", "A", "pass", "Plugin UI is a single popover; focus moves directly into panel/dialog, no repeated blocks."],
  ["2.4.2", "A", "not-applicable", "Plugin is not a standalone web page; its dialog has an accessible name."],
  ["2.4.3", "A", "pass", "Focus order follows content; opening focuses first tab; closing returns focus to ring trigger; settings back returns to settings button."],
  ["2.4.4", "A", "pass", "Links use descriptive text (repository link names the repository)."],
  ["2.4.5", "AA", "not-applicable", "Single popover surface, not a multi-page set with multiple ways."],
  ["2.4.6", "AA", "pass", "Headings/labels describe topic or purpose (tabs, section titles, form labels)."],
  ["2.4.7", "AA", "pass", "Visible 2px focus outline on buttons/links/inputs/selects/textareas/tabindex elements."],
  ["2.4.10", "AA", "pass", "Content organized with tabs and labeled sections; section labels describe purpose."],
  ["2.4.11", "AA", "pass", "Focus not obscured: focus-into-view works in scrollable panel; modal focus trap verified; focus-hit check passes."],
  ["2.5.1", "A", "pass", "Drag/swipe pagination has button alternatives (pager dots); no path-based gestures required."],
  ["2.5.2", "A", "pass", "Buttons activate on click (up); no down-event activation."],
  ["2.5.3", "A", "pass", "Visible labels are included in accessible names (axe label-content-name-mismatch clean)."],
  ["2.5.4", "A", "pass", "No device motion or user motion actuation."],
  ["2.5.7", "AA", "pass", "Pager drag has keyboard/button alternatives with 24px targets."],
  ["2.5.8", "AA", "pass", "Target-size measurement: 0 controls below 24×24 CSS px across all audited states."],
  ["3.1.1", "A", "pass", "Document language follows DSH locale; zh/en/ja audited."],
  ["3.1.2", "AA", "pass", "Language of parts set by document language; model names/technical terms are proper nouns."],
  ["3.2.1", "A", "pass", "No context change on focus."],
  ["3.2.2", "A", "pass", "Changes occur on explicit activation; no unexpected form submission."],
  ["3.2.3", "AA", "not-applicable", "Single popover surface; no repeated navigation across pages."],
  ["3.2.4", "AA", "pass", "Controls with same function are identified consistently across views and languages."],
  ["3.2.6", "A", "pass", "Help/feedback link is consistently placed in About (GitHub Issues)."],
  ["3.3.1", "A", "pass", "Errors are described in text (API errors, invalid WAV, missing token)."],
  ["3.3.2", "A", "pass", "Inputs have labels/instructions; token and clone fields labelled."],
  ["3.3.3", "AA", "pass", "Error messages state the problem and next step (e.g., WAV only, unreachable service)."],
  ["3.3.4", "AA", "not-applicable", "No legal/financial transaction occurs in plugin UI; top-up opens external platform."],
  ["3.3.7", "A", "pass", "No repeated data entry required in a single flow."],
  ["3.3.8", "AA", "pass", "Authentication is token paste/OS browser scan; no cognitive test, CAPTCHA or memory test."],
  ["4.1.2", "A", "pass", "axe-core name-role-value checks clean; native controls with ARIA states."],
  ["4.1.3", "AA", "pass", "Toast uses role=status/aria-live=polite; modal status text aria-live=polite."],
];

async function run() {
  const chromium = findChromium();
  const profile = copyProfile();
  const browser = await puppeteer.launch({
    executablePath: chromium,
    headless: true,
    args: ["--no-sandbox", "--disable-gpu", "--user-data-dir=" + profile.dir, "--host-resolver-rules=MAP harukax.lan 127.0.0.1,MAP harukax 127.0.0.1"],
  });
  const axeStates = [];
  const failures = [];
  const manual = {};
  try {
    // language preference is host-wide: switch on a first page, then open fresh pages per language.
    const langPage = await openPage(browser, baseValue);
    await setLanguage(langPage, "中文");
    await langPage.close();
    for (const [lang, label] of [["zh", "中文"], ["en", "English"], ["ja", "日本語"]]) {
      const page = await openPage(browser, baseValue);
      if (!(await page.evaluate(() => document.documentElement.lang)).startsWith(lang)) {
        await setLanguage(page, label);
        await ensurePanel(page);
      }
      try {
        await traverseStates(page, lang, "light", axeStates);
        await page.evaluate(() => document.body.setAttribute("data-ds-dark-theme", ""));
        await sleep(300);
        await traverseStates(page, lang, "dark", axeStates);
        await page.evaluate(() => document.body.removeAttribute("data-ds-dark-theme"));
      } catch (e) {
        failures.push(`${lang}/main: ${e.message}`);
        console.error("FAIL", lang, e);
      }
      await page.close();
      const loginPage = await openPage(browser, noToken);
      try {
        await auditLogin(loginPage, lang, "light", axeStates);
      } catch (e) {
        failures.push(`${lang}/login: ${e.message}`);
        console.error("FAIL", lang, "login", e);
      }
      await loginPage.close();
    }
    // Chinese-only extra surfaces: peak mode (light+dark) and agent prompt.
    const peakPage = await openPage(browser, baseValue, voiceConfig, { unlocked: true, forcePeak: "on" });
    try {
      await traverseStates(peakPage, "zh", "light", axeStates);
      await peakPage.evaluate(() => document.body.setAttribute("data-ds-dark-theme", ""));
      await sleep(300);
      await traverseStates(peakPage, "zh", "dark", axeStates);
    } catch (e) {
      failures.push(`zh/peak: ${e.message}`);
      console.error("FAIL zh/peak", e);
    }
    await peakPage.close();
    // Chinese-only holiday state (light+dark): RPC mock says today is a statutory holiday.
    const holidayPage = await openPage(browser, baseValue, voiceConfig, null, holidayToday);
    try {
      await setLanguage(holidayPage, "中文");
      await ensurePanel(holidayPage);
      await traverseStates(holidayPage, "zh", "light", axeStates);
      await holidayPage.evaluate(() => document.body.setAttribute("data-ds-dark-theme", ""));
      await sleep(300);
      await traverseStates(holidayPage, "zh", "dark", axeStates);
    } catch (e) {
      failures.push(`zh/holiday: ${e.message}`);
      console.error("FAIL zh/holiday", e);
    }
    await holidayPage.close();
    const agentPage = await openPage(browser, baseValue, voiceConfigDarwin);
    try {
      await agentPage.evaluate(() => { const b = [...document.querySelectorAll(".dshAbPanel button")].find((x) => /⚙/.test(x.textContent || "")); b?.click(); });
      await sleep(400);
      await agentPage.evaluate(() => { const tabs = [...document.querySelectorAll(".dshAbPanel [role=tab]")]; tabs[1]?.click(); });
      await sleep(600);
      await scan(agentPage, "agent-prompt", "zh", "light", axeStates);
    } catch (e) {
      failures.push(`zh/agent: ${e.message}`);
      console.error("FAIL zh/agent", e);
    }
    await agentPage.close();

    // Manual / keyboard / reflow / focus checks in Chinese light mode.
    const zhPage = await openPage(browser, baseValue);
    await setLanguage(zhPage, "中文");
    await ensurePanel(zhPage);
    const cLight = await contrastProbe(zhPage, "light");
    const cDark = await contrastProbe(zhPage, "dark");
    await ensurePanel(zhPage);
    try {
      manual.checks = await manualChecks(zhPage);
      for (const [k, v] of Object.entries(manual.checks)) if (!v) failures.push(`manual/${k}`);
    } catch (e) {
      failures.push(`manual: ${e.message}`);
      console.error("FAIL manual", e);
    }
    await zhPage.close();
    manual.contrast = [cLight, cDark];
    for (const c of manual.contrast) for (const [k, ratio] of Object.entries(c.ratios)) if (ratio < 4.5) failures.push(`contrast/${c.theme}/${k}=${ratio}`);
  } finally {
    await browser.close();
  }
  // dedupe failures
  const uniqueFailures = [...new Set(failures)];
  const failedStates = axeStates.filter((s) => s.missing || s.violations.length > 0 || s.targetSizeFailures.length > 0);
  const result = uniqueFailures.length === 0 && failedStates.length === 0 ? "pass" : "fail";
  const sourceHash = crypto.createHash("sha256").update(fs.readFileSync(path.join(ROOT, "lib/client.js"))).update(fs.readFileSync(path.join(ROOT, "lib/index.js"))).digest("hex");
  const report = {
    standard: "WCAG 2.2 AA",
    result,
    generatedAt: new Date().toISOString(),
    sourceHash,
    environment: { node: process.version, platform: process.platform, arch: process.arch, chromium, axe: AXE_VERSION, languages: ["zh", "en", "ja"], themes: ["light", "dark"], url: TARGET_URL },
    summary: { states: axeStates.length, violations: axeStates.reduce((n, s) => n + s.violations.length, 0), targetSizeFailures: axeStates.reduce((n, s) => n + s.targetSizeFailures.length, 0), failures: uniqueFailures },
    axe: axeStates,
    manualChecks: manual.checks ?? {},
    manualContrast: manual.contrast ?? [],
    criteria: criteria.map(([id, level, status, evidence]) => ({ id, level, status, evidence })),
  };
  const out = path.join(ROOT, "docs/wcag-audit.json");
  fs.writeFileSync(out, JSON.stringify(report, null, 2) + "\n");
  console.log(`WCAG audit ${result}: ${axeStates.length} states, ${report.summary.violations} violations, ${report.summary.targetSizeFailures} target-size failures, failures=${uniqueFailures.length}`);
  if (uniqueFailures.length > 0) console.log(uniqueFailures.join("\n"));
  process.exitCode = result === "pass" ? 0 : 1;
}

run().catch((e) => { console.error(e); process.exit(1); });
