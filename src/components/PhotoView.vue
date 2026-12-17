<template>
  <canvas v-if="file" ref="cv" class="phv"></canvas>
    <slot v-else />
</template>
<script setup>
// file (in memory) -> drawn on canvas: no blob:/image row in the Network tab.
// src (server avatar_url) -> loaded once, only when there is no file from this tab.
import { ref, watch, nextTick } from 'vue'
const props = defineProps({ file: Object, src: String })
defineEmits(['broken'])
const cv = ref(null), broken = ref(false)
watch(() => props.src, () => (broken.value = false))
watch([() => props.file, cv], async () => {
  await nextTick(); const c = cv.value, f = props.file
  if (!c || !f) return
  try {
    const bmp = await createImageBitmap(f), n = 256, s = Math.min(bmp.width, bmp.height)
    c.width = c.height = n
    c.getContext('2d').drawImage(bmp, (bmp.width - s) / 2, (bmp.height - s) / 2, s, s, 0, 0, n, n)
    bmp.close?.()
  } catch {}
}, { immediate: true })
</script>
<style scoped>.phv{width:100%;height:100%;object-fit:cover;display:block}</style>
