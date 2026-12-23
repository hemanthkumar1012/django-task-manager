import { useState } from 'react'

const EMPTY = { title: '', notes: '', status: 'todo', priority: 2, due_date: '' }

// Used for a new task and for editing an old one.
export default function TaskForm({ task, onSave, onCancel }) {
  const [values, setValues] = useState(task ? { ...task, due_date: task.due_date ?? '' } : EMPTY)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const change = (event) => setValues({ ...values, [event.target.name]: event.target.value })

  async function submit(event) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      await onSave({
        title: values.title,
        notes: values.notes,
        status: values.status,
        priority: Number(values.priority),
        due_date: values.due_date || null,
      })
    } catch (problem) {
      setError(problem.message)
      setBusy(false)
    }
  }

  return (
    <form className="task-form" onSubmit={submit}>
      <label className="wide">
        Task
        <input name="title" value={values.title} onChange={change} maxLength={120} required autoFocus />
      </label>
      <label className="wide">
        Notes
        <textarea name="notes" value={values.notes} onChange={change} rows={2} />
      </label>
      <label>
        Status
        <select name="status" value={values.status} onChange={change}>
          <option value="todo">To do</option>
          <option value="doing">Doing</option>
          <option value="done">Done</option>
        </select>
      </label>
      <label>
        Priority
        <select name="priority" value={values.priority} onChange={change}>
          <option value={3}>High</option>
          <option value={2}>Medium</option>
          <option value={1}>Low</option>
        </select>
      </label>
      <label>
        Due date
        <input name="due_date" type="date" value={values.due_date} onChange={change} />
      </label>
      {error && <p className="error wide" role="alert">{error}</p>}
      <div className="buttons wide">
        <button className="primary" disabled={busy}>{task ? 'Save changes' : 'Add task'}</button>
        <button type="button" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  )
}
