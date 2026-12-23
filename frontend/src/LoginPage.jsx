import { useState } from 'react'
import { login, register } from './api'

export default function LoginPage({ onLogin }) {
  const [isNew, setIsNew] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(event) {
    event.preventDefault()
    const form = new FormData(event.target)
    const username = form.get('username')
    const password = form.get('password')
    setBusy(true)
    setError('')
    try {
      if (isNew) await register(username, password)
      await login(username, password)
      onLogin()
    } catch (problem) {
      setError(problem.message)
      setBusy(false)
    }
  }

  return (
    <main className="login">
      <h1>Task Manager</h1>
      <p>Keep what you have to do in one place.</p>
      <form onSubmit={submit}>
        <label>
          Username
          <input name="username" autoComplete="username" required />
        </label>
        <label>
          Password
          <input name="password" type="password" autoComplete={isNew ? 'new-password' : 'current-password'} required />
        </label>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="primary" disabled={busy}>
          {busy ? 'Please wait...' : isNew ? 'Create account' : 'Log in'}
        </button>
      </form>
      <button className="link" onClick={() => { setIsNew(!isNew); setError('') }}>
        {isNew ? 'I already have an account' : 'Create a new account'}
      </button>
    </main>
  )
}
