/**
 * 拉起全局桌宠。
 *
 * DSH 桌面宿主以 ELECTRON_RUN_AS_NODE 跑插件，主进程里不能 require('electron')，
 * 所以实际走独立 Electron 子进程。Electron 优先 ~/.dsh/electron（与 dsh-pet 共用）；
 * 没有时会尝试调用已安装的 dsh-pet 的 ensure-electron 脚本自动下载。
 */
import { spawn, type ChildProcess } from 'node:child_process'
import { existsSync, readdirSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { GlobalIntakeGate } from './intakeGate.js'

interface HostLike {
  webServer?: { port?: number; getOrigin?: () => string }
  logger?: { info?: (message: string) => void; warn?: (message: string) => void }
}

function dshHome(): string {
  return process.env.DSH_HOME && process.env.DSH_HOME !== '' ? process.env.DSH_HOME : join(homedir(), '.dsh')
}

function electronBinary(): string | undefined {
  const fromEnv = process.env.DSH_INTAKE_ELECTRON
  if (typeof fromEnv === 'string' && fromEnv !== '' && existsSync(fromEnv)) return fromEnv
  const home = dshHome()
  const candidate = process.platform === 'darwin'
    ? join(home, 'electron/Electron.app/Contents/MacOS/Electron')
    : process.platform === 'win32'
      ? join(home, 'electron/electron.exe')
      : join(home, 'electron/electron')
  return existsSync(candidate) ? candidate : undefined
}

function helperScript(): string {
  return join(dirname(fileURLToPath(import.meta.url)), '../../desktop/intake-ball.cjs')
}

/** DSH 插件进程在 RUN_AS_NODE 下跑，不能嵌入开 BrowserWindow。 */
function canEmbedInCurrentProcess(): boolean {
  if (process.env.ELECTRON_RUN_AS_NODE === '1') return false
  return typeof process.versions.electron === 'string'
}

function bundledEnsureScript(): string {
  return join(dirname(fileURLToPath(import.meta.url)), '../../desktop/ensure-electron.mjs')
}

function findEnsureElectronScript(): string | undefined {
  const bundled = bundledEnsureScript()
  if (existsSync(bundled)) return bundled
  const profilesRoot = join(dshHome(), 'profiles')
  if (!existsSync(profilesRoot)) return undefined
  try {
    for (const name of readdirSync(profilesRoot, { withFileTypes: true })) {
      if (!name.isDirectory()) continue
      const script = join(profilesRoot, name.name, 'node_modules/dsh-pet/scripts/ensure-electron.mjs')
      if (existsSync(script)) return script
    }
  } catch { /* 扫目录失败就当作没有自动下载 */ }
  return undefined
}

function runEnsureElectron(script: string): Promise<boolean> {
  return new Promise((resolve) => {
    const runtime = process.execPath
    const env: NodeJS.ProcessEnv = { ...process.env, ELECTRON_RUN_AS_NODE: '1' }
    const child = spawn(runtime, [script], { env, stdio: 'ignore', windowsHide: true })
    child.once('error', () => resolve(false))
    child.once('exit', (code) => resolve(code === 0 && electronBinary() !== undefined))
  })
}

export function startGlobalIntakeBall(ctx: HostLike, gate: GlobalIntakeGate): () => void {
  let stopped = false
  let child: ChildProcess | undefined
  let ensuring = false
  let ensureTried = false
  let attempts = 0
  const maxSpawnAttempts = 3

  async function tryLaunch(): Promise<void> {
    if (stopped || child !== undefined) return
    const server = ctx.webServer
    const port = server?.port
    if (typeof port !== 'number' || port <= 0) return

    const script = helperScript()
    if (!existsSync(script)) {
      ctx.logger?.warn?.('[workbench] 桌宠窗口脚本缺失')
      gate.setBall(false)
      return
    }

    let bin = electronBinary()
    if (bin === undefined && !ensureTried && !ensuring) {
      const ensureScript = findEnsureElectronScript()
      if (ensureScript !== undefined) {
        ensuring = true
        ensureTried = true
        ctx.logger?.info?.('[workbench] 正在下载桌宠所需的 Electron（~/.dsh/electron）…')
        const ok = await runEnsureElectron(ensureScript)
        ensuring = false
        if (!ok) {
          ctx.logger?.warn?.('[workbench] 自动下载 Electron 失败；请安装 dsh-pet 插件或手动执行 dsh-pet 的 ensure:electron')
        }
        bin = electronBinary()
      } else if (!canEmbedInCurrentProcess()) {
        ensureTried = true
      }
    }

    if (bin === undefined) {
      if (!ensureTried) ensureTried = true
      gate.setBall(false)
      if (attempts === 0) {
        ctx.logger?.warn?.(
          '[workbench] 桌宠未启动：本机缺少 ~/.dsh/electron。请在 DSH 安装 dsh-pet 并打开一次桌宠，或配置环境变量 DSH_INTAKE_ELECTRON',
        )
      }
      return
    }

    if (attempts >= maxSpawnAttempts) {
      gate.setBall(false)
      return
    }

    const origin = server?.getOrigin?.() || `http://127.0.0.1:${port}`
    const env: NodeJS.ProcessEnv = { ...process.env, WORKBENCH_ORIGIN: origin }
    delete env.ELECTRON_RUN_AS_NODE
    attempts += 1
    child = spawn(bin, [script], { env, stdio: 'ignore', windowsHide: true })
    gate.setBall(true)
    ctx.logger?.info?.('[workbench] 桌宠已启动（独立 Electron）')
    child.once('exit', () => {
      child = undefined
      if (stopped) return
      gate.setBall(false)
    })
  }

  const timer = setInterval(() => {
    if (stopped || child !== undefined || ensuring) return
    void tryLaunch()
  }, 500)
  timer.unref?.()

  return () => {
    stopped = true
    clearInterval(timer)
    gate.setBall(false)
    if (child !== undefined && child.exitCode === null) child.kill('SIGTERM')
  }
}