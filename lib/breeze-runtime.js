/**
 * breeze-runtime — plugin-managed Breeze-TTS runtime for non-NixOS Linux.
 *
 * Downloads the official prebuilt Linux x64 binary, verifies its sha256,
 * extracts it under ~/.local/share/breeze-tts/runtime/<version>, and runs
 * `breeze-server` as a child process bound to loopback.  Model weights are
 * downloaded separately by the host plugin through the existing checked
 * download path; this module only decides which model file to pass at start.
 *
 * Scope: Linux x64 only (the upstream prebuilt exists only for linux-x64 and
 * windows-x64; NixOS uses NixKits' services.dsh-voice instead and is refused
 * unless DSH_BREEZE_BINARY points at a locally runnable binary).
 */
import {
  existsSync,
  statSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
  rmSync,
  renameSync,
  chmodSync,
  createWriteStream,
  readlinkSync,
} from "node:fs";
import { join, dirname, resolve } from "node:path";
import { createHash } from "node:crypto";
import { execFile, spawn } from "node:child_process";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import { createServer } from "node:net";
import { homedir } from "node:os";

export const BREEZE_RUNTIME_VERSION = "0.1.7";
export const BREEZE_RUNTIME_URL =
  `https://github.com/HoppouAI/Breeze-TTS-2.cpp/releases/download/v${BREEZE_RUNTIME_VERSION}/breeze-tts-2-v${BREEZE_RUNTIME_VERSION}-linux-x64-vulkan.tar.gz`;
/** sha256 of the official v0.1.7 linux-x64-vulkan tarball (same hash as NixKits). */
export const BREEZE_RUNTIME_SHA256 = "sha256-+v3nEO7pGQmgmrkKNsDTHIandCoIgljlxJ1Q4dhJ83Y=";
export const BREEZE_RUNTIME_BYTES = 72505162;
export const BREEZE_RUNTIME_DEFAULT_PORT = 8605;
export const BREEZE_RUNTIME_DEFAULT_MODEL = "q8_0";

function makeError(code, detail, params = {}) {
  const error = new Error(detail);
  error.code = code;
  error.params = params;
  return error;
}

export function detectNixOs() {
  try {
    if (existsSync("/etc/NIXOS")) return true;
  } catch {
    // ignore
  }
  try {
    return /(?:^|\n)ID=["']?nixos["']?(?:\n|$)/.test(readFileSync("/etc/os-release", "utf8"));
  } catch {
    return false;
  }
}

function isPidAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 1) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error?.code === "EPERM";
  }
}

function sleep(ms) {
  return new Promise((resolvePromise) => setTimeout(resolvePromise, ms));
}

function childExited(child) {
  return child === null || child.exitCode !== null || child.signalCode !== null;
}

/**
 * Create a managed Breeze runtime controller.  All I/O paths and process
 * hooks are injectable so the controller can be exercised without a real
 * Breeze binary or GPU.
 */
