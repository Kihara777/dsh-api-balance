import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const client = readFileSync(new URL('../lib/client.js', import.meta.url), 'utf8')
const server = readFileSync(new URL('../lib/index.js', import.meta.url), 'utf8')

test('Breeze 模型/克隆音色端点齐备且不再截断 2000 字', () => {
  assert.ok(server.includes('const VOICE_CONFIG_ROUTE = "/api/api-balance/voice-config"'))
  assert.ok(server.includes('const VOICE_CLONE_ROUTE = "/api/api-balance/voice-clone"'))
  assert.ok(server.includes('"ref_audio"'))
  assert.ok(server.includes('"ref_text"'))
  assert.ok(server.includes('BREEZE_MODEL_CATALOG'))
  assert.ok(server.includes('downloadAndSwitchVoiceModel'))
  assert.ok(server.includes('createReadStream'), '下载不支持断点续传')
  assert.ok(server.includes('bytes=${partSize}-'), '下载未发送 Range 续传')
  assert.ok(server.includes('https://huggingface.co/HoppouAI/Breeze-TTS-2.cpp/resolve/main/'))
  assert.ok(server.includes('sha256-'))
  assert.ok(!server.includes('input: text.slice(0, 2000)'), '仍在 2000 字处静默截断朗读文本')
  assert.ok(server.includes('requestBody: "buffered"'), 'DSH 0.3 query 路由前门仍缺 requestBody')
})

test('语音设置里有默认/自定义模型与克隆音色 UI', () => {
  assert.ok(client.includes('function BreezeVoiceSection({ t, section = "all" })'))
  assert.ok(client.includes('section: voiceTab === "voice" ? "voice" : "model"'))
  assert.ok(client.includes('role: "tablist"'))
  assert.ok(client.includes('["model", "voice", "speech", "debug"].map'))
  for (const key of [
    'voice.tabModel',
    'voice.tabVoice',
    'voice.tabSpeech',
    'voice.tabDebug',
    'voice.tabsAria',
    'voice.panelModelTitle',
    'voice.panelVoiceTitle',
    'voice.modelDefaultOption',
    'voice.modelDownloading',
    'voice.modelWorking',
    'voice.useDefaultVoice',
    'voice.useSavedClone',
    'voice.cloneSave',
    'voice.cloneRemove',
    'voice.autoReadLabel',
    'voice.autoReadHint',
    'voice.speedLabel',
    'voice.fallbackLabel',
    'voice.diagnosticsLabel',
    'voice.exportDebug',
  ]) {
    const count = (client.match(new RegExp(`"${key}":`, 'g')) ?? []).length
    assert.equal(count, 3, `${key} 应在 zh/en/ja 各有一条`)
  }
  assert.ok(client.includes('modelMode: "variant"'), 'UI 没有提交官方量化分支')
  assert.ok(!client.includes('customModelPath'), 'UI 仍保留自选模型路径输入')
  assert.ok(!client.includes('voice.modelPathPlaceholder'), 'UI 仍引用模型路径占位文案')
  assert.ok(client.includes('model.mode === "variant"') && client.includes('model.activeVariantId'), '当前模型标签必须显示激活的量化分支')
})

test('朗读按 DSH 0.3 的 turn-tail/response 语义取全文，并修好 autoRead', () => {
  assert.ok(client.includes('data-chat-flow-kind="assistant-step"'))
  assert.ok(client.includes('data-chat-group-part="response"'))
  assert.ok(client.includes('actionsEl.closest?.("[data-turn-tail]")'))
  assert.ok(client.includes('const lastEl = lastBar.el;'), 'autoRead 仍把 bar 对象当 DOM 元素')
  assert.ok(client.includes('void speakStreaming(closeSentence(text), btn, false);'), 'autoRead 仍引用未定义的 toSpeak')
  assert.ok(!client.includes('SOFT_SPEAK_CHARS'), '仍有 500 字截断')
})
