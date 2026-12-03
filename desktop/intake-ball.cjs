/**
 * 全局桌宠窗口。由工作台宿主用 ~/.dsh/electron 拉起，浮在所有软件之上。
 * 窗口比角色大，空白处点击穿透；角色、气泡和任务面板才接收鼠标。
 */
'use strict'

const { app, BrowserWindow, ipcMain, screen } = require('electron')
if (process.platform === 'win32') app.commandLine.appendSwitch('enable-transparent-visuals')
const http = require('node:http')
const { spawn } = require('node:child_process')
const { readFileSync, writeFileSync, mkdirSync } = require('node:fs')
const { homedir } = require('node:os')
const { join, resolve } = require('node:path')

const positionFile = join(process.env.DSH_HOME || join(homedir(), '.dsh'), 'workbench', 'intake-ball.json')
const COLLAPSED = { width: 230, height: 320 }
const EXPANDED = { width: 640, height: 480 }

function hostRequest(origin, method, path, payload) {
  return new Promise((resolve) => {
    let url
    try { url = new URL(path, origin) } catch (error) {
      resolve({ status: 0, body: { error: error instanceof Error ? error.message : String(error) } })
      return
    }
    const data = payload === undefined ? null : Buffer.from(JSON.stringify(payload))
    const port = url.port || (url.protocol === 'https:' ? '443' : '80')
    const req = http.request({
      hostname: '127.0.0.1',
      port,
      path: url.pathname + url.search,
      method,
      headers: {
        host: `127.0.0.1:${port}`,
        ...(data ? { 'content-type': 'application/json', 'content-length': String(data.length) } : {}),
      },
    }, (res) => {
      const chunks = []
      res.on('data', (chunk) => chunks.push(chunk))
      res.on('end', () => {
        const text = Buffer.concat(chunks).toString('utf8')
        let body = {}
        try { body = text === '' ? {} : JSON.parse(text) } catch { body = { error: text || `HTTP ${res.statusCode}` } }
        resolve({ status: res.statusCode ?? 0, body })
      })
    })
    req.on('error', (error) => resolve({ status: 0, body: { error: error.message } }))
    if (data) req.write(data)
    req.end()
  })
}

function readSaved() {
  try {
    const saved = JSON.parse(readFileSync(positionFile, 'utf8'))
    if (typeof saved.x === 'number' && typeof saved.y === 'number') {
      return { x: saved.x, y: saved.y, edge: saved.edge === 'left' ? 'left' : 'right' }
    }
  } catch { /* 第一次没有位置文件 */ }
  return null
}

function savePosition(x, y, edge) {
  try {
    mkdirSync(join(positionFile, '..'), { recursive: true })
    writeFileSync(positionFile, JSON.stringify({ x, y, edge }))
  } catch { /* 记不住位置就下次再用默认角落 */ }
}

function defaultSpot(size) {
  const area = screen.getPrimaryDisplay().workArea
  return {
    x: area.x + area.width - size.width - 18,
    y: area.y + area.height - size.height - 24,
    edge: 'right',
  }
}

function onScreen(point, size) {
  const visible = screen.getAllDisplays().some((display) => {
    const area = display.workArea
    return point.x < area.x + area.width && point.x + size.width > area.x
      && point.y < area.y + area.height && point.y + size.height > area.y
  })
  return visible ? point : defaultSpot(size)
}

function focusHarness() {
  if (process.platform === 'darwin') {
    spawn('open', ['-a', 'DeepSeek Harness'], { stdio: 'ignore' })
  }
}

