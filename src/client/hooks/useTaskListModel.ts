/**
 * 任务列表域（D17 / P3-1）—— `index.tsx` 里"任务页左侧列表"相关的**唯一所有者**。
 *
 * 从入口拆出来的东西（一一对应，没有第二份实现）：
 * - state：归档集合 / 归档模式 / 筛选 / 排序键 / 排序方向 / 打开的下拉 / 展开集合；
 * - effect：展开集合落盘（键 `dsh.personal-workbench.treeExpanded` 原样保留）；
 * - 派生：优先级权重 / 排序器 / 可见任务树 / 类型 Tab（含条数徽标）；
 * - 动作：筛选增删、清空、类型页签选择、排序、归档切换、展开与全收起。
 *
 * ⚠️ 依赖方向（设计 §3）：本文件是**纯 .ts**（不写 JSX，视图在 `views/TaskListView.tsx` 里），
 * 只 import 纯模块与共享契约，**不得** import `index.tsx`；跨域协作由入口注入。
 *
 * ⚠️ 数据源 `tasks` 属于任务数据域（P3-4 的 `useTaskData`），本 hook 只**读**它；
 * 归档集合是本域自己拉取的（原样），两者一起构成"当前数据源"。
 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import { api } from '../api.js'
import { ALL, buildTabs, toggleTab, type TabItem } from '../components/TabBar.js'
import {
  EMPTY_TASK_FILTER, buildTaskTree, countTaskTreeBy, countTasksByType, createTaskSorter, filterTaskTree, hideDoneTaskTree, matchesTaskFilter,
  type TaskFilterState, type TaskSortDir, type TaskSortKey, type TaskTreeNode,
} from '../taskFilterSort.js'
import type { Dict, Project, Task } from '../viewTypes.js'

/** 「收集箱」页签的哨兵 code（不是 project id；真实 id 由 uuid 生成）。 */
export const INBOX = 'inbox'

const PROJECTS_API = '/api/workbench/projects'

/** 树展开集合在 localStorage 里的键（原样保留：换键会让用户的展开状态凭空消失）。 */
const TREE_EXPANDED_STORAGE_KEY = 'dsh.personal-workbench.treeExpanded'

/** 当前被打开的下拉筛选（同一时刻只允许一个）。 */
export type TaskFilterField = 'status' | 'priority' | 'type'

export type UseTaskListModelInput = {
  /** 任务全集（本域只读它；归档模式打开时改用本域自己拉取的归档集合）。 */
  tasks: Task[]
  /** 字典查询（与知识库/点子域共用同一份，来自任务数据域的 bootstrap）。 */
  dictOf: (kind: string) => Dict[]
  /**
   * 项目列表（bootstrap 下发；本 fork 新增）。
   *
   * 只读输入：本域自己有一份"操作后的最新副本"（`loadedProjects`），
   * 建/改/删项目后重拉一次写入它，不必让入口整页刷新。
   */
  projects?: Project[]
}

