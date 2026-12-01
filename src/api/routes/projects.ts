/**
 * 项目路由（本 fork 新增）：`/api/workbench/projects` 的列、建、改、删。
 *
 * 与任务路由同一套形状：prefix 路由 + 段路径解析 + loopback-only 守卫 + 中文错误。
 * 真正的校验（重名、存在性、归档态）都在 `repo/projects.ts`，这里只做 HTTP 适配。
 */
import type { DatabaseSync } from 'node:sqlite'
import {
  createProject, deleteProject, listProjects, updateProject, countProjectTasks, type ProjectRow,
} from '../../db/repo.js'
import type { WebRoute } from '@deepseek-ai/dsh-host-webserver'
import { isLoopbackRequest, pathSegments, readJsonBody, writeJson } from './helpers.js'

export const PROJECTS_PREFIX = '/api/workbench/projects'

export function projectView(db: DatabaseSync, project: ProjectRow): Record<string, unknown> {
  const total = countProjectTasks(db, project.id)
  const open = (db.prepare(`
    SELECT COUNT(*) AS n FROM tasks
    WHERE project_id = ? AND archived = 0 AND status_code NOT IN ('done', 'cancelled')
  `).get(project.id) as { n: number } | undefined)?.n ?? 0
  return { ...project, taskCount: total, openTaskCount: open }
}

export function makeProjectRoutes(db: DatabaseSync): WebRoute[] {
  return [
    {
      kind: 'prefix',
      path: PROJECTS_PREFIX,
      handler: async (req, res) => {
        if (!isLoopbackRequest(req)) return writeJson(res, 403, { error: 'forbidden: loopback-only' })
        const url = new URL(req.url ?? '/', 'http://localhost')
        const segments = pathSegments(url, PROJECTS_PREFIX)
        const method = req.method ?? 'GET'
        const body = ['POST', 'PATCH'].includes(method) ? await readJsonBody(req) : undefined

        if (segments.length === 0) {
          if (method === 'GET') {
            const includeArchived = url.searchParams.get('archived') === 'true'
            return writeJson(res, 200, { ok: true, projects: listProjects(db, { includeArchived }).map((project) => projectView(db, project)) })
          }
          if (method === 'POST') {
            if (body === undefined) return writeJson(res, 400, { error: 'invalid JSON body' })
            try {
              const project = createProject(db, {
                name: typeof body.name === 'string' ? body.name : '',
                description: typeof body.description === 'string' ? body.description : undefined,
                color: typeof body.color === 'string' ? body.color : undefined,
                sortOrder: typeof body.sortOrder === 'number' ? body.sortOrder : undefined,
              })
              return writeJson(res, 201, { ok: true, project: projectView(db, project) })
            } catch (error) {
              return writeJson(res, 400, { error: error instanceof Error ? error.message : String(error) })
            }
          }
          return writeJson(res, 405, { error: 'method not allowed' })
        }

        const id = segments[0]
        if (segments.length > 1) return writeJson(res, 404, { error: 'not found' })
        if (method === 'PATCH') {
          if (body === undefined) return writeJson(res, 400, { error: 'invalid JSON body' })
          try {
            const project = updateProject(db, id, {
              ...(typeof body.name === 'string' ? { name: body.name } : {}),
              ...(typeof body.description === 'string' ? { description: body.description } : {}),
              ...(typeof body.color === 'string' ? { color: body.color } : {}),
              ...(typeof body.sortOrder === 'number' ? { sortOrder: body.sortOrder } : {}),
              ...(body.archived === true || body.archived === false ? { archived: body.archived } : {}),
            })
            if (project === undefined) return writeJson(res, 404, { error: 'project not found' })
            return writeJson(res, 200, { ok: true, project: projectView(db, project) })
          } catch (error) {
            return writeJson(res, 400, { error: error instanceof Error ? error.message : String(error) })
          }
        }
        if (method === 'DELETE') {
          try {
            const result = deleteProject(db, id)
            if (result === undefined) return writeJson(res, 404, { error: 'project not found' })
            // 回执里带上"多少个任务被移到收集箱"：界面据此提示，脚本调用方也能审计。
            return writeJson(res, 200, { ok: true, movedTasks: result.movedTasks })
          } catch (error) {
            return writeJson(res, 400, { error: error instanceof Error ? error.message : String(error) })
          }
        }
        return writeJson(res, 405, { error: 'method not allowed' })
      },
    },
  ]
}
