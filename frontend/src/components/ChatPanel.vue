<template>
  <div class="chat-panel">
    <div class="messages" ref="messagesEl">
      <div
        v-for="(m, i) in messages"
        :key="i"
        class="message"
      >
        <span class="msg-author">Shade {{ m.shade_id }}:</span>
        <span class="msg-text">{{ m.text }}</span>
      </div>
    </div>
    <form @submit.prevent="onSubmit" class="chat-form">
      <input
        v-model="inputText"
        type="text"
        placeholder="Say something…"
        maxlength="2000"
      />
      <button type="submit">Send</button>
    </form>
  </div>
</template>

<script setup>
import { ref, watch, nextTick } from 'vue'

const props = defineProps({
  messages: { type: Array, default: () => [] },
  sendSay: { type: Function, required: true },
})

const inputText = ref('')
const messagesEl = ref(null)

function onSubmit() {
  const t = (inputText.value || '').trim()
  if (t) {
    props.sendSay(t)
    inputText.value = ''
  }
}

watch(() => props.messages.length, () => {
  nextTick(() => {
    if (messagesEl.value) {
      messagesEl.value.scrollTop = messagesEl.value.scrollHeight
    }
  })
})
</script>

<style scoped>
.chat-panel {
  flex: 1;
  display: flex;
  flex-direction: column;
  min-height: 0;
}
.messages {
  flex: 1;
  overflow-y: auto;
  padding: 0.75rem 1rem;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}
.message {
  font-size: 0.9rem;
}
.msg-author {
  color: #8a8;
  margin-right: 0.35rem;
}
.msg-text {
  color: #ccc;
}
.chat-form {
  display: flex;
  padding: 0.5rem;
  gap: 0.5rem;
  border-top: 1px solid #333;
}
.chat-form input {
  flex: 1;
  padding: 0.5rem 0.75rem;
  background: #252525;
  border: 1px solid #444;
  border-radius: 4px;
  color: #e0e0e0;
}
.chat-form button {
  padding: 0.5rem 1rem;
  background: #3a4a3a;
  color: #c0e0c0;
  border: none;
  border-radius: 4px;
  cursor: pointer;
}
.chat-form button:hover {
  background: #4a5a4a;
}
</style>
