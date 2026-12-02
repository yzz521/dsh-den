/**
 * 任务标签输入的候选统计（纯函数，可单测）。
 *
 * 和知识库的标签建议同一目标：**写过一次的标签下次能直接复用**。
 * 这里只负责"从现有任务里现算标签及出现次数"，排序稳定：
 * 次数多的在前；同次数按中文/英文一起的本地化顺序，保证同一份数据每次渲染顺序一致。
 */
export interface TagCount {
  tag: string
  count: number
}

export function collectTagCounts(tasks: ReadonlyArray<{ tags?: readonly string[] }>): TagCount[] {
  const counts = new Map<string, number>()
  for (const task of tasks) {
    const seen = new Set<string>()
    for (const tag of task.tags ?? []) {
      const normalized = tag.trim()
      if (normalized === '' || seen.has(normalized)) continue
      seen.add(normalized)
      counts.set(normalized, (counts.get(normalized) ?? 0) + 1)
    }
  }
  return [...counts.entries()]
    .map(([tag, count]) => ({ tag, count }))
    .sort((left, right) => right.count - left.count || left.tag.localeCompare(right.tag, 'zh-Hans-CN'))
}
