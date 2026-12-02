import { test } from 'node:test'
import assert from 'node:assert/strict'
import { collectTagCounts } from '../lib/client/tagSuggestions.js'

test('collectTagCounts: counts each tag once per task and sorts by count then locale', () => {
  const counts = collectTagCounts([
    { tags: ['客户', '结算', '客户'] },
    { tags: ['结算', '跟进'] },
    { tags: [] },
    {},
    { tags: [' 客户 ', ''] },
  ])
  assert.deepEqual(counts, [
    { tag: '结算', count: 2 },
    { tag: '客户', count: 2 },
    { tag: '跟进', count: 1 },
  ])
})
