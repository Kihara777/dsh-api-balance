import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import crypto from 'node:crypto';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const client = read('lib/client.js');
const server = read('lib/index.js');
const report = JSON.parse(read('docs/wcag-audit.json'));
const readme = read('README.md');
const docs = ['docs/README.md', 'docs/README.en.md', 'docs/README.ja.md', 'docs/README.pcn.md'].map((p) => read(p));
const auditDoc = read('docs/accessibility-audit.md');

const AA_CRITERIA = [
  ['1.1.1', 'A'], ['1.2.1', 'A'], ['1.2.2', 'A'], ['1.2.3', 'A'], ['1.2.4', 'AA'], ['1.2.5', 'AA'],
  ['1.3.1', 'A'], ['1.3.2', 'A'], ['1.3.3', 'A'], ['1.3.4', 'AA'], ['1.3.5', 'AA'],
  ['1.4.1', 'A'], ['1.4.2', 'A'], ['1.4.3', 'AA'], ['1.4.4', 'AA'], ['1.4.5', 'AA'],
  ['1.4.10', 'AA'], ['1.4.11', 'AA'], ['1.4.12', 'AA'], ['1.4.13', 'AA'],
  ['2.1.1', 'A'], ['2.1.2', 'A'], ['2.1.4', 'A'], ['2.2.1', 'A'], ['2.2.2', 'A'], ['2.3.1', 'A'],
  ['2.4.1', 'A'], ['2.4.2', 'A'], ['2.4.3', 'A'], ['2.4.4', 'A'], ['2.4.5', 'AA'], ['2.4.6', 'AA'], ['2.4.7', 'AA'],
  ['2.4.10', 'AA'], ['2.4.11', 'AA'],
  ['2.5.1', 'A'], ['2.5.2', 'A'], ['2.5.3', 'A'], ['2.5.4', 'A'], ['2.5.7', 'AA'], ['2.5.8', 'AA'],
  ['3.1.1', 'A'], ['3.1.2', 'AA'], ['3.2.1', 'A'], ['3.2.2', 'A'], ['3.2.3', 'AA'], ['3.2.4', 'AA'], ['3.2.6', 'A'],
  ['3.3.1', 'A'], ['3.3.2', 'A'], ['3.3.3', 'AA'], ['3.3.4', 'AA'], ['3.3.7', 'A'], ['3.3.8', 'AA'],
  ['4.1.2', 'A'], ['4.1.3', 'AA'],
];

test('WCAG 2.2 AA 审计报告与当前源码一致（改动 UI 后必须重跑 npm run audit:wcag）', () => {
  const hash = crypto.createHash('sha256').update(client).update(server).digest('hex');
  assert.equal(report.standard, 'WCAG 2.2 AA');
  assert.equal(report.result, 'pass');
  assert.equal(report.sourceHash, hash, 'lib/client.js 或 lib/index.js 已变化，重跑 npm run audit:wcag');
  assert.ok(report.axe.length >= 90, '审计状态覆盖不足');
  for (const lang of ['zh', 'en', 'ja']) {
    assert.ok(report.axe.some((s) => s.lang === lang && s.theme === 'light'), `缺少 ${lang}/light 状态`);
    assert.ok(report.axe.some((s) => s.lang === lang && s.theme === 'dark'), `缺少 ${lang}/dark 状态`);
  }
});

