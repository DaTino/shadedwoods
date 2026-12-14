import './assets/styles/main.css'
import { createApp } from 'vue'
import App from './App.vue'
import router from './router'

// A page left open while a new version goes up asks for scripts that no longer exist: fetch it afresh.
window.addEventListener('vite:preloadError', () => window.location.reload())

createApp(App).use(router).mount('#app')