function start(options = {}) {
  const origin = options.origin || process.env.WORKBENCH_ORIGIN || 'http://127.0.0.1:3080'
  const embedded = options.embedded === true
  let win
  let cursorTimer
  let destroyed = false
  const onLayout = (_event, mode) => {
    const size = mode === 'open' ? EXPANDED : COLLAPSED
    applySize(size.width, size.height)
  }
  const onDragBy = (_event, delta) => {
    if (win === undefined || win.isDestroyed() || delta == null) return
    const [x, y] = win.getPosition()
    win.setPosition(Math.round(x + Number(delta.dx || 0)), Math.round(y + Number(delta.dy || 0)))
  }
  const onDragEnd = () => snap()
  const onPassthrough = (_event, ignore) => {
    if (win === undefined || win.isDestroyed()) return
    win.setIgnoreMouseEvents(ignore === true)
  }
  const onFocus = () => focusHarness()
  const onQuit = () => {
    if (embedded) {
      if (win !== undefined && !win.isDestroyed()) win.close()
      return
    }
    app.quit()
  }
  const onApi = (_event, request) => hostRequest(origin, request?.method || 'GET', request?.path || '/', request?.body)
  let edge = 'right'

  function applySize(width, height) {
    if (win === undefined || win.isDestroyed()) return
    const [x, y] = win.getPosition()
    const [, h] = win.getSize()
    const display = screen.getDisplayNearestPoint({ x: x + 80, y: y + h - 40 })
    const area = display.workArea
    let nextX = x
    let nextY = y + h - height
    if (nextX + width > area.x + area.width - 8) nextX = area.x + area.width - width - 8
    if (nextX < area.x + 8) nextX = area.x + 8
    if (nextY < area.y + 8) nextY = area.y + 8
    if (nextY + height > area.y + area.height - 8) nextY = area.y + area.height - height - 8
    win.setBounds({ x: Math.round(nextX), y: Math.round(nextY), width, height })
  }

  function snap() {
    if (win === undefined || win.isDestroyed()) return
    const [x, y] = win.getPosition()
    const [w, h] = win.getSize()
    const display = screen.getDisplayNearestPoint({ x: x + w / 2, y: y + h / 2 })
    const area = display.workArea
    edge = x + w / 2 < area.x + area.width / 2 ? 'left' : 'right'
    const margin = 14
    const nx = edge === 'left' ? area.x + margin : area.x + area.width - w - margin
    const ny = Math.min(Math.max(y, area.y + margin), area.y + area.height - h - margin)
    win.setPosition(Math.round(nx), Math.round(ny))
    savePosition(nx, ny, edge)
    win.webContents.send('edge', edge)
  }

  function open() {
    if (destroyed || win !== undefined) return
    if (!embedded && process.platform === 'darwin' && app.dock) app.dock.hide()
    const spot = onScreen(readSaved() ?? defaultSpot(COLLAPSED), COLLAPSED)
    edge = spot.edge
    win = new BrowserWindow({
      width: COLLAPSED.width,
      height: COLLAPSED.height,
      x: Math.round(spot.x),
      y: Math.round(spot.y),
      show: false,
      useContentSize: true,
      transparent: true,
      backgroundColor: '#00000000',
      frame: false,
      alwaysOnTop: true,
      skipTaskbar: true,
      resizable: false,
      hasShadow: false,
      focusable: true,
      webPreferences: {
        nodeIntegration: true,
        contextIsolation: false,
        sandbox: false,
      },
    })
    const level = process.platform === 'darwin' ? 'floating' : 'screen-saver'
    try { win.setAlwaysOnTop(true, level) } catch { win.setAlwaysOnTop(true) }
    try { win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true }) } catch { /* Windows 没有这套工作区 */ }
    if (process.platform === 'win32') win.setBackgroundColor('#00000000')
    try { win.setIgnoreMouseEvents(true, { forward: true }) } catch { win.setIgnoreMouseEvents(true) }
    win.webContents.setBackgroundThrottling(false)
    ipcMain.on('layout', onLayout)
    ipcMain.on('drag-by', onDragBy)
    ipcMain.on('drag-end', onDragEnd)
    ipcMain.on('passthrough', onPassthrough)
    ipcMain.on('focus-harness', onFocus)
    ipcMain.on('quit', onQuit)
    ipcMain.removeHandler('api')
    ipcMain.handle('api', onApi)
    win.loadFile(join(__dirname, 'intake-ball.html'), { query: { origin } })
    const reveal = () => {
      if (win.isDestroyed() || win.isVisible()) return
      win.showInactive()
    }
    win.webContents.on('did-finish-load', () => {
      if (!win.isDestroyed()) win.webContents.send('edge', edge)
    })
    win.webContents.on('render-process-gone', () => {
      if (!win.isDestroyed()) win.webContents.reload()
    })
    win.once('ready-to-show', reveal)
    setTimeout(reveal, 800)
    cursorTimer = setInterval(() => {
      if (win === undefined || win.isDestroyed() || !win.isVisible()) return
      const point = screen.getCursorScreenPoint()
      const [x, y] = win.getPosition()
      win.webContents.send('cursor', { x: point.x - x, y: point.y - y })
    }, 50)
    cursorTimer.unref?.()
    win.on('closed', () => clearInterval(cursorTimer))
  }

  const ready = app.isReady() ? Promise.resolve() : app.whenReady()
  ready.then(open)
  return {
    stop() {
      if (destroyed) return
      destroyed = true
      if (cursorTimer !== undefined) clearInterval(cursorTimer)
      ipcMain.removeListener('layout', onLayout)
      ipcMain.removeListener('drag-by', onDragBy)
      ipcMain.removeListener('drag-end', onDragEnd)
      ipcMain.removeListener('passthrough', onPassthrough)
      ipcMain.removeListener('focus-harness', onFocus)
      ipcMain.removeListener('quit', onQuit)
      ipcMain.removeHandler('api')
      if (win !== undefined && !win.isDestroyed()) win.destroy()
    },
  }
}

const entry = process.argv[1] ? resolve(process.argv[1]) : ''
if (entry === __filename || require.main === module) start({ embedded: false })
module.exports = { start }

