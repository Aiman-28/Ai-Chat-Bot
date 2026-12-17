import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import { startupSessionCheck } from './store/auth'
import router from './router'
import './assets/main.css'
import './lib/theme'   // dark / light theme before the first paint
// old versions saved the profile photo in localStorage – remove it (photo now comes only from the API)
try { Object.keys(localStorage).filter(k => k.startsWith('nyx_local_')).forEach(k => { const v = JSON.parse(localStorage.getItem(k) || '{}'); if (v.photo) { delete v.photo; localStorage.setItem(k, JSON.stringify(v)) } }); const u = JSON.parse(localStorage.getItem('nyx_user') || 'null'); if (u && (u.photo || u.avatarUrl)) { delete u.photo; delete u.avatarUrl; localStorage.setItem('nyx_user', JSON.stringify(u)) } } catch {}
startupSessionCheck()   // not "Remember me" -> new browser session starts at the login page
createApp(App).use(createPinia()).use(router).mount('#app')
