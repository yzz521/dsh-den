/**
 * 桌宠外形：设置页上传 SVG，桌宠窗口轮询同一份结果。
 * 只接受本机回环。
 */
import type { WebRoute } from '@deepseek-ai/dsh-host-webserver'
import { clearPetStyle, PET_SVG_MAX_BYTES, readPetStyle, writePetStyle } from '../desktop/petStyle.js'
import { isLoopbackRequest, readJsonBody, writeJson } from './routes/helpers.js'

export function makePetStyleRoute(options: { home?: string } = {}): WebRoute {
  const home = options.home
  return {
    kind: 'exact',
    path: '/api/workbench/pet-style',
    handler: async (req, res) => {
      if (!isLoopbackRequest(req)) return writeJson(res, 403, { error: 'forbidden: loopback-only' })
      const method = req.method ?? 'GET'
      const url = new URL(req.url ?? '/', 'http://127.0.0.1')
      if (method === 'GET') {
        const style = readPetStyle(home)
        if (url.searchParams.get('meta') === '1') {
          return writeJson(res, 200, { ok: true, custom: style.custom, revision: style.revision })
        }
        return writeJson(res, 200, { ok: true, ...style })
      }
      if (method === 'PUT') {
        const body = await readJsonBody(req, PET_SVG_MAX_BYTES + 64 * 1024)
        if (body === undefined) return writeJson(res, 413, { error: '矢量文件过大，请控制在 512KB 以内' })
        if (typeof body.svg !== 'string') return writeJson(res, 400, { error: '请上传一份 SVG 矢量文件' })
        try {
          return writeJson(res, 200, { ok: true, ...writePetStyle(body.svg, home) })
        } catch (error) {
          return writeJson(res, 400, { error: error instanceof Error ? error.message : '无法保存矢量文件' })
        }
      }
      if (method === 'DELETE') return writeJson(res, 200, { ok: true, ...clearPetStyle(home) })
      return writeJson(res, 405, { error: 'method not allowed' })
    },
  }
}
