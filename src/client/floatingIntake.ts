/**
 * 悬浮录入按钮的位置与开合。
 *
 * 按钮挂在宿主 overlay 上，面板关着也在。开合只翻转「快速录入」自己的开关，
 * 不回答「工作台面板该不该打开」——那件事仍然只归 `decidePanel()`。
 *
 * 作者区是侧栏底部那条用户芯片（左下角）。按钮默认落在内容区右下角；
 * 只有盒子和它、草稿浮卡、或输入卡片相交时才往上抬。
 */

export const FLOATING_INTAKE_SIZE = 48
export const FLOATING_INTAKE_MARGIN = 22
/** 侧栏底部作者芯片占用的高度（含它脚下的空隙）。 */
export const AUTHOR_LANE_HEIGHT = 64

export interface Box {
  readonly left: number
  readonly top: number
  readonly right: number
  readonly bottom: number
}

export interface FloatingIntakePlacementInput {
  readonly viewportWidth: number
  readonly viewportHeight: number
  readonly margin: number
  readonly size: number
  /** 不能压住的盒子：作者芯片、草稿浮卡、输入卡片。 */
  readonly obstacles: readonly Box[]
}

export type FloatingIntakeBecause = 'content-corner' | 'cleared-obstacle'

export interface FloatingIntakePlacement {
  readonly right: number
  readonly bottom: number
  readonly because: FloatingIntakeBecause
}

export type IntakeToggleBecause = 'open-intake' | 'close-intake'

export interface IntakeToggle {
  /** 点完之后快速录入应不应该开着。 */
  readonly open: boolean
  readonly because: IntakeToggleBecause
}

function nonNegative(value: number): number {
  return Number.isFinite(value) && value > 0 ? value : 0
}

function hasArea(box: Box): boolean {
  return box.right > box.left && box.bottom > box.top
}

/** 视口坐标里的按钮盒子。位置的唯一投影。 */
export function floatingIntakeRect(
  viewport: { readonly width: number; readonly height: number },
  placement: { readonly right: number; readonly bottom: number },
  size: number,
): Box {
  const boxSize = Math.max(1, nonNegative(size))
  return {
    left: viewport.width - placement.right - boxSize,
    top: viewport.height - placement.bottom - boxSize,
    right: viewport.width - placement.right,
    bottom: viewport.height - placement.bottom,
  }
}

export function boxesIntersect(a: Box, b: Box): boolean {
  return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top
}

/** 侧栏底部的作者芯片占位。宽度只取侧栏，高度只取底部一条。 */
export function authorLaneBox(
  viewport: { readonly width: number; readonly height: number },
  sidebarWidth: number,
  authorLaneHeight: number,
): Box {
  const width = Math.min(nonNegative(sidebarWidth), Math.max(0, viewport.width))
  const height = Math.min(nonNegative(authorLaneHeight), Math.max(0, viewport.height))
  return {
    left: 0,
    top: viewport.height - height,
    right: width,
    bottom: viewport.height,
  }
}

/**
 * 右下角悬浮按钮该贴在哪。
 *
 * 先贴右下角，再逐次抬到当前相交障碍的上沿之外。抬不动（视口太矮）就停。
 */
export function placeFloatingIntake(input: FloatingIntakePlacementInput): FloatingIntakePlacement {
  const margin = nonNegative(input.margin)
  const size = Math.max(1, nonNegative(input.size))
  const viewport = { width: input.viewportWidth, height: input.viewportHeight }
  const right = margin
  const maxBottom = Math.max(margin, viewport.height - size - margin)
  let bottom = margin
  let because: FloatingIntakeBecause = 'content-corner'
  const obstacles = input.obstacles.filter(hasArea)
  for (let step = 0; step < obstacles.length + 1; step += 1) {
    const button = floatingIntakeRect(viewport, { right, bottom }, size)
    let needed = bottom
    for (const obstacle of obstacles) {
      if (!boxesIntersect(button, obstacle)) continue
      const clear = viewport.height - obstacle.top + margin
      if (clear > needed) needed = clear
    }
    const next = Math.min(needed, maxBottom)
    if (next === bottom) break
    bottom = next
    because = 'cleared-obstacle'
  }
  return { right, bottom, because }
}

/** 悬浮按钮这一下：开着就收，关着就开。面板显隐不在这里决定。 */
export function decideIntakeToggle(currentlyOpen: boolean): IntakeToggle {
  if (currentlyOpen) return { open: false, because: 'close-intake' }
  return { open: true, because: 'open-intake' }
}
