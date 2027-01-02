# Maintenance Log

[中文](../MAINTENANCE.md) | English | [日本語](MAINTENANCE.ja.md) | [偽中国語](MAINTENANCE.pcn.md)

dsh-api-balance package update changelog.

## 2027-01-02T21:34:09+09:00

**Summary**: release 0.4.0-rc.1.2 — Chinese statutory-holiday off-peak billing, 7 festival themes, developer switch and docs screenshots

- `package.json` 0.4.0-rc.1.2; tag `v0.4.0-rc.1.2` and branch `release/v0.4.0-rc.1.2` point at this release commit
- 21 commits since 0.4.0-rc.1.1: Chinese statutory-holiday all-day off-peak billing (`lib/holidays.js`, `/api/api-balance/holidays` RPC, holiday-cn data source, 6h TTL / cache / fallback, tri-state peak/holiday/offpeak), 7 festival themes (+fallback) applied to the whole panel with OKLab 8-step charts, three-language holiday voice cue, developer "force holiday theme" with holiday state in HUD/debug, developer-mode master switch, redesigned icon (dual-track meter ring), holiday badge only in the panel header, nine dark-theme screenshots retaken
- `npm test` 140 pass; WCAG 117 states, 0 violations (sourceHash matches current source); `npm pack` 36 files / 1,118,057 B
- Four-language README and AGENTS.md version / branch / tag references synced to 0.4.0-rc.1.2

## 2027-01-02T17:20:00+09:00

**Summary**: docs(screenshots): refreshed the three-language screenshots (dark theme, holiday theme + developer UI)

