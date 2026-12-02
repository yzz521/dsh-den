/**
 * 报告周期的唯一口径：日 / 周 / 月 / 季 / 年。
 *
 * 锚点（这一天落在哪个周期的第一天）和区间（period_start 到下一周期第一天）
 * 都在这里算。周的周一公式与日历 `startOfWeek` 是同一份，不许再写一个周日首日。
 * 不 import React、不碰 DOM，服务端和客户端共用。
 */

export const REPORT_PERIOD_CODES = ['day', 'week', 'month', 'quarter', 'year'] as const

export type ReportPeriodCode = (typeof REPORT_PERIOD_CODES)[number]

const PERIOD_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/

export function isReportPeriodCode(value: unknown): value is ReportPeriodCode {
  return typeof value === 'string' && (REPORT_PERIOD_CODES as readonly string[]).includes(value)
}

export function reportPeriodLabel(periodCode: ReportPeriodCode): string {
  switch (periodCode) {
    case 'day': return '日报'
    case 'week': return '周报'
    case 'month': return '月报'
    case 'quarter': return '季报'
    case 'year': return '年报'
    default: return assertNever(periodCode)
  }
}

/** 空态里的「当天 / 本周 / …」。 */
export function reportPeriodNoun(periodCode: ReportPeriodCode): string {
  switch (periodCode) {
    case 'day': return '当天'
    case 'week': return '本周'
    case 'month': return '本月'
    case 'quarter': return '本季'
    case 'year': return '本年'
    default: return assertNever(periodCode)
  }
}

/** `ai_session_scope` 字典 code。day → day_report，与既有日报/周报登记一致。 */
export function reportScopeCode(periodCode: ReportPeriodCode): string {
  return `${periodCode}_report`
}

export function isReportSessionScope(scopeCode: string): boolean {
  return REPORT_PERIOD_CODES.some((code) => reportScopeCode(code) === scopeCode)
}

/** 本地日历日的 00:00。周一为首日，与 `client/format.ts` 的 `startOfWeek` 同一公式。 */
export function startOfWeekMonday(date: Date): Date {
  const x = new Date(date.getFullYear(), date.getMonth(), date.getDate())
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7))
  return x
}

export function parseLocalDate(iso: string): Date {
  const match = PERIOD_DATE_RE.exec(iso)
  if (match === null) return new Date(NaN)
  return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
}

