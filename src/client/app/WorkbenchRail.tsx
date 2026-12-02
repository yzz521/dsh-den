/**
 * 左侧栏：品牌、一级导航、项目分组、设置。
 *
 * 只渲染 `WorkbenchAssembly` 里的既有状态与意图，不持有任何 local state，
 * 也不直接调 fetch —— 与其它视图层同一纪律（D17）。
 */
import type { WorkbenchAssembly } from './assembly.js'
import type { WorkbenchView } from './contracts.js'
import { Icon } from '../components/Icon.js'
import { useI18n } from '../i18n.js'

const NAV: Array<{ view: WorkbenchView; label: string; icon: 'today' | 'calendar' | 'list' | 'book' | 'idea' }> = [
  { view: 'today', label: '今日', icon: 'today' },
  { view: 'calendar', label: '日历', icon: 'calendar' },
  { view: 'list', label: '任务', icon: 'list' },
  { view: 'knowledge', label: '知识库', icon: 'book' },
  { view: 'ideas', label: '点子', icon: 'idea' },
]

export function WorkbenchRail(props: WorkbenchAssembly): JSX.Element {
  const { t } = useI18n()
  const { view, actions: navActions } = props.nav
  const { projectTabs, projectFilter, actions: projectActions } = props.taskList
  const { setShowSettings } = props.prefs.actions

  return (
    <aside className="wb-rail" aria-label={t('工作台导航')}>
      <div className="wb-rail-brand"><Icon name="calendar" size={18} /><span>{t('个人工作台')}</span></div>

      <nav className="wb-rail-nav">
        {NAV.map((item) => (
          <button
            key={item.view}
            className={`wb-rail-item ${view === item.view ? 'on' : ''}`}
            aria-current={view === item.view ? 'page' : undefined}
            onClick={() => navActions.setView(item.view)}
          >
            <Icon name={item.icon} size={16} />
            <span>{t(item.label)}</span>
          </button>
        ))}
      </nav>

      <div className="wb-rail-projects">
        <div className="wb-rail-label">
          <span>{t('项目')}</span>
          <button
            className="wb-rail-add"
            title={t('新建项目')}
            aria-label={t('新建项目')}
            onClick={() => { navActions.setView('list'); projectActions.openProjectEditor('create') }}
          >
            <Icon name="plus" size={13} />
          </button>
        </div>
        {projectTabs.map((tab) => (
          <button
            key={tab.code}
            className={`wb-rail-project ${projectFilter === tab.code ? 'on' : ''}`}
            onClick={() => { navActions.setView('list'); projectActions.selectProject(tab.code, false) }}
          >
            <Icon name="folder" size={14} />
            <span className="wb-rail-project-name">{tab.name}</span>
            <span className="wb-rail-count">{tab.count}</span>
          </button>
        ))}
      </div>

      <div className="wb-rail-foot">
        <button className="wb-rail-item" onClick={() => setShowSettings((v) => !v)}>
          <Icon name="settings" size={16} />
          <span>{t('设置')}</span>
        </button>
      </div>
    </aside>
  )
}
