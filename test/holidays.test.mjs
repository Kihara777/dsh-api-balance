import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  HOLIDAY_SOURCE,
  beijingDateKey,
  beijingYear,
  parseHolidayYear,
  mergeHolidayYears,
  indexHolidayDays,
  holidayOn,
  billingStateAt,
} from '../lib/holidays.js'

const SAMPLE_2027 = {
  year: 2027,
  papers: ['https://www.gov.cn/zhengce/zhengceku/202611/content_7085102.htm'],
  days: [
    { name: '春节', date: '2027-02-05', isOffDay: true },
    { name: '春节', date: '2027-02-10', isOffDay: true },
    { name: '春节', date: '2027-01-31', isOffDay: false },
    { name: '国庆节', date: '2027-10-01', isOffDay: true },
  ],
}

const index = indexHolidayDays(mergeHolidayYears([parseHolidayYear(SAMPLE_2027)]).days)

test('北京日期键与年份按 UTC+8 换算（跨日边界）', () => {
  assert.equal(beijingDateKey(new Date('2026-12-31T15:59:59Z')), '2026-12-31')
  assert.equal(beijingDateKey(new Date('2026-12-31T16:00:00Z')), '2027-01-01')
  assert.equal(beijingYear(new Date('2026-12-31T16:00:00Z')), 2027)
})

test('parseHolidayYear 解析 holiday-cn 形状并保留公告链接', () => {
  const doc = parseHolidayYear(SAMPLE_2027, 2027)
  assert.equal(doc.year, 2027)
  assert.equal(doc.days.length, 4)
  assert.deepEqual(doc.papers, SAMPLE_2027.papers)
  assert.equal(HOLIDAY_SOURCE.repo, 'NateScarlet/holiday-cn')
  assert.match(HOLIDAY_SOURCE.rawBase, /NateScarlet\/holiday-cn\/master$/)
})

test('parseHolidayYear 对坏数据抛错（不猜）', () => {
  assert.throws(() => parseHolidayYear({ year: 2027, days: 'nope' }, 2027))
  assert.throws(() => parseHolidayYear({ year: 2027, days: [{ name: 'x', date: '2027-1-1', isOffDay: true }] }, 2027))
  assert.throws(() => parseHolidayYear({ year: 2027, days: [{ name: 'x', date: '2027-01-01', isOffDay: 'yes' }] }, 2027))
})

test('mergeHolidayYears 合并多年度、去重节日名、按日期排序', () => {
  const other = parseHolidayYear(
    { year: 2026, papers: ['https://www.gov.cn/2026'], days: [{ name: '元旦', date: '2026-01-01', isOffDay: true }] },
    2026,
  )
  const merged = mergeHolidayYears([parseHolidayYear(SAMPLE_2027), other])
  assert.equal(merged.days[0].date, '2026-01-01')
  assert.equal(merged.papers.length, 2)
  const dup = mergeHolidayYears([
    parseHolidayYear({ year: 2027, days: [{ name: '春节', date: '2027-02-05', isOffDay: true }] }, 2027),
    parseHolidayYear({ year: 2027, days: [{ name: '春节', date: '2027-02-05', isOffDay: true }] }, 2027),
  ])
  assert.equal(dup.days.length, 1)
  assert.deepEqual(dup.days[0].names, ['春节'])
})

test('holidayOn 只认 isOffDay === true（调休上班的周末不算节假日）', () => {
  assert.deepEqual(holidayOn('2027-02-05', index), { date: '2027-02-05', names: ['春节'] })
  assert.equal(holidayOn('2027-01-31', index), null)
  assert.equal(holidayOn('2027-03-01', index), null)
  assert.equal(holidayOn('2027-02-05', null), null)
})

test('billingStateAt：节假日优先于工作日峰时（全天低谷）', () => {
  // 2027-02-05 是周五，北京时间 10:30 本应高峰
  const fridayPeak = new Date('2027-02-05T02:30:00Z')
  assert.deepEqual(billingStateAt(fridayPeak, index), {
    state: 'holiday',
    date: '2027-02-05',
    names: ['春节'],
  })
  // 普通工作日同一时刻 → 高峰
  assert.equal(billingStateAt(new Date('2027-02-16T02:30:00Z'), index).state, 'peak')
  // 工作日午休（12:30）→ 低谷
  assert.equal(billingStateAt(new Date('2027-02-16T04:30:00Z'), index).state, 'offpeak')
  // 无数据时退回普通峰谷（节假日那天当普通周五：10:30 为高峰）
  assert.equal(billingStateAt(fridayPeak, null).state, 'peak')
})

test('billingStateAt：周末低谷，边界时刻正确', () => {
  // 2027-10-01 周五 10:30（国庆假期内 → 节假日）
  assert.equal(billingStateAt(new Date('2027-10-01T02:30:00Z'), index).state, 'holiday')
  // 2027-02-13 周六 10:30（无节假日数据的周末）
  assert.equal(billingStateAt(new Date('2027-02-13T02:30:00Z'), null).state, 'offpeak')
  // 09:00 整属于高峰，08:59 不属于
  assert.equal(billingStateAt(new Date('2027-02-16T01:00:00Z'), null).state, 'peak')
  assert.equal(billingStateAt(new Date('2027-02-16T00:59:00Z'), null).state, 'offpeak')
  // 18:00 整已退出高峰
  assert.equal(billingStateAt(new Date('2027-02-16T10:00:00Z'), null).state, 'offpeak')
})

test('客户端实现与 host 端规则一致（源码级）：holiday 优先、三态、语音与关于页接线', () => {
  const client = readFileSync(new URL('../lib/client.js', import.meta.url), 'utf8')
  const server = readFileSync(new URL('../lib/index.js', import.meta.url), 'utf8')
  assert.ok(client.includes('function billingState(now = new Date())'))
  assert.ok(client.includes('if (names !== undefined) return { state: "holiday", names };'))
  assert.ok(client.includes('return billingState(now).state === "peak";'))
  assert.ok(client.includes('function isHolidayPricing('))
  assert.ok(client.includes('chart.holidayBadge'))
  assert.ok(client.includes('speech.holidayHint'))
  assert.ok(client.includes('about.holidaySource'))
  assert.ok(client.includes('NateScarlet/holiday-cn'))
  assert.ok(server.includes('/api/api-balance/holidays'))
  assert.ok(server.includes('api-balance/holidays'))
  assert.ok(server.includes('api-balance-holidays.json'))
})
