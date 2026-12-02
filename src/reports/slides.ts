/**
 * 把已保存的报告拆成幻灯片提纲。
 *
 * 顺序固定：标题页、统计页，然后按 Markdown 标题各一页。
 * 不 import React、不碰 pptxgenjs，方便 node --test 直接断言结构。
 */

export type ReportSlideKind = 'title' | 'stats' | 'section'

export interface ReportSlide {
  kind: ReportSlideKind
  title: string
  lines: string[]
}

const HEADING_RE = /^(#{1,6})[ \t]+(.+?)[ \t]*#*[ \t]*$/

export function outlineReportSlides(input: {
  title: string
  summaryMd: string
  stats: Record<string, unknown>
}): ReportSlide[] {
  const slides: ReportSlide[] = [
    { kind: 'title', title: input.title.trim() === '' ? '报告' : input.title.trim(), lines: [] },
    { kind: 'stats', title: '统计', lines: statLines(input.stats) },
  ]
  for (const section of splitMarkdownSections(input.summaryMd)) {
    slides.push({ kind: 'section', title: section.title, lines: section.lines })
  }
  return slides
}

export function reportDownloadFilename(title: string, periodStart: string): string {
  const raw = title.trim() === '' ? periodStart : title.trim()
  const cleaned = raw.replace(/[\\/:*?"<>|\r\n]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80)
  return `${cleaned === '' ? 'report' : cleaned}.pptx`
}

function statLines(stats: Record<string, unknown>): string[] {
  const lines = Object.entries(stats).map(([key, value]) => `${key}：${statValue(value)}`)
  return lines.length > 0 ? lines : ['（无统计）']
}

function statValue(value: unknown): string {
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean' || value === null) return String(value)
  try { return JSON.stringify(value) } catch { return String(value) }
}

function splitMarkdownSections(markdown: string): Array<{ title: string; lines: string[] }> {
  const sections: Array<{ title: string; lines: string[] }> = []
  let current: { title: string; lines: string[] } | undefined
  let inFence = false
  const push = (): void => {
    if (current === undefined) return
    if (current.title === '正文' && current.lines.length === 0) return
    sections.push(current)
  }
  for (const raw of markdown.split(/\r?\n/)) {
    const line = raw.trim()
    if (line.startsWith('```')) {
      inFence = !inFence
      continue
    }
    if (!inFence) {
      const heading = HEADING_RE.exec(line)
      if (heading !== null) {
        push()
        current = { title: heading[2].trim(), lines: [] }
        continue
      }
    }
    const bullet = toBullet(line)
    if (bullet === undefined) continue
    if (current === undefined) current = { title: '正文', lines: [] }
    current.lines.push(bullet)
  }
  push()
  return sections
}

function toBullet(line: string): string | undefined {
  if (line === '' || line === '---' || line === '***') return undefined
  const item = /^([-*+]|\d+[.)])\s+(.*)$/.exec(line)
  const text = (item !== null ? item[2] : line).trim()
  return text === '' ? undefined : text
}
