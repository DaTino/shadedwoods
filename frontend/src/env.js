/**
 * Base URLs for API and WebSocket. In dev, Vite proxy handles /api and /ws.
 */
const baseUrl = import.meta.env.VITE_API_URL || ''
const wsUrl = import.meta.env.VITE_WS_URL || (typeof location !== 'undefined' ? `${location.protocol === 'https:' ? 'wss:' : 'ws:'}//${location.host}` : 'ws://localhost:5173')

export { baseUrl, wsUrl }