function formatYmd(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

/**
 * 选中日期所在周期的第一天。
 * 月 = 该月 1 日；季 = 1/4/7/10 月 1 日；年 = 当年 1 月 1 日；周 = 周一。
 */
export function reportPeriodAnchor(periodCode: ReportPeriodCode, date: Date): string {
  const local = new Date(date.getFullYear(), date.getMonth(), date.getDate())
  switch (periodCode) {
    case 'day':
      return formatYmd(local)
    case 'week':
      return formatYmd(startOfWeekMonday(local))
    case 'month':
      return formatYmd(new Date(local.getFullYear(), local.getMonth(), 1))
    case 'quarter':
      return formatYmd(new Date(local.getFullYear(), Math.floor(local.getMonth() / 3) * 3, 1))
    case 'year':
      return formatYmd(new Date(local.getFullYear(), 0, 1))
    default:
      return assertNever(periodCode)
  }
}

/** 锚点晚于「现在所在的同一周期」才算未来。字符串比较对 YYYY-MM-DD 成立。 */
export function isReportPeriodFuture(periodCode: ReportPeriodCode, anchor: string, now: Date): boolean {
  return anchor > reportPeriodAnchor(periodCode, now)
}

/**
 * `[start, end)`：start 是传入的 period_start 本地零点（不重新吸附），
 * end 是下一周期的第一天。日 +1 天，周 +7 天；月到下月 1 日，季到下季第一天，年到次年 1 月 1 日。
 */
export function reportPeriodBounds(periodCode: ReportPeriodCode, periodStart: string): { start: Date; end: Date } | undefined {
  const match = PERIOD_DATE_RE.exec(periodStart)
  if (match === null) return undefined
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const start = new Date(year, month - 1, day)
  if (Number.isNaN(start.getTime())) return undefined
  switch (periodCode) {
    case 'day': {
      const end = new Date(start)
      end.setDate(end.getDate() + 1)
      return { start, end }
    }
    case 'week': {
      const end = new Date(start)
      end.setDate(end.getDate() + 7)
      return { start, end }
    }
    case 'month':
      return { start, end: new Date(year, month, 1) }
    case 'quarter':
      return { start, end: new Date(year, Math.floor((month - 1) / 3) * 3 + 3, 1) }
    case 'year':
      return { start, end: new Date(year + 1, 0, 1) }
    default:
      return assertNever(periodCode)
  }
}

export function reportSessionTitle(periodCode: ReportPeriodCode, periodStart: string): string {
  return `${reportPeriodLabel(periodCode)}：${periodStart}`
}

/** 页签文案。日报不带「起」，其余周期带起始日，与原来的周报按钮同一句话式。 */
export function reportPeriodTabLabel(periodCode: ReportPeriodCode, day: Date): string {
  const anchor = reportPeriodAnchor(periodCode, day)
  const name = reportPeriodLabel(periodCode)
  return periodCode === 'day' ? `${name}（${anchor}）` : `${name}（${anchor} 起）`
}

/** 会话文本 `month:2026-03-01`。认不出就返回 undefined，不许默认成日报。 */
export function parseReportSessionText(text: string): { periodCode: ReportPeriodCode; periodStart: string } | undefined {
  const splitAt = text.indexOf(':')
  if (splitAt <= 0) return undefined
  const periodCode = text.slice(0, splitAt)
  const periodStart = text.slice(splitAt + 1)
  if (!isReportPeriodCode(periodCode) || !PERIOD_DATE_RE.test(periodStart)) return undefined
  return { periodCode, periodStart }
}

export function reportPptxPath(periodCode: ReportPeriodCode, periodStart: string): string {
  return `/api/workbench/reports/${encodeURIComponent(periodCode)}/${encodeURIComponent(periodStart)}/pptx`
}

/**
 * 报告会话提示词。日/周保持原句；月/季/年按幻灯片标题来写，方便确认后拆成 PPT。
 */
export function reportAssistantPrompt(periodCode: ReportPeriodCode, periodStart: string, contextJson: string): string {
  const intro = periodCode === 'day' || periodCode === 'week'
    ? '你是“个人工作台”的日报/周报助手。请根据下面 JSON 数据生成一份 Markdown 报告，然后调用 workbench_submit_report。'
    : `你是“个人工作台”的${reportPeriodLabel(periodCode)}助手。请根据下面 JSON 数据生成一份 Markdown 报告，然后调用 workbench_submit_report。`
  const requirements = periodCode === 'day' || periodCode === 'week'
    ? `要求：
- 结构：今日/本周概览 → 已完成 → 进行中/风险 → 明日/下周建议
- 只依据给定数据，不要编造；数据不足时如实说明
- title 简洁；summary_md 用 Markdown；stats 可附 {completed, created} 等数字
- 只提交草稿，不要修改任务，不要执行任务。`
    : `要求：
- summary_md 用 Markdown 标题分成这些幻灯片：## 概览、## 已完成、## 进行中与风险、## 下一期建议
- 只依据给定数据，不要编造；数据不足时如实说明
- title 简洁；summary_md 用 Markdown；stats 可附 {completed, created} 等数字
- period_code 填 ${periodCode}；period_start 填 ${periodStart}
- 只提交草稿，不要修改任务，不要执行任务。`
  return `${intro}\n\n报告周期：${periodCode}（period_start=${periodStart}）\n数据：\n${contextJson}\n\n${requirements}`
}

function assertNever(value: never): never {
  throw new Error(`unknown report period: ${String(value)}`)
}
