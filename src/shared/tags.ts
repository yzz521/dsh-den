/**
 * 任务标签的归一化与校验（唯一实现）。
 *
 * 为什么放在 shared：HTTP 路由、AI 工具、仓储层、客户端表单都要用同一套规则 ——
 * 各自 trim 一遍的结果迟早不一致（大小写/空格/# 前缀各写各的）。
 * 数据库存的是归一化后的字符串数组 JSON；显示时直接用，不再二次加工。
 */

/** 一条任务最多挂多少个标签。 */
export const MAX_TAG_COUNT = 20
/** 单个标签的最大字符数（含空格）。 */
export const MAX_TAG_LENGTH = 20

export type TagsCheck = { ok: true; tags: string[] } | { ok: false; error: string }

/**
 * 归一化一组标签。
 *
 * 规则：
 * - `undefined` / `null` → 空数组（"没传"由调用方区分，见 `TaskPatch.tags`）；
 * - 非数组直接拒绝；
 * - 每项必须是字符串，去掉首尾空白、把连续空白压成一个空格；
 * - 允许用户按聊天习惯写 `#标签`，只剥掉开头一个 `#`；
 * - 空串忽略（输入框里顺手多按一次回车不该报错）；
 * - 去重（保留首次出现顺序），超过 20 个 / 单个超过 20 字**当场拒绝**，不静默截断。
 */
export function normalizeTags(input: unknown): TagsCheck {
  if (input === undefined || input === null) return { ok: true, tags: [] }
  if (!Array.isArray(input)) return { ok: false, error: 'tags 必须是字符串数组' }
  const tags: string[] = []
  const seen = new Set<string>()
  for (let index = 0; index < input.length; index += 1) {
    const raw = input[index]
    if (typeof raw !== 'string') return { ok: false, error: `第 ${index + 1} 个标签不是字符串` }
    const normalized = raw.replace(/^#/, '').replace(/\s+/g, ' ').trim()
    if (normalized === '') continue
    if (normalized.length > MAX_TAG_LENGTH) {
      return { ok: false, error: `标签「${normalized.slice(0, MAX_TAG_LENGTH)}…」太长（最多 ${MAX_TAG_LENGTH} 字）` }
    }
    if (seen.has(normalized)) continue
    seen.add(normalized)
    tags.push(normalized)
    if (tags.length > MAX_TAG_COUNT) return { ok: false, error: `最多 ${MAX_TAG_COUNT} 个标签` }
  }
  return { ok: true, tags }
}

/**
 * 宽松解析数据库里存的 JSON 数组。
 *
 * 只用于**读**：历史行/手改数据里混进坏值时，标签坏了不该让整条任务读不出来。
 * 坏值按空数组处理（宁可少显示，也不让任务从列表里消失）；写入路径一律走 `normalizeTags`。
 */
export function parseStoredTags(raw: unknown): string[] {
  if (typeof raw !== 'string' || raw.trim() === '') return []
  let parsed: unknown
  try {
    parsed = JSON.parse(raw) as unknown
  } catch {
    return []
  }
  const checked = normalizeTags(parsed)
  return checked.ok ? checked.tags : []
}
