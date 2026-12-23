// All calls to Django go through here. It adds the login token to each call,
// and gets a new one when the old one has expired.

const BASE = import.meta.env.VITE_API_URL ?? ''
const KEY = 'task-manager-tokens'

let tokens = JSON.parse(localStorage.getItem(KEY) ?? 'null')
let onLogout = () => {}
let refreshing = null

function keep(next) {
  tokens = next
  if (next) localStorage.setItem(KEY, JSON.stringify(next))
  else localStorage.removeItem(KEY)
}

export const isLoggedIn = () => tokens !== null
export const whenLoggedOut = (callback) => { onLogout = callback }

export function logout() {
  keep(null)
  onLogout()
}

// Django sends errors as {detail: "..."} or {field: ["...", "..."]}.
function readError(data) {
  if (!data) return 'Something went wrong. Please try again.'
  if (data.detail) return data.detail
  return Object.values(data).flat().join(' ')
}

async function send(path, method, body, withToken) {
  const headers = { 'Content-Type': 'application/json' }
  if (withToken && tokens) headers.Authorization = `Bearer ${tokens.access}`
  try {
    return await fetch(`${BASE}/api${path}`, { method, headers, body: body && JSON.stringify(body) })
  } catch {
    throw new Error('Cannot reach the server. Is Django running?')
  }
}

// If many calls fail at once, they all wait for the same refresh.
function refresh() {
  refreshing ??= send('/token/refresh/', 'POST', { refresh: tokens?.refresh }, false)
    .then(async (response) => {
      if (!response.ok) return false
      const { access } = await response.json()
      keep({ ...tokens, access })
      return true
    })
    .finally(() => { refreshing = null })
  return refreshing
}

async function call(path, { method = 'GET', body, withToken = true } = {}) {
  let response = await send(path, method, body, withToken)
  if (response.status === 401 && withToken) {
    if (await refresh()) response = await send(path, method, body, true)
    if (response.status === 401) {
      logout()
      throw new Error('Please log in again.')
    }
  }
  if (response.status === 204) return null
  const data = await response.json().catch(() => null)
  if (!response.ok) throw new Error(readError(data))
  return data
}

export async function login(username, password) {
  keep(await call('/login/', { method: 'POST', body: { username, password }, withToken: false }))
}

export const register = (username, password) =>
  call('/register/', { method: 'POST', body: { username, password }, withToken: false })

export function listTasks({ status, search, page = 1 }) {
  const query = new URLSearchParams({ page })
  if (status) query.set('status', status)
  if (search) query.set('search', search)
  return call(`/tasks/?${query}`)
}

export const getSummary = () => call('/tasks/summary/')
export const createTask = (task) => call('/tasks/', { method: 'POST', body: task })
export const updateTask = (id, changes) => call(`/tasks/${id}/`, { method: 'PATCH', body: changes })
export const deleteTask = (id) => call(`/tasks/${id}/`, { method: 'DELETE' })
