import { ref, onMounted } from 'vue'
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

  async function login(credentials) {
    const { email, password } = credentials
    await apiClient.login(email, password)
    session.value = await apiClient.getMe()
    router.push({ name: 'woods' })
  }

  async function logout() {
    await apiClient.logout()
    session.value = null
    router.push({ name: 'login' })
  }

  return { session, checkSession, login, logout }
}

export function useSession() {
  return session
}
