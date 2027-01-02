import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'

const client = readFileSync(new URL('../lib/client.js', import.meta.url), 'utf8')

function extractConst(name) {
  const start = client.indexOf(`const ${name} = {`)
  assert.ok(start >= 0, `找不到 ${name}`)
  const open = client.indexOf('{', start)
  let depth = 0
  let quote = null
  let escaped = false
  let end = open
  for (let i = open; i < client.length; i += 1) {
    const ch = client[i]
    if (quote !== null) {
      if (escaped) escaped = false
      else if (ch === '\\') escaped = true
      else if (ch === quote) quote = null
      continue
    }
    if (ch === '"' || ch === "'" || ch === '`') { quote = ch; continue }
    if (ch === '{') depth += 1
    else if (ch === '}') {
      depth -= 1
      if (depth === 0) { end = i + 1; break }
    }
  }
  return vm.runInNewContext(`(${client.slice(open, end)})`)
}

const themes = extractConst('HOLIDAY_THEMES')
const TOKENS = ['accent', 'text', 'bg', 'border', 'track', 'surface', 'hover', 'onAccent', 'chart1', 'chart8']

const luminance = (hex) => {
  const n = Number.parseInt(hex.slice(1), 16)
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255]
    .map((v) => v / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
  return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2]
}
const contrast = (a, b) => {
  const x = luminance(a)
  const y = luminance(b)
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
}
const hue = (hex) => {
  const n = Number.parseInt(hex.slice(1), 16)
  const r = ((n >> 16) & 255) / 255
  const g = ((n >> 8) & 255) / 255
  const b = (n & 255) / 255
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  if (max === min) return 0
  let h = max === r ? ((g - b) / (max - min)) % 6 : max === g ? (b - r) / (max - min) + 2 : (r - g) / (max - min) + 4
  h *= 60
  return h < 0 ? h + 360 : h
}

test('节日主题：7 个节日 + fallback，浅/深各一套、token 齐全', () => {
  const ids = Object.keys(themes).sort()
  assert.deepEqual(ids, ['dragon-boat', 'holiday-default', 'labour-day', 'mid-autumn', 'national-day', 'new-year', 'qingming', 'spring-festival'])
  for (const id of ids) {
    for (const mode of ['light', 'dark']) {
      const t = themes[id][mode]
      assert.ok(t, `${id}/${mode} 缺失`)
      for (const token of TOKENS) {
        assert.match(t[token], /^#[0-9A-F]{6}$/i, `${id}/${mode}.${token} 不是 hex`)
      }
    }
  }
})

test('节日主题对比度：文字 ≥4.5:1、图形 ≥3:1', () => {
  for (const [id, theme] of Object.entries(themes)) {
    for (const mode of ['light', 'dark']) {
      const t = theme[mode]
      const req = [
        ['text/surface', contrast(t.text, t.surface), 4.5],
        ['text/bg', contrast(t.text, t.bg), 4.5],
        ['onAccent/accent', contrast(t.onAccent, t.accent), 4.5],
        ['accent/surface', contrast(t.accent, t.surface), 3],
        ['track/surface', contrast(t.track, t.surface), 3],
        ['chart1/surface', contrast(t.chart1, t.surface), 3],
      ]
      for (const [name, ratio, min] of req) {
        assert.ok(ratio >= min, `${id}/${mode} ${name} = ${ratio.toFixed(2)} < ${min}`)
      }
    }
  }
})

test('春节用金、国庆用紫，不落入高峰红区（350°–15°）', () => {
  for (const id of ['spring-festival', 'national-day']) {
    for (const mode of ['light', 'dark']) {
      const h = hue(themes[id][mode].accent)
      assert.ok(!(h >= 350 || h <= 15), `${id}/${mode} accent 色相 ${h.toFixed(0)}° 落在高峰红区`)
    }
  }
})

test('主题选择与 CSS 接线：优先级、属性挂载、生成函数', () => {
  assert.ok(client.includes('function holidayThemeOf(names)'))
  assert.ok(client.includes('const HOLIDAY_THEME_PRIORITY = ["春节", "国庆节", "中秋节", "端午节", "清明节", "劳动节", "元旦"];'))
  assert.ok(client.includes('function holidayThemeCss()'))
  assert.ok(client.includes('"data-holiday-theme": holidayTheme ?? void 0,'))
  assert.ok(client.includes('holidayTheme ?? void 0'))
  assert.ok(client.includes('function holidayChartScale('))
  assert.ok(client.includes('--dshAb-holiday-surface'))
  assert.ok(client.includes('--dshAb-holiday-border-soft'))
  // 面板根与用量环两处属性挂载
  assert.equal(client.split('"data-holiday-theme": holidayTheme ?? void 0,').length - 1, 2)
})
