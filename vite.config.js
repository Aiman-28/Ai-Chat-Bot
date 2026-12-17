import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

export default defineConfig({
  plugins: [vue()],
  server: {
    // host: true = also listen on your network address (e.g. http://10.0.105.85:5173),
    // so the reset-password link from the email (…:5173/verify-email?token=…) opens.
    host: true,
    port: 5173,
    strictPort: true,      // always 5173 – the email link uses this port
    open: '/login?fresh=1' // `npm run dev` always starts at the login page (fresh=1 ends any old login)
  },
  // `npm run dev` = build + preview: the browser gets a few bundled files instead of every .vue file,
  // so DevTools → Network shows the page + its API calls only. (`npm run dev:hot` = old live-reload mode.)
  preview: { host: true, port: 5173, strictPort: true, open: '/login?fresh=1' }
})
