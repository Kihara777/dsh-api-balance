import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const server = readFileSync(new URL('../lib/index.js', import.meta.url), 'utf8')
const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))
const client = readFileSync(new URL('../lib/client.js', import.meta.url), 'utf8')

test('开发者模式：About 标签、版本号 7 连击与配置强制禁用', () => {
  for (const needle of [
    'DEV_STORE_KEY = "dsh-api-balance-developer"',
    'function devOptionsActive',
    'function AboutSettingsContent',
    'function DeveloperSettingsContent',
    'if (count < 7)',
    'tapsRef.current += 1',
    'about.devTapProgress',
    'about.devDisabled',
    'settings.openDev',
    '开发者模式',
  ]) assert.ok(client.includes(needle), `缺少 ${needle}`)
  assert.ok(client.includes('settings.openDev'))
  assert.ok(client.includes('const settingsLabel = hasActiveDevOptions ? t("settings.openDev") : t("settings.open");'))
  assert.ok(server.includes('DEBUG_STATUS_ROUTE'))
  assert.ok(server.includes('function devModeForceDisabled()'))
  assert.ok(server.includes('devMode: raw.devMode === false'))
  assert.ok(server.includes('forcedDisabled: devModeForceDisabled()'))
})

test('开发者菜单：语音排查迁移 + 界面调试覆盖 + 脱敏登录状态', () => {
  for (const needle of [
    '["model", "voice", "speech"].map',
    'dev.tabDebug',
    'dev.tabUi',
    'dev.forcePeakLabel',
    'dev.balanceState',
    'dev.usageState',
    'dev.forcedInvalid',
    'dev.showUiDebug',
    'dev.loginScan',
    'showUiDebug: devCfg.showUiDebug === true',
    'dev.forcedInvalid',
    'debugWindow',
    'debugUsage',
    'displayBalanceState',
    'displayBalance',
    'peakView',
  ]) assert.ok(client.includes(needle), `缺少 ${needle}`)
  assert.ok(!client.includes('["model", "voice", "speech", "debug"].map'))
  assert.ok(server.includes('scanBrowserTokensDetailed'))
  assert.ok(server.includes('maxChecks'))
  assert.ok(server.includes('tokenPresent: readTokenFile() !== null'))
  assert.ok(!server.includes('token: readTokenFile()'), '调试端点不得回传令牌值')
})

test('作者为狐莉和小爪，关于页包含无障碍声明', () => {
  assert.equal(pkg.author, '狐莉和小爪')
  assert.ok(server.includes('author: typeof pkg.author === "string" ? pkg.author : "狐莉和小爪"'))
  assert.ok(client.includes('info.author ?? "狐莉和小爪"'))
  assert.ok(client.includes('about.accessibility'))
  assert.ok(client.includes('about.accessibilityTitle'))
  assert.ok(!client.includes('info.author ?? "Kihara777"'))
})

test('配置/声明式可强制禁用开发者模式（schema 与 NixKits 文档）', () => {
  assert.ok(client.includes('about.devForcedDisabled'))
  assert.ok(server.includes('function devModeForceDisabled'))
  assert.ok(server.includes('DSH_API_BALANCE_DEV_MODE'))
  assert.ok(server.includes('devMode: null'))
  assert.ok(server.includes('forcedDisabled: devModeForceDisabled()'))
})
