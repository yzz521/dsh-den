/**
 * D17 / P3-1：任务页左侧列表视图（搜索 / 状态与优先级下拉 / 类型页签 / 排序与清空 / 归档切换 / 任务树 / 三种空态）。
 *
 * 本文件**不持有状态**：`model` 是 `hooks/useTaskListModel.ts` 的返回值，
 * 其余 props 都是入口已算好的只读快照或跨域回调（设计 §5：展示组件不拿跨域 setter、不自行调 HTTP）。
 */
import { ALL, TabBar } from '../components/TabBar.js'
import { INBOX } from '../hooks/useTaskListModel.js'
import { MultiSelectDropdown, TaskTreeRows, countTaskTree, type PendingMap } from '../components/TaskList.js'
import { Icon } from '../components/Icon.js'
import { isTaskFilterEmpty, type TaskSortKey } from '../taskFilterSort.js'
import type { UseTaskListModelResult } from '../hooks/useTaskListModel.js'
import type { Dict, Task } from '../viewTypes.js'
import { useI18n } from '../i18n.js'

export type TaskListViewProps = {
  model: UseTaskListModelResult
  dictOf: (kind: string) => Dict[]
  dicts: Dict[]
  selectedId?: string
  pending?: PendingMap
  childrenOf?: (taskId: string) => readonly Task[] | undefined
  onOpen: (task: Task) => void
}

