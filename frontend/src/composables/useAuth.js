import { ref } from 'vue'
import { useRouter } from 'vue-router'
import apiClient from '../api/client'

const session = ref(null)

export function useAuth() {
  const router = useRouter()

  async function checkSession() {
    const ok = await apiClient.checkSession()
    if (ok) {
      try {
        session.value = await apiClient.getMe()
      } catch {
        session.value = null
      }
    } else {
      session.value = null
    }
    return !!session.value
  }

  async function login({ email, password }) {
    await apiClient.login(email, password)
    await goIn()
  }

  async function signup({ email, password, invite }) {
    await apiClient.signup(email, password, invite)
    await goIn()
  }

  async function goIn() {
    session.value = await apiClient.getMe()
    router.push({ name: 'woods' })
  }

  async function logout() {
    await apiClient.logout()
    session.value = null
    router.push({ name: 'login' })
  }

  return { session, checkSession, login, signup, logout }
}

export function useSession() {
  return session
}
