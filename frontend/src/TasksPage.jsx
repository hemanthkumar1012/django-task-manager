import { useCallback, useEffect, useState } from 'react'
import { createTask, deleteTask, getSummary, listTasks, logout, updateTask } from './api'
import TaskForm from './TaskForm'

const TABS = [
  { value: '', label: 'All', count: 'total' },
  { value: 'todo', label: 'To do', count: 'todo' },
  { value: 'doing', label: 'Doing', count: 'doing' },
  { value: 'done', label: 'Done', count: 'done' },
]

const showDate = (date) =>
  new Date(`${date}T00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })

export default function TasksPage() {
  const [status, setStatus] = useState('')
  const [search, setSearch] = useState('')
  const [tasks, setTasks] = useState(null)
  const [nextPage, setNextPage] = useState(null)
  const [summary, setSummary] = useState({})
  const [editing, setEditing] = useState(null) // null, 'new' or a task id
  const [error, setError] = useState('')

  // isCurrent stops a slow old answer from replacing a newer one.
  const load = useCallback(async (isCurrent = () => true) => {
    try {
      const [list, counts] = await Promise.all([listTasks({ status, search }), getSummary()])
      if (!isCurrent()) return
      setTasks(list.results)
      setNextPage(list.next ? 2 : null)
      setSummary(counts)
      setError('')
    } catch (problem) {
      if (isCurrent()) setError(problem.message)
    }
  }, [status, search])

  // Wait until typing stops, so that search does not call Django for every letter.
  useEffect(() => {
    let current = true
    const timer = setTimeout(() => load(() => current), search ? 300 : 0)
    return () => { current = false; clearTimeout(timer) }
  }, [load, search])

  async function loadMore() {
    try {
      const list = await listTasks({ status, search, page: nextPage })
      setTasks([...tasks, ...list.results])
      setNextPage(list.next ? nextPage + 1 : null)
    } catch (problem) {
      setError(problem.message)
    }
  }

  async function save(values) {
    if (editing === 'new') await createTask(values)
    else await updateTask(editing, values)
    setEditing(null)
    await load()
  }

  async function run(change) {
    try {
      await change()
      await load()
    } catch (problem) {
      setError(problem.message)
    }
  }

  const remove = (task) => window.confirm(`Delete "${task.title}"?`) && run(() => deleteTask(task.id))
  const toggle = (task) => run(() => updateTask(task.id, { status: task.status === 'done' ? 'todo' : 'done' }))

  return (
    <main>
      <header>
        <h1>Task Manager</h1>
        <button className="link" onClick={logout}>Log out</button>
      </header>

      <nav aria-label="Filter by status">
        {TABS.map((tab) => (
          <button key={tab.value} aria-pressed={status === tab.value} onClick={() => setStatus(tab.value)}>
            {tab.label} <span>{summary[tab.count] ?? 0}</span>
          </button>
        ))}
      </nav>
      {summary.overdue > 0 && (
        <p className="late">{summary.overdue} {summary.overdue === 1 ? 'task is' : 'tasks are'} past the due date</p>
      )}

      <div className="tools">
        <input type="search" placeholder="Search tasks" aria-label="Search tasks" value={search}
          onChange={(event) => setSearch(event.target.value)} />
        <button className="primary" onClick={() => setEditing('new')}>Add task</button>
      </div>

      {editing === 'new' && <TaskForm onSave={save} onCancel={() => setEditing(null)} />}
      {error && <p className="error" role="alert">{error}</p>}
      {tasks === null && !error && <p className="empty">Loading...</p>}
      {tasks?.length === 0 && (
        <p className="empty">{search || status ? 'No task matches.' : 'No tasks yet. Add your first one.'}</p>
      )}

      <ul>
        {tasks?.map((task) => (
          <li key={task.id}>
            {editing === task.id ? (
              <TaskForm task={task} onSave={save} onCancel={() => setEditing(null)} />
            ) : (
              <div className={`task ${task.status}`}>
                <input type="checkbox" checked={task.status === 'done'} onChange={() => toggle(task)}
                  aria-label={`Mark ${task.title} as done`} />
                <div className="text">
                  <strong>{task.title}</strong>
                  {task.notes && <p>{task.notes}</p>}
                  <small>
                    <span className={`priority p${task.priority}`}>{task.priority_label}</span>
                    {task.status === 'doing' && <span>Doing</span>}
                    {task.due_date && (
                      <span className={task.is_overdue ? 'late' : ''}>
                        {task.is_overdue ? 'Was due' : 'Due'} {showDate(task.due_date)}
                      </span>
                    )}
                  </small>
                </div>
                <button className="link" onClick={() => setEditing(task.id)}>Edit</button>
                <button className="link" onClick={() => remove(task)}>Delete</button>
              </div>
            )}
          </li>
        ))}
      </ul>
      {nextPage && <button onClick={loadMore}>Show more</button>}
    </main>
  )
}
