/**
 * holidays.js —— 中国法定节假日数据（数据源：NateScarlet/holiday-cn）。
 *
 * ## 为什么有它
 *
 * DeepSeek 官方定价页写明：「北京时间周一至周五（不含中国法定节假日）
 * 9:00–12:00、14:00–18:00 为高峰时段；其余时段，包括周末及中国法定
 * 节假日全天均为空闲时段」。所以峰谷判定里缺的那一问是「今天是不是
 * 中国法定节假日」。
 *
 * ## 数据从哪来
 *
 * NateScarlet/holiday-cn（MIT）：它的 CI 每天抓国务院公告（gov.cn），
 * 每年一个 JSON（按**公告年**分文件）：
 *
 *     https://raw.githubusercontent.com/NateScarlet/holiday-cn/master/<year>.json
 *
 * 结构 `{ year, papers: [ gov.cn URL ], days: [ { name, date, isOffDay } ] }`。
 * `isOffDay` 同时列出放假（true）与调休上班（false）。按官方定价的写法，
 * 周末（含调休上班的周末）本来就算低谷，所以判断只需要 isOffDay === true。
 *
 * 本模块只做**解析 / 合并 / 北京日期判定**（纯函数，便于单测）；抓取、
 * 缓存与降级在 lib/index.js 的 apply 里（那里有 DSH_HOME 与 fetch）。
 *
 * @module holidays
 */

/** 数据源署名（关于页与文档都引用这一份，别在各处手写不同 URL）。 */
export const HOLIDAY_SOURCE = {
  repo: "NateScarlet/holiday-cn",
  url: "https://github.com/NateScarlet/holiday-cn",
  license: "MIT",
  rawBase: "https://raw.githubusercontent.com/NateScarlet/holiday-cn/master",
};

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** 北京时间的日期键 `YYYY-MM-DD`（UTC+8，无夏令时）。 */
export function beijingDateKey(now = new Date()) {
  const ms = now instanceof Date ? now.getTime() : Number(now);
  return new Date(ms + 480 * 60_000).toISOString().slice(0, 10);
}

/** 北京时间所在年份。 */
export function beijingYear(now = new Date()) {
  return Number(beijingDateKey(now).slice(0, 4));
}

/**
 * 解析一份年度 holiday-cn JSON。
 * 形状不对就抛错——**不猜**：猜错的日子会让一整天的峰谷判定都错。
 */
export function parseHolidayYear(json, expectedYear) {
  const data = typeof json === "string" ? JSON.parse(json) : json;
  if (data === null || typeof data !== "object") throw new Error("holiday-cn: 顶层不是对象");
  if (!Array.isArray(data.days)) throw new Error("holiday-cn: days 不是数组");
  const year = Number.isInteger(data.year) ? data.year : Number(expectedYear);
  const days = [];
  for (const raw of data.days) {
    if (raw === null || typeof raw !== "object") continue;
    const date = typeof raw.date === "string" ? raw.date.trim() : "";
    if (!DATE_RE.test(date)) throw new Error(`holiday-cn: 非法日期 ${JSON.stringify(raw.date)}`);
    const name = typeof raw.name === "string" ? raw.name.trim() : "";
    if (typeof raw.isOffDay !== "boolean") throw new Error(`holiday-cn: ${date} 的 isOffDay 不是布尔值`);
    days.push({ date, name, isOffDay: raw.isOffDay });
  }
  const papers = Array.isArray(data.papers)
    ? data.papers.filter((u) => typeof u === "string" && u !== "")
    : [];
  return { year, days, papers };
}

/**
 * 合并多个年度文档 → 按日期升序的天列表 + 去重后的公告链接。
 * 同一天的多个条目合并 name（数据里一天通常只有一个 name，但不假设）；
 * isOffDay 任一为 true 即 true（放假优先级高于调休上班）。
 */
export function mergeHolidayYears(yearDocs) {
  const map = new Map();
  const papers = [];
  for (const doc of yearDocs) {
    for (const url of doc.papers ?? []) if (!papers.includes(url)) papers.push(url);
    for (const d of doc.days ?? []) {
      const cur = map.get(d.date) ?? { date: d.date, names: [], isOffDay: false };
      cur.isOffDay = cur.isOffDay || d.isOffDay === true;
      if (d.name !== "" && !cur.names.includes(d.name)) cur.names.push(d.name);
      map.set(d.date, cur);
    }
  }
  const days = [...map.values()].sort((a, b) => a.date.localeCompare(b.date));
  return { days, papers };
}

/** 把天列表索引成 `{ [date]: { names, isOffDay } }`（判断用，O(1)）。 */
export function indexHolidayDays(days) {
  const index = Object.create(null);
  for (const d of days ?? []) {
    if (typeof d?.date !== "string") continue;
    index[d.date] = {
      names: Array.isArray(d.names) ? d.names : d.name ? [d.name] : [],
      isOffDay: d.isOffDay === true,
    };
  }
  return index;
}

/**
 * 给定北京日期键，返回当天的节假日信息；不是放假日（或没有数据）返回 null。
 * 注意：只有 `isOffDay === true` 的日期算「法定节假日」——调休上班的周六
 * 在官方规则里仍是周末，本来就是低谷。
 */
export function holidayOn(dateKey, index) {
  const hit = index?.[dateKey];
  if (!hit || hit.isOffDay !== true) return null;
  return { date: dateKey, names: hit.names ?? [] };
}

/**
 * 计费状态：`"peak"`（高峰）/ `"holiday"`（法定节假日，全天低谷）/
 * `"offpeak"`（普通低谷）。顺序很重要：**先判节假日**，再判工作日时段。
 */
export function billingStateAt(now, index) {
  const ms = now instanceof Date ? now.getTime() : Number(now);
  const dateKey = beijingDateKey(ms);
  const holiday = holidayOn(dateKey, index);
  if (holiday !== null) return { state: "holiday", date: dateKey, names: holiday.names };
  const beijing = new Date(ms + 480 * 60_000);
  const day = beijing.getUTCDay();
  if (day === 0 || day === 6) return { state: "offpeak", date: dateKey, names: [] };
  const minutes = beijing.getUTCHours() * 60 + beijing.getUTCMinutes();
  const peak = (minutes >= 540 && minutes < 720) || (minutes >= 840 && minutes < 1080);
  return { state: peak ? "peak" : "offpeak", date: dateKey, names: [] };
}
