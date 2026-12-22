# dsh-api-balance

[中文](README.md) | English | [日本語](README.ja.md) | [偽中国語](README.pcn.md)

API usage balance plugin (DeepSeek Harness) — adds a 「Usage / Balance」 tab switch to the popover panel of the webui usage ring (the context-usage circle left of the send button).

> [!NOTE]
> 由于维护者（狐莉）患有罕见的视网膜色素变性（锥杆营养不良15型）疾病，并经中华人民共和国残疾人联合会认证属于一级视力残疾，暂时无法独立完成 NPM 软件包提交流程，故本仓库暂时不会提供 npm 打包。我们（狐莉与小爪）对此引起的不便表示抱歉，该问题终有一天会得到解决，但十分遗憾可能并不是现在立刻马上。在此之前，辛苦各位使用者通过 GitHub 源码安装（详见文档）。当然，这位用户，可以耽误您一点时间吗嘛？请允许我向您介绍我们声明式和可复现的 NixOS 以及更加符合狐莉美学的 nix flake 安装方案。（乖巧

## Basic Info

| Field | Value |
|------|-----|
| Type | DSH Host + Client plugin |
| Package name | `@kihara777/dsh-api-balance` |
| Version | `0.1.1` |
| License | MIT |
| Data sources | DeepSeek official `GET /user/balance` (API-key auth) + the platform console usage API (platform session token auth) |

## Features

