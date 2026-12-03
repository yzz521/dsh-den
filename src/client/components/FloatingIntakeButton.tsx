/**
 * 右下角悬浮录入。面板关着也挂在宿主 overlay 上。
 *
 * 点一下走现有的 `openQuickEntry` / `closeIntake`，不新做表单，也不打开工作台面板。
 * 摆在哪只问 `placeFloatingIntake()`。
 */
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { Icon } from './Icon.js'
import { useI18n } from '../i18n.js'
import { floatingButtonMount } from '../overlayMount.js'
import {
  AUTHOR_LANE_HEIGHT,
  FLOATING_INTAKE_MARGIN,
  FLOATING_INTAKE_SIZE,
  authorLaneBox,
  decideIntakeToggle,
  placeFloatingIntake,
  type Box,
  type FloatingIntakePlacement,
} from '../floatingIntake.js'

/** 只量宿主输入卡片的盒子，不拿它当挂载点。属性名来自宿主 InputBar，没有就当没有这张卡片。 */
const COMPOSER_CARD = '[data-composer-card]'
/** 桌宠默认也贴右下角。量到它就把录入球抬到它上方，避免叠在一起。 */
const PET_ROOT = '.dsh-pet-root'

const REST: FloatingIntakePlacement = {
  right: FLOATING_INTAKE_MARGIN,
  bottom: FLOATING_INTAKE_MARGIN,
  because: 'content-corner',
}

function boxOf(element: Element | null): Box | null {
  if (!(element instanceof HTMLElement)) return null
  const rect = element.getBoundingClientRect()
  if (rect.width <= 0 || rect.height <= 0) return null
  return { left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom }
}

function readPlacement(): FloatingIntakePlacement {
  const sidebarRaw = getComputedStyle(document.documentElement).getPropertyValue('--wb-sidebar-w').trim()
  const sidebar = Number.parseFloat(sidebarRaw)
  const viewport = { width: window.innerWidth, height: window.innerHeight }
  const obstacles: Box[] = [
    authorLaneBox(viewport, Number.isFinite(sidebar) ? sidebar : 280, AUTHOR_LANE_HEIGHT),
  ]
  const dock = boxOf(document.querySelector('.wb-dock'))
  if (dock !== null) obstacles.push(dock)
  const composer = boxOf(document.querySelector(COMPOSER_CARD))
  if (composer !== null) obstacles.push(composer)
  const pet = boxOf(document.querySelector(PET_ROOT))
  if (pet !== null) obstacles.push(pet)
  return placeFloatingIntake({
    viewportWidth: viewport.width,
    viewportHeight: viewport.height,
    margin: FLOATING_INTAKE_MARGIN,
    size: FLOATING_INTAKE_SIZE,
    obstacles,
  })
}

export function FloatingIntakeButton({ open, onOpen, onClose, suspended = false }: {
  open: boolean
  onOpen: () => void
  onClose: () => void
  /** 全局球已经浮在所有软件上时，窗口里这份就让开。 */
  suspended?: boolean
}): JSX.Element | null {
  const { t } = useI18n()
  const [place, setPlace] = useState<FloatingIntakePlacement>(REST)

  useEffect(() => {
    let resizeObserver: ResizeObserver | undefined
    const watched = new Set<Element>()
    const api = {
      measure(): void {
        const next = readPlacement()
        setPlace((prev) => (prev.right === next.right && prev.bottom === next.bottom && prev.because === next.because ? prev : next))
        api.watch(document.querySelector('.wb-dock'))
        api.watch(document.querySelector(COMPOSER_CARD))
        api.watch(document.querySelector(PET_ROOT))
      },
      watch(element: Element | null): void {
        if (!(element instanceof HTMLElement) || typeof ResizeObserver === 'undefined' || watched.has(element)) return
        resizeObserver ??= new ResizeObserver(() => api.measure())
        resizeObserver.observe(element)
        watched.add(element)
      },
    }
    api.measure()
    window.addEventListener('resize', api.measure)
    const styleObserver = new MutationObserver(api.measure)
    styleObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['style'] })
    const childObserver = new MutationObserver(api.measure)
    childObserver.observe(floatingButtonMount(), { childList: true })
    return () => {
      window.removeEventListener('resize', api.measure)
      styleObserver.disconnect()
      childObserver.disconnect()
      resizeObserver?.disconnect()
    }
  }, [])

  const label = open ? t('收起') : t('快速录入')
  const button = (
    <button
      type="button"
      className="wb-float-intake"
      data-wb-float-intake=""
      style={{ right: place.right, bottom: place.bottom }}
      aria-pressed={open}
      aria-label={label}
      title={label}
      onClick={() => {
        const next = decideIntakeToggle(open)
        if (next.open) onOpen()
        else onClose()
      }}
    >
      <Icon name="sparkles" size={18} />
    </button>
  )
  if (suspended) return null
  if (typeof document === 'undefined') return button
  return createPortal(button, floatingButtonMount())
}
