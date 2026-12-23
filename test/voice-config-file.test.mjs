import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import vm from 'node:vm'

const server = readFileSync(new URL('../lib/index.js', import.meta.url), 'utf8')
const client = readFileSync(new URL('../lib/client.js', import.meta.url), 'utf8')

function extractBlock(startAnchor, endAnchor) {
  const start = server.indexOf(startAnchor)
  const end = server.indexOf(endAnchor, start)
  assert.ok(start >= 0 && end > start, `找不到源码块 ${startAnchor}`)
  return server.slice(start, end)
}

test('配置文件读取：路径覆盖、voice 字段、source 标记与非法 JSON', () => {
  const root = mkdtempSync(join(tmpdir(), 'dsh-voice-config-'))
  try {
    const functions = extractBlock('function apiBalanceConfigPath()', 'function voiceConfigFileExternal(')
    const make = (env) => {
      const context = vm.createContext({
        process: { env },
        homedir: () => join(root, 'home'),
        join,
        existsSync: (p) => {
          try { readFileSync(p); return true } catch { return false }
        },
        readFileSync: (p) => readFileSync(p, 'utf8'),
      })
      return vm.runInContext(`${functions}; ({ apiBalanceConfigPath, readPluginConfig })`, context)
    }
    const configPath = join(root, 'custom.json')
    const api = make({ DSH_API_BALANCE_CONFIG: configPath, XDG_CONFIG_HOME: join(root, 'xdg') })
    assert.equal(api.apiBalanceConfigPath(), configPath)
    let cfg = api.readPluginConfig()
    assert.equal(cfg.exists, false)
    assert.equal(cfg.error, null)
    assert.equal(cfg.source, '')
    writeFileSync(configPath, JSON.stringify({
      source: 'nixos',
      devMode: false,
      voice: { endpoint: 'http://127.0.0.1:8605', id: 'my-voice', instruction: 'calm', service: 'breeze-tts', defaultModel: '/m/q8.gguf', modelDirs: '/m', modelState: '/m/sel' },
    }))
    cfg = api.readPluginConfig()
    assert.equal(cfg.exists, true)
    assert.equal(cfg.source, 'nixos')
    assert.equal(cfg.devMode, false)
    assert.equal(cfg.voice.endpoint, 'http://127.0.0.1:8605')
    assert.equal(cfg.voice.id, 'my-voice')
    assert.equal(cfg.voice.instruction, 'calm')
    assert.equal(cfg.voice.defaultModel, '/m/q8.gguf')
    writeFileSync(configPath, '{not json')
    cfg = api.readPluginConfig()
    assert.equal(cfg.exists, true)
    assert.ok(cfg.error)
    assert.equal(cfg.voice.endpoint, '')
    assert.equal(cfg.devMode, null)
    const xdg = make({ XDG_CONFIG_HOME: join(root, 'xdg') })
    assert.equal(xdg.apiBalanceConfigPath(), join(root, 'xdg', 'dsh-api-balance', 'config.json'))
    const home = make({})
    assert.equal(home.apiBalanceConfigPath(), join(root, 'home', '.config', 'dsh-api-balance', 'config.json'))
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('兼容设计静态约束：配置文件、env 优先、外部隐藏模型配置、智能体提示词', () => {
  assert.ok(server.includes('DSH_API_BALANCE_CONFIG'))
  assert.ok(server.includes('config.source === "nixos"'))
  assert.ok(server.includes('voiceConfigFileExternal'))
  assert.ok(server.includes('runtime.config') || server.includes('config: {\n        path: pluginConfig.path'))
  assert.ok(server.includes('declarative: pluginConfig.source === "nixos"'))
  assert.ok(server.includes('voiceInstruction()'))
  assert.ok(client.includes('showAgentPrompt'))
  assert.ok(client.includes('voice.agentPromptText'))
  assert.ok(client.includes('voice.agentPromptCopy'))
  assert.ok(client.includes('voice.agentPromptCopyFailed'))
	// 2026-12-23：提示词不再按 NixOS / 平台排除（NixKits 只生成同一份配置，非 NixOS 同样友好）。
	const promptStart = client.indexOf('const showAgentPrompt =')
	const promptBlock = client.slice(promptStart, client.indexOf(';', promptStart) + 1)
	assert.ok(promptBlock.includes('managedInfo !== null') && promptBlock.includes('declarative !== true'))
	assert.ok(!promptBlock.includes('nixos'))
  assert.ok(client.includes('showModelControls'), '外部模式应隐藏模型切换控件')
})