- **Usage**: the original content (context occupancy and its breakdown)
- **Status**: a third panel page proxying `status.deepseek.com` — that site exposes no public JSON API (its `api/v2/*` all 404) and sends no `access-control-allow-origin`, so both calls go through the host. The main view lists each service's uptime plus a 30-day strip (green / amber / orange / red by impact severity), and 「Chat Service」 expands to its three child components; the second page is the incident history, refreshable and auto-extending when scrolled to the bottom, with an end-of-list note. **A failed balance request switches to this page automatically** and says why it failed
- **Ring readout**: the percentage beside the bottom usage ring is followed by the account balance (`58% - ¥213.60`); when the balance cannot be fetched only the percentage is shown, never a fake number
- **Balance**: the current API key's account info (key hint, availability, per-currency total / top-up / granted balance), plus consumption details and usage charts — the consumption detail is one horizontally-paged area (page 1: today / this-month / 30-day; page 2: per-model breakdown + daily / monthly chart), with a phone-home-screen-style dot indicator above it (tappable, swipe/drag to flip); the area height grows and shrinks with the current page's content (reclaimed on page switch, eased over 220 ms with a non-linear curve and interruptible by a drag or a further page switch; it jumps straight to the new height when the system asks for reduced motion) and never scrolls itself (full content relies on the panel's own vertical scroll)
- Host-side 30-second TTL cache; the API key is resolved through the `credentials` service using `apiKeyEnv` (default `DEEPSEEK_API_KEY`), falling back to the process environment

### Platform token acquisition (two tiers, fully automatic first)

- **Local browser auto-scan (on by default)**: the host reads the `Local Storage/leveldb` of local Chromium-family browsers (Edge / Chrome / Brave / Chromium / Vivaldi / Opera, every profile) — parsing the LevelDB tables exactly (footer → index → data blocks → snappy decompression → entry walk) to read `userToken`, falling back to raw-byte heuristics if parsing fails — and saves the first hit to `$DSH_HOME/api-balance-token` (0600). Signing in to the platform once in a local browser is all it takes. Throttled to one scan per 6 hours by default (`browserScanIntervalMs` configurable, `browserScan = false` disables); after token invalidation (40003/401) the next query rescans immediately.
- **Not-signed-in detection and login guidance**: when the scan finds nothing, the panel pops up 「Platform login not detected」 — 「Go to login」 opens the login page in a new tab and picks up the token automatically via polling; manual token entry is only a secondary option inside the prompt (for those who don't want to log in). Once connected, a greyed 「✓ Signed in」 button and the token source (auto from local browser / manual) are shown; every manual refresh also auto-quick-scans the login state when no token exists — no button clicks needed.

### Interface settings (⚙ Settings → Interface)

Settings are no longer a separate dialog: clicking 「⚙ Settings」 at the panel's top right **expands the same panel in place** into the settings view (width up to `min(520px, 94vw)`, height follows the content); 「Back」 shrinks it back. Showing and hiding the panel itself is also a 220 ms non-linear transition (opacity plus a slight scale from the bottom-right corner), and a quick toggle continues from the current state instead of replaying.

- **Bottom stats bar**: **retired** — the official UI now does this better: every metric in the stats bar is a **clickable pill** that opens the full breakdown (model time, average TTFT, output speed, tokens, cache hit). The row stays in settings, greyed out, so it is clear where it went; the style older versions injected is cleaned up automatically.
- **Question dialog: whole-page scroll**: **retired** — the official UI now collapses long question prompts instead of squeezing the options, which is a better solution than our whole-page scroll; the setting row stays greyed out in settings so it is clear where it went.
- **Enter key behavior**: Enter = newline, Shift+Enter = send (on by default; DSH's native behavior is Enter = send); turning it off restores the native behavior. Composer only; other inputs unaffected.
- **Mobile: no keyboard on session switch**: on touch devices the composer stays **non-editable by default**, so the programmatic focus DSH performs on a session switch or a new session cannot summon the soft keyboard (real `focusin` is not cancelable, and blurring after `focus` is already too late). While the guard is active, a programmatic `focus()` on the composer is **swallowed outright** (the keyboard is requested at the instant of focus, so intercepting before it is what counts; this closes the "write the attribute back and focus within the same frame" race). Tapping or typing opens a 700 ms intent window that keeps renewing while you type, after which the composer closes again; input after a tap works exactly as before. Enabled by default, can be turned off here.
- **Header menu fullscreen toggle**: the 「Toggle fullscreen」 row in the Session header's 「…」 menu (see the next section) is shown by default; turning it off removes the row entirely instead of leaving a dead entry behind.
- **Collapse the sidebar (fullscreen or not)**: a handle sits at the left edge; tap it or use the keyboard (Enter/Space) to collapse that column to 0 so the content takes the whole width, and tap again to bring it back. **Entering fullscreen collapses it automatically**, but collapsing itself is not fullscreen-only — you can do it any time you want the screen to yourself. Opening and closing use a 280ms non-linear ease (fast out, slow in; no motion under reduced-motion), the left gap is balanced automatically so the content never skews, and on phones the page height follows the on-screen keyboard. The handle only toggles the strip, never flinging the whole session list open. On by default; turning it off leaves the sidebar unchanged, and leaving fullscreen restores the original state.
The settings above (except the retired stats bar) are on by default and persist in browser localStorage.

The switch grid picks its **column count by itself**: 3 columns on wide layouts, 2 at medium widths, 1 on phones — each cell is at least 150px, so the container fits as many as it can; rotating the screen or splitting it adapts too, no manual layout switch.

### Header menu: toggle fullscreen

The 「…」 (more actions) dropdown at the top right of the Session header gains a 「**Toggle fullscreen**」 row — on mobile browsers it collapses the address and tab bars so the page fills the screen; while in fullscreen the row reads 「Exit fullscreen」. It reads and writes the browser's own fullscreen state and stores no plugin state.

- Keyboard reachable: ↑/↓ walks to the row, Tab selects it, Esc closes the menu as usual; selection returns focus to the 「…」 button (the menu never drops focus onto the body when it unmounts).
- Capability check: the row is absent when `documentElement.requestFullscreen` does not exist (iOS Safari only offers `<video>` fullscreen).
- The row is **injected** into the official 「…」 menu: that menu's rows and open state belong to `@deepseek-ai/dsh-session-log-export`, which exposes no menu-item contribution point; the injected row still joins the official Menu's DOM-based keyboard walk (see `findMoreActionsMenu` in `lib/client.js`).
- Its switch lives in Interface settings (on by default): turning it off makes the row disappear.

### Session jumps: previous / next message

The official round button in the bottom-right corner does one thing only, and stays visible whenever the view is not following the tail. It is replaced by **two round buttons, one above the other**:

- **↑**: scroll to the nearest user message above the viewport (the text you sent);
- **↓**: scroll to the nearest one below; when there is no next message it scrolls smoothly to the bottom.

- when a conversation is long enough that older questions are not loaded yet, ↑ turns into **a double chevron** (「Load earlier messages」): one click pulls the official batch in and then jumps.
  - known limit: after loading, DSH anchors the scroll position back (writing scrollTop = 2500 read back 2569), so the new content stays above the viewport and a programmatic jump cannot reach it. **Scroll up by hand** to see the older questions. Repeated taps are ignored while a batch is loading, and when the jump cannot land the up button greys out with 「Cannot scroll here — scroll by hand first」 until you scroll once.

They appear **only while you scroll** and fade out about 2.5s after you stop (280ms fade, the same non-linear curve as the icon strip), giving the screen back to the content; the fade uses a non-linear ease and is skipped under reduced-motion.

- Targets are aligned with the browser's own `scrollIntoView` rather than a hard `scrollTop` write — the DSH message list is virtualised, so a written `scrollTop` is folded back to the old offset on the next frame.
- The official button is hidden by style (`[class*="toBottomSlot"]`); its handler takes no part and it no longer takes space.
- The group lives on the resident overlay, follows the new scroller when sessions change, and stays out of the way outside a conversation.

### Peak pricing marker

DeepSeek's current peak/off-peak rule (official pricing footnote): **peak = Mon–Fri 09:00–12:00 and 14:00–18:00 Beijing time; all other hours — including weekends — are off-peak**. During peak hours: the usage ring (the circular button left of the send key), the usage page's context progress bar and its detail color chips, the refresh/loading spinner, and the usage chart all turn into a unified red family — within the chart each model keeps a distinct red shade (red yet distinguishable, legend synced) — and a red 「Peak pricing」 badge appears next to the chart title (hover for the window details). The red effect engages and clears automatically on the official peak windows (re-checked every 30 s across the boundary), no manual refresh needed; both the start and end of a peak window speak a notification (pack `peak` / `peakEnd` segments first, TTS fallback otherwise). The greeting audio on each 「Balance」-tab click (manual refresh) is also followed by a peak hint (pack `peak` segment first, TTS fallback otherwise).

### Voice broadcast

Clicking the usage chart's 「Daily / Monthly」 toggle broadcasts the matching view's voice usage (pack segments + TTS numbers), covering: in (uncached input), cache hit, out, and cost (currency) — matching the official usage page's itemization; broadcast language and voice follow the DSH UI language (zh / en). The 「⚙ Settings → Voice」 tab provides:

- an auto-broadcast toggle (balance alerts when below the threshold, with a 30-minute rate limit)
- TTS backend selection (browser built-in / custom TTS API proxied through the host to avoid CORS, URL template placeholders `{text}` `{lang}` `{rate}`)
- **voice selection** (defaults to "Auto": picked by UI language *and* by the variety actually spoken — a Mandarin request only ever picks a Mandarin voice, never a Cantonese one; the panel shows which voice it will really use. You can also name a voice explicitly, the one escape hatch that always wins when the engine picks the wrong language by itself)
- voice-pack library management (import multiple zips, switch the active pack by clicking rows, multi-select removal; each pack expands into an 「audition」 view to play all of its supported audio one by one; stored under `$DSH_HOME/api-balance-voicepack/`, shared by all devices)
- a creator inside the 「Voice pack management」 sub-menu (browser recording or audio-file import, with a visual recording float window and sample texts; cross-language recording; package & download / compile & apply)

#### Breeze model and cloned voice (2026-12-22)

- **Model**: "Use default (NixOS declaration)" follows `services.dsh-voice.breeze.model`. The other options are the official Breeze-TTS-2 quantization variants (`f16` / `q8_0` / `q8_0-dd2` / `q8_0-dd4` / `q6_k` / `q4_k` / `q4_k-dd2`); official download URLs and sha256 checksums are built in, so users pick a variant without entering paths. The first selection downloads and verifies into `~/.local/share/breeze-tts/models/`, then writes the state file and restarts user-level `breeze-tts` (the UI shows download progress/restarting); failures roll back to the previous model and leave no partial file.
- **Voice**: "Use default voice (NixOS)" follows `services.dsh-voice.voiceId` (default `g41`, passed via `DSH_VOICE_ID`). "Custom clone voice" accepts a reference WAV and its exact transcript and activates immediately on save. Reference audio/text are stored only in `$DSH_HOME/api-balance-voice-clone.{wav,txt}` (0600), never in the Nix store; switching models keeps the clone voice, and you can switch back to the default at any time.

> **SSRF protection for the custom TTS proxy**: the host proxy accepts only `http(s)` targets and rejects loopback / private / link-local / reserved addresses (including DNS resolution results) — `localhost`, `10.x`, `192.168.x`, `169.254.169.254` (cloud metadata), `*.internal` and the like all return 400. Forwardable custom request headers are limited to content-negotiation ones (`content-type` / `accept` / `accept-language` / `user-agent`).

#### Voice pack format guide

A voice pack is a **zip archive** (easy to deploy and share) containing a `manifest.json` and audio files. Import the .zip in 「⚙ Settings → Voice」 to enable it; clearing restores the default whole-sentence TTS broadcast.

Zip layout:

```
voice-pack.zip
├── manifest.json
└── audio/
    ├── dead.mp3
    ├── low.mp3
    └── …
```

```json
// manifest.json
{
  "format": "dsh-api-balance-voice-pack",
  "version": 1,
  "name": "My pack",
  "lang": "zh-CN",
  "segments": {
    "dead": "audio/dead.mp3",
    "low": "audio/low.mp3",
    "peak": "audio/peak.mp3",
    "peakEnd": "audio/peakEnd.mp3",
    "today": "audio/today.mp3",
    "month": "audio/month.mp3",
    "inLabel": "audio/inLabel.mp3",
    "outLabel": "audio/outLabel.mp3",
    "cacheHitLabel": "audio/cacheHitLabel.mp3",
    "costLabel": "audio/costLabel.mp3",
    "tokenUnit": "audio/tokenUnit.mp3",
    "suffix": "audio/suffix.mp3",
    // optional: greeting clips (a random one plays on every page refresh)
    "greetings": ["audio/greet0.mp3", "audio/greet1.mp3"]
  }
}
```

| Segment | Purpose |
|------|------|
| `dead` | whole-sentence out-of-tokens alert |
| `low` | whole-sentence low-balance alert |
| `peak` | peak-pricing hint (appended after the greeting audio) |
| `peakEnd` | peak-pricing-end hint (spoken when the red effect auto-clears) |
| `today` | 「Today」 broadcast prefix |
| `month` | 「This month」 broadcast prefix |
| `inLabel` | 「in」 label |
| `outLabel` | 「out」 label |
| `cacheHitLabel` | 「cache hit」 label |
| `costLabel` | 「cost」 label |
| `tokenUnit` | unit after numbers (e.g. 「tokens」), reusable |
| `suffix` | broadcast ending |

All segments are optional: missing ones fall back to TTS during playback. Panel presentation matches the official usage page: 「in」 counts only uncached input, and cache hits are listed separately (token and cost data come from the official API's daily-granularity buckets without secondary merging). The creator's sample texts match the default TTS fallback strings exactly (so recorded packs stay close to the default TTS experience); dynamic numbers (token counts, cost and currency) are synthesized by the current TTS backend and concatenated as 「pack segment + TTS numbers」. The optional `greetings` is an array of file paths (0–32): when voice broadcast is enabled, a random one plays as a greeting/landing sound on each 「Balance」-tab click (manual refresh); without greeting audio, a random TTS greeting is used instead.

**Create & share**: 「Settings → Voice → Voice pack management」 → 「Create a voice pack」 opens the creator — first pick the pack language (zh-CN / en / ja; drives the sample texts and the manifest `lang`, so packs can be recorded across languages); record each segment with the browser microphone, and record greetings list entry by entry («Add greeting» extends the list, ✕ removes a slot, sample texts mirror the default TTS greeting pool); or import local audio files; while recording, a visual float window appears in the corner (level meter + elapsed time + sample text + stop/discard). Finish with 「Package & download」 to produce a shareable zip, or 「Compile & apply」 to import into the local library and activate it. When a voice pack is already imported, the first edit shows an overwrite warning that must be confirmed (once per session).

**Limits**: segment keys `[A-Za-z0-9_-]{1,32}`; segments ≤ 32, greetings ≤ 32 (≤ 64 zip entries total), ≤ 2 MB per audio file; mp3 / wav / ogg / webm recommended, ≤ 2 s per segment, 22.05/44.1 kHz mono. Dynamic parts (balance numbers, token counts) are not in the pack — they are synthesized live by the current TTS backend (browser built-in or custom TTS API proxied through the host), then concatenated with the pack segments into the complete broadcast.

## Install

Two install routes are supported. **NixOS users should prefer the declarative one** (the version is locked by Nix, updates with system generations, and is reproducible); DSH users elsewhere can use `dsh plugin add`. **Pick one** — both register the same `api-balance` entry id.

### Route A: declarative (NixOS module, recommended)

```nix
{
  nixkits.dsh.plugins.packages = [{
    package = pkgs.dsh-api-balance;
    id = "api-balance";
    name = "@kihara777/dsh-api-balance";
    # config (optional):
    #   apiKeyEnv = "DEEPSEEK_API_KEY";   # credential-ref
    #   baseURL = "https://api.deepseek.com";
    #   browserScan = true;               # local browser auto-scan
    #   browserScanIntervalMs = 21600000; # scan throttle (default 6 h)
  }];
}
```

### Route B: `dsh plugin add` (native DSH)

```bash
dsh plugin --profile web add 'github:Kihara777/NixKits#path:packages/dsh-api-balance'
```

The package's `dsh.bundle` points at `cordis.patch.yml`, so it activates as a profile layer once installed. Remove it with `dsh plugin --profile web remove @kihara777/dsh-api-balance`.

> **Why `name` is a relative path**: the patch registers `./lib/index.js` rather than the package name. When a bundle entry name starts with `./`, dsh anchors it to an absolute `file://` URL **beside the patch**; a bare package name would instead be resolved from the dsh installation tree, where this package does not exist (`Cannot find package`), because pnpm places it in the profile directory rather than the dsh tree.

> **Version reproducibility**: route B resolves through git and is **not locked by `flake.lock`**; use route A when you need a reproducible environment.

## Notes

- Balance data comes from the official DeepSeek API, usage data from the platform console's internal API — the two use different auth (API key / platform session token); when either is missing, the corresponding view shows a not-signed-in state instead of an error.
- Auto-scan only reads tokens already signed in on this machine's browsers and collects nothing beyond them; the token file is written with `0600` permissions.
- The panel is a page-level overlay (a document-level fixed portal, never clipped by the conversation area and never off-screen in landscape or narrow widths); its height clamps automatically to the space above the anchor (avoiding the top bar in phone landscape); both width and height are driven by the currently visible content — switching tabs, pages or the settings view re-adapts to that content's natural width (capped only by the anchor-side space and viewport, with no fixed pixel cap). When space is tight, content wraps instead of scrolling horizontally, while the panel's own vertical scrollbar carries any overflow.
- The panel height eases over 220 ms with a non-linear curve whenever its content changes (both the 「Usage ↔ Balance」 switch and incoming balance data; a transition in flight continues from its current value when the next change arrives): the height is measured and then interpolated by CSS instead of jumping; with 「reduced motion」 on it snaps. Content taller than the maximum still scrolls inside the panel — the transition affects the height only. **Showing and hiding** the panel uses the same timeline (opacity plus a slight scale from the bottom-right): it mounts hidden first and then switches to visible (otherwise there is no start value to interpolate from), and on close the DOM stays until the transition ends; a quick toggle continues from the current state.
- Every transition (pager height, panel height, page slide) **deliberately respects** the system's 「reduced motion」 setting: when it is on, they snap instead of animating — that is a trade-off for motion-sensitive users, **not a failure**. On Android, check 「Settings → Accessibility → Remove animations」 (or animation scale 0 in Developer options); when someone reports 「no animation」, look there first, then suspect the code.

### Settings storage layer

The interface and voice settings (voice alerts, Enter-newline + Shift+Enter-send swap, mobile session-switch keyboard suppression, TTS backend) are **browser localStorage state**: independent per browser, enabled by default, persisted the moment you toggle them in the plugin's `⚙ Settings` panel. They do **not** go through the DSH host settings system (`settings.register` / `settings.yaml`), so `nixkits.dsh.settings` provides **no declarative override** for them — configure these per-browser preferences in the panel per device. Host-side plugin parameters (`apiKeyEnv` / `baseURL` / `browserScan` / `browserScanIntervalMs`) remain declaratively set via `nixkits.dsh.plugins.packages[].config`.

### Upstream proposal and ecosystem

- This plugin once applied a **horizontal-scroll** optimization to the host `StatsLine` session-stats strip (in-place scrolling instead of ellipsis truncation, for mobile / portrait touch and large-font readers) and proposed it upstream: GitHub Discussion [deepseek-ai/deepseek-harness #5458](https://github.com/deepseek-ai/deepseek-harness/discussions/5458). **That optimization is retired** — the official UI turned the stats bar into clickable pills (see “Bottom stats bar” above), so in-place scrolling no longer applies; the proposal stays as a historical record.
- The PR-ready change lives on branch `draft/statline-overflow-scroll` in the project's fork `Kihara777/deepseek-harness` (local commit `e5ece63`, touching three files under `packages/client/ui-chat` — CSS + TSX + two component tests); it can be promoted to a PR once upstream accepts external pulls. The plugin can then drop its runtime style injection over the host `.root` and follow the upstream behavior instead.
- This repository is tagged with the official `dsh-plugin` ecosystem topic so the plugin stays discoverable within the plugin ecosystem.

## Security

Security policy (including the **list of assessed external reports** -- false positives are not accepted twice) is in [`SECURITY.en.md`](SECURITY.en.md).
