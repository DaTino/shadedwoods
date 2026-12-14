<template>
  <div class="gate">
    <div class="gate__backdrop" aria-hidden="true" />
    <div class="gate__wisps" aria-hidden="true">
      <span v-for="n in 4" :key="n" class="gate__wisp" :class="`gate__wisp--${n}`" />
    </div>

    <main class="gate__card">
      <h1>Shaded Woods</h1>
      <p class="gate__tagline">Enter the clearings. No global feed. Just here.</p>

      <form class="gate__form" @submit.prevent="onSubmit">
        <label class="visually-hidden" for="gate-email">Email</label>
        <input
          id="gate-email"
          v-model="email"
          type="email"
          placeholder="Email"
          required
          autocomplete="email"
        />
        <label class="visually-hidden" for="gate-password">Password</label>
        <input
          id="gate-password"
          v-model="password"
          type="password"
          placeholder="Password"
          required
          :minlength="joining ? 8 : undefined"
          :autocomplete="joining ? 'new-password' : 'current-password'"
        />
        <template v-if="joining">
          <label class="visually-hidden" for="gate-invite">Invite code</label>
          <input id="gate-invite" v-model="invite" type="text" placeholder="Invite code" required autocomplete="off" autocapitalize="none" spellcheck="false" />
        </template>
        <button type="submit" :disabled="loading">{{ loading ? 'Entering…' : 'Enter the woods' }}</button>
        <p v-if="error" class="gate__error" role="alert">{{ error }}</p>
      </form>

      <p class="gate__hint">
        <template v-if="inviteOnly">
          <button type="button" class="gate__switch" @click="switchSides">{{ joining ? 'Been here before? Sign in' : 'First time? Come in with an invite' }}</button>
        </template>
        <template v-else>First time? Any email and password (8 characters or more) creates an account.</template>
        <br />
        Inside, you're a passing shade with a name that lasts one visit. Your email is never shown.
      </p>
    </main>
  </div>
</template>

<script setup>
import { onMounted, ref } from 'vue'
import apiClient from '../api/client'
import { useAuth } from '../composables/useAuth'
import { roomImage } from '../utils/rooms'

const { login, signup } = useAuth()
const email = ref('')
const password = ref('')
const loading = ref(false)
const error = ref('')
const invite = ref('')
const inviteOnly = ref(false) // new accounts need an invite code here
const joining = ref(false) // making an account, rather than signing in
const backdrop = `url(${roomImage('clearing_3')})`

onMounted(async () => {
  inviteOnly.value = (await apiClient.getEntry()).invite_only
})

function switchSides() {
  joining.value = !joining.value
  error.value = ''
}

async function onSubmit() {
  error.value = ''
  loading.value = true
  try {
    const who = { email: email.value, password: password.value }
    await (joining.value ? signup({ ...who, invite: invite.value }) : login(who))
  } catch (e) {
    error.value = e.message || 'Login failed'
  } finally {
    loading.value = false
  }
}
</script>

<style scoped>
.gate {
  position: relative;
  min-height: 100vh;
  min-height: 100dvh;
  display: grid;
  place-items: center;
  padding: 1.5rem 1rem;
  overflow: hidden;
}

.gate__backdrop {
  position: absolute;
  inset: -20px;
  background-image: v-bind(backdrop);
  background-size: cover;
  background-position: center;
  filter: blur(3px) brightness(0.6) saturate(0.9);
  transform: scale(1.04);
  animation: drift 40s ease-in-out infinite alternate;
}
.gate__backdrop::after {
  content: '';
  position: absolute;
  inset: 0;
  background: radial-gradient(ellipse at center, transparent 20%, rgba(4, 6, 5, 0.85) 85%);
}

.gate__wisps {
  position: absolute;
  inset: 0;
  pointer-events: none;
}
.gate__wisp {
  position: absolute;
  width: 10px;
  height: 10px;
  border-radius: 50%;
  opacity: 0.7;
  animation: float 14s ease-in-out infinite;
}
.gate__wisp--1 { left: 18%; top: 62%; background: #c0f0ff; box-shadow: 0 0 22px #c0f0ff; }
.gate__wisp--2 { left: 78%; top: 38%; background: #ffc0f0; box-shadow: 0 0 22px #ffc0f0; animation-delay: -4s; animation-duration: 17s; }
.gate__wisp--3 { left: 70%; top: 74%; background: #c0ffda; box-shadow: 0 0 22px #c0ffda; animation-delay: -9s; }
.gate__wisp--4 { left: 26%; top: 28%; background: #ffe5c0; box-shadow: 0 0 22px #ffe5c0; animation-delay: -2s; animation-duration: 20s; }

.gate__card {
  position: relative;
  width: min(100%, 380px);
  padding: 2.25rem 2rem 1.75rem;
  border-radius: var(--radius-lg);
  background: rgba(10, 15, 11, 0.62);
  border: 1px solid var(--line);
  box-shadow: 0 30px 80px rgba(0, 0, 0, 0.6);
  backdrop-filter: blur(10px);
  text-align: center;
}

h1 {
  margin: 0;
  font-size: 2rem;
  font-weight: normal;
  letter-spacing: 0.08em;
  color: var(--ink);
  text-shadow: 0 0 24px rgba(192, 255, 218, 0.25);
}
.gate__tagline {
  margin: 0.4rem 0 1.75rem;
  font-style: italic;
  color: var(--ink-dim);
}

.gate__form {
  display: flex;
  flex-direction: column;
  gap: 0.7rem;
}
.gate__form input {
  padding: 0.7rem 1rem;
  background: rgba(4, 8, 5, 0.6);
  border: 1px solid var(--line);
  border-radius: 999px;
  color: var(--ink);
  font: inherit;
  transition: border-color 0.2s ease;
}
.gate__form input::placeholder {
  color: var(--ink-faint);
}
.gate__form input:focus {
  outline: none;
  border-color: var(--moss);
}
.gate__form button {
  margin-top: 0.3rem;
  padding: 0.7rem;
  border: 0;
  border-radius: 999px;
  background: linear-gradient(to bottom, #4d7a4b, #36573a);
  color: #e8f5e2;
  font: inherit;
  letter-spacing: 0.04em;
  cursor: pointer;
  box-shadow: 0 0 20px rgba(127, 174, 122, 0.2);
  transition: filter 0.2s ease, box-shadow 0.2s ease;
}
.gate__form button:hover:not(:disabled) {
  filter: brightness(1.12);
  box-shadow: 0 0 28px rgba(127, 174, 122, 0.35);
}
.gate__form button:disabled {
  opacity: 0.7;
  cursor: progress;
}

.gate__error {
  margin: 0.2rem 0 0;
  color: #f0b8a0;
  font-size: 0.9rem;
}

.gate__switch {
  padding: 0.2rem 0;
  border: 0;
  background: none;
  color: var(--ink-dim);
  font: inherit;
  text-decoration: underline;
  text-underline-offset: 0.2em;
  cursor: pointer;
}
.gate__switch:hover {
  color: var(--ink);
}

.gate__hint {
  margin: 1.5rem 0 0;
  font-size: 0.82rem;
  line-height: 1.55;
  color: var(--ink-faint);
}

@keyframes drift {
  from { transform: scale(1.04) translate(0, 0); }
  to { transform: scale(1.1) translate(-1.5%, -1%); }
}
@keyframes float {
  0%, 100% { transform: translate(0, 0); opacity: 0.25; }
  50% { transform: translate(14px, -26px); opacity: 0.85; }
}

@media (prefers-reduced-motion: reduce) {
  .gate__backdrop,
  .gate__wisp {
    animation: none;
  }
}
</style>
