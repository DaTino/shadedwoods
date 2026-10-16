<template>
  <div class="woods">
    <header class="woods__header">
      <span class="woods__brand">Shaded Woods</span>
      <div class="woods__header-right">
        <span class="status" :class="`status--${status}`" role="status">
          <span class="status__dot" aria-hidden="true" />
          {{ statusLabel }}
        </span>
        <button class="woods__leave" @click="logout">Leave</button>
      </div>
    </header>

    <main class="woods__main">
      <div v-if="room" class="stage">
        <div class="stage__scene">
          <TheScene
            :room="room"
            :occupants="presence.length"
            :can-move="canMove"
            :send-move="sendMove"
          />
          <ShadeOrbs
            :presence="presence"
            :room-id="room.room_id"
            :messages="messages"
            :my-shade-id="me?.shade_id"
            :transition-state="transitionState"
          />
          <Transition name="notice">
            <div v-if="notice" :key="notice.id" class="notice" role="alert">{{ notice.text }}</div>
          </Transition>
          <Transition name="notice">
            <div v-if="status === 'reconnecting'" class="notice notice--lost">
              The path has gone dark… finding it again.
            </div>
          </Transition>
        </div>
        <SceneChat
          :messages="messages"
          :room-id="room.room_id"
          :my-shade-id="me?.shade_id"
          :disabled="status !== 'open'"
          :bounced="bounced"
          :send-say="sendSay"
        />
      </div>
      <div v-else class="woods__waiting">
        <span class="woods__waiting-orb" aria-hidden="true" />
        <p>{{ status === 'reconnecting' ? 'Finding the path…' : 'Stepping into the woods…' }}</p>
      </div>
    </main>
  </div>
</template>

<script setup>
import { computed, onMounted, onUnmounted, watch } from 'vue'
import { useAuth } from '../composables/useAuth'
import { useRealtime } from '../composables/useRealtime'
import TheScene from '../components/TheScene.vue'
import ShadeOrbs from '../components/ShadeOrbs.vue'
import SceneChat from '../components/SceneChat.vue'

const { logout } = useAuth()
const {
  room,
  presence,
  messages,
  me,
  transitionState,
  status,
  notice,
  bounced,
  canMove,
  sendMove,
  sendSay,
  connect,
  disconnect,
} = useRealtime()

const statusLabel = computed(() => {
  if (status.value === 'open') return me.value ? `You are ${me.value.name}` : 'Connected'
  if (status.value === 'reconnecting') return 'Reconnecting…'
  return 'Connecting…'
})

// Token rejected by the realtime gateway (e.g. expired): back to the gate.
watch(status, (s) => {
  if (s === 'unauthorized') logout()
})

onMounted(connect)
onUnmounted(disconnect)
</script>

<style scoped>
.woods {
  height: 100vh;
  height: 100dvh;
  display: flex;
  flex-direction: column;
  background: radial-gradient(ellipse at 50% 40%, #121a14 0%, var(--bg) 70%);
}

.woods__header {
  flex: none;
  height: var(--header-h);
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 0 1.25rem;
  border-bottom: 1px solid var(--line);
}
.woods__brand {
  font-size: 1.05rem;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--ink-dim);
}
.woods__header-right {
  display: flex;
  align-items: center;
  gap: 1rem;
}
.woods__leave {
  padding: 0.35rem 0.9rem;
  background: transparent;
  color: var(--ink-dim);
  border: 1px solid var(--line);
  border-radius: 999px;
  font: inherit;
  font-size: 0.85rem;
  cursor: pointer;
  transition: color 0.2s ease, border-color 0.2s ease;
}
.woods__leave:hover {
  color: var(--ink);
  border-color: var(--ink-faint);
}

.status {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  font-size: 0.85rem;
  font-style: italic;
  color: var(--ink-dim);
}
.status__dot {
  width: 0.5rem;
  height: 0.5rem;
  border-radius: 50%;
  background: var(--ink-faint);
}
.status--open .status__dot {
  background: var(--moss-strong);
  box-shadow: 0 0 8px var(--moss-strong);
}
.status--reconnecting .status__dot,
.status--connecting .status__dot {
  background: var(--amber);
  animation: pulse 1.2s ease-in-out infinite;
}

.woods__main {
  flex: 1;
  min-height: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 1rem;
}

/* Scene is 3:2 to match the room art, as large as the viewport allows */
.stage {
  position: relative;
  width: min(100%, calc((100dvh - var(--header-h) - 2rem) * 1.5), 1500px);
  aspect-ratio: 3 / 2;
}
.stage__scene {
  position: absolute;
  inset: 0;
}

.notice {
  position: absolute;
  top: 13%;
  left: 50%;
  transform: translateX(-50%);
  max-width: min(80%, 28rem);
  padding: 0.45rem 1rem;
  border-radius: 999px;
  border: 1px solid rgba(240, 190, 150, 0.35);
  background: rgba(20, 12, 8, 0.82);
  color: #f3d9c4;
  font-size: 0.88rem;
  text-align: center;
  pointer-events: none;
  backdrop-filter: blur(6px);
  z-index: 5;
}
.notice--lost {
  top: 45%;
  border-color: var(--line);
  color: var(--ink-dim);
  font-style: italic;
}
.notice-enter-active,
.notice-leave-active {
  transition: opacity 0.3s ease, transform 0.3s ease;
}
.notice-enter-from,
.notice-leave-to {
  opacity: 0;
  transform: translate(-50%, -6px);
}

.woods__waiting {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 1rem;
  color: var(--ink-dim);
  font-style: italic;
}
.woods__waiting-orb {
  width: 18px;
  height: 18px;
  border-radius: 50%;
  background: #c0ffda;
  box-shadow: 0 0 24px #c0ffda;
  animation: pulse 1.6s ease-in-out infinite;
}

@keyframes pulse {
  0%, 100% { opacity: 0.35; }
  50% { opacity: 1; }
}

@media (max-width: 720px) {
  .woods__header {
    padding: 0 0.75rem;
  }
  .woods__brand {
    font-size: 0.85rem;
  }
  .woods__main {
    padding: 0;
    align-items: stretch;
  }
  .stage {
    width: 100%;
    aspect-ratio: auto;
    display: flex;
    flex-direction: column;
  }
  .stage__scene {
    position: relative;
    flex: none;
    aspect-ratio: 3 / 2;
  }
  .notice {
    top: auto;
    bottom: 0.75rem;
  }
  .notice--lost {
    bottom: auto;
    top: 40%;
  }
}
</style>
