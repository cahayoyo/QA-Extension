import type { JarvisMyTasks, JarvisTaskItem } from './types'

export const JARVIS_BASE = 'https://jarvis.smarketing.id'
export const JARVIS_PROJECT_ID = 1

type Item = JarvisTaskItem & { order: number; rank: number }

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' ? (value as Record<string, unknown>) : {}
}

function text(value: unknown): string {
  return typeof value === 'string' ? value : ''
}

function number(value: unknown, fallback: number): number {
  if (value == null || value === '') return fallback
  const result = Number(value)
  return Number.isFinite(result) ? result : fallback
}

function priorityRank(priority: string): number {
  const match = /^P([1-5])$/i.exec(priority)
  return match ? Number(match[1]) : 99
}

// One-line paste for bug reports: role, key, title, link.
export function jarvisTaskCopy(task: JarvisTaskItem): string {
  return [task.workCategory, task.key, task.title, task.url].filter(Boolean).join(' ')
}

// Deploy checklist paste: key, role, title, then a green check.
export function jarvisDeployCopy(task: JarvisTaskItem): string {
  return `${[task.key, task.workCategory, task.title].filter(Boolean).join(' ')}✅`
}

export function pickJarvisTasks(me: unknown, sprint: unknown, now = Date.now()): JarvisMyTasks {
  const user = record(me)
  const userId = Number(user.id)
  if (!Number.isFinite(userId)) throw new Error('Jarvis /auth/me did not return a user id.')

  const rawSprint = record(sprint)
  const sprintInfo = record(rawSprint.sprint)
  const activeSprint = record(rawSprint.active_sprint)
  const picked: Item[] = []
  let taskSprintName = ''
  let taskSprintEnd = ''

  const walk = (value: unknown, parent: { key: string; title: string } | null): void => {
    const task = record(value)
    const status = record(task.status)
    const epic = record(task.epic)
    const platform = record(task.platform)
    const category = record(task.work_category)
    const assignee = record(task.assignee)
    const taskSprint = record(task.sprint)

    // The active-sprint payload sometimes nests or omits the sprint header.
    if (!taskSprintName) {
      taskSprintName = text(taskSprint.name) || text(task.sprint_name) || text(task.sprint)
    }
    if (!taskSprintEnd) taskSprintEnd = text(taskSprint.end_date) || text(task.sprint_end_date)

    if (Number(assignee.id) === userId || Number(record(task.created_by).id) === userId) {
      const key = text(task.task_key)
      const priority = text(task.priority)
      picked.push({
        key,
        title: text(task.title),
        statusCode: text(status.code),
        statusName: text(status.name),
        statusOrder: number(status.sort_order, 99),
        priority,
        assignedToMe: Number(assignee.id) === userId,
        assigneeName: text(assignee.name),
        taskType: text(task.type) || text(task.task_type) || text(task.issue_type) || text(task.work_type),
        epic: text(epic.title) || null,
        platform: text(platform.name) || null,
        workCategory: text(category.name) || null,
        parentKey: parent?.key ?? null,
        parentTitle: parent?.title ?? null,
        url: `${JARVIS_BASE}/projects/${number(task.project_id, JARVIS_PROJECT_ID)}/tasks/${key}`,
        order: picked.length,
        rank: priorityRank(priority),
      })
    }

    const subtasks = Array.isArray(task.subtasks) ? task.subtasks : []
    for (const subtask of subtasks) {
      walk(subtask, { key: text(task.task_key), title: text(task.title) })
    }
  }

  const tasks = Array.isArray(rawSprint.tasks) ? rawSprint.tasks : []
  for (const task of tasks) walk(task, null)

  picked.sort((a, b) => a.statusOrder - b.statusOrder || a.rank - b.rank || a.order - b.order)

  return {
    user: { id: userId, name: text(user.name), jobRole: text(user.job_role).toLowerCase() },
    sprint: {
      name:
        text(rawSprint.name) ||
        text(rawSprint.sprint_name) ||
        text(rawSprint.title) ||
        text(sprintInfo.name) ||
        text(activeSprint.name) ||
        taskSprintName,
      endDate:
        text(rawSprint.end_date) ||
        text(sprintInfo.end_date) ||
        text(activeSprint.end_date) ||
        taskSprintEnd,
      taskCount: number(rawSprint.task_count, 0),
    },
    tasks: picked.map(({ order: _order, rank: _rank, ...item }) => item),
    fetchedAt: now,
  }
}
