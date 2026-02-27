import { ref, shallowRef } from 'vue'
import apiClient from '../api/client'
import { wsUrl } from '../env'

const room = ref(null)
const presence = ref([])
const messages = ref([])

let ws = null
let reconnectTimeout = null
let agingTimer = null
const RECONNECT_DELAY = 2000
const MAX_MESSAGE_AGE_MS = 60_000

function getWsBaseUrl() {
  if (import.meta.env.VITE_WS_URL) return import.meta.env.VITE_WS_URL
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
  const host = window.location.host
  return `${proto}//${host}`
}

export function useRealtime() {
  function startAging() {
    if (agingTimer) return
    agingTimer = setInterval(() => {
      const now = Date.now()
      messages.value = (messages.value || []).filter((m) => {
        if (!m.ts) return true
        const ts = Date.parse(m.ts)
        if (Number.isNaN(ts)) return true
        return now - ts <= MAX_MESSAGE_AGE_MS
      })
    }, 1000)
  }

  function connect() {
    const token = apiClient.getToken()
    if (!token) return
    const base = getWsBaseUrl()
    const url = `${base}/ws?token=${encodeURIComponent(token)}`
    ws = new WebSocket(url)
    startAging()

    ws.onopen = () => {
      ws.send(JSON.stringify({ type: 'join' }))
    }

    ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data)
        switch (data.type) {
          case 'room_snapshot': {
            room.value = {
              room_id: data.room_id,
              room_name: data.room_name,
              exits: data.exits || [],
              presence: data.presence || [],
            }
            presence.value = data.presence || []
            // Populate messages from recent_messages (already filtered by backend to ~1 minute)
            if (Array.isArray(data.recent_messages)) {
              messages.value = data.recent_messages.map((m) => ({
                shade_id: m.shade_id,
                text: m.text,
                ts: m.ts,
              }))
            } else {
              messages.value = []
            }
            break
          }
          case 'presence_update':
            presence.value = data.presence || []
            if (room.value) room.value = { ...room.value, presence: data.presence || [] }
            break
          case 'message':
            messages.value = [...(messages.value || []), {
              shade_id: data.shade_id,
              text: data.text,
              ts: data.ts,
            }]
            break
          case 'error':
            console.warn('WS error:', data.message)
            break
          default:
            break
        }
      } catch (e) {
        console.warn('WS message parse error', e)
      }
    }

    ws.onclose = () => {
      ws = null
      reconnectTimeout = setTimeout(connect, RECONNECT_DELAY)
    }

    ws.onerror = () => {}
  }

  function disconnect() {
    if (reconnectTimeout) {
      clearTimeout(reconnectTimeout)
      reconnectTimeout = null
    }
    if (agingTimer) {
      clearInterval(agingTimer)
      agingTimer = null
    }
    if (ws) {
      ws.close()
      ws = null
    }
    room.value = null
    presence.value = []
    messages.value = []
  }

  function sendMove(to_room_id) {
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'move', to_room_id }))
    }
  }

  function sendSay(text) {
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'say', text }))
    }
  }

  return {
    room,
    presence,
    messages,
    sendMove,
    sendSay,
    connect,
    disconnect,
  }
}
