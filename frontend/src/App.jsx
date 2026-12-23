import { useEffect, useState } from 'react'
import { isLoggedIn, whenLoggedOut } from './api'
import LoginPage from './LoginPage'
import TasksPage from './TasksPage'

export default function App() {
  const [loggedIn, setLoggedIn] = useState(isLoggedIn)

  useEffect(() => whenLoggedOut(() => setLoggedIn(false)), [])

  return loggedIn ? <TasksPage /> : <LoginPage onLogin={() => setLoggedIn(true)} />
}
