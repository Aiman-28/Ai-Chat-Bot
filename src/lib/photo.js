import { ref } from 'vue'
// the photo picked in this tab, kept in memory only (not localStorage). Drawn on a <canvas>, so no request in Network.
export const photoFile = ref(null)
