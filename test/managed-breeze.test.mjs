import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, chmodSync, rmSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createBreezeRuntime } from '../lib/breeze-runtime.js'

const client = readFileSync(new URL('../lib/client.js', import.meta.url), 'utf8')
const server = readFileSync(new URL('../lib/index.js', import.meta.url), 'utf8')

test('托管 Breeze：平台/模式门槛正确', () => {
  const root = mkdtempSync(join(tmpdir(), 'breeze-support-'))
  try {
    const mk = (opts) => createBreezeRuntime({
      dataDir: join(root, 'data'), dshHome: join(root, 'dsh'), checkEnvironment: false, ...opts,
    })
    const aarch64 = mk({ platform: 'linux', arch: 'arm64', nixos: false })
    assert.equal(aarch64.supportInfo().supported, false)
    assert.equal(aarch64.supportInfo().reason, 'platform')
    const nixos = mk({ platform: 'linux', arch: 'x64', nixos: true, binaryOverride: '' })
    assert.equal(nixos.supportInfo().supported, false)
    assert.equal(nixos.supportInfo().reason, 'nixos')
    const nixosOverride = mk({ platform: 'linux', arch: 'x64', nixos: true, binaryOverride: '/bin/true' })
    assert.equal(nixosOverride.supportInfo().supported, true)
    const linux = mk({ platform: 'linux', arch: 'x64', nixos: false })
    assert.equal(linux.supportInfo().supported, true)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('托管 Breeze：子进程启动→健康→backend 日志→重启→停用（假 server）', async () => {
  const root = mkdtempSync(join(tmpdir(), 'breeze-life-'))
  const fake = join(root, 'fake-breeze-server')
  writeFileSync(fake, `#!${process.execPath}\n` + `
const http = require('node:http');
const args = process.argv.slice(2);
const port = Number(args[args.indexOf('--port') + 1]);
console.log('backend: VulkanTest0');
http.createServer((req, res) => {
  if (req.url === '/health') {
    res.setHeader('content-type', 'application/json');
    res.end(JSON.stringify({ status: 'ok', sample_rate: 24000 }));
    return;
  }
  res.statusCode = 404;
  res.end('no');
}).listen(port, '127.0.0.1');
`)
  chmodSync(fake, 0o755)
  const dshHome = join(root, 'dsh')
  mkdirSync(dshHome, { recursive: true })
  const manager = createBreezeRuntime({
    dataDir: join(root, 'data'),
    dshHome,
    binaryOverride: fake,
    modelPathFor: () => fake,
    checkEnvironment: false,
    autoRestart: false,
    healthTimeoutMs: 5000,
    platform: 'linux',
    arch: 'x64',
    nixos: false,
  })
  try {
    manager.writeConfig({ enabled: true, model: 'default', port: 18605 })
    assert.equal(manager.status().state, 'stopped')
    await manager.start()
    assert.equal(manager.status().state, 'running')
    assert.equal(manager.status().lastBackend, 'VulkanTest0')
    assert.ok(manager.status().pid > 1, '启动后应有子进程 pid')
    const firstPid = manager.status().pid
    const endpoint = manager.endpoint()
    const health = await fetch(`${endpoint}/health`)
    assert.equal(health.status, 200)
    assert.equal((await health.json()).sample_rate, 24000)
    assert.ok(health.url.startsWith('http://127.0.0.1:'), '必须只绑定 loopback')

    await manager.restart()
    assert.equal(manager.status().state, 'running')
    assert.notEqual(manager.status().pid, firstPid, '重启必须换新进程')

    await manager.stop({ disable: true })
    assert.equal(manager.status().state, 'stopped')
    assert.equal(manager.readConfig().enabled, false)
    assert.equal(manager.status().pid, null)
    await assert.rejects(fetch(`${endpoint}/health`), '停用后端口应关闭')
  } finally {
    try { await manager.dispose() } catch { /* already stopped */ }
    rmSync(root, { recursive: true, force: true })
  }
})

test('托管 Breeze：服务端动作、voice design、客户端文案与无同步 journal 齐备', () => {
  assert.ok(server.includes('createBreezeRuntime'))
  assert.ok(server.includes('managedAction'))
  assert.ok(server.includes('acceptLicense'))
  assert.ok(server.includes('installManagedBreeze'))
  assert.ok(server.includes('switchManagedModelAction'))
  assert.ok(server.includes('voiceId !== "" ? { voice: voiceId } : {}'), '没有 saved voice 时应省略 voice 走 voice design')
  assert.ok(server.includes('DSH_VOICE_INSTRUCTION'))
  assert.ok(!server.includes('execFileSync('), '语音状态不应再有同步 journalctl 阻塞')
  assert.ok(client.includes('voice.managedTitle'))
  assert.ok(client.includes('voice.managedInstallBtn'))
  assert.ok(client.includes('voice.managedRestartBtn'))
  assert.ok(client.includes('postManaged("install")') || client.includes('postManaged(action)'))
  assert.ok(client.includes('managedAction: action'))
  assert.ok(!client.includes('utter.lang = "zh-CN";'), '浏览器回落语言不应硬编码')
  assert.ok(client.includes('speech.breezeUnreachableHint'), 'Breeze 不可达时应提示安装或浏览器回落')
  assert.ok(client.includes('code === "breeze-unreachable"'))
})

test('托管 Breeze：无法执行的运行时应快速失败，而不是等健康超时', async () => {
  const root = mkdtempSync(join(tmpdir(), 'breeze-badbin-'))
  const bad = join(root, 'bad-breeze-server')
  writeFileSync(bad, 'not executable\n', { mode: 0o644 })
  const dshHome = join(root, 'dsh')
  mkdirSync(dshHome, { recursive: true })
  const manager = createBreezeRuntime({
    dataDir: join(root, 'data'),
    dshHome,
    binaryOverride: bad,
    modelPathFor: () => bad,
    checkEnvironment: false,
    autoRestart: false,
    healthTimeoutMs: 5000,
    platform: 'linux',
    arch: 'x64',
    nixos: false,
  })
  try {
    manager.writeConfig({ enabled: true, model: 'default', port: 18606 })
    const started = Date.now()
    await assert.rejects(manager.start(), (error) => error.code === 'managedStartFailed')
    assert.ok(Date.now() - started < 2000, '启动失败应立即上报，不应等 5 秒健康超时')
    assert.equal(manager.status().state, 'error')
    assert.equal(manager.status().errorCode, 'managedStartFailed')
  } finally {
    try { await manager.stop({ disable: false }) } catch { /* ignore */ }
    rmSync(root, { recursive: true, force: true })
  }
})
