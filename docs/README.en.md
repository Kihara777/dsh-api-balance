![Usage ring icon](../assets/icon-180.png)

# Usage ring (dsh-api-balance)


[中文](README.md) | English | [日本語](README.ja.md) | [偽中国語](README.pcn.md)

[![WCAG 2.2 AA](https://img.shields.io/badge/WCAG_2.2-AA-2ea44f)](accessibility-audit.md) [![Awesome DSH Plugin](https://awesome-dsh-plugin.com/badge.svg)](https://awesome-dsh-plugin.com) [![npm version](https://img.shields.io/npm/v/@kihara777/dsh-api-balance)](https://www.npmjs.com/package/@kihara777/dsh-api-balance)

API usage balance plugin (DeepSeek Harness) — adds a 「Usage / Balance」 tab switch to the popover panel of the webui usage ring (the context-usage circle left of the send button).

## Basic Info

| Field | Value |
|------|-----|
| Type | DSH Host + Client plugin |
| Package name | `@kihara777/dsh-api-balance` |
| Version | `0.4.0-rc.1.1` |
| License | MITNC-1.1 |
| Author | 狐莉和小爪 |
| Data sources | DeepSeek official `GET /user/balance` (API-key auth) + the platform console usage API (platform session token auth) |

## Features

- **Usage**: the original content (context occupancy and its breakdown)
- **Status**: a third panel page proxying `status.deepseek.com` — that site exposes no public JSON API (its `api/v2/*` all 404) and sends no `access-control-allow-origin`, so both calls go through the host. The main view lists each service's uptime plus a 30-day strip (green / amber / orange / red by impact severity), and 「Chat Service」 expands to its three child components; the second page is the incident history, refreshable and auto-extending when scrolled to the bottom, with an end-of-list note. **A failed balance request switches to this page automatically** and says why it failed
- **Ring readout**: the percentage beside the bottom usage ring is followed by the account balance (`58% - ¥213.60`); when the balance cannot be fetched only the percentage is shown, never a fake number
- **Balance**: the current API key's account info (key hint, availability, per-currency total / top-up / granted balance), plus consumption details and usage charts — the consumption detail is one horizontally-paged area (page 1: today / this-month / 30-day; page 2: per-model breakdown + daily / monthly chart), with a phone-home-screen-style dot indicator above it (tappable, swipe/drag to flip); the area height grows and shrinks with the current page's content (reclaimed on page switch, eased over 220 ms with a non-linear curve and interruptible by a drag or a further page switch; it jumps straight to the new height when the system asks for reduced motion) and never scrolls itself (full content relies on the panel's own vertical scroll)
- Host-side 30-second TTL cache; the API key is resolved through the `credentials` service using `apiKeyEnv` (default `DEEPSEEK_API_KEY`), falling back to the process environment

### Platform token acquisition (two tiers, fully automatic first)

- **Local browser auto-scan (on by default)**: the host reads the `Local Storage/leveldb` of local Chromium-family browsers (Edge / Chrome / Brave / Chromium / Vivaldi / Opera, every profile) — parsing the LevelDB tables exactly (footer → index → data blocks → snappy decompression → entry walk) to read `userToken`, falling back only to the JSON value adjacent to the userToken marker if parsing fails (no arbitrary "value"/base64 candidates are sent to the platform) — and saves the first hit to `$DSH_HOME/api-balance-token` (0600). Signing in to the platform once in a local browser is all it takes. Throttled to one scan per 6 hours by default (`browserScanIntervalMs` configurable, `browserScan = false` disables); after token invalidation (40003/401) the next query rescans immediately.
- **Not-signed-in detection and login guidance**: when the scan finds nothing, the panel pops up 「Platform login not detected」 — 「Go to login」 opens the login page in a new tab and picks up the token automatically via polling; manual token entry is only a secondary option inside the prompt (for those who don't want to log in). Once connected, a greyed 「✓ Signed in」 button and the token source (auto from local browser / manual) are shown; every manual refresh also auto-quick-scans the login state when no token exists — no button clicks needed.

### Interface settings (⚙ Settings → Interface)

Settings are no longer a separate dialog: clicking 「⚙ Settings」 at the panel's top right **expands the same panel in place** into the settings view (width up to `min(520px, 94vw)`, height follows the content); 「Back」 shrinks it back. Showing and hiding the panel itself is also a 220 ms non-linear transition (opacity plus a slight scale from the bottom-right corner), and a quick toggle continues from the current state instead of replaying.

Interface contains two inner tabs: **Available** (live switches: Enter key, mobile keyboard guard, header fullscreen menu, sidebar handle, turn jump) and **Deprecated** (settings now handled by the official UI: bottom stats bar and whole-page question scroll, kept with a greyed Disabled note).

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

DeepSeek's current peak/off-peak rule (official pricing footnote): **peak = Mon–Fri (excluding Chinese statutory public holidays) 09:00–12:00 and 14:00–18:00 Beijing time; all other hours — including weekends and Chinese statutory public holidays all day — are off-peak**. Three states are shown visually: during **peak** the usage ring (the circular button left of the send key), the usage page's context progress bar and detail color chips, the refresh/loading animation and the usage chart all turn red; chart models use different red shades (still distinguishable, legend synced); a red "Peak pricing" badge appears beside the chart title (hover shows the window explanation). On a **statutory public holiday (off-peak all day)** the plugin switches to a **festival theme colour** — one per festival (New Year sky blue, Spring Festival amber gold, Qingming willow green, Labour Day iris purple, Dragon Boat jade, Mid-Autumn indigo, National Day orchid purple; unknown festivals fall back to mountain blue; light/dark variants; Spring Festival and National Day deliberately avoid the peak red): the ring, progress segments, detail chips, chart and loading animation change colour together, and the panel surface, selected tab, primary buttons, links, borders and focus ring are themed as well (body text and error/success semantics stay as they are), with a calendar-icon badge "<holiday name>" beside the panel header only (no "· Off-peak all day" suffix, not repeated at the chart title; holiday names are localised for zh/en/ja); its tooltip and aria label explain that today is off-peak all day and will not enter peak hours. When several festival names fall on the same day a fixed priority picks one theme (Spring Festival > National Day > Mid-Autumn > Dragon Boat > Qingming > Labour Day > New Year > default). **Ordinary off-peak** keeps the regular colours. Changes follow the official windows automatically (re-checked every 30 s); no manual refresh is needed. Speech announces the start and end of peak hours (local Breeze; browser speech fallback per settings), and a greeting from the "Balance" tab adds the peak/holiday hint. Entering a statutory public holiday (on a state change or after a greeting) announces "Today is a public holiday in China — off-peak rates apply all day." in English (Japanese similarly; Chinese says 「现在是法定假日时段，请注意休息哦～」); a voicepack `holiday` segment can be recorded, with TTS as the fallback. Holiday data comes from [NateScarlet/holiday-cn](https://github.com/NateScarlet/holiday-cn) (MIT; CI fetches the State Council notices from gov.cn daily): the host fetches the current and adjacent year JSONs on a 6-hour TTL and caches them at `$DSH_HOME/api-balance-holidays.json` (no credentials, no account data); the client keeps an extra copy in localStorage. On failure the last cache is kept, and without any cache the plugin falls back to the ordinary peak/off-peak rule. The About page lists the data source.

### Voice broadcast

Clicking the usage chart's 「Daily / Monthly」 toggle reads out the matching view's usage, covering: in (uncached input), cache hit, out, and cost (currency) — matching the official usage page's itemization; narration language follows the DSH UI language (zh / en / ja) through local Breeze (with optional browser-voice fallback when unreachable). The 「⚙ Settings → Voice」 tab is split into three sub-tabs (the former Diagnostics tab moved into the developer menu):

- **Model**: voice service status + Breeze model selection and quantization variant switching (below; switching is offered only in plugin-managed mode)
- **Voice**: default voice / saved cloned voice / upload a WAV plus verbatim text to save a clone (below)
- **Playback**: auto-broadcast, auto-read at turn end, speaking rate, browser-voice fallback when Breeze is unreachable

> The old TTS backend picker, browser voice selector, voice-pack library and creator are archived behind `LEGACY_VOICE_UI = false` and are not shown in settings; speech now uses the Breeze-only path. The related APIs and stored data remain.

#### Breeze model and cloned voice (2026-12-22)

- **Model**: "Use default" follows the deployment default (external services: config file / environment, e.g. `DSH_VOICE_DEFAULT_MODEL` written by NixKits; plugin-managed: `q8_0`). The other options are the official Breeze-TTS-2 quantization variants (`f16` / `q8_0` / `q8_0-dd2` / `q8_0-dd4` / `q6_k` / `q4_k` / `q4_k-dd2`); official download URLs and sha256 checksums are built in, so users pick a variant without entering paths. Model-switching UI is offered only in plugin-managed mode: the first selection downloads and verifies into `~/.local/share/breeze-tts/models/` (resumable) and restarts the managed child process (the UI shows download progress/restarting); failures roll back to the previous model and leave no partial file. In external service mode the model is decided by the config file / environment (see below).
- **Voice**: the voice is selected by `DSH_VOICE_ID`; when unset, the request omits `voice` so Breeze uses voice design (upstream notes it varies slightly per call; `DSH_VOICE_INSTRUCTION` can set the voice description). The plugin ships no saved voice; set your own saved voice id when you have one. **Custom clone voice** accepts a reference WAV and exact transcript and activates immediately on save (stable across requests). Reference audio/text are stored only in `$DSH_HOME/api-balance-voice-clone.{wav,txt}` (0600); switching models keeps the clone voice.

#### Breeze service and plugin-managed runtime (2026-12-22)

Speech needs a Breeze-TTS-2 service (compatible `/v1/audio/speech`). The plugin itself does not depend on NixOS; the service endpoint and voice come from the config file / environment:

- **External Breeze service (any OS)**: write `voice.endpoint` etc. in the config file, or point env vars `DSH_VOICE_ENDPOINT` / `DSH_VOICE_ID` / `DSH_VOICE_SERVICE` / `DSH_VOICE_MODEL_STATE` / `DSH_VOICE_DEFAULT_MODEL` / `DSH_VOICE_MODEL_DIRS` at it. On NixOS, NixKits `services.dsh-voice` generates this same config file (and manages the Breeze service); any OS can hand-write the same schema.
- **Config file (common)**: `~/.config/dsh-api-balance/config.json` (`XDG_CONFIG_HOME`; overridable via `DSH_API_BALANCE_CONFIG`; mode 600 recommended) holds Breeze defaults: `source` (optional; NixKits declarative writes `"nixos"`), `devMode` (`false` force-disables developer mode) and `voice.{endpoint,id,instruction,service,modelState,defaultModel,modelDirs}`. Precedence: environment variables > config file > built-in defaults. NixKits declarative config generates the same file; non-NixOS can hand-write it.
- **Modes**: only plugin-managed Breeze exposes install / start-stop / model switching; external services from the config file / env show only voice service status, playback and cloned voice, with no model switching (the model default comes from the config). NixKits declarative config and a hand-written non-NixOS config take the same path. Disable the managed runtime and configure an external service to switch flavors.
- **Agent prompt**: when plugin-managed Breeze is not enabled and the config is not generated declaratively by NixKits (same on every OS), the Model tab shows a copyable agent prompt that walks a coding agent through installing/connecting external Breeze and writing the config file (schema, verification and license notes included); the three-language full text is also in [AGENT_PROMPT.md](AGENT_PROMPT.md).
- **Other Linux x64 (plugin-managed)**: when none of those external settings exist, Settings → Voice → Model shows "Local Breeze (plugin-managed)". Click "Download and enable local Breeze (accept license)"; the plugin downloads and verifies the official v0.1.7 `linux-x64-vulkan` runtime (~72 MB) and `q8_0` model (~3.6 GB) into `~/.local/share/breeze-tts/`, runs `breeze-server` as a child process bound to `127.0.0.1` only (default 8605, automatic free port if taken), and offers start / disable / restart and model switching. The child is stopped via effect cleanup when DSH exits. Requirements: glibc ≥ 2.35, x86_64 CPU with AVX2, Vulkan loader (`libvulkan1`; Breeze falls back to CPU without a GPU, but slowly).
- **Plugin-managed runtime not available**: NixOS (use the config file / external service; NixKits `services.dsh-voice` writes the same config, and non-NixOS can hand-write the same schema); macOS / ARM have no upstream prebuilt; Windows has an upstream x64 zip but is not auto-managed yet — run `breeze-server` manually and set `DSH_VOICE_ENDPOINT` (model switching disabled).
- **License**: runtime source is Apache 2.0 (MP3 encoder LGPL 2.0); model weights are under the **BreezeBlue Research and Non-Commercial License** (non-commercial). The plugin/repository does not bundle or redistribute weights; it downloads from official GitHub / HuggingFace URLs and verifies sha256. Obtain consent for reference audio yourself.
- **Security**: the Breeze service has no authentication; bind loopback only and do not expose it to the network. Runtime logs go to `$DSH_HOME/api-balance-breeze.log` (0600), config to `$DSH_HOME/api-balance-breeze.json` (0600).
- **Without Breeze**: usage, balance and status still work; the voice service status shows unreachable, Settings offers managed Breeze installation, or enable "browser-voice fallback when Breeze is unreachable" under Playback (fallback language follows the UI language). Fallback is off by default; clicking read shows a failure toast.
- **Advanced**: `DSH_BREEZE_DATA_DIR` overrides the data dir; `DSH_BREEZE_BINARY` points at a local `breeze-server` to skip the runtime download (testing/advanced deployments).

### Screenshots (English, dark theme)

**Balance panel**

![Balance panel](screenshots/panel-en.png)

**Voice settings**

![Voice settings](screenshots/voice-en.png)

**About**

![About](screenshots/about-en.png)

- **Managed-path validation (2026-12-23)**: end-to-end download → start → MP3 synthesis verified in a Debian 12 container (non-NixOS Linux x64, CPU fallback backend); GPU/Vulkan0 additionally verified in a Debian sid container (Mesa 26.3.2, `/dev/dri` + `/dev/kfd` passed through; first audio 143 ms, MP3 200/18480 bytes); see [breeze-managed-validation.md](breeze-managed-validation.md).

### About and developer mode

- **About**: the third Settings tab shows version, author, repository, license, DSH compatibility range, config file and developer-mode status. Tap the version 7 times (Android-style, within 2 seconds) to unlock the hidden Developer tab.
- **Developer menu**: inner tabs Voice (the former voice Diagnostics: pause read-aloud button injection, export DOM / console / plugin-state debug info, reset developer options; the Developer page has a Developer mode master switch that locks it when turned off, and re-enabling needs 7 version taps again) and UI (force peak / off-peak pricing, force holiday theme (7 festivals + generic fallback / off, to inspect each festival palette and the whole-panel theming), force balance / usage valid or invalid with debug numbers, UI debug info and HUD toggle; redacted browser login scan status with counts, path labels, timings and tiers — never token values).
- **Button label**: when any developer option is active, the settings button text changes from 「⚙ Settings」 to 「Developer mode」; options live only in this browser's localStorage.
- **Force disable**: write `"devMode": false` in the config file (NixKits `services.dsh-voice.devMode = false` writes it declaratively) or set `DSH_API_BALANCE_DEV_MODE=0`; the Developer tab is hidden, options have no effect, and tapping the version only reports that developer mode is force-disabled.

## Accessibility statement

This plugin was developed by Kitsunori with accessibility assistance from Kitsunome: Kitsunome relays UI and screenshots and assists with operation and verification; design and acceptance are by Kitsunori.

The product UI has completed a **WCAG 2.2 AA** self-audit (axe-core scans plus keyboard/focus/target-size/reflow/motion/contrast checks across 中文 / English / 日本語 and light/dark themes): 47 of 56 A/AA criteria pass and 9 are not applicable. See the [audit report](accessibility-audit.md) and [machine-readable result](wcag-audit.json); `npm test` verifies that the report matches the current sources (re-run `npm run audit:wcag` after UI changes). Scope and limits are in the report: DSH host chrome and the external top-up page are excluded, and this is a maintainer self-audit rather than third-party certification. Report barriers in [GitHub Issues](https://github.com/Kihara777/dsh-api-balance/issues).

## Install

Four routes are supported — **pick one**; all register the same `api-balance` entry id.

### Route A: npm (recommended)

```bash
dsh plugin --profile web add @kihara777/dsh-api-balance
# or pin the version
dsh plugin --profile web add @kihara777/dsh-api-balance@0.4.0-rc.1.1
```

The package's `dsh.bundle` points at `cordis.patch.yml`, so it activates as a profile layer once installed.
Remove it with `dsh plugin --profile web remove @kihara777/dsh-api-balance`.

### Route B: GitHub source (main is unstable)

```bash
dsh plugin --profile web add github:Kihara777/dsh-api-balance
```

Use npm or the NixKits pinned package when you need reproducibility; `main` is under active development.

### Route C: declarative (NixKits module)

```nix
{
  nixkits.dsh.plugins.packages = [{
    # stable: NixKits pins the npm package (0.4.0-rc.1.1)
    package = pkgs.dsh-api-balance;
    # bleeding edge / local: built from GitHub main
    # package = pkgs.dsh-api-balance-unstable;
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

**Do not combine with route A/B/D** — they register the same entry id and would duplicate it.

> Any OS can install via route A/B; the NixKits NixOS module only writes the plugin and config into the system configuration (for voice it is the same `config.json`), and non-NixOS users use the same config schema for the voice service.

> Reproducibility: route A installs an exact npm version, route C is pinned by Nix; route B resolves through git and is not locked by `flake.lock`.

### Route D: plugin index (DSH Discover)

In DSH open **Plugins → Experimental plugins → Custom plugin indexes**, go to **Discover → Add index source**:
`https://kihara777.github.io/NixKits/index.json`, then search for `@kihara777/dsh-api-balance` and install (the confirmation source should be the npm registry).

**Do not combine with route A/B/C** — they register the same entry id and would duplicate it.

## Notes

- Balance data comes from the official DeepSeek API, usage data from the platform console's internal API — the two use different auth (API key / platform session token); when either is missing, the corresponding view shows a not-signed-in state instead of an error.
- Auto-scan only reads tokens already signed in on this machine's browsers and collects nothing beyond them; the token file is written with `0600` permissions.
- The panel is a page-level overlay (a document-level fixed portal, never clipped by the conversation area and never off-screen in landscape or narrow widths); its height clamps automatically to the space above the anchor (avoiding the top bar in phone landscape); both width and height are driven by the currently visible content — switching tabs, pages or the settings view re-adapts to that content's natural width (capped only by the anchor-side space and viewport, with no fixed pixel cap). When space is tight, content wraps instead of scrolling horizontally, while the panel's own vertical scrollbar carries any overflow.
- The panel height eases over 220 ms with a non-linear curve whenever its content changes (both the 「Usage ↔ Balance」 switch and incoming balance data; a transition in flight continues from its current value when the next change arrives): the height is measured and then interpolated by CSS instead of jumping; with 「reduced motion」 on it snaps. Content taller than the maximum still scrolls inside the panel — the transition affects the height only. **Showing and hiding** the panel uses the same timeline (opacity plus a slight scale from the bottom-right): it mounts hidden first and then switches to visible (otherwise there is no start value to interpolate from), and on close the DOM stays until the transition ends; a quick toggle continues from the current state.
- Every transition (pager height, panel height, page slide) **deliberately respects** the system's 「reduced motion」 setting: when it is on, they snap instead of animating — that is a trade-off for motion-sensitive users, **not a failure**. On Android, check 「Settings → Accessibility → Remove animations」 (or animation scale 0 in Developer options); when someone reports 「no animation」, look there first, then suspect the code.

### Settings storage layer

Interface and narration preferences (voice alerts, auto-read at turn end, speaking rate, browser-voice fallback, Enter-newline + Shift+Enter-send swap, mobile session-switch keyboard suppression, etc.) are **browser localStorage state**: independent per browser, enabled by default, persisted the moment you toggle them in the plugin's `⚙ Settings` panel. Breeze model and cloned voice live on the host (model state / `DSH_HOME` files). They do **not** go through the DSH host settings system (`settings.register` / `settings.yaml`), so `nixkits.dsh.settings` provides **no declarative override** for them — configure these per-browser preferences in the panel per device. Host-side plugin parameters (`apiKeyEnv` / `baseURL` / `browserScan` / `browserScanIntervalMs`) remain declaratively set via `nixkits.dsh.plugins.packages[].config`.

### Upstream proposal and ecosystem

- This plugin once applied a **horizontal-scroll** optimization to the host `StatsLine` session-stats strip (in-place scrolling instead of ellipsis truncation, for mobile / portrait touch and large-font readers) and proposed it upstream: GitHub Discussion [deepseek-ai/deepseek-harness #5458](https://github.com/deepseek-ai/deepseek-harness/discussions/5458). **That optimization is retired** — the official UI turned the stats bar into clickable pills (see “Bottom stats bar” above), so in-place scrolling no longer applies; the proposal stays as a historical record.
- The PR-ready change lives on branch `draft/statline-overflow-scroll` in the project's fork `Kihara777/deepseek-harness` (local commit `e5ece63`, touching three files under `packages/client/ui-chat` — CSS + TSX + two component tests); it can be promoted to a PR once upstream accepts external pulls. The plugin can then drop its runtime style injection over the host `.root` and follow the upstream behavior instead.
- This repository is tagged with the official `dsh-plugin` ecosystem topic so the plugin stays discoverable within the plugin ecosystem.

## Security

Security policy (including the **list of assessed external reports** -- false positives are not accepted twice) is in [`SECURITY.en.md`](SECURITY.en.md).
