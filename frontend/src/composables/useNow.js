import { ref, onMounted, onUnmounted } from 'vue'

// One shared once-a-second clock for time-based fades, instead of a timer per component.
const now = ref(Date.now())
let timer = null
let users = 0

export function useNow() {
  onMounted(() => {
    if (users++ === 0) {
      now.value = Date.now()
      timer = setInterval(() => {
        now.value = Date.now()
      }, 1000)
    }
  })
  onUnmounted(() => {
    if (--users === 0) {
      clearInterval(timer)
      timer = null
    }
  })
  return now
}
