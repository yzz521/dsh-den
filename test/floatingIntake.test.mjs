/**
 * 悬浮录入按钮：右下角，让开侧栏底部的作者芯片，再点一下收起。
 * 面板显隐不在这里判定。
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  AUTHOR_LANE_HEIGHT,
  FLOATING_INTAKE_MARGIN,
  FLOATING_INTAKE_SIZE,
  authorLaneBox,
  boxesIntersect,
  decideIntakeToggle,
  floatingIntakeRect,
  placeFloatingIntake,
} from '../lib/client/floatingIntake.js'

const viewport = { width: 1440, height: 900 }

function place(obstacles, size = { width: viewport.width, height: viewport.height }) {
  return placeFloatingIntake({
    viewportWidth: size.width,
    viewportHeight: size.height,
    margin: FLOATING_INTAKE_MARGIN,
    size: FLOATING_INTAKE_SIZE,
    obstacles,
  })
}

test('宽屏时按钮贴在内容区右下角，不压侧栏底部的作者芯片', () => {
  const author = authorLaneBox(viewport, 280, AUTHOR_LANE_HEIGHT)
  const spot = place([author])
  assert.equal(spot.because, 'content-corner')
  assert.deepEqual({ right: spot.right, bottom: spot.bottom }, { right: 22, bottom: 22 })
  const button = floatingIntakeRect(viewport, spot, FLOATING_INTAKE_SIZE)
  assert.equal(boxesIntersect(button, author), false)
  assert.ok(button.left >= 280)
})

test('右下角已有草稿浮卡或输入卡片时，按钮抬到它们上方', () => {
  const dock = { left: 860, top: 900 - 18 - 220, right: 1440 - 18, bottom: 900 - 18 }
  const aboveDock = place([dock])
  assert.equal(aboveDock.because, 'cleared-obstacle')
  assert.equal(aboveDock.bottom, 18 + 220 + FLOATING_INTAKE_MARGIN)
  assert.equal(boxesIntersect(floatingIntakeRect(viewport, aboveDock, FLOATING_INTAKE_SIZE), dock), false)

  const composer = { left: 360, top: 760, right: 1440, bottom: 900 }
  const aboveComposer = place([composer])
  assert.equal(aboveComposer.bottom, 900 - 760 + FLOATING_INTAKE_MARGIN)
  assert.equal(boxesIntersect(floatingIntakeRect(viewport, aboveComposer, FLOATING_INTAKE_SIZE), composer), false)
})

test('角落会压进侧栏时，按钮抬到作者芯片之上', () => {
  const narrow = { width: 300, height: 800 }
  const author = authorLaneBox(narrow, 280, AUTHOR_LANE_HEIGHT)
  const spot = place([author], narrow)
  assert.equal(spot.because, 'cleared-obstacle')
  assert.equal(spot.bottom, AUTHOR_LANE_HEIGHT + FLOATING_INTAKE_MARGIN)
  const button = floatingIntakeRect(narrow, spot, FLOATING_INTAKE_SIZE)
  assert.equal(boxesIntersect(button, author), false)
})

test('再点一次收起快速录入，不在这里决定面板开关', () => {
  assert.deepEqual(decideIntakeToggle(false), { open: true, because: 'open-intake' })
  assert.deepEqual(decideIntakeToggle(true), { open: false, because: 'close-intake' })
})