export function createBreezeRuntime(options = {}) {
  const dataDir = options.dataDir ?? join(homedir(), ".local/share/breeze-tts");
  const dshHome = options.dshHome ?? process.env.DSH_HOME ?? join(homedir(), ".dsh");
  const platform = options.platform ?? process.platform;
  const arch = options.arch ?? process.arch;
  const nixos = options.nixos ?? detectNixOs();
  const binaryOverride = String(options.binaryOverride ?? process.env.DSH_BREEZE_BINARY ?? "").trim();
  const env = options.env ?? process.env;
  const fetchImpl = options.fetchImpl ?? fetch;
  const spawnImpl = options.spawnImpl ?? spawn;
  const execFileImpl = options.execFileImpl ?? execFile;
  const modelPathFor = options.modelPathFor ?? (() => null);
  const checkEnvironment = options.checkEnvironment !== false;
  const autoRestart = options.autoRestart !== false;
  const healthTimeoutMs = options.healthTimeoutMs ?? 120_000;
  const restartBaseMs = options.restartBaseMs ?? 3_000;

  const configPath = options.configPath ?? join(dshHome, "api-balance-breeze.json");
  const pidPath = options.pidPath ?? join(dshHome, "api-balance-breeze.pid");
  const logPath = options.logPath ?? join(dshHome, "api-balance-breeze.log");
  const runtimeDir = join(dataDir, "runtime", BREEZE_RUNTIME_VERSION);
  const archivePath = join(dataDir, "runtime", `breeze-tts-2-v${BREEZE_RUNTIME_VERSION}-linux-x64-vulkan.tar.gz`);
  const voicesDir = join(dataDir, "voices");

  const state = {
    status: "idle", // idle | installing | starting | running | stopped | error
    pid: null,
    child: null,
    adopted: false,
    progress: null,
    error: null,
    errorCode: null,
    errorParams: null,
    lastBackend: null,
    logTail: [],
    stopping: false,
    disposed: false,
    startPromise: null,
    restartTimer: null,
    restartAttempts: 0,
    logStream: null,
    spawnError: null,
  };

  function defaultConfig() {
    return { enabled: false, port: BREEZE_RUNTIME_DEFAULT_PORT, model: "default", licenseAccepted: false };
  }

  function readConfig() {
    try {
      const raw = JSON.parse(readFileSync(configPath, "utf8"));
      if (raw === null || typeof raw !== "object") return defaultConfig();
      const port = Number.isInteger(raw.port) && raw.port >= 1024 && raw.port <= 65535
        ? raw.port
        : BREEZE_RUNTIME_DEFAULT_PORT;
      const model = typeof raw.model === "string" && /^[a-z0-9_.-]{1,32}$/i.test(raw.model)
        ? raw.model
        : "default";
      return {
        enabled: raw.enabled === true,
        port,
        model,
        licenseAccepted: raw.licenseAccepted === true,
      };
    } catch {
      return defaultConfig();
    }
  }

  function writeConfig(patch) {
    const next = { ...readConfig(), ...patch };
    mkdirSync(dirname(configPath), { recursive: true });
    writeFileSync(configPath, `${JSON.stringify(next, null, 2)}\n`, { mode: 0o600 });
    return next;
  }

  function supportInfo() {
    if (platform !== "linux" || arch !== "x64") {
      return { supported: false, reason: "platform", platform, arch, nixos };
    }
    if (nixos && binaryOverride === "") {
      return { supported: false, reason: "nixos", platform, arch, nixos };
    }
    return { supported: true, reason: null, platform, arch, nixos };
  }

  function binaryPath() {
    return binaryOverride !== "" ? resolve(binaryOverride) : join(runtimeDir, "breeze-server");
  }

  function isInstalled() {
    try {
      const stat = statSync(binaryPath());
      return stat.isFile();
    } catch {
      return false;
    }
  }

  function endpoint() {
    return `http://127.0.0.1:${readConfig().port}`;
  }

  function lastLogLine() {
    for (let i = state.logTail.length - 1; i >= 0; i -= 1) {
      if (state.logTail[i] !== "") return state.logTail[i];
    }
    return "";
  }

  function clearError() {
    state.error = null;
    state.errorCode = null;
    state.errorParams = null;
  }

  function fail(error) {
    const detail = String(error?.message ?? error);
    state.status = "error";
    state.error = detail;
    state.errorCode = typeof error?.code === "string" ? error.code : "managedStartFailed";
    state.errorParams = error?.params !== null && typeof error?.params === "object"
      ? error.params
      : { detail };
    state.progress = null;
  }

  function preflight() {
    const support = supportInfo();
    if (!support.supported) {
      throw makeError(
        support.reason === "nixos" ? "managedNixos" : "managedUnsupported",
        support.reason === "nixos"
          ? "NixOS: plugin-managed Breeze is not enabled here; use a config file / DSH_VOICE_ENDPOINT (NixKits services.dsh-voice writes the same config)"
          : `plugin-managed Breeze is not supported on ${platform}/${arch} (Linux x64 only)`,
        { platform, arch },
      );
    }
    if (!checkEnvironment) return;
    try {
      const report = process.report?.getReport?.();
      const glibc = report?.header?.glibcVersionRuntime;
      if (typeof glibc === "string" && glibc !== "") {
        const [major, minor] = glibc.split(".").map((part) => Number.parseInt(part, 10));
        if (Number.isFinite(major) && Number.isFinite(minor) && (major < 2 || (major === 2 && minor < 35))) {
          throw makeError("managedGlibcTooOld", `glibc ${glibc} is older than 2.35`, { version: glibc });
        }
      }
    } catch (error) {
      if (typeof error?.code === "string" && error.code.startsWith("managed")) throw error;
    }
    try {
      const cpuinfo = readFileSync("/proc/cpuinfo", "utf8");
      if (!/\bavx2\b/.test(cpuinfo)) {
        throw makeError("managedCpuUnsupported", "x86_64 CPU with AVX2 is required", {});
      }
    } catch (error) {
      if (typeof error?.code === "string" && error.code.startsWith("managed")) throw error;
    }
  }

  async function downloadRuntime() {
    mkdirSync(dirname(archivePath), { recursive: true });
    const partPath = `${archivePath}.part`;
    rmSync(partPath, { force: true });
    state.progress = { phase: "runtime-download", received: 0, total: BREEZE_RUNTIME_BYTES };
    const hash = createHash("sha256");
    let received = 0;
    let response;
    try {
      response = await fetchImpl(BREEZE_RUNTIME_URL, {
        redirect: "follow",
        signal: AbortSignal.timeout(30 * 60 * 1000),
      });
    } catch (error) {
      throw makeError("runtimeDownloadFailed", `download failed: ${String(error?.message ?? error)}`, {
        detail: String(error?.message ?? error),
      });
    }
    if (!response.ok || response.body === null) {
      throw makeError("runtimeDownloadHttp", `download failed: HTTP ${response.status}`, { status: response.status });
    }
    try {
      const meter = new Transform({
        transform(chunk, _encoding, callback) {
          hash.update(chunk);
          received += chunk.length;
          state.progress.received = received;
          callback(null, chunk);
        },
      });
      await pipeline(
        Readable.fromWeb(response.body),
        meter,
        createWriteStream(partPath, { mode: 0o600, flags: "w" }),
      );
    } catch (error) {
      rmSync(partPath, { force: true });
      throw makeError("runtimeDownloadFailed", `download failed: ${String(error?.message ?? error)}`, {
        detail: String(error?.message ?? error),
      });
    }
    if (received !== BREEZE_RUNTIME_BYTES) {
      rmSync(partPath, { force: true });
      throw makeError("runtimeSizeMismatch", `runtime size mismatch (${received} != ${BREEZE_RUNTIME_BYTES})`, {
        received,
        expected: BREEZE_RUNTIME_BYTES,
      });
    }
    const digest = `sha256-${hash.digest("base64")}`;
    if (digest !== BREEZE_RUNTIME_SHA256) {
      rmSync(partPath, { force: true });
      throw makeError("runtimeChecksumMismatch", "runtime checksum mismatch", {
        expected: BREEZE_RUNTIME_SHA256,
        got: digest,
      });
    }
    renameSync(partPath, archivePath);
  }

  function extractRuntime() {
    state.progress = { phase: "runtime-extract", received: BREEZE_RUNTIME_BYTES, total: BREEZE_RUNTIME_BYTES };
    const tempDir = `${runtimeDir}.tmp-${process.pid}-${Date.now()}`;
    mkdirSync(tempDir, { recursive: true });
    return new Promise((resolvePromise, rejectPromise) => {
      execFileImpl(
        "tar",
        ["-xzf", archivePath, "-C", tempDir, "--strip-components=1", "--no-same-owner"],
        { timeout: 120_000, maxBuffer: 4 * 1024 * 1024 },
        (error, _stdout, stderr) => {
          if (error) {
            rmSync(tempDir, { recursive: true, force: true });
            rejectPromise(makeError("runtimeExtractFailed", `extract failed: ${String(stderr || error.message || error).trim()}`, {
              detail: String(stderr || error.message || error).trim(),
            }));
            return;
          }
          try {
            const extractedBinary = join(tempDir, "breeze-server");
            if (!existsSync(extractedBinary)) {
              throw makeError("runtimeExtractFailed", "breeze-server was not found in the runtime archive", {});
            }
            for (const name of ["breeze-server", "breeze-cli", "breeze-convert", "breeze-quantize"]) {
              const file = join(tempDir, name);
              if (existsSync(file)) chmodSync(file, 0o755);
            }
            mkdirSync(dirname(runtimeDir), { recursive: true });
            rmSync(runtimeDir, { recursive: true, force: true });
            renameSync(tempDir, runtimeDir);
            rmSync(archivePath, { force: true });
            resolvePromise();
          } catch (innerError) {
            rmSync(tempDir, { recursive: true, force: true });
            rejectPromise(innerError);
          }
        },
      );
    });
  }

  async function ensureRuntimeInstalled() {
    preflight();
    if (isInstalled()) return;
    if (binaryOverride !== "") {
      throw makeError("runtimeMissing", `BREEZE_BINARY override does not exist: ${binaryOverride}`, {});
    }
    try {
      await downloadRuntime();
      await extractRuntime();
    } finally {
      state.progress = null;
    }
  }

  function rotateLog() {
    try {
      mkdirSync(dirname(logPath), { recursive: true });
      const stat = statSync(logPath);
      if (stat.size > 5 * 1024 * 1024) {
        rmSync(`${logPath}.old`, { force: true });
        renameSync(logPath, `${logPath}.old`);
      }
    } catch {
      // no existing log
    }
  }

  function appendLogLine(line) {
    if (line === "") return;
    state.logTail.push(line);
    if (state.logTail.length > 40) state.logTail.shift();
    const match = line.match(/backend:\s*([A-Za-z0-9_]+)/);
    if (match !== null) state.lastBackend = match[1];
  }

  function attachOutput(child) {
    rotateLog();
    mkdirSync(dirname(logPath), { recursive: true });
    const stream = createWriteStream(logPath, { flags: "a", mode: 0o600 });
    state.logStream = stream;
    let pending = "";
    const onData = (chunk) => {
      const text = String(chunk);
      try {
        stream.write(text);
      } catch {
        // logging must never break the server
      }
      pending += text;
      const lines = pending.split(/\r?\n/);
      pending = lines.pop() ?? "";
      if (pending.length > 8192) pending = pending.slice(-8192);
      for (const line of lines) appendLogLine(line);
    };
    child.stdout?.on("data", onData);
    child.stderr?.on("data", onData);
  }

  function readPidFile() {
    try {
      const pid = Number.parseInt(readFileSync(pidPath, "utf8").trim(), 10);
      return Number.isInteger(pid) && pid > 1 ? pid : null;
    } catch {
      return null;
    }
  }

  function pidIsManaged(pid) {
    if (binaryOverride !== "" || !Number.isInteger(pid)) return false;
    try {
      const exe = readlinkSync(`/proc/${pid}/exe`);
      return resolve(exe) === resolve(binaryPath());
    } catch {
      return false;
    }
  }

  async function waitPidGone(pid, timeoutMs) {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      if (!isPidAlive(pid)) return true;
      await sleep(100);
    }
    return !isPidAlive(pid);
  }

  async function killPid(pid) {
    if (!isPidAlive(pid)) return;
    try {
      process.kill(pid, "SIGTERM");
    } catch {
      return;
    }
    if (await waitPidGone(pid, 5_000)) return;
    try {
      process.kill(pid, "SIGKILL");
    } catch {
      // already gone
    }
    await waitPidGone(pid, 2_000);
  }

  async function tryAdopt() {
    const pid = readPidFile();
    if (pid === null) return false;
    if (binaryOverride !== "" || !pidIsManaged(pid)) {
      rmSync(pidPath, { force: true });
      return false;
    }
    const url = endpoint();
    try {
      const response = await fetchImpl(`${url}/health`, { signal: AbortSignal.timeout(1_500) });
      if (response.ok) {
        state.pid = pid;
        state.adopted = true;
        state.child = null;
        state.status = "running";
        try {
          const tail = readFileSync(logPath, "utf8").split(/\r?\n/).slice(-200);
          for (const line of tail) appendLogLine(line);
        } catch {
          // lint-free: log may not exist yet
        }
        return true;
      }
    } catch {
      // health failed: treat the persisted PID as stale below
    }
    await killPid(pid);
    rmSync(pidPath, { force: true });
    return false;
  }

  function portFree(port) {
    return new Promise((resolvePromise) => {
      const server = createServer();
      server.once("error", () => resolvePromise(false));
      server.listen(port, "127.0.0.1", () => {
        server.close(() => resolvePromise(true));
      });
    });
  }

  async function choosePort(preferred) {
    for (let port = preferred; port < preferred + 30 && port <= 65535; port += 1) {
      if (await portFree(port)) return port;
    }
    throw makeError("managedNoPort", "no free loopback port available", { preferred });
  }

  async function waitHealthy(url, timeoutMs) {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      if (state.spawnError !== null) {
        const detail = String(state.spawnError?.message ?? state.spawnError);
        throw makeError("managedStartFailed", detail, { detail });
      }
      if (state.child !== null && childExited(state.child)) {
        const detail = lastLogLine();
        throw makeError("managedStartFailed", detail === "" ? `breeze-server exited (${state.child.exitCode})` : detail, { detail });
      }
      try {
        const response = await fetchImpl(`${url}/health`, { signal: AbortSignal.timeout(1_500) });
        if (response.ok) return response.json().catch(() => null);
      } catch {
        // not up yet
      }
      await sleep(250);
    }
    const detail = lastLogLine();
    throw makeError("managedStartFailed", detail === "" ? "breeze-server did not become healthy in time" : detail, { detail });
  }

  async function start() {
    const support = supportInfo();
    if (!support.supported) {
      const error = makeError(
        support.reason === "nixos" ? "managedNixos" : "managedUnsupported",
        support.reason === "nixos"
          ? "NixOS detected: use NixKits services.dsh-voice or set DSH_VOICE_ENDPOINT"
          : `plugin-managed Breeze is not supported on ${platform}/${arch} (Linux x64 only)`,
        { platform, arch },
      );
      fail(error);
      throw error;
    }
    if (checkEnvironment) {
      try {
        preflight();
      } catch (error) {
        fail(error);
        throw error;
      }
    }
    const config = readConfig();
    if (!config.enabled) {
      const error = makeError("managedNotEnabled", "managed Breeze is not enabled", {});
      fail(error);
      throw error;
    }
    if (state.status === "running") return;
    if (state.startPromise !== null) return state.startPromise;
    if (!isInstalled()) {
      const error = makeError("runtimeMissing", "Breeze runtime is not installed", {});
      fail(error);
      throw error;
    }
    const modelKey = config.model === "default" ? BREEZE_RUNTIME_DEFAULT_MODEL : config.model;
    const modelPath = modelPathFor(config.model);
    if (typeof modelPath !== "string" || modelPath === "" || !existsSync(modelPath)) {
      const error = makeError("managedModelMissing", `model file is missing: ${modelKey}`, { variant: modelKey });
      fail(error);
      throw error;
    }
    state.startPromise = (async () => {
      clearError();
      state.status = "starting";
      state.progress = null;
      state.lastBackend = null;
      state.logTail = [];
      state.stopping = false;
      state.spawnError = null;
      try {
        if (await tryAdopt()) return;
        const port = await choosePort(config.port);
        if (port !== config.port) writeConfig({ port });
        mkdirSync(voicesDir, { recursive: true });
        mkdirSync(dirname(pidPath), { recursive: true });
        const spawnEnv = { ...env };
        if (binaryOverride === "") {
          const existing = spawnEnv.LD_LIBRARY_PATH ?? "";
          spawnEnv.LD_LIBRARY_PATH = existing === "" ? runtimeDir : `${runtimeDir}:${existing}`;
        }
        const args = [
          modelPath,
          "--host", "127.0.0.1",
          "--port", String(port),
          "--parallel", "2",
          "--split-chars", "1000",
          "--voices-dir", voicesDir,
        ];
        const child = spawnImpl(binaryPath(), args, {
          cwd: dataDir,
          env: spawnEnv,
          stdio: ["ignore", "pipe", "pipe"],
        });
        state.child = child;
        state.pid = Number.isInteger(child.pid) ? child.pid : null;
        state.adopted = false;
        if (state.pid !== null) writeFileSync(pidPath, `${state.pid}\n`, { mode: 0o600 });
        attachOutput(child);
        child.once("exit", (code, signal) => {
          if (state.child === child) state.child = null;
          if (state.logStream !== null) {
            try { state.logStream.end(); } catch { /* ignore */ }
            state.logStream = null;
          }
          if (state.stopping || state.disposed) return;
          if (state.status === "starting") return;
          if (state.status === "running") {
            const detail = lastLogLine() || `breeze-server exited (${code ?? signal})`;
            state.status = "error";
            state.error = detail;
            state.errorCode = "managedStartFailed";
            state.errorParams = { detail };
            state.pid = null;
            rmSync(pidPath, { force: true });
            if (autoRestart && readConfig().enabled && state.restartAttempts < 3) {
              state.restartAttempts += 1;
              const delay = restartBaseMs * state.restartAttempts;
              state.restartTimer = setTimeout(() => {
                state.restartTimer = null;
                void start().catch(() => {});
              }, delay);
              state.restartTimer.unref?.();
            }
          }
        });
        child.once("error", (error) => {
          state.spawnError = error;
          if (state.status === "starting") {
            const detail = String(error?.message ?? error);
            if (state.child === child) state.child = null;
            state.error = detail;
            state.errorCode = "managedStartFailed";
            state.errorParams = { detail };
          }
        });
        const url = `http://127.0.0.1:${port}`;
        await waitHealthy(url, healthTimeoutMs);
        state.status = "running";
        state.restartAttempts = 0;
        state.spawnError = null;
        state.error = null;
        state.errorCode = null;
        state.errorParams = null;
      } catch (error) {
        const child = state.child;
        state.child = null;
        state.stopping = true;
        if (child !== null && !childExited(child)) {
          try { child.kill("SIGTERM"); } catch { /* ignore */ }
          await sleep(200);
          if (!childExited(child)) {
            try { child.kill("SIGKILL"); } catch { /* ignore */ }
          }
        }
        state.stopping = false;
        state.pid = null;
        rmSync(pidPath, { force: true });
        fail(error);
        throw error;
      }
    })();
    try {
      await state.startPromise;
    } finally {
      state.startPromise = null;
    }
  }

  async function stop({ disable = false } = {}) {
    if (state.restartTimer !== null) {
      clearTimeout(state.restartTimer);
      state.restartTimer = null;
    }
    state.stopping = true;
    const child = state.child;
    const pid = state.pid;
    state.child = null;
    state.pid = null;
    state.adopted = false;
    if (child !== null && !childExited(child)) {
      try { child.kill("SIGTERM"); } catch { /* ignore */ }
      const deadline = Date.now() + 5_000;
      while (!childExited(child) && Date.now() < deadline) await sleep(100);
      if (!childExited(child)) {
        try { child.kill("SIGKILL"); } catch { /* ignore */ }
      }
    } else if (pid !== null) {
      await killPid(pid);
    }
    rmSync(pidPath, { force: true });
    if (state.logStream !== null) {
      try { state.logStream.end(); } catch { /* ignore */ }
      state.logStream = null;
    }
    state.progress = null;
    state.lastBackend = null;
    state.restartAttempts = 0;
    state.stopping = false;
    state.spawnError = null;
    if (disable) writeConfig({ enabled: false });
    state.status = isInstalled() ? "stopped" : "not-installed";
    clearError();
  }

  async function restart() {
    await stop({ disable: false });
    await start();
  }

  async function installRuntime() {
    preflight();
    state.status = "installing";
    clearError();
    state.progress = null;
    try {
      if (isInstalled()) return;
      if (binaryOverride !== "") {
        throw makeError("runtimeMissing", `DSH_BREEZE_BINARY does not exist: ${binaryOverride}`, {});
      }
      await downloadRuntime();
      await extractRuntime();
      if (!isInstalled()) {
        throw makeError("runtimeExtractFailed", "breeze-server was not installed", {});
      }
    } catch (error) {
      fail(error);
      throw error;
    } finally {
      state.progress = null;
    }
  }

  function status() {
    if (state.status === "running" && state.pid !== null && !isPidAlive(state.pid)) {
      state.status = "error";
      state.pid = null;
      state.error = "breeze-server process is no longer running";
      state.errorCode = "managedStartFailed";
      state.errorParams = { detail: state.error };
    }
    const support = supportInfo();
    const config = readConfig();
    let status = state.status;
    if (!support.supported) status = "unsupported";
    else if (status === "idle") status = isInstalled() ? "stopped" : "not-installed";
    else if (status === "stopped" && !isInstalled()) status = "not-installed";
    return {
      supported: support.supported,
      reason: support.reason,
      platform: support.platform,
      arch: support.arch,
      nixos: support.nixos,
      installed: isInstalled(),
      enabled: config.enabled,
      state: status,
      version: BREEZE_RUNTIME_VERSION,
      port: config.port,
      endpoint: `http://127.0.0.1:${config.port}`,
      model: config.model,
      licenseAccepted: config.licenseAccepted,
      progress: state.progress === null ? null : { ...state.progress },
      error: state.error,
      errorCode: state.errorCode,
      errorParams: state.errorParams,
      lastBackend: state.lastBackend,
      pid: state.pid,
    };
  }

  async function dispose() {
    state.disposed = true;
    await stop({ disable: false });
  }

  return {
    supportInfo,
    preflight,
    isInstalled,
    binaryPath,
    endpoint,
    readConfig,
    writeConfig,
    installRuntime,
    start,
    stop,
    restart,
    status,
    fail,
    dispose,
  };
}
