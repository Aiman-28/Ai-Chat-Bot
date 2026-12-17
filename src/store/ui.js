import { defineStore } from 'pinia'
export const useUi = defineStore('ui', {
  state: () => ({ toasts: [] }),
  actions: {
    toast(text, type = 'success') {
      const id = Date.now() + Math.random()
      this.toasts.push({ id, text, type })
      setTimeout(() => (this.toasts = this.toasts.filter(t => t.id !== id)), 3000)
    }
  }
})
