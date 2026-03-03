<template>
  <div class="woods-view">
    <header class="woods-header">
      <span>Shaded Woods</span>
      <button @click="logout" class="logout-btn">Leave</button>
    </header>
    <main class="woods-main">
      <div class="scene-wrap">
        <div v-if="room" class="scene-shell">
          <div class="scene-shell__scene">
            <TheScene
              :room="room"
              :send-move="sendMove"
            />
          </div>
          <ShadeOrbs
            :presence="presence"
            :messages="messages"
            :my-shade-id="myShadeId"
            :transition-state="transitionState"
            :leaving-shade-ids="leavingShadeIds"
          />
          <SceneChat :messages="messages" :send-say="sendSay" />
        </div>
        <p v-else class="connecting">Connecting…</p>
      </div>
    </main>
  </div>
</template>

<script setup>
import { onMounted, onUnmounted } from 'vue'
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
  transitionState,
  myShadeId,
  leavingShadeIds,
  sendMove,
  sendSay,
  connect,
  disconnect,
} = useRealtime()

onMounted(() => {
  connect()
})

onUnmounted(() => {
  disconnect()
})
</script>

<style scoped>
.woods-view {
  min-height: 100vh;
  display: flex;
  flex-direction: column;
  background: #1a1a1a;
  color: #e0e0e0;
}
.woods-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 0.5rem 1rem;
  border-bottom: 1px solid #333;
}
.logout-btn {
  padding: 0.35rem 0.75rem;
  background: transparent;
  color: #aaa;
  border: 1px solid #555;
  border-radius: 4px;
  cursor: pointer;
}
.logout-btn:hover {
  color: #fff;
  border-color: #777;
}
.woods-main {
  flex: 1;
  display: flex;
  min-height: 0;
}
.scene-wrap {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 1rem;
}
.scene-shell {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 200px;
  background-color: #1a1a1a;
}
.scene-shell__scene {
  position: relative;
  z-index: 0;
}
.scene-shell :deep(.shade-orbs) {
  z-index: 1;
}
.scene-shell :deep(.scene-chat) {
  z-index: 2;
}
.connecting {
  color: #888;
}
</style>
