// Themes: light / dark / dim / system. Saved in this browser only (no API, no Network call).
// Dark is done by inverting the whole page once and inverting pictures back,
// so every screen (even the neumorphic shadows) gets a dark version automatically.
import { ref, watch } from 'vue'
export const THEMES = [
  { k: 'light', l: 'Original', i: '☀️', d: 'Soft grey with purple' },
  { k: 'dark', l: 'Dark', i: '🌙', d: 'Dark grey, easy on the eyes' },
]
let saved = 'light'; try { saved = localStorage.getItem('nyx_theme') === 'dark' ? 'dark' : 'light' } catch {}
export const theme = ref(saved)
const mq = typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: dark)') : null
export function applyTheme() {
  const t = theme.value === 'system' ? (mq?.matches ? 'dark' : 'light') : theme.value
  document.documentElement.dataset.theme = t
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', t === 'light' ? '#e8e8e8' : '#1d1b22')
}
watch(theme, v => { try { localStorage.setItem('nyx_theme', v) } catch {} ; applyTheme() })
mq?.addEventListener?.('change', () => theme.value === 'system' && applyTheme())
applyTheme()
export const toggleTheme = () => (theme.value = theme.value === 'dark' ? 'light' : 'dark')
