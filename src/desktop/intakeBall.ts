/**
 * 拉起全局桌宠。
 *
 * 本机已有 Electron（~/.dsh/electron 或 DSH_INTAKE_ELECTRON）时，仍用它开透明置顶小窗。
 * 没有 Electron 时，Mac 用随包的系统小窗，Windows 用 Edge / Chrome 的应用窗口。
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

function dshHome(): string {
  return process.env.DSH_HOME && process.env.DSH_HOME !== '' ? process.env.DSH_HOME : join(homedir(), '.dsh')
}

function desktopRoot(): string {
  return dirname(join(dirname(fileURLToPath(import.meta.url)), '../../desktop/intake-ball.cjs'))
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

function systemBrowser(): string | undefined {
  const candidates = process.platform === 'darwin'
    ? [
        '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
        '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
      ]
    : process.platform === 'win32'
      ? [
          join(process.env.ProgramFiles ?? 'C:\\Program Files', 'Microsoft/Edge/Application/msedge.exe'),
          join(process.env['ProgramFiles(x86)'] ?? 'C:\\Program Files (x86)', 'Microsoft/Edge/Application/msedge.exe'),
          join(process.env.ProgramFiles ?? 'C:\\Program Files', 'Google/Chrome/Application/chrome.exe'),
          join(process.env.LOCALAPPDATA ?? '', 'Google/Chrome/Application/chrome.exe'),
        ]
      : ['/usr/bin/microsoft-edge', '/usr/bin/google-chrome', '/usr/bin/chromium']
  return candidates.find((file) => file !== '' && existsSync(file))
}

function spawnPet(page: string, origin: string): { child: ChildProcess; via: string } | undefined {
  const electron = electronBinary()
  if (electron !== undefined) {
    const env: NodeJS.ProcessEnv = { ...process.env, WORKBENCH_ORIGIN: origin }
    delete env.ELECTRON_RUN_AS_NODE
    return {
      child: spawn(electron, [join(desktopRoot(), 'intake-ball.cjs')], { env, stdio: 'ignore', windowsHide: true }),
      via: 'Electron',
    }
  }
  if (process.platform === 'darwin') {
    const bin = join(desktopRoot(), 'pet-host')
    if (existsSync(bin)) return { child: spawn(bin, [page], { stdio: 'ignore' }), via: '系统窗口' }
  }
  if (process.platform === 'win32') {
    const script = join(desktopRoot(), 'pet-host.ps1')
    const shell = join(process.env.SystemRoot ?? 'C:\\Windows', 'System32/WindowsPowerShell/v1.0/powershell.exe')
    if (existsSync(script)) {
      const command = existsSync(shell) ? shell : 'powershell.exe'
      return {
        child: spawn(command, ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', script, '-Url', page], {
          windowsHide: true,
          stdio: 'ignore',
        }),
        via: '系统浏览器',
      }
    }
  }
  const browser = systemBrowser()
  if (browser !== undefined) {
    return {
      child: spawn(browser, [`--app=${page}`, '--new-window', '--window-size=230,320'], { stdio: 'ignore', windowsHide: true }),
      via: '系统浏览器',
    }
  }
  return undefined
}

export function startGlobalIntakeBall(ctx: HostLike, gate: GlobalIntakeGate): () => void {
  let stopped = false
  let child: ChildProcess | undefined
  let attempts = 0

  const timer = setInterval(() => {
    if (stopped || child !== undefined) return
    const port = ctx.webServer?.port
    if (typeof port !== 'number' || port <= 0) return
    if (attempts >= 3) {
      gate.setBall(false)
      return
    }
    const origin = ctx.webServer?.getOrigin?.() || `http://127.0.0.1:${port}`
    const page = `${origin.replace(/\/$/, '')}/workbench-pet/intake-ball.html`
    const next = spawnPet(page, origin)
    attempts += 1
    if (next === undefined) {
      gate.setBall(false)
      if (attempts === 1) ctx.logger?.warn?.('[workbench] 桌宠未启动：没有 Electron，也没有系统窗口或 Edge / Chrome')
      return
    }
    child = next.child
    gate.setBall(true)
    ctx.logger?.info?.(`[workbench] 桌宠已用${next.via}启动`)
    child.once('exit', () => {
      child = undefined
      if (!stopped) gate.setBall(false)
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
