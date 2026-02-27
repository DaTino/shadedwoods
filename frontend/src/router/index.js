import { createRouter, createWebHistory } from 'vue-router'
import LoginView from '../views/LoginView.vue'
import WoodsView from '../views/WoodsView.vue'

const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/login', name: 'login', component: LoginView },
    { path: '/', name: 'woods', component: WoodsView, meta: { requiresAuth: true } },
  ],
})

router.beforeEach(async (to) => {
  if (to.meta.requiresAuth) {
    const token = apiClient.getToken()
    if (!token) {
      return { name: 'login' }
    }
    const ok = await apiClient.checkSession()
    if (!ok) {
      return { name: 'login' }
    }
  }
  return true
})

// Lazy ref to avoid circular dependency; set in api/client.js
let apiClient
export function setApiClient(client) {
  apiClient = client
}

export default router
