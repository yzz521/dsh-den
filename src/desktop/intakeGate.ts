/**
 * 全局悬浮球和窗口内客户端之间的一次性开关。
 *
 * 球在别的软件里被点到时只把标记置上；工作台页面轮询时取走，并打开快速录入。
 * 标记留在内存里：DSH 还没把页面挂上时，点击不会丢。
 */

export type GlobalIntakeAction = 'intake' | 'panel' | 'calendar'

export interface GlobalIntakeGate {
  request(action?: GlobalIntakeAction): void
  poll(): { open: boolean; ball: boolean; action: GlobalIntakeAction | null }
  setBall(ready: boolean): void
}

export function createGlobalIntakeGate(): GlobalIntakeGate {
  let pending = false
  let action: GlobalIntakeAction | null = null
  let ball = false
  return {
    request(next: GlobalIntakeAction = 'intake') {
      pending = true
      action = next
    },
    poll() {
      const open = pending
      const taken = open ? action : null
      pending = false
      action = null
      return { open, ball, action: taken }
    },
    setBall(ready: boolean) { ball = ready },
  }
}