export function TaskListView({ model, dictOf, dicts, selectedId, pending, childrenOf, onOpen }: TaskListViewProps): JSX.Element {
  const { t } = useI18n()
  return (
    <>
              <div style={{ position: 'relative', zIndex: 25, display: 'flex', gap: 8, marginBottom: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                <input
                  style={{ position: 'relative', zIndex: 25, flex: 1, minWidth: 140, background: 'var(--dsw-alias-bg-base,#17171a)', border: '1px solid var(--dsw-alias-border-l1,rgba(255,255,255,.15))', color: 'inherit', borderRadius: 8, padding: '7px 10px' }}
                  placeholder={t('搜索标题 / 描述')}
                  value={model.filter.keyword}
                  onChange={(e) => model.actions.patchFilter({ keyword: e.target.value })}
                />
                <MultiSelectDropdown
                  label={t('状态')}
                  options={dictOf('status')}
                  selected={model.filter.statusCodes}
                  open={model.openFilter === 'status'}
                  onToggle={() => model.actions.toggleOpenFilter('status')}
                  onClose={() => model.actions.setOpenFilter(null)}
                  onChange={(codes) => model.actions.patchFilter({ statusCodes: codes })}
                />
                <MultiSelectDropdown
                  label={t('优先级')}
                  options={dictOf('priority')}
                  selected={model.filter.priorityCodes}
                  open={model.openFilter === 'priority'}
                  onToggle={() => model.actions.toggleOpenFilter('priority')}
                  onClose={() => model.actions.setOpenFilter(null)}
                  onChange={(codes) => model.actions.patchFilter({ priorityCodes: codes })}
                />
              </div>
              {/* 项目页签（本 fork 新增）：全部 / 收集箱 / 每个项目。
                  单选（一个任务只属于一个项目）；新建/改名/删除都在这一行完成 ——
                  项目就是任务列表的一个维度，不该再塞一个"设置页"。 */}
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginBottom: 4 }}>
                <TabBar
                  tabs={model.projectTabs.map((tab) => (tab.code === ALL ? { ...tab, name: t('全部项目') } : tab))}
                  selected={[model.projectFilter]}
                  onSelect={(code, multi) => model.actions.selectProject(code, multi)}
                  ariaLabel={t('项目')}
                />
                {!model.projectEditor.open && (
                  <button className="wb-btn" onClick={() => model.actions.openProjectEditor('create')}>{t('＋ 项目')}</button>
                )}
                {!model.projectEditor.open && model.currentProject !== undefined && (
                  <>
                    <button className="wb-btn" onClick={() => model.actions.openProjectEditor('rename')}>{t('重命名')}</button>
                    <button
                      className="wb-btn"
                      onClick={() => { if (model.projectDeleteArmed) void model.actions.confirmProjectDelete(); else model.actions.armProjectDelete() }}
                      title={t('项目下的任务会移到收集箱，不会删除任务')}
                    >
                      {model.projectDeleteArmed ? t('确认删除项目？任务会移到收集箱') : t('删除项目')}
                    </button>
                  </>
                )}
              </div>
              {model.projectEditor.open && (
                <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginBottom: 8 }}>
                  <input
                    autoFocus
                    style={{ background: 'var(--dsw-alias-bg-base,#17171a)', border: '1px solid var(--dsw-alias-border-l1,rgba(255,255,255,.15))', color: 'inherit', borderRadius: 8, padding: '7px 10px', minWidth: 180 }}
                    placeholder={model.projectEditor.mode === 'create' ? t('新项目名称（最多 40 字）') : t('项目名称（最多 40 字）')}
                    value={model.projectEditor.name}
                    onChange={(e) => model.actions.setProjectEditorName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') void model.actions.submitProjectEditor()
                      if (e.key === 'Escape') model.actions.closeProjectEditor()
                    }}
                  />
                  <button className="wb-btn" onClick={() => void model.actions.submitProjectEditor()}>{t('保存')}</button>
                  <button className="wb-btn" onClick={() => model.actions.closeProjectEditor()}>{t('取消')}</button>
                  {model.projectEditor.error !== null && (
                    <span style={{ fontSize: 12, color: 'var(--dsw-alias-brand-red,#e5484d)' }}>{model.projectEditor.error}</span>
                  )}
                </div>
              )}
              {/* 类型从「多选下拉」升为 Tab（与知识库一致）；点=单选，Ctrl/Cmd+点=多选。
                  状态与优先级仍保留下拉（同维度多选在那里更合适）。 */}
              <TabBar
                tabs={model.typeTabs.map((tab) => (tab.code === ALL ? { ...tab, name: t('全部') } : tab))}
                selected={model.filter.typeCodes.length === 0 ? [ALL] : model.filter.typeCodes}
                onSelect={(code, multi) => model.actions.selectType(code, multi)}
                ariaLabel={t('任务类型')}
              />
              <div style={{ display: 'flex', gap: 8, marginBottom: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                <span style={{ fontSize: 12, color: 'var(--dsw-alias-label-secondary)' }}>{t('排序')}</span>
                <select
                  style={{ background: 'var(--dsw-alias-bg-base,#17171a)', border: '1px solid var(--dsw-alias-border-l1,rgba(255,255,255,.15))', color: 'inherit', borderRadius: 8, padding: '7px 10px' }}
                  value={model.sortKey}
                  onChange={(e) => model.actions.setSortKey(e.target.value as TaskSortKey)}
                >
                  <option value="dueAt">{t('截止时间')}</option>
                  <option value="priority">{t('优先级')}</option>
                  <option value="createdAt">{t('创建时间')}</option>
                  <option value="title">{t('标题')}</option>
                </select>
                <button className="wb-btn" onClick={() => model.actions.toggleSortDir()} title={model.sortDir === 'asc' ? t('当前升序，点击切换为降序') : t('当前降序，点击切换为升序')}>
                  {model.sortDir === 'asc' ? t('↑ 升序') : t('↓ 降序')}
                </button>
                <span style={{ fontSize: 12, color: 'var(--dsw-alias-label-secondary)' }}>{t('共 {n} 条', { n: countTaskTree(model.visibleTree) })}</span>
                <div style={{ flex: 1 }} />
                <button className="wb-btn" disabled={isTaskFilterEmpty(model.filter)} onClick={() => model.actions.clearFilter()}><Icon name="refresh" />{t('清空')}</button>
                <button className="wb-btn" onClick={() => model.actions.toggleArchived()}>{model.archivedMode ? t('返回任务') : t('查看归档')}</button>
              </div>
              <div className="wb-list">
                <TaskTreeRows roots={model.visibleTree} depth={0} expanded={model.expanded} toggle={model.actions.toggleExpanded} dicts={dicts} onOpen={onOpen} selectedId={selectedId} pending={pending} childrenOf={childrenOf} />
                {model.archivedMode && model.sourceEmpty && <div className="wb-empty">{t('没有归档任务')}</div>}
                {!model.archivedMode && model.sourceEmpty && model.projectFilter === INBOX && <div className="wb-empty">{t('收集箱是空的：不属于任何项目的任务都会落在这里')}</div>}
                {!model.archivedMode && model.sourceEmpty && model.projectFilter !== INBOX && model.projectFilter !== ALL && <div className="wb-empty">{t('这个项目下还没有任务，点“快速录入”或“新建”开始')}</div>}
                {!model.archivedMode && model.sourceEmpty && model.projectFilter === ALL && <div className="wb-empty">{t('还没有任务，点“快速录入”或“新建”开始')}</div>}
                {!isTaskFilterEmpty(model.filter) && model.visibleTree.length === 0 && <div className="wb-empty">{t('没有符合条件的任务，点“清空”恢复完整列表')}</div>}
              </div>
    </>
  )
}
