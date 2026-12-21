// 两条被运行时抓到的回归：
//   1. ApiBalanceMeter 里 settingsButtonRef 原本声明在 `if (context === null) return null;`
//      之后。压力投影从「没有」变成「有」时，本次渲染比上次多一个 hook →
//      React error #300，整个用量圆圈/面板直接消失。
//   2. 「疑问窗口整页滚动」已移除：残留的函数引用 toggleQuestionScroll 会让
//      组件在渲染时抛 ReferenceError。两者都只能靠运行/结构测试挡住。
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { CLIENT_PATH } from "./voice-toolkit.mjs";

const source = readFileSync(CLIENT_PATH, "utf8");

test("settingsButtonRef 的 hook 在 context 提前返回之前声明", () => {
  const earlyReturn = source.indexOf("if (context === null) return null;");
  const hook = source.indexOf("const settingsButtonRef = react.useRef(null);");
  assert.ok(earlyReturn > 0, "没找到 context 提前返回");
  assert.ok(hook > 0, "没找到 settingsButtonRef");
  assert.ok(hook < earlyReturn, "settingsButtonRef 在提前返回之后：压力出现时会多一个 hook");
});

test("移除疑问窗口整页滚动后不再残留旧标识符", () => {
  for (const token of ["QUESTION_SCROLL_STORE_KEY", "questionScrollEnabled", "applyQuestionScrollCss", "toggleQuestionScroll"]) {
    assert.equal(source.includes(token), false, `残留 ${token}`);
  }
});

test('疑问窗口整页滚动保留为已停用的设置行（与底部统计条同类）', () => {
  assert.ok(
    source.includes('settingRow("settings.questionScrollLabel", false, null, "settings.questionScrollHint", true)'),
    '没有已停用的疑问窗口设置行',
  );
  assert.equal((source.match(/"settings.questionScrollLabel"/g) ?? []).length, 4, '三语标签+界面引用应为 4 处');
  assert.equal((source.match(/"settings.questionScrollHint"/g) ?? []).length, 4, '三语说明+界面引用应为 4 处');
});
