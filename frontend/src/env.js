/**
 * Base URLs for API and WebSocket. In dev, the Vite proxy handles /api and /ws,
 * so these only need setting when the backend is served from another origin.
 */
export const baseUrl = import.meta.env.VITE_API_URL || ''

export function wsBaseUrl() {
  if (import.meta.env.VITE_WS_URL) return import.meta.env.VITE_WS_URL
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
  return `${proto}//${window.location.host}`
}
