import { createRouter, createWebHistory } from 'vue-router'
import apiClient from '../api/client'
import LoginView from '../views/LoginView.vue'
import WoodsView from '../views/WoodsView.vue'

const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/login', name: 'login', component: LoginView },
    { path: '/', name: 'woods', component: WoodsView, meta: { requiresAuth: true } },
    // Prototype of walking the woods between clearings (no login; not linked from the app yet)
    { path: '/prototype/paths', name: 'paths-prototype', component: () => import('../prototype/paths/PathsPrototype.vue') },
    { path: '/:pathMatch(.*)*', redirect: '/' },
  ],
})

router.beforeEach(async (to) => {
  if (to.meta.requiresAuth) {
    if (!(await apiClient.checkSession())) return { name: 'login' }
  } else if (to.name === 'login' && apiClient.getToken()) {
    if (await apiClient.checkSession()) return { name: 'woods' }
  }
  return true
})

apiClient.onUnauthorized(() => {
  if (router.currentRoute.value.name !== 'login') router.push({ name: 'login' })
})

export default router
