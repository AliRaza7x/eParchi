export function getUser() {
  try {
    return JSON.parse(localStorage.getItem('user'))
  } catch {
    return null
  }
}

export const IDLE_MINUTES = 15

export function homePage(user) {
  if (!user) return '/login'
  if (user.role === 'patient') return '/portal'
  if (user.role === 'staff') return '/patients'
  return '/dashboard'
}

export function logout(message) {
  localStorage.removeItem('token')
  localStorage.removeItem('user')
  localStorage.removeItem('lastActive')
  if (message) sessionStorage.setItem('loginMessage', message)
  window.location.href = '/login'
}

export function markActive() {
  localStorage.setItem('lastActive', Date.now())
}

export function isIdle() {
  const last = Number(localStorage.getItem('lastActive') || Date.now())
  return Date.now() - last > IDLE_MINUTES * 60 * 1000
}

export async function api(path, options = {}) {
  const res = await fetch('/api' + path, {
    method: options.method || 'GET',
    headers: {
      'Content-Type': 'application/json',
      Authorization: 'Bearer ' + (localStorage.getItem('token') || '')
    },
    body: options.body ? JSON.stringify(options.body) : undefined
  })
  if (res.status === 401 && path !== '/auth/login') {
    logout('Your session has ended. Please sign in again.')
    return
  }
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    let message = 'Something went wrong'
    if (typeof data.detail === 'string') message = data.detail
    else if (Array.isArray(data.detail)) message = 'Please check: ' + data.detail.map(d => d.loc[d.loc.length - 1]).join(', ')
    else if (data.detail?.message) message = data.detail.message
    const error = new Error(message)
    error.status = res.status
    error.data = data.detail
    throw error
  }
  return data
}

export function fmtDate(value) {
  if (!value) return '—'
  return new Date(value).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
}

export function fmtTime(value) {
  if (!value) return ''
  return new Date(value).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
}

export function followupStatus(daysOverdue) {
  if (daysOverdue > 0) return { label: `${daysOverdue} day${daysOverdue > 1 ? 's' : ''} overdue`, cls: 'red' }
  if (daysOverdue === 0) return { label: 'Due today', cls: 'due' }
  return { label: `In ${-daysOverdue} day${daysOverdue < -1 ? 's' : ''}`, cls: 'neutral' }
}

export function fmtDay(value) {
  if (!value) return '—'
  return new Date(value + 'T00:00').toLocaleDateString('en-GB', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' })
}

export function todayISO() {
  const d = new Date()
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
}
