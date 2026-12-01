/**
 * 项目层（本 fork 新增，迁移 20）的最小验收。
 *
 * 只测"以后最容易改坏"的四条不变量：
 * 1. 存量任务升级到 20 后一律落收集箱（不回填、不猜）；
 * 2. 项目名唯一（大小写不敏感）且空名被拒；
 * 3. 子任务**跟随**父任务的项目，跨项目子任务被拒，父任务换项目时整棵子树级联；
 * 4. 删项目不删任务，任务回到收集箱。
 */
import assert from 'node:assert/strict'
import test from 'node:test'
import { createProject, deleteProject, listProjects, updateProject } from '../lib/db/repo/projects.js'
import { createTask, getTask, listTasks, updateTask } from '../lib/db/repo.js'
import { migrate, openWorkbenchDb } from '../lib/db/database.js'
import { SCHEMA_VERSION } from '../lib/db/schema.js'
import { seedDictionaries } from '../lib/db/seed.js'

function freshDb() {
  const db = openWorkbenchDb({ dbPath: ':memory:' })
  seedDictionaries(db)
  return db
}

test('迁移 20：存量任务落收集箱，新表就位', () => {
  const db = openWorkbenchDb({ dbPath: ':memory:' })
  try {
    seedDictionaries(db)
    migrate(db)
    assert.equal(SCHEMA_VERSION, 20)
    // 旧任务（迁移前就存在、没有 project_id）一律 project_id IS NULL = 收集箱。
    const legacy = createTask(db, { title: '旧任务', typeCode: 'personal', priorityCode: 'p2' })
    const row = db.prepare('SELECT project_id FROM tasks WHERE id = ?').get(legacy.id)
    assert.equal(row.project_id, null, '存量任务必须是收集箱（不回填、不猜）')
    // 二次 migrate 幂等。
    migrate(db)
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM projects').get().n, 0)
  } finally {
    db.close()
  }
})

test('项目名：去空格、唯一（大小写不敏感）、空名被拒', () => {
  const db = freshDb()
  try {
    const project = createProject(db, { name: '  Javert  ' })
    assert.equal(project.name, 'Javert')
    assert.throws(() => createProject(db, { name: 'javert' }), /项目名已存在/)
    assert.throws(() => createProject(db, { name: '   ' }), /项目名不能为空/)
    // 改名撞名同样拒绝；改成自己原名的等值写法放行。
    const other = createProject(db, { name: '工作台' })
    assert.throws(() => updateProject(db, other.id, { name: 'JAVERT' }), /项目名已存在/)
    assert.equal(updateProject(db, other.id, { name: '工作台' }).name, '工作台')
    assert.equal(listProjects(db).length, 2)
  } finally {
    db.close()
  }
})

test('子任务跟随父任务的项目：继承、跨项目被拒、换项目级联', () => {
  const db = freshDb()
  try {
    const javert = createProject(db, { name: 'Javert' })
    const other = createProject(db, { name: '别处' })
    const parent = createTask(db, { title: '父', typeCode: 'personal', priorityCode: 'p2', projectId: javert.id })
    assert.equal(parent.projectId, javert.id)

    const child = createTask(db, { title: '子', typeCode: 'personal', priorityCode: 'p2', parentId: parent.id })
    assert.equal(child.projectId, javert.id, '子任务必须继承父任务的项目')

    // 子任务显式指定别处的项目 → 拒绝（库里"子树同项目"是不变量）。
    assert.throws(
      () => createTask(db, { title: '子2', typeCode: 'personal', priorityCode: 'p2', parentId: parent.id, projectId: other.id }),
      /子任务必须与父任务在同一个项目里/,
    )
    assert.throws(
      () => updateTask(db, child.id, { projectId: other.id }),
      /子任务必须与父任务在同一个项目里/,
    )

    // 父任务换项目 → 整棵子树一起换。
    updateTask(db, parent.id, { projectId: other.id })
    assert.equal(getTask(db, child.id).projectId, other.id, '父任务换项目必须级联到子任务')

    // 换成不存在的项目 → 拒绝。
    assert.throws(() => updateTask(db, parent.id, { projectId: 'no-such-project' }), /项目不存在/)
  } finally {
    db.close()
  }
})

test('删项目不删任务：任务回到收集箱', () => {
  const db = freshDb()
  try {
    const project = createProject(db, { name: '临时' })
    const parent = createTask(db, { title: '父', typeCode: 'personal', priorityCode: 'p2', projectId: project.id })
    createTask(db, { title: '子', typeCode: 'personal', priorityCode: 'p2', parentId: parent.id })
    const result = deleteProject(db, project.id)
    assert.equal(result.movedTasks, 2, '子树两条都要回到收集箱')
    assert.equal(getTask(db, parent.id).projectId, null)
    assert.equal(listTasks(db).length, 2, '删项目绝不能删任务')
    assert.equal(listProjects(db).length, 0)
  } finally {
    db.close()
  }
})