export type UseTaskListModelResult = {
  filter: TaskFilterState
  sortKey: TaskSortKey
  sortDir: TaskSortDir
  openFilter: TaskFilterField | null
  archivedMode: boolean
  /** 「隐藏已完成」。只留在列表模型里，不写数据库，默认关。 */
  hideDone: boolean
  /**
   * 归档任务集合的只读快照 —— 容量计算要把它拼进全量列表（归档任务本就不进容量，
   * 为空数组也不影响结果），这是**跨域只读**，可写状态仍然只有本 hook 一份。
   */
  archivedTasks: Task[]
  /** 展开的任务 id 集合（`TaskTreeRows` 要求可变 `Set`，只经 `actions.toggleExpanded` 改）。 */
  expanded: Set<string>
  /**
   * 当前数据源是否为空 —— 两种"空列表"文案由视图按 `archivedMode` 分派。
   * 口径：归档模式看归档集合，否则看任务全集（与拆分前逐字一致）。
   */
  sourceEmpty: boolean
  visibleTree: TaskTreeNode<Task>[]
  typeTabs: TabItem[]
  /** 项目页签：全部 / 收集箱 / 每个项目（含"切过去能看到几条"的徽标）。 */
  projectTabs: TabItem[]
  /** 当前选中的项目页签（`ALL` / `INBOX` / project id）。 */
  projectFilter: string
  /** 当前筛选的项目名（用于"删除项目"确认文案；收集箱/全部时为 undefined）。 */
  currentProject: Project | undefined
  /**
   * 项目编辑行（新建/重命名共用一个内联输入框）。
   *
   * 为什么状态放在 model 而不是视图：本项目的视图层一律不持有状态（`views/*.tsx` 里没有 useState），
   * 输入框也不例外。放这里还能让"提交失败"的错误文案留在原地。
   */
  projectEditor: { open: boolean; mode: 'create' | 'rename'; name: string; error: string | null }
  /**
   * 「删除项目」两段式确认：点一次进入待确认态，再点一次才真删。
   *
   * 不用 `window.confirm`：桌面端（Electron）里 `confirm/prompt` 不可用，
   * 用原生弹窗会在打包环境下静默失效（点了没反应，比没有更糟）。
   */
  projectDeleteArmed: boolean
  actions: {
    patchFilter: (patch: Partial<TaskFilterState>) => void
    clearFilter: () => void
    selectType: (code: string, multi: boolean) => void
    setSortKey: (key: TaskSortKey) => void
    toggleSortDir: () => void
    setOpenFilter: (field: TaskFilterField | null) => void
    toggleOpenFilter: (field: TaskFilterField) => void
    toggleArchived: () => void
    toggleHideDone: () => void
    /** 直接置归档模式（任务详情里「恢复任务」成功后要退出归档视图，原行为）。 */
    setArchivedMode: (mode: boolean) => void
    toggleExpanded: (id: string) => void
    clearExpanded: () => void
    selectProject: (code: string, multi: boolean) => void
    /** 建项目；成功返回新项目 id，失败返回**可读错误**（由视图弹给用户）。 */
    createProject: (name: string) => Promise<{ projectId?: string; error?: string }>
    renameProject: (projectId: string, name: string) => Promise<{ error?: string }>
    /** 删项目：项目下的任务移到收集箱（服务端回执里有条数）。 */
    deleteProject: (projectId: string) => Promise<{ movedTasks?: number; error?: string }>
    armProjectDelete: () => void
    /** 真删（只在已 arm 时生效）；删完自动解除待确认态。 */
    confirmProjectDelete: () => Promise<void>
    openProjectEditor: (mode: 'create' | 'rename') => void
    closeProjectEditor: () => void
    setProjectEditorName: (name: string) => void
    submitProjectEditor: () => Promise<void>
  }
}

function projectTabsOf(projects: Project[], counts: Map<string, number>, inboxCount: number, allCount: number): TabItem[] {
  return [
    { code: ALL, name: '全部', count: allCount },
    { code: INBOX, name: '收集箱', count: inboxCount },
    ...projects.map((project) => ({ code: project.id, name: project.name, count: counts.get(project.id) ?? 0 })),
  ]
}

