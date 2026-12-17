import { computed, ref } from 'vue'
import apiClient from '../api/client'
import { wsBaseUrl } from '../env'

// Module-level state: one realtime session shared by whoever calls useRealtime().
const room = ref(null) // { room_id, room_name, exits: [{ direction, to_room_id, to_room_name }] }
const presence = ref([]) // [{ shade_id, name }] in arrival order
const messages = ref([]) // [{ id, shade_id, name, text, ts }]
const me = ref(null) // { shade_id, name }
const transitionState = ref(null) // null | 'out' | 'in' — our own orb fades while changing rooms
const status = ref('idle') // 'idle' | 'connecting' | 'open' | 'reconnecting' | 'unauthorized'
const notice = ref(null) // { id, text } — transient message for the user (errors from the server)
const bounced = ref(null) // { id, text } — our last message, if the server rejected it (to restore the draft)
const moving = ref(false) // move sent, waiting for the server
const coolingDown = ref(false) // server-enforced pause between moves
const blocked = ref({}) // shade_id -> name for shades blocked this session
// The 2.5D woods (connect({ woods: true })): you walk between clearings, so you can be in none.
const woodsSeed = ref(null) // today's woods, from the first welcome (kept for the page's life)
const whereKnown = ref(false) // the server has said where we are (a clearing, or on the paths)
const occupancy = ref({}) // clearing id -> how many shades are there (batched by the server)
const refusal = ref(null) // { seq, code, room_id, retry_after }: the server turned an arrival away
const myBoat = ref(null) // { id, bearing }: where we landed on the shore
const boats = ref([]) // [{ id, bearing }]: every boat on the shore, ours included
// Out on the road (woods): your lantern, and who you can see.
const lantern = ref({ raised: true, relightAt: 0 }) // relightAt: Date.now() ms when a lowered lantern can be raised
const road = ref({ near: [], far: [] }) // near: [{shade_id, name, x, z}] raised lanterns; far: [{x, z}] faint lights

const canMove = computed(
  () => status.value === 'open' && !!room.value && !moving.value && !coolingDown.value && !transitionState.value,
)
// The server stops delivering a blocked shade's words; this also hides anything it sent before.
const visibleMessages = computed(() => messages.value.filter((m) => !(m.shade_id in blocked.value)))

const WS_CLOSE_UNAUTHORIZED = 4401
const MAX_MESSAGE_AGE_MS = 180_000 // 3 minutes, matches the server's recent-message window
const FADE_MS = 280
const NOTICE_MS = 3500
const MAX_RECONNECT_DELAY_MS = 15_000

let ws = null
let closingOnPurpose = false
let reconnectAttempts = 0
let reconnectTimeout = null
let agingTimer = null
let transitionTimeout = null
let noticeTimeout = null
let cooldownTimeout = null
let movingTimeout = null
let moveCooldownMs = 2000
let pendingSnapshot = null // next room's state, held while our orb fades out
let noticeSeq = 0
let bounceSeq = 0
// Texts we've sent, oldest first. Each say gets exactly one reply: our own message echoed back, or an error.
let pendingSays = []
const BOUNCE_CODES = new Set(['message_rejected', 'rate_limited'])
// Blocks being re-applied on a fresh connection (the server keeps them per connection); answered quietly.
let resyncingBlocks = new Set()
let woodsMode = false
let resumeToken = null // lets a dropped connection pick up where its shade was
let refusalSeq = 0
const REFUSAL_CODES = new Set(['too_soon', 'clearing_full', 'not_travelling', 'arrive_blocked'])
const gameListeners = new Set() // games played together in a clearing (Runebreak): state from the server
const greetingListeners = new Set() // greetings from someone near you on the road
let wantLowered = false // you lowered your lantern: keep it so after a reconnect, even a fresh one
const EMPTY_ROAD = { near: [], far: [] }

function applyLantern(state) {
  lantern.value = { raised: !!state.raised, relightAt: Date.now() + (state.relight_in || 0) * 1000 }
}

function normalizeSnapshot(data) {
  return {
    room: {
      room_id: data.room_id,
      room_name: data.room_name,
      exits: data.exits || [],
    },
    presence: data.presence || [],
    messages: (data.recent_messages || []).map(normalizeMessage),
  }
}

