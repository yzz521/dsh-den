/**
 * 项目域（本 fork 新增）：项目的建、读、列、改、删。
 *
 * 设计口径见 `schema.ts` 迁移 20 的注释：
 * - 单归属：一条任务最多一个项目，`project_id IS NULL` 就是「收集箱」；
 * - 归属跟着顶层走：子任务的 project_id 由 `repo/tasks.ts` 级联维护，这里不碰任务；
 * - 唯一性：**活跃项目重名直接拒绝**（DB 里另有 partial unique index 兜底）。
 *   为什么：AI 侧 `workbench_submit_task(project=…)` 是按名字找项目的，
 *   重名会让"在哪个项目下建任务"变成随机结果 —— 那是用户最难发现的一类错。
 */
import { randomUUID } from 'node:crypto'
import type { DatabaseSync } from 'node:sqlite'
import { nowIso } from './shared.js'

/** 项目名的长度上限（与提示词里的展示宽度同量级，不做更复杂的约束）。 */
export const MAX_PROJECT_NAME_LENGTH = 40

export interface ProjectRow {
  id: string
  name: string
  description: string
  color: string
  sortOrder: number
  archived: number
  createdAt: string
  updatedAt: string
}

export interface ProjectInput {
  name: string
  description?: string
  color?: string
  sortOrder?: number
}

export interface ProjectPatch {
  name?: string
  description?: string
  color?: string
  sortOrder?: number
  archived?: boolean
}

interface RawProjectRow {
  id: string
  name: string
  description: string
  color: string
  sort_order: number
  archived: number
  created_at: string
  updated_at: string
}

function parseProject(row: RawProjectRow | undefined): ProjectRow | undefined {
  if (row === undefined) return undefined
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    color: row.color,
    sortOrder: row.sort_order,
    archived: row.archived,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

/** 归一化并校验项目名；非法时抛**中文**原因（直接回给用户/界面）。 */
export function normalizeProjectName(name: string): string {
  const value = String(name ?? '').trim()
  if (value === '') throw new Error('项目名不能为空')
  if (value.length > MAX_PROJECT_NAME_LENGTH) throw new Error(`项目名最多 ${MAX_PROJECT_NAME_LENGTH} 个字符：${value}`)
  return value
}

/** 活跃项目里的同名者（用于拒重名与 AI 按名字匹配）。 */
export function findProjectByName(db: DatabaseSync, name: string): ProjectRow | undefined {
  const value = String(name ?? '').trim()
  if (value === '') return undefined
  return parseProject(db.prepare('SELECT * FROM projects WHERE archived = 0 AND name COLLATE NOCASE = ?').get(value) as RawProjectRow | undefined)
}

export function getProject(db: DatabaseSync, id: string): ProjectRow | undefined {
  return parseProject(db.prepare('SELECT * FROM projects WHERE id = ?').get(id) as RawProjectRow | undefined)
}

export function listProjects(db: DatabaseSync, opts: { includeArchived?: boolean } = {}): ProjectRow[] {
  const rows = (opts.includeArchived === true
    ? db.prepare('SELECT * FROM projects ORDER BY sort_order ASC, name ASC').all()
    : db.prepare('SELECT * FROM projects WHERE archived = 0 ORDER BY sort_order ASC, name ASC').all()) as unknown as RawProjectRow[]
  return rows.map((row) => parseProject(row)).filter((project): project is ProjectRow => project !== undefined)
}

/** 项目下（含归档）的任务条数：删除确认与"空项目"判断都用它。 */
export function countProjectTasks(db: DatabaseSync, projectId: string): number {
  const row = db.prepare('SELECT COUNT(*) AS n FROM tasks WHERE project_id = ?').get(projectId) as { n: number } | undefined
  return row?.n ?? 0
}

export function createProject(db: DatabaseSync, input: ProjectInput, at = nowIso()): ProjectRow {
  const name = normalizeProjectName(input.name)
  if (findProjectByName(db, name) !== undefined) throw new Error(`项目名已存在：${name}`)
  const project: ProjectRow = {
    id: randomUUID(),
    name,
    description: input.description ?? '',
    color: input.color ?? '',
    sortOrder: input.sortOrder ?? 0,
    archived: 0,
    createdAt: at,
    updatedAt: at,
  }
  db.prepare(`
    INSERT INTO projects (id, name, description, color, sort_order, archived, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, 0, ?, ?)
  `).run(project.id, project.name, project.description, project.color, project.sortOrder, project.createdAt, project.updatedAt)
  return project
}

export function updateProject(db: DatabaseSync, id: string, patch: ProjectPatch, at = nowIso()): ProjectRow | undefined {
  const before = getProject(db, id)
  if (before === undefined) return undefined
  const name = patch.name === undefined ? before.name : normalizeProjectName(patch.name)
  if (name !== before.name) {
    const clash = findProjectByName(db, name)
    if (clash !== undefined && clash.id !== id) throw new Error(`项目名已存在：${name}`)
  }
  const next: ProjectRow = {
    ...before,
    name,
    description: patch.description ?? before.description,
    color: patch.color ?? before.color,
    sortOrder: patch.sortOrder ?? before.sortOrder,
    archived: patch.archived === undefined ? before.archived : patch.archived ? 1 : 0,
    updatedAt: at,
  }
  db.prepare(`
    UPDATE projects SET name = ?, description = ?, color = ?, sort_order = ?, archived = ?, updated_at = ?
    WHERE id = ?
  `).run(next.name, next.description, next.color, next.sortOrder, next.archived, next.updatedAt, id)
  return next
}

/**
 * 删项目。**不删任务**：项目下的任务一并移到收集箱（`project_id = NULL`），
 * 与 `ON DELETE SET NULL` 同一语义，只是这里显式写一遍好让事务与返回的条数可观测。
 */
export function deleteProject(db: DatabaseSync, id: string): { movedTasks: number } | undefined {
  const before = getProject(db, id)
  if (before === undefined) return undefined
  const moved = countProjectTasks(db, id)
  db.exec('BEGIN')
  try {
    db.prepare('UPDATE tasks SET project_id = NULL WHERE project_id = ?').run(id)
    db.prepare('DELETE FROM projects WHERE id = ?').run(id)
    db.exec('COMMIT')
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
  return { movedTasks: moved }
}

/**
 * 校验一个显式给出的 projectId 可用（存在且未归档）。
 *
 * 路由层与 AI 工具都走它 —— 校验只此一份，不会有人绕过。
 */
export function assertProjectUsable(db: DatabaseSync, projectId: string): ProjectRow {
  const project = getProject(db, projectId)
  if (project === undefined) throw new Error(`项目不存在：${projectId}`)
  if (project.archived === 1) throw new Error(`项目「${project.name}」已归档，不能往里放任务`)
  return project
}
