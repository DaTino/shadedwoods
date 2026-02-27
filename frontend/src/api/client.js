import { baseUrl } from '../env'

const API_PREFIX = '/api/v1'
let token = null

export function getToken() {
  return token
}

export function setToken(t) {
  token = t
}

export function clearToken() {
  token = null
}

async function request(path, options = {}) {
  const url = path.startsWith('http') ? path : `${baseUrl}${API_PREFIX}${path}`
  const headers = { ...options.headers }
  if (token) {
    headers.Authorization = `Bearer ${token}`
  }
  const res = await fetch(url, { ...options, headers })
  if (res.status === 401) {
    clearToken()
    if (typeof window !== 'undefined' && window.location.pathname !== '/login') {
      window.location.href = '/login'
    }
    throw new Error('Unauthorized')
  }
  return res
}

export async function checkSession() {
  if (!token) return false
  try {
    const res = await request('/auth/me')
    return res.ok
  } catch {
    return false
  }
}

export async function login(email, password) {
  const res = await request('/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  })
  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    throw new Error(err.detail || 'Login failed')
  }
  const data = await res.json()
  setToken(data.access_token)
  return data
}

export async function logout() {
  try {
    await request('/auth/logout', { method: 'POST' })
  } finally {
    clearToken()
  }
}

export async function getMe() {
  const res = await request('/auth/me')
  if (!res.ok) throw new Error('Not authenticated')
  return res.json()
}

export default { getToken, setToken, clearToken, checkSession, login, logout, getMe, request }
