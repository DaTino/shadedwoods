import { baseUrl } from '../env'

const API_PREFIX = '/api/v1'
// sessionStorage: survives a refresh, but each tab is its own session (and its own shade).
const TOKEN_KEY = 'shadedwoods.token'

let token = readStoredToken()
let unauthorizedHandler = null

function readStoredToken() {
  try {
    return sessionStorage.getItem(TOKEN_KEY)
  } catch {
    return null
  }
}

export function getToken() {
  return token
}

export function setToken(t) {
  token = t
  try {
    sessionStorage.setItem(TOKEN_KEY, t)
  } catch {
    // storage unavailable (private mode etc.): token lives in memory only
  }
}

export function clearToken() {
  token = null
  try {
    sessionStorage.removeItem(TOKEN_KEY)
  } catch {
    // ignore
  }
}

/** Called when an authenticated request comes back 401 (session expired). */
export function onUnauthorized(handler) {
  unauthorizedHandler = handler
}

/**
 * fetch wrapper. Options beyond fetch's:
 *   redirectOn401 (default true) — clear the token and invoke the unauthorized handler on 401.
 */
async function request(path, { redirectOn401 = true, ...options } = {}) {
  const url = path.startsWith('http') ? path : `${baseUrl}${API_PREFIX}${path}`
  const headers = { ...options.headers }
  if (token) {
    headers.Authorization = `Bearer ${token}`
  }
  const res = await fetch(url, { ...options, headers })
  if (res.status === 401 && redirectOn401) {
    clearToken()
    unauthorizedHandler?.()
  }
  return res
}

export async function checkSession() {
  if (!token) return false
  try {
    const res = await request('/auth/me', { redirectOn401: false })
    if (res.status === 401) clearToken()
    return res.ok
  } catch {
    return false
  }
}

/** How to get in: {invite_only}. If we can't tell, the gate just asks for an email and password. */
export async function getEntry() {
  try {
    const res = await request('/auth/entry', { redirectOn401: false })
    return res.ok ? await res.json() : { invite_only: false }
  } catch {
    return { invite_only: false }
  }
}

export const login = (email, password) => enter('/auth/login', { email, password })
export const signup = (email, password, invite) => enter('/auth/signup', { email, password, invite })

/** Through the gate: sends the form, and keeps the token that comes back. */
async function enter(path, body) {
  let res
  try {
    res = await request(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      redirectOn401: false,
    })
  } catch {
    throw new Error("Couldn't reach the woods. Is the server running?")
  }
  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    const detail = typeof err.detail === 'string' ? err.detail : null
    throw new Error(detail || (res.status === 422 ? 'Please enter a valid email.' : 'Login failed'))
  }
  const data = await res.json()
  setToken(data.access_token)
  return data
}

export async function logout() {
  try {
    await request('/auth/logout', { method: 'POST', redirectOn401: false })
  } catch {
    // stateless JWT; nothing to undo server-side
  } finally {
    clearToken()
  }
}

export async function getMe() {
  const res = await request('/auth/me')
  if (!res.ok) throw new Error('Not authenticated')
  return res.json()
}

/** Report a shade in the clearing we're in. reason: spam | sexual | harassment | following | threats */
export async function submitReport({ shade_id, room_id, reason }) {
  let res
  try {
    res = await request('/reports', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ shade_id, room_id, reason }),
    })
  } catch {
    throw new Error("Couldn't reach the woods. Try again in a moment.")
  }
  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    throw new Error(typeof err.detail === 'string' ? err.detail : "The report couldn't be sent.")
  }
  return res.json()
}

/** Tonight's best at a place in the woods (anonymous: just a number, or null). */
export async function getBest(game, place) {
  const res = await request(`/games/best?${new URLSearchParams({ game, place })}`)
  if (!res.ok) return null
  return (await res.json()).best
}

/** Tell the woods your score at a place; returns tonight's best there (or null if refused). */
export async function submitScore(game, place, score) {
  const res = await request('/games/score', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ game, place, score: Math.round(score) }),
  })
  if (!res.ok) return null
  return (await res.json()).best
}

/** Tonight's tally for a game at a place (e.g. gold leaves caught under the elder), or null. */
export async function getTally(game, place) {
  const res = await request(`/games/tally?${new URLSearchParams({ game, place })}`)
  if (!res.ok) return null
  return (await res.json()).count
}

/** Add to tonight's tally at a place; returns the new tally (or null if refused). */
export async function addTally(game, place, amount) {
  const res = await request('/games/tally', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ game, place, amount: Math.round(amount) }),
  })
  if (!res.ok) return null
  return (await res.json()).count
}

/** Tonight's anonymous traces at a place (ghost leaves, lines in the sky, cairns, lanterns). */
export async function getTraces(game, place) {
  const res = await request(`/games/traces?${new URLSearchParams({ game, place })}`)
  if (!res.ok) return []
  return (await res.json()).traces
}

/** Leave a trace for tonight (anonymous). Returns true if the woods kept it. */
export async function leaveTrace(game, place, data) {
  const res = await request('/games/traces', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ game, place, data }),
  })
  return res.ok
}

export default {
  getToken,
  setToken,
  clearToken,
  onUnauthorized,
  checkSession,
  getEntry,
  login,
  signup,
  logout,
  getMe,
  submitReport,
  getBest,
  submitScore,
  getTally,
  addTally,
  getTraces,
  leaveTrace,
  request,
}
