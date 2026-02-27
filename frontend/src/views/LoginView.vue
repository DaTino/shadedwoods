<template>
  <div class="login-view">
    <h1>Shaded Woods</h1>
    <p class="tagline">Enter the clearings. No global feed. Just here.</p>
    <form @submit.prevent="onSubmit" class="login-form">
      <input
        v-model="email"
        type="email"
        placeholder="Email"
        required
        autocomplete="email"
      />
      <input
        v-model="password"
        type="password"
        placeholder="Password"
        required
        autocomplete="current-password"
      />
      <button type="submit" :disabled="loading">{{ loading ? '…' : 'Enter' }}</button>
      <p v-if="error" class="error">{{ error }}</p>
    </form>
    <p class="hint">First time? Use any email and password to create an account.</p>
  </div>
</template>

<script setup>
import { ref } from 'vue'
import { useAuth } from '../composables/useAuth'

const { login } = useAuth()
const email = ref('')
const password = ref('')
const loading = ref(false)
const error = ref('')

async function onSubmit() {
  error.value = ''
  loading.value = true
  try {
    await login({ email: email.value, password: password.value })
  } catch (e) {
    error.value = e.message || 'Login failed'
  } finally {
    loading.value = false
  }
}
</script>

<style scoped>
.login-view {
  max-width: 360px;
  margin: 4rem auto;
  padding: 1rem;
}
h1 {
  font-size: 1.5rem;
  margin-bottom: 0.25rem;
}
.tagline {
  color: #666;
  font-size: 0.9rem;
  margin-bottom: 1.5rem;
}
.login-form {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}
.login-form input {
  padding: 0.5rem 0.75rem;
  border: 1px solid #ccc;
  border-radius: 4px;
}
.login-form button {
  padding: 0.6rem;
  background: #2a4;
  color: #fff;
  border: none;
  border-radius: 4px;
  cursor: pointer;
}
.login-form button:disabled {
  opacity: 0.7;
  cursor: not-allowed;
}
.error {
  color: #c00;
  font-size: 0.9rem;
}
.hint {
  margin-top: 1rem;
  font-size: 0.85rem;
  color: #666;
}
</style>