function normalizeMessage(m) {
  return { id: m.id, shade_id: m.shade_id, name: m.name, text: m.text, ts: m.ts }
}

function applySnapshot(snap) {
  room.value = snap.room
  presence.value = snap.presence
  messages.value = snap.messages
}

function shadeName(shade_id) {
  const known =
    presence.value.find((p) => p.shade_id === shade_id) ||
    messages.value.find((m) => m.shade_id === shade_id) ||
    road.value.near.find((p) => p.shade_id === shade_id)
  return known?.name || 'That shade'
}

function showNotice(text) {
  if (noticeTimeout) clearTimeout(noticeTimeout)
  noticeSeq += 1
  notice.value = { id: noticeSeq, text }
  noticeTimeout = setTimeout(() => {
    notice.value = null
    noticeTimeout = null
  }, NOTICE_MS)
}

function finishMove() {
  moving.value = false
  if (movingTimeout) {
    clearTimeout(movingTimeout)
    movingTimeout = null
  }
}

function startCooldown() {
  coolingDown.value = true
  if (cooldownTimeout) clearTimeout(cooldownTimeout)
  cooldownTimeout = setTimeout(() => {
    coolingDown.value = false
    cooldownTimeout = null
  }, moveCooldownMs)
}

function handleRoomSnapshot(data) {
  if (data.my_shade_id) me.value = { shade_id: data.my_shade_id, name: data.my_name || 'You' }
  if (data.move_cooldown_seconds != null) moveCooldownMs = data.move_cooldown_seconds * 1000
  const snap = normalizeSnapshot(data)
  const isNewRoom = room.value && data.room_id !== room.value.room_id
  finishMove()
  whereKnown.value = true
  road.value = EMPTY_ROAD // in a clearing: the road's out of sight
  // In the woods you walk out of one clearing and into the next; there's no hop to animate.
  if (!isNewRoom || woodsMode) {
    applySnapshot(snap)
    return
  }
  startCooldown()
  if (transitionTimeout) clearTimeout(transitionTimeout)
  pendingSnapshot = snap
  transitionState.value = 'out'
  transitionTimeout = setTimeout(() => {
    applySnapshot(pendingSnapshot)
    pendingSnapshot = null
    transitionState.value = 'in'
    transitionTimeout = setTimeout(() => {
      transitionTimeout = null
      transitionState.value = null
    }, FADE_MS)
  }, FADE_MS)
}

function handleServerMessage(data) {
  switch (data.type) {
    case 'room_snapshot':
      handleRoomSnapshot(data)
      break
    case 'welcome':
      me.value = { shade_id: data.my_shade_id, name: data.my_name || 'You' }
      if (!woodsSeed.value) woodsSeed.value = data.woods_seed
      resumeToken = data.resume_token
      occupancy.value = data.occupancy || {}
      myBoat.value = data.my_boat || null
      boats.value = data.boats || []
      if (data.lantern) applyLantern(data.lantern)
      if (wantLowered && data.lantern?.raised) send({ type: 'lantern', raised: false })
      break
    case 'lantern':
      applyLantern(data)
      break
    case 'road':
      road.value = { near: data.near || [], far: data.far || [] }
      break
    case 'greeting':
      greetingListeners.forEach((fn) => fn(data))
      break
    case 'boats':
      boats.value = data.boats || []
      break
    case 'departed':
      // On the paths: in no clearing, so no one to see or hear.
      room.value = null
      presence.value = []
      messages.value = []
      road.value = EMPTY_ROAD
      whereKnown.value = true
      break
    case 'occupancy':
      occupancy.value = data.rooms || {}
      break
    case 'game_state':
      gameListeners.forEach((fn) => fn(data))
      break
    case 'presence_update':
      // Updates for the room we're walking into are folded into the pending snapshot.
      if (pendingSnapshot) pendingSnapshot.presence = data.presence || []
      else presence.value = data.presence || []
      break
    case 'message': {
      const msg = normalizeMessage(data)
      if (msg.shade_id === me.value?.shade_id) pendingSays.shift()
      if (pendingSnapshot) pendingSnapshot.messages.push(msg)
      else messages.value = [...messages.value, msg]
      break
    }
    case 'blocked': {
      if (resyncingBlocks.delete(data.shade_id)) break
      const name = blocked.value[data.shade_id] || shadeName(data.shade_id)
      blocked.value = { ...blocked.value, [data.shade_id]: name }
      showNotice(room.value ? `${name}'s words won't reach you now.` : `You and ${name} won't see each other on the road now.`)
      break
    }
    case 'unblocked': {
      const { [data.shade_id]: name = shadeName(data.shade_id), ...rest } = blocked.value
      blocked.value = rest
      showNotice(`You can hear ${name} again.`)
      break
    }
    case 'error':
      finishMove()
      if (REFUSAL_CODES.has(data.code)) {
        refusalSeq += 1
        refusal.value = { seq: refusalSeq, code: data.code, room_id: data.room_id, retry_after: data.retry_after }
        if (data.code === 'clearing_full') showNotice(data.message)
        break
      }
      // A shade we'd blocked has long gone; nothing left to re-apply, and nothing to tell the user.
      if (data.code === 'block_failed' && resyncingBlocks.delete(data.shade_id)) break
      if (BOUNCE_CODES.has(data.code) && pendingSays.length) {
        bounceSeq += 1
        bounced.value = { id: bounceSeq, text: pendingSays.shift() }
      }
      if (data.code !== 'unauthorized') showNotice(data.message)
      break
    default:
      break
  }
}

