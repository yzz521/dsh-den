/**
 * 全局悬浮球的回路：球进程 POST 一次，工作台页面 GET 取走。
 * 只接受本机回环，和其余工作台接口同一条限制。
 */
import type { WebRoute } from '@deepseek-ai/dsh-host-webserver'
import type { GlobalIntakeAction, GlobalIntakeGate } from '../desktop/intakeGate.js'
import { isLoopbackRequest, readJsonBody, writeJson } from './routes/helpers.js'

function intakeAction(value: unknown): GlobalIntakeAction {
  if (value === 'panel' || value === 'calendar') return value
  return 'intake'
}

export function makeGlobalIntakeRoute(gate: GlobalIntakeGate): WebRoute {
  return {
    kind: 'exact',
    path: '/api/workbench/global-intake',
    handler: async (req, res) => {
      if (!isLoopbackRequest(req)) return writeJson(res, 403, { error: 'forbidden: loopback-only' })
      const method = req.method ?? 'GET'
      if (method === 'POST') {
        const body = await readJsonBody(req)
        gate.request(intakeAction(body?.action))
        return writeJson(res, 200, { ok: true })
      }
      if (method === 'GET') return writeJson(res, 200, { ok: true, ...gate.poll() })
      return writeJson(res, 405, { error: 'method not allowed' })
    },
  }
}