export function useTaskListModel({ tasks, dictOf, projects = [] }: UseTaskListModelInput): UseTaskListModelResult {
  const [archivedTasks, setArchivedTasks] = useState<Task[]>([])
  const [archivedMode, setArchivedMode] = useState(false)
  const [hideDone, setHideDone] = useState(false)
  const [filter, setFilter] = useState<TaskFilterState>(EMPTY_TASK_FILTER)
  const [sortKey, setSortKey] = useState<TaskSortKey>('dueAt')
  const [sortDir, setSortDir] = useState<TaskSortDir>('asc')
  const [openFilter, setOpenFilter] = useState<TaskFilterField | null>(null)
  const [projectFilter, setProjectFilter] = useState<string>(ALL)
  /**
   * 项目列表的本地副本：`null` = 还没动过项目（用 bootstrap 下发的），
   * 建/改/删之后重拉一次写进来。**不与 bootstrap 双向同步** —— 单一写入点更不容易打架。
   */
  const [loadedProjects, setLoadedProjects] = useState<Project[] | null>(null)
  const [projectEditor, setProjectEditor] = useState<{ open: boolean; mode: 'create' | 'rename'; name: string; error: string | null }>({ open: false, mode: 'create', name: '', error: null })
  const [projectDeleteArmed, setProjectDeleteArmed] = useState(false)
  const [expanded, setExpanded] = useState<Set<string>>(() => {
    try { return new Set(JSON.parse(localStorage.getItem(TREE_EXPANDED_STORAGE_KEY) ?? '[]') as string[]) } catch { return new Set() }
  })
  useEffect(() => {
    try { localStorage.setItem(TREE_EXPANDED_STORAGE_KEY, JSON.stringify([...expanded])) } catch { /* ignore */ }
  }, [expanded])

  const priorityWeights = useMemo(() => new Map(dictOf('priority').map((d) => [d.code, Number(d.config.weight ?? 99)])), [dictOf])
  const taskSorter = useMemo(() => createTaskSorter(sortKey, sortDir, priorityWeights), [sortKey, sortDir, priorityWeights])
  const projectList = loadedProjects ?? projects
  /**
   * 项目筛选后的数据源（归档模式看归档集合）。
   *
   * 因为"子任务跟着顶层走"是库里的不变量，按项目筛**不会**把树切断 ——
   * 过滤掉的都是整棵子树，所以这里可以安心先筛再建树。
   */
  const projectScoped = useMemo(() => {
    const source = archivedMode ? archivedTasks : tasks
    if (projectFilter === ALL) return source
    if (projectFilter === INBOX) return source.filter((task) => task.projectId === null || task.projectId === undefined)
    return source.filter((task) => task.projectId === projectFilter)
  }, [archivedMode, archivedTasks, tasks, projectFilter])
  /** 徽标口径与类型页签一致：算"切过去能看到几条"，即应用其余筛选、**不**应用项目自身。 */
  const visibleTree = useMemo(() => {
    const filtered = filterTaskTree(buildTaskTree(projectScoped, undefined, taskSorter), (t) => matchesTaskFilter(t, filter))
    return hideDone ? hideDoneTaskTree(filtered) : filtered
  }, [projectScoped, taskSorter, filter, hideDone])
  /**
   * 任务页的类型 Tab：条数按"搜索 + 状态 + 优先级"算，**不含类型自身** ——
   * 每个 Tab 显示的是"切过去能看到几条"（与知识库的 Tab 徽标同一套口径，走同一个 buildTabs）。
   */
  const projectTabs = useMemo(() => {
    const source = archivedMode ? archivedTasks : tasks
    const counts = new Map<string, number>()
    let inbox = 0
    let all = 0
    if (hideDone) {
      // 和列表同一棵过滤后的树：已完成父任务只在下面还有未完成子任务时才计入。
      const rows = (subset: Task[]): number => countTaskTreeBy(
        hideDoneTaskTree(filterTaskTree(buildTaskTree(subset, undefined, taskSorter), (task) => matchesTaskFilter(task, filter))),
        () => true,
      )
      const groups = new Map<string | null, Task[]>()
      for (const task of source) {
        const key = task.projectId === null || task.projectId === undefined ? null : task.projectId
        const list = groups.get(key) ?? []
        list.push(task)
        groups.set(key, list)
      }
      all = rows(source)
      inbox = rows(groups.get(null) ?? [])
      for (const [key, list] of groups) {
        if (key !== null) counts.set(key, rows(list))
      }
    } else {
      for (const task of source) {
        if (!matchesTaskFilter(task, filter)) continue
        all += 1
        if (task.projectId === null || task.projectId === undefined) inbox += 1
        else counts.set(task.projectId, (counts.get(task.projectId) ?? 0) + 1)
      }
    }
    return projectTabsOf(projectList, counts, inbox, all)
  }, [archivedMode, archivedTasks, tasks, filter, projectList, hideDone, taskSorter])

  const typeDicts = useMemo(() => dictOf('type'), [dictOf])
  const typeTabs = useMemo(() => {
    const { byType, all } = countTasksByType(buildTaskTree(projectScoped, undefined, taskSorter), filter, typeDicts.map((d) => d.code), { hideDone })
    return buildTabs(typeDicts, { ...byType, all }, { includeOther: false })
  }, [projectScoped, taskSorter, filter, typeDicts, hideDone])

  const patchFilter = useCallback((patch: Partial<TaskFilterState>): void => {
    setFilter((prev) => ({ ...prev, ...patch }))
  }, [])
  const clearFilter = useCallback((): void => { setFilter(EMPTY_TASK_FILTER) }, [])
  /** 类型页签：`ALL` 是"全部"哨兵，落回空数组；其余走与知识库同一个 `toggleTab`。 */
  const selectType = useCallback((code: string, multi: boolean): void => {
    setFilter((prev) => {
      const next = toggleTab(prev.typeCodes.length === 0 ? [ALL] : prev.typeCodes, code, multi)
      return { ...prev, typeCodes: next.includes(ALL) ? [] : next }
    })
  }, [])
  const toggleSortDir = useCallback((): void => { setSortDir((prev) => prev === 'asc' ? 'desc' : 'asc') }, [])
  const toggleOpenFilter = useCallback((field: TaskFilterField): void => {
    setOpenFilter((prev) => prev === field ? null : field)
  }, [])
  /**
   * 归档切换：副作用写在更新函数**外面** —— 放进 `setArchivedMode((prev) => …)` 里
   * 会在 React 重复调用更新函数时重复发请求（`api` 请求不是纯计算）。
   */
  const toggleHideDone = useCallback((): void => { setHideDone((prev) => !prev) }, [])
  const toggleArchived = useCallback((): void => {
    const next = !archivedMode
    setArchivedMode(next)
    if (next) {
      void api<{ tasks: Task[] }>('/api/workbench/tasks?archived=true')
        .then((r) => setArchivedTasks(r.tasks))
        .catch(() => undefined)
    }
  }, [archivedMode])
  /**
   * 项目页签是**单选**（`multi` 恒为 false）：一个任务只属于一个项目，页签也照同一个语义。
   * 传到 `toggleTab` 里走的是共享实现（点已选中项不取消选择，避免"点一下变回全部"）。
   */
  const selectProject = useCallback((code: string, multi: boolean): void => {
    setProjectDeleteArmed(false)
    setProjectFilter((prev) => (multi ? prev : code))
  }, [])
  const reloadProjects = useCallback(async (): Promise<Project[]> => {
    const result = await api<{ projects: Project[] }>(PROJECTS_API)
    setLoadedProjects(result.projects)
    return result.projects
  }, [])
  const createProject = useCallback(async (name: string): Promise<{ projectId?: string; error?: string }> => {
    try {
      const created = await api<{ project: Project }>(PROJECTS_API, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ name }),
      })
      await reloadProjects()
      // 建完直接切到新项目：用户建它的目的就是往里放任务。
      setProjectFilter(created.project.id)
      return { projectId: created.project.id }
    } catch (error) {
      return { error: error instanceof Error ? error.message : String(error) }
    }
  }, [reloadProjects])
  const renameProject = useCallback(async (projectId: string, name: string): Promise<{ error?: string }> => {
    try {
      await api(`${PROJECTS_API}/${projectId}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ name }),
      })
      await reloadProjects()
      return {}
    } catch (error) {
      return { error: error instanceof Error ? error.message : String(error) }
    }
  }, [reloadProjects])
  const deleteProject = useCallback(async (projectId: string): Promise<{ movedTasks?: number; error?: string }> => {
    try {
      const result = await api<{ movedTasks: number }>(`${PROJECTS_API}/${projectId}`, { method: 'DELETE' })
      await reloadProjects()
      // 删的正是当前页签 → 回"全部"（页签已经不存在了，不能停在一个空 id 上）。
      setProjectFilter((prev) => (prev === projectId ? ALL : prev))
      return { movedTasks: result.movedTasks }
    } catch (error) {
      return { error: error instanceof Error ? error.message : String(error) }
    }
  }, [reloadProjects])
  const armProjectDelete = useCallback((): void => { setProjectDeleteArmed(true) }, [])
  const confirmProjectDelete = useCallback(async (): Promise<void> => {
    const current = projectList.find((project) => project.id === projectFilter)
    setProjectDeleteArmed(false)
    if (current === undefined) return
    const result = await deleteProject(current.id)
    if (result.error !== undefined) {
      setProjectEditor({ open: false, mode: 'create', name: '', error: result.error })
    }
  }, [projectList, projectFilter, deleteProject])
  const openProjectEditor = useCallback((mode: 'create' | 'rename'): void => {
    // 重命名时预填当前名字：用户点进来就是要改它，空输入框是多余的一步。
    setProjectEditor({ open: true, mode, name: mode === 'rename' ? (projectList.find((project) => project.id === projectFilter)?.name ?? '') : '', error: null })
  }, [projectFilter, projectList])
  const closeProjectEditor = useCallback((): void => {
    setProjectEditor({ open: false, mode: 'create', name: '', error: null })
  }, [])
  const setProjectEditorName = useCallback((name: string): void => {
    setProjectEditor((prev) => ({ ...prev, name, error: null }))
  }, [])
  const submitProjectEditor = useCallback(async (): Promise<void> => {
    const name = projectEditor.name.trim()
    if (name === '') {
      setProjectEditor((prev) => ({ ...prev, error: '项目名不能为空' }))
      return
    }
    const current = projectList.find((p) => p.id === projectFilter)
    if (projectEditor.mode === 'rename') {
      if (current === undefined) {
        setProjectEditor((prev) => ({ ...prev, error: '当前没有选中项目' }))
        return
      }
      const result = await renameProject(current.id, name)
      if (result.error !== undefined) {
        setProjectEditor((prev) => ({ ...prev, error: result.error ?? null }))
        return
      }
    } else {
      const result = await createProject(name)
      if (result.error !== undefined) {
        setProjectEditor((prev) => ({ ...prev, error: result.error ?? null }))
        return
      }
    }
    closeProjectEditor()
  }, [projectEditor, projectList, projectFilter, renameProject, createProject, closeProjectEditor])

  /**
   * 项目被别处删掉/归档后，页签集合里可能已经找不到当前选中的那个 ——
   * 那不是"空列表"，而是"这个页签没了"，回落到全部。
   */
  useEffect(() => {
    if (projectFilter === ALL || projectFilter === INBOX) return
    if (!projectList.some((project) => project.id === projectFilter)) setProjectFilter(ALL)
  }, [projectFilter, projectList])

  const toggleExpanded = useCallback((id: string): void => {
    setExpanded((prev) => { const next = new Set(prev); if (next.has(id)) next.delete(id); else next.add(id); return next })
  }, [])
  /** 工具栏的"全部收起"只清本域这一份；今日/日历的展开集合属于日期域，由入口一并清（跨域装配）。 */
  const clearExpanded = useCallback((): void => { setExpanded(new Set()) }, [])

  return {
    filter,
    sortKey,
    sortDir,
    openFilter,
    archivedMode,
    hideDone,
    archivedTasks,
    expanded,
    sourceEmpty: projectScoped.length === 0,
    visibleTree,
    typeTabs,
    projectTabs,
    projectFilter,
    currentProject: projectList.find((project) => project.id === projectFilter),
    projectEditor,
    projectDeleteArmed,
    actions: {
      patchFilter, clearFilter, selectType, setSortKey, toggleSortDir,
      setOpenFilter, toggleOpenFilter, toggleArchived, toggleHideDone, setArchivedMode, toggleExpanded, clearExpanded,
      selectProject, createProject, renameProject, deleteProject,
      armProjectDelete, confirmProjectDelete,
      openProjectEditor, closeProjectEditor, setProjectEditorName, submitProjectEditor,
    },
  }
}