function startAging() {
  if (agingTimer) return
  agingTimer = setInterval(() => {
    const cutoff = Date.now() - MAX_MESSAGE_AGE_MS
    const kept = messages.value.filter((m) => {
      const ts = Date.parse(m.ts)
      return Number.isNaN(ts) || ts >= cutoff
    })
    if (kept.length !== messages.value.length) messages.value = kept
  }, 5000)
}

function scheduleReconnect() {
  reconnectAttempts += 1
  const delay = Math.min(MAX_RECONNECT_DELAY_MS, 1000 * 2 ** (reconnectAttempts - 1))
  status.value = 'reconnecting'
  reconnectTimeout = setTimeout(() => {
    reconnectTimeout = null
    connect()
  }, delay)
}

/** Open the realtime session. woods: the 2.5D woods client (walks between clearings). */
function connect({ woods = false } = {}) {
  const token = apiClient.getToken()
  if (!token || ws) return
  if (status.value !== 'reconnecting') woodsMode = woods
  closingOnPurpose = false
  if (status.value !== 'reconnecting') status.value = 'connecting'
  startAging()

  const socket = new WebSocket(`${wsBaseUrl()}/ws`)
  ws = socket

  socket.onopen = () => {
    reconnectAttempts = 0
    status.value = 'open'
    whereKnown.value = false
    // who we are goes in the first message, not the address: addresses end up in servers' logs
    socket.send(JSON.stringify({ type: 'auth', token }))
    socket.send(JSON.stringify(woodsMode ? { type: 'join', woods: true, resume: resumeToken || undefined } : { type: 'join' }))
    resyncingBlocks = new Set(Object.keys(blocked.value))
    resyncingBlocks.forEach((shade_id) => socket.send(JSON.stringify({ type: 'block', shade_id })))
  }

  socket.onmessage = (event) => {
    let data
    try {
      data = JSON.parse(event.data)
    } catch (e) {
      console.warn('WS message parse error', e)
      return
    }
    handleServerMessage(data)
  }

  socket.onclose = (event) => {
    if (ws === socket) ws = null
    finishMove()
    pendingSays = []
    whereKnown.value = false
    road.value = EMPTY_ROAD
    if (closingOnPurpose) return
    if (event.code === WS_CLOSE_UNAUTHORIZED) {
      status.value = 'unauthorized'
      return
    }
    scheduleReconnect()
  }
}

