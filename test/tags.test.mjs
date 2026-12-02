import { test } from 'node:test'
import assert from 'node:assert/strict'
import { MAX_TAG_COUNT, MAX_TAG_LENGTH, normalizeTags, parseStoredTags } from '../lib/shared/tags.js'

test('normalizeTags: trims, collapses spaces, strips #, dedupes and keeps order', () => {
  const result = normalizeTags(['  客户  ', '#结算', '客户', '', '   ', '跟进  中'])
  assert.equal(result.ok, true)
  assert.deepEqual(result.tags, ['客户', '结算', '跟进 中'])
})

test('normalizeTags: undefined/null are empty, non-array is rejected', () => {
  assert.deepEqual(normalizeTags(undefined), { ok: true, tags: [] })
  assert.deepEqual(normalizeTags(null), { ok: true, tags: [] })
  assert.equal(normalizeTags('客户').ok, false)
  assert.equal(normalizeTags([1]).ok, false)
})

test('normalizeTags: rejects over-long tags and too many tags instead of truncating', () => {
  assert.equal(normalizeTags(['x'.repeat(MAX_TAG_LENGTH + 1)]).ok, false)
  const tooMany = Array.from({ length: MAX_TAG_COUNT + 1 }, (_, i) => `t${i}`)
  const result = normalizeTags(tooMany)
  assert.equal(result.ok, false)
  assert.match(result.ok ? '' : result.error, /最多/)
})

test('parseStoredTags: broken JSON degrades to empty array', () => {
  assert.deepEqual(parseStoredTags('["客户","结算"]'), ['客户', '结算'])
  assert.deepEqual(parseStoredTags('not json'), [])
  assert.deepEqual(parseStoredTags(null), [])
  assert.deepEqual(parseStoredTags('{"x":1}'), [])
})
