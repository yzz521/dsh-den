import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { MIGRATIONS } from '../lib/db/schema.js'
import { openWorkbenchDb, migrate } from '../lib/db/database.js'
import { seedDictionaries } from '../lib/db/seed.js'
import { createTask, getTask, updateTask } from '../lib/db/repo.js'

test('任务标签：写入归一化、读回数组、旧调用点缺省为空', () => {
  const db = openWorkbenchDb({ dbPath: ':memory:' })
  try {
    seedDictionaries(db)
    const task = createTask(db, {
      title: '对账',
      typeCode: 'code_impl',
      priorityCode: 'p1',
      tags: ['  客户 ', '#结算', '客户', ''],
    })
    assert.deepEqual(task.tags, ['客户', '结算'])
    assert.deepEqual(getTask(db, task.id)?.tags, ['客户', '结算'])
    const plain = createTask(db, { title: '无标签', typeCode: 'personal', priorityCode: 'p2' })
    assert.deepEqual(plain.tags, [])
  } finally {
    db.close()
  }
})

test('任务标签：整体替换；非法标签拒绝且不产生部分写入', () => {
  const db = openWorkbenchDb({ dbPath: ':memory:' })
  try {
    seedDictionaries(db)
    const task = createTask(db, { title: '对账', typeCode: 'code_impl', priorityCode: 'p1', tags: ['客户'] })
    assert.deepEqual(updateTask(db, task.id, { tags: ['结算', '跟进'] }).tags, ['结算', '跟进'])
    assert.throws(() => updateTask(db, task.id, { tags: ['x'.repeat(21)] }), /太长/)
    assert.deepEqual(getTask(db, task.id)?.tags, ['结算', '跟进'])
  } finally {
    db.close()
  }
})

test('迁移 21：v20 的旧任务补 tags=[]，且迁移幂等', () => {
  const db = new DatabaseSync(':memory:')
  try {
    db.exec('CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL) STRICT')
    for (const migration of MIGRATIONS.filter((item) => item.version <= 20)) migration.up(db)
    db.exec("INSERT INTO meta(key, value) VALUES ('schema_version', '20')")
    db.exec("INSERT INTO tasks(id, title, type_code, priority_code, status_code, created_at, updated_at) VALUES ('t-old', '旧任务', 'personal', 'p2', 'todo', '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z')")
    migrate(db)
    const row = db.prepare('SELECT tags FROM tasks WHERE id = ?').get('t-old')
    assert.equal(row.tags, '[]')
    const before = db.prepare("SELECT value FROM meta WHERE key = 'schema_version'").get()
    migrate(db)
    const after = db.prepare("SELECT value FROM meta WHERE key = 'schema_version'").get()
    assert.equal(after.value, before.value)
  } finally {
    db.close()
  }
})
