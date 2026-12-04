/**
 * 把桌宠页面从工作台自己的端口送出去。
 * 系统小窗只打开这个地址，不再依赖每台电脑另装一份 Electron。
 */
import { readFileSync, statSync } from 'node:fs'
import { dirname, extname, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { WebRoute } from '@deepseek-ai/dsh-host-webserver'
import type { ServerResponse } from 'node:http'
import { isLoopbackRequest } from './routes/helpers.js'

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.json': 'application/json; charset=utf-8',
}

function desktopRoot(): string {
  return resolve(dirname(fileURLToPath(import.meta.url)), '../../desktop')
}

function sendFile(res: ServerResponse, file: string): void {
  const body = readFileSync(file)
  res.writeHead(200, {
    'content-type': TYPES[extname(file)] ?? 'application/octet-stream',
    'content-length': String(body.length),
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
  })
  res.end(body)
}

export function makePetWindowRoute(): WebRoute {
  const root = desktopRoot()
  return {
    kind: 'prefix',
    path: '/workbench-pet',
    handler: (req, res) => {
      if (!isLoopbackRequest(req)) {
        res.writeHead(403)
        res.end('forbidden')
        return
      }
      const url = new URL(req.url ?? '/', 'http://127.0.0.1')
      let rel = decodeURIComponent(url.pathname.replace(/^\/workbench-pet\/?/, ''))
      if (rel === '') rel = 'intake-ball.html'
      if (rel.includes('\0') || rel.split(/[/\\]/).includes('..')) {
        res.writeHead(403)
        res.end('forbidden')
        return
      }
      const file = resolve(root, rel)
      if (file !== root && !file.startsWith(root + sep)) {
        res.writeHead(403)
        res.end('forbidden')
        return
      }
      try {
        if (!statSync(file).isFile()) throw new Error('not a file')
      } catch {
        res.writeHead(404)
        res.end('not found')
        return
      }
      sendFile(res, file)
    },
  }
}
