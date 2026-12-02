/**
 * 把幻灯片提纲写成 .pptx。只在服务端调用，浏览器不拼文件。
 *
 * pptxgenjs 的类型用了 `export as namespace`，在 NodeNext 下默认导入不能直接 `new`。
 * 运行时 ESM 默认导出就是那个构造函数，这里只把类型收窄到我们用到的方法。
 */
import PptxGenJS from 'pptxgenjs'
import type { ReportSlide } from './slides.js'

const FONT = 'Microsoft YaHei'

interface PptxSlide {
  addText: (text: unknown, options?: Record<string, unknown>) => void
}
interface PptxFile {
  layout: string
  title: string
  addSlide: () => PptxSlide
  write: (props: { outputType: 'nodebuffer' }) => Promise<string | ArrayBuffer | Blob | Uint8Array>
}

function createPptx(): PptxFile {
  const Ctor = PptxGenJS as unknown as new () => PptxFile
  return new Ctor()
}

export async function renderReportPptx(slides: readonly ReportSlide[]): Promise<Buffer> {
  const pptx = createPptx()
  pptx.layout = 'LAYOUT_WIDE'
  pptx.title = slides[0]?.title ?? '报告'
  for (const slide of slides) {
    const page = pptx.addSlide()
    if (slide.kind === 'title') {
      page.addText(slide.title, {
        x: 0.8, y: 2.4, w: 11.6, h: 1.6,
        fontFace: FONT, fontSize: 40, bold: true, color: '1F2933',
      })
      continue
    }
    page.addText(slide.title, {
      x: 0.6, y: 0.4, w: 12, h: 0.7,
      fontFace: FONT, fontSize: 28, bold: true, color: '1F2933',
    })
    const lines = slide.lines.length > 0 ? slide.lines : ['（无）']
    page.addText(lines.map((line) => ({ text: line, options: { breakLine: true, bullet: { code: '2022' } } })), {
      x: 0.6, y: 1.3, w: 12, h: 5.6,
      fontFace: FONT, fontSize: 18, color: '243037', valign: 'top',
    })
  }
  const out = await pptx.write({ outputType: 'nodebuffer' })
  if (Buffer.isBuffer(out)) return out
  if (out instanceof Uint8Array) return Buffer.from(out)
  if (typeof out === 'string') return Buffer.from(out)
  throw new Error('pptxgenjs 没有返回可下载的文件内容')
}