- `docs/screenshots/{panel,voice,about}-{zh,en,ja}.png` retaken with the new plugin in dark theme (1200×1000 viewport @2x; Balance tab / Voice model tab / About tab)
- Data reuses the wcag-audit mocks (baseValue / voiceConfig) plus a holiday mock (today = New Year's Day); no real balance is exposed
- About now shows 0.4.0-rc.1.1 / MITNC-1.1 / ^0.4.0-rc.1 / the holiday-data NateScarlet/holiday-cn row
- No code changes (WCAG sourceHash unchanged); `npm test` 140 pass

## 2027-01-02T17:02:00+09:00

**Summary**: fix(holiday): holiday badge only in the panel header (no duplicate at the chart title)

- `UsageChart` no longer renders a holiday badge (`billingBadge(t, peak ? "peak" : null)`, holidayLabel prop removed); chart colours still follow the festival theme
- The panel-header (next to the tabs) "<holiday name>" badge stays; aria/tooltips unchanged
- Four-language README synced; `npm test` 140 pass; WCAG 117 states 0 violations (holiday pages now carry one badge, in the panel header only)

## 2027-01-02T16:30:00+09:00

**Summary**: feat(dev): developer mode master switch — turning it off locks it, and 7 version taps are needed to enable it again

- New "Developer mode" master switch at the top of the Developer page (pill button "On (click to turn off)", aria-pressed=true, title explains the consequence); click → `updateDev({ unlocked: false })` and back to the About tab (the existing effect moves settingsTab to about when unlocked becomes false)
- Once locked, the Developer tab and every dev override (forced peak/holiday/balance/usage numbers/HUD) are inert (all gated on devUnlocked)
- Re-enabling still requires 7 taps on the version number in About (existing tapVersion path)
- Three-language keys dev.masterLabel / dev.masterOn / dev.masterHint; `npm test` 140 pass; WCAG 117 states 0 violations (both developer sub-tabs cover the new switch)

## 2027-01-02T16:18:00+09:00

**Summary**: feat(dev-ui) — developer UI gains force holiday theme (7 festivals + fallback / off) and holiday state in HUD/debug

- `dev.forceHoliday` (auto / off / `new-year` `spring-festival` `qingming` `labour-day` `dragon-boat` `mid-autumn` `national-day` `holiday-default`): picks a festival theme regardless of today's date; off hides holiday state. `readDevConfig` whitelist-checks it and `devOptionsActive` counts it
- "Force holiday theme" choice row + hint on the UI tab; precedence: forced holiday > forced peak/off-peak (forced peak still suppresses automatic holidays)
- Debug object adds `holiday: {auto, forced, theme, shown}`; HUD adds `holiday .../theme`
- `npm test` 140 pass; WCAG 117 states 0 violations (22 zh holiday-mode states; the developer-ui state covers the new Force holiday theme row)

## 2027-01-02T16:10:00+09:00

**Summary**: feat(holiday-theme) — per-festival theme colours (7 + fallback) and whole-panel theming

- Festival theme table `HOLIDAY_THEMES` (GPT designer): New Year sky blue / Spring Festival amber gold / Qingming willow green / Labour iris purple / Dragon Boat jade / Mid-Autumn indigo / National Day orchid purple + mountain-blue fallback, light and dark; Spring Festival and National Day avoid peak red on purpose (hue 38–43° / 316–319°)
- Chart 8-step scale now uses OKLab interpolation (chart1→chart8); contrast: text/surface, text/bg, onAccent/accent ≥4.5:1, accent/track/chart1 vs surface ≥3:1
- Whole-panel theming: `data-holiday-theme` on the panel root and the composer ring; CSS overrides `--dsw-specific-menu`, `--dsw-alias-border-*`, `--dsw-alias-interactive-bg-hover`, `--dsw-alias-brand-primary`, `--dshAb-primary-bg/text`; selected tab (themed bg/text + 2px indicator), ring percentage colour; multiple festival names pick one theme by fixed priority
- Badge drops the "· Off-peak all day" suffix (name only, e.g. 「元旦」); speech/aria/tooltips still explain "off-peak all day"
- Tests: new `test/holiday-theme.test.mjs` (data completeness, contrast, hue, wiring); `npm test` 140 pass; WCAG 117 states 0 violations (22 zh holiday-mode states; holiday probe 6.56 / 8.28)

## 2027-01-02T14:25:00+09:00

**Summary**: feat(holidays) — China statutory public holidays are off-peak all day (sky-blue third colour + speech + auto-updated data source)

- Decision follows the official pricing footnote: Mon–Fri (**excluding Chinese statutory public holidays**) 09:00–12:00 and 14:00–18:00 are peak; everything else (weekends and Chinese statutory public holidays all day) is off-peak; three states `peak / holiday / offpeak`
- host: new `lib/holidays.js` (parse/merge/Beijing date) and the `/api/api-balance/holidays` RPC (`api-balance/holidays`); source NateScarlet/holiday-cn (MIT), 6-hour TTL fetch of the current ±1 year JSONs, cached at `$DSH_HOME/api-balance-holidays.json`, disk fallback marked stale, client falls back to the ordinary peak/off-peak rule
- client: `billingState()` three states; holiday table cached in localStorage and refreshed every 6 h; ring/progress/details/chart/loading switch to sky blue (light #0066CC / dark #79BDFF); panel and chart header show a calendar-icon badge "<holiday name>"; About lists the data source
- speech: new voicepack segment `holiday`; Chinese 「现在是法定假日时段，请注意休息哦～」, en/ja omit "rest"; announced after greetings and on state changes (boundary speech now three-state)
- tests: new `test/holidays.test.mjs` and a files-coverage guard in `test/release-metadata.test.mjs`; `npm test` 136 pass; WCAG 117 states, 0 violations (incl. 22 zh holiday-mode states, mocked today=holiday)
- icon: GPT designer (gpt-6.3-astra) redesigned `icon.svg` as a "dual-track meter ring" (outer track red→amber→green gradient plus a sky-blue segment for statutory holidays; inner ring = usage progress; centre = amber balance dot), rendered to `assets/icon-180.png` (180×180)

## 2026-12-28T18:52:32+09:00

**Summary**: release 0.4.0-rc.1.1 — voice service status shows the CPU/GPU backend

- `readVoiceBackend` now uses `journalctl --grep backend: -n 1 --reverse` (the old `-n 200` window was pushed out by TTS output → null → only "OK"); the Status tab's first screen now shows the local voice service status card
- Added `test/voice-backend-status.test.mjs`; `npm test` 126 pass; WCAG 95 states 0 violations
- Verified: the backend read returned `backend: CPU` on this machine (matching the "Degraded: backend CPU" screenshot); after restarting breeze-tts it is `Vulkan0` (same read path)

| Commit | Description |
|--------|-------------|
| `3f61e5b` | fix(voice-status): read the backend via journalctl --grep/--reverse; show the local voice service status block on the Status tab's first screen |
| `e9128f4` | chore(release): 0.4.0-rc.1.1 — version and doc references synced |
| this entry | docs(MAINTENANCE): record the 0.4.0-rc.1.1 release |

## 2026-12-28T17:57:25+09:00

**Summary**: release 0.4.0-rc.1 — DSH 0.4 hosts only (^0.4.0-rc.1)

- `engines.dsh` and `@deepseek-ai/dsh-credentials` in `peerDependencies`/`devDependencies` tightened to `^0.4.0-rc.1`/`0.4.0-rc.1` (0.3 hosts can no longer install it)
- Since 0.3.0-rc.4.3: smooth scrolling for all turn-jumper jumps, stuck detection waits for scrolling to settle, near-floor upward jumps leave the follow-tail zone first; hide the DSH developer-tools launcher on the session-less home; balance cache and first-poll retry; license changed to MITNC-1.1
- Criteria: `npm test` 124 pass; WCAG 95 states 0 violations; `npm pack` / `publish --dry-run` pass; turn-jumper browser check confirmed; four-language version references synced

| Commit | Description |
|--------|-------------|
| `3565d91` | chore(release): 0.4.0-rc.1 — tighten engines/peer to ^0.4.0-rc.1; sync version and docs refs |
| this entry | docs(MAINTENANCE): record the 0.4.0-rc.1 release |

## 2026-12-23T17:14:59+09:00

**Summary**: fix the missing balance text on the right of the usage ring after session switches or a failed first poll

- Root cause: switching sessions remounts ApiBalanceMeter with balance starting at null (state is not shared across mounts), so the right side shows only the percentage for a second or two; when the first mount poll fails the old code returned silently and the text waited for the next 15-minute poll.
- Fix: `lib/client.js` keeps a module-level cache of the last successful balance (1-hour TTL) for state initialisation and routes all success paths through `rememberBalance`; failed mount polls retry after 3s/10s/30s backoff, with the timer cleared on unmount.
- Criteria: `npm test` 121 pass (new `test/balance-cache.test.mjs`); WCAG audit 95 states with 0 violations and 0 target-size failures (`scripts/wcag-audit.mjs` session selection now falls back to an unselected session; report refreshed); live check: switching back showed `56% - ¥344.06` within 230ms; a simulated 500 on the first query retried successfully after 3015ms.

| Commit | Description |
|------|------|
| `e7a64c9` | fix(client): cache balance and retry the first poll so the balance text survives session switches |
| this entry | docs(MAINTENANCE): record balance-text caching and poll retry |

## 2026-12-23T13:35:00+09:00

**Summary**: release 0.3.0-rc.4.3 (plugin-index install docs, universal prompt, Vulkan validation wrap-up)

- Changes: `91bd116` adds DSH plugin-index install docs; `c7b325a` cleans no-Breeze copy, adds the three-language universal agent prompt and `docs/AGENT_PROMPT.md`, and records Vulkan container validation; version and four-language docs synced to `0.3.0-rc.4.3`.
- Criteria: `npm test` 117 pass; WCAG 95 states 0 violations; `npm pack` / `publish --dry-run` / default install pass; GPU Vulkan0 (Debian sid container) and CPU fallback (Debian 12 container) verified; #2/#3 closed.

| Commit | Description |
|------|------|
| `722148c` | chore(release): 0.3.0-rc.4.3 |
| this entry | docs(MAINTENANCE): record 0.3.0-rc.4.3 release |

## 2026-12-23T11:30:00+09:00

**Summary**: issue 2/3 wrap-up — no-Breeze copy cleanup, universal agent prompt, Vulkan container validation

- Issue 2: `apiErr.modelDisabled` in all three languages no longer exposes `DSH_VOICE_MODEL_STATE`; new `test/no-breeze-copy.test.mjs` covers no env/NixOS terms in all three languages, failure guidance, browser-fallback language, and async `voice-status`; live zh no-Breeze interception showed "连不上（unreachable）" with no banned terms or page errors.
- Issue 3 deliverable changed to a universal agent prompt: `voice.agentPromptText` extended (skip when a service exists, report Vulkan→CPU fallback honestly, per-OS autostart); added standalone [docs/AGENT_PROMPT.md](AGENT_PROMPT.md) synced byte-for-byte with the settings prompts via `test/agent-prompt.test.mjs`; README and four-language docs only point to it.
- GPU/Vulkan: Debian sid container (glibc 2.44, Mesa 26.3.2, `/dev/dri` + `/dev/kfd` passthrough) verified **Vulkan0** with official v0.1.7 binary + q8_0 model: first audio 143 ms, MP3 200/18480 bytes; Debian 12 bookworm's old Mesa does not support Strix Halo (fell back to CPU), and host Mesa in bookworm failed on glibc; `docs/breeze-managed-validation.md` and README/four docs updated.
- Verification: `npm test` 117 pass; WCAG audit 95 states 0 violations / 0 target-size failures, report refreshed.

| Commit | Description |
|------|------|
| `c7b325a` | fix(voice): universal agent prompt, no-Breeze copy cleanup, Vulkan validation record |
| this entry | docs(MAINTENANCE): record issue 2/3 wrap-up and Vulkan validation |

## 2026-12-23T10:20:00+09:00

**Summary**: fix voice status and copy — remove "backend not measured", neutralize NixOS wording, drop G41 voice

- Status: when healthy but backend logs are unavailable, show plain "OK"/"正常" (all three languages) with normal color; the confusing "(backend not measured)" parenthetical is gone.
- NixOS wording neutralized: docs describe the NixKits module as generating the same `config.json` (and managing the Breeze service), with non-NixOS users free to hand-write the same schema; "Use default voice (NixOS)" loses NixOS; clone hint no longer mentions Nix store; agent-prompt description and step 5 drop NixOS-specific claims, and the prompt is no longer hidden by platform/NixOS (only hidden when managed is enabled or config is declarative); managed-NixOS hints and breeze-runtime error text updated too.
- G41: removed "local G41 voice" from the greeting hint; the current-voice label no longer exposes the configured default voice id (private local content); all g41 references in README/four-language docs/AGENTS/index comments and test fixtures are gone.
- Verification: live Chinese panel — Model shows "正常" with no parenthetical; Voice shows "当前音色：默认", "使用默认音色", clone hint "不会写入项目或仓库", and no G41/NixOS/Nix store; `npm test` 111 pass (new test/description-neutrality.test.mjs, 4 tests); WCAG audit 95 states 0 violations / 0 target-size failures with updated report.

| Commit | Description |
|------|------|
| `93b513d` | fix(copy): remove backend-not-measured parenthetical, neutralize NixOS wording, remove G41 voice |
| this entry | docs(MAINTENANCE): record copy neutrality changes and WCAG report refresh |

## 2026-12-23T09:52:00+09:00

**Summary**: fix the usage ring vanishing after session switch — self-healing placement, composer scoping and native-ring fallback

- Structural root cause: the ring button replaces the native ContextMeter by moving a React node into the composer dock. Three weak points: (1) `findOriginalMeterRoot()` used a whole-document `querySelector`, so during multi-composer/transitional states it could anchor to another ring; (2) the `MutationObserver` was only installed after a successful lookup, so when the native ring was absent/replaced during a session switch placement was abandoned with no retry; (3) CSS hid the native ring/trigger unconditionally, so whenever our replacement was not in the DOM (returned null, slot not rendered, node lost) the spot was simply empty. A refresh remounts and re-places it, hence "refresh restores".
- Fix: scope the lookup to the current composer (`[data-conversation-region="composer"]` / `conversation.composer.bar`); observe the composer subtree before looking up the anchor; retry every 1s as a fallback; hide the native ring/trigger only when `[data-dsh-api-balance]` exists in the same composer via composer-scoped CSS, otherwise keep the native ring as fallback.
- Verification (live DSH session + injected race): (1) simulated an anchor missing at mount (querySelector returned null for ring/dialog selectors) — old code left the button in the slot, new code returned it to the composer dock via observer/timer (`inDock=true, inSlot=false`); (2) with a fake `.JObwrW_root` decoy at body start, the button still landed after the real native ring in the current composer; (3) removing our button's data marker restored the native ring computed display from `none` to `flex`; (4) `npm test` 107 pass (new test/meter-placement.test.mjs, 3 tests); WCAG audit 95 states 0 violations / 0 target-size failures with updated report.

| Commit | Description |
|------|------|
| `dde5fed` | fix(client): self-heal ring placement after session switch and scope native meter lookup |
| this entry | docs(MAINTENANCE): record session-switch ring fix and WCAG report refresh |

## 2026-12-23T08:56:00+09:00

**Summary**: Interface settings split into Available/Deprecated tabs, buttons fixed height with overflow ellipsis, Developer "Debug" tab renamed to Voice

- The Interface settings tab gains inner tabs Available / Deprecated: five working settings stay under Available; the bottom stats bar and whole-page question scroll move to Deprecated and keep their "Disabled" explanations.
- Panel buttons use a fixed 24px height (box-sizing, 18px line-height, 2px vertical padding, white-space nowrap, overflow hidden, text-overflow ellipsis) so long translations or narrow panels cannot stretch them.
- The developer inner tab "Debug" is renamed "Voice" (日本語: 診断→音声) to match the settings tab name.
- Verification: in a live DSH session (Japanese UI) the Interface inner tabs read 利用可能 / 非推奨 and the Deprecated view contains only the two legacy settings; all 11 buttons in the panel measure exactly 24px high (non24=0); after unlocking developer mode the inner tabs read 音声 / 界面; `npm test` 104 pass (3 new); WCAG audit 95 states 0 violations / 0 target-size failures with updated report.

| Commit | Description |
|------|------|
| `6d27468` | feat(ui): Interface settings Available/Deprecated tabs, fixed-height folding buttons, Developer Debug→Voice |
| this entry | docs(MAINTENANCE): record UI tab/button changes and WCAG report refresh |

## 2026-12-23T08:30:00+09:00

**Summary**: fix disappearing read-aloud button after DSH 0.3 assistant action bar change

- Root cause: DSH 0.3 moved copy, feedback slot, branch and usage pill into slot wrappers; the action bar now has only 2 direct child buttons instead of 4. The old `findActionBars` required >=3 direct buttons for message bars, so every assistant message was skipped and all read-aloud buttons vanished.
- Fix: recognize `[data-clock="end"]` and `[data-slot="conversation.chat.assistant-actions"]`, bounded to `[data-turn-tail]` and excluding code blocks; user bars (`data-clock="start"`) are not selected.
- Verification: in a live session the assistant action bar again shows the read-aloud button (visible, next to copy/feedback/branch, order=-1); clicking switches to the stop icon with no pageerror; `npm test` 101 pass (new static regression test); WCAG audit 95 states 0 violations / 0 target-size failures with updated report.

| Commit | Description |
|------|------|
| `0acd5b7` | fix(speech): adapt to DSH 0.3 assistant action bar slot structure, restore read-aloud button |
| this entry | docs(MAINTENANCE): record read-aloud button fix and WCAG report refresh |

## 2026-12-23T06:55:00+09:00

**Summary**: About author set to 狐莉和小爪 + accessibility statement; trilingual screenshots refreshed

- Author (`package.json.author`, About page, LICENSE) is now `狐莉和小爪`; About gains an Accessibility statement section with goals and non-audit note; README and four-language docs gain an accessibility statement section; NixKits plugin docs and index author synced.
- Recaptured `about-zh/en/ja.png` (mocked author & debug data); `npm test` 95 pass.

| Commit | Description |
|------|------|
| `bb7f077` | feat(about): author 狐莉和小爪 + accessibility statement |
| `6e4cf5d` | docs: refresh About screenshots with author & accessibility statement |

## 2026-12-23T06:30:00+09:00

**Summary**: simplify About page and refresh trilingual screenshots

- About page drops the duplicate “About Usage ring” heading, package name, description and Homepage (same repo as Repository); license now shows `MITNC-1.0`; keeps version (tappable), author, repository, license, DSH compatibility, config file, developer status and Refresh.
- Four-language docs/README/AGENTS synced; headless recaptured `about-zh/en/ja.png` (mocked data, solid background); `npm test` 94 pass.

| Commit | Description |
|------|------|
| `73a1216` | fix(settings): simplify About page (remove duplicate title/package/description/homepage) |
| `d1c7dd9` | docs: refresh simplified About screenshots |

## 2026-12-23T05:45:00+09:00

**Summary**: About tab, Android-style developer mode, UI debugging, docs icon and trilingual screenshots

- Settings gains an About tab (package, version, author, description, homepage, repository, license, DSH compatibility, config file, developer status). Tap the version 7 times within 2 seconds to unlock the hidden Developer tab.
- The voice Diagnostics sub-tab moved into the Developer menu: Debug (pause-injection probe, export debug info, reset developer options) and UI (force peak/off-peak pricing; force balance/usage valid/invalid with debug numbers; UI debug info and HUD; redacted browser login scan report). The settings button reads “Developer mode” whenever any developer option is active.
- Force disable via config `devMode: false` (NixKits `services.dsh-voice.devMode = false`) or `DSH_API_BALANCE_DEV_MODE=0`; Developer tab hides and version taps only show the disabled hint. Added `/api/api-balance/debug` (version/config/redacted scan report, never tokens).
- Docs: README + four-language docs show the plugin icon and zh/en/ja screenshots (panel/voice/about, 9 images, captured live with headless); README/AGENTS/docs document About/developer mode and config schema; 421 dictionary keys.
- Tests: new `test/about-developer.test.mjs`; `npm test` 94 pass; headless verification of About, 7 taps, forced peak/valid-invalid/debug numbers/HUD, button label, forced disable + hint; debug probe verified version, devMode force-disable and redaction; `npm pack` 31 files, 1.2 MB.

| Commit | Description |
|------|------|
| `99d17b9` | feat(settings): About tab, Android-style developer mode and UI debugging |
| `f27a718` | docs: plugin icon, trilingual screenshots and About/developer mode docs |

## 2026-12-23T04:52:00+09:00

**Summary**: add Awesome DSH Plugin and npm version badges to README and four-language docs

- Added the official badge from awesome-dsh-plugin's Badge section (`https://awesome-dsh-plugin.com/badge.svg`) and an npm version badge (currently 0.3.0-rc.4; the downloads badge shows "package not found or too new" before npm stats exist, so it was skipped). Docs-only; `npm test` 91 pass.

| Commit | Description |
|------|------|
| `6183510` | docs(readme): add Awesome DSH Plugin and npm version badges |

## 2026-12-23T04:45:00+09:00

**Summary**: user-config-dir voice config-file compatibility layer and agent setup prompt

- Added reader for `~/.config/dsh-api-balance/config.json` (`XDG_CONFIG_HOME` / `DSH_API_BALANCE_CONFIG` override): `source` + `voice.{endpoint,id,instruction,service,modelState,defaultModel,modelDirs}`; precedence env > file > defaults; external-mode detection includes config fields and `source: "nixos"`; `speech` `instructions` honors the file.
- External/NixOS mode: the Model tab keeps only read-only current-model info, service status, playback and cloned voice; model-switching controls appear only in plugin-managed mode.
- Added a localized agent setup prompt (schema/verification/license notes) shown in the Model tab when managed Breeze is not enabled, this is not NixOS declarative config, and the platform is non-Linux or non-NixOS (`voice.agentPrompt*`, 361 dictionary keys).
- Tests: new `test/voice-config-file.test.mjs` (config read/invalid JSON/path precedence + static constraints); `npm test` 91 pass; integration probe verified file fields, declarative marker, env override and instruction forwarding. NixKits declarative generation commit follows.

| Commit | Description |
|------|------|
| `149c4e4` | feat(voice): config-file compatibility layer + agent setup prompt |

## 2026-12-23T04:05:00+09:00

**Summary**: prepare next version 0.3.0-rc.4.1 (peerDependencies, unreachable-Breeze hint)

- Moved `@deepseek-ai/dsh-credentials` from `dependencies` to `peerDependencies ^0.3.0-rc.4` + `devDependencies 0.3.0-rc.4` (official DSH shared-instance convention); lock now records engines `^0.3.0-rc.4`; release-metadata test asserts peer/dev/files.
- When read-aloud gets `breeze-unreachable`, the toast now gives an actionable hint (install local Breeze or enable browser fallback); added `speech.breezeUnreachableHint` in all three languages (355 keys).
- Bumped version to `0.3.0-rc.4.1` (fix release for current DSH 0.3.0-rc.4); README/AGENTS/four-language docs versions, install commands and release branch/tag references synced.
- Verification: `npm test` 89 pass; local tarball installed via pnpm in an isolated DSH_HOME, `--dump-config` shows the plugin layer (pnpm still reports a missing peer, which DSH supplies at runtime in profiles — expected); `npm pack` 22 files, 327.1 kB.
- Pending: npm/GitHub Release not published yet (needs decision + 2FA); after publishing, update NixKits stable wrapper to npm 0.3.0-rc.4.1.

| Commit | Description |
|------|------|
| `ab4b2c9` | fix(release): prepare next version 0.3.0-rc.4.1 |

## 2026-12-23T00:15:00+09:00

**Summary**: fail fast when the managed Breeze child cannot start

- `breeze-runtime.js` records `spawnError` and checks it first in `waitHealthy`; a non-executable/missing binary now fails immediately with `managedStartFailed` instead of waiting for the 120 s health timeout; regression test added.
- Verification: `npm test` 89 pass; bad-binary start fails in <300 ms.

| Commit | Description |
|------|------|
| `00b7b61` | fix(breeze): fail fast on managed child start error |

## 2026-12-22T23:58:00+09:00

**Summary**: plugin-managed local Breeze runtime (Linux x64) and no-service fallback polish

- Added `lib/breeze-runtime.js`: downloads and verifies the official v0.1.7 linux-x64-vulkan runtime (72,505,162 bytes), extracts it, and supervises a child process (loopback port fallback, health check, backend log parsing, pid adoption, capped auto-restart, exit cleanup); `linux/x64` only, glibc ≥ 2.35, AVX2, and NixOS refuses managed mode by default (points to NixKits `services.dsh-voice`).
- Host: `/voice-config` adds `managedAction` install/start/stop/restart and `acceptLicense`; managed model switching restarts the child with rollback; `/voice-status` uses async journalctl and `DSH_VOICE_SERVICE`; managed mode reads the child log; unset `DSH_VOICE_ID` now omits `voice` to use voice design (with `DSH_VOICE_INSTRUCTION`); advanced `DSH_BREEZE_DATA_DIR` / `DSH_BREEZE_BINARY` overrides.
- Client: Settings → Voice → Model gets a "Local Breeze (plugin-managed)" panel (download/enable, license acceptance, start/stop/restart, status and endpoint); neutral default-model label; browser fallback language follows the page language; `/voice-status` auto-refreshes.
- Four-language docs + AGENTS updated with managed install, platform/license/security boundaries; added `test/managed-breeze.test.mjs` (platform gate + fake-server lifecycle + static assertions).
- Verification: `npm test` 88 pass; fake-Breeze integration probe (start 202→running, speech 200 without voice field, model default switch changes pid, stop 200 enabled=false pid=null, install 202→running); real 72.5 MB runtime download/hash/extract verified; **no full UI/GPU run on a real non-NixOS machine**.

| Commit | Description |
|------|------|
| `e8a85a1` | feat(breeze): plugin-managed local Breeze runtime (Linux x64) + fallback polish |

## 2026-12-22T23:25:00+09:00

**Summary**: Usage ring 0.3.0-rc.4 release prep (DSH metadata/icon, docs alignment, AGENTS deploy guide)

- Version aligned to DSH `0.3.0-rc.4`, `engines.dsh ^0.3.0-rc.4`; added `locale/en.json` / `zh.json` / `ja.json` (title "Usage ring") and a peak/off-peak gradient usage-ring icon `icon.svg` + `assets/icon-180.png`; exports/files now include locale, icon, docs, assets
- Four-language README/docs: removed the "npm unavailable" note, install routes are npm / GitHub source / NixKits, deleted archived voice-pack/TTS sections, updated current voice and string count (315); added `AGENTS.md` agent deployment guide
- Added `test/release-metadata.test.mjs`; `npm test` 85 pass; `npm pack --dry-run` 303.4 kB (21 files)

| Commit | Description |
|------|------|
| `87fbc87` | chore(release): Usage ring 0.3.0-rc.4 release prep |

## 2026-12-22T21:12:00+09:00

**Summary**: 0.1.76 — rename inner voice tab in English/Japanese to avoid duplicate label with outer Voice tab

- Live Japanese UI had both outer and inner tab labeled 音声; en Voice -> Voice/Clone, ja 音声 -> 音色 (matches panel title); npm test 84 pass

| Commit | Description |
|------|------|
| `906da18` | fix(i18n): rename inner voice tab to avoid duplicate label |

## 2026-12-22T21:05:00+09:00

**Summary**: 0.1.75 — fix serverErrorText top-level code and tr shadowed by table row variable

- Live test caught two issues: clone error responses carry top-level code but serverErrorText only read reason/details; textOf table row callback parameter tr shadowed the module translator, so the outer catch returned raw textContent. Both fixed with regression assertions; npm test 84 pass

| Commit | Description |
|------|------|
| `f7d0e17` | fix(i18n): read top-level code; avoid tr shadowing in table row callback |

## 2026-12-22T20:55:00+09:00

**Summary**: 0.1.74 — client hardcoded strings cleaned + server errors mapped in three languages

- Client: voice service status/component count/invalid candidates/menu export use i18n; read-aloud button aria-label uses tr("speech.btnLabel"), recognition and pause cleanup use data-tts-speak/data-tts-btn; toasts/errors/code+table speech wrappers follow current locale; noise/usage/date/menu regexes add English/Japanese keywords
- Server: voice-config, voice-clone, model download/switch, balance/usage query errors carry code/reason + params; client serverErrorText resolves apiErr.<code>, falls back to raw text; 315 keys per language, placeholders aligned; npm test 84 pass (new test/localization.test.mjs)

| Commit | Description |
|------|------|
| `3590327` | i18n: client hardcoded strings + server error localization |

## 2026-12-22T20:25:00+09:00

**Summary**: 0.1.73 — voice settings split into Model / Voice / Playback / Diagnostics sub-tabs

- `VoiceSettingsModal` adds a `voiceTab` tablist with aria-selected; service status + model in Model, clone/default voice in Voice, auto-broadcast/auto-read/rate/fallback in Playback, pause injection/debug export in Diagnostics; `BreezeVoiceSection` renders by section; docs/keys synced in three languages; npm test 80 pass

| Commit | Description |
|------|------|
| `b0dbf9a` | feat(ui): split voice settings into four sub-tabs |

## 2026-12-22T20:10:00+09:00

**Summary**: 0.1.72 — remaining hardcoded Chinese in visible voice settings moved to i18n

- Auto-read/rate/fallback/diagnostics/export now use t("voice.*"); added 20 keys per language; zero non-comment CJK lines in visible voice settings; npm test 80 pass

| Commit | Description |
|------|------|
| `7e69a84` | i18n(voice): visible voice settings moved to i18n |
| `09caa4b` | release: 0.1.72 (voice settings i18n) |

## 2026-12-22T19:12:00+09:00

**Summary**: fix(ui): current model label shows the active official quantization variant

- Live click test on q4_k-dd2 switched the server but the settings page still said "Default"; activeModelLabel now handles variant mode and shows activeVariantId/activeLabel; npm test 80 pass

| Commit | Description |
|------|------|
| `6c1a9d6` | fix(ui): current model label shows the active official quantization variant |

## 2026-12-22T18:55:00+09:00

**Summary**: audit P1 fixes + 0.1.71 version/dependency/test/docs alignment

- `/tts` blocks IPv4-mapped IPv6 (hex/expanded) and redirects; browser scan sends only exact userToken candidates and accepts only true verification; tts-debug redacts conversation text by default; zip inflate is size-limited; failure reason clears on success; platform connect uses a working manual-paste flow
- Version 0.1.71, `dsh-credentials` aligned with host 0.3.0-rc.4; adds `npm test` and GitHub Actions; four-language docs match current voice UI/archived legacy; 80 tests pass

| Commit | Description |
|------|------|
| `06b09c9` | fix(audit): SSRF, candidate exfiltration, debug logging, zip limits, failure reason |
| `d9e2360` | chore: version 0.1.71 / dependency 0.3.0-rc.4 / npm test + CI; docs |

## 2026-12-22T18:20:00+09:00

**Summary**: fix(voice): resume .part downloads for official models

- Observed DSH restarts leave a `.part` during download; keep the prefix, hash it, and continue via HTTP Range; delete `.part` only when complete but checksum-invalid
- Criteria: `node test/breeze-voice.test.mjs` passes; resume verification recorded post-deploy

| Commit | Description |
|------|------|
| `5801f08` | fix(voice): resume .part downloads for official models |

## 2026-12-22T18:04:24+09:00

**Summary**: feat(voice): preset official quantization variants with on-demand verified downloads

- Removed custom path input: the dropdown lists Breeze-TTS-2's seven official quantization variants with built-in URLs/sizes/sha256. First selection downloads in the background to `~/.local/share/breeze-tts/models/`, verifies, writes state and restarts breeze-tts; failures roll back and remove the `.part` file
- `GET /voice-config` reports install progress; settings show download percentage/restarting; docs updated in four languages; all 12 test suites pass

| Commit | Description |
|------|------|
| `19cdad8` | feat(voice): official quantization variants with on-demand verified downloads |

## 2026-12-22T17:33:06+09:00

**Summary**: feat(voice): custom Breeze model/cloned voice and complete long-reply playback

- Added `/voice-config` (default/custom .gguf model, default/cloned voice) and `/voice-clone` (WAV + exact transcript); model switches write a state file and restart user-level breeze-tts with automatic rollback; clone assets stay under `$DSH_HOME` (0600)
- Read-aloud now reads every response row of the current turn via DSH 0.3 `turn-tail` / `data-chat-group-part="response"`, removing the 500/180/400-char and 2000-char caps; fixed autoRead object misuse and undefined `toSpeak`
- Fixed 3 stale tests and added `test/breeze-voice.test.mjs`; all 12 suites pass

| Commit | Description |
|------|------|
| `62bdf88` | feat(voice): custom Breeze model/cloned voice and complete long-reply playback |
| `4ce297c` | docs: record Breeze model switching and cloned voice (four languages) |

## 2026-12-22T14:13:35+09:00

**Summary**: fix(server): declare requestBody on the query route, restoring balance/usage under DSH 0.3

- DSH 0.3 exact Fetch routes require `requestBody`; without it `requestBodyMode` returns undefined, the HTTP bridge does not buffer the body, `request.json()` fails, balance queries always return 400, and the client shows "the last request failed" and switches to the status tab
- Added `requestBody: "buffered"`; new `test/query-route.test.mjs`

| Commit | Description |
|------|------|
| `2f16e82` | fix(server): /api/api-balance/query route declares requestBody: buffered |

## 2026-12-21T17:54:54+09:00

**Summary**: fix(client): keep question-dialog scrolling as a disabled setting row; hand horizontal gestures to Pager from the events list

- The settings UI again shows a greyed-out "Question dialog: whole-page scroll" row in the retired style of the bottom stats bar, noting that the official collapsed-content solution is better; all three locales updated
- The status events list scroll container now declares `touch-action: pan-y`, so horizontal gestures are no longer taken by the browser; drag threshold 8→6px

| Commit | Description |
|------|------|
| `fdcc997` | fix(client): keep question-dialog scrolling as a disabled setting row; hand horizontal gestures to Pager from the events list |
| `952844b` | docs: restore the retired question-dialog scrolling entry (four languages) |

## 2026-12-21T15:55:52+09:00

**Summary**: fix(client): panel/pager width follows current content; remove question-dialog whole-page scroll

- Panel width and height are measured from the content wrapper's `max-content` + available space (ResizeObserver / `offsetWidth`), adapting when tabs, pages, or the settings view change
- Pager keeps only the active page in flow; other pages are absolutely positioned and hidden, so width depends only on the current page; transitions and drag paging are preserved
- Removed the question-dialog whole-page scroll setting, styles, locale copy, and leftovers (the official folded-content UI supersedes it)
- Fixed React #300 caused by `settingsButtonRef` being declared after the `context` early return (ring disappeared when the pressure projection appeared/disappeared); numeric rows can now wrap instead of being clipped

| Commit | Description |
|------|------|
| `01f2e4b` | fix(client): remove "Question dialog: whole-page scroll"; drop layout measurements for CSS auto-sizing |
| `a4ae23d` | fix(client): panel and pager widths follow current content; fix hook order |
| `c9cfdc0` | docs: remove question-dialog scrolling docs and update adaptive panel description (four languages) |

## 2026-11-07T19:51:09+09:00

**Summary**: feat: third status page + ring readout + Japanese; fix: mobile handle and TTS language

- **Ring readout**: the percentage is followed by the account balance (`58% - ¥213.60`). An earlier revision showed today's spend; she pointed out it should be the balance, so it reads `balanceInfos[].totalBalance` again. When the balance cannot be fetched only the percentage is shown
- **Third page "Status"**: proxies `status.deepseek.com`, a FlashCat Status Page — no public JSON API (`api/v2/*` all 404) and no CORS header, so it goes through two host bridges
  - `/status`: RSS → recent incidents (60s cache, failures cached too, so a broken upstream is not hammered)
  - `/status/components`: `summary/active` + `summary/structure` merged into a **tree** (5 top-level services, Chat Service holds 3 children)
  - `/status/events`: the 69 items from `change/list`, paged by offset/limit
  - The main view shows uptime + a 30-day strip; the second page holds incidents. A failed balance request lands here automatically
- **Mobile handle**: on narrow screens `pI_x6G_frame` is a single column `56px` (no `minmax`), which `layoutFrame()` skipped → handle at left=0, folded state unreadable, column override written to the wrong element. AppFrame is now found by the `_frame` class suffix; when the host makes the sidebar a drawer (first column always 0) **no handle is rendered**
- **Restore keeps column structure**: restoring the collapsed state swaps only the first column and keeps the other two — writing a bare `56px` collapsed three columns into one (centerCol 714 → 585)
- **Japanese**: a full ja table of 190 entries, key-aligned with zh/en. Two old debts fixed on the way: `balance.accountInfo` was defined twice in zh, and entirely missing from en
- **TTS language**: `speechLang` only mapped `zh` to `zh-CN` and passed `en`/`ja` through, so engines matching a full BCP-47 tag could not find a voice and fell back to Chinese. Added `en-US`/`ja-JP`/`ko-KR`; the greeting pool now resolves by full tag → primary language → zh-CN
- Criteria: key parity 190/190/190 (0 missing, 0 extra); `/status/components` yields 5 top-level and 3 children; at 390px three taps give 56/0/56; at 770px 56/714 → 0/770 → 56/714 stays three columns

| Commit | Description |
|--------|-------------|
| `89495e9` | feat(server): status RSS bridge |
| `b99fe16` | fix(server): unescape before stripping tags |
| `16bd095` | feat(client): third page |
| `ae51ff6` | feat(server): component uptime endpoint |
| `c455585` | feat(client): two-page status view |
| `85283bb` | feat(server): component endpoint returns a tree |
| `59e21c2` | feat(client): collapsible Chat Service |
| `da738a2` | fix(client): name truncation + event paging |
| `53ea136` | feat(client): scroll-triggered loading |
| `81f18ff` | feat(client): end-of-list note |
| `a74062c` | feat(i18n): Japanese localization |
| `6dc39c8` | fix(tts): language follows the interface |

## 2026-10-23T22:38:27+09:00

**Summary**: feat(client): a switch for the jump buttons, a collapse that is not fullscreen-only, and buttons that appear on the first screen

- Interface settings gained a 「Conversation previous / next message buttons」 row (on by default); turning it off removes the whole group
- collapsing the sidebar is now a peer of fullscreen: the handle is always there, one click collapses the expanded 280px or the 56px strip to 0; fullscreen keeps only 「collapse on entry」
- fixed 「sometimes the buttons do not appear until a session switch」: the poll now refreshes ready unconditionally — `bind` returns early while the scroller is still null, so the first screen never became ready
- measured (headless 770x834 with real clicks): jumper=true immediately after opening a session; outside fullscreen handle=true with cols 280px → one click → 0px, centerLeft 0
- criteria: `turn-jumper` 9/9, `rail-drawer` 17/17, others 6/6, 5/5, 10/10, 4/4, 6/6, 1/1

| Commit | Description |
|------|------|
| `cae96e9` | feat(client): switch, non-fullscreen collapse, first-screen buttons |

## 2026-10-23T12:04:04+09:00

**Summary**: fix(speech): prefetch between segments instead of waiting on each load

- symptom: the gap between a number and a fixed segment such as 「tokens」 was too long
- cause: everything loaded lazily per segment — a voice-pack segment only starts downloading after `new Audio` + `play()`, and each custom-TTS number costs one HTTP round trip; the next segment started only after the previous finished
- fix: while playing segment i, prefetch segment i+1 (`prepare(i + 1)`) — pack segments are `load()`ed with `preload=auto`, custom-TTS audio is fetched concurrently into an objectURL and reused on playback; `playAudioElement` plays an already-loaded element with a 15s safety timeout
- criteria: `speech-dedupe` 4/4 (prefetch assertions added), others 6/6, 5/5, 10/10, 16/16, 7/7, 6/6, 1/1
- **no listening test**: a headless environment cannot judge the real sound; this stops at structural criteria

| Commit | Description |
|------|------|
| `ba6bb07` | fix(speech): prefetch between segments |

## 2026-10-23T09:52:50+09:00

**Summary**: fix(speech): broadcasts no longer stack twice

- symptom: the daily / monthly broadcast repeated 「in」, 「tokens」 and 「CNY」 twice each
- cause: `stopActiveSpeech` only halted the current audio plus one `speechSynthesis.cancel`, while the voice pack is an awaited queue — the next broadcast started before the previous finished, and the two interleaved, which sounds like every word spoken twice; tapping the two chart tabs quickly triggers it reliably
- fix: a broadcast token `speechToken`; `playParts` checks it before each segment and returns when superseded; a 350ms debounce on the daily / monthly broadcast; `speakHungry` uses the same token
- criteria: `speech-dedupe` 3/3 (token, debounce, pack-vs-tts exclusivity), others 6/6, 5/5, 10/10, 16/16, 7/7, 6/6, 1/1

| Commit | Description |
|------|------|
| `f0ccb4e` | fix(speech): broadcasts no longer stack twice |

## 2026-10-23T09:31:37+09:00

**Summary**: fix(client): no more flashing back after repeated taps or an impossible jump

- the reported 「tapping again and again only flashes and snaps back」 has two sources: repeated taps re-trigger the automatic load (pulling several batches at once), and when a written scrollTop is anchored back the old code kept writing three frames, each one bounced
- fixes: `busyRef` swallows taps during the loading window; the write is re-checked one frame later and, if it did not land, the button goes `stuck` (disabled plus 「Cannot scroll here — scroll by hand first」) until the user scrolls once; a jump token makes only the newest attempt count
- measured (headless 770x834): one tap at the top grows rows 2→6; the next tap leaves mode=stuck with that label and the rows stop jittering
- criteria: `turn-jumper` 7/7, others 6/6, 5/5, 10/10, 16/16, 6/6, 1/1

| Commit | Description |
|------|------|
| `6e7b0b6` | fix(client): repeated taps and stuck jumps |

## 2026-10-23T09:19:48+09:00

**Summary**: fix(client): the pressed highlight follows the circle; previous-message jumps write across frames

- visuals: the mobile tap highlight is a square that pokes out of a round button. The system layer is removed (`-webkit-tap-highlight-color:transparent`), the pressed state is drawn in-house, and `overflow:hidden` clips it to the circle
- jumps now write across three frames, recomputing the drift each time; ordinary conversations land correctly
- **still not achieved**: after loading older history the jump cannot land — writing `scrollTop = 2500` reads back 2569, because DSH anchors programmatic scrolling back. The README limit now says 「scroll up by hand」 instead of 「click again」
- criteria: `turn-jumper` 6/6, others 6/6, 5/5, 10/10, 16/16, 6/6, 1/1

| Commit | Description |
|------|------|
| `3d4e128` | fix(client): pressed highlight and multi-frame jumps |

## 2026-10-23T07:58:36+09:00

**Summary**: feat(client): the up arrow expands collapsed history by itself, and looks different while doing it

- long conversations page older questions in (the official 「Load earlier」), so 「previous」 previously could not move
- when there is nothing to jump to above and the official button is available, one click presses it, waits 900ms, and jumps again (a single automatic load, attempt capped at 1)
- the up button becomes a double chevron with the 「Load earlier messages」 label and data-api-balance-mode="load", returning to a single chevron once loaded
- measured (headless 770x834): at the top rows=4 with the official button enabled and the up button in load mode; one click grows rows 4→6 and flips the mode back to jump
- **not achieved**: the jump after loading does not land — the new rows sit at rowTops -2687 / -1331 (above scrollTop = 0), a negative offset the virtual list never shows or scrolls to. Recorded as a known limit in the README
- criteria: turn-jumper 6/6, others 6/6, 5/5, 10/10, 16/16, 6/6, 1/1

| Commit | Description |
|------|------|
| `225a791` | feat(client): auto-expand collapsed history from the up arrow |

## 2026-10-23T07:51:21+09:00

**Summary**: feat(client): jump buttons linger 2.5s and reuse the icon strip's easing

- idle time 0.9s → 2.5s: the buttons vanished the instant scrolling stopped, which made them hard to see
- fade 200ms → 280ms, driven by `var(--dsh-ab-rail-duration)` / `var(--dsh-ab-rail-ease)` — the same non-linear curve as the fullscreen icon strip rather than a second set of numbers
- measured (headless, frame sampling): `data-visible` holds until 2505ms; the fade runs 1→0.75→0.54→0.37→0.25→0.17→0.11→0.07→0.05→0.03→0.02→0.01→0 in about 230ms, fast then slow; computed transition is `opacity 0.28s cubic-bezier(0.22, 1, 0.36, 1)`
- criteria: `turn-jumper` 5/5, others 6/6, 5/5, 10/10, 16/16, 6/6, 1/1

| Commit | Description |
|------|------|
| `214c41d` | feat(client): linger 2.5s and reuse the icon strip easing |

## 2026-10-23T07:37:26+09:00

**Summary**: feat(client): previous/next message buttons in the conversation

- the official 「back to bottom」 round button becomes two: ↑ jumps to the nearest user message above the viewport, ↓ to the nearest one below, and smoothly to the bottom when there is no next message
- they fade in while scrolling and out after 900ms of stillness, with a non-linear ease that respects reduced-motion
- two traps hit: targets must use `scrollIntoView` (the virtual list folds a written `scrollTop` back to the old offset), and the official button must be matched as `button[class*="toBottom"]` (a bare `[class*="toBottom"]` hits the `toBottomSlot` wrapper first)
- measured (headless 770x834 with real mouse clicks): hidden at rest, shown while scrolling, auto-hidden after 900ms; both arrows align the target row to the viewport top
- criteria: `turn-jumper` 5/5, others 6/6, 5/5, 10/10, 16/16, 6/6, 1/1

| Commit | Description |
|------|------|
| `f488031` | feat(client): previous/next message buttons |

## 2026-10-21T12:28:43+09:00

**Summary**: docs: the fullscreen sidebar entry now covers easing, gaps and the keyboard

- the entry used to stop at 「hidden / pulled out」 and was missing the three things settled over the last three rounds: the 280ms non-linear ease (fast out, slow in; no motion under reduced-motion), the automatic left-gap balancing, and the page height following the on-screen keyboard on phones
- terminology fixed: the text now says explicitly that this is the 56px icon strip, not the 280px session list — a distinction that had been misread before
- criteria: the four languages keep the same `###` section count (9 each), and pcn carries no kana residue

| Commit | Description |
|------|------|
| `bd6adbd` | docs(README): fullscreen sidebar entry covers easing, gaps, keyboard |

## 2026-10-21T12:26:40+09:00

**Summary**: feat(client): non-linear easing for the icon strip

- 280ms with `cubic-bezier(0.22, 1, 0.36, 1)` (fast out, slow in); the padding compensation transitions with it so content never jumps
- the transition attribute is attached only for the 360ms the plugin rewrites the columns, and it must sit on the frame itself — a descendant selector (with a space) silently misses, which the measurement caught; the official `[data-animating]`/drag rules would otherwise make dragging sticky
- disabled entirely under `prefers-reduced-motion: reduce`
- frame-by-frame measurement (headless 770x834): reveal 0→14→26→35→42→46→50→52→53→56; hide 56→42→30→21→14→10→6→4→2→0
- criteria: `rail-drawer` 16/16, others 6/6, 5/5, 10/10, 6/6, 1/1

| Commit | Description |
|------|------|
| `980201d` | feat(client): non-linear easing for the icon strip |

## 2026-10-21T12:12:30+09:00

**Summary**: fix(client): content is centred again after the icon strip is hidden in fullscreen

- symptom: with the strip squeezed away, content sat 10px from the left and 17px from the right
- cause: the official collapsed layout is not prepared for a zero-width left column — the scrollbar gutter and container padding on the right remain while nothing is left on the left
- fix: while squeezing, measure the content column's own left/right gaps and write the difference into `--dsh-ab-gutter`; a collapsed-state `centerCol{padding-left}` applies it, and hiding it removes the variable. No hard-coded scrollbar width — the difference already contains it
- measured (headless 770x834): composer column 10/17 → **13/13**; row 29/33
- criteria: `rail-drawer` 15/15, others 6/6, 5/5, 10/10, 6/6, 1/1

| Commit | Description |
|------|------|
| `b65fcae` | fix(client): balance the content gaps after hiding the strip |

## 2026-10-21T11:31:42+09:00

**Summary**: fix(client): the handle now toggles the icon strip, not the session list

- corrected target: what should be hidden and pulled out is the 56px icon strip on the left (the official collapsed state), not the 280px session panel — the previous `layout.toggleSidebar()` flung the whole list open on the first click
- the handle now toggles only the 「squeeze the first column to 0px」 override: hidden ⟷ the official 56px strip; hiding only makes sense while collapsed, and nothing is squeezed when the list itself is expanded to 280px
- if the list happens to be at 280px, the handle folds it back to the strip first, then hides it
- measured (headless 770x834 phone viewport): fullscreen column 0px / centerLeft 0 → handle click 56px / centerLeft 56 (strip appears) → another click back to 0
- criteria: `rail-drawer` 14/14, others 6/6, 5/5, 10/10, 6/6, 1/1

| Commit | Description |
|------|------|
| `6ba8f5b` | fix(client): handle toggles the icon strip only |

## 2026-10-21T10:48:40+09:00

**Summary**: fix(client): the drawer mounts on the resident overlay, and fullscreen follows the keyboard

- reproduced with a phone viewport: the session header's utilities slot does not render at narrow widths, so the drawer never mounted — fullscreen had no handle at all (headless 770x834 showed `handle: null`)
- the drawer now mounts on AppFrame's resident `shell.overlay`, so the handle no longer depends on the current page
- after `requestFullscreen` the layout viewport does not shrink for the keyboard, so content was covered; while fullscreen the root height is pinned to `visualViewport.height` and removed on exit
- in the same reproduction the official 「Collapse sidebar」 button worked (280→0), so that report does not reproduce; likely a stale bundle on the device
- measured: handle appears, `centerLeft` 56→0, root height 834px; handle click 0→280; official collapse 280→0; simulated keyboard (834→534) moves the root height with it
- criteria: `rail-drawer` 13/13, others 6/6, 5/5, 10/10, 6/6, 1/1

| Commit | Description |
|------|------|
| `af105f7` | fix(client): resident overlay mount + visualViewport fitting |

## 2026-10-21T08:52:38+09:00

**Summary**: fix(client): grid-column parsing and fullscreen restore (verified in a headless browser)

- how it was measured: headless chromium 153 + CDP against the local GUI, with a Fetch interception swapping the plugin bundle for the working-tree version, driving the real 「More actions → Toggle fullscreen」 path
- bug 1: counting grid tracks with `split(/\s+/)` — `minmax(400px, 1fr)` contains spaces of its own, so three columns split into five, `layoutFrame()` was always null, and the whole drawer was inert
- bug 2: the unmount cleanup wrote the inline column snapshot back, overwriting the expanded columns React had just written
- fix: locate the frame by 「inline grid columns containing `minmax(` with a pixel first track」; squeeze the first track by regex-replacing that one value; move the restore into a resident `fullscreenchange` listener keyed on 「was the sidebar expanded before entering fullscreen」, waiting until the viewport is back above 1024 before toggling
- measured: entering fullscreen moves `centerLeft` 280→0 with `aria-expanded=false`; the handle takes it 0→280 with `true`; a second click returns to 0; leaving fullscreen returns to 280
- criteria: `rail-drawer` 11/11, others 6/6, 5/5, 10/10, 6/6, 1/1; **a real wide-screen fullscreen is not covered** (headless sets the viewport to 800, exercising the narrow branch)

| Commit | Description |
|------|------|
| `5a3f3c3` | fix(client): drawer column parsing and restore — verified headless |

## 2026-10-21T08:35:11+09:00

**Summary**: fix(client): the fullscreen sidebar drawer now only writes, never deletes, and follows the official collapse marker

- symptom (measured screenshot): the handle first expanded the session list, a second press could not put it back, and the handle icon was the opposite of the sidebar's real state
- mistake 1: using `getComputedStyle().gridTemplateColumns` as the base — mid-animation the computed value is an intermediate one, so writing it back inline as `!important` pins the animation
- mistake 2: using `removeProperty("grid-template-columns")` to lift the override — that declaration belongs to React, so deleting it makes React believe the value never changed and skip the next write, leaving the column at auto
- fix: locate the frame as 「the only div carrying an inline three-column `grid-template-columns`」 (`[data-sidebar-collapsed]` exists only while collapsed); track the collapse state through `MutationObserver` on that attribute; while collapsed only the first column is squeezed to `0px`, and expanding writes the recorded official value back
- criteria: `rail-drawer` 10/10 (three counter-assertions: the old selector, reading the computed column width, `removeProperty`), other suites 6/6, 5/5, 10/10, 6/6, 1/1 all pass; **the visual result and the narrow-viewport branch are still unmeasured (no browser control on this machine)**

| Commit | Description |
|------|------|
| `20d54cd` | fix(client): drawer only writes, follows the official collapse marker |

## 2026-10-21T08:11:13+09:00

**Summary**: feat(client): fullscreen sidebar now uses the official collapse, and only the first column is zeroed

- found the official capability: `dsh-client-ui-layout` exposes `layout.toggleSidebar()`, the frame carries `data-sidebar-collapsed`, and the collapsed width is `collapsedWidth = data-windows-titlebar ? 0 : 56` (that is the 「placeholder strip」)
- collapsing goes through the official API (added `layout` to inject); after collapsing, the first column becomes `0px` and the second `minmax(0,1fr)`, **all other columns untouched** (rewriting them all to 1fr is what broke the layout before)
- the override is written inline with `!important`; leaving fullscreen calls `removeProperty`; only a collapse this plugin caused is reverted
- removed the leftovers of the two earlier attempts: the fixed-overlay CSS, the rail markers, `RAIL_MOTION_MS`, drag/delayed-hide
- criteria: `rail-drawer` 8/8, other suites pass; **the narrow-viewport branch is not measured**

| Commit | Description |
|------|------|
| `f925ce1` | feat(client): official collapse + only the first column zeroed |

## 2026-10-21T08:03:33+09:00

**Summary**: revert(client): withdraw the grid-column collapse — it broke the session page layout

- symptom: content clipped past the left edge of the viewport and the rail covering the content (confirmed by screenshot); caused by the previous change to the parent's first column
- root cause: after rewriting `grid-template-columns` the content column still laid out against the old width and overflowed; the fixed rail then covered it
- action: revert that change and keep the known-acceptable degradation (a rail-wide gap stays after folding); folding/unfolding, the handle and delayed hiding are unchanged
- criteria: `rail-drawer` 11/11 (two counter-assertions: `collapseGridColumn` / `data-dsh-ab-rail-host` must not reappear), other suites pass; **whether the page is restored needs a real check**

| Commit | Description |
|------|------|
| `c797804` | revert(client): withdraw the grid-column collapse |

## 2026-10-21T07:55:27+09:00

**Summary**: fix(client): taking the rail out of flow is not enough — collapse the grid's first column to 0

- measured: the sidebar folded away but the content did not move left; a rail-wide gap stayed on the left
- root cause: the column width lives on the parent's `grid-template-columns`; `position: fixed` only removes the rail from flow, the first column still reserves space
- fix: walk up to the first grid ancestor and set `0px minmax(0, 1fr) …`; restore the original value when leaving fullscreen
- criteria: `rail-drawer` 12/12 (two new cases: collapse + restore); other suites pass; **non-grid layouts not covered**

| Commit | Description |
|------|------|
| `ecf3273` | fix(client): collapse the grid's first column so the content truly fills the width |

## 2026-10-21T07:49:21+09:00

**Summary**: fix(client): the rail is not found when fullscreen letterboxes the page (looser geometry, multi-point sampling)

- root cause: fullscreen leaves ~44px of black bars, so the rail's `left` is no longer 0 while the criterion still required `left <= 1`; `findLeftRail()` returned null, the rail was never tagged, and the handle did nothing
- fix: a pure `isRailBox` (height ≥60%, left ≤ min(72,12%v), width ≤220), multi-point sampling in `findLeftRail`, and a retry window; **no handle is rendered when the rail is missing**
- criteria: `rail-drawer` 10/10 (three new geometry cases); other suites pass; **the real bar width was not measured** — if it exceeds 72px the threshold needs adjusting

| Commit | Description |
|------|------|
| `5cadad2` | fix(client): find the rail when fullscreen letterboxes the page |

## 2026-10-21T07:40:51+09:00

**Summary**: feat(client): hide the sidebar in fullscreen, with an edge-handle drawer

- in fullscreen the rail becomes a `position: fixed` overlay and slides out of view, so the content fills the width at once; leaving fullscreen restores every attribute
- an edge handle: tap / keyboard / horizontal drag pulls the sidebar out and back; dragging tracks the pointer and the half-width threshold decides on release; the CSS transition stays interruptible
- `visibility: hidden` only after the slide-out ends (otherwise an empty shell slides out); a test asserts `RAIL_MOTION_MS` equals the CSS value
- new setting 「Hide the sidebar in fullscreen」, on by default, with its own storage key and event
- criteria: `rail-drawer` 7/7, other suites pass; **real fullscreen behaviour not measured** (no browser control)

| Commit | Description |
|------|------|
| `e9ddca2` | feat(client): hide the sidebar in fullscreen + edge-handle drawer |
| `8b9cce8` | docs: four-language sync — fullscreen sidebar drawer |

## 2026-10-20T02:56:04+09:00

**Summary**: fix(client): the last leak for the stuck width — a **stale closure** in the measurement effect

- after `settingsOpen` was removed from the dependencies, the callback still read the variable: while settings were open, any other dependency (balance data, resize) re-ran it with the old value `false`, so measurement ran and wrote 520 back
- fix: a `settingsOpenRef` synced on every render; the effect reads only the ref — not in the dependency array, never stale
- criteria: the four suites pass; **no unit test** (React closure timing) — recorded as such
- verification limit: needs a run where a re-run happens while settings stay open

| Commit | Description |
|------|------|
| `3dce8b7` | fix(client): the last width leak — stale closure in the measurement effect |

## 2026-10-20T02:10:12+09:00

**Summary**: fix(client): width measurement now reads the **intrinsic content width** (temporary `width:auto`)

- root cause: `el.scrollWidth` reports the current width filled by content, so transients (mid-transition values, the 520 settings view) were written back into `panelWidth` as fact
- fix: temporarily set `el.style.width = "auto"` (shrink-to-fit) before measuring, restore right after; combined with the existing record/restore effect
- criteria: the four suites pass; **still no unit test** (browser measurement behavior; no layout engine in Node) — recorded as such
- verification limit: no browser control; needs a real 「open settings → Back」 check

| Commit | Description |
|------|------|
| `1ae40d9` | fix(client): measure the intrinsic content width — no more treating transients as fact |

## 2026-10-19T08:39:44+09:00

**Summary**: fix(client): the real self-lock for the stuck width is at close time (measurement reads the in-flight transition)

- the previous fix only blocked writes while settings were open; the actual lock is on close: `scrollWidth` reads the intermediate width of the 520→old transition and stores it as `panelWidth`, so the target snaps back to 520
- fix: `settingsOpen` removed from the measurement effect's dependencies; a record/restore effect remembers the normal-view width on open and writes it back on close
- criteria: the four suites pass; **no unit test** (render × CSS transition interaction) — recorded as such
- verification limit: no browser control; needs a real 「open settings → Back」 check

| Commit | Description |
|------|------|
| `63462dd` | fix(client): the stuck-width self-lock — measurement reads the in-flight transition on close |

## 2026-10-19T08:29:50+09:00

**Summary**: fix(client): the panel keeps its expanded width after closing settings (measurement wrote the settings width into `panelWidth`)

- root cause: width measurement shares the positioning effect; while the settings view was open, a re-run (balance data, resize) measured the settings content (~520) and stored it as `panelWidth`, so closing could not shrink back
- fix: content width is measured only outside the settings view; `settingsOpen` added to the dependencies so closing re-measures the normal view and transitions back
- criteria: the four suites pass; **no unit coverage for this either** (React measurement timing) — recorded as such
- verification limit: no browser control; needs a real 「open settings → Back」 check after refresh

| Commit | Description |
|------|------|
| `a2a0a0a` | fix(client): panel width not restored after closing settings — measurement leaked the settings width |

## 2026-10-19T08:16:41+09:00

**Summary**: fix(client): the panel lands in the wrong place on its first open (missing `panelMounted` dependency)

- root cause: after last round's delayed mount, the first `open` ran the positioning effect while the DOM did not exist yet — `panelRef` was null, the effect bailed out, and the position stayed at `0/0`
- fix: the effect now depends on `panelMounted`; the position starts as null and the panel stays `visibility: hidden` until placed (one frame later beats a mispositioned panel)
- criteria: the four existing suites pass; **this timing bug has no unit coverage** — recorded as such
- verification limit: no browser control, so the first open after a refresh still needs the maintainer to confirm

| Commit | Description |
|------|------|
| `4a0ac8a` | fix(client): wrong first-open position — positioning effect missing `panelMounted` |

## 2026-10-18T12:46:23+09:00

**Summary**: feat(client): settings are inlined into the panel and expand it; panel show/hide is interruptible

- `SettingsModal` → `SettingsContent`: no overlay/shell; ⚙ expands the same panel to `min(520, available width)`, Back shrinks it
- closing the panel does not swap content immediately — the settings view stays through the fade-out and resets after unmount
- show/hide: mounts hidden, then flips visible on a double rAF (otherwise there is no start value); on close the DOM stays until the transition ends, and a quick toggle continues from the current state
- focus: the settings view autoFocuses 「Back」 and hands focus back to ⚙ on close; ⚙ uses `aria-expanded`
- criteria: `pager-transition` 10/10, the rest 6/6, 5/5, 6/6, voice all pass; **the look is not measured**

| Commit | Description |
|------|------|
| `02484c8` | feat(client): inline settings into the panel with expansion; interruptible show/hide |
| `ae4ac31` | docs: four-language sync — inline settings + panel show/hide |

## 2026-10-18T12:42:14+09:00

**Summary**: fix(usage): a readable error when the platform returns HTTP 200 with an empty body

- the root cause is not an invalid token: the gateway sometimes answers 200 + empty body, and the old `response.json()` threw 「Unexpected end of JSON input」
- `readJsonSafely` returns three states; an empty usage-window response is retried once (400 ms) before the readable message
- history months and the balance endpoint are handled the same way; `verifyPlatformToken` is three-state and keeps the local token when it cannot decide
- also fixed `fetchWithTimeout`: passing a signal swallowed the timeout, now `AbortSignal.any`
- criteria: `usage-body` 6/6, other suites pass; **a real platform empty response was not reproduced**

## 2026-10-18T12:25:46+09:00

**Summary**: feat(client): all animations use a non-linear curve, and the page slide is interruptible

- one `EASE_OUT = cubic-bezier(0.22, 1, 0.36, 1)` now drives heights, slide, dots and the recording pulse; the spinner **deliberately stays linear** (constant rotation is the correct look)
- interruption: pointerdown reads the computed transform as the drag base (`translateXOf` parses matrix/matrix3d), and `pagerOffset` = page base + base + dx — pressing no longer snaps back to the integer page
- height transitions (pager and panel) are CSS transitions already, so a new target resumes from the current interpolated value — now documented and pinned in tests
- criteria: `pager-transition` 8/8 (including 「must be cubic-bezier, not ease」, 2D/3D/none/garbage parsing, and 「interruption does not snap back」), the others 6/6, 5/5, voice all pass; **curve feel and on-device interruption not measured**

| Commit | Description |
|------|------|
| `fb9ff2b` | feat(client): non-linear easing everywhere, interruptible page slide |
| `26f672f` | docs: four-language sync — non-linear easing and interruption |

## 2026-10-18T11:55:18+09:00

**Summary**: verification: 「the height transition is missing」 was a misjudgement — it works, no code change

- check 1: dsh did restart (`ActiveEnterTimestamp` 02:15:38 UTC, exactly the restart scheduled the round before)
- check 2: fetched the served bundle with the launch token via curl — `panelContentRef` / `usePrefersReducedMotion` are both present (`rev=e34c17081b65`), so a refresh loads the new code
- the maintainer confirmed 「already working, I misread it」; the two planned enhancements (280 ms and tab-synced measurement) lacked evidence and were not applied
- docs: added one consolidated note that every transition deliberately respects reduced motion, including the order of checks

| Commit | Description |
|------|------|
| `56b10aa` | docs: consolidated note on 「reduced motion」 (all transitions deliberately respect it) |

## 2026-10-18T11:11:11+09:00

**Summary**: feat(client): the panel height also eases over 220 ms when switching 「Usage ↔ Balance」

- the panel now uses an explicit height plus a transition; a ResizeObserver watches the content layer, so incoming balance data and re-wrapping follow too, not just the tab switch
- height = measured content + computed padding, clamped by maxHeight; the first frame keeps the natural height (no animation), and closing resets it to null
- `pagerHeightTransition` renamed to `heightTransition`, and the reduce-motion subscription extracted into `usePrefersReducedMotion` — one policy shared by both animation points
- criteria: `pager-transition` 5/5, `fullscreen-menu` 6/6, `header-menu-toggle` 5/5, voice selection all pass; **real interpolation and on-device feel not measured**

| Commit | Description |
|------|------|
| `041cae1` | feat(client): the panel height eases over 220 ms on 「Usage ↔ Balance」 switch |
| `b462928` | docs: four-language sync — the panel height transition |

## 2026-10-18T10:50:13+09:00

**Summary**: feat(client): the pager height change animates over 220 ms, respecting reduced motion

- the viewport container gets `transition: height 220ms ease`, the same length as the page slide; the first auto→number change is not interpolable, so no animation on mount
- subscribes to `prefers-reduced-motion` (with a legacy Safari fallback); under reduce, **both** height and slide snap immediately
- criteria: `test/pager-transition.test.mjs` 5/5 (including the 「only half disabled」 counterexample), the other suites 6/6 and 5/5; **real interpolation and on-device feel not measured**

| Commit | Description |
|------|------|
| `2c6a833` | feat(client): animate the pager height over 220 ms, respecting reduced motion |
| `1cd453d` | docs: four-language sync — the pager height transition |

## 2026-10-18T08:53:18+09:00

**Summary**: feat(client): a switch for the header-menu fullscreen row; the switch grid adapts 1/2/3 columns

- on by default; turning it off removes the menu row entirely (no dead entry); same-page immediacy comes from a self-dispatched CustomEvent — `storage` only fires in other tabs
- the switch area became a grid: at the 520px dialog, 3 columns need 470px and 4 need 630px, so wide 3 / medium 2 / phone 1, never more than 3
- each switch is now a card (title and toggle on one line, hint below) with `aria-labelledby` — screen readers no longer hear a bare 「on/off」
- criteria: `test/header-menu-toggle.test.mjs` 5/5 (two counterexamples), the older 6/6 still green; **visuals and real-device rotation not measured**

| Commit | Description |
|------|------|
| `b30dd88` | feat(client): a switch for the header-menu fullscreen row; adaptive 1/2/3-column switch grid |
| `6af1a53` | docs: four-language sync — the switch and the adaptive columns |

## 2026-10-18T08:22:45+09:00

**Summary**: feat(client): the 「…」 (more actions) menu gains a 「**Toggle fullscreen**」 row

- The menu's rows and open state belong to `@deepseek-ai/dsh-session-log-export`, and the slots contract has no menu-item contribution point — so it is **injected**: when the menu opens, one primitives `MenuItemButton` row is portaled into its items container
- The landing spot is the `role="presentation"` viewport, **not** the first child (that is the `aria-hidden` material layer); the menu is recognized by the anchor's `aria-busy` (the plugin always sets it) or by `aria-label` matching /更多|more/, and when neither matches nothing is injected (no row smuggled into the open-in-app dropdown)
- Not one line of keyboard code: the official Menu walks `querySelectorAll("button:not(:disabled)")` live over the DOM, so the injected row joins ArrowUp/Down, Home/End, Tab selection and Escape closing automatically; closing still belongs to the owner — click the anchor once (its onClick is the toggle) and hand focus back to it, so focus never falls to the body when the menu unmounts
- The label follows `fullscreenchange` between 「Toggle fullscreen」 and 「Exit fullscreen」; when `documentElement.requestFullscreen` does not exist (e.g. iOS Safari) the row is absent instead of being dead on click
- Criteria: `node test/fullscreen-menu.test.mjs` 6/6 — driven by the upstream DOM structure, with two counterexamples (a menu without `aria-busy` and with a non-matching label must be refused; a missing viewport must make it give up rather than dropping into the material layer)
- **Verification limit**: no browser control, so the visuals and real-device gesture are **not measured**; the upstream structure contract comes from reading the source, not from runtime observation — if this silently disappears after a dsh upgrade, check those four criteria first

| Commit | Description |
|------|------|
| `8169254` | feat(client): the 「…」 (more actions) menu gains a 「Toggle fullscreen」 row |

## 2026-10-08T16:38:01+09:00

**Summary**: fix(mobile): the keyboard guard now works as "**non-editable by default** + swallow programmatic focus"

- She reported it was failing again: the previous version armed on `focusout` and pressed the block back after a focus slipped through — **it cannot win that race**, since a single React commit can write `contenteditable` back to true and call `focus()`, and the keyboard is requested the instant focus lands (the same adversarial input against the old build: focus **landed on the editable composer**)
- Programmatic `focus()` is swallowed outright: a narrow patch that only swallows for the composer and its children, only while the guard is active and the user has no intent; anything unexpected falls through to the original logic (better one extra keyboard than a locked composer)
- A 700 ms user-intent window: tapped, keyed or typed input opens it, and typing keeps renewing it; **the element being edited is never pressed back** (that would cut off input mid-stroke)
- Criteria: a new counterexample **C12 · same-frame race** builds that exact sequence — the ON arm keeps focus out and the attribute pressed back to `false`, while the OFF arm (guard disabled) focuses successfully and logs 2 editable-focus events; the full suite passes 15/15

| Commit | Description |
|------|------|
| `a463488` | fix(mobile): keyboard guard rewritten as "non-editable by default + swallow programmatic focus" |
| `43f4d18` | docs: four-language sync of the guard mechanism (plus two stray kana removed from pcn) |

## 2026-10-05T14:20:10+09:00

**Summary**: fix(client): the question dialog's fades become **scroll-aware** (both ends of the prompt)

- Both prompt edges fade, and a side only fades when content actually remains there (`none` / `start` / `end` / `middle`)
- The card fades its top edge only — masking the whole card would fade the pinned buttons too; the strip below the buttons is closed off with a same-colour filler
- Criteria: the 14 UI checks (including the three scroll-state assertions) pass against the built artifact

| Commit | Description |
|------|------|
| `f39c816` | fix(client): fades become **scroll-aware** (top and bottom), and the gap below the buttons is filled |

## 2026-10-05T13:58:13+09:00

**Summary**: fix(client): fade masks at the question dialog's bottom — the prompt's lower edge and the strip above the pinned buttons are no longer sliced

- The prompt's lower edge fades via `mask`; above the pinned buttons a `::before` gradient band does the same
- The gradient colour is sampled from the card's **actual background** (light `rgb(255,255,255)` / dark `rgb(44,44,46)`) — a hardcoded colour would give itself away in dark mode
- Criteria: the prompt's bottom 30px go from 59.93 to 45.92 average luminance (~23% darker) while the band above is unchanged; the same assertions measure FAIL on the deployed build

| Commit | Description |
|------|------|
| `4cf04a0` | fix(client): fade masks at the question dialog's bottom — no more hard cuts at the prompt's lower edge and above the pinned buttons |

## 2026-10-05T13:22:34+09:00

**Summary**: fix(client): the bottom stats bar's horizontal scroll is **retired**; a long prompt no longer hides the options

- Stats bar: dsh 0.2.0 already turns every metric into a **clickable pill** (opening the "session stats" dialog), so in-place scrolling no longer applies and fights the pill's gestures
- No style is injected any more, the settings row is greyed out with the official solution spelled out, and the old injection is cleaned up by `retireStatsScrollCss()`
- Question dialog: with a long prompt the header measured 948px against a 398px visible card area, so the pinned opaque header acted as a shield
- The header is now height-capped (≤40vh), scrolls itself and is no longer pinned; the options are back in the viewport

| Commit | Description |
|------|------|
| `e6d638c` | fix(client): retire the stats-bar horizontal scroll; a long question prompt no longer hides the options |

## 2026-10-05T07:13:39+09:00

**Summary**: fix(mobile): the keyboard guard now works by "never letting focus land on an editable element"

- Measurement showed a real `focusin` is **not cancelable** (the old `preventDefault` was dead code)
- The soft keyboard is requested the moment `focus` lands — a session switch focuses twice in a row, so blurring afterwards only patches things up
- The composer now stays non-editable until the user taps it; tapping or typing restores it immediately, and losing focus re-arms the block
- Criteria: during a session switch the number of focus events landing on an editable composer is 0 (2 on the old build), and typing still works after a tap

| Commit | Description |
|------|------|
| `7adb94a` | fix(mobile): keyboard guard rewritten as "never let focus land on an editable element" |

## 2026-10-03T07:18:53+09:00

**Summary**: fix(client): two UI improvements had **silently died**

- The stats-bar horizontal scroll **had not worked since dsh 0.1.5**: upstream renamed the style module from `StatsLine.module.css` to `StatsPills.module.css`, the plugin only knew the old name → could not find the style tag → retried five times and removed itself, while the settings row kept showing On
- Three tokens no longer exist in 0.2.0: `--dsw-alias-separator-primary` has no fallback → degrading to `currentColor`, i.e. the text colour; danger / warning were held up by hardcoded values
- Both module names are now tried, and the tokens chain to their 0.2.0 counterparts (hardcoded values kept last for 0.1.x)

| Commit | Description |
|------|------|
| `8dab668` | fix(client): two silent failures — renamed style module and three tokens that no longer exist |

## 2026-10-03T06:24:10+09:00

**Summary**: fix(client): panel / dialog materials rewritten to the native 0.2.0 recipe; the Enter-swap installation moved out of the component lifecycle

- 0.2.0 turned `--dsw-specific-menu` from a solid colour into a **translucent fill**, and native surfaces only take shape with `backdrop-filter: var(--dsw-menu-backdrop-filter)` on top — the old recipe left the panel genuinely transparent
- Modal dialogs now use the opaque `--dsw-alias-bg-layer-2` plus elevation; the two materials must not be mixed
- After the composer became chained slots, a question / approval / subagent taking over the composer unmounted the ring component and took the Enter-swap with it while the UI still looked perfectly normal
- It is now installed in `apply()`

| Commit | Description |
|------|------|
| `cc89c43` | fix(client): move the Enter-swap installation out of the component lifecycle |
| `700fbbc` | fix(client): panel/dialog materials rewritten to the native 0.2.0 recipe — menus are no longer transparent |

## 2026-09-28T13:06:27+09:00

**Summary**: fix(voice): voice selection now follows the variant of the utterance

- A Mandarin request no longer picks a Cantonese voice
- Ships with the regression test `test/voice-selection.test.mjs`

| Commit | Description |
|------|------|
| `76ea584` | fix(voice): pick the voice by the variant of the utterance — Mandarin requests no longer land on a Cantonese voice |

## 2026-09-16T14:49:41+09:00

**Summary**: dsh-api-balance 0.1.1 — new package: an API usage & balance plugin

- A Usage / Balance tab switch inside the web UI's context-ring popover
- Account balance, usage breakdown, automatic platform token discovery, speech announcements

| Commit | Description |
|------|------|
| `c47f857` | feat: dsh-api-balance — API usage and balance plugin |

| Package | Version |
|--------|------|
| dsh-api-balance | new in v0.1.1 |

## 2026-10-23T23:14:29+09:00

**Summary**: fix(client): the buttons light up on entering a conversation instead of waiting for a scroll

- symptom: after every refresh the buttons were missing until a session switch
- cause: they were lit only by the scroll event, and entering a conversation usually produces none (content already rendered, position already settled), so visible stayed false and the buttons existed with opacity 0; switching sessions triggers one scroll, which is why a switch seemed to fix it
- fix: light up for 4s after mount (booting, ignoring scrolling during that window); as soon as the scroller appears, set ready and reveal once (shownRef keeps it to once per conversation)
- measured (headless 770x834, with the workspace source intercepted): 250ms after entering data-visible=true (fading in) → 1.35s opacity=1 → 4.5s faded out
- **a harness trap**: earlier "fix has no effect" runs were loading the deployed build (the script had no Fetch interception), so the feature had not been tested at all; this entry supersedes those conclusions
- criteria: turn-jumper 9/9, others 6/6, 5/5, 10/10, 17/17, 4/4, 6/6, 1/1

| Commit | Description |
|------|------|
| 86d7045 | fix(client): light up on entering a conversation |
| e828738 | test: mount-window assertion moved to 4s |


## 2026-10-23T23:22:59+09:00

**Summary**: feat(client): the handle hugs the sidebar's right edge and follows its width

- the handle was pinned to the screen edge; it now sits on the element's edge
- inlineFirstPx() reads the first inline column; sync updates edge (no re-render when unchanged); the handle's left uses edge
- measured (headless 770x834, workspace source intercepted): sidebar open cols=280px with handle left=280; one click collapses to cols=0px with handle left=0
- **not done**: press-and-drag. That version (pointerdown/move/up) broke the component (the handle stopped rendering entirely) and was reverted; only the low-risk edge placement shipped
- criteria: rail-drawer 18/18, others 6/6, 5/5, 10/10, 4/4, 9/9, 6/6, 1/1

| Commit | Description |
|------|------|
| 58ca6ad | feat(client): handle hugs the sidebar edge |


## 2026-10-23T23:43:49+09:00

**Summary**: fix(client): the scroll listener moved to document capture, so one scroll lights the buttons

- symptom: after a refresh the buttons showed briefly, then never again until a session switch
- cause: scroll was bound to scrollBody, but the element that actually scrolls is not necessarily it (writing its scrollTop was already observed to be reverted, i.e. another layer owns scrolling). A finger scroll never reached the listener, so reveal never ran; a session switch remounts and shows the boot window again
- fix: listen for scroll on document at the capture phase (scroll does not bubble, but capture reaches any descendant), which also survives scroller replacement; the poll now only maintains ready and the first reveal
- measured (headless 770x834, source intercepted plus a real wheel event): handle present with left=280; after 4.5s visible=false; one wheel scroll visible=true; one click collapses to cols=0px and left=0
- criteria: turn-jumper 9/9, others 6/6, 5/5, 10/10, 18/18, 4/4, 6/6, 1/1

| Commit | Description |
|------|------|
| 27480b6 | fix(client): scroll listener on document capture |


## 2026-10-26T04:19:09+09:00

**Summary**: docs: the demo video is withdrawn and the repository is back to its earlier shape

- the video direction was dropped; per her choice, the three files under `docs/media/` (5.4MB total) and the 「Demo」 section in all four READMEs are removed together
- the clips remain recoverable from git history (before `bf3f301` / `07b8102`)
- criteria: the four READMEs keep the same `###` section count (10 each) and no longer reference `media/demo*`

| Commit | Description |
|------|------|
| (this one) | docs: withdraw the demo video |

