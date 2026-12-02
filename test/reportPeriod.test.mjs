import { test } from 'node:test'
import assert from 'node:assert/strict'
import { localDateString, startOfWeek } from '../lib/client/format.js'
import { periodRange } from '../lib/api/routes/helpers.js'
import {
  isReportPeriodFuture,
  parseLocalDate,
  parseReportSessionText,
  reportAssistantPrompt,
  reportPeriodAnchor,
  reportScopeCode,
} from '../lib/shared/reportPeriod.js'
import { outlineReportSlides, reportDownloadFilename } from '../lib/reports/slides.js'
import { renderReportPptx } from '../lib/reports/pptx.js'

function localParts(iso) {
  const date = new Date(iso)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

test('week and day anchors stay on the same Monday / calendar day as the calendar', () => {
  for (const iso of ['2024-01-01', '2024-01-07', '2026-03-15', '2026-12-31']) {
    const date = parseLocalDate(iso)
    date.setHours(15, 30, 0, 0)
    assert.equal(reportPeriodAnchor('day', date), localDateString(date))
    assert.equal(reportPeriodAnchor('week', date), localDateString(startOfWeek(date)))
  }
})

test('month, quarter and year anchors are the first day of that period', () => {
  const march = parseLocalDate('2026-03-15')
  const may = parseLocalDate('2026-05-15')
  const august = parseLocalDate('2026-08-15')
  const november = parseLocalDate('2026-11-15')
  const leap = parseLocalDate('2024-02-29')
  assert.equal(reportPeriodAnchor('month', march), '2026-03-01')
  assert.equal(reportPeriodAnchor('month', leap), '2024-02-01')
  assert.equal(reportPeriodAnchor('quarter', march), '2026-01-01')
  assert.equal(reportPeriodAnchor('quarter', may), '2026-04-01')
  assert.equal(reportPeriodAnchor('quarter', august), '2026-07-01')
  assert.equal(reportPeriodAnchor('quarter', november), '2026-10-01')
  assert.equal(reportPeriodAnchor('year', march), '2026-01-01')
  assert.equal(reportPeriodAnchor('year', parseLocalDate('2026-12-31')), '2026-01-01')
})

test('periodRange: day is +1, week is +7, month/quarter/year stop at the next period start', () => {
  const day = periodRange('day', '2026-01-31')
  const week = periodRange('week', '2026-01-31')
  const month = periodRange('month', '2026-03-01')
  const midMonth = periodRange('month', '2026-12-15')
  const leapMonth = periodRange('month', '2024-02-01')
  const q1 = periodRange('quarter', '2026-01-01')
  const q2 = periodRange('quarter', '2026-04-01')
  const q3 = periodRange('quarter', '2026-07-01')
  const q4 = periodRange('quarter', '2026-10-01')
  const year = periodRange('year', '2026-01-01')

  assert.equal(localParts(day.start), '2026-01-31')
  assert.equal(localParts(day.end), '2026-02-01')
  assert.equal(localParts(week.start), '2026-01-31')
  assert.equal(localParts(week.end), '2026-02-07')
  assert.equal(localParts(month.start), '2026-03-01')
  assert.equal(localParts(month.end), '2026-04-01')
  assert.equal(localParts(midMonth.start), '2026-12-15')
  assert.equal(localParts(midMonth.end), '2027-01-01')
  assert.equal(localParts(leapMonth.end), '2024-03-01')
  assert.equal(localParts(q1.end), '2026-04-01')
  assert.equal(localParts(q2.end), '2026-07-01')
  assert.equal(localParts(q3.end), '2026-10-01')
  assert.equal(localParts(q4.end), '2027-01-01')
  assert.equal(localParts(year.start), '2026-01-01')
  assert.equal(localParts(year.end), '2027-01-01')
  assert.equal(periodRange('month', '03-01'), undefined)
  assert.equal(periodRange('year', 'not-a-date'), undefined)
})

test('a period is future only when its anchor is after the current period', () => {
  const now = new Date(2026, 2, 15, 9, 0, 0)
  assert.equal(isReportPeriodFuture('day', '2026-03-15', now), false)
  assert.equal(isReportPeriodFuture('day', '2026-03-16', now), true)
  assert.equal(isReportPeriodFuture('week', reportPeriodAnchor('week', now), now), false)
  assert.equal(isReportPeriodFuture('month', '2026-03-01', now), false)
  assert.equal(isReportPeriodFuture('month', '2026-04-01', now), true)
  assert.equal(isReportPeriodFuture('quarter', '2026-01-01', now), false)
  assert.equal(isReportPeriodFuture('quarter', '2026-04-01', now), true)
  assert.equal(isReportPeriodFuture('year', '2026-01-01', now), false)
  assert.equal(isReportPeriodFuture('year', '2027-01-01', now), true)
})

test('report session text and scope keep day/week and accept the new periods', () => {
  assert.deepEqual(parseReportSessionText('day:2026-03-02'), { periodCode: 'day', periodStart: '2026-03-02' })
  assert.deepEqual(parseReportSessionText('week:2026-03-02'), { periodCode: 'week', periodStart: '2026-03-02' })
  assert.deepEqual(parseReportSessionText('quarter:2026-04-01'), { periodCode: 'quarter', periodStart: '2026-04-01' })
  assert.equal(parseReportSessionText('nope:2026-03-01'), undefined)
  assert.equal(parseReportSessionText('day'), undefined)
  assert.equal(reportScopeCode('day'), 'day_report')
  assert.equal(reportScopeCode('week'), 'week_report')
  assert.equal(reportScopeCode('month'), 'month_report')
  assert.equal(reportScopeCode('year'), 'year_report')
})

test('day and week prompts keep the old structure; longer periods ask for slide headings', () => {
  const data = '{"completedTasks":[]}'
  const day = reportAssistantPrompt('day', '2026-03-02', data)
  const week = reportAssistantPrompt('week', '2026-03-02', data)
  const month = reportAssistantPrompt('month', '2026-03-01', data)
  assert.match(day, /日报\/周报助手/)
  assert.match(week, /日报\/周报助手/)
  assert.match(day, /结构：今日\/本周概览 → 已完成 → 进行中\/风险 → 明日\/下周建议/)
  assert.match(week, /报告周期：week（period_start=2026-03-02）/)
  assert.equal(day.includes('## 概览'), false)
  assert.match(month, /月报助手/)
  assert.match(month, /## 概览、## 已完成、## 进行中与风险、## 下一期建议/)
  assert.match(month, /period_code 填 month/)
  assert.match(month, /period_start 填 2026-03-01/)
})

test('markdown becomes a title slide, a stats slide, then one slide per heading', () => {
  const slides = outlineReportSlides({
    title: '三月总结',
    summaryMd: [
      '开头没标题',
      '',
      '## 概览',
      '本月推进了主线',
      '',
      '## 已完成',
      '- 甲',
      '- 乙',
      '',
      '## 进行中与风险',
      '```',
      '# 这不是标题',
      '```',
      '风险还在',
      '',
      '## 下一期建议',
    ].join('\n'),
    stats: { completed: 2, created: '1' },
  })
  assert.deepEqual(slides.map((slide) => slide.kind), ['title', 'stats', 'section', 'section', 'section', 'section', 'section'])
  assert.equal(slides[0].title, '三月总结')
  assert.deepEqual(slides[1].lines, ['completed：2', 'created：1'])
  assert.deepEqual(slides.slice(2).map((slide) => slide.title), ['正文', '概览', '已完成', '进行中与风险', '下一期建议'])
  assert.deepEqual(slides[2].lines, ['开头没标题'])
  assert.deepEqual(slides[4].lines, ['甲', '乙'])
  assert.deepEqual(slides[5].lines, ['# 这不是标题', '风险还在'])
  assert.deepEqual(slides[6].lines, [])
  assert.equal(reportDownloadFilename('三月/总结', '2026-03-01'), '三月 总结.pptx')
  assert.equal(reportDownloadFilename('   ', '2026-03-01'), '2026-03-01.pptx')
})

test('empty stats still produce a stats slide instead of dropping the page', () => {
  const slides = outlineReportSlides({ title: '', summaryMd: '', stats: {} })
  assert.equal(slides.length, 2)
  assert.equal(slides[0].title, '报告')
  assert.deepEqual(slides[1].lines, ['（无统计）'])
})

test('saved outline renders to a pptx zip', async () => {
  const slides = outlineReportSlides({
    title: '三月总结',
    summaryMd: '## 概览\n做完了\n## 下一期建议\n- 继续',
    stats: { completed: 1 },
  })
  const bytes = await renderReportPptx(slides)
  assert.equal(bytes.subarray(0, 2).toString('utf8'), 'PK')
  assert.ok(bytes.length > 1000)
})
