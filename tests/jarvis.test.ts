import assert from 'node:assert/strict'
import { JARVIS_BASE, jarvisDeployCopy, jarvisTaskCopy, pickJarvisTasks } from '../utils/jarvis.ts'

const me = { id: 6, name: 'Anugerah Cahaya Utama', job_role: 'te' }

function task(over: Record<string, unknown>): Record<string, unknown> {
  return {
    project_id: 1,
    task_key: 'MEA-0',
    title: 'Task',
    type: 'task',
    status: { code: 'to_do', name: 'To Do', sort_order: 1 },
    priority: 'P3',
    epic: null,
    platform: { name: 'Linkreator' },
    work_category: { name: 'TE' },
    assignee: { id: 20, name: 'Someone else' },
    subtasks: [],
    ...over,
  }
}

const sprint = {
  name: 'MEA - Sprint 23 2026',
  end_date: '2026-11-23',
  task_count: 3,
  tasks: [
    task({
      task_key: 'MEA-100',
      title: 'Mine parent',
      assignee: { id: 6, name: 'Me' },
      status: { code: 'in_progress', name: 'In Progress', sort_order: 2 },
      priority: 'P1',
      epic: { title: 'Payment' },
      subtasks: [
        task({ task_key: 'MEA-101', title: 'Mine sub', assignee: { id: 6, name: 'Me' } }),
        task({ task_key: 'MEA-102', title: 'Other sub', assignee: { id: 8, name: 'Other' } }),
      ],
    }),
    task({
      task_key: 'MEA-200',
      title: 'Other parent',
      subtasks: [
        task({
          task_key: 'MEA-201',
          title: 'My sub under other parent',
          assignee: { id: 6, name: 'Me' },
          status: { code: 'qa_testing', name: 'QA Testing', sort_order: 5 },
        }),
      ],
    }),
    task({ task_key: 'MEA-300', title: 'Not mine' }),
  ],
}

const result = pickJarvisTasks(me, sprint, 123)

assert.deepEqual(
  result.tasks.map((item) => item.key),
  ['MEA-101', 'MEA-100', 'MEA-201'],
)
assert.equal(result.user.id, 6)
assert.equal(result.user.name, 'Anugerah Cahaya Utama')
assert.equal(result.user.jobRole, 'te')
assert.equal(pickJarvisTasks({ id: 6, job_role: 'INFRA' }, null).user.jobRole, 'infra')
assert.equal(result.sprint.name, 'MEA - Sprint 23 2026')
assert.equal(result.sprint.endDate, '2026-11-23')
assert.equal(result.sprint.taskCount, 3)
assert.equal(result.fetchedAt, 123)
assert.equal(result.tasks[1]?.url, `${JARVIS_BASE}/projects/1/tasks/MEA-100`)
assert.equal(result.tasks[1]?.epic, 'Payment')
assert.equal(result.tasks[1]?.taskType, 'task')
assert.equal(
  pickJarvisTasks(me, { tasks: [task({ assignee: { id: 6 }, type: undefined, work_type: 'bug' })] })
    .tasks[0]?.taskType,
  'bug',
)
assert.equal(result.tasks[2]?.parentKey, 'MEA-200')
assert.equal(result.tasks[2]?.parentTitle, 'Other parent')
assert.equal(result.tasks[0]?.parentKey, 'MEA-100')

assert.throws(() => pickJarvisTasks({}, sprint), /user id/)
assert.deepEqual(pickJarvisTasks(me, null, 5).tasks, [])
assert.equal(pickJarvisTasks(me, null, 5).fetchedAt, 5)

const nestedSprint = pickJarvisTasks(
  me,
  { sprint: { name: 'Nested Sprint', end_date: '2026-12-01' }, tasks: [task({ assignee: { id: 6 } })] },
  1,
)
assert.equal(nestedSprint.sprint.name, 'Nested Sprint')
assert.equal(nestedSprint.sprint.endDate, '2026-12-01')

const taskSprint = pickJarvisTasks(
  me,
  {
    tasks: [
      task({
        assignee: { id: 6 },
        sprint: { name: 'Task Sprint', end_date: '2026-12-02' },
      }),
    ],
  },
  1,
)
assert.equal(taskSprint.sprint.name, 'Task Sprint')
assert.equal(taskSprint.sprint.endDate, '2026-12-02')

// Tasks you created for someone else show up, flagged as not assigned to you.
const handoff = pickJarvisTasks(
  me,
  {
    tasks: [
      task({
        task_key: 'MEA-15441',
        assignee: { id: 15, name: 'Silvi Prisillia Louismono' },
        created_by: { id: 6, name: 'Anugerah Cahaya Utama' },
      }),
      task({ task_key: 'MEA-8', assignee: { id: 6 }, created_by: { id: 20 } }),
      task({ task_key: 'MEA-9', assignee: { id: 20 }, created_by: { id: 20 } }),
      task({ task_key: 'MEA-10', assignee: null, created_by: { id: 6 } }),
    ],
  },
  1,
)
assert.deepEqual(
  handoff.tasks.map((item) => item.key),
  ['MEA-15441', 'MEA-8', 'MEA-10'],
)
assert.equal(handoff.tasks[0]?.assignedToMe, false)
assert.equal(handoff.tasks[0]?.assigneeName, 'Silvi Prisillia Louismono')
assert.equal(handoff.tasks[1]?.assignedToMe, true)
assert.equal(handoff.tasks[2]?.assigneeName, '')

// Copy text: role, key, title, link on one line.
assert.equal(
  jarvisTaskCopy(result.tasks[0]!),
  `TE MEA-101 Mine sub ${JARVIS_BASE}/projects/1/tasks/MEA-101`,
)
assert.equal(
  jarvisTaskCopy({ ...result.tasks[0]!, workCategory: null }),
  `MEA-101 Mine sub ${JARVIS_BASE}/projects/1/tasks/MEA-101`,
)
// Deploy copy: key first, then role and title, with a green check.
assert.equal(jarvisDeployCopy(result.tasks[0]!), 'MEA-101 TE Mine sub✅')
assert.equal(jarvisDeployCopy({ ...result.tasks[0]!, workCategory: null }), 'MEA-101 Mine sub✅')

console.log('jarvis.test: ok')
