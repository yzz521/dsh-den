/**
 * 拉起全局悬浮球。
 *
 * 球不是 DSH 窗口里的 DOM。它复用桌宠已经下载到 ~/.dsh/electron 的 Electron，
 * 开一个置顶、跨桌面的小窗。点一下通知工作台，并把 DeepSeek Harness 叫到前面。
 */
import { spawn, type ChildProcess } from 'node:child_process'
import { existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { GlobalIntakeGate } from './intakeGate.js'

interface HostLike {
  webServer?: { port?: number; getOrigin?: () => string }
  logger?: { info?: (message: string) => void; warn?: (message: string) => void }
}

function electronBinary(): string | undefined {
  const fromEnv = process.env.DSH_INTAKE_ELECTRON
  if (typeof fromEnv === 'string' && fromEnv !== '' && existsSync(fromEnv)) return fromEnv
  const home = process.env.DSH_HOME && process.env.DSH_HOME !== '' ? process.env.DSH_HOME : join(homedir(), '.dsh')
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

export function startGlobalIntakeBall(ctx: HostLike, gate: GlobalIntakeGate): () => void {
  let stopped = false
  let child: ChildProcess | undefined
  let attempts = 0
  const timer = setInterval(() => {
    if (stopped || child !== undefined) return
    const server = ctx.webServer
    const port = server?.port
    if (typeof port !== 'number' || port <= 0) return
    if (attempts >= 3) {
      clearInterval(timer)
      return
    }
    const bin = electronBinary()
    const script = helperScript()
    if (bin === undefined || !existsSync(script)) {
      ctx.logger?.warn?.('[workbench] 全局悬浮球未启动：需要桌宠已经准备好的 ~/.dsh/electron')
      gate.setBall(false)
      clearInterval(timer)
      return
    }
    const origin = server?.getOrigin?.() || `http://127.0.0.1:${port}`
    const env: NodeJS.ProcessEnv = { ...process.env, WORKBENCH_ORIGIN: origin }
    delete env.ELECTRON_RUN_AS_NODE
    attempts += 1
    child = spawn(bin, [script], { env, stdio: 'ignore', windowsHide: true })
    gate.setBall(true)
    ctx.logger?.info?.('[workbench] 全局悬浮球已启动')
    child.once('exit', () => {
      child = undefined
      if (stopped) return
      gate.setBall(false)
      if (attempts >= 3) clearInterval(timer)
    })
  }, 500)
  timer.unref?.()
  return () => {
    stopped = true
    clearInterval(timer)
    gate.setBall(false)
    if (child !== undefined && child.exitCode === null) child.kill('SIGTERM')
  }
}