test('WCAG 2.2 AA：axe 零违规、目标尺寸零失败、手工检查全部通过、对比度达标', () => {
  assert.equal(report.summary.violations, 0);
  assert.equal(report.summary.targetSizeFailures, 0);
  assert.deepEqual(report.summary.failures, []);
  for (const state of report.axe) {
    assert.equal(state.missing ?? false, false, `${state.id}/${state.lang}/${state.theme} missing`);
    assert.deepEqual(state.violations, [], `${state.id}/${state.lang}/${state.theme} has violations`);
    assert.deepEqual(state.targetSizeFailures, [], `${state.id}/${state.lang}/${state.theme} target size`);
  }
  const requiredChecks = [
    'focusOnOpen', 'escapeClosesPanel', 'focusReturnsToTrigger', 'pagerKeyboard', 'pagerTargetSize',
    'modalFocusInside', 'modalFocusTrap', 'modalEscapeCloses', 'modalFocusReturns',
    'statusExpandKeyboard', 'statusExpanded', 'reducedMotionRespected', 'reflow320', 'textSpacing', 'focusNotObscured',
  ];
  for (const key of requiredChecks) assert.equal(report.manualChecks[key], true, `manual check ${key}`);
  for (const probe of report.manualContrast) {
    for (const [name, ratio] of Object.entries(probe.ratios)) assert.ok(ratio >= 4.5, `${probe.theme}/${name} contrast ${ratio}`);
  }
});

test('WCAG 2.2 AA：56 条 A/AA 成功准则全部有结论与证据', () => {
  assert.equal(report.criteria.length, AA_CRITERIA.length);
  const byId = new Map(report.criteria.map((c) => [c.id, c]));
  for (const [id, level] of AA_CRITERIA) {
    const c = byId.get(id);
    assert.ok(c, `missing criterion ${id}`);
    assert.equal(c.level, level, `${id} level`);
    assert.ok(['pass', 'not-applicable'].includes(c.status), `${id} status ${c.status}`);
    assert.ok(typeof c.evidence === 'string' && c.evidence.length >= 12, `${id} evidence`);
  }
});

test('关于页是「无障碍辅助开发」声明，产品 WCAG 声明与徽章在文档中', () => {
  assert.ok(client.includes('无障碍开发声明') || client.includes('Accessible development statement'));
  assert.ok(client.includes('无障碍辅助') && client.includes('accessibility assistance'));
  assert.ok(!client.includes('尚未完成正式 WCAG 2.2 AA 审计'), '关于页不应再放产品 WCAG 声明');
  assert.ok(!/尚未完成正式 WCAG 2.2 AA 审计/.test(readme), 'README 已更新为已完成审计');
  assert.ok(readme.includes('WCAG_2.2-AA'), 'README 应包含 WCAG 2.2 AA 徽章');
  assert.ok(readme.includes('docs/accessibility-audit.md'));
  for (const d of docs) {
    assert.ok(d.includes('WCAG_2.2-AA'), '四语文档应包含 WCAG 徽章');
    assert.ok(d.includes('accessibility-audit.md'), '四语文档应链接审计报告');
  }
  assert.ok(auditDoc.includes('WCAG 2.2 AA'));
  assert.ok(auditDoc.includes('1.1.1') && auditDoc.includes('4.1.3'));
});

test('WCAG 源码级回归护栏', () => {
  assert.ok(!client.includes('--dsw-alias-label-tertiary'), '文字不得使用低对比的 label-tertiary');
  assert.ok(client.includes('el.setAttribute("role", "status")') || client.includes('el.setAttribute("role", "status")'));
  assert.ok(client.includes('"aria-live", "polite"'));
  assert.ok(client.includes('role: "img"'));
  assert.ok(client.includes('"aria-label": t("chart.aria"'));
  assert.ok(client.includes('"aria-label": t("status.stripAria"'));
  assert.ok(client.includes('"aria-label": t("voice.cloneAudioHint")'));
  assert.ok(client.includes('role: "region"'));
  assert.ok(client.includes('tabIndex: 0'));
  assert.ok(client.includes('className: "dshAbModal"'));
  assert.ok(client.includes('useDialogFocus'));
  assert.ok(client.includes('"aria-current"'));
  assert.ok(client.includes('min-height:24px'));
  assert.ok(client.includes('--dshAb-ok-text'));
  assert.ok(client.includes('body[data-ds-dark-theme] .dshAbPanel'));
});
