<template>
  <TwilightWoods
    v-if="ready"
    :seed="ready.seed"
    :spawn="ready.spawn"
    :landing="ready.landing"
    :remember="ready.remember"
    :make-company="makeCompany"
    :my-name="me?.name || ''"
    :notice="shownNotice"
    @select-shade="openMenu"
  >
    <template #hud>
      <button type="button" class="woods-leave" @click="logout">Leave</button>
    </template>
  </TwilightWoods>
  <div v-else class="woods-waiting">
    <span class="woods-waiting__orb" aria-hidden="true" />
    <p>{{ status === 'reconnecting' ? 'Finding the path…' : woodsFull ? 'The woods are full right now. Try again soon.' : 'Stepping into the woods…' }}</p>
  </div>

  <Teleport to="body">
    <ShadeMenu
      v-if="menu"
      :key="menu.seq"
      :shade="menu"
      :anchor="menu.anchor"
      :trigger="menu.trigger"
      :is-blocked="menu.shade_id in blocked"
      :on-road="!room"
      @close="closeMenu"
      @block="onBlock"
      @unblock="onUnblock"
      @report="onReport"
    />
  </Teleport>
</template>

<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import ShadeMenu from '../components/ShadeMenu.vue'
import { useAuth } from '../composables/useAuth'
import { useRealtime } from '../composables/useRealtime'
import TwilightWoods from '../woods/TwilightWoods.vue'
import { createLiveCompany } from '../woods/company.js'

const { logout, session, checkSession } = useAuth()
if (!session.value) checkSession() // (after a reload: who you are, so your map is your own)
const rt = useRealtime()
const { room, me, blocked, status, notice, woodsSeed, whereKnown, myBoat, sendBlock, sendUnblock, reportShade, connect, disconnect } = rt

// The woods are grown once the server has said which woods (today's seed) and where you are: on the
// shore by your boat (or, rarely, back in a clearing).
const ready = ref(null) // {seed, spawn, landing, remember}
watch(
  [woodsSeed, whereKnown, session],
  ([seed, known, account]) => {
    if (!ready.value && seed && known && account?.id) {
      ready.value = { seed, spawn: room.value?.room_id ?? null, landing: myBoat.value?.bearing ?? null, remember: `account-${account.id}` }
    }
  },
  { immediate: true },
)
const woodsFull = computed(() => notice.value?.text?.includes('full') && !ready.value)

const makeCompany = (world) => createLiveCompany(world, rt)

let lostSeq = 0
const shownNotice = computed(() => {
  if (status.value === 'reconnecting') return { id: `lost-${lostSeq}`, text: 'The path has gone dark… finding it again.' }
  return notice.value
})
watch(status, (s) => {
  if (s === 'reconnecting') lostSeq += 1
  if (s === 'unauthorized') logout() // token rejected (e.g. expired): back to the gate
})

// Block / report menu for another shade, opened from its name over its head or in the chat.
const menu = ref(null) // { seq, shade_id, name, anchor: DOMRect, trigger: HTMLElement }
let menuSeq = 0

function openMenu({ shade_id, name, el }) {
  if (menu.value?.trigger === el) {
    closeMenu()
    return
  }
  menuSeq += 1
  menu.value = { seq: menuSeq, shade_id, name, anchor: el.getBoundingClientRect(), trigger: el }
}

function closeMenu() {
  menu.value = null
}

function onBlock() {
  sendBlock(menu.value.shade_id)
  closeMenu()
}

function onUnblock() {
  sendUnblock(menu.value.shade_id)
  closeMenu()
}

function onReport(reason) {
  const { shade_id } = menu.value
  closeMenu()
  reportShade(shade_id, reason)
}

// Whoever was clicked belongs to the clearing you just left.
watch(() => room.value?.room_id, closeMenu)

onMounted(() => connect({ woods: true }))
onUnmounted(disconnect)
</script>

<style scoped>
.woods-leave {
  padding: 0.3rem 0.75rem;
  border: 1px solid rgba(150, 160, 230, 0.28);
  border-radius: 4px;
  background: rgba(8, 10, 28, 0.8);
  color: #dfe3f6;
  font: inherit;
  font-size: 0.85rem;
  cursor: pointer;
}
.woods-leave:hover {
  border-color: rgba(190, 200, 255, 0.6);
}

.woods-waiting {
  position: fixed;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 1rem;
  background: #0a0d20;
  color: #8f95c4;
  font-family: 'Iowan Old Style', 'Palatino Linotype', Palatino, Georgia, serif;
  font-style: italic;
}
.woods-waiting__orb {
  width: 18px;
  height: 18px;
  border-radius: 50%;
  background: #c0ffda;
  box-shadow: 0 0 24px #c0ffda;
  animation: pulse 1.6s ease-in-out infinite;
}
@keyframes pulse {
  0%,
  100% {
    opacity: 0.35;
  }
  50% {
    opacity: 1;
  }
}
</style>
