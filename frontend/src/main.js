import './assets/styles/main.css'
import { createApp } from 'vue'
import App from './App.vue'
import router, { setApiClient } from './router'
import apiClient from './api/client'

setApiClient(apiClient)
const app = createApp(App)
app.use(router)
app.mount('#app')
