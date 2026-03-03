import { ref, shallowRef } from 'vue'
import apiClient from '../api/client'
import { wsUrl } from '../env'

const room = ref(null)
const presence = ref([])
const messages = ref([])
const transitionState = ref(null) // null | 'out' | 'in' — only our orb fades
const myShadeId = ref(null)
const leavingShadeIds = ref([]) // shades that just left this room (fade-out for others)

let ws = null
let reconnectTimeout = null
let agingTimer = null
let transitionTimeout = null
let leavingTimeouts = new Map() // shade_id -> timeout
const RECONNECT_DELAY = 2000
const MAX_MESSAGE_AGE_MS = 180_000 // 3 minutes
const FADE_MS = 280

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
            if (data.my_shade_id != null) myShadeId.value = data.my_shade_id
            const isNewRoom = room.value && data.room_id !== room.value.room_id
            if (isNewRoom) {
              if (transitionTimeout) clearTimeout(transitionTimeout)
              transitionState.value = 'out'
              transitionTimeout = setTimeout(() => {
                transitionTimeout = null
                room.value = {
                  room_id: data.room_id,
                  room_name: data.room_name,
                  exits: data.exits || [],
                  presence: data.presence || [],
                }
                presence.value = data.presence || []
                if (Array.isArray(data.recent_messages)) {
                  messages.value = data.recent_messages.map((m) => ({
                    shade_id: m.shade_id,
                    text: m.text,
                    ts: m.ts,
                  }))
                } else {
                  messages.value = []
                }
                transitionState.value = 'in'
                transitionTimeout = setTimeout(() => {
                  transitionTimeout = null
                  transitionState.value = null
                }, FADE_MS)
              }, FADE_MS)
            } else {
              room.value = {
                room_id: data.room_id,
                room_name: data.room_name,
                exits: data.exits || [],
                presence: data.presence || [],
              }
              presence.value = data.presence || []
              if (Array.isArray(data.recent_messages)) {
                messages.value = data.recent_messages.map((m) => ({
                  shade_id: m.shade_id,
                  text: m.text,
                  ts: m.ts,
                }))
              } else {
                messages.value = []
              }
            }
            break
          }
          case 'presence_update': {
            const next = data.presence || []
            const prev = presence.value || []
            if (prev.length > next.length) {
              const left = prev.filter((id) => !next.includes(id))
              leavingShadeIds.value = [...leavingShadeIds.value, ...left]
              const FADE_MS_LOCAL = FADE_MS
              left.forEach((id) => {
                if (leavingTimeouts.get(id)) return
                const t = setTimeout(() => {
                  leavingTimeouts.delete(id)
                  leavingShadeIds.value = leavingShadeIds.value.filter((x) => x !== id)
                }, FADE_MS_LOCAL)
                leavingTimeouts.set(id, t)
              })
            }
            presence.value = next
            if (room.value) room.value = { ...room.value, presence: next }
            break
          }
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
    if (transitionTimeout) {
      clearTimeout(transitionTimeout)
      transitionTimeout = null
    }
    leavingTimeouts.forEach((t) => clearTimeout(t))
    leavingTimeouts.clear()
    if (agingTimer) {
      clearInterval(agingTimer)
      agingTimer = null
    }
    if (ws) {
      ws.close()
      ws = null
    }
    transitionState.value = null
    myShadeId.value = null
    leavingShadeIds.value = []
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
    transitionState,
    myShadeId,
    leavingShadeIds,
    sendMove,
    sendSay,
    connect,
    disconnect,
  }
}