function disconnect() {
  closingOnPurpose = true
  ;[reconnectTimeout, transitionTimeout, noticeTimeout, cooldownTimeout, movingTimeout].forEach((t) => t && clearTimeout(t))
  reconnectTimeout = transitionTimeout = noticeTimeout = cooldownTimeout = movingTimeout = null
  if (agingTimer) {
    clearInterval(agingTimer)
    agingTimer = null
  }
  if (ws) {
    ws.close()
    ws = null
  }
  reconnectAttempts = 0
  pendingSnapshot = null
  status.value = 'idle'
  transitionState.value = null
  moving.value = false
  coolingDown.value = false
  notice.value = null
  bounced.value = null
  pendingSays = []
  blocked.value = {}
  resyncingBlocks = new Set()
  me.value = null
  room.value = null
  presence.value = []
  messages.value = []
  woodsSeed.value = null
  whereKnown.value = false
  occupancy.value = {}
  refusal.value = null
  myBoat.value = null
  boats.value = []
  lantern.value = { raised: true, relightAt: 0 }
  road.value = EMPTY_ROAD
  wantLowered = false
  woodsMode = false
  resumeToken = null
}

function send(payload) {
  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload))
    return true
  }
  return false
}

/** Walk to an adjacent room. Returns false if a move isn't possible right now. */
function sendMove(to_room_id) {
  if (!canMove.value) return false
  if (!send({ type: 'move', to_room_id })) return false
  moving.value = true
  movingTimeout = setTimeout(finishMove, 5000) // never get stuck if the reply is lost
  return true
}

/** Walked out of the clearing onto the paths (woods). Returns false if not connected. */
function sendDepart() {
  return send({ type: 'depart' })
}

/** Walked into a clearing's glade (woods). Returns false if not connected. */
function sendArrive(room_id) {
  return send({ type: 'arrive', room_id })
}

/** A game played together: open it, close it, or play: move your lantern (an angle) or hop (a direction). */
function sendGame(game, action, value) {
  const extra = typeof value === 'number' ? { angle: value } : typeof value === 'string' ? { dir: value } : {}
  return send({ type: 'game', game, action, ...extra })
}

/** Listen for a game's state; returns a function that stops listening. */
function onGameState(fn) {
  gameListeners.add(fn)
  return () => gameListeners.delete(fn)
}

/** Where you're walking, out on the road (woods). Returns false if not connected. */
function sendWhere(x, z, edge) {
  return send({ type: 'where', x: Math.round(x * 10) / 10, z: Math.round(z * 10) / 10, edge: !!edge })
}

/** Raise or lower your lantern; the server answers with its state (raising may have to wait). */
function sendLantern(raised) {
  wantLowered = !raised
  return send({ type: 'lantern', raised })
}

/** One of the road's set greetings (app.ws.road), to whoever's near. room_id: the clearing an invitation names. */
function sendGreet(phrase, room_id) {
  return send({ type: 'greet', phrase, ...(room_id ? { room_id } : {}) })
}

/** Listen for greetings from others on the road; returns a function that stops listening. */
function onGreeting(fn) {
  greetingListeners.add(fn)
  return () => greetingListeners.delete(fn)
}

/** Say something in the current room. Returns false if not connected. */
function sendSay(text) {
  if (!send({ type: 'say', text })) return false
  pendingSays.push(text)
  return true
}

const OFFLINE_NOTICE = 'The path has gone dark. Try again in a moment.'

/** Stop a shade's words reaching us for the rest of this session (confirmed by a `blocked` reply). */
function sendBlock(shade_id) {
  if (!send({ type: 'block', shade_id })) showNotice(OFFLINE_NOTICE)
}

function sendUnblock(shade_id) {
  if (!send({ type: 'unblock', shade_id })) showNotice(OFFLINE_NOTICE)
}

/** Report a shade's conduct in the clearing we're in, or one we've just met on the road. Resolves true once it's filed. */
async function reportShade(shade_id, reason) {
  try {
    await apiClient.submitReport({ shade_id, room_id: room.value?.room_id ?? 'road', reason })
  } catch (e) {
    showNotice(e.message)
    return false
  }
  showNotice('Report sent. Thank you for looking out for the woods.')
  return true
}

export function useRealtime() {
  return {
    room,
    presence,
    messages: visibleMessages,
    me,
    blocked,
    transitionState,
    status,
    notice,
    bounced,
    canMove,
    sendMove,
    sendSay,
    woodsSeed,
    whereKnown,
    occupancy,
    refusal,
    myBoat,
    boats,
    sendGame,
    onGameState,
    lantern,
    road,
    sendWhere,
    sendLantern,
    sendGreet,
    onGreeting,
    sendDepart,
    sendArrive,
    sendBlock,
    sendUnblock,
    reportShade,
    connect,
    disconnect,
  }
}
