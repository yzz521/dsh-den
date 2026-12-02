/**
 * 主工作区的页头：页面标题 + 全局动作。
 *
 * 导航与项目分组在 `WorkbenchRail`；这里只保留「当前页标题」和会影响整个工作台的动作，
 * 避免把左侧栏的状态再复制一份到顶栏。
 */
import type { WorkbenchAssembly } from './assembly.js'
import { Icon } from '../components/Icon.js'
import { useI18n } from '../i18n.js'

const TITLES: Record<string, string> = {
  today: '今日',
  calendar: '日历',
  list: '任务',
  knowledge: '知识库',
  ideas: '点子',
}

export function WorkbenchHeader(props: WorkbenchAssembly): JSX.Element {
  const { t } = useI18n()
  const { busy } = props.busyApi
  const { setPendingOpen } = props.draftsApi.actions
  const { view } = props.nav
  const { closePanel, collapseAll, forms, openQuickEntry, pendingCount } = props
  return (
    <div className="wb-h">
      <div className="wb-page-head">
        <div className="wb-eyebrow">PERSONAL DESK</div>
        <h1 className="wb-page-title">{t(TITLES[view] ?? '任务')}</h1>
      </div>
      <div className="wb-head-actions">
        {pendingCount > 0 && (
          <button className="wb-pending-pill" onClick={() => setPendingOpen(true)} title={t('待你处理的草稿与提醒')}>
            <Icon name="bell" size={13} />{t('待处理')} <span className="count">{pendingCount}</span>
          </button>
        )}
        <button className="wb-btn primary" onClick={openQuickEntry} disabled={busy}><Icon name="sparkles" /><span className="wb-label">{t('快速录入')}</span></button>
        <button className="wb-btn" onClick={() => forms.actions.toggleCreate()}><Icon name="plus" /><span className="wb-label">{t('新建')}</span></button>
        <button className="wb-btn" onClick={collapseAll}><Icon name="list" /><span className="wb-label">{t('收起全部')}</span></button>
        <button className="wb-btn" onClick={() => closePanel()}><Icon name="back" /><span className="wb-label">{t('返回对话')}</span></button>
      </div>
    </div>
  )
}
