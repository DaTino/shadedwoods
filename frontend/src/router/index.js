import { createRouter, createWebHistory } from 'vue-router'
import apiClient from '../api/client'
import LoginView from '../views/LoginView.vue'

// The arcade, the demos and the first version are for development. They need no login and show every
// game, so a hosted build leaves them out (set VITE_PROTOTYPES=true when building to keep them).
const PROTOTYPES =
  import.meta.env.DEV || import.meta.env.VITE_PROTOTYPES === 'true'
    ? [
        // Kept for the record: the first clearing view (painted rooms, hop between neighbours).
        { path: '/classic', name: 'classic', component: () => import('../classic/ClassicView.vue'), meta: { requiresAuth: true } },
        // Prototypes, no login: the woods offline with simulated spirits, and the 2D lantern map.
        { path: '/prototype/woods', name: 'woods-demo', component: () => import('../prototype/WoodsDemo.vue') },
        { path: '/prototype/paths', name: 'paths-prototype', component: () => import('../prototype/paths/PathsPrototype.vue') },
        // Every game in the woods, to playtest; and every sound they make, to listen to and tune.
        { path: '/prototype/arcade', name: 'arcade', component: () => import('../prototype/Arcade.vue') },
        { path: '/prototype/sounds', name: 'sound-check', component: () => import('../prototype/SoundCheck.vue') },
      ]
    : []

const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/login', name: 'login', component: LoginView },
    // The woods: 2.5D, roam freely, gather and talk in the clearings.
    { path: '/', name: 'woods', component: () => import('../views/WoodsView.vue'), meta: { requiresAuth: true } },
    ...PROTOTYPES,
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
